# Registry testing infrastructure

This document records the completed M1 Phase A Checkpoint 1 infrastructure and
the planned CI and database-safety extensions. Checkpoint 1 is committed in
`795639d`; its recorded offline result is **7 passed, 0 failed, 0 skipped**, with
application and test type checks passing. Those historical results are preserved,
not rerun by this documentation revision. Checkpoints 1B and 2, CI execution,
and Phase B/C database verification remain pending. The [roadmap](roadmap.md)
owns status and gates; [architecture](architecture.md#verification-architecture-and-ci-decisions)
owns decision rationale and alternatives.

## Dependencies and configuration

The registry workspace pins Vitest **5.1.2** and Vite **8.4.0** as development
dependencies. Their npm metadata accepts the project's Node **24.21.0** and
existing Node types. Reuse root TypeScript **7.0.2** and Node types; no additional
framework, transformer, coverage, or HTTP package is required here. No direct
`pg` types are used by this checkpoint.

Version selection used npm package metadata and official
[Vitest requirements](https://vitest.dev/guide/) and
[Vite requirements](https://vite.dev/guide/). Runtime compatibility must also be
demonstrated by the commands below; metadata alone is insufficient.

Separate configuration entry points keep database configuration outside the
offline import graph:

- [Offline configuration](../apps/registry-api/vitest.config.ts) discovers only
  `test/offline/**/*.test.ts` and is the default Vitest configuration.
- [Database configuration](../apps/registry-api/vitest.database.config.ts)
  discovers only `test/database/**/*.test.ts`. It currently has no database
  tests, provisioning, connection code, or migration hooks.
- [Shared settings](../apps/registry-api/test/vitest.shared.ts) disable `.env`
  loading, select Node execution and isolated forks, restore mocks and stubbed
  environments/globals, prohibit focused-only tests, and fail empty discovery.
  Files run serially with one worker. Console and JSON reporters run together.

The shared configuration contains no lifecycle hooks. Future database lifecycle
hooks must remain in the database configuration and its own imports. Neither
configuration imports the development database helper or Prisma configuration.

Disabling environment-file loading does not clear inherited process variables
or implement a safe database target. Test-target validation and secret-safe
connection diagnostics belong to Checkpoint 2. No database command here should
be interpreted as authorization to provision or connect to a database.

## Local commands

Run from the repository root in the Ubuntu WSL terminal:

```bash
npm run typecheck --workspace @legal-registry/registry-api
npm run typecheck:test --workspace @legal-registry/registry-api
npm run test:offline --workspace @legal-registry/registry-api
```

The first command checks application source without emission. The second uses
[the test TypeScript configuration](../apps/registry-api/tsconfig.test.json) to
check source, tests/helpers, scripts, Prisma configuration, and Vitest
configuration without emission. Type-checking a configuration or connection
script does not execute it. Existing ESM, NodeNext, strictness, and decorator
settings are inherited unchanged.

The third command executes the offline infrastructure suite. A successful run
has exit code zero, names the executed test file, and prints test totals. It also
writes `apps/registry-api/.vitest/offline.json`. Reports and runner artifacts in
that directory are ignored by Git; inspect the report from the current run,
rather than assuming an older file establishes success.

The generated Prisma client is ignored by Git. Existing generated output was
used for Checkpoint 1's local checks. Use `prisma:generate:offline` to prepare it
without development settings, following the [setup guide](development-setup.md#prisma-validation-and-generation).
The existing `prisma:generate` command still uses the development configuration.
Do not run `prisma:check-connection` as part of offline commands. Generation and
connectivity are different operations; preliminary generation evidence below does
not establish fresh dependency installation or hosted CI success.

Database discovery can be inspected without evaluating test modules:

```bash
npm exec --workspace @legal-registry/registry-api -- vitest list --filesOnly --config vitest.database.config.ts
```

`npm run test:database --workspace @legal-registry/registry-api` is a separate
execution entry point for later phases. With no database tests present, it must
fail rather than report a passing suite. It has no database lifecycle behavior
at this checkpoint. Do not add a placeholder test to make it green.

## What the infrastructure tests establish

[infrastructure.test.ts](../apps/registry-api/test/offline/infrastructure.test.ts)
runs the installed CLI against disposable ESM projects containing controlled
fictional TypeScript files. It uses the actual offline/database configurations
with a temporary root. These probes establish:

- Typed ESM imports and top-level await execute, with matching console/JSON
  success results.
- Offline discovery excludes database and unrelated files that would throw if
  evaluated. Database file listing selects only its own directory without
  evaluating those files.
- Fictional sentinels in `.env`, `.env.local`, `.env.test`, and `.env.test.local`
  remain absent from Node and Vite environments.
- Missing tests in either suite exit nonzero specifically because discovery is
  empty. An intentional assertion mismatch also exits nonzero and records a
  failed JSON result.
- Mock/environment/global restoration and module isolation work across test
  cases and files.

Subprocesses receive a small environment containing no inherited database
settings or application secrets. Temporary projects are removed after each
test. No committed database tests, real legal data, or database driver calls are
involved. Intentional failing subprocess tests are expected negative probes;
their enclosing infrastructure tests must pass. Report the enclosing suite's
totals separately from these probe results.

Some restricted execution sandboxes suppress subprocess output. Console and
exit-code verification must run where child-process pipes work normally; do not
remove output assertions to accommodate such restrictions.

## Dependency review and remaining verification

Installation used `--ignore-scripts` while dependency scripts were reviewed.
No new installed package required lifecycle execution on this Linux environment,
and the existing root Prisma script allowlist remains unchanged. The lockfile
also includes optional macOS `fsevents`, whose lifecycle script was not executed
or approved here. Other operating systems remain unverified.

Before/after npm audits must distinguish existing findings from new ones. Do
not perform automatic fixes or unrelated upgrades as part of test installation.
Record exact verification commands, test files and totals, errors/resolutions,
type checks, audit comparison, limitations, and final Git status in the checkpoint
report. Test execution transforms TypeScript; the separate compiler commands
provide type-checking evidence.

The prior checkpoint audit comparison recorded the same three pre-existing high
package findings in the Prisma/config/Effect chain and no new findings; this is
historical evidence, not a fresh audit. Nest decorator metadata and dependency
injection still need verification in M2; Checkpoint 1 adds no alternative
transformer. No PostgreSQL integrity claim follows from its infrastructure suite.

## Checkpoint 1B — Planned CI foundation

GitHub Actions on GitHub-hosted Linux is selected; Ubuntu WSL remains the local
development environment. This checkpoint precedes Checkpoint 2. No workflow
exists or is created by this documentation revision, and no hosted verification
has occurred. The first implementation step is assessment of runner/runtime,
lifecycle restrictions, usage allowances, and fresh-checkout generation, followed
by reviewed workflow implementation.

Plan push and pull request runs using the committed lockfile and `npm ci`.
Explicitly establish compatibility with Node `24.21.0`, npm `11.19.0`, and the
root manifest/`.nvmrc`; do not rely on whichever versions a runner preinstalls.
Preserve the root dependency-script allowlist and review necessary lifecycle
execution. Do not resolve install problems by broadly enabling scripts,
upgrading unrelated dependencies, or weakening security controls.

Review action provenance and full commit-SHA pins, minimal workflow permissions
(read-only repository contents unless a specific step requires otherwise), safe
PR event handling, and current-run artifact retention. Untrusted PR code must
not gain privileged tokens or secrets. Choose runner image/architecture and
inspect its actual software/network behavior; hosted image updates remain a
compatibility consideration even with pinned actions and runtime versions.

### Fresh-checkout generation assessment

The [Prisma config](../apps/registry-api/prisma.config.ts) immediately calls
[getDatabaseUrl](../apps/registry-api/src/config/database.ts), which always reads
root development `.env`. Setting `DATABASE_URL` cannot redirect that helper.
This behavior remains unchanged for the existing development commands.

**Checkpoint 1B.2A — implemented and preliminarily execution-verified:**
[prisma.generate.config.ts](../apps/registry-api/prisma.generate.config.ts) provides
an independent schema-only configuration. The registry script invokes the installed
CLI as `prisma generate --config prisma.generate.config.ts --generator client --require-models`.
Installed Prisma `7.10.1` help confirms all arguments; its config types permit an
omitted datasource. The new configuration is included explicitly in
[test type-checking](../apps/registry-api/tsconfig.test.json). The schema, generator,
development configuration/helper, and migrations are unchanged. The
[setup guide](development-setup.md#prisma-validation-and-generation) owns usage and
the distinction between this explicit path and a universal CLI security boundary.

Preliminary verification on 2026-12-04 used a temporary source snapshot of tracked
working-tree files plus the new config. Source hashes matched the implementation
under test. It contained no development `.env`, previous generated client, or old
test reports. Installed dependencies were copied into the snapshot, excluding
default generated-client/cache directories; all 14 dependency symlinks resolved
within it, including workspace links. No original source or generated-client path
was used as a dependency fallback.

The generation command ran with an explicit environment allowlist, fresh HOME,
cache and temporary directories, separate empty npm user/global config files, and
dependency lifecycle scripts disabled. No database/configuration variables,
`NODE_OPTIONS`, or `NODE_PATH` were inherited. No datasource URL or credentials
were supplied. Node `24.21.0`, npm `11.19.0`, and the existing installed Prisma
`7.10.1` toolchain were reused; this was not a clean dependency installation.

Generation exited zero and produced 17 TypeScript files. Inspection verified
freshly created `client.ts`, `browser.ts`, `enums.ts`, `models.ts`, and
`internal/class.ts`, all nine model
exports/files, and an embedded schema matching the source. Git's existing ignore
rule covers generated output. No generated client was imported, instantiated, or
connected. No engine download was reported; installed dependency assets were
reused. Temporary source, dependency copy, output, and caches were removed.

The initial verification harness stopped before Prisma ran because npm rejected
using `/dev/null` for both user and global config. Distinct empty temporary files
resolved that harness issue without changing project configuration.

Both existing type-check commands passed in the original checkout. The full offline
suite first recorded 10 passed, 12 failed, and 0 skipped under restricted child
output capture; that run was a failure. An unchanged rerun outside the sandbox
passed all 22 tests across the two files, with 0 failed/skipped, corroborated by
the newly written JSON report. Existing tests and assertions were preserved. No
permanent test was added: the isolated real-generation check supplies focused
verification, and the next Docker stage will automate the generation command.

**Still unverified:** Fresh installation from the lockfile, engine preparation from
that installation, generation/type checks/tests in a disposable container, and
hosted GitHub Actions execution. Networking was not disabled in this preliminary
check. Checkpoint 1B.2B will implement the approved multi-stage verification
Dockerfile, separating dependency/required asset acquisition from network-disabled
generation and verification. No Dockerfile, ignore file, container, or workflow is
created by Checkpoint 1B.2A. Keep roadmap acceptance items unchecked until their
complete requirements execute successfully.

### Initial workflow acceptance and evidence

After reproducible installation and assessed client generation, run the existing
application/test type checks and offline test command from the local commands
section. Checkpoint 2 later adds its guard/validation tests to that same workflow.
No provisioning, database connection, or migration belongs to the initial job.

Retain current-run machine-readable JSON reports, including failing test runs,
under reviewed artifact paths and retention limits. Missing expected tests,
assertion errors, type errors, install/generation errors, or required artifact
failures must produce failed verification. Failed setup may prevent a report
from existing; identify that failure rather than uploading stale output or
claiming skipped tests passed. Verify actual push/PR success and controlled
failure paths, recording commands, files, counts, versions, artifacts, and limits.

Verify repository Actions availability, visibility/plan usage allowances,
compute/storage limits, and runner compatibility before implementation; do not
assume free or sufficient capacity. Set appropriate job timeouts and artifact
retention after that assessment. CI does not add continuous deployment or hosting.

## Checkpoint 2 — Planned test-target contract

Use the [approved Zod strategy](architecture.md#runtime-validation-and-schema-ownership)
for structural runtime validation, with explicit custom invariant/security
checks. This supersedes the manually implemented structural-validation proposal;
the safety architecture remains unchanged. The contract belongs inside registry
testing infrastructure, not a future shared application-contract package.

Before installation, assess Node/TypeScript compatibility, the actual MCP SDK's
requirements, direct/transitive Zod dependencies, exact version selection,
audit impact, lifecycle scripts, and manifest/lockfile consistency. Read-only
inspection at baseline `795639d` shows no direct workspace Zod declaration and a
locked transitive `zod` copy at `4.6.7`; MCP core/server declare `^4.2.0` requirements.
These are existing lockfile observations, not a selected version, compatibility
proof, or permission to rely on an undeclared transitive import. Reassess at the
implementation checkpoint before choosing any direct dependency.

The contract and offline tests must preserve these requirements:

| Policy | Required planned validation/evidence |
| --- | --- |
| UUID v4 run identity | Validate UUID version and format. Record the literal name templates and UUID normalization before implementation; do not accept any arbitrary UUID or prefix-only match. |
| Exact database and role names | Derive and compare exact run-specific names against independently supplied expected run context. Reject development/system identities and inconsistent or unexpected fields. An input cannot serve as its own independent ownership evidence. |
| Separate roles | Preserve controller/bootstrap separation, a migration owner, and a restricted non-owner test runner. Keep administrative credentials out of test workers. Offline checks establish declared identity consistency, not actual grants. |
| Structured connections | Require explicit host, port, database, role, and credential fields with no fallback to development `.env`, `DATABASE_URL`, ambient `PG*`, or driver defaults. No implicit coercion of security-sensitive values. |
| Network policy | Accept strict IPv4 loopback `127.0.0.1` and explicit valid ports, excluding reserved development ports. Pin the reserved set from reviewed configuration without loading development secrets; naming and exclusions supplement ownership verification. |
| Immutable validated configuration | Infer types from schemas where appropriate and preserve runtime immutability, including nested connection settings. Readonly types or a parsing clone alone must not permit post-validation target mutation. |
| Validation before execution | Keep a minimal boundary that validates before invoking a side-effecting action. Test valid controls and missing, malformed, unsafe, conflicting, and boundary inputs with fake actions; reject before provisioning/migration calls. |
| Secret-safe errors | Return allowlisted error identifiers/field descriptions. Never expose raw Zod errors, rejected inputs, credentials, full URLs, or nested secret-bearing causes in logs/reports. Test with fictional sentinels. |

The reserved set must cover the project's declared development port and
LessonForge's reserved port, plus any separately supplied configured reservations;
finalize this explicit policy in the implementation assessment. Dynamic loopback
port allocation remains Phase B work. Network policy may be reconsidered for a
future environment through architecture review, not an automatic fallback.

Offline schemas cannot prove actual database ownership, endpoint ownership,
connected identity, role privileges, or successful cleanup. Test-target names,
UUID matching, and reserved ports alone are insufficient. Checkpoint 2 completion
requires passing structural/security/error tests and type checks locally and in
the established CI workflow, without real database activity.

## Phase B/C and later CI extensions

Phase B implements one Docker-managed isolated PostgreSQL lifecycle used by the
same local and CI commands. Use the pinned project image with per-run storage,
run ownership, separate roles, and dynamic loopback ports; never reuse development
services or volumes. Do not introduce a second lifecycle based on CI-specific
database services. Verify Docker availability, networking/port mapping, resource
limits, startup readiness, and concurrency isolation in both WSL and hosted Linux.

Independently verify actual resource ownership, connected database/session,
role identity/privileges, expected run context/marker, and server version before
migration or test mutation. Apply the actual migration, verify a repeated deploy,
and close clients/processes and remove only owned resources after success and
startup/migration/test/cancellation failures. Cleanup failures fail verification
and must not mask the original error; document hard-kill and stale-resource limits.
Fresh local and actual hosted runs must establish these outcomes.

Phase C adds the detailed SQL matrix and actual constraint, unique-index,
restrictive-FK, trigger, retention, subsequent-version, fixture-storage, and role
privilege tests. Use valid controls, exact SQLSTATE/identifiers, transaction and
savepoint recovery, and test rollback without disabling retention triggers.
Distinguish a permission rejection from exercising a constraint or trigger.
Verify enforcement and cleanup locally and in CI, retaining current-run results.

M2 adds backend/HTTP behavior and per-matter authorization checks; M3 adds CLI
integration; M4 adds MCP contracts/authorization; M5 adds agent grounding and
evaluation; M6 verifies applicable demonstration and release readiness. Each
extension records actual commands, files, counts, artifacts, and limitations,
with failure on setup errors, missing tests, or cleanup errors. Existing
application authorization and read-only agent boundaries remain unchanged.
