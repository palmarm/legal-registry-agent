import assert from "node:assert/strict";
import { test } from "node:test";
import { basename, join } from "node:path";
import { chmodSync, existsSync, globSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { Writable } from "node:stream";
import { digest } from "../../verify-container.mjs";
import { containedFile, prepareContext, runOperation } from "../../verify-docker.mjs";
import { temporary, put, json, command, environment, project } from "../fixtures/common.mjs";
import { sourceProject } from "../fixtures/snapshot.mjs";

test("containment validates every component before copying rejected bytes", async t => {
  const root = temporary(t), outside = temporary(t);
  const sibling = root + "-sibling";
  t.after(() => rmSync(sibling, { recursive: true, force: true }));
  put(join(sibling, "value"), "fictional sibling");
  put(join(root, "nested/valid"), "fictional contained"); put(join(outside, "value"), "fictional outside");
  assert.equal(readFileSync(containedFile(root, "nested/valid"), "utf8"), "fictional contained");
  symlinkSync(join(outside, "value"), join(root, "final"));
  symlinkSync(outside, join(root, "linked")); symlinkSync(outside, join(root, "nested/linked"));
  for (const path of ["final", "linked/value", "nested/linked/value", "nested", join(outside, "value"), `../${basename(root)}-sibling/value`, join(sibling, "value")]) {
    await t.test(path, () => assert.throws(() => containedFile(root, path)));
  }
  const source = sourceProject(temporary(t)); const context = temporary(t);
  const valid = temporary(t), snapshot = prepareContext(source, valid);
  const inputs = globSync(["scripts/test/**/*.mjs", "scripts/test/**/*.py"], { cwd: project }).sort();
  assert.deepEqual(Object.keys(snapshot.manifest.files).filter(path => path.startsWith("scripts/test/")).sort(), inputs);
  for (const input of inputs) {
    assert.equal(snapshot.manifest.files[input], digest(readFileSync(join(project, input))));
    assert(snapshot.manifest.overlay.includes(input));
  }
  assert(!existsSync(join(valid, "node_modules")) && !existsSync(join(valid, "apps/registry-api/.vitest")));
  rmSync(join(source, "scripts/test"), { recursive: true });
  symlinkSync(outside, join(source, "scripts/test"));
  assert.throws(() => prepareContext(source, context), /Symlink/);
  assert(!existsSync(join(context, "scripts/test/unit/verify-container.test.mjs")));
});

const options = { quiet: true, grace: 40, drain: 80, timeout: 10_000,
  env: { PATH: process.env.PATH, NO_COLOR: "1" } };
const node = (code, extra) => runOperation(process.execPath, ["-e", code], { ...options, ...extra });
test("command success waits for required log completion", async t => {
  let finalized = false;
  const output = new Writable({ write(bytes, encoding, done) { done(); }, final(done) {
    setImmediate(() => { finalized = true; done(); });
  } });
  const result = await node("console.log('fictional evidence')", { output });
  assert.equal(result.code, 0); assert(finalized);
  const path = join(temporary(t), "operation.log");
  await node("console.log('fictional citation')", { log: path });
  assert.equal(readFileSync(path, "utf8").trim(), "fictional citation");
});
for (const stage of ["open", "write", "finalization"]) test(`logging ${stage} failures reject through controlled cleanup`, async t => {
  const root = temporary(t);
  const extra = stage === "open" ? { log: root } : { output: new Writable({
    write(bytes, encoding, done) { done(stage === "write" ? Object.assign(new Error("synthetic write"), { code: "ENOSPC" }) : undefined); },
    final(done) { done(new Error("synthetic finalization")); },
  }) };
  let cleanup = false;
  try { await assert.rejects(node("console.log('fictional')", extra), error => error.kind === "logging"); }
  finally { cleanup = true; }
  assert(cleanup);
});
test("spawn failure is controlled and secondary logging cannot mask command status", async () => {
  await assert.rejects(runOperation("/not-a-registry-command", [], options), error => error.kind === "process");
  const output = new Writable({ write(bytes, encoding, done) { done(); }, final(done) { done(new Error("synthetic final")); } });
  await assert.rejects(node("console.log('fictional');process.exitCode=7", { output }), error => {
    assert.equal(error.kind, "command"); assert.equal(error.code, 7);
    assert(error.secondary.some(entry => entry.kind === "logging")); return true;
  });
});

for (const [code, expectedSignals] of [["ESRCH", ["SIGTERM"]], ["EPERM", ["SIGTERM", "SIGKILL"]]]) {
  test(`initial ${code} preserves bounded log settlement after leader failure`, async t => {
    const signals = [];
    t.mock.method(process, "kill", (pid, signal) => {
      assert(pid < -1);
      signals.push(signal);
      if (signal === "SIGTERM") throw Object.assign(new Error("fixture signal error"), { code });
      return true;
    });
    const output = new Writable({ write(_bytes, _encoding, done) { done(); }, final() {} });
    await assert.rejects(node("process.exitCode = 7", { output }), error => {
      assert.equal(error.kind, "command");
      assert.equal(error.code, 7);
      assert(error.secondary.some(entry => entry.kind === "termination-incomplete"));
      assert.equal(error.secondary.find(entry => entry.kind === "signal")?.code, code === "EPERM" ? code : undefined);
      return true;
    });
    assert.deepEqual(signals, expectedSignals);
    assert(output.destroyed);
  });
}

test("actual host lifecycle handles mocked Docker evidence, ownership and independent cleanup", async t => {
  const source = sourceProject(temporary(t));
  for (const scenario of ["success", "command-cleanup", "missing-report", "malformed-report", "ownership", "timeout", "cancelled"]) {
    await t.test(scenario, async sub => {
      let emergencyCleanup = () => {};
      const root = temporary(sub, () => emergencyCleanup()), config = join(root, "config.json"), executable = join(root, "docker");
      put(config, JSON.stringify({ scenario }));
      put(executable, `#!/usr/bin/env node\nprocess.argv.splice(2,0,${JSON.stringify(config)});await import(${JSON.stringify(new URL("../fixtures/mock-docker.mjs", import.meta.url).href)});\n`);
      // .mjs syntax is selected explicitly; no host Docker binary is invoked.
      const shim = join(root, "docker.mjs"); put(shim, readFileSync(executable)); chmodSync(shim, 0o700);
      emergencyCleanup = () => {
        if (!existsSync(config + ".state")) return;
        const active = json(config + ".state").active;
        if (!active) return;
        try {
          const stat = readFileSync(`/proc/${active.pid}/stat`, "utf8").split(/\) /).at(-1).split(" ");
          if (stat[19] === active.start && Number(stat[2]) === active.pid && !["Z", "X"].includes(stat[0])) process.kill(-active.pid, "SIGKILL");
        } catch (error) { if (!["ENOENT", "ESRCH"].includes(error.code)) throw error; }
      };
      let result;
      try { result = await command(process.execPath, [join(project, "scripts/test/fixtures/host-driver.mjs"), source, shim,
        ["timeout", "cancelled"].includes(scenario) ? "1200" : "10000"], { cwd: root, env: environment(root), timeout: 60_000 }); }
      finally { emergencyCleanup(); }
      const state = json(config + ".state");
      const host = json(join(source, "apps/registry-api/.vitest/docker", state.runId, "host.json"));
      const calls = readFileSync(config + ".calls", "utf8").trim().split("\n").map(line => JSON.parse(line));
      assert.equal(host.cleanup.temporary, "removed");
      assert(calls.some(args => args[0] === "image" && args[1] === "ls"));
      if (scenario === "success") {
        assert.equal(result.code, 0, result.stderr); assert.equal(host.extraction, "passed");
        assert.equal(host.cleanup.container, "removed"); assert.equal(host.cleanup.image, "removed");
      } else if (scenario === "command-cleanup") {
        assert.equal(result.code, 7); assert(host.cleanup.containerFailure); assert.equal(host.cleanup.image, "removed");
      } else if (scenario === "ownership") {
        assert.equal(result.code, 1); assert(host.cleanup.containerFailure);
        assert(!calls.some(args => args[0] === "rm")); assert.equal(host.cleanup.image, "removed");
      } else if (["timeout", "cancelled"].includes(scenario)) {
        assert.equal(result.code, scenario === "timeout" ? 124 : 130);
        assert.equal(host.failureKind, scenario); assert.equal(host.cleanup.image, "removed");
      } else {
        assert.notEqual(result.code, 0); assert.equal(host.containerExitCode, 0);
        if (scenario === "missing-report") { assert.equal(host.failureKind, "command"); assert.equal(host.failureCode, 9); }
        else {
          assert.equal(host.failureKind, "verification-or-evidence");
          assert.equal(readFileSync(join(host.artifacts, "offline.json"), "utf8"), "{");
        }
        assert.equal(host.cleanup.container, "removed"); assert.equal(host.cleanup.image, "removed");
      }
    });
  }
});

