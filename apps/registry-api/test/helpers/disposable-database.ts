import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";
import {
  validateDatabaseTarget, type ExpectedRunContext, type ValidatedDatabaseTarget,
} from "./database-target.ts";

const workspace = fileURLToPath(new URL("../../", import.meta.url));
const prisma = fileURLToPath(new URL("../../../../node_modules/prisma/build/index.js", import.meta.url));
const image = "postgres:17.12-bookworm@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7";
const label = "org.legal-registry.disposable-db";
const dataPath = "/var/lib/postgresql/data";
const migrationName = "20261127081006_initial_matter_model";
const tables = [
  "CourtEvent", "Document", "DocumentVersion", "EventRecord", "Matter",
  "MatterAccess", "MatterParty", "RegistryUser", "SourceLink",
];
const enums = ["CourtEventKind", "DocumentKind", "EventAssertion", "PartyRole", "SourceRelation"];
const safeguards = [
  "DocumentVersion_prevent_update_delete", "DocumentVersion_versionNumber_positive_check",
  "MatterParty_one_represented_client_per_matter_key", "MatterParty_role_respondentNumber_check",
  "SourceLink_distinct_versions_check",
];
const password = () => randomBytes(32).toString("hex");
class SafeCommandError extends Error {}

function command(
  description: string, file: string, args: string[],
  options: { env?: NodeJS.ProcessEnv; input?: string; timeout?: number } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, {
      cwd: workspace,
      env: { PATH: "/usr/bin:/bin", ...options.env },
      timeout: options.timeout ?? 20_000,
      killSignal: "SIGKILL",
      maxBuffer: 512 * 1024,
    }, (error, stdout) => {
      // Docker, Prisma and psql can include secrets in errors or output.
      if (error) reject(new SafeCommandError(description));
      else resolve(stdout.trim());
    });
    child.stdin?.on("error", () => {});
    child.stdin?.end(options.input);
  });
}

function docker(
  description: string, args: string[], options?: Parameters<typeof command>[3],
) {
  return command(description, "/usr/bin/docker", ["--host", "unix:///var/run/docker.sock", ...args], options);
}

const containerId = /^[a-f0-9]{64}$/;

