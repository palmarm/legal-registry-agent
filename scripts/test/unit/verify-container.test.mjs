import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import { readFileSync, rmSync } from "node:fs";
import { digest, inspectReport, normalizeSuites, workspaceInventory, verifyWorkspaces } from "../../verify-container.mjs";
import { temporary, put } from "../fixtures/common.mjs";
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
