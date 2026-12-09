import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { digest, discoverSuites, inspectReport, verifyEngine, verifyGenerated, verifyNpmPolicy } from "./verify-container.mjs";

// Hosted-runner adapter only: reuse registry discovery/validation, not Docker's
// /workspace, no-network, prepared-image or /evidence assumptions.
export function ciIdentity(env) {
  assert(/^\d+$/.test(env.GITHUB_RUN_ID ?? "") && /^\d+$/.test(env.GITHUB_RUN_ATTEMPT ?? "") &&
    /^[0-9a-f]{40}$/.test(env.GITHUB_SHA ?? ""), "Missing CI execution identity.");
  return { runId: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT, sha: env.GITHUB_SHA };
}

function reportEvidence(project, execution, bytes) {
  const { identity, startedAt, finishedAt, inventory, exitCode } = execution;
  assert.deepEqual(ciIdentity({ GITHUB_RUN_ID: identity.runId, GITHUB_RUN_ATTEMPT: identity.attempt,
    GITHUB_SHA: identity.sha }), identity, "Invalid evidence identity.");
  assert(Number.isFinite(startedAt) && Number.isFinite(finishedAt) && finishedAt >= startedAt &&
    Number.isInteger(exitCode) && exitCode >= 0, "Invalid execution window or exit status.");
  const report = JSON.parse(bytes);
  const result = inspectReport(report, startedAt, finishedAt, inventory, resolve(project, "apps/registry-api"));
  assert(report.testResults.every(file => file.status === "failed" || file.assertionResults.some(test =>
    ["passed", "failed"].includes(test.status))), "Required suite has no executed tests.");
  return { identity, startedAt, finishedAt, inventory, exitCode,
    reportSha256: digest(bytes), tests: result, success: exitCode === 0 && result.success };
}

export function publishReport(project, execution, destination) {
  const bytes = readFileSync(resolve(project, "apps/registry-api/.vitest/offline.json"));
  const evidence = reportEvidence(project, execution, bytes);
  // Only validated current evidence enters the explicit nonhidden upload path.
  mkdirSync(destination, { recursive: false });
  writeFileSync(resolve(destination, "offline.json"), bytes, { flag: "wx" });
  writeFileSync(resolve(destination, "run.json"), JSON.stringify(evidence, null, 2) + "\n", { flag: "wx" });
  return evidence;
}

export function validatePublished(project, execution, destination) {
  const bytes = readFileSync(resolve(destination, "offline.json"));
  const expected = reportEvidence(project, execution, bytes);
  assert.deepEqual(JSON.parse(readFileSync(resolve(destination, "run.json"))), expected,
    "Published evidence identity, status or hash mismatch.");
  return expected;
}

