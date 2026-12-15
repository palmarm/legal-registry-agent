import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { digest, inspectReport, normalizeSuites, workspaceInventory, verifyWorkspaces, verifyGenerated } from "../../verify-container.mjs";
import { temporary, put, command, environment, project } from "../fixtures/common.mjs";
import { report, suite } from "../fixtures/report.mjs";

const expected = [suite("fictional-evidence")]; // Independent source/discovery fixture, never read from results.
const inspect = value => inspectReport(value, 900, 1100, expected);
test("valid reports and genuine suite growth preserve discovery coverage", () => {
  assert.equal(inspect(report()).success, true);
  const inventory = [...expected, suite("later-notice")];
  const expanded = report(["fictional-evidence", "later-notice"]);
  assert.equal(inspectReport(expanded, 900, 1100, inventory).total, 2);
  assert.deepEqual(normalizeSuites(["test/offline/fictional-evidence.test.ts"]), expected);
});
for (const [name, change] of [
  ["missing suite", r => r.testResults.pop()],
  ["unexpected suite", r => r.testResults[0].name = suite("unexpected")],
  ["duplicate suite", r => r.testResults.push(r.testResults[0])],
  ["malformed structure", r => r.testResults = null],
  ["stale execution", r => r.startTime = 1],
  ["contradictory assertion counts", r => r.numPassedTests++],
  ["contradictory suite counts", r => r.numPassedTestSuites++],
  ["failed file hidden by aggregate success", r => r.testResults[0].status = "failed"],
  ["failed assertion hidden by passed file", r => r.testResults[0].assertionResults[0].status = "failed"],
]) test(`report rejects ${name}`, () => { const value = report(); change(value); assert.throws(() => inspect(value)); });
test("valid failing evidence is retained as a failed verdict", () => {
  const value = report(); value.success = false;
  value.testResults[0].status = "failed"; value.testResults[0].assertionResults[0].status = "failed";
  value.numFailedTests = 1; value.numPassedTests = 0;
  value.numFailedTestSuites = 2; value.numPassedTestSuites = 0;
  assert.equal(inspect(value).success, false);
});
test("missing/malformed reports and empty or external inventories fail", t => {
  assert.throws(() => readFileSync(join(temporary(t), "absent.json")));
  assert.throws(() => JSON.parse("{"));
  assert.throws(() => inspectReport(report(), 900, 1100, []));
  assert.throws(() => normalizeSuites(["../offline-other/escape.test.ts"]));
});

function snapshot(root, names) {
  put(join(root, "package.json"), JSON.stringify({ name: "fictional-root", private: true,
    workspaces: names.map(name => `apps/${name}`) }));
  put(join(root, "package-lock.json"), "{}");
  const paths = ["package.json", "package-lock.json"];
  for (const name of names) {
    const path = `apps/${name}/package.json`; paths.push(path);
    put(join(root, path), JSON.stringify({ name: `fictional-${name}`, version: "1.0.0" }));
  }
  const files = Object.fromEntries(paths.map(path => [path, digest(readFileSync(join(root, path)))]));
  return { files, workspaces: Object.fromEntries(names.map(name => {
    const path = `apps/${name}/package.json`; return [path, files[path]];
  })) };
}
function stage(root, source) { put(join(root, "verification-source.json"), JSON.stringify(source)); }
test("workspace gate accepts current inventory and explicit growth", t => {
  const root = temporary(t);
  let source = snapshot(root, ["registry-api", "mcp-server"]); stage(root, source);
  assert.deepEqual(workspaceInventory(root, source.files), source.workspaces);
  assert.equal(Object.keys(verifyWorkspaces(root)).length, 2);
  source = snapshot(root, ["registry-api", "mcp-server", "later-component"]); stage(root, source);
  assert.equal(Object.keys(verifyWorkspaces(root)).length, 3);
});
for (const [name, change] of [
  ["missing preparation manifest", (root) => rmSync(join(root, "apps/mcp-server/package.json"))],
  ["altered preparation manifest", root => put(join(root, "apps/registry-api/package.json"), "{}")],
  ["inconsistent inventory", (root, source) => source.workspaces["apps/extra/package.json"] = "unreviewed"],
  ["duplicate declarations", (root, source) => {
    const path = join(root, "package.json");
    put(path, JSON.stringify({ workspaces: ["apps/registry-api", "apps/registry-api"] }));
    source.files["package.json"] = digest(readFileSync(path));
  }],
  ["duplicate names", (root, source) => {
    const path = "apps/mcp-server/package.json";
    put(join(root, path), JSON.stringify({ name: "fictional-registry-api" }));
    source.files[path] = digest(readFileSync(join(root, path)));
  }],
]) test(`workspace gate rejects ${name}`, t => {
  const root = temporary(t); const source = snapshot(root, ["registry-api", "mcp-server"]);
  // Expected inventory was established before the partial preparation stage is damaged.
  change(root, source); stage(root, source); assert.throws(() => verifyWorkspaces(root));
});