function ownedRun(runId: string, home: string) {
  const name = `legal-registry-db-${runId}`;
  const network = `${name}-net`;
  const ownership = `${label}=${runId}`;
  const fmt = `{{index .Labels "${label}"}}`;
  const bootstrap = `legal_registry_boot_${runId}`;
  const marker = password();
  const database = `legal_registry_test_${runId}`;
  const migrationRole = { username: `legal_registry_owner_${runId}`, password: password() };
  const testRole = { username: `legal_registry_runner_${runId}`, password: password() };
  let expectedContainer: string | undefined;
  let expectedNetwork: string | undefined;
  let attemptedNetwork = false;
  let attemptedContainer = false;

  async function inspectOwned(kind: "container" | "network", expectedName: string, expectedId?: string) {
    const list = await docker("Cannot list owned Docker resources.", [
      kind, "ls", ...(kind === "container" ? ["--all"] : []), "--no-trunc",
      "--filter", `name=^${kind === "container" ? "/" : ""}${expectedName}$`,
      "--format", "{{.ID}}",
    ]);
    if (!list) return;
    const template = kind === "container"
      ? `{{.Id}}|{{.Name}}|{{index .Config.Labels "${label}"}}`
      : `{{.Id}}|{{.Name}}|${fmt}`;
    assert(containerId.test(list), "Unexpected number or identity of Docker resources.");
    assert(!expectedId || list === expectedId, "Docker resource ID changed during the run.");
    const actual = await docker("Cannot inspect Docker ownership.", [kind, "inspect", "--format", template, list]);
    const verifiedName = kind === "container" ? `/${expectedName}` : expectedName;
    assert(actual === `${list}|${verifiedName}|${runId}`, "Docker resource ownership did not match.");
    return list;
  }

  async function provision() {
    const imageId = await docker("Cannot resolve the pinned PostgreSQL image.", [
      "image", "inspect", "--format", "{{.Id}}", image,
    ]);
    assert(/^sha256:[a-f0-9]{64}$/.test(imageId), "Unexpected PostgreSQL image identity.");

    attemptedNetwork = true;
    expectedNetwork = await docker("Cannot create the disposable network.", [
      "network", "create", "--driver", "bridge", "--label", ownership, network,
    ]);
    assert(containerId.test(expectedNetwork), "Invalid disposable network ID.");
    attemptedContainer = true;
    expectedContainer = await docker("Cannot create the disposable database container.", [
      "container", "create", "--pull", "never", "--name", name, "--label", ownership,
      "--network", expectedNetwork, "--publish", "127.0.0.1::5432",
      "--tmpfs", `${dataPath}:rw,nosuid,nodev,size=256m`,
      "--memory", "512m", "--cpus", "2", "--pids-limit", "128",
      "--env", "POSTGRES_USER", "--env", "POSTGRES_PASSWORD", "--env", "POSTGRES_DB=postgres",
      "--env", "POSTGRES_HOST_AUTH_METHOD=scram-sha-256", image,
    ], { env: { POSTGRES_USER: bootstrap, POSTGRES_PASSWORD: password() } });
    assert(containerId.test(expectedContainer), "Invalid disposable container ID.");
    assert.equal(await inspectOwned("network", network, expectedNetwork), expectedNetwork);
    assert.equal(await inspectOwned("container", name, expectedContainer), expectedContainer);
    await docker("Cannot start the disposable database container.", ["container", "start", expectedContainer]);

    const metadata = await docker("Cannot inspect disposable database isolation.", [
      "container", "inspect", "--format",
      '{{.Image}}|{{json .NetworkSettings.Networks}}|{{json .NetworkSettings.Ports}}|{{json .HostConfig.Tmpfs}}|{{json .Mounts}}',
      expectedContainer,
    ]);
    const [actualImage, networks, bindings, tmpfs, mounts] = metadata.split("|");
    const attached = JSON.parse(networks);
    const ports = JSON.parse(bindings);
    const mapping = ports["5432/tcp"];
    assert(actualImage === imageId && Object.keys(attached).length === 1 &&
      attached[network]?.NetworkID === expectedNetwork && Object.keys(ports).length === 1 &&
      mapping?.length === 1 && mapping[0].HostIp === "127.0.0.1" &&
      /^[0-9]+$/.test(mapping[0].HostPort) &&
      Object.hasOwn(JSON.parse(tmpfs), dataPath) &&
      JSON.parse(mounts).every((mount: { Type: string; Destination: string }) =>
        mount.Type === "tmpfs" && mount.Destination === dataPath),
    "Disposable image, network, binding or storage differed from the requested isolation.");

    const expected: ExpectedRunContext = { runId, host: "127.0.0.1", port: Number(mapping[0].HostPort) };
    const target = validateDatabaseTarget(
      { runId, host: "127.0.0.1", port: expected.port, database, migrationRole, testRole },
      expected,
    );
    await waitUntilReady(expectedContainer);
    // These are internally generated lower-case identifiers and hexadecimal secrets.
    // Pass statements through stdin and suppress raw diagnostics.
    await psql(expectedContainer, "postgres", `
      CREATE ROLE "${migrationRole.username}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${migrationRole.password}';
      CREATE ROLE "${testRole.username}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${testRole.password}';
      CREATE DATABASE "${database}" OWNER "${migrationRole.username}" TEMPLATE template0;
      REVOKE ALL ON DATABASE "${database}" FROM PUBLIC;
      GRANT CONNECT ON DATABASE "${database}" TO "${testRole.username}";
    `);
    await psql(expectedContainer, database, `
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      CREATE SCHEMA registry_verification;
      CREATE TABLE registry_verification.run_marker (token text NOT NULL);
      INSERT INTO registry_verification.run_marker VALUES ('${marker}');
      GRANT USAGE ON SCHEMA registry_verification TO "${migrationRole.username}", "${testRole.username}";
      GRANT SELECT ON registry_verification.run_marker TO "${migrationRole.username}", "${testRole.username}";
    `);
    return { target, expected };
  }

  async function psql(container: string, db: string, input: string) {
    await docker("Disposable bootstrap SQL failed.", [
      "exec", "-i", container, "psql", "-X", "-w", "-v", "ON_ERROR_STOP=1",
      "--username", bootstrap, "--dbname", db,
    ], { input });
  }

  async function migrate(target: ValidatedDatabaseTarget, expected: ExpectedRunContext) {
    await command("Disposable Prisma migration failed.", process.execPath, [
      prisma, "migrate", "deploy", "--config", "prisma.database.config.ts",
    ], {
      timeout: 45_000,
      env: {
        HOME: home,
        PRISMA_HIDE_UPDATE_MESSAGE: "true",
        REGISTRY_MIGRATION_TARGET: JSON.stringify(target),
        REGISTRY_MIGRATION_EXPECTED: JSON.stringify(expected),
      },
    });
  }

  async function cleanup() {
    const failures: unknown[] = [];
    for (const [kind, attempted, resourceName, id] of [
      ["container", attemptedContainer, name, expectedContainer],
      ["network", attemptedNetwork, network, expectedNetwork],
    ] as const) {
      if (!attempted) continue;
      try {
        const owned = await inspectOwned(kind, resourceName, id);
        if (owned) {
          await docker(`Cannot remove owned disposable ${kind}.`, [
            kind, "rm", ...(kind === "container" ? ["--force"] : []), owned,
          ]);
          assert(!await inspectOwned(kind, resourceName), "Owned disposable resource is still present.");
        }
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length) throw new AggregateError(failures, `Disposable cleanup failed for run ${runId}.`);
  }

  return { provision, migrate, marker, cleanup };
}

async function waitUntilReady(container: string) {
  const deadline = Date.now() + 35_000;
  while (Date.now() < deadline) {
    try {
      await docker("Disposable database not ready.", [
        "exec", container, "pg_isready", "--host", "127.0.0.1", "--port", "5432",
      ], { timeout: 3_000 });
      return;
    } catch {
      await delay(400);
    }
  }
  throw new Error("Disposable database readiness timed out.");
}

async function withSession<T>(
  target: ValidatedDatabaseTarget, role: ValidatedDatabaseTarget["testRole"],
  marker: string, action: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({
    host: target.host, port: target.port, database: target.database,
    user: role.username, password: role.password, ssl: false,
    connectionTimeoutMillis: 3_000, statement_timeout: 6_000, query_timeout: 8_000,
  });
  // A connection loss can also emit an asynchronous error outside query promises.
  let lost = false;
  client.on("error", () => { lost = true; });
  try {
    await client.connect();
    const { rows } = await client.query(`
      SELECT current_database() AS db, current_user AS role, session_user AS session,
             current_setting('server_version_num') AS version, inet_server_port() AS port,
             (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = current_database()) AS owner,
             r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls AS elevated,
             (SELECT token FROM registry_verification.run_marker) AS marker
      FROM pg_roles r WHERE rolname = current_user
    `);
    const actual = rows[0];
    if (rows.length !== 1 || actual.db !== target.database || actual.role !== role.username ||
      actual.session !== role.username || actual.version !== "170012" || actual.port !== 5432 ||
      actual.owner !== target.migrationRole.username || actual.elevated !== false || actual.marker !== marker) {
      throw new Error("Disposable database identity did not match.");
    }
    const result = await action(client);
    if (lost) throw new Error("Disposable database connection was lost.");
    return result;
  } finally {
    await client.end();
  }
}

async function migrationState(client: pg.Client) {
  const history = await client.query(`
    SELECT id, migration_name, checksum, started_at, finished_at, rolled_back_at, applied_steps_count
    FROM public._prisma_migrations ORDER BY id
  `);
  const checksum = createHash("sha256").update(await readFile(
    join(workspace, "prisma", "migrations", migrationName, "migration.sql"),
  )).digest("hex");
  const row = history.rows[0];
  assert(history.rowCount === 1 && row?.migration_name === migrationName && row.checksum === checksum &&
    row.finished_at && !row.rolled_back_at && row.applied_steps_count === 1,
  "Unexpected disposable migration history.");
  const objects = await client.query(`
    SELECT 'table' AS kind, relname AS name
    FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
    UNION ALL
    SELECT 'enum', typname FROM pg_type WHERE typnamespace = 'public'::regnamespace AND typtype = 'e'
    UNION ALL
    SELECT 'constraint', conname FROM pg_constraint WHERE connamespace = 'public'::regnamespace
    UNION ALL
    SELECT 'index', relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'i'
    UNION ALL
    SELECT 'trigger', tgname FROM pg_trigger
    WHERE tgrelid = 'public."DocumentVersion"'::regclass AND NOT tgisinternal
    ORDER BY kind, name
  `);
  const names = (kind: string) => objects.rows.filter(row => row.kind === kind).map(row => row.name).sort();
  assert(JSON.stringify(names("table")) === JSON.stringify([...tables, "_prisma_migrations"].sort()) &&
    JSON.stringify(names("enum")) === JSON.stringify(enums) &&
    safeguards.every(name => objects.rows.some(row => row.name === name)),
  "Expected disposable schema objects are missing.");
  return JSON.stringify({ history: history.rows, objects: objects.rows });
}

async function verifyRunner(client: pg.Client) {
  const { rows: [privileges] } = await client.query(`
    SELECT has_schema_privilege('public', 'CREATE') AS create_schema_objects,
           has_table_privilege('public._prisma_migrations', 'SELECT') AS read_history,
           has_table_privilege('public."Matter"', 'TRUNCATE') AS truncate_matter,
           has_table_privilege('public."Matter"', 'INSERT') AS insert_matter,
           has_table_privilege('registry_verification.run_marker', 'UPDATE') AS change_marker
  `);
  assert(!privileges.create_schema_objects && !privileges.read_history &&
    !privileges.truncate_matter && privileges.insert_matter && !privileges.change_marker,
  "Disposable runner privilege boundary did not match.");
}

async function withVerifiedRun<T>(action: (
  run: ReturnType<typeof ownedRun>, target: ValidatedDatabaseTarget, expected: ExpectedRunContext,
  setStage: (description: string) => void,
) => Promise<T>): Promise<T> {
  assert(!Object.keys(process.env).some(key => /^PG/.test(key)),
    "Use the isolated database command when PostgreSQL environment variables are present.");
  const runId = randomUUID().replaceAll("-", "");
  const home = await mkdtemp("/tmp/legal-registry-db-");
  const run = ownedRun(runId, home);
  let stage = "provisioning";
  let primaryFailure: Error | undefined;
  try {
    const { target, expected } = await run.provision();
    stage = "initial identity verification";
    await withSession(target, target.migrationRole, run.marker, async () => {});
    await withSession(target, target.testRole, run.marker, async () => {});
    return await action(run, target, expected, description => { stage = description; });
  } catch (error) {
    // Test actions receive only the restricted session. Internal diagnostics are fixed.
    const detail = stage !== "test action" && error instanceof SafeCommandError ? ` ${error.message}` : "";
    primaryFailure = new Error(`Disposable database failed during ${stage} (run ${runId}).${detail}`);
    throw primaryFailure;
  } finally {
    const cleanup = await Promise.allSettled([run.cleanup(), rm(home, { recursive: true, force: true })]);
    if (cleanup.some(result => result.status === "rejected")) {
      const failure = new Error(`Disposable database cleanup failed (run ${runId}).`);
      if (primaryFailure) throw new AggregateError([primaryFailure, failure], primaryFailure.message);
      throw failure;
    }
    console.log(`Disposable database resources removed (run ${runId}).`);
  }
}

export async function withVerifiedDatabase<T>(action: (client: pg.Client) => Promise<T>): Promise<T> {
  return withVerifiedRun(async (run, target, _expected, setStage) =>
    withSession(target, target.testRole, run.marker, async client => {
      setStage("test action");
      return action(client);
    }),
  );
}

export async function withMigratedDatabase<T>(action: (client: pg.Client) => Promise<T>): Promise<T> {
  return withVerifiedRun(async (run, target, expected, setStage) => {
    setStage("initial migration");
    await run.migrate(target, expected);
    setStage("migration history and schema verification");
    const before = await withSession(target, target.migrationRole, run.marker, migrationState);
    setStage("repeat deployment");
    await run.migrate(target, expected);
    const after = await withSession(target, target.migrationRole, run.marker, migrationState);
    assert(before === after, "Repeat deployment changed disposable migration history or objects.");

    setStage("runner grants");
    await withSession(target, target.migrationRole, run.marker, async client => {
      await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ${tables.map(name =>
        `public."${name}"`).join(", ")} TO "${target.testRole.username}"`);
    });
    return withSession(target, target.testRole, run.marker, async client => {
      await verifyRunner(client);
      setStage("test action");
      return action(client);
    });
  });
}
