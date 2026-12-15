import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, networkInterfaces, tmpdir } from "node:os";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const digest = bytes => createHash("sha256").update(bytes).digest("hex");

export function verifyNpmPolicy(project = process.cwd()) {
  const manifest = JSON.parse(readFileSync(resolve(project, "package.json")));
  const npm = args => {
    const result = spawnSync("npm", args, { cwd: project, encoding: "utf8", timeout: 30_000 });
    assert(result.status === 0, "Cannot inspect npm policy.");
    return result.stdout.trim();
  };
  assert(process.versions.node === manifest.engines.node && npm(["--version"]) === manifest.engines.npm &&
    readFileSync(resolve(project, ".nvmrc"), "utf8").trim() === process.versions.node, "Toolchain version mismatch.");
  assert(readFileSync(resolve(project, ".npmrc"), "utf8") === "strict-allow-scripts=true\n", "Unexpected root npm policy.");
  assert(!Object.keys(process.env).some(name =>
    /^npm-config-(strict-allow-scripts|ignore-scripts|dangerously-allow-all-scripts|allow-scripts)$/.test(
      name.toLowerCase().replaceAll("_", "-"))), "Unexpected npm policy environment override.");
  const expected = { "strict-allow-scripts": "true", "ignore-scripts": "false",
    "dangerously-allow-all-scripts": "false", "allow-scripts": "" };
  for (const [key, value] of Object.entries(expected)) {
    assert(npm(["config", "get", key]) === value, "Unexpected effective npm policy.");
  }
  return { node: process.versions.node, npm: manifest.engines.npm, strictAllowScripts: true,
    ignoreScripts: false, dangerouslyAllowAllScripts: false, allowScripts: manifest.allowScripts };
}

// npm resolves workspace names from the complete snapshot, not node_modules.
// Current explicit paths are intentional: patterns require a reviewed policy update.
export function workspaceInventory(project, files) {
  const manifest = JSON.parse(readFileSync(resolve(project, "package.json")));
  assert(Array.isArray(manifest.workspaces) && manifest.workspaces.length > 0, "Missing workspace declarations.");
  const inventory = {};
  const names = [];
  for (const path of manifest.workspaces) {
    assert(typeof path === "string" && /^[a-zA-Z0-9_@-]+(?:\/[a-zA-Z0-9_@-]+)*$/.test(path),
      "Workspace patterns or ambiguous paths require review.");
    const file = `${path}/package.json`;
    assert(!inventory[file] && typeof files[file] === "string", "Workspace absent from reviewed snapshot.");
    const bytes = readFileSync(resolve(project, file));
    assert(digest(bytes) === files[file], "Workspace manifest differs from reviewed source.");
    const name = JSON.parse(bytes).name;
    assert(typeof name === "string" && name && !names.includes(name), "Missing or duplicate workspace name.");
    names.push(name); inventory[file] = files[file];
  }
  // npm rejects using the same file for both config layers. Separate empty files
  // also avoid inheriting host credentials/configuration during snapshot planning.
  const temporary = mkdtempSync(resolve(tmpdir(), "registry-workspaces-"));
  let result;
  try {
    for (const name of ["user", "global"]) writeFileSync(resolve(temporary, name), "", { mode: 0o600 });
    result = spawnSync("npm", ["pkg", "get", "name", "--workspaces", "--json",
      `--userconfig=${resolve(temporary, "user")}`, `--globalconfig=${resolve(temporary, "global")}`, "--logs-max=0"], {
      cwd: project, env: { PATH: process.env.PATH, HOME: temporary }, encoding: "utf8", timeout: 30_000,
    });
  } finally { rmSync(temporary, { recursive: true, force: true }); }
  assert(result.status === 0, "npm workspace resolution failed.");
  const resolved = JSON.parse(result.stdout);
  assert(Object.keys(resolved).length === names.length && names.every(name => resolved[name] === name),
    "Unexpected npm workspace resolution.");
  return inventory;
}

export function verifyWorkspaces(project = process.cwd()) {
  const source = JSON.parse(readFileSync(resolve(project, "verification-source.json")));
  for (const file of ["package.json", "package-lock.json"]) {
    assert(digest(readFileSync(resolve(project, file))) === source.files[file], "Installation input hash mismatch.");
  }
  const actual = workspaceInventory(project, source.files);
  assert.deepEqual(actual, source.workspaces, "Workspace inventory mismatch.");
  return actual;
}

