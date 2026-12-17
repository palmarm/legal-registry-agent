import assert from "node:assert/strict";
import { resolve, sep } from "node:path";
import * as z from "zod";
import { runOperation } from "../../../scripts/verify-docker.mjs";
import { requiredWorkerTests } from "../test/helpers/database-worker-contract.ts";

export const controllerChecks = [
  "ownedTarget", "verifiedSessions", "migration", "migrationHistoryAndObjects",
  "repeatDeployment", "restrictedGrants", "worker", "cleanup",
] as const;
export type DatabaseChecks = Record<typeof controllerChecks[number], boolean>;

export function commandBudget(deadline: number, limit: number, now = performance.now()): number {
  const remaining = Math.floor(deadline - now);
  if (remaining <= 0) throw new Error("Disposable database phase deadline exceeded.");
  return Math.min(limit, remaining);
}

// Own the worker/Prisma process group. The existing Linux supervisor bounds
// termination and pipe drainage even when a descendant holds the pipes.
export async function runDatabaseProcess(
  args: string[], cwd: string, env: NodeJS.ProcessEnv, timeout: number,
): Promise<void> {
  await runOperation(process.execPath, args, {
    cwd, env, quiet: true, timeout, grace: 1_000, drain: 1_000,
  });
}

export async function withTeardown<Result>(
  run: () => Promise<Result>, cleanup: () => Promise<void>,
): Promise<Result> {
  let failed = false;
  let primary: unknown;
  try {
    return await run();
  } catch (error) {
    failed = true;
    primary = error;
    throw error;
  } finally {
    try {
      await cleanup();
    } catch (error) {
      if (failed) throw new AggregateError([primary, error], "Database verification and cleanup failed.");
      throw error;
    }
  }
}

export function assertControllerChecks(checks: Partial<DatabaseChecks>): void {
  assert(controllerChecks.every(check => checks[check] === true), "Required database controller checks did not pass.");
}

const testStatus = z.enum(["passed", "failed", "skipped", "todo", "pending"]);
const testCount = z.number().int().nonnegative();
const workerReport = z.object({
  startTime: testCount,
  success: z.boolean(),
  numTotalTestSuites: testCount,
  numPassedTestSuites: testCount,
  numFailedTestSuites: testCount,
  numPendingTestSuites: testCount,
  numTotalTests: testCount,
  numPassedTests: testCount,
  numFailedTests: testCount,
  numPendingTests: testCount,
  numTodoTests: testCount,
  testResults: z.array(z.object({
    name: z.string(),
    status: z.enum(["passed", "failed"]),
    assertionResults: z.array(z.object({ fullName: z.string(), status: testStatus })),
  })),
});

export function summarizeWorkerReport(input: unknown, startedAt: number, finishedAt: number, workspace: string) {
  const parsed = workerReport.safeParse(input);
  assert(parsed.success, "Malformed database worker report.");
  const report = parsed.data;
  assert(report.startTime >= startedAt && report.startTime <= finishedAt, "Stale database worker report.");
  // Vitest counts each file suite and its nested suites, but testResults lists files only.
  const fileCount = report.testResults.length;
  const { numTotalTestSuites, numPassedTestSuites, numFailedTestSuites, numPendingTestSuites } = report;
  assert(numTotalTestSuites === numPassedTestSuites + numFailedTestSuites + numPendingTestSuites &&
    numTotalTestSuites >= fileCount && (fileCount > 0 || numTotalTestSuites === 0),
  "Database worker suite totals are inconsistent.");
  const folder = resolve(workspace, "test/database") + sep;
  const files = new Set<string>();
  const required = new Map<string, z.infer<typeof testStatus>>();
  const counts = { passed: 0, failed: 0, skipped: 0, todo: 0 };
  let passedFiles = fileCount > 0;
  for (const file of report.testResults) {
    const path = resolve(workspace, file.name);
    assert(path.startsWith(folder) && path.endsWith(".test.ts") && !files.has(path),
      "Database worker report contains an unexpected suite.");
    files.add(path);
    passedFiles &&= file.status === "passed" && file.assertionResults.length > 0;
    for (const test of file.assertionResults) {
      counts[test.status === "pending" ? "skipped" : test.status]++;
      if (path === resolve(folder, "migrations.test.ts") && requiredWorkerTests.some(id => id === test.fullName)) {
        assert(!required.has(test.fullName), "Database worker report repeats a required check.");
        required.set(test.fullName, test.status);
      }
    }
  }
  assert(counts.passed + counts.failed + counts.skipped + counts.todo === report.numTotalTests &&
    counts.passed === report.numPassedTests && counts.failed === report.numFailedTests &&
    counts.skipped === report.numPendingTests && counts.todo === report.numTodoTests,
  "Database worker report counts do not match executed checks.");
  // With passWithNoTests disabled, Vitest's success flag ignores pending suites.
  const reporterSuccess = fileCount > 0 && numFailedTestSuites === 0 && counts.failed === 0;
  assert(report.success === reporterSuccess &&
    (!report.success || report.testResults.every(file => file.status === "passed")),
  "Database worker success flag contradicts its results.");
  const requiredChecks = requiredWorkerTests.map(id => ({ id, status: required.get(id) ?? "missing" as const }));
  const passed = report.success && passedFiles && numPendingTestSuites === 0 &&
    counts.failed === 0 && counts.skipped === 0 && counts.todo === 0 &&
    requiredChecks.every(check => check.status === "passed");
  return { passed, counts, requiredChecks };
}
