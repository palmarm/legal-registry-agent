import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { hashPassword } from "../../src/auth/password.ts";

const workspace = fileURLToPath(new URL("../../", import.meta.url));
const namespace = "prisma:driver-adapter:pg";
const disabled = "Registry credentials require DEBUG and NODE_DEBUG tracing to be disabled.\n";

function node(args: string[], env: NodeJS.ProcessEnv) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
    execFile(process.execPath, args, {
      cwd: workspace, env: { PATH: process.env.PATH, ...env }, timeout: 8_000,
    }, (error, stdout, stderr) => {
      if (!error) return resolve({ code: 0, stdout, stderr });
      if (typeof error.code === "number") return resolve({ code: error.code, stdout, stderr });
      reject(new Error("Credential tracing probe could not execute."));
    });
  });
}

test("the installed Prisma adapter traces a synthetic bound hash only when its namespace is enabled", async () => {
  const hash = await hashPassword(randomBytes(24).toString("base64url"));
  const probe = `
    import pg from "pg";
    import { PrismaPg } from "@prisma/adapter-pg";
    const pool = new pg.Pool();
    pool.query = async () => ({ fields: [], rows: [], rowCount: 0 });
    const adapter = await new PrismaPg(pool).connect();
    try {
      await adapter.queryRaw({
        sql: "SELECT $1",
        args: [process.env.REGISTRY_SYNTHETIC_HASH],
        argTypes: [{ scalarType: "string", arity: "scalar" }]
      });
    } finally {
      await adapter.dispose();
      await pool.end();
    }
  `;
  const enabled = await node(["--input-type=module", "--eval", probe], {
    DEBUG: namespace, REGISTRY_SYNTHETIC_HASH: hash,
  });
  expect(enabled.code).toBe(0);
  expect(enabled.stderr.includes(hash)).toBe(true);
  expect(enabled.stdout.includes(hash)).toBe(false);
  const quiet = await node(["--input-type=module", "--eval", probe], { REGISTRY_SYNTHETIC_HASH: hash });
  expect(quiet.code).toBe(0);
  expect((quiet.stdout + quiet.stderr).includes(hash)).toBe(false);
});

test.each([
  { name: "Prisma namespace", env: { DEBUG: namespace }, global: false },
  { name: "wildcard", env: { DEBUG: "*" }, global: false },
  { name: "Node HTTP namespace", env: { NODE_DEBUG: "http" }, global: false },
  { name: "previously initialized Prisma namespace", env: {}, global: true },
])("both credential entry points reject $name tracing before loading Prisma", async ({ env, global }) => {
  const hash = await hashPassword(randomBytes(24).toString("base64url"));
  const preload = `import { registerHooks } from "node:module";
    ${global ? `globalThis.DEBUG = ${JSON.stringify(namespace)};` : ""}
    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (/(?:registry-app\\.ts|registry-database\\.ts|config\\/database\\.ts|@prisma\\/)/.test(specifier)) {
          // A regression must never open development configuration or reach Prisma.
          console.error("Credential entry point reached a protected import.");
          throw new Error("Credential entry point reached a protected import.");
        }
        return nextResolve(specifier, context);
      }
    });`;
  const preloaded = "data:text/javascript," + encodeURIComponent(preload);
  const results = await Promise.all(["provision-user", "main"].map(entry =>
    node(["--import", preloaded, `src/${entry}.ts`, "fictional-creator"], { ...env, REGISTRY_SYNTHETIC_HASH: hash })));
  for (const result of results) {
    expect(result.code).toBe(1);
    expect(result.stdout.length).toBe(0);
    expect(result.stderr.includes(hash)).toBe(false);
    expect(result.stderr === disabled).toBe(true);
  }
});