export function verifyEngine(project = process.cwd()) {
  assert(process.platform === "linux" && process.arch === "x64" && process.versions.openssl.startsWith("3.") &&
    process.report.getReport().header.glibcVersionRuntime, "Unexpected engine platform.");
  assert(!Object.keys(process.env).some(name =>
    /^(PRISMA_SCHEMA_ENGINE_BINARY|PRISMA_CLI_BINARY_TARGETS|BINARY_DOWNLOAD_VERSION|PRISMA_ENGINES_MIRROR|PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING|XDG_CACHE_HOME)$/.test(name)),
  "Unexpected engine download or integrity override.");
  const json = path => JSON.parse(readFileSync(resolve(project, path)));
  const lock = json("package-lock.json");
  const enginePackage = json("node_modules/@prisma/engines/package.json");
  const versionPackage = json("node_modules/@prisma/engines-version/package.json");
  assert(enginePackage.version === lock.packages["node_modules/@prisma/engines"].version &&
    versionPackage.version === lock.packages["node_modules/@prisma/engines-version"].version &&
    json("package.json").allowScripts[`@prisma/engines@${enginePackage.version}`] === true,
  "Engine package version or approval mismatch.");
  const revision = versionPackage.prisma.enginesVersion;
  assert(/^[0-9a-f]{40}$/.test(revision), "Invalid locked engine revision.");
  const platform = "debian-openssl-3.0.x";
  const path = resolve(project, `node_modules/@prisma/engines/schema-engine-${platform}`);
  const info = statSync(path);
  const bytes = readFileSync(path);
  assert(info.isFile() && info.size > 0 && (info.mode & 0o111) !== 0 &&
    bytes.subarray(0, 4).toString("hex") === "7f454c46", "Missing or invalid executable engine.");
  const version = spawnSync(path, ["--version"], { encoding: "utf8", timeout: 30_000 });
  assert(version.status === 0 && version.stdout.trim() === `schema-engine-cli ${revision}`, "Engine revision mismatch.");
  const cache = resolve(homedir(), `.cache/prisma/master/${revision}/${platform}/schema-engine`);
  const downloadSha256 = readFileSync(cache + ".sha256", "utf8").trim();
  const downloadGzipSha256 = readFileSync(cache + ".gz.sha256", "utf8").trim();
  const sha256 = digest(bytes);
  assert(/^[0-9a-f]{64}$/.test(downloadSha256) && /^[0-9a-f]{64}$/.test(downloadGzipSha256) &&
    sha256 === downloadSha256 && digest(readFileSync(cache)) === sha256, "Engine checksum evidence mismatch.");
  return { packageVersion: enginePackage.version, platform, revision, bytes: info.size,
    mode: (info.mode & 0o777).toString(8), sha256, downloadSha256, downloadGzipSha256,
    integrityEvidence: "Prisma checked-download cache; no independently fetched checksum response." };
}

export function normalizeSuites(files, workspace = "/workspace/apps/registry-api") {
  assert(Array.isArray(files) && files.length > 0, "Empty expected suite inventory.");
  const normalized = files.map(file => {
    assert(typeof file === "string", "Invalid suite path.");
    const path = isAbsolute(file) ? resolve(file) : resolve(workspace, file);
    const local = relative(resolve(workspace, "test/offline"), path);
    assert(local && !isAbsolute(local) && local !== ".." && !local.startsWith(`..${sep}`) && path.endsWith(".test.ts"),
      "Unexpected offline suite path.");
    return path;
  });
  assert(new Set(normalized).size === normalized.length, "Duplicate suite.");
  return normalized.sort();
}

export function discoverSuites(project = process.cwd()) {
  const workspace = resolve(project, "apps/registry-api");
  const script = JSON.parse(readFileSync(resolve(workspace, "package.json"))).scripts["test:offline"];
  assert(script === "vitest run --config vitest.config.ts", "Review discovery when offline command scope changes.");
  const result = spawnSync(process.execPath, [resolve(project, "node_modules/vitest/vitest.mjs"),
    "list", "--config", "vitest.config.ts", "--filesOnly", "--json"], {
    cwd: workspace, encoding: "utf8", timeout: 60_000,
  });
  assert(result.status === 0, "Offline suite discovery failed.");
  const entries = JSON.parse(result.stdout);
  assert(entries.every(entry => !entry.projectName), "Review multi-project suite identity before use.");
  return normalizeSuites(entries.map(entry => entry.file), workspace);
}

