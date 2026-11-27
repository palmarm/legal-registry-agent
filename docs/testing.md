# Registry testing infrastructure

This document covers M1 Phase A, Checkpoint 1: runner configuration,
type-checking, discovery, reporting, and infrastructure verification. The
[roadmap](roadmap.md) remains the authority for milestone gates. No roadmap
checkbox is completed by this document.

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

The generated Prisma client is ignored by Git. Existing generated output is
used for local checks. On a fresh checkout, generate it through the existing
`prisma:generate` command after the developer has verified the development
configuration. Do not run `prisma:check-connection` as part of these offline
commands. Generation and database connectivity are different operations.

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

Checkpoint 2 still needs explicit target configuration, offline safety guards,
and secure diagnostics. Phase B still needs isolated PostgreSQL provisioning,
live identity checks, real migration application/redeployment, and cleanup.
Phase C still needs SQL enforcement tests and the detailed SQL matrix. No
PostgreSQL integrity claim follows from this infrastructure suite. Nest
decorator metadata and dependency injection also need verification when M2
introduces backend tests; this checkpoint adds no alternative transformer.
