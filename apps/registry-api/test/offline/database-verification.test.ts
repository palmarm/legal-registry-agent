import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Duplex } from "node:stream";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { expect, test, vi } from "vitest";
import * as databaseVerification from "../../scripts/database-verification.ts";
import {
  assertControllerChecks, commandBudget, controllerChecks,
  runDatabaseProcess, summarizeWorkerReport, withTeardown,
} from "../../scripts/database-verification.ts";
import { migrationEnvironment, withSessionShutdown } from "../../scripts/disposable-database.ts";
import * as disposableDatabase from "../../scripts/disposable-database.ts";
import { main } from "../../scripts/verify-database.ts";
import { matterApiTests, requiredWorkerSuites, requiredWorkerTests } from "../helpers/database-worker-contract.ts";

const workspace = fileURLToPath(new URL("../../", import.meta.url));
const expected = { runId: "123456789abc4def8abc123456789abc", host: "127.0.0.1", port: 15432 } as const;

function workerReport(names: readonly string[] = requiredWorkerTests, status = "passed") {
  const testResults = Object.entries(requiredWorkerSuites).flatMap(([file, required]) => {
    const assertionResults = names.filter(name => required.includes(name)).map(fullName => ({ fullName, status }));
    return assertionResults.length ? [{ name: `test/database/${file}`, status: "passed", assertionResults }] : [];
  });
  return {
    startTime: 20,
    success: true,
    numTotalTestSuites: testResults.length,
    numPassedTestSuites: testResults.length,
    numFailedTestSuites: 0,
    numPendingTestSuites: 0,
    numTotalTests: names.length,
    numPassedTests: status === "passed" ? names.length : 0,
    numFailedTests: 0,
    numPendingTests: status === "skipped" ? names.length : 0,
    numTodoTests: status === "todo" ? names.length : 0,
    testResults,
  };
}

test("accepts current evidence with every required worker and controller check", () => {
  expect(summarizeWorkerReport(workerReport(), 10, 30, workspace)).toEqual({
    passed: true,
    counts: { passed: requiredWorkerTests.length, failed: 0, skipped: 0, todo: 0 },
    requiredChecks: requiredWorkerTests.map(id => ({ id, status: "passed" })),
  });
  expect(() => assertControllerChecks(Object.fromEntries(controllerChecks.map(name => [name, true])))).not.toThrow();
});

test("rejects a successful report that omits a required database test", () => {
  const incomplete = workerReport(requiredWorkerTests.filter(id => id !== requiredWorkerTests[1]));
  expect(summarizeWorkerReport(incomplete, 10, 30, workspace)).toMatchObject({ passed: false,
    requiredChecks: requiredWorkerTests.map((id, index) => ({ id, status: index === 1 ? "missing" : "passed" })) });
});

test("requires matter creation evidence from its designated worker file", () => {
  const report = workerReport();
  report.testResults[1].name = "test/database/unrelated.test.ts";
  const summary = summarizeWorkerReport(report, 10, 30, workspace);
  expect(summary.passed).toBe(false);
  expect(summary.requiredChecks).toContainEqual({ id: matterApiTests[0], status: "missing" });
});

test.each(["skipped", "todo"])("rejects a successful report with a %s required test", status => {
  const incomplete = workerReport();
  incomplete.testResults[0].assertionResults[1].status = status;
  incomplete.numPassedTests--;
  if (status === "skipped") incomplete.numPendingTests++;
  else incomplete.numTodoTests++;
  expect(summarizeWorkerReport(incomplete, 10, 30, workspace)).toMatchObject({ passed: false,
    counts: { [status]: 1 },
    requiredChecks: requiredWorkerTests.map((id, index) => ({ id, status: index === 1 ? status : "passed" })) });
});

test("rejects empty discovery, stale evidence and a missing report", () => {
  const empty = { ...workerReport([]), success: false, numTotalTestSuites: 0, numPassedTestSuites: 0, testResults: [] };
  expect(summarizeWorkerReport(empty, 10, 30, workspace).passed).toBe(false);
  expect(() => summarizeWorkerReport(workerReport(), 21, 30, workspace)).toThrow("Stale");
  expect(() => summarizeWorkerReport({}, 10, 30, workspace)).toThrow("Malformed");
});

