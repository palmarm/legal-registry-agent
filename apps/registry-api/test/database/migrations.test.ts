import pg from "pg";
import { expect, test } from "vitest";
import { requiredWorkerTests, restrictedConnection } from "../helpers/database-worker-contract.ts";

async function inRestrictedSession(action: (client: pg.Client, target: ReturnType<typeof connection>) => Promise<void>) {
  const target = connection();
  const { host, port, database, user, password } = target;
  const client = new pg.Client({
    host, port, database, user, password, ssl: false,
    connectionTimeoutMillis: 3_000, statement_timeout: 6_000, query_timeout: 8_000,
  });
  try {
    await client.connect();
    await action(client, target);
  } finally {
    await client.end();
  }
}

function connection() {
  try {
    const parsed = restrictedConnection.safeParse(JSON.parse(process.env.REGISTRY_TEST_TARGET ?? ""));
    if (parsed.success) return parsed.data;
  } catch {
    // Keep the supplied connection and parser causes out of diagnostics.
  }
  throw new Error("Restricted database worker connection is invalid.");
}

test(requiredWorkerTests[0], async () => {
  expect(Object.keys(process.env).some(key =>
    /^(PG|POSTGRES_|DOCKER_|REGISTRY_MIGRATION_)/.test(key) || key === "DATABASE_URL")).toBe(false);

  await inRestrictedSession(async (client, target) => {
    const { rows } = await client.query(`
      SELECT current_database() AS db, current_user AS role, session_user AS session,
             current_setting('server_version_num') AS version,
             has_schema_privilege('public', 'CREATE') AS can_create
    `);
    expect(rows).toEqual([{ db: target.database, role: target.user, session: target.user,
      version: "170012", can_create: false }]);
  });
});

test(requiredWorkerTests[1], async () => {
  await inRestrictedSession(async client => {
    const result = await client.query('SELECT count(*)::int AS count FROM public."Matter"');
    expect(result.rows).toEqual([{ count: 0 }]);
  });
});
