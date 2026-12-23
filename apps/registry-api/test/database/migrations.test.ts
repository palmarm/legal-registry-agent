import { expect, test } from "vitest";
import { migrationTests } from "../helpers/database-worker-contract.ts";
import { inRestrictedSession } from "../helpers/restricted-session.ts";

test(migrationTests[0], async () => {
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

test(migrationTests[1], async () => {
  await inRestrictedSession(async client => {
    const result = await client.query('SELECT count(*)::int AS count FROM public."Matter"');
    expect(result.rows).toEqual([{ count: 0 }]);
  });
});
