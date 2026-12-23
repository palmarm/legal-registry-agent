# Development setup

This guide owns development environment setup and configuration troubleshooting.
Run commands from the repository root in Ubuntu WSL. Configuration is
developer-owned; preserve an existing environment rather than initializing it
again. Use only fictional data.

Earlier foundation work recorded local installation, database readiness, and a
read-only connection check. A complete fresh-checkout setup remains unverified.
Docker CLI access now works outside the restricted Codex sandbox; socket access
inside it remains denied. Developer-reported synthetic Compose checks passed and
were not rerun for this checkpoint. Commands below are setup instructions; the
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
node scripts/verify-container.mjs --policy
npm ci --include=dev --include=optional
```

The policy check verifies Node `24.21.0`, npm `11.19.0`, the reviewed root
[.npmrc](../.npmrc), and effective npm settings before installation. It rejects
policy environment overrides, disabled strict enforcement, script suppression,
unrestricted execution, and an external `allow-scripts` setting. It prints only
toolchain and approval information. If it fails, inspect settings privately rather
than bypassing it or printing all npm configuration. Installation uses the
committed lockfile and native npm lifecycle enforcement.

The root [manifest](../package.json) owns version-specific decisions:

| Entry | Rationale |
| --- | --- |
| `prisma@7.10.1: true` | Permit the reviewed preinstall Node compatibility check. It does not prepare a database or generate the application client. |
| `@prisma/engines@7.10.1: true` | Permit the reviewed postinstall download of the locked platform schema engine. No manual hook invocation is required. |
| `fsevents@2.3.3: false` | Conservatively deny the optional macOS dependency flagged by lockfile metadata. Its checksum-verified tarball has no actual install hook or `binding.gyp`; this decision is not evidence of hook execution. |

`strict-allow-scripts=true` makes unreviewed dependency hooks fail installation.
Explicit denials skip hooks; a matching denial wins over an approval. Without
strict enforcement, npm `11.19.0` only warns about unreviewed hooks. The former
blanket-suppression path is superseded. Do not use unrestricted-script flags or
manually execute Prisma lifecycle scripts. Approvals cover the package's hooks,
not just one event; root/workspace scripts remain trusted project code.

Before a dependency upgrade, inspect the new package's hooks and transitive
installation requirements, review security findings and lockfile changes, then
renew only justified exact-version approvals or explicit denials. Remove obsolete
entries; never approve all pending packages automatically. Re-run policy checks,
isolated installation, engine checks and the applicable verification suite.
CLI and environment settings can override npm configuration, so arbitrary commands
are not secured by the repository file alone. Keep the same pinned toolchain and
policy in future CI; do not put credentials or authentication tokens in root
`.npmrc`. Lifecycle approval does not resolve dependency vulnerabilities.

Generated Prisma output remains ignored and is created explicitly. The controlled
native-policy experiment passed installation and network-disabled verification;
complete fresh-checkout acceptance remains Stage C work. See the
[Docker evidence and limits](testing.md#disposable-docker-verification--checkpoint-1b2b).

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
nonempty password. Source inspection and the developer's synthetic Compose checks
support this behavior; this checkpoint did not rerun Compose rendering. Avoid
conflicting exported settings,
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
dependencies and reported no engine download. The historical script-suppressed
Docker install lacked an engine and failed generation with networking disabled.
The approved native lifecycle policy acquires that engine during installation;
the controlled candidate then generated successfully with networking disabled.
See [the recorded evidence and limits](testing.md#disposable-docker-verification--checkpoint-1b2b).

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

## Run the local Registry API

These Ubuntu WSL commands are for the developer. Running the API locally
requires a development database with both migrations applied. Persistent
development migration is a separate developer-owned task. The current
approval for live migration through the bundled Prisma CLI covers verified,
run-owned disposable PostgreSQL. Use the [disposable checks](testing.md#disposable-migration-verification)
to apply and verify the migrations through that path.

```bash
npm run prisma:generate:offline --workspace @legal-registry/registry-api
npm run build --workspace @legal-registry/registry-api
```

Generation and build prepare the compiled application and provisioning command.
Keep development connection details in the root `.env` used by the existing
database helper. Follow the [temporary Prisma CLI restrictions](testing.md#targeted-dependency-security-remediation--checkpoint-1b2c2)
for generation and migration tooling.

Generate the signing key outside the checkout. The runtime reads 64 lowercase
hexadecimal characters representing 32 random bytes, with an optional final
newline. The file must be readable by the registry process, regular, and
private to its owner. Bash's noclobber option preserves an existing file.

```bash
registry_secret_dir="${XDG_CONFIG_HOME:-$HOME/.config}/legal-registry"
install -d -m 700 "$registry_secret_dir"
export JWT_SIGNING_KEY_FILE="$registry_secret_dir/jwt-signing.key"
(umask 077; set -o noclobber; openssl rand -hex 32 > "$JWT_SIGNING_KEY_FILE")
stat -c '%a %s' "$JWT_SIGNING_KEY_FILE"
```

Expect mode `600` and size `65`, including the newline. If the file already
exists, retain it for ordinary restarts. Changing it and restarting invalidates
outstanding tokens. Keep secret material outside build contexts and the
checkout, including test reports. `.secrets/`, `*.key` and `*.pem` are also
ignored by Git and Docker. Use ordinary logging settings when running the API.
The API and provisioning command exit before loading Prisma when `DEBUG` or
`NODE_DEBUG` is set to a nonempty value, or when a preload has already enabled
Prisma's global debug setting. Clear the environment variables with
`unset DEBUG NODE_DEBUG` before starting either command, and remove any preload
that enables diagnostics. Prisma query tracing can include bound credentials,
and HTTP diagnostics can expose request metadata.

Provision one fictional creator by entering its password silently in Bash.
Run the commands as a block. The password goes to the provisioning process
through standard input and is removed from the shell variable afterward.
Keep shell tracing (`set -x`) disabled.

```bash
if IFS= read -r -s -p 'Fictional registry password (12 characters minimum): ' registry_demo_password; then
  printf '\n'
  printf '%s' "$registry_demo_password" | npm run user:provision --workspace @legal-registry/registry-api -- fictional-creator --can-create-matter