test("rejects inconsistent counts and repeated required checks", () => {
  expect(() => summarizeWorkerReport({ ...workerReport(), numFailedTests: 1 }, 10, 30, workspace)).toThrow("counts");
  expect(() => summarizeWorkerReport(workerReport([...requiredWorkerTests, requiredWorkerTests[0]]),
    10, 30, workspace)).toThrow("repeats");
});

test("accepts passing nested suites without equating suite totals with file count", () => {
  const nested = { ...workerReport(), numTotalTestSuites: 4, numPassedTestSuites: 4 };
  expect(summarizeWorkerReport(nested, 10, 30, workspace).passed).toBe(true);
});

test("fails closed on missing, malformed and inconsistent suite totals", () => {
  const report = workerReport();
  expect(() => summarizeWorkerReport({ ...report, numPendingTestSuites: undefined }, 10, 30, workspace)).toThrow("Malformed");
  expect(() => summarizeWorkerReport({ ...report, numFailedTestSuites: -1 }, 10, 30, workspace)).toThrow("Malformed");
  expect(() => summarizeWorkerReport({ ...report, numTotalTestSuites: 4 }, 10, 30, workspace)).toThrow("suite totals");
  expect(() => summarizeWorkerReport({ ...report, numTotalTestSuites: 0, numPassedTestSuites: 0 },
    10, 30, workspace)).toThrow("suite totals");
});

test("CI uploads only the four explicitly approved report files", async () => {
  const workflow = await readFile(new URL("../../../../.github/workflows/ci.yml", import.meta.url), "utf8");
  const paths = workflow.split(/^      - name:/m).filter(step => step.includes("uses: actions/upload-artifact@"))
    .map(step => step.match(/^          path: \|\n((?: {12,}\S[^\n]*\n)+)/m)?.[1].trim().split(/\n +/));
  const ci = "${{ runner.temp }}/registry-ci-${{ github.run_id }}-${{ github.run_attempt }}/artifacts/";
  const db = "${{ runner.temp }}/registry-db-${{ github.run_id }}-${{ github.run_attempt }}/";
  expect(paths).toEqual([
    [ci + "run.json", ci + "offline.json"],
    [db + "database.json", db + "worker-summary.json"],
  ]);
});

test.each(controllerChecks)("rejects a missing or failed %s controller check", check => {
  const checks = Object.fromEntries(controllerChecks.map(name => [name, true]));
  delete checks[check];
  expect(() => assertControllerChecks(checks)).toThrow("controller checks");
  checks[check] = false;
  expect(() => assertControllerChecks(checks)).toThrow("controller checks");
});

test("caps each command by the remaining phase budget and blocks work after expiry", () => {
  expect(commandBudget(200, 20, 100)).toBe(20);
  expect(commandBudget(200, 20, 195)).toBe(5);
  expect(() => commandBudget(200, 20, 200)).toThrow("deadline exceeded");
});

test.each([
  ["timeout", "setInterval(() => {}, 100)", 300],
  ["command", "process.exitCode = 7", 3_000],
] as const)("awaits cleanup after the restricted process fails by %s", async (kind, script, timeout) => {
  let cleaned = false;
  const cleanup = vi.fn(async () => {
    await new Promise<void>(resolve => setImmediate(resolve));
    cleaned = true;
  });
  await expect(withTeardown(
    () => runDatabaseProcess(["--eval", script], workspace, { PATH: "/usr/bin:/bin" }, timeout), cleanup,
  )).rejects.toMatchObject({ kind });
  expect(cleanup).toHaveBeenCalledOnce();
  expect(cleaned).toBe(true);
});

