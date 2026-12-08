import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { run } from "node:test";
import { tap } from "node:test/reporters";

// Required files come explicitly from the package script, never from discovery
// or the resulting counts. Process isolation supplies entryFile for imported tests.
const files = process.argv.slice(2).map(file => resolve(file));
assert(files.length && new Set(files).size === files.length, "Expected unique required test files.");
for (const file of files) {
  const checked = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (checked.error || checked.status !== 0) {
    process.exitCode = 1;
    throw new Error(`Required test file failed syntax/existence check: ${file}`, { cause: checked.error });
  }
}

const evidence = new Map(files.map(file => [file, { passed: 0, summaries: [] }]));
let finalSummary;
async function* observed(events) {
  for await (const event of events) {
    const { type, data } = event;
    if (type === "test:pass" && data.entryFile && data.details.type === "test" && !data.skip && !data.todo) {
      const entry = evidence.get(resolve(data.entryFile));
      assert(entry, "Unexpected test entry file.");
      entry.passed++;
    }
    if (type === "test:summary") {
      if (data.file === undefined) {
        assert(!finalSummary, "Duplicate final test summary.");
        finalSummary = data;
      } else {
        const entry = evidence.get(resolve(data.file));
        assert(entry, "Unexpected test summary file.");
        entry.summaries.push(data);
      }
    }
    yield event;
  }
}

// Consume one native execution, retaining native diagnostics. A passing file
// wrapper has no entryFile and cannot supply this per-entry execution evidence.
// stdout belongs to the invoking npm/shell pipeline; closing it here can break
// the aggregate's next command with EPIPE.
await pipeline(run({ files, isolation: "process", concurrency: 1, timeout: 120_000 }), observed, tap, process.stdout, { end: false });
for (const [file, { passed, summaries }] of evidence) {
  const summary = summaries[0];
  if (summaries.length !== 1 || summary.success !== true || passed === 0 || summary.counts.passed !== passed) {
    console.error(`Required test execution incomplete or unsuccessful: ${file} (executed passes: ${passed}).`);
    process.exitCode = 1;
  }
}
if (finalSummary?.success !== true) {
  console.error("Required successful final test summary was not received.");
  process.exitCode = 1;
}
