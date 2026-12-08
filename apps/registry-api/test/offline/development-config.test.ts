import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { chmod, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getDatabaseUrl } from "../../src/config/database.ts";

// All helper reads are mocked before import; the real root .env is never opened.
vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return { ...fs, readFileSync: vi.fn() };
});

const roots: string[] = [];
const settings = "POSTGRES_DB=fictional_dev\nPOSTGRES_USER=fictional_user\nPOSTGRES_PORT=5434\n";
const fixturePassword = "fictional-existing-value";

async function initialize(source?: string, initialMode = 0o600) {
  const root = await mkdtemp(join(tmpdir(), "registry-dev-config-"));
  roots.push(root);
  const path = join(root, ".env");
  if (source !== undefined) {
    await writeFile(path, source, { mode: 0o600 });
    await chmod(path, initialMode);
    expect((await stat(path)).mode & 0o777).toBe(initialMode);
  }
  const guide = await readFile(new URL("../../../../docs/development-setup.md", import.meta.url), "utf8");
  const script = guide.match(/node --input-type=module <<'NODE'\n([\s\S]*?)\nNODE/);
  if (!script) throw new Error("Development setup credential initialization procedure missing.");
  const result = await new Promise<{ code: number; output: string }>((resolve, reject) => {
    execFile(process.execPath, ["--input-type=module", "--eval", script[1]], {
      cwd: root,
      env: { PATH: process.env.PATH },
      timeout: 5_000,
    }, (error, stdout, stderr) => {
      if (!error) return resolve({ code: 0, output: stdout + stderr });
      if (typeof error.code === "number") {
        return resolve({ code: error.code, output: stdout + stderr });
      }
      reject(error);
    });
  });
  return { ...result, path };
}

beforeEach(() => {
  vi.mocked(readFileSync).mockReturnValue(settings + `POSTGRES_PASSWORD=${fixturePassword}\n`);
});

afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })));
});

describe("development configuration", () => {
  test("the template requires password initialization and agrees with Compose's host port", async () => {
    const template = parseEnv(await readFile(new URL("../../../../.env.example", import.meta.url), "utf8"));
    const compose = await readFile(new URL("../../../../compose.yaml", import.meta.url), "utf8");
    expect(template.POSTGRES_PASSWORD).toBe("");
    expect(template.POSTGRES_PORT).toBe("5434");
    expect(compose).toContain('127.0.0.1:${POSTGRES_PORT:-5434}:5432');
    expect(compose).toContain('${POSTGRES_PASSWORD:?');
  });

  test.each(["missing", "empty"])("rejects a %s password even with ambient settings present", kind => {
    vi.stubEnv("POSTGRES_PASSWORD", fixturePassword);
    vi.stubEnv("DATABASE_URL", "ignored-fictional-setting");
    vi.mocked(readFileSync).mockReturnValue(settings + (kind === "empty" ? "POSTGRES_PASSWORD=\n" : ""));
    expect(() => getDatabaseUrl()).toThrow("Missing required setting POSTGRES_PASSWORD in the root .env.");
  });

  test("file settings override conflicting shell settings without a database connection", () => {
    vi.stubEnv("POSTGRES_PORT", "5433");
    vi.stubEnv("POSTGRES_DB", "different_fictional_db");
    vi.stubEnv("POSTGRES_USER", "different_fictional_user");
    vi.stubEnv("POSTGRES_PASSWORD", "different-fictional-value");
    vi.stubEnv("DATABASE_URL", "ignored-fictional-setting");
    const url = new URL(getDatabaseUrl());
    expect(url.hostname).toBe("127.0.0.1");
    expect(url.port).toBe("5434");
    expect(url.pathname).toBe("/fictional_dev");
    expect(decodeURIComponent(url.username)).toBe("fictional_user");
    expect(decodeURIComponent(url.password)).toBe(fixturePassword);
    expect(readFileSync).toHaveBeenCalledOnce();
  });

  test.each(["5432", "5433", "65432"])("preserves the existing generic TCP port policy for %s", port => {
    vi.mocked(readFileSync).mockReturnValue(
      settings.replace("5434", port) + `POSTGRES_PASSWORD=${fixturePassword}\n`,
    );
    expect(new URL(getDatabaseUrl()).port).toBe(port);
  });

  test("unreadable configuration fails with a controlled error", () => {
    vi.mocked(readFileSync).mockImplementation(() => { throw new Error(fixturePassword); });
    expect(() => getDatabaseUrl()).toThrow("Cannot read the repository root .env.");
  });

  test("initializes only a canonical empty password without printing it", async () => {
    const source = settings + "POSTGRES_PASSWORD=\n";
    const result = await initialize(source, 0o644);
    expect(result.code).toBe(0);
    const updated = await readFile(result.path, "utf8");
    const password = parseEnv(updated).POSTGRES_PASSWORD;
    expect(password).toMatch(/^[a-f0-9]{64}$/);
    expect(updated).toBe(source.replace("POSTGRES_PASSWORD=", "POSTGRES_PASSWORD=" + password));
    expect((await stat(result.path)).mode & 0o777).toBe(0o600);
    expect(result.output).toContain("New password saved privately.");
    expect(result.output).not.toContain(password);
  });

  test("preserves an already initialized configuration byte for byte", async () => {
    const source = settings + `POSTGRES_PASSWORD="${fixturePassword}"\n`;
    const result = await initialize(source);
    expect(result.code).toBe(0);
    expect(await readFile(result.path, "utf8")).toBe(source);
    expect(result.output).toContain("file unchanged");
    expect(result.output).not.toContain(fixturePassword);
  });

  test.each([
    ["legacy placeholder", "POSTGRES_PASSWORD=DATABASE_PASSWORD\n"],
    ["missing assignment", ""],
    ["duplicate assignments", "POSTGRES_PASSWORD=\nPOSTGRES_PASSWORD=fictional-second-value\n"],
    ["quoted empty assignment", 'POSTGRES_PASSWORD=""\n'],
  ])("refuses %s without rewriting the file", async (_name, assignment) => {
    const source = settings + assignment;
    const result = await initialize(source);
    expect(result.code).toBe(1);
    expect(await readFile(result.path, "utf8")).toBe(source);
    expect(result.output.trim()).toBe(
      "Initialization failed; inspect the configuration privately before starting the database.",
    );
  });

  test("a missing fixture file fails without creating a configuration or leaking details", async () => {
    const result = await initialize();
    expect(result.code).toBe(1);
    await expect(stat(result.path)).rejects.toMatchObject({ code: "ENOENT" });
    expect(result.output.trim()).toBe(
      "Initialization failed; inspect the configuration privately before starting the database.",
    );
  });
});