test.each([
  ["passed", "passed", "passed"],
  ["failed", "failed", "failed"],
  ["exit-after-pass", "failed", "passed"],
  ["skipped", "failed", "skipped"],
  ["incomplete", "failed", "missing"],
  ["pending-suite", "failed", "passed"],
  ["contradictory-suites", "unavailable", "unknown"],
  ["malformed", "unavailable", "unknown"],
  ["missing", "unavailable", "unknown"],
])("publishes only safe evidence for a %s worker report", async (scenario, summaryStatus, checkStatus) => {
  const root = await mkdtemp(join(tmpdir(), "registry-worker-publication-"));
  const directory = join(root, "report");
  const rawPath = join(directory, ".internal", "worker.json");
  const keyFile = join(root, "worker-signing.key");
  const credential = "fictional-credential";
  const connection = `postgresql://runner:${credential}@127.0.0.1:15432/test`;
  const output = "fictional-worker-output";
  const stack = `Error: ${connection}\n    at ${output}`;
  const lifecycle = vi.spyOn(disposableDatabase, "verifyDisposableMigrations").mockImplementationOnce(
    async (runId, checks, executeWorker) => {
      await executeWorker({ ...expected, runId, database: "test", user: "runner", password: credential }, 3_000, keyFile);
      for (const id of controllerChecks) checks[id] = true;
    },
  );
  const worker = vi.spyOn(databaseVerification, "runDatabaseProcess").mockImplementationOnce(async (args, _cwd, env) => {
    expect(args).toContain(`--outputFile.json=${rawPath}`);
    expect(env).toEqual({
      PATH: "/usr/bin:/bin", REGISTRY_TEST_TARGET: expect.any(String), REGISTRY_TEST_SIGNING_KEY_FILE: keyFile,
    });
    if (scenario === "missing") return;
    if (scenario === "malformed") {
      await writeFile(rawPath, stack);
      return;
    }
    const fixture = workerReport(scenario === "incomplete" ?
      requiredWorkerTests.filter(id => id !== requiredWorkerTests[1]) : requiredWorkerTests);
    fixture.startTime = Date.now();
    if (scenario === "failed" || scenario === "skipped") {
      fixture.testResults[0].assertionResults[1].status = scenario;
      fixture.numPassedTests--;
      if (scenario === "failed") {
        fixture.success = false;
        fixture.numPassedTestSuites--;
        fixture.numFailedTestSuites = 1;
        fixture.testResults[0].status = "failed";
        fixture.numFailedTests++;
      } else {
        fixture.numPendingTests++;
      }
    }
    if (scenario === "pending-suite") {
      fixture.numTotalTestSuites++;
      fixture.numPendingTestSuites++;
    } else if (scenario === "contradictory-suites") {
      fixture.numPassedTestSuites = 0;
      fixture.numFailedTestSuites = 1;
    }
    await writeFile(rawPath, JSON.stringify({ ...fixture, output, snapshot: { credential }, testResults:
      fixture.testResults.map(file => ({ ...file, message: connection, assertionResults:
        file.assertionResults.map(test => ({ ...test, failureMessages: [stack], meta: { output } })) })) }));
    if (scenario === "failed" || scenario === "exit-after-pass") {
      throw Object.assign(new Error(stack), { kind: "command", code: 7 });
    }
  });
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const consoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    const passed = summaryStatus === "passed";
    await expect(main(["--report-dir", directory])).resolves.toBe(passed ? 0 : 1);
    const controller = await readFile(join(directory, "database.json"), "utf8");
    const report = JSON.parse(controller);
    const summary = await readFile(join(directory, "worker-summary.json"), "utf8");
    const counts = summaryStatus === "unavailable" ? null : {
      passed: requiredWorkerTests.length - (["passed", "exit-after-pass", "pending-suite"].includes(scenario) ? 0 : 1),
      failed: scenario === "failed" ? 1 : 0,
      skipped: scenario === "skipped" ? 1 : 0,
      todo: 0,
    };
    expect(JSON.parse(summary)).toEqual({ runId: report.runId, startedAt: expect.any(Number), finishedAt: expect.any(Number),
      status: summaryStatus, counts, requiredChecks: requiredWorkerTests.map((id, index) => ({
        id, status: index === 1 ? checkStatus : summaryStatus === "unavailable" ? "unknown" : "passed",
      })) });
    expect(report.success).toBe(passed);
    expect(report.workerFailure).toEqual(passed ? undefined : scenario === "failed" || scenario === "exit-after-pass" ?
      { kind: "exit", exitCode: 7 } : { kind: "report" });
    const publication = summary + controller + JSON.stringify([...consoleError.mock.calls, ...consoleLog.mock.calls]);
    for (const sentinel of [credential, connection, output, "failureMessages", keyFile]) {
      expect(publication).not.toContain(sentinel);
    }
  } finally {
    consoleError.mockRestore();
    consoleLog.mockRestore();
    worker.mockRestore();
    lifecycle.mockRestore();
    await rm(root, { recursive: true, force: true });
  }
});