// Vitest 5 counts file tasks AND nested describe suites in suite aggregates.
// Empty/duplicate-named describe blocks are not reconstructible from JSON assertions.
export function inspectReport(report, startedAt, finishedAt, expected, workspace = "/workspace/apps/registry-api") {
  assert(Number.isFinite(report.startTime) && report.startTime >= startedAt && report.startTime <= finishedAt,
    "Missing or stale test execution timestamp.");
  for (const key of ["numTotalTests", "numPassedTests", "numFailedTests", "numPendingTests", "numTodoTests",
    "numTotalTestSuites", "numPassedTestSuites", "numFailedTestSuites", "numPendingTestSuites"]) {
    assert(Number.isInteger(report[key]) && report[key] >= 0, "Invalid report totals.");
  }
  assert(typeof report.success === "boolean" && Array.isArray(report.testResults), "Malformed report.");
  assert.deepEqual(normalizeSuites(report.testResults.map(file => file.name), workspace), normalizeSuites(expected, workspace),
    "Reported suites differ from independent discovery.");
  let minimumSuites = 0;
  const cases = report.testResults.flatMap(file => {
    assert(["passed", "failed"].includes(file.status) && Array.isArray(file.assertionResults), "Malformed suite.");
    const ancestors = new Set();
    for (const test of file.assertionResults) {
      assert(["passed", "failed", "pending", "skipped", "todo"].includes(test.status) &&
        Array.isArray(test.ancestorTitles) && test.ancestorTitles.every(title => typeof title === "string"), "Malformed assertion.");
      for (let length = 1; length <= test.ancestorTitles.length; length++) {
        ancestors.add(JSON.stringify(test.ancestorTitles.slice(0, length)));
      }
    }
    minimumSuites += 1 + ancestors.size;
    assert(file.status !== "passed" || file.assertionResults.every(test => test.status !== "failed"),
      "Passed suite contains failed assertions.");
    return file.assertionResults;
  });
  const count = (...statuses) => cases.filter(test => statuses.includes(test.status)).length;
  assert(cases.length === report.numTotalTests && count("passed") === report.numPassedTests &&
    count("failed") === report.numFailedTests && count("pending", "skipped") === report.numPendingTests &&
    count("todo") === report.numTodoTests, "Inconsistent assertion totals.");
  const failedFiles = report.testResults.filter(file => file.status === "failed").length;
  assert(report.numTotalTestSuites >= minimumSuites &&
    report.numTotalTestSuites === report.numPassedTestSuites + report.numFailedTestSuites + report.numPendingTestSuites &&
    report.numFailedTestSuites >= failedFiles && (failedFiles > 0 || report.numFailedTestSuites === 0),
    "Inconsistent suite totals.");
  assert(report.success === (report.numFailedTestSuites === 0 && report.numFailedTests === 0), "Misleading aggregate success.");
  return {
    total: report.numTotalTests, passed: report.numPassedTests,
    failed: report.numFailedTests, skipped: report.numPendingTests, todo: report.numTodoTests,
    files: report.testResults.length,
    success: report.success && report.numTotalTests > 0 && report.numPendingTestSuites === 0 &&
      report.numPendingTests === 0 && report.numTodoTests === 0 && cases.every(test => test.status === "passed"),
  };
}