// CI only adapts filesystem roots and upload evidence; the same report validator
// and Vitest discovery remain authoritative for hosted and container execution.
import { ciIdentity, publishReport, validatePublished } from "../../verify-ci.mjs";
const identity = { runId: "123", attempt: "2", sha: "a".repeat(40) };
function ciFixture(t, names = ["fictional-evidence"]) {
  const root = temporary(t);
  const value = report(names);
  const inventory = names.map(name => join(root, `apps/registry-api/test/offline/${name}.test.ts`));
  value.testResults.forEach((file, index) => file.name = inventory[index]);
  const path = join(root, "apps/registry-api/.vitest/offline.json");
  put(path, JSON.stringify(value));
  return { root, path, value, destination: join(root, "artifacts"),
    execution: { identity, startedAt: 900, finishedAt: 1100, inventory, exitCode: 0 } };
}
test("CI evidence uses runner paths, independent inventory, identity and source report bytes", t => {
  const f = ciFixture(t, ["fictional-evidence", "later-notice"]);
  const actual = publishReport(f.root, f.execution, f.destination);
  assert.equal(actual.success, true); assert.equal(actual.tests.total, 2);
  assert.deepEqual(actual.identity, identity);
  assert.equal(actual.reportSha256, digest(readFileSync(f.path)));
  assert.deepEqual(readFileSync(join(f.destination, "offline.json")), readFileSync(f.path));
  assert.deepEqual(JSON.parse(readFileSync(join(f.destination, "run.json"))), actual);
});
for (const [name, change] of [
  ["missing report", f => rmSync(f.path)],
  ["malformed JSON", f => put(f.path, "{")],
  ["stale report", f => f.value.startTime = 1],
  ["missing suite", f => f.value.testResults.pop()],
  ["unexpected suite", f => f.value.testResults[0].name = suite("elsewhere")],
  ["duplicate suite", f => f.value.testResults.push(f.value.testResults[0])],
  ["contradictory totals", f => f.value.numPassedTests++],
  ["misleading success", f => f.value.testResults[0].status = "failed"],
  ["no executed tests", f => { f.value.testResults[0].assertionResults = [];
    f.value.numTotalTests = 0; f.value.numPassedTests = 0; }],
]) test(`CI refuses publication of ${name}`, t => {
  const f = ciFixture(t); change(f);
  if (name !== "missing report" && name !== "malformed JSON") put(f.path, JSON.stringify(f.value));
  assert.throws(() => publishReport(f.root, f.execution, f.destination));
  assert.equal(existsSync(f.destination), false);
});
test("CI retains valid failing evidence and never turns a command failure green", t => {
  const f = ciFixture(t); f.value.success = false;
  f.value.testResults[0].status = "failed"; f.value.testResults[0].assertionResults[0].status = "failed";
  Object.assign(f.value, { numPassedTests: 0, numFailedTests: 1, numPassedTestSuites: 0, numFailedTestSuites: 2 });
  put(f.path, JSON.stringify(f.value)); f.execution.exitCode = 17;
  assert.equal(publishReport(f.root, f.execution, f.destination).success, false);
  assert.equal(JSON.parse(readFileSync(join(f.destination, "run.json"))).exitCode, 17);
  const passing = ciFixture(t); passing.execution.exitCode = 17;
  assert.equal(publishReport(passing.root, passing.execution, passing.destination).success, false);
});
test("CI identity rejects absent or malformed run context", () => {
  assert.throws(() => ciIdentity({}));
  assert.throws(() => ciIdentity({ GITHUB_RUN_ID: "123", GITHUB_RUN_ATTEMPT: "2", GITHUB_SHA: "wrong" }));
});
test("generated-artifact checks support a hosted checkout without instantiating a client", t => {
  const root = temporary(t); const startedAt = Date.now() - 100;
  const schema = "model FictionalMatter {\n  id String @id\n}\n";
  const base = join(root, "apps/registry-api/src/generated/prisma");
  put(join(root, "apps/registry-api/prisma/schema.prisma"), schema);
  for (const entry of ["client.ts", "browser.ts", "enums.ts", "models.ts", "models/FictionalMatter.ts"])
    put(join(base, entry), "export type FictionalMatter = {};\n");
  put(join(base, "internal/class.ts"), `const config = {"inlineSchema":${JSON.stringify(schema)}};`);
  assert.deepEqual(verifyGenerated(startedAt, root).models, ["FictionalMatter"]);
  rmSync(join(base, "models/FictionalMatter.ts"));
  assert.throws(() => verifyGenerated(startedAt, root));
});
for (const scenario of ["pass", "fail", "missing", "malformed", "stale-identity"]) {
  test(`actual CI adapter exit/output handling: ${scenario}`, async t => {
    const f = ciFixture(t); rmSync(f.path);
    const directory = join(f.root, "registry-ci-123-2"); mkdirSync(directory);
    put(join(directory, "state.json"), JSON.stringify({ identity: scenario === "stale-identity" ?
      { ...identity, attempt: "1" } : identity, generated: { models: ["FictionalMatter"] } }));
    put(join(f.root, "apps/registry-api/package.json"), JSON.stringify({ scripts: { "test:offline": "vitest run --config vitest.config.ts" } }));
    put(join(f.root, "node_modules/vitest/vitest.mjs"), `console.log(${JSON.stringify(JSON.stringify(f.execution.inventory.map(file => ({ file }))))});`);
    const npm = join(f.root, "bin/npm");
    put(npm, `#!${process.execPath}\nconst fs = require('node:fs');\nconst r = ${JSON.stringify(f.value)}; r.startTime = Date.now();\n${scenario === "fail" ? "r.success=false; r.testResults[0].status='failed'; r.testResults[0].assertionResults[0].status='failed'; r.numPassedTests=0; r.numFailedTests=1; r.numPassedTestSuites=0; r.numFailedTestSuites=2;" : ""}\n${scenario === "missing" ? "" : `fs.writeFileSync(${JSON.stringify(f.path)}, ${scenario === "malformed" ? "'{'" : "JSON.stringify(r)"});`}\nprocess.exit(${scenario === "fail" ? 17 : 0});\n`);
    chmodSync(npm, 0o755);
    const output = join(f.root, "step-output"); put(output, "");
    const env = { ...environment(f.root), PATH: `${join(f.root, "bin")}:${process.env.PATH}`,
      GITHUB_WORKSPACE: f.root, RUNNER_TEMP: f.root, GITHUB_RUN_ID: "123", GITHUB_RUN_ATTEMPT: "2",
      GITHUB_SHA: identity.sha, GITHUB_OUTPUT: output };
    const result = await command(process.execPath, [join(project, "scripts/verify-ci.mjs"), "offline"], { cwd: f.root, env });
    assert.equal(result.code, scenario === "pass" ? 0 : scenario === "fail" ? 17 : 1, result.stderr);
    const valid = ["pass", "fail"].includes(scenario);
    assert.equal(readFileSync(output, "utf8"), valid ? "evidence=validated\n" : "");
    assert.equal(existsSync(join(directory, "artifacts/run.json")), valid);
  });
}

test("artifact recheck rejects missing, changed or mismatched selected evidence", t => {
  for (const damage of ["missing-report", "missing-metadata", "changed-bytes", "wrong-identity"]) {
    const f = ciFixture(t); publishReport(f.root, f.execution, f.destination);
    assert.equal(validatePublished(f.root, f.execution, f.destination).success, true);
    if (damage === "missing-report") rmSync(join(f.destination, "offline.json"));
    if (damage === "missing-metadata") rmSync(join(f.destination, "run.json"));
    if (damage === "changed-bytes") put(join(f.destination, "offline.json"), JSON.stringify(f.value) + " ");
    if (damage === "wrong-identity") {
      const path = join(f.destination, "run.json"); const metadata = JSON.parse(readFileSync(path));
      metadata.identity.attempt = "1"; put(path, JSON.stringify(metadata));
    }
    assert.throws(() => validatePublished(f.root, f.execution, f.destination));
  }
});
