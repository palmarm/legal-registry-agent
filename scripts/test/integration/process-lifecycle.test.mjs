import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import { temporary, command, json, project } from "../fixtures/common.mjs";

for (const [trigger, mode] of [
  ["timeout", "silent"], ["cancelled", "silent"], ["logging", "silent"],
  ["cancelled", "graceful"], ["cancelled", "pipes"],
  ["none", "hard-drain"], ["none", "success"],
]) test(`process lifecycle: ${trigger}, ${mode}`, async t => {
  assert.equal(process.platform, "linux", "Required process integration is supported on Linux/WSL");
  const root = temporary(t);
  const result = await command("python3", [join(project, "scripts/test/fixtures/subreaper.py"), root,
    process.execPath, join(project, "scripts/test/fixtures/process-case.mjs"), root, trigger, mode],
  { cwd: root, timeout: 40_000 });
  assert.equal(result.code, 0, result.stdout + result.stderr);
  const supervision = json(join(root, "supervision.json"));
  assert.equal(supervision.remainingChildren, false); assert.deepEqual(supervision.emergencyKilled, []);
  const evidence = json(join(root, "result.json"));
  if (["silent", "graceful", "pipes"].includes(mode)) {
    assert.equal(evidence.primary, trigger);
    assert(supervision.reaped.some(entry => entry.pid === evidence.descendant));
  }
});
