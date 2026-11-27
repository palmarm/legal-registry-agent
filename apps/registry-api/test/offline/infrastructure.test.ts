import { execFile } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";

const require = createRequire(import.meta.url);
const vitestPackage = require.resolve("vitest/package.json");
const vitestCli = join(dirname(vitestPackage), "vitest.mjs");
const workspace = fileURLToPath(new URL("../../", import.meta.url));
const fixtureRoots: string[] = [];

// These are runner probes, not database tests. Only generated fictional files
// are written in OS temporary directories; no repository .env is read or changed.
function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "legal-registry-vitest-"));
  fixtureRoots.push(root);
  writeFileSync(join(root, "package.json"), JSON.stringify({ type: "module" }));
  // Resolve the installed runner from the temporary project without installing anything.
  const nodeModules = dirname(dirname(vitestPackage));
  symlinkSync(nodeModules, join(root, "node_modules"), "dir");
  for (const [relativePath, contents] of Object.entries(files)) {
    const path = join(root, relativePath);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
  return root;
}

async function runVitest(root: string, suite: "offline" | "database", list = false) {
  const config = join(workspace, suite === "offline" ? "vitest.config.ts" : "vitest.database.config.ts");
  const args = [vitestCli, list ? "list" : "run", "--config", config, "--root", root];
  if (list) args.push("--filesOnly");
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
    execFile(process.execPath, args, {
      cwd: root,
      // Do not inherit database settings, NODE_OPTIONS, or real application secrets.
      env: { PATH: process.env.PATH, CI: "true", NO_COLOR: "1" },
      timeout: 20_000,
      maxBuffer: 2 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (!error) return resolve({ code: 0, stdout, stderr });
      if (typeof error.code === "number") {
        return resolve({ code: error.code, stdout, stderr });
      }
      reject(error);
    });
  });
}

function report(root: string) {
  return JSON.parse(readFileSync(join(root, ".vitest/offline.json"), "utf8")) as {
    success: boolean;
    numTotalTests: number;
    numPassedTests: number;
    numFailedTests: number;
    numPendingTests: number;
    testResults: { name: string }[];
  };
}