test("required entry execution and aggregate scripts reject incomplete suites", async t => {
  const scripts = json(join(project, "package.json")).scripts;
  const inventory = ["unit/verify-container", "unit/verify-docker", "integration/process-lifecycle", "integration/npm-policy"];
  const cases = ["passing", "all-empty", "one-empty", "integration-empty", "code-only", "skip-only", "todo-only",
    "skip-and-todo", "empty-suite", "missing", "invalid-syntax", "unit-failure", "integration-failure",
    "cancelled", "premature-exit", "nested-imported", "growth"];
  for (const variant of cases) await t.test(variant, async sub => {
    const root = temporary(sub);
    put(join(root, "package.json"), JSON.stringify({ private: true, scripts }));
    put(join(root, "scripts/test/run.mjs"), readFileSync(join(project, "scripts/test/run.mjs")));
    for (const [index, name] of inventory.entries()) {
      const path = join(root, `scripts/test/${name}.test.mjs`);
      const marker = `import {writeFileSync} from 'node:fs';`;
      const body = `writeFileSync('executed-${index}','yes');`;
      const pass = marker + `import {test} from 'node:test';test('controlled',()=>{${body}});`;
      let content = pass;
      if (variant === "all-empty" || variant === "one-empty" && index === 1 || variant === "integration-empty" && index === 3) content = "";
      if (index === 1) {
        if (variant === "missing") continue;
        if (variant === "code-only") content = marker + "writeFileSync('code-ran','yes');";
        if (variant === "skip-only") content = "import {test} from 'node:test';test.skip('skipped',()=>{throw Error('must not execute')});";
        if (variant === "todo-only") content = "import {test} from 'node:test';test.todo('todo');";
        if (variant === "skip-and-todo") content = "import {test} from 'node:test';test.skip('skipped',()=>{});test.todo('todo');";
        if (variant === "empty-suite") content = "import {describe} from 'node:test';describe('empty',()=>{});";
        if (variant === "invalid-syntax") content = "export const = ;";
        if (variant === "unit-failure") content = "import {test} from 'node:test';test('controlled',()=>{throw Error('fictional failure')});";
        if (variant === "cancelled") content = "import {test} from 'node:test';test('cancelled',{timeout:25},async()=>new Promise(()=>{}));";
        if (variant === "premature-exit") content = "import {test} from 'node:test';test('incomplete',()=>{process.exit(0)});";
        if (variant === "nested-imported") {
          content = "import '../imported.mjs';";
          put(join(root, "scripts/test/imported.mjs"), marker + `import {describe,it,test} from 'node:test';describe('suite',()=>{it('imported',()=>{${body}})});test('parent',async t=>{await t.test('nested',()=>{${body}})});`);
        }
        if (variant === "growth") content = pass + "test('additional',()=>{writeFileSync('growth-ran','yes')});";
      }
      if (index === 3 && variant === "integration-failure") content = "import {test} from 'node:test';test('controlled',()=>{throw Error('fictional failure')});";
      put(path, content);
    }
    const success = ["passing", "nested-imported", "growth"].includes(variant);
    // The exact four-empty-file reproduction must fail each standalone command
    // as well as the aggregate. Other controls exercise the aggregate itself.
    const commands = variant === "all-empty" ? ["test:tooling:unit", "test:tooling:integration", "test:tooling"] : ["test:tooling"];
    for (const name of commands) {
      const result = await command("npm", ["run", name], { cwd: root });
      assert.equal(result.code, success ? 0 : 1, result.stdout + result.stderr);
      if (["all-empty", "one-empty", "integration-empty", "code-only", "skip-only", "todo-only", "skip-and-todo", "empty-suite", "premature-exit"].includes(variant)) {
        assert.match(result.stderr, /Required test execution incomplete or unsuccessful/);
      }
      if (["missing", "invalid-syntax"].includes(variant)) assert.match(result.stderr, /syntax\/existence check/);
      if (variant === "cancelled") assert.match(result.stdout, /cancelled 1/);
    }
    const integrationReached = success || ["integration-failure", "integration-empty"].includes(variant);
    assert.equal(existsSync(join(root, "executed-2")), integrationReached);
    if (success) for (let index = 0; index < inventory.length; index++) assert(existsSync(join(root, `executed-${index}`)));
    if (variant === "code-only") assert(existsSync(join(root, "code-ran")));
    if (variant === "growth") assert(existsSync(join(root, "growth-ran")));
    if (["missing", "invalid-syntax"].includes(variant)) assert(!existsSync(join(root, "executed-0")), "Preflight must finish before running any entry.");
  });
});