test("retains the primary error and a separate teardown failure", async () => {
  const primary = new Error("fictional migration failure");
  const cleanup = new Error("fictional cleanup failure");
  await expect(withTeardown(
    async () => { throw primary; }, async () => { throw cleanup; },
  )).rejects.toMatchObject({ errors: [primary, cleanup] });
});

test.each([false, true])("forces shutdown of an unresponsive PostgreSQL peer, primary failure %s", async fails => {
  let started = false;
  let terminateReceived = false;
  let fixtureClosed = false;
  // Exercise the installed pg client's actual end() using an in-memory peer
  // that speaks enough PostgreSQL protocol to finish a query, then never EOFs.
  const transport = Object.assign(new Duplex({
    read() {},
    write(bytes: Buffer, _encoding, done) {
      if (!started) {
        started = true;
        this.push(Buffer.from("5200000008000000005a0000000549", "hex")); // AuthenticationOk, ReadyForQuery
      } else if (bytes[0] === 0x51) {
        this.push(Buffer.from("430000000d53454c4543542031005a0000000549", "hex")); // CommandComplete, ReadyForQuery
      } else if (bytes[0] === 0x58) {
        terminateReceived = true;
      }
      done();
    },
  }), {
    setNoDelay() {},
    connect() { queueMicrotask(() => transport.emit("connect")); },
  });
  const client = new pg.Client({
    host: "127.0.0.1", port: 15432, user: "fictional", database: "fictional", stream: () => transport,
    password: "fictional", ssl: false, connectionTimeoutMillis: 2_000, query_timeout: 2_000,
  });
  client.on("error", () => {});
  const fallback = setTimeout(() => { fixtureClosed = true; transport.destroy(); }, 3_000);
  const primary = new Error("fictional operation error");
  const teardown = vi.fn(async () => {
    expect(terminateReceived).toBe(true);
    expect(transport.destroyed).toBe(true);
    expect(fixtureClosed).toBe(false);
  });
  try {
    await client.connect();
    await client.query("SELECT 1");
    const result = withTeardown(
      () => withSessionShutdown(client, performance.now() + 300, async () => {
        if (fails) throw primary;
      }),
      teardown,
    );
    const shutdown = expect.objectContaining({ message: "PostgreSQL session shutdown exceeded the execution deadline." });
    if (fails) await expect(result).rejects.toMatchObject({ errors: [primary, shutdown] });
    else await expect(result).rejects.toEqual(shutdown);
    expect(teardown).toHaveBeenCalledOnce();
  } finally {
    clearTimeout(fallback);
    transport.destroy();
  }
});