afterEach(() => {
  for (const root of fixtureRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("registry testing infrastructure", () => {
  test("executes typed ESM imports and writes matching console and JSON results", async () => {
    const root = fixture({
      "test/source.ts": `
        export type Citation = { source: string; version: number };
        export const approved: Citation = await Promise.resolve({ source: 'D04', version: 1 });
      `,
      "test/offline/citation.test.ts": `
        import { expect, test } from 'vitest';
        import { approved, type Citation } from '../source.ts';
        test('preserves fictional citation data across a typed ESM import', () => {
          const expected: Citation = { source: 'D04', version: 1 };
          expect(approved).toEqual(expected);
          expect(process.versions.node).toBeDefined();
        });
      `,
    });
    const result = await runVitest(root, "offline");
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toContain("citation.test.ts");
    expect(result.stdout).toMatch(/1 passed/);
    expect(report(root)).toMatchObject({
      success: true, numTotalTests: 1, numPassedTests: 1, numFailedTests: 0, numPendingTests: 0,
    });
    expect(report(root).testResults.map(({ name }) => name)).toEqual([
      join(root, "test/offline/citation.test.ts"),
    ]);
  });

  test("excludes database/unrelated probes and does not load environment files", async () => {
    const names = ["ENV", "LOCAL", "TEST", "TEST_LOCAL"];
    const files = [".env", ".env.local", ".env.test", ".env.test.local"];
    const root = fixture({
      ...Object.fromEntries(files.map((file, index) => [file, `VITE_REGISTRY_${names[index]}=fictional-value\n`])),
      "test/offline/environment.test.ts": `
        import { expect, test } from 'vitest';
        test('environment-file sentinels stay absent in Node and Vite', () => {
          for (const name of ${JSON.stringify(names)}) {
            expect(process.env['VITE_REGISTRY_' + name]).toBeUndefined();
            expect(import.meta.env['VITE_REGISTRY_' + name]).toBeUndefined();
          }
        });
      `,
      "test/database/must-not-execute.test.ts": "throw new Error('DATABASE_PROBE_EXECUTED');",
      "test/unit/must-not-execute.test.ts": "throw new Error('UNRELATED_PROBE_EXECUTED');",
    });
    const result = await runVitest(root, "offline");
    expect(result.code, result.stderr).toBe(0);
    expect(report(root)).toMatchObject({ numTotalTests: 1, numPassedTests: 1 });
    expect(report(root).testResults.map(({ name }) => name)).toEqual([
      join(root, "test/offline/environment.test.ts"),
    ]);
    expect(result.stdout + result.stderr).not.toMatch(/PROBE_EXECUTED/);
  });

  test("database discovery lists only database files without evaluating them", async () => {
    const root = fixture({
      "test/offline/offline.test.ts": "throw new Error('OFFLINE_PROBE_EXECUTED');",
      "test/database/database.test.ts": "throw new Error('DATABASE_PROBE_EXECUTED');",
      "test/unit/unrelated.test.ts": "throw new Error('UNRELATED_PROBE_EXECUTED');",
    });
    const result = await runVitest(root, "database", true);
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toContain("test/database/database.test.ts");
    expect(result.stdout).not.toContain("test/offline/offline.test.ts");
    expect(result.stdout).not.toContain("test/unit/unrelated.test.ts");
    expect(result.stdout + result.stderr).not.toMatch(/PROBE_EXECUTED/);
  });

  test.each(["offline", "database"] as const)("missing %s tests fail because discovery is empty", async (suite) => {
    const otherSuite = suite === "offline" ? "database" : "offline";
    const root = fixture({
      [`test/${otherSuite}/must-not-execute.test.ts`]: "throw new Error('WRONG_SUITE_PROBE_EXECUTED');",
    });
    const result = await runVitest(root, suite);
    expect(result.code).toBe(1);
    expect(result.stdout + result.stderr).toMatch(/No test files found/i);
    expect(result.stdout + result.stderr).not.toMatch(/PROBE_EXECUTED/);
  });

  test("a real assertion failure produces a nonzero exit and failed JSON result", async () => {
    const root = fixture({
      "test/offline/rejected.test.ts": `
        import { expect, test } from 'vitest';
        test('controlled mismatch of fictional source versions', () => {
          expect({ source: 'D04', version: 1 }).toEqual({ source: 'D06', version: 2 });
        });
      `,
    });
    const result = await runVitest(root, "offline");
    expect(result.code).toBe(1);
    expect(result.stdout + result.stderr).toMatch(/AssertionError/);
    expect(report(root)).toMatchObject({
      success: false, numTotalTests: 1, numPassedTests: 0, numFailedTests: 1, numPendingTests: 0,
    });
  });

  test("restores mocks and environment stubs and isolates modules between files", async () => {
    const root = fixture({
      "test/counter.ts": "export const counter = { value: 0 };",
      "test/offline/restoration.test.ts": `
        import { expect, test, vi } from 'vitest';
        import { counter } from '../counter.ts';
        test('first file starts with a fresh module', () => {
          expect(counter.value++).toBe(0);
          vi.spyOn(console, 'info').mockImplementation(() => {});
          vi.stubEnv('REGISTRY_FIXTURE_STATE', 'fictional');
          vi.stubGlobal('registryFixtureState', 'fictional');
        });
        test('the next case sees restored state', () => {
          expect(vi.isMockFunction(console.info)).toBe(false);
          expect(process.env.REGISTRY_FIXTURE_STATE).toBeUndefined();
          expect('registryFixtureState' in globalThis).toBe(false);
        });
      `,
      "test/offline/isolation.test.ts": `
        import { expect, test } from 'vitest';
        import { counter } from '../counter.ts';
        test('second file starts with a fresh module', () => {
          expect(counter.value++).toBe(0);
        });
      `,
    });
    const result = await runVitest(root, "offline");
    expect(result.code, result.stderr).toBe(0);
    expect(report(root)).toMatchObject({ success: true, numTotalTests: 3, numPassedTests: 3 });
  });
});
