import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { temporary, environment, command, put, json, project } from "../fixtures/common.mjs";
import { sourceProject } from "../fixtures/snapshot.mjs";

test("the workflow start timestamp survives CI preparation without relaxing the database guard", async t => {
  const root = sourceProject(temporary(t)), runner = temporary(t);
  const group = join(runner, "registry-ci-1-1");
  const githubEnv = join(runner, "github-env");
  const workflow = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
  const recording = workflow.match(/^      - name: Record verification start\n        run: (.+)$/m);
  assert(recording, "Missing workflow timing step.");
  const base = { PATH: process.env.PATH, HOME: runner, GITHUB_ENV: githubEnv };
  const runOptions = { cwd: root, env: base };
  const [revision, record] = await Promise.all([
    command("git", ["rev-parse", "HEAD"], runOptions),
    command("bash", ["-ec", recording[1]], runOptions),
  ]);
  assert.equal(revision.code, 0, revision.stderr);
  assert.equal(record.code, 0, record.stderr);
  const timing = readFileSync(githubEnv, "utf8").trim();
  assert.match(timing, /^[A-Z_]+=\d+$/);
  const [name, value] = timing.split("=");
  const env = { ...base, [name]: value, GITHUB_WORKSPACE: root, RUNNER_TEMP: runner,
    GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "1", GITHUB_SHA: revision.stdout.trim(),
    NPM_CONFIG_USERCONFIG: join(group, "user.npmrc"), NPM_CONFIG_GLOBALCONFIG: join(group, "global.npmrc"),
    NPM_CONFIG_CACHE: join(group, "npm-cache") };
  const args = ["--input-type=module", "--eval", 'import { main } from "./scripts/verify-ci.mjs"; main("prepare");'];
  const blocked = await command(process.execPath, args, { cwd: root, env: { ...env, DATABASE_URL: "fictional" } });
  assert.equal(blocked.code, 1);
  assert.match(blocked.stderr, /Unexpected database, credential or code-injection configuration/);
  const ready = await command(process.execPath, args, { cwd: root, env });
  assert.equal(ready.code, 0, ready.stderr);
  assert.equal(json(join(group, "state.json")).policy.strictAllowScripts, true);
});

test("native exact-version lifecycle approvals enforce an isolated offline installation", async t => {
  const root = temporary(t), env = environment(root);
  const toolchain = json(join(project, "package.json")).engines;
  assert.equal(process.versions.node, toolchain.node);
  const version = await command("npm", ["--version"], { cwd: root, env });
  assert.equal(version.code, 0); assert.equal(version.stdout.trim(), "11.19.0"); assert.equal(toolchain.npm, "11.19.0");
  const hooks = Object.fromEntries(["preinstall", "install", "postinstall"].map(event => [event,
    `node -e ${JSON.stringify(`require('fs').appendFileSync(process.env.INIT_CWD+'/executed.log', '${event}\\n')`)}`]));
  put(join(root, "archive/package/package.json"), JSON.stringify({ name: "fictional-hook", version: "1.0.0", scripts: hooks }));
  const tarball = join(root, "fictional-hook.tgz");
  const packed = await command("tar", ["-czf", tarball, "-C", join(root, "archive"), "package"], { cwd: root, env });
  assert.equal(packed.code, 0, packed.stderr);
  const seeded = await command("npm", ["cache", "add", "--offline", tarball], { cwd: root, env });
  assert.equal(seeded.code, 0, seeded.stderr);
  const integrity = "sha512-" + createHash("sha512").update(readFileSync(tarball)).digest("base64");
  for (const [name, policy, expected, executed] of [
    ["unreviewed rejection", {}, 1, false],
    ["approved exact-version hooks", { "fictional-hook@1.0.0": true }, 0, true],
    ["version mismatch rejection", { "fictional-hook@0.9.0": true }, 1, false],
    ["explicit denial precedence", { "fictional-hook@1.0.0": true, "fictional-hook": false }, 0, false],
  ]) await t.test(name, async () => {
    const cwd = join(root, name.replaceAll(" ", "-"));
    const pkg = { name: "fictional-policy-root", version: "1.0.0", private: true,
      dependencies: { "fictional-hook": "1.0.0" }, allowScripts: policy };
    put(join(cwd, "package.json"), JSON.stringify(pkg)); put(join(cwd, ".npmrc"), "strict-allow-scripts=true\n");
    put(join(cwd, "package-lock.json"), JSON.stringify({ name: pkg.name, version: pkg.version, lockfileVersion: 3,
      packages: { "": { name: pkg.name, version: pkg.version, dependencies: pkg.dependencies },
        "node_modules/fictional-hook": { version: "1.0.0", hasInstallScript: true,
          resolved: "https://registry.npmjs.org/fictional-hook/-/fictional-hook-1.0.0.tgz", integrity } },
    }));
    const result = await command("npm", ["ci", "--offline", "--foreground-scripts"], { cwd, env });
    assert.equal(result.code, expected, result.stdout + result.stderr);
    if (expected) assert.match(result.stderr, /ESTRICTALLOWSCRIPTS/);
    const marker = join(cwd, "executed.log");
    const lines = existsSync(marker) ? readFileSync(marker, "utf8").trim().split("\n") : [];
    assert.deepEqual(lines, executed ? ["preinstall", "install", "postinstall"] : []);
  });
});

test("effective policy accepts a clean control and rejects protected overrides", async t => {
  const root = temporary(t), env = environment(root);
  const pkg = json(join(project, "package.json"));
  put(join(root, "package.json"), JSON.stringify({ name: "fictional-policy-control", private: true, engines: pkg.engines, allowScripts: {} }));
  put(join(root, ".npmrc"), "strict-allow-scripts=true\n"); put(join(root, ".nvmrc"), pkg.engines.node + "\n");
  const code = `import {verifyNpmPolicy} from ${JSON.stringify(new URL("../../verify-container.mjs", import.meta.url).href)}; console.log(JSON.stringify(verifyNpmPolicy()));`;
  const args = ["--input-type=module", "--eval", code];
  const control = await command(process.execPath, args, { cwd: root, env });
  assert.equal(control.code, 0, control.stderr); assert.equal(JSON.parse(control.stdout).strictAllowScripts, true);
  for (const [name, value] of [["NPM_CONFIG_STRICT_ALLOW_SCRIPTS", "false"], ["npm_config_ignore_scripts", "true"],
    ["NPM_CONFIG_DANGEROUSLY_ALLOW_ALL_SCRIPTS", "true"], ["NPM_CONFIG_ALLOW_SCRIPTS", "fictional-hook@1.0.0"]]) {
    await t.test(name, async () => {
      const result = await command(process.execPath, args, { cwd: root, env: { ...env, [name]: value } });
      assert.equal(result.code, 1); assert.match(result.stderr, /Unexpected npm policy environment override/);
    });
  }
});