fi
unset registry_demo_password
```

Expect `Registry user created.` on success. Omitting `--can-create-matter`
creates an account whose permission defaults to false. The command creates one
account per username and leaves an existing account intact. Login uses the
exact username chosen here.

```bash
npm run start --workspace @legal-registry/registry-api
```

Expect the API to listen on `127.0.0.1:3000`. The developer may export
`REGISTRY_API_PORT` before starting to choose another local port. It checks
PostgreSQL connectivity before listening. In another WSL terminal the
following command verifies an unauthenticated request. Expect HTTP 401 and a
fixed authentication message.

```bash
curl -sS -i -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:3000/matters
```

To verify a positive run, use the two [HTTP contracts](architecture.md#local-authentication-and-matter-creation)
with the [ALA/DEMO/001 header](../fixtures/matters/ALA-DEMO-001/acceptance.md#matter-and-terms).
Keep the login response in the HTTP client's memory and add its access token as
a Bearer header on the creation request. Expect HTTP 201 and the saved header
and parties. Repeating the creation returns HTTP 409. The disposable suite
performs this flow and inspects the creator membership in PostgreSQL.

Use Ctrl+C to close the local application. On SIGINT or SIGTERM the process
closes the listener and its connections, then disconnects Prisma. The pool
allows four connections, has a two-second connection/acquisition timeout, a
three-second server statement timeout and a four-second client query timeout.
The interactive transaction budget is five seconds after acquisition.
Shutdown has a ten-second process deadline. If that deadline expires the
process reports the failure and exits nonzero.

### Future Compose signing-key integration

A future backend service can receive the same key format through a Compose
secret sourced outside the build context. Give only the backend service access,
set `JWT_SIGNING_KEY_FILE=/run/secrets/registry_jwt_key`, and verify the
mounted file's ownership, private mode and readability as the runtime user.
Local file-backed mounts can inherit host permissions, so inspect the effective
mode inside the container. Keep the key out of image layers, build arguments,
environment values and output. The current Compose file provides the database.
[Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/)

## Tooling verification

Registry Vitest commands remain separate from root helper regressions:

```bash
npm run test:tooling:unit
npm run test:tooling:integration
npm run test:tooling
```

Use pinned Node/npm on Linux/WSL with Git and `tar`. Process integration also needs
Python 3's standard library and Linux subreaper support for reliable orphan cleanup;
missing prerequisites fail rather than skip tests. Neither suite requires Docker,
PostgreSQL, development credentials or a registry download. Temporary fixtures use
isolated configuration and caches. See [tooling testing details](testing.md#tooling-regression-tests)
for coverage, cleanup, measured costs and local/future CI frequency. These commands
do not perform formal Docker acceptance.

## Disposable verification image

[Dockerfile.verify](../Dockerfile.verify) is verification infrastructure, not an
application deployment image. It installs locked dependencies in a preparation
stage and leaves generation, both type checks, and offline tests to a non-root
container started with networking disabled. It needs no host dependency install
or development database setup.

From the repository root in the normal Ubuntu WSL terminal, with the declared
Node.js version, Git, Docker Engine, and the Buildx plugin available:

```bash
node scripts/verify-docker.mjs
```

The helper builds from a hashed temporary snapshot of baseline Git files plus
only its explicitly listed verification changes; it never builds the live
workspace directly. It retains evidence under the ignored
`apps/registry-api/.vitest/docker/<run-id>/` directory and returns nonzero on
verification, required evidence, or cleanup failures. Read `host.json`, `run.json`,
and available logs/reports there. Do not use broad Docker prune commands.

Snapshot overlays reject symlinked files/ancestors and external canonical paths;
keep source files unchanged while the snapshot is prepared. Workspace manifests
are inventoried from the complete snapshot and checked again before installation;
adding a workspace requires updating the explicit Dockerfile manifest copies.
The same install layer validates Prisma assets and removes npm's download cache,
while retaining Prisma's checksum cache. Before tests, Vitest independently lists
expected offline files; report validation rejects missing, duplicate, or unexpected
files. This does not independently enumerate every test case.

Logging failures, cancellation, and timeouts use bounded process-group termination
before owned-resource cleanup. Killing the Docker CLI does not establish daemon
cleanup. See [testing.md](testing.md#disposable-docker-verification--checkpoint-1b2b)
for exact bounds, evidence interpretation, and residual limitations.

The image checks effective policy before installation and verifies the acquired
engine before runtime. It keeps Prisma's checked-download checksum evidence;
that is distinct from obtaining an independent checksum response. Missing or
inconsistent assets fail the build instead of relying on a successful hook exit.

[Testing documentation](testing.md#disposable-docker-verification--checkpoint-1b2b)
owns image provenance, runtime controls, artifact handling, current smoke evidence,
and the outstanding formal Stage C acceptance work. This does not establish
hosted CI or production containerization.

## Troubleshooting without disclosing secrets

| Symptom | Private checks and safe next step |
| --- | --- |
| Missing configuration or password error | Confirm the root file exists, database/user placeholders are replaced, and the password is nonempty. Review contents privately; do not print the file. |
| Initialization refused | Review duplicate, missing, legacy, or quoted empty password assignments. Do not force replacement of existing credentials. |
| Compose and Prisma disagree | Check for conflicting shell exports and the different precedence rules above. Keep Legal Registry's development host port at `5434`. |
| Authentication fails with an existing volume | Check the configured values against the existing role privately. Changing the file alone does not rotate a stored password; preserve the volume and investigate separately. |
| Docker CLI unavailable | Restore Docker/WSL integration before database setup. Do not treat static configuration inspection as successful Compose rendering. |
| Generated client missing | After approved installation, run `prisma:generate:offline` without development settings. If the engine is missing, inspect policy/download failure evidence; do not bypass checksums or supply database credentials. |

Keep test-specific troubleshooting and verification commands in
[testing.md](testing.md). No instructions here authorize resetting a database,
applying migrations, or reusing development credentials for isolated tests.
