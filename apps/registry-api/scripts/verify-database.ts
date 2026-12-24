import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertControllerChecks, controllerChecks, runDatabaseProcess, summarizeWorkerReport, type DatabaseChecks,
} from "./database-verification.ts";
import { verifyDisposableMigrations } from "./disposable-database.ts";
import { requiredWorkerTests } from "../test/helpers/database-worker-contract.ts";

const workspace = fileURLToPath(new URL("../", import.meta.url));
const vitest = fileURLToPath(new URL("../../../node_modules/vitest/vitest.mjs", import.meta.url));

async function createReportDirectory(args: string[]): Promise<string> {
  if (args.length === 2 && args[0] === "--report-dir" && args[1]) {
    const directory = resolve(args[1]);
    await mkdir(directory, { mode: 0o700 });
    return directory;
  }
  if (args.length) throw new Error("Unsupported verification arguments.");
  const root = join(workspace, ".vitest", "disposable-database");
  await mkdir(root, { recursive: true });
  return mkdtemp(join(root, "controller-"));
}

type WorkerFailure = { kind: "exit"; exitCode: number } | { kind: "timeout" | "process" | "report" };
const workerMessages: Record<WorkerFailure["kind"], string> = {
  exit: "Restricted worker process failed.",
  timeout: "Restricted worker exceeded its deadline.",
  process: "Restricted worker process failed.",
  report: "Restricted worker report is missing, stale or incomplete.",
};

export async function main(args: string[]): Promise<number> {
  const directory = await createReportDirectory(args);
  const runId = randomUUID().replaceAll("-", "");
  const checks = Object.fromEntries(controllerChecks.map(check => [check, false])) as DatabaseChecks;
  const startedAt = Date.now();
  const internal = join(directory, ".internal");
  const workerReport = join(internal, "worker.json");
  let workerFailure: WorkerFailure | undefined;
  let errors: string[] = [];
  try {
    await verifyDisposableMigrations(runId, checks, async (target, timeout, signingKeyFile) => {
      await mkdir(internal, { mode: 0o700 });
      const workerStartedAt = Date.now();
      try {
        await runDatabaseProcess([
          vitest, "run", "--config", "vitest.database.config.ts", `--outputFile.json=${workerReport}`,
        ], workspace, {
          PATH: "/usr/bin:/bin",
          REGISTRY_TEST_TARGET: JSON.stringify(target),
          REGISTRY_TEST_SIGNING_KEY_FILE: signingKeyFile,
        }, timeout);
      } catch (error) {
        if (error instanceof Error && "kind" in error && error.kind === "timeout") {
          workerFailure = { kind: "timeout" };
        } else if (error instanceof Error && "kind" in error && error.kind === "command" && "code" in error &&
          typeof error.code === "number" && Number.isInteger(error.code) && error.code > 0 && error.code <= 255) {
          workerFailure = { kind: "exit", exitCode: error.code };
        } else {
          workerFailure = { kind: "process" };
        }
      }
      const workerFinishedAt = Date.now();
      let report: ReturnType<typeof summarizeWorkerReport> | undefined;
      try {
        report = summarizeWorkerReport(JSON.parse(await readFile(workerReport, "utf8")),
          workerStartedAt, workerFinishedAt, workspace);
      } catch {
        // Read/parse/validation failures can contain raw worker data.
      }
      if (!report?.passed) workerFailure ??= { kind: "report" };
      await writeFile(join(directory, "worker-summary.json"), JSON.stringify({
        runId, startedAt: workerStartedAt, finishedAt: workerFinishedAt,
        status: !report ? "unavailable" : workerFailure ? "failed" : "passed",
        counts: report?.counts ?? null,
        requiredChecks: report?.requiredChecks ?? requiredWorkerTests.map(id => ({ id, status: "unknown" })),
      }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
      if (workerFailure) throw new Error(workerMessages[workerFailure.kind]);
    });
    assertControllerChecks(checks);
  } catch (error) {
    // Lifecycle errors carry fixed stage messages. Worker output stays out of the console.
    errors = (error instanceof AggregateError ? error.errors : [error]).map(item =>
      item instanceof Error ? item.message : "Disposable verification failed.",
    );
    if (workerFailure) errors.push(workerMessages[workerFailure.kind]);
  }
  const success = errors.length === 0;
  await writeFile(join(directory, "database.json"), JSON.stringify({
    runId, startedAt, finishedAt: Date.now(), checks, success, errors, workerFailure,
  }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  for (const error of errors) console.error(error);
  console.log(`Disposable verification ${success ? "passed" : "failed"}. Evidence: ${directory}`);
  return success ? 0 : 1;
}

if (import.meta.main) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch {
    console.error("Disposable verification setup or evidence write failed.");
    process.exitCode = 1;
  }
}