export function main(mode) {
  const project = process.cwd();
  const identity = ciIdentity(process.env);
  assert(process.env.GITHUB_WORKSPACE && resolve(process.env.GITHUB_WORKSPACE) === project && process.env.RUNNER_TEMP,
    "Unexpected CI workspace.");
  const directory = resolve(process.env.RUNNER_TEMP, `registry-ci-${identity.runId}-${identity.attempt}`);
  const statePath = resolve(directory, "state.json");
  const absent = path => assert(!existsSync(resolve(project, path)), "Unexpected pre-existing configuration or output.");
  const save = state => writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n");
  const command = script => {
    const result = spawnSync("npm", ["run", script, "--workspace", "@legal-registry/registry-api"],
      { cwd: project, stdio: "inherit", timeout: 300_000 });
    return result.status ?? 1;
  };
  if (mode === "prepare") {
    assert(process.platform === "linux" && process.arch === "x64" && existsSync("/proc/self/stat"),
      "CI requires Linux x86_64 and /proc.");
    const revision = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", timeout: 10_000 });
    assert(revision.status === 0 && revision.stdout.trim() === identity.sha, "Checkout differs from GITHUB_SHA.");
    assert(!Object.keys(process.env).some(name => /^(PG[A-Z_]|POSTGRES_|DATABASE_|NODE_AUTH_TOKEN$|NPM_TOKEN$|GITHUB_TOKEN$|NODE_OPTIONS$|NODE_PATH$)/.test(name)),
      "Unexpected database, credential or code-injection configuration.");
    for (const path of [".env", "apps/registry-api/.env", "apps/mcp-server/.env", "node_modules",
      "apps/registry-api/node_modules", "apps/mcp-server/node_modules", "apps/registry-api/src/generated/prisma",
      "apps/registry-api/.vitest"]) absent(path);
    mkdirSync(directory); // Exclusive per run/attempt; reuse fails closed.
    for (const name of ["user", "global"]) {
      const path = resolve(directory, `${name}.npmrc`);
      assert(process.env[`NPM_CONFIG_${name.toUpperCase()}CONFIG`] === path, "Unexpected npm configuration path.");
      writeFileSync(path, "", { flag: "wx", mode: 0o600 });
    }
    assert(process.env.NPM_CONFIG_CACHE === resolve(directory, "npm-cache") &&
      !existsSync(process.env.NPM_CONFIG_CACHE), "Dependency cache must be fresh.");
    const python = spawnSync("python3", ["-c", "import ctypes, pathlib, sys; assert sys.platform.startswith('linux'); assert pathlib.Path('/proc/self/stat').is_file(); libc=ctypes.CDLL(None, use_errno=True); assert libc.prctl(36,1,0,0,0)==0; value=ctypes.c_int(); assert libc.prctl(37,ctypes.byref(value),0,0,0)==0 and value.value==1; print(sys.version.split()[0])"],
      { encoding: "utf8", timeout: 10_000 });
    assert(python.status === 0, "Python 3 Linux child-subreaper prerequisite failed.");
    const policy = verifyNpmPolicy(project);
    assert(process.env.GITHUB_ENV, "Missing environment-file destination.");
    appendFileSync(process.env.GITHUB_ENV, ["NPM_CONFIG_USERCONFIG", "NPM_CONFIG_GLOBALCONFIG", "NPM_CONFIG_CACHE"]
      .map(name => `${name}=${process.env[name]}\n`).join(""));
    save({ identity, preparedAt: Date.now(), policy });
    console.log(`Toolchain: Node ${policy.node}, npm ${policy.npm}; Linux x64; Python ${python.stdout.trim()}; subreaper supported.`);
    return 0;
  }
  const state = JSON.parse(readFileSync(statePath));
  assert.deepEqual(state.identity, identity, "Stale CI state identity.");
  if (mode === "generate") {
    assert(!state.generation, "Generation already attempted.");
    absent("apps/registry-api/src/generated/prisma");
    state.engine = verifyEngine(project);
    state.generation = { startedAt: Date.now() }; save(state);
    const code = command("prisma:generate:offline");
    state.generation.exitCode = code; save(state);
    if (code) return code;
    state.generated = verifyGenerated(state.generation.startedAt, project); save(state);
    return 0;
  }
  if (mode === "evidence") {
    validatePublished(project, state.offline, resolve(directory, "artifacts"));
    return 0;
  }
  assert(mode === "offline" && state.generated && !state.offline, "Unexpected CI mode or stage order.");
  absent("apps/registry-api/.vitest/offline.json");
  const inventory = discoverSuites(project);
  state.offline = { identity, inventory, startedAt: Date.now() }; save(state);
  const code = command("test:offline");
  Object.assign(state.offline, { finishedAt: Date.now(), exitCode: code }); save(state);
  // Disposable missing-report control; never merge this injection.
  assert(code === 0, "Missing-report control requires successful registry tests.");
  const currentReport = resolve(project, "apps/registry-api/.vitest/offline.json");
  assert(existsSync(currentReport), "Missing-report control requires the current report.");
  unlinkSync(currentReport);
  console.log(`CI_MISSING_REPORT_CONTROL run_id=${identity.runId} attempt=${identity.attempt} sha=${identity.sha}`);
  const evidence = publishReport(project, state.offline, resolve(directory, "artifacts"));
  assert(process.env.GITHUB_OUTPUT, "Missing step-output destination.");
  appendFileSync(process.env.GITHUB_OUTPUT, "evidence=validated\n");
  return code || (evidence.success ? 0 : 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert(process.argv.length === 3, "Expected one CI stage.");
    process.exitCode = main(process.argv[2]);
  } catch {
    console.error("CI setup or required evidence validation failed; inspect preceding step diagnostics.");
    process.exitCode = 1;
  }
}