test("preserves the worker exit code in database.json after group termination and failed cleanup", async () => {
  const root = await mkdtemp(join(tmpdir(), "registry-worker-exit-"));
  const identity = join(root, "identity");
  const term = join(root, "term");
  const descendant = `
    const fs = require("node:fs");
    process.on("SIGTERM", () => fs.writeFileSync(${JSON.stringify(term)}, "received"));
    const stat = fs.readFileSync("/proc/self/stat", "utf8").split(") ").at(-1).split(" ");
    fs.writeFileSync(${JSON.stringify(identity)}, JSON.stringify({pid: process.pid, group: stat[2], start: stat[19]}));
    process.send("ready", () => process.disconnect());
    setInterval(() => {}, 100);
  `;
  const leader = `
    const child = require("node:child_process").spawn(process.execPath, ["--eval", ${JSON.stringify(descendant)}],
      {stdio: ["ignore", "ignore", "ignore", "ipc"]});
    child.once("message", () => process.stderr.write("fictional worker output", () => process.exit(7)));
  `;
  function descendantState() {
    if (!existsSync(identity)) return;
    const { pid, group, start } = JSON.parse(readFileSync(identity, "utf8"));
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ").at(-1)?.split(" ");
      if (stat && stat[2] === group && stat[19] === start && !["Z", "X"].includes(stat[0])) return pid as number;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const teardown = vi.fn(async () => {
    expect(existsSync(identity)).toBe(true);
    // TERM handler ignores the signal, so escalation must complete before teardown.
    expect(readFileSync(term, "utf8")).toBe("received");
    await expect.poll(descendantState, { timeout: 500 }).toBeUndefined();
    throw new Error("Fictional cleanup failure.");
  });
  const lifecycle = vi.spyOn(disposableDatabase, "verifyDisposableMigrations").mockImplementationOnce(
    (runId, _checks, executeWorker) => withTeardown(async () => {
      try {
        await executeWorker({ ...expected, runId, database: "test", user: "runner", password: "fictional-secret" },
          3_000, join(root, "worker-signing.key"));
      } catch {
        throw new Error("Fictional lifecycle worker stage failure.");
      }
    }, teardown),
  );
  const runChild = databaseVerification.runDatabaseProcess;
  const worker = vi.spyOn(databaseVerification, "runDatabaseProcess").mockImplementationOnce(
    (_args, cwd, env, timeout) => runChild(["--eval", leader], cwd, env, timeout),
  );
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const consoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
  const directory = join(root, "report");
  try {
    await expect(main(["--report-dir", directory])).resolves.toBe(1);
    const report = await readFile(join(directory, "database.json"), "utf8");
    expect(JSON.parse(report)).toMatchObject({
      success: false,
      errors: ["Fictional lifecycle worker stage failure.", "Fictional cleanup failure.", "Restricted worker process failed."],
      workerFailure: { kind: "exit", exitCode: 7 },
    });
    expect(report).not.toMatch(/fictional-secret|fictional worker output|Operation command/);
    expect(teardown).toHaveBeenCalledOnce();
  } finally {
    consoleError.mockRestore();
    consoleLog.mockRestore();
    worker.mockRestore();
    lifecycle.mockRestore();
    const remaining = descendantState();
    if (remaining) {
      try { process.kill(remaining, "SIGKILL"); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error; }
    }
    await rm(root, { recursive: true, force: true });
  }
});

test.each([
  ["timeout", 7, "timeout"],
  ["command", "7", "process"],
  ["process", "fictional-secret", "process"],
])("reports a %s worker failure without an invented exit code", async (kind, code, reportedKind) => {
  const root = await mkdtemp(join(tmpdir(), "registry-worker-evidence-"));
  const lifecycle = vi.spyOn(disposableDatabase, "verifyDisposableMigrations").mockImplementationOnce(
    (runId, _checks, executeWorker) => executeWorker({ ...expected, runId, database: "test", user: "runner",
      password: "fictional-secret" }, 3_000, join(root, "worker-signing.key")),
  );
  const worker = vi.spyOn(databaseVerification, "runDatabaseProcess").mockRejectedValueOnce(
    Object.assign(new Error("fictional-secret"), { kind, code }),
  );
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const consoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
  const directory = join(root, "report");
  try {
    await expect(main(["--report-dir", directory])).resolves.toBe(1);
    const report = await readFile(join(directory, "database.json"), "utf8");
    expect(JSON.parse(report).workerFailure).toEqual({ kind: reportedKind });
    expect(report).not.toContain("fictional-secret");
  } finally {
    consoleError.mockRestore();
    consoleLog.mockRestore();
    worker.mockRestore();
    lifecycle.mockRestore();
    await rm(root, { recursive: true, force: true });
  }
});

test("explicitly disables Prisma Checkpoint in the migration environment", async () => {
  vi.stubEnv("DATABASE_URL", "fictional redirect");
  vi.stubEnv("CHECKPOINT_DISABLE", "");
  const env = migrationEnvironment("/tmp/fictional-home", {
    ...expected,
    database: `legal_registry_test_${expected.runId}`,
    migrationRole: { username: `legal_registry_owner_${expected.runId}`, password: "fictional-owner" },
    testRole: { username: `legal_registry_runner_${expected.runId}`, password: "fictional-runner" },
  }, expected);
  expect(Object.keys(env).sort()).toEqual([
    "CHECKPOINT_DISABLE", "HOME", "PATH", "PRISMA_HIDE_UPDATE_MESSAGE",
    "REGISTRY_MIGRATION_EXPECTED", "REGISTRY_MIGRATION_TARGET",
  ]);
  await runDatabaseProcess(["--eval",
    "if (process.env.CHECKPOINT_DISABLE !== '1' || 'DATABASE_URL' in process.env) process.exitCode = 1;"],
  workspace, env, 3_000);
});
