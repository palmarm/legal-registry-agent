# Development setup

This guide owns development environment setup and configuration troubleshooting.
Run commands from the repository root in Ubuntu WSL. Configuration is
developer-owned; preserve an existing environment rather than initializing it
again. Use only fictional data.

Earlier foundation work recorded local installation, database readiness, and a
read-only connection check. A complete fresh-checkout setup remains unverified.
Compose rendering is also unverified in the current execution environment because
the Docker CLI is unavailable. Commands below are setup instructions; the
[testing documentation](testing.md#fresh-checkout-generation-assessment) identifies
the independent generation path's preliminary execution evidence and limitations.

## Prerequisites and dependencies

Use the Node.js version in [.nvmrc](../.nvmrc) and the npm version in the
[root manifest](../package.json). With nvm already installed:

```bash
nvm install
nvm use
node --version
npm --version
npm ci --ignore-scripts
```

Verify both versions against the declarations; the bundled npm version may differ.
The install command uses the committed lockfile while suppressing dependency
lifecycle scripts. Preserve the root allowlist and review any required script
execution separately. Generated Prisma output is ignored and must be generated
explicitly. Fresh dependency installation and network-disabled generation remain
pending the [Checkpoint 1B Docker verification](testing.md#fresh-checkout-generation-assessment).

Development database work requires Docker Engine access and Docker Compose v2
with `up --wait` support. Offline tests require neither Docker nor development
credentials; their commands and isolation rules belong in [testing.md](testing.md).

## Environment configuration

For first-time setup, review [.env.example](../.env.example) and
[compose.yaml](../compose.yaml), then create a private file without overwriting an
existing one:

```bash
(umask 077; cp --no-clobber .env.example .env)
```

A new file is private; an existing file is preserved. Edit the new file privately:
replace `DATABASE_NAME` with `legal_registry_dev` and `DATABASE_USER` with
`legal_registry` to match the existing connection checker. The password is
intentionally empty and must be initialized before database operations. Never
print, commit, or share credentials or a complete connection URL.

| Endpoint | Port |
| --- | --- |
| PostgreSQL default and container internal port | `5432` |
| LessonForge development host port | `5433` |
| Legal Registry development host port on `127.0.0.1` | `5434` |

The template and Compose default agree on `5434`; do not change the container's
internal port. These allocations do not introduce a runtime port blacklist or
reserve an integration-test port. Dynamic isolated endpoints remain Phase B work.

## Credential initialization

For first-time setup, run the following from the repository root after copying
and editing the template. It initializes only a single canonical empty
`POSTGRES_PASSWORD=` assignment. It generates 32 random bytes as hex, writes with
private permissions (`0600`), and never prints the generated credential.

An existing nonempty password is left unchanged. Missing or duplicate assignments,
the legacy `DATABASE_PASSWORD` placeholder, and noncanonical empty assignments
(including quoted empty values) are refused for private review. A missing file
is not created by this procedure.

```bash
node --input-type=module <<'NODE'
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';

try {
  const file = '.env';
  const source = readFileSync(file, 'utf8');
  const assignments = source.match(/^[ \t]*(?:export[ \t]+)?POSTGRES_PASSWORD[ \t]*=.*$/gm) ?? [];
  if (assignments.length !== 1) throw new Error();
  const password = parseEnv(source).POSTGRES_PASSWORD;
  if (password === 'DATABASE_PASSWORD') throw new Error();
  if (password) {
    console.log('Password already configured; file unchanged.');
  } else {
    if (!/^POSTGRES_PASSWORD=\r?$/.test(assignments[0])) throw new Error();
    const updated = source.replace(/^POSTGRES_PASSWORD=(?=\r?$)/m,
      'POSTGRES_PASSWORD=' + randomBytes(32).toString('hex'));
    chmodSync(file, 0o600);
    writeFileSync(file, updated);
    console.log('New password saved privately.');
  }
} catch {
  console.error('Initialization failed; inspect the configuration privately before starting the database.');
  process.exitCode = 1;
}
NODE
```

The seven initializer regression cases in
[development-config.test.ts](../apps/registry-api/test/offline/development-config.test.ts)
extract this snippet and execute it only against synthetic temporary files. They
depend on this document's path, the `NODE` heredoc delimiter and line layout, and
the program's status messages. Keep those dependencies aligned when editing the
procedure; the tests do not require a Markdown parser or an initialization script.

For an existing development environment, keep its credentials and private file
permissions. Do not copy the template over it or regenerate its password. Review
any legacy placeholder privately before starting the database. Do not use
development configuration as an implicit target for isolated testing.

## Configuration precedence

The [development helper](../apps/registry-api/src/config/database.ts) reads root
`.env` regardless of the caller's working directory. It requires nonempty database,
user, password, and port settings; it rejects an unreadable file and a port outside
the integer TCP range. Shell `POSTGRES_*` values and `DATABASE_URL` do not override
it. Its host is fixed to `127.0.0.1`.

Compose instead interpolates shell values ahead of its environment file. It has
defaults for database, user, and host port; `${POSTGRES_PASSWORD:?...}` requires a
nonempty password. This rejection is established by source inspection; actual
Compose rendering remains unverified here. Avoid conflicting exported settings,
which can make Compose and Prisma use different configurations.

## Development database

Only after configuration review and credential initialization, with Docker and
Compose available:

```bash
npm run db:config
npm run db:up
npm run db:status
```

These commands quietly validate Compose configuration, start and wait for the
development service, and display its status. Do not share rendered configuration
containing credentials. A new machine needs its own readiness verification.

`npm run db:down` stops the stack while retaining its named development volume,
`legal_registry_dev_pgdata`. Preserve existing volumes. PostgreSQL initialization
settings apply to a new data directory; changing the environment password does not
change an existing role's password. Do not delete or recreate a volume to resolve
an authentication mismatch. Credential rotation requires a separate reviewed
operation.

## Prisma validation and generation

To generate the client without completing development environment or database
setup, run:

```bash
npm run prisma:generate:offline --workspace @legal-registry/registry-api
```

This selects [prisma.generate.config.ts](../apps/registry-api/prisma.generate.config.ts),
which identifies the existing schema without a datasource URL, environment-file
loading, credentials, or the development helper. It selects the schema's `client`
generator and requires models, preserving its ESM TypeScript output at
`apps/registry-api/src/generated/prisma`. It generates files without instantiating
a database client, connecting to PostgreSQL, or applying migrations.

Here, `offline` means generation without database configuration or access; it is
not a network-isolation guarantee. Initial dependency or Prisma engine-asset
acquisition may require network access. Preliminary verification reused installed
dependencies and reported no engine download. Fresh installation and generation
with networking disabled remain future Docker verification work. See
[the recorded evidence and limits](testing.md#fresh-checkout-generation-assessment).

The schema-only config is an explicit generation path, not a universal security
boundary preventing arbitrary Prisma CLI operations with other configurations or
arguments.

The existing [development Prisma configuration](../apps/registry-api/prisma.config.ts)
and its strict helper remain unchanged. The following commands still require
reviewed root development `.env` settings:

```bash
npm run prisma:validate --workspace @legal-registry/registry-api
npm run prisma:generate --workspace @legal-registry/registry-api
```

These validate the schema and generate the ignored client through the development
configuration; neither establishes database connectivity or applies a migration.
Setting `DATABASE_URL` alone does not redirect the development helper.

The separate `prisma:check-connection` workspace script makes a real read-only
development connection and checks the expected database and role. It is not an
offline check. No migration command is part of routine setup here: the prepared,
statically reviewed migration still needs isolated application and enforcement
tests. See [testing.md](testing.md) and the [roadmap](roadmap.md).

## Troubleshooting without disclosing secrets

| Symptom | Private checks and safe next step |
| --- | --- |
| Missing configuration or password error | Confirm the root file exists, database/user placeholders are replaced, and the password is nonempty. Review contents privately; do not print the file. |
| Initialization refused | Review duplicate, missing, legacy, or quoted empty password assignments. Do not force replacement of existing credentials. |
| Compose and Prisma disagree | Check for conflicting shell exports and the different precedence rules above. Keep Legal Registry's development host port at `5434`. |
| Authentication fails with an existing volume | Check the configured values against the existing role privately. Changing the file alone does not rotate a stored password; preserve the volume and investigate separately. |
| Docker CLI unavailable | Restore Docker/WSL integration before database setup. Do not treat static configuration inspection as successful Compose rendering. |
| Generated client missing | Run `prisma:generate:offline` to generate without development settings. Fresh dependency installation and network-disabled Docker verification remain pending. |

Keep test-specific troubleshooting and verification commands in
[testing.md](testing.md). No instructions here authorize resetting a database,
applying migrations, or reusing development credentials for isolated tests.
