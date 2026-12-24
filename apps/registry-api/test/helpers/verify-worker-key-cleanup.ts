import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { controllerChecks, runDatabaseProcess, type DatabaseChecks } from "../../scripts/database-verification.ts";
import { verifyDisposableMigrations } from "../../scripts/disposable-database.ts";

const workspace = fileURLToPath(new URL("../../", import.meta.url));
const worker = `
  const { randomBytes } = require("node:crypto");
  const { writeFileSync } = require("node:fs");
  writeFileSync(process.env.REGISTRY_TEST_SIGNING_KEY_FILE, randomBytes(32).toString("hex") + "\\n",
    { mode: 0o600, flag: "wx" });
  if (process.env.REGISTRY_TEST_KILL_WORKER === "1") process.kill(process.pid, "SIGKILL");
`;

// Run in isolation with the Docker-backed controller. This worker has no Vitest
// hooks, so only the controller can remove its key in either control.
for (const killWorker of [false, true]) {
  const runId = randomUUID().replaceAll("-", "");
  const checks = Object.fromEntries(controllerChecks.map(name => [name, false])) as DatabaseChecks;
  let keyFile: string | undefined;
  let keyWrittenPrivately = false;
  let failure: unknown;
  try {
    await verifyDisposableMigrations(runId, checks, async (_target, timeout, path) => {
      keyFile = path;
      assert.equal(statSync(dirname(path)).mode & 0o777, 0o700);
      try {
        await runDatabaseProcess(["--eval", worker], workspace, {
          PATH: "/usr/bin:/bin",
          REGISTRY_TEST_SIGNING_KEY_FILE: path,
          REGISTRY_TEST_KILL_WORKER: killWorker ? "1" : "0",
        }, timeout);
      } finally {
        if (existsSync(path)) {
          const info = statSync(path);
          keyWrittenPrivately = info.isFile() && info.size === 65 && (info.mode & 0o777) === 0o600;
        }
      }
    });
  } catch (error) {
    failure = error;
  }
  if (killWorker) {
    assert(failure instanceof Error);
    assert.equal(failure.message, `Disposable database failed during restricted worker (run ${runId}).`);
  } else {
    assert.equal(failure, undefined);
  }
  assert(keyFile && keyWrittenPrivately, "The worker did not create a private signing key.");
  assert(!existsSync(keyFile) && !existsSync(dirname(keyFile)), "The controller left its signing-key directory.");
  assert.equal(checks.worker, !killWorker);
  assert.equal(checks.cleanup, true);
  console.log(JSON.stringify({ runId, termination: killWorker ? "SIGKILL" : "normal",
    keyWrittenPrivately, scratchRemoved: true, checks }));
}