export function verifyGenerated(startedAt, project = "/workspace") {
  const directory = resolve(project, "apps/registry-api/src/generated/prisma");
  const entries = ["client.ts", "browser.ts", "enums.ts", "models.ts", "internal/class.ts"];
  for (const entry of entries) {
    const info = statSync(`${directory}/${entry}`);
    assert(info.isFile() && info.size > 0 && info.mtimeMs >= startedAt, "Missing or stale generated entry point.");
  }
  const schema = readFileSync(resolve(project, "apps/registry-api/prisma/schema.prisma"), "utf8");
  const models = [...schema.matchAll(/^model (\w+) \{/gm)].map(match => match[1]);
  assert(models.length > 0, "Schema has no models.");
  const client = readFileSync(`${directory}/client.ts`, "utf8");
  for (const model of models) {
    assert(existsSync(`${directory}/models/${model}.ts`) &&
      new RegExp(`export type ${model}\\s*=`).test(client), "Missing generated model export.");
  }
  const internal = readFileSync(`${directory}/internal/class.ts`, "utf8");
  const embedded = internal.match(/"inlineSchema"\s*:\s*("(?:[^"\\]|\\.)*")/);
  assert(embedded && JSON.parse(embedded[1]).trim() === schema.trim(), "Generated schema mismatch.");
  return { entries, models };
}

function main() {
  const names = ["preflight", "generation", "generatedArtifacts", "applicationTypes", "testTypes", "discovery", "offline"];
  const state = {
    runId: process.env.VERIFY_RUN_ID, sourceSha256: process.env.VERIFY_SOURCE_SHA256,
    startedAt: Date.now(), steps: Object.fromEntries(names.map(name => [name, { status: "not_run" }])),
  };
  const save = () => writeFileSync("/evidence/run.json", JSON.stringify(state, null, 2) + "\n");
  let exitCode = 0;
  let current = "preflight";
  const command = (step, script) => {
    current = step;
    const startedAt = Date.now();
    state.steps[step] = { status: "running", startedAt };
    save();
    const result = spawnSync("npm", ["run", script, "--workspace", "@legal-registry/registry-api"], {
      stdio: "inherit", timeout: 300_000,
    });
    const code = result.status ?? 1;
    state.steps[step] = { status: code === 0 ? "passed" : "failed", startedAt, finishedAt: Date.now(), exitCode: code };
    save();
    return code;
  };
  try {
    assert(readdirSync("/evidence").length === 0, "Pre-existing verification evidence.");
    save();
    assert(process.cwd() === "/workspace" && process.getuid() !== 0, "Wrong working directory or root identity.");
    assert(/^[0-9a-f-]{36}$/.test(state.runId ?? ""), "Missing run identity.");
    assert(!Object.keys(process.env).some(name => /^(PG[A-Z_]|POSTGRES_|DATABASE_|NODE_AUTH_TOKEN$|NPM_TOKEN$|GITHUB_TOKEN$|NODE_OPTIONS$|NODE_PATH$)/.test(name)),
      "Unexpected credential or configuration environment variable.");
    assert(Object.values(networkInterfaces()).flat().every(address => address.internal), "Non-loopback network interface.");
    for (const path of [".env", "apps/registry-api/.env", "apps/mcp-server/.env", "/home/node/.npmrc",
      "apps/registry-api/src/generated/prisma", "apps/registry-api/.vitest"]) {
      assert(!existsSync(path), "Pre-existing development configuration, generated client, or report.");
    }
    const sourceBytes = readFileSync("verification-source.json");
    assert(digest(sourceBytes) === state.sourceSha256, "Source manifest identity mismatch.");
    const source = JSON.parse(sourceBytes);
    for (const [path, expected] of Object.entries(source.files)) {
      assert(digest(readFileSync(path)) === expected, "Snapshot source hash mismatch.");
    }
    state.workspaces = verifyWorkspaces();
    state.policy = verifyNpmPolicy();
    state.toolchain = { node: state.policy.node, npm: state.policy.npm, uid: process.getuid() };
    const assetsBytes = readFileSync("verification-assets.json");
    const assets = JSON.parse(assetsBytes);
    assert(assets.lockfileSha256 === digest(readFileSync("package-lock.json")), "Prepared lockfile mismatch.");
    state.engine = verifyEngine();
    assert(state.engine.sha256 === assets.engine.sha256 && state.engine.revision === assets.engine.revision,
      "Prepared engine identity mismatch.");
    state.assetsSha256 = digest(assetsBytes);
    state.steps.preflight = { status: "passed" };
    save();
    exitCode = command("generation", "prisma:generate:offline");
    if (exitCode) throw new Error("Generation failed.");
    current = "generatedArtifacts";
    state.generated = verifyGenerated(state.steps.generation.startedAt);
    state.steps.generatedArtifacts = { status: "passed" };
    save();
    exitCode = command("applicationTypes", "typecheck");
    if (exitCode) throw new Error("Application type checking failed.");
    exitCode = command("testTypes", "typecheck:test");
    if (exitCode) throw new Error("Test type checking failed.");
    current = "discovery";
    state.inventory = { discoveredAt: Date.now(), files: discoverSuites() };
    state.steps.discovery = { status: "passed" };
    save();
    exitCode = command("offline", "test:offline");
    const bytes = readFileSync("apps/registry-api/.vitest/offline.json");
    state.report = {
      sha256: digest(bytes),
      ...inspectReport(JSON.parse(bytes), state.steps.offline.startedAt, state.steps.offline.finishedAt, state.inventory.files),
    };
    if (!state.report.success || exitCode) throw new Error("Offline verification failed.");
  } catch {
    exitCode ||= 1;
    state.steps[current].status = "failed";
    state.failure = `Verification failed at ${current}; inspect runtime.log and available test evidence.`;
    console.error(state.failure);
  } finally {
    state.finishedAt = Date.now();
    state.exitCode = exitCode;
    save();
    process.exitCode = exitCode;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length === 2) main();
  else {
    try {
      assert(["--policy", "--assets", "--workspaces"].includes(process.argv[2]) && process.argv.length === 3, "Unexpected verification option.");
      const policy = verifyNpmPolicy();
      if (process.argv[2] === "--workspaces") console.log(JSON.stringify(verifyWorkspaces()));
      else if (process.argv[2] === "--assets") {
        for (const path of [".env", "apps/registry-api/.env", "apps/mcp-server/.env",
          "apps/registry-api/src/generated/prisma", "apps/registry-api/.vitest"]) {
          assert(!existsSync(path), "Unexpected development configuration or generated output.");
        }
        const assets = { preparedAt: Date.now(), policy, engine: verifyEngine(),
          lockfileSha256: digest(readFileSync("package-lock.json")), generatedClientAbsent: true };
        writeFileSync("verification-assets.json", JSON.stringify(assets, null, 2) + "\n");
        console.log(JSON.stringify(assets));
      } else console.log(JSON.stringify(policy));
    } catch {
      console.error("Verification preparation failed; check toolchain, npm policy, and engine assets.");
      process.exitCode = 1;
    }
  }
}
