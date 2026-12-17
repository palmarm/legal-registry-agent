import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { Writable } from "node:stream";
import { ChildProcess } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { runOperation } from "../../verify-docker.mjs";

const [root, trigger, mode] = process.argv.slice(2);
const proc = pid => {
  try {
    const f = readFileSync(`/proc/${pid}/stat`, "utf8").split(/\) /).at(-1).trim().split(/\s+/);
    return { state: f[0], group: Number(f[2]), session: Number(f[3]), exitCode: Number(f[49]) };
  } catch (error) { if (error.code === "ENOENT") return { state: "absent" }; throw error; }
};
const live = info => !["absent", "Z", "X"].includes(info.state);
const events = [], signals = [];
const originalKill = process.kill, originalUnref = ChildProcess.prototype.unref;
process.kill = function (pid, signal) {
  if (pid < 0 && ["SIGTERM", "SIGKILL"].includes(signal)) { signals.push({ group: -pid, signal, at: performance.now() }); events.push(signal); }
  return originalKill.call(process, pid, signal);
};
ChildProcess.prototype.unref = function () { events.push("unref"); return originalUnref.call(this); };
const controller = new AbortController();
let observedOutput = "", signalledReady = false;
let resolveReady, rejectReady, readyTimer;
const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
readyTimer = setTimeout(() => rejectReady(new Error("Fixture readiness deadline exceeded")), 4000);
const hard = mode === "hard-drain", success = mode === "success";
const output = new Writable({
  write(bytes, encoding, done) {
    observedOutput += bytes.toString();
    if (!signalledReady && observedOutput.includes("fixture-ready")) {
      signalledReady = true;
      clearTimeout(readyTimer); resolveReady();
      if (trigger === "cancelled") queueMicrotask(() => controller.abort());
      if (trigger === "logging") return done(Object.assign(new Error("synthetic logging failure"), { code: "ENOSPC" }));
    }
    done();
  },
  final(done) { if (!hard) done(); },
});
output.on("finish", () => events.push("log-finished"));
output.on("error", () => events.push("log-failed"));
const grace = success ? 10_000 : 300, drain = 250;
const started = performance.now();
const operation = runOperation(process.execPath, [new URL("./process-actor.mjs", import.meta.url).pathname,
  hard || success ? "single" : "leader", root, mode], {
  output, quiet: true, timeout: trigger === "timeout" ? 5000 : 10000, grace, drain, signal: controller.signal,
});
// Attach immediately so readiness assertions cannot produce an unhandled rejection.
const outcome = operation.then(result => ({ result }), error => ({ error }));
let record;
try {
  await ready;
  const { result, error } = await outcome; events.push("settled");
  if (success) {
    assert.equal(result.code, 0); assert.equal(signals.length, 0);
    assert(performance.now() - started < grace / 2, "Successful operation waited for termination");
    record = { success: true, elapsedMs: performance.now() - started };
  } else if (hard) {
    assert.equal(error.kind, "completion-timeout"); assert(output.destroyed);
    assert(error.secondary.some(entry => entry.kind === "termination-incomplete"));
    assert.deepEqual(signals.map(event => event.signal), ["SIGTERM"]);
    assert(events.indexOf("SIGTERM") < events.indexOf("unref"));
    assert(events.indexOf("unref") < events.indexOf("settled"));
    record = { primary: error.kind, hardDrain: true };
  } else {
    assert.equal(error.kind, trigger);
    const leader = JSON.parse(readFileSync(join(root, "leader.json")));
    const descendant = JSON.parse(readFileSync(join(root, "descendant.json")));
    assert.equal(leader.group, leader.pid); assert.equal(leader.session, leader.pid);
    assert.equal(descendant.group, leader.group); assert.equal(descendant.session, leader.session);
    assert(signals.every(event => event.group === leader.group));
    const term = signals.find(event => event.signal === "SIGTERM"), kill = signals.find(event => event.signal === "SIGKILL");
    assert(term && kill); assert(kill.at - term.at >= grace - 5);
    assert(events.indexOf("SIGKILL") < events.indexOf("settled"));
    assert(performance.now() - term.at < grace + drain + 2000, "Operation did not settle within its bound");
    if (mode === "silent") {
      assert(existsSync(join(root, "leader-term")));
      const log = trigger === "logging" ? "log-failed" : "log-finished";
      assert(events.indexOf(log) >= 0 && events.indexOf(log) < events.indexOf("SIGKILL"));
      assert(!error.secondary.some(entry => entry.kind === "completion-timeout"));
    }
    let observation = proc(descendant.pid);
    const deadline = performance.now() + 1000;
    while (live(observation) && performance.now() < deadline) { await delay(5); observation = proc(descendant.pid); }
    assert(!live(observation), "Owned descendant is still running");
    if (observation.state === "Z") assert.equal(observation.exitCode & 127, mode === "graceful" ? 0 : 9);
    record = { primary: error.kind, mode, descendant: descendant.pid, observation };
  }
} finally {
  clearTimeout(readyTimer); controller.abort();
  process.kill = originalKill; ChildProcess.prototype.unref = originalUnref;
  // The independent Python subreaper owns emergency kill/reaping even if this case fails.
}
writeFileSync(join(root, "result.json"), JSON.stringify({ ...record, events, signals }));
