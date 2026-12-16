# Legal Registry & Matter Briefing Agent roadmap

A developer can create a fictional matter and add events through the Registry
CLI. An authorized registry user can ask a read-only briefing agent:

> Meeting the Director about this matter. Who are the parties, what happened at
> the last court session, which draft was approved, and what needs attention?

## Progress summary

- **Completed foundation:** M0 repository, runtime configuration, PostgreSQL/Prisma
  setup, and the specifically recorded earlier runtime/connectivity checks.
- **Current milestone:** M1. The schema is implemented; the migration is prepared,
  statically reviewed, and originally committed in `d7c473b` on `feat/matter-model`.
  Fresh PostgreSQL application and enforcement verification remain pending.
- **Completed Phase A checkpoint:** Checkpoint 1 testing infrastructure is committed
  in `795639d`; the recorded offline run passed 7/7 tests and both type checks passed.
- **Integrated Stage A/B prerequisites:** Credential-free generation (`dd46038`)
  and Stage B verification infrastructure (`614e711`) are integrated through PR #1
  into `staging` at `a4673fe`. Native lifecycle approvals, tooling regressions,
  and empty-suite safeguards are implemented and independently reviewed.
- **Recorded verification:** 74 tooling tests, 22 registry offline tests, and both
  compiler checks passed in earlier execution. Final independent review closed
  the empty-suite P2 using retained evidence/source consistency; fresh subprocess
  probes were blocked by EPERM. These remain historical review results; current
  1B.3 local checks are recorded separately in the testing guide.
- **Checkpoint 1B.2 closed:** Dependency assessment/remediation and exact-revision
  formal Docker acceptance at `b41a11f` passed, with independent acceptance review
  and developer closure/security reaffirmation on 8 December 2026. Recorded
  acceptance results: 22 registry tests, 74 tooling tests and both compiler checks
  passed; bundled Effect remains under restricted temporary acceptance.
- **CI foundation:** PR #5 integrated the offline workflow into `staging` at
  `0729adc`. Hosted verification and the post-merge staging check passed. The
  [15 December 2026 acceptance record](testing.md#hosted-ci-verification-and-acceptance--checkpoints-1b4-and-1b5)
  records formal completion of Checkpoint 1B.5 following developer confirmation
  of the operational requirements and security restrictions.
- **Phase A complete:** Checkpoint 2 accepted on 16 December 2026 after independent
  re-review and local/hosted verification, integrated through PR #7 at `3bcc0af`.
- **Next phase:** Phase B — Isolated migration execution. Connectivity, session
  identity, run-marker/ownership checks, privileges, disposable provisioning,
  migrations and owned cleanup remain pending. Milestone 1 stays open.

A demonstrably correct answer identifies the represented client and parties,
distinguishes a held court session from a scheduled hearing, and cites exact
source versions for document-supported claims. Supplied party identities come
from matter-header metadata; the agent must not invent document citations for
them. Every source citation resolves to its matter, logical document, and exact
version, passes current-user access checks when reopened, and returns that
version even after newer evidence exists.

For the fictional [ALA/DEMO/001 acceptance scenario](../fixtures/matters/ALA-DEMO-001/acceptance.md),
the answer must establish:

- Alder Lane Advocates represents Kito Workshop Ltd, the applicant (the party
  bringing the application). Mtoni Equipment Ltd and Rangi Installation Ltd are
  the first and second respondents (the parties responding).
- The dispute concerns a packing machine, supported by D01/v1.
- The last documented held court session is the 6 November 2026 mention, a
  session for progress checks or procedural directions. D02/v1 confirms the
  associate attended for Kito and counsel appeared for Mtoni. Rangi's attendance
  remains unconfirmed; it is neither confirmed attendance nor confirmed absence.
- D05/v1 approves response v1, identified by D04/v1, to send. D06/v2 is a later
  version of that same response and adds the commissioning-checklist request.
  No approval or dispatch is recorded for v2, and approval to send v1 does not
  establish that v1 was dispatched. These statements use the fixture's exact
  citation sets.
- With D01–D06, the hearing is scheduled for 3 December 2026 at 10:00 a.m.,
  supported by D03/v1. Adding D07/v1 changes it to 10 December 2026 at 11:30 a.m.
  D07 replaces D03, whose original version remains available.
- Attention items identify recorded gaps, such as the later draft's unrecorded
  approval/dispatch, without claiming an action never occurred or inventing a
  deadline, instruction, attendance result, source date, or timezone.

Run the acceptance fixture's identical question before and after adding D07 to
the same matter as the same registry user. Only the hearing field and its citation
may change; every other required field and citation set must remain identical.
Also demonstrate the Director-meeting question above, using the same evidence
rules. The two questions serve complementary product and regression checks.

## Current position and next step

The implementation history includes foundation commit `052aff3`, schema and
collaboration commit `5592577`, and initial migration commit
`d7c473b958e47281b87a550072f0ae218f8295aa` on `feat/matter-model`. Git confirms
that the migration commit adds both the SQL migration and Prisma migration lock.
Roadmap/research integration is recorded in `2835371`; testing infrastructure is
committed in `795639dbb9d635420624a59a731773271ee23bf5`. Credential-free generation
followed in `dd46038`, and Stage B verification infrastructure in `614e711`.
PR #1 merged into the integrated development baseline `staging` at
`a4673febd2320a67b8fb01058ad9d30b836f1b11`; `main` remains at `052aff3`.
The completed `feat/matter-model` branch was deleted locally and remotely.
Its references here identify historical origins, not a branch needed for future
work. The earlier separate documentation-branch status is also historical.

The schema is implemented and has passed Prisma validation, client generation,
and registry TypeScript checks in earlier sessions. The migration is prepared,
statically reviewed, and committed; PostgreSQL application and integrity
enforcement tests remain pending and execution remains unverified. The automated
test architecture has been selected for implementation:
Vitest, the installed Prisma Migrate CLI, and the existing `pg` driver, using a
dedicated temporary PostgreSQL instance for each run. Checkpoint 1's recorded
7/7 infrastructure tests and type checks remain historical evidence below.
Stage A/B adds credential-free generation, an isolated verification environment,
native lifecycle approval, and permanent regressions; the recorded Stage A/B
results are 74 tooling tests (57 unit, 17 integration), 22 registry offline tests,
and both compiler checks passing. See [testing evidence and limits](testing.md).

Dependency assessment (1B.2C.1) and targeted remediation (1B.2C.2) are integrated
through PR #3 at `b41a11f5e3169d6e10b16c19d57394bccd862c57`. Formal Stage C
(1B.2C.3) accepted that exact revision on 8 December 2026; independent review was
satisfactory and the developer approved Checkpoint 1B.2 closure. Full/production
audits at acceptance returned zero findings, while bundled Effect remains affected
under the restricted acceptance reaffirmed by the developer. The 15 December
reassessment and reaffirmation include reviewed hosted CI. Reassess by
7 January 2027 or earlier on an existing trigger.
See the [formal acceptance record](testing.md#formal-docker-acceptance-and-closure--checkpoint-1b2c3)
for runs, evidence and limitations.

Checkpoint 1B.3 integrated in PR #5. Checkpoint 1B.4 verified the initial
hosted workflow, and the Checkpoint 1B.5 acceptance record documents the
post-merge staging run, evidence preservation and reviewed-input restriction.
Checkpoint 2 and Phase A are complete following PR #7 and the
[16 December acceptance](testing.md#formal-checkpoint-2-acceptance-and-phase-a-closure).
Phase B provisioning and migrations are next. See the
[hosted acceptance evidence](testing.md#hosted-ci-verification-and-acceptance--checkpoints-1b4-and-1b5).

## Architecture and evidence boundaries

The [architecture](architecture.md) and [project instructions](../AGENTS.md)
establish these application responsibilities:

```mermaid
flowchart LR
    CLI["Registry CLI"] --> API["NestJS registry backend"]
    Agent["Read-only briefing agent"] --> MCP["MCP server"]
    MCP -->|"On behalf of the current user"| API
    API -->|"Prisma"| DB[("PostgreSQL")]
```

Only the backend accesses PostgreSQL in the application architecture. Isolated
test infrastructure may use direct SQL to prove database enforcement.

The MCP server exposes exactly two read-only tools: `get_matter_timeline` and
`read_matter_document`. The selected route for party and representation metadata
is the authorized matter header returned by `get_matter_timeline` from the
registry API. It includes the matter reference, representing firm, represented
client, applicant, and numbered respondents, alongside timeline source references.
The backend checks the current user's matter access before returning that header.
The agent composes the briefing from these two tools; no third briefing tool is
introduced.

Status distinguishes implemented artifacts, static review, and verified
execution. A manifest is evidence of declared dependencies, not a running
service; Prisma validation is not proof of PostgreSQL enforcement. Earlier
session checks are identified below, but committed automated run reports do not
yet exist. Local checks and retained Docker evidence remain distinct from
hosted execution and database verification.
Evidence links identify tracked implementation files. M1 retains the migration's
origin commit and object paths for auditability; that commit is included in the
integrated baseline. Committed migration evidence does not establish PostgreSQL
execution or constraint enforcement. Stage A/B generation and preliminary smoke
evidence alone do not establish final-source Docker acceptance or hosted compatibility.
The testing guide records formal Docker acceptance and hosted compatibility
for their respective revisions and environments.

## Delivery milestones

Milestones proceed in dependency order. Continuous local automated testing starts
with Phase A and accompanies every meaningful implementation change: run relevant
tests and type checks, record actual results, and resolve failures before claiming
verification. CI begins at Phase A Checkpoint 1B and expands alongside database,
HTTP, authorization, CLI, MCP, and agent features. It does not replace local checks.
The [architecture decisions](architecture.md#verification-architecture-and-ci-decisions)
own the rationale; the [testing plan](testing.md) owns operational verification.
No continuous deployment or hosting milestone is introduced.

A checked item records only its stated outcome: **implemented**, **statically
reviewed**, or **verified by execution**. These are not interchangeable.
Historical execution items below rely on the earlier session results identified
in the existing roadmap; their original checkpoint context remains authoritative.
The 1B.3 record separately identifies current local checks; committed automated
reports do not yet exist. Nearby code links identify the
implementation or command, not an additional claim that its behavior was tested.
Unchecked items require their own implementation or verification evidence.
Requested handovers are conditional reporting tasks, not additional gates that
block implementation while no handover has been requested.

### M0 — Repository and local infrastructure foundations

**Outcome:** A reproducible TypeScript workspace and local PostgreSQL/Prisma
development foundation.

**Dependencies:** None.

**Status:** Implemented in `052aff3`. Earlier sessions verified runtime versions,
Compose configuration, PostgreSQL readiness, and a read-only Prisma connection.
These checks do not establish application behavior or database integrity, and
have not been rerun for this roadmap.

**Evidence:** [root manifest](../package.json), [runtime version](../.nvmrc),
[shared TypeScript configuration](../tsconfig.base.json),
[PostgreSQL Compose configuration](../compose.yaml),
[registry manifest](../apps/registry-api/package.json),
[MCP manifest](../apps/mcp-server/package.json),
[Prisma configuration](../apps/registry-api/prisma.config.ts),
[database helper](../apps/registry-api/src/config/database.ts), and
[connection checker](../apps/registry-api/scripts/check-prisma-connection.ts).

#### Foundation checklist

- [x] **Implemented:** Initialize the Git repository and commit the foundation in `052aff3`;
  retain the workspace structure in the [root manifest](../package.json).
- [x] **Implemented:** Declare the registry API and MCP npm workspaces with ESM package
  boundaries; see the [registry manifest](../apps/registry-api/package.json) and [MCP
  manifest](../apps/mcp-server/package.json).
- [x] **Implemented:** Pin the runtime/toolchain declarations in [`.nvmrc`](../.nvmrc) and
  the [root manifest](../package.json).
- [x] **Implemented:** Add shared strict NodeNext TypeScript settings and workspace
  configurations; see [shared settings](../tsconfig.base.json), [registry
  settings](../apps/registry-api/tsconfig.json), and [MCP
  settings](../apps/mcp-server/tsconfig.json).
- [x] **Implemented:** Exclude local secrets, dependencies, generated client output, and
  build artifacts from version control in [`.gitignore`](../.gitignore).
- [x] **Implemented:** Document the application boundaries and fictional source/acceptance
  specification; see [architecture](architecture.md) and
  [ALA/DEMO/001](../fixtures/matters/ALA-DEMO-001/acceptance.md).
- [x] **Implemented:** Configure the pinned PostgreSQL image, loopback publishing,
  persistent development volume, and readiness health check in [Compose](../compose.yaml).
  Storage configuration does not prove restart/recovery behavior.
- [x] **Implemented:** Share validated local database URL construction between Prisma
  configuration and the checker; see the [database
  helper](../apps/registry-api/src/config/database.ts) and [Prisma
  config](../apps/registry-api/prisma.config.ts).
- [x] **Implemented:** Declare Prisma/adapter/driver dependencies and the ESM
  client-generation settings; see the [registry manifest](../apps/registry-api/package.json)
  and [generator block](../apps/registry-api/prisma/schema.prisma).
- [x] **Implemented:** Add the bounded read-only connection checker with secret-safe errors
  and connection cleanup; see [checker
  code](../apps/registry-api/scripts/check-prisma-connection.ts).
- [x] **Execution verified in an earlier session:** Run `node --version` and `npm
  --version`; observed versions matched the [declared toolchain](../package.json). This is a
  historical result, not a fresh environment check.
- [x] **Execution verified in an earlier session:** Run `npm run db:config`; Compose
  configuration validation passed. See the [command declaration](../package.json).
- [x] **Execution verified in an earlier session:** Inspect `docker compose ps --format json
  db`; the database was running and healthy. This does not establish integrity enforcement
  or persistence after restart.
- [x] **Execution verified in an earlier session:** Run `npm run prisma:check-connection
  --workspace @legal-registry/registry-api`; its read-only query reached the expected
  database and role. See [checker](../apps/registry-api/scripts/check-prisma-connection.ts).

Full clean-checkout setup documentation and end-to-end operational checks remain
in M6; the checked foundation items do not claim those outcomes.

**Exit criteria:** The developer can follow Ubuntu WSL setup commands, verify
declared runtime versions, validate Compose configuration without printing
secrets, generate the Prisma client, type-check the registry, and verify the
intended database connection. Configuration remains developer-owned unless
explicitly delegated. Repeatable setup documentation is completed by M6.

### M1 — Matter model, migration, and automated database enforcement

**Outcome:** The actual project migration applies safely in isolation, and
automated tests prove the database rules required by the fictional scenario.

**Dependencies:** M0; an implementation checkout containing committed migration
`d7c473b`, now included in the integrated `staging` baseline, for repeatable tests.

**Status:** The nine models are implemented in
[the Prisma schema](../apps/registry-api/prisma/schema.prisma). The initial
migration and migration lock were committed in `d7c473b` on `feat/matter-model`
and are now included in the integrated baseline.
The SQL was prepared and statically reviewed; successful PostgreSQL application
and integrity enforcement have not been verified. No migration was applied for
this roadmap update.

#### Completed schema and prepared migration work

- [x] **Implemented:** Define the nine models in `5592577`: RegistryUser, Matter,
  MatterAccess, MatterParty, Document, DocumentVersion, SourceLink, CourtEvent, and
  EventRecord. See the [schema](../apps/registry-api/prisma/schema.prisma).
- [x] **Implemented:** Model matter memberships and same-matter composite foreign keys in
  the [schema](../apps/registry-api/prisma/schema.prisma). Actual PostgreSQL rejection
  behavior remains in Phase C.
- [x] **Implemented:** Separate logical documents from exact source versions and
  version-targeted evidence links in the
  [schema](../apps/registry-api/prisma/schema.prisma); D04/D06 can share one response while
  D07 remains a separate notice.
- [x] **Implemented:** Keep party/representation metadata separate from source-recorded
  attendance and preserve nullable event dates/times in the
  [schema](../apps/registry-api/prisma/schema.prisma).
- [x] **Execution verified in an earlier session:** Run `npm run prisma:validate --workspace
  @legal-registry/registry-api`; schema validation passed. See the
  [script](../apps/registry-api/package.json).
- [x] **Execution verified in an earlier session:** Run `npm run prisma:generate --workspace
  @legal-registry/registry-api`; client generation passed. Generated output is ignored; see
  [generator settings](../apps/registry-api/prisma/schema.prisma) and [ignore
  rules](../.gitignore).
- [x] **Execution verified in an earlier session:** Run `npm exec -- tsc --project
  apps/registry-api/tsconfig.json --noEmit`; registry TypeScript checking passed. See
  [TypeScript configuration](../apps/registry-api/tsconfig.json).
- [x] **Prepared:** Generate the baseline SQL from an empty schema with the installed Prisma
  CLI and its local help. The committed migration evidence below contains nine tables, five
  enums, compound keys, and restrictive foreign keys.
- [x] **Prepared:** Add the named positive-version SQL check; inspect
  `DocumentVersion_versionNumber_positive_check` in the committed migration below.
  Enforcement is not yet execution-verified.
- [x] **Prepared:** Add the explicit respondent/applicant null-and-number rule; inspect
  `MatterParty_role_respondentNumber_check` in the committed migration below.
- [x] **Prepared:** Add `SourceLink_distinct_versions_check` to reject self-links in the
  committed SQL below; longer cycles remain backend work.
- [x] **Prepared:** Add the one-represented-client partial unique index in the committed
  migration below; actual insertion/update rejection remains unverified.
- [x] **Prepared:** Add the DocumentVersion update/delete prevention function and trigger in
  the committed migration below, including protection for unreferenced versions. Inserts and
  retention limits still require execution checks.
- [x] **Statically reviewed:** Review the prepared SQL against the schema and documented
  matter rules; the recorded review found no blockers. Static review and the migration
  contents below do not establish PostgreSQL execution.
- [x] **Committed:** Record the SQL migration and `migration_lock.toml` in
  `d7c473b958e47281b87a550072f0ae218f8295aa` on `feat/matter-model`; Git object paths and
  inspection commands follow.

**Committed migration evidence:** Git confirms these paths in `d7c473b`:

- `apps/registry-api/prisma/migrations/20261127081006_initial_matter_model/migration.sql`
- `apps/registry-api/prisma/migrations/migration_lock.toml`

Read the committed files from the repository root without changing branches:

```bash
git show d7c473b:apps/registry-api/prisma/migrations/20261127081006_initial_matter_model/migration.sql
git show d7c473b:apps/registry-api/prisma/migrations/migration_lock.toml
```

The selected test architecture is Vitest, the installed Prisma Migrate CLI,
the existing `pg` driver, and a dedicated temporary PostgreSQL instance per run.
Selection is complete. Phase A Checkpoint 1 and Stage A/B prerequisites have
recorded local verification. Checkpoint 2 has formal local/hosted acceptance.
Database execution remains pending in Phase B.

#### Phase A — Tooling, early CI, and offline guards

**Complete, 16 December 2026.** Checkpoint 1, Checkpoint 1B and Checkpoint 2
have satisfied their stated acceptance requirements. Phase B is next.

##### Checkpoint 1 — Testing infrastructure (completed)

- [x] **Implemented in `795639d`:** Add registry-local Vitest `5.1.2` and Vite `8.4.0`
  development dependencies; review lockfile and lifecycle scripts. Reuse existing
  TypeScript, Node types, and `pg`; no direct `pg` test types were required and the
  allowlist stayed unchanged. See [manifest](../apps/registry-api/package.json).
- [x] **Implemented in `795639d`:** Configure Node/ESM execution with separate offline
  and database discovery, no development environment-file loading, isolation,
  restoration, and no database lifecycle hooks. See [configurations](testing.md#dependencies-and-configuration).
- [x] **Implemented in `795639d`:** Add no-emission application/test type-check commands
  covering source, helpers, tests, scripts, and relevant configurations. See
  [test configuration](../apps/registry-api/tsconfig.test.json).
- [x] **Implemented and locally execution-verified at Checkpoint 1:** Add repeatable
  commands, console/JSON reports, empty-discovery failure, and assertion-failure
  exit checks. See [infrastructure tests](../apps/registry-api/test/offline/infrastructure.test.ts).
- [x] **Execution verified at Checkpoint 1:** Record 7/7 offline infrastructure tests
  passing, with 0 failed/skipped, and both type checks passing. These are recorded
  session results, not a new run or CI evidence; restricted sandbox output suppression
  remains documented in [testing limitations](testing.md#what-the-infrastructure-tests-establish).

##### Checkpoint 1B — Continuous Integration Foundation (complete)

**Dependencies:** Checkpoint 1 and the reviewed CI design; completed Stage A/B
prerequisites and formal Docker acceptance below do not satisfy hosted acceptance.

**Outcome:** Actual push and pull request runs reproduce the offline foundation
from a fresh checkout on GitHub-hosted Linux, with no database access.

**Completed implementation and recorded evidence:**

- [x] **Implemented in `dd46038` (Stage A / 1B.2A):** Add the independent
  [generation-only config](../apps/registry-api/prisma.generate.config.ts) and
  `prisma:generate:offline`. The path needs no development `.env`, credentials,
  dummy datasource URL, or database connection; the existing development config
  remains unchanged. Preliminary generation reused installed dependencies.
- [x] **Implemented in `614e711` (Stage B / 1B.2B):** Add
  [Dockerfile.verify](../Dockerfile.verify), [.dockerignore](../.dockerignore),
  [host](../scripts/verify-docker.mjs) and [runtime](../scripts/verify-container.mjs)
  helpers for controlled snapshots, non-root network-disabled verification,
  bounded termination, current reports, and owned-resource cleanup. Formal
  execution of these safeguards is recorded under completed Checkpoint 1B.2 below.
- [x] **Implemented:** Commit [.npmrc](../.npmrc) and exact-version native npm
  approvals in the [root manifest](../package.json), with policy and engine-asset
  checks. Recorded fresh-install and smoke results remain preliminary evidence
  for their specific source snapshots, not final acceptance or security clearance.
- [x] **Implemented:** Add the separate [tooling regressions](testing.md#tooling-regression-tests)
  and [execution guard](../scripts/test/run.mjs). Required files must execute actual
  non-skipped/non-TODO tests; passing file wrappers cannot hide empty entries.
- [x] **Recorded execution:** 74 tooling tests (57 unit, 17 integration), 22 registry
  offline tests across two files, and both compiler checks passed. Preserve test
  counts as historical results, not fixed discovery limits or new runs here.
- [x] **Independently reviewed:** Close the final empty-suite P2 finding. Retained
  execution evidence, source hashes and preservation checks supported readiness;
  fresh reviewer subprocess probes were blocked by EPERM and were not passes.
- [x] **Integrated:** Merge PR #1 at `a4673fe`, including Stage B commit `614e711`.
  Integration does not establish formal Docker, PostgreSQL, or hosted CI acceptance.

**Checkpoint 1B.2 — Reproducible Docker verification (closed, 8 December 2026):**

- [x] **1B.2A — Execution verified:** Credential-free generation after fresh locked
  installation with networking disabled; nine-model artifacts and embedded schema
  checked at the accepted revision. Development Prisma settings remain unchanged.
- [x] **1B.2B — Implemented, reviewed and execution verified:** Isolated verification
  infrastructure, native strict lifecycle approvals, permanent tooling regressions
  and empty-suite safeguards; current-run extraction and owned cleanup passed.
- [x] **1B.2C.1 — Assessed:** Review the earlier three-high and later three-high/one-critical
  findings, dependency paths, bundled code and practical reachability separately.
- [x] **1B.2C.2 — Remediated and approved within restrictions:** Resolve cross-spawn
  `7.1.2` and separately resolved Effect `3.22.6`; preserve Prisma `7.10.1` and
  lifecycle approvals. Acceptance audits exited zero with zero findings, not clearance
  of bundled Effect. Developer reaffirmed its restricted temporary acceptance on
  8 December 2026 and reaffirmed the reviewed hosted scope on 15 December.
  The bundled vulnerability remains. Review by 7 January 2027 or sooner on a trigger.
- [x] **1B.2C.3 — Formal Docker acceptance:** Exact committed revision
  `b41a11f5e3169d6e10b16c19d57394bccd862c57`, all 51 source hashes matching,
  fresh pull/no-cache build, actual runtime security inspection, generation,
  both compiler checks, 22 registry and 74 tooling tests passed. Real failing-test,
  missing-report and cancellation controls rejected correctly; owned cleanup and
  unrelated-resource preservation passed. A separate cache-enabled diagnostic
  inspected 17 layers. See [evidence and limitations](testing.md#formal-docker-acceptance-and-closure--checkpoint-1b2c3).
- [x] **Overall 1B.2 — Closed:** Independent acceptance review satisfactory; developer
  approved closure and the Stage C security reaffirmation on 8 December 2026.
  Review of retained evidence is not an independent rerun.

**Checkpoint 1B.3 — GitHub Actions implementation (integrated in PR #5):**

- [x] **Verified in hosted runs:** Record runner and image versions, Node `24.21.0`
  and npm `11.19.0` compatibility, timed execution, artifact retrieval and the
  public-repository standard compute allowance. Account-level storage and budget
  details are tracked separately from observed usage.
- [x] **Implemented:** Add [push/PR offline verification](../.github/workflows/ci.yml)
  with verified official action SHA pins, read-only permissions, event/ref concurrency
  and cancellation. No privileged execution or deployment.
- [x] **Implemented:** Configure locked installation with `npm ci`, explicit runtime
  setup, and the existing lifecycle-script restrictions; inspect any script needs
  without broadly enabling scripts or applying unrelated dependency fixes.
- [x] **Implemented:** Configure fresh generation through the assessed offline path, then run
  application/test type checks and `test:offline` using the existing local commands.
- [x] **Implemented:** Validate and select current-run machine-readable reports for upload,
  including valid test failures; seven-day retention and required upload failure propagation;
  distinguish missing reports caused by failed setup from successful verification.
  Missing expected tests, install/generation/type/test errors, and required artifact
  failures must not yield a green workflow.

**Checkpoint 1B.4 — Hosted CI verification (complete):**

- [x] **Execution verified:** Fresh locked installation, credential-free Prisma
  generation, both compiler checks, 22 registry tests across two files, and
  76 unit plus 17 integration tooling tests passed on the feature push and PR.
- [x] **Execution verified:** Automatic concurrency cancellation, valid failing
  diagnostic upload, missing-report rejection, and empty-discovery rejection.
  Independent review verified archive/report checksums, the PR merge revision and
  focused Docker regression evidence.

**Checkpoint 1B.5 — CI foundation acceptance (complete, 15 December 2026):**

- [x] **Reviewed and reaffirmed:** The developer accepted the residual bundled-Effect
  risk for local development, disposable Docker verification, and reviewed hosted
  CI under the existing restrictions and 7 January 2027 review deadline.
- [x] **Acceptance evidence recorded:** The successful staging push after PR #5,
  preserved hosted evidence, and confirmed worktree and branch cleanup are recorded
  alongside the publication deviation and security boundaries.
- [x] **Developer-confirmed operational controls:** Sole write/admin access,
  tightened and verified Actions settings, sufficient current storage/billing
  allowances, and complete source review before publication, workflow approval
  or rerun. Original source revisions were reviewed and authorized. The malformed
  destination was unintended. The 15 December tightening postdates the six
  original runs.

Checkpoint 1B closure preceded the Checkpoint 2 acceptance below. Milestone 1
remains open for Phase B database execution and Phase C SQL enforcement.

**Acceptance:** Fresh-checkout install, assessed client generation, both type checks,
and all expected offline tests pass in actual push/PR runs; current JSON artifacts
are retained and deliberate assertion/empty-discovery failures fail verification.
Setup failures cannot be mistaken for missing-test success. Permissions, action
pins, lifecycle restrictions, allowances, and runner compatibility are reviewed.
Keep hosted executions within the reviewed-input publication controls. See the
[hosted acceptance record](testing.md#hosted-ci-verification-and-acceptance--checkpoints-1b4-and-1b5)
for the checked outcomes and remaining evidence limits.

##### Checkpoint 2 — Zod test-target contract and offline guards (complete)

**Dependencies:** Reviewed and verified Checkpoint 1B; the approved safety policy in
[the testing contract](testing.md#checkpoint-2--accepted-test-target-contract).

- [x] **Assessed and declared:** Exact Zod `4.6.7` in registry-api development
  dependencies, matching the existing transitive version. The approved assessment
  covers runtime/ESM/MCP compatibility, licensing/security and lifecycle policy.
  Manifest and lockfile changes are limited to the workspace declaration.
- [x] **Implemented:** Component-owned Zod structural schemas and explicit custom security
  checks for the test-target contract, replacing the manual structural validation
  proposal. Infer types where appropriate; use no implicit security-sensitive
  coercion, reject unexpected fields, and make validated configuration immutable.
- [x] **Implemented:** Require compact lowercase UUIDv4 identity, exact run-specific database/role names, independently
  supplied expected run context, structured connection fields, separate migration
  owner/restricted runner roles, strict IPv4 loopback, and reserved development-port
  exclusions. Test the minimal validation-before-execution boundary. No fallback
  to development `.env`, `DATABASE_URL`, or implicit driver defaults is allowed.
- [x] **Offline coverage implemented:** Test missing/malformed configuration and unsafe database, endpoint, role, and
  run-ownership inputs; prove rejection occurs before any provisioning or migration call.
- [x] **Offline coverage implemented:** Test secret-safe connection configuration and error/report redaction without printing
  credentials or complete connection URLs; never expose raw Zod errors or inputs.
- [x] **Integrated into discovery:** The existing offline glob, type-check commands
  and CI report validation include the new guard tests without workflow edits.
- [x] **Execution verified:** Both compiler checks and 133 offline tests passed
  locally and on the feature push, PR #7 and post-merge staging execution.
  Final counts are 22 original tests, 87 initial guard cases and 24 regressions,
  with zero failed/skipped/TODO tests. Focused guard execution passed 111 tests.
- [x] **Documented:** The safety boundary and verification procedure are in the testing work, with the
  detailed SQL matrix retained there rather than duplicated in this roadmap.

The approved identifiers are `legal_registry_test_<runId>`,
`legal_registry_owner_<runId>` and `legal_registry_runner_<runId>`. The strict
candidate and independently supplied expected context, fixed diagnostic codes,
immutable copies and password policy are defined in the
[canonical testing contract](testing.md#offline-guard-implementation--checkpoint-2c).
The original P2 hidden/symbol-property finding was corrected with descriptor
snapshots and independently re-reviewed. Both compiler checks independently
passed, and the re-review found publication readiness. Earlier failures and
observed empty subprocess output remain in the historical testing record.
Formal acceptance of Checkpoint 2 and Phase A is dated 16 December 2026 at
`3bcc0af`, integrating `ebe4334` through PR #7. See
[the acceptance and hosted evidence](testing.md#formal-checkpoint-2-acceptance-and-phase-a-closure).
Actual database diagnostics and lifecycle verification remain in Phase B.

#### Phase B — Isolated migration execution

- [ ] Provision a uniquely owned temporary PostgreSQL instance using the pinned project
  image, isolated storage and an allocated loopback port, with no development service or
  volume reuse.
- [ ] Provision separate bootstrap, migration-owner, and non-owner test roles; keep
  administrative credentials out of test workers.
- [ ] Implement a test-only Prisma config that points to the real project schema/migrations
  and uses the same validated test target as the SQL tests.
- [ ] Verify the actual connected database, role/session identity, run marker, owned
  endpoint, and intended server version before any migration or test mutation.
- [ ] Apply the actual committed migration to a fresh isolated PostgreSQL database with
  Prisma Migrate; verify completed migration history and the expected database objects.
- [ ] Run migration deployment again against that same database; verify no migration is
  reapplied and history/state remain unchanged.
- [ ] Verify cleanup after successful execution: close clients/pools/processes and remove
  only resources owned by that run.
- [ ] Verify cleanup after startup, migration, test, and cancellation failures; report any
  hard-kill/stale-resource limitations without masking the original error.
- [ ] Repeat the isolated setup/migration procedure from another fresh run to demonstrate
  reproducibility without touching development data.
- [ ] Use the same Docker-managed lifecycle implementation locally and in GitHub Actions;
  verify Docker availability, host networking, dynamic loopback port allocation,
  resource limits, and role provisioning in both environments. Never reuse development
  services or volumes; administrative credentials remain outside test workers.
- [ ] Extend CI with provisioning, live ownership/session verification, migration and
  repeat deployment, and success/failure/cancellation cleanup. Preserve isolation,
  ownership, bounded resources, and reviewed artifact handling across concurrent runs.
- [ ] Record passing local and actual CI runs with commands, files, totals, migration
  history, and cleanup evidence. Setup, migration, ownership, or cleanup failures must
  fail verification rather than silently skip tests or hide the original error.

#### Phase C — SQL enforcement

- [ ] Build valid fictional prerequisite records for all nine models with explicit UUIDs;
  verify the successful graph before using it in rejection cases.
- [ ] Verify primary keys and generated unique indexes, including their matter/document
  scope and permitted nullable respondent numbers.
- [ ] Verify required fields, enum/datatype rejection, the represented-client default, and
  allowed unknown event date/time values.
- [ ] Verify positive document version enforcement using valid controls and zero/negative
  rejection cases.
- [ ] Verify respondent/applicant numbering and explicit null handling, including valid
  combinations.
- [ ] Verify every same-matter composite foreign key and missing-parent rejection, with all
  other prerequisites valid.
- [ ] Verify evidence self-link rejection and successful distinct-version links.
- [ ] Verify the partial unique index on represented clients for both insertion and update,
  with cross-matter and unrepresented-party controls.
- [ ] Verify restrictive parent deletes and key updates; distinguish FK rejection from
  DocumentVersion trigger rejection.
- [ ] Verify DocumentVersion updates are rejected, including no-op updates, metadata/content
  changes, and the update path of an upsert.
- [ ] Verify deletion is rejected for both referenced and unreferenced DocumentVersion rows,
  and failed multi-row mutations leave originals unchanged.
- [ ] Insert a subsequent response version; verify its successful storage and byte-for-byte
  preservation/retrieval of the original version by its exact tuple.
- [ ] Verify fixture storage before/after D07: 5/6 logical documents, 6/7 versions, 2/2
  court events, and 2/3 event records; preserve D01–D06 and the original schedule.
- [ ] Use exact SQLSTATE and applicable constraint/function identifiers with savepoint
  recovery; reject unrelated errors as false positives.
- [ ] Verify per-test rollback and suite teardown without disabling triggers or deleting
  immutable versions for routine cleanup.
- [ ] Run the complete local SQL suite and type checks from fresh isolated infrastructure,
  recording actual counts, failures, cleanup results, and verification limits.
- [ ] Verify actual migration-owner/restricted-runner privileges and rejection of forbidden
  operations; distinguish privilege failures from constraint/trigger enforcement.
- [ ] Run constraint, trigger, retention, subsequent-version, fixture-storage, and privilege
  checks locally and in CI through the shared lifecycle; retain machine-readable
  results and cleanup evidence and fail missing expected tests or cleanup failures.
- [ ] When explicitly requested at a meaningful verified M1 checkpoint, produce a Career
  Development engineering handover grounded in those actual results.

CI starts at Phase A Checkpoint 1B and expands with each phase. This supersedes
the original delayed post-M3 CI schedule; its requirements are preserved in the
[relocation table](#former-post-m3-ci-checklist--requirement-relocation).

**Exit criteria:** Automated tests prove fresh migration application, safe
repeat deployment, required keys/fields, same-matter relationships, named checks,
the one-client partial index, restrictive foreign keys, and rejection of version
updates/deletes even without incoming links. Inserting v2 must preserve v1.
Fixture storage has 5/6 documents, 6/7 versions, 2/2 court events, and 2/3 event
records before/after D07. Unsafe target tests fail closed; cleanup affects only
owned test resources. Test counts, failures, type checks, and cleanup limitations
are reported from actual execution. Verify these outcomes both locally and in CI;
do not treat the completed offline infrastructure checkpoint as database proof.

**Unlocks M2 when:** The implementation checkout includes committed migration
`d7c473b`; Phase A's offline guards and type checks pass; the real migration applies
and safely redeploys to fresh isolated test infrastructure; and Phase C's SQL
integrity, retention, subsequent-version, and fixture-storage checks pass. Local
commands and actual CI runs must reproduce those results and verify safe cleanup.
Static review or schema validation alone does not unlock backend implementation.
Checkpoint 1B and the applicable Phase A–C CI extensions are now part of this gate;
CI coverage for unimplemented later features is not required yet.

The development helper always reads root `.env`; merely setting
`DATABASE_URL` does not redirect it. Test configuration must have no development
fallback. Retention tests do not establish protection against privileged trigger
disabling, `TRUNCATE`, or schema drops.

### M2 — Registry backend, identity, and matter authorization

**Outcome:** The NestJS backend owns registry persistence, validation, and access
checks, with trustworthy identification of the current user.

**Dependencies:** M1's verified database gate (Phases A–C, including Checkpoint 1B
and repeatable local/CI checks), plus an agreed local identity mechanism and
creation/access policy. Future feature suites join CI when those features arrive.

**Status:** Planned. Dependencies and schema relationships exist; application
endpoints and authorization behavior are not implemented.

**Evidence:** [component responsibilities](architecture.md#components-and-responsibilities)
and [citation reopening requirements](architecture.md#document-versions-and-reopening-citations).

#### Delivery and verification checklist

- [ ] Select and document the trusted local current-user identity mechanism and the
  permission/membership policy for matter creation.
- [ ] Implement the NestJS application and Prisma/adapter persistence boundary with
  component-owned Zod input/configuration schemas, bounded connections, sanitized errors,
  and connection shutdown handling; retain explicit domain and authorization checks.
- [ ] Implement fictional matter creation with party/header metadata and consistent creator
  membership; verify successful creation and invalid-payload rejection through HTTP.
- [ ] Implement authorized event/source addition with transactional writes; verify a failed
  request leaves no partial records.
- [ ] Implement registry-term explanations in plain language and verify the response
  contract.
- [ ] Implement authorized matter-header/timeline reads with parties, representation,
  court-event assertions, and source/evidence references.
- [ ] Implement exact document-version reads using the complete matter/document/version
  tuple; verify v1 remains retrievable after v2 exists.
- [ ] Enforce current-user matter access on every relevant read/write; HTTP tests reject
  missing/untrusted identity and access to another user's ungranted matter.
- [ ] Test forged matter/document/version combinations and prevent substitution of a latest
  version for a requested exact source.
- [ ] Revoke matter access and verify that reopening a previously valid saved citation is
  denied.
- [ ] Implement and test evidence-target semantics and replacement-cycle/conflict validation
  in the backend without inventing approval, dispatch, attendance, or source ordering.
- [ ] Verify the CLI/MCP-facing API contract keeps PostgreSQL access inside the backend
  application boundary.
- [ ] Run local HTTP, authorization, database, and type checks together and extend the
  existing CI workflow with backend behavior and authorization tests; report actual
  commands/files/results and fail missing tests, setup, or cleanup errors.
- [ ] When explicitly requested after meaningful backend verification, produce a Career
  Development engineering handover with limitations and the resume point.

**Exit criteria:** Backend operations support fictional matter creation, event
addition, term explanation, matter context/timeline reads, and exact-version
retrieval. New matter creation checks its applicable permission and establishes
membership consistently. Every matter-scoped read/write checks the current
user's access. Document reads also check version-to-document-to-matter ownership;
saved citations are reauthorized and never silently upgraded to the latest version.

HTTP integration and authorization tests prove valid requests succeed, invalid
payloads fail, missing/untrusted identities are rejected, another user's
ungranted matter cannot be read or changed, forged document/version tuples fail,
and revoked access prevents citation reopening. Failed writes leave no partial
records. Evidence interpretation and replacement-cycle/conflict validation stay
in the backend, separate from SQL constraints. Only this application component
connects to PostgreSQL.

### M3 — Registry CLI and repeatable fictional scenario

**Outcome:** The developer, acting as a registry user, can operate the Registry
CLI and rebuild the demonstration from supplied fictional facts.

**Dependencies:** M2 and its verified request/identity contracts.

**Status:** Planned. The acceptance file specifies sources; full fixture loading
and CLI operations are not implemented.

**Evidence:** [CLI responsibilities](architecture.md#components-and-responsibilities)
and [source inventory](../fixtures/matters/ALA-DEMO-001/acceptance.md#source-inventory-and-exact-version-citations).

#### Delivery and verification checklist

- [ ] Implement the Registry CLI entry point with current-user identity propagation to the
  backend, useful output, and tested failure exit behavior.
- [ ] Implement and integration-test `create_demo_matter` through the registry API.
- [ ] Implement and integration-test `add_demo_event` through the registry API.
- [ ] Implement and integration-test `explain_registry_term` through the registry API, using
  plain-language legal explanations.
- [ ] Build the repeatable ALA/DEMO/001 routine for metadata and D01–D06, including the
  shared response document and exact evidence relationships.
- [ ] Add only D07 to that same matter through the supported backend operation; preserve
  both notice versions and reuse the same hearing event.
- [ ] Verify both scenario stages' record counts, source labels, unknown values, and
  unchanged earlier evidence.
- [ ] Define and test safe repeat-run behavior that does not reset arbitrary development
  data.
- [ ] Verify unauthorized CLI writes and backend failures produce correct errors without
  partial changes or secret exposure; retain no direct CLI database access.
- [ ] Document Ubuntu WSL CLI/scenario commands; run CLI, HTTP, authorization, SQL, and
  type checks locally and in the existing CI workflow. Verify actual CLI integration
  runs and retain machine-readable results and cleanup limitations.
- [ ] When explicitly requested after meaningful CLI/scenario verification, produce a Career
  Development engineering handover with actual results and a resume point.

**Exit criteria:** CLI operations `create_demo_matter`, `add_demo_event`, and
`explain_registry_term` call the backend and present useful success/error output.
A documented routine builds ALA/DEMO/001 with D01–D06, then adds only D07 to the
same matter. It preserves source labels, logical document/version relationships,
evidence links, metadata, and unknown values. Repeat-run behavior is explicit
and does not reset arbitrary development data.

CLI integration tests prove backend invocation, identity propagation, expected
scenario contents/counts, rejection of unauthorized writes, and correct error
exit behavior. Registry terms are explained in plain language. The CLI has no
direct database access.

#### Former post-M3 CI checklist — requirement relocation

The timing of the original five-item CI checkpoint is superseded by early,
incremental CI. Every requirement is retained below; this table is traceability,
not a deferred CI milestone. No relocation claims implementation or verification.

| Original requirement | New location and required evidence |
| --- | --- |
| CI-1: Agree the CI environment and isolated PostgreSQL/Docker resources and roles. | M1 Phase A Checkpoint 1B selects/verifies hosted Linux and runtime/usage compatibility; Phase B verifies common Docker lifecycle resources, networking, ownership, and separate roles locally and in CI. |
| CI-2: Automate established local type, offline-guard, SQL, HTTP, authorization, and CLI checks on proposed changes. | Checkpoint 1B adds types/offline infrastructure; Checkpoint 2 adds runtime validation/guards; Phase B/C add migrations and SQL/privileges; M2 adds HTTP/backend/authorization; M3 adds CLI integration. Push/PR automation grows with each feature. |
| CI-3: Retain machine-readable results and fail on setup, missing-test, and cleanup failures. | Checkpoint 1B establishes artifact and failure rules; Phase B/C add owned-resource cleanup and SQL reports. M2–M6 retain these requirements for their applicable suites. A failed setup never becomes a passing skipped suite. |
| CI-4: Verify actual CI runs and record commands, files, passed/failed/skipped counts, and limitations. | Checkpoint 1B verifies actual push/PR runs; every later phase/milestone records its own local and CI extension results. Previous green runs do not verify new suites. |
| CI-5: Add MCP/agent evaluations with M4/M5 and verify complete coverage before M6 exits. | M4 adds MCP contracts/authorization; M5 adds agent grounding/evaluations; M6 verifies all applicable demonstration and release-readiness checks and reports any gaps. No deployment is implied. |

### M4 — Read-only MCP access backed by the registry API

**Outcome:** The agent can obtain the authorized matter header, timelines, and
exact source versions through the two agreed tools.

**Dependencies:** M2 API and identity contracts and M3's repeatable scenario.
The authorized matter header in `get_matter_timeline` is the selected metadata
route; implement and verify its response fields alongside these contracts.

**Status:** Planned. The MCP workspace declares its SDK dependency; the server
and tools are not implemented.

**Evidence:** [MCP architecture](architecture.md) and
[MCP workspace manifest](../apps/mcp-server/package.json).

#### Delivery and verification checklist

- [ ] Implement the MCP server and backend API client using the agreed transport and trusted
  current-user propagation.
- [ ] Implement `get_matter_timeline` with the authorized matter header: reference, firm,
  represented client, applicant, and numbered respondents; verify metadata provenance and
  access denial.
- [ ] Return timeline assertions, source tuples, supersession information, and exact
  approval-target references through `get_matter_timeline`; verify its API contract.
- [ ] Implement `read_matter_document` with full matter/document/version selection and
  backend authorization on every call.
- [ ] Verify protocol discovery exposes exactly the two agreed read-only tools, with
  validated inputs and no mutation tool.
- [ ] Verify the model cannot choose or forge an arbitrary current user through tool
  arguments.
- [ ] Exercise the changed-hearing route: retrieve D07's current schedule and reopen the
  saved original D03/v1 notice.
- [ ] Exercise the approval route: read D05/v1, follow its target to D04/v1, and separately
  read D06/v2 without carrying approval forward.
- [ ] Test cross-matter tuples, revoked access, malformed inputs, and backend outages;
  preserve useful errors without fabricating records.
- [ ] Verify MCP code delegates record access to the API and does not connect directly to
  PostgreSQL.
- [ ] Run local protocol/integration/type checks and add them to CI as this milestone
  arrives; verify actual MCP tool contract and authorization runs with machine-readable
  results. Use component-owned Zod contracts compatible with the actual SDK.
- [ ] When explicitly requested after meaningful MCP verification, produce a Career
  Development engineering handover with actual protocol results and remaining limits.

**Exit criteria:** Protocol tests enumerate exactly `get_matter_timeline` and
`read_matter_document`. Both delegate to the backend on behalf of the current
user, retain citation identifiers, and expose no mutation capability. The agreed
response contracts must support these observable routes:

| Information needed | Route through the two tools | Passing observation |
| --- | --- | --- |
| Parties and representation | `get_matter_timeline` returns the authorized matter header from the registry API, including the matter reference, representing firm, represented client, applicant, and numbered respondents. | The agent identifies the fixture parties and labels their origin as matter metadata, without inventing document citations. Access-denial tests prove that an unauthorized current user cannot obtain the header. |
| Changed hearing | `get_matter_timeline` exposes the current schedule, its source tuple, and the supersession relationship; `read_matter_document` opens D03/v1 and D07/v1 at their exact tuples. | After adding D07, the current hearing is 10 December at 11:30 a.m.; a saved D03/v1 citation still opens the original 3 December, 10:00 a.m. notice. |
| Exact approved draft | `get_matter_timeline` exposes D05/v1's approval link targeting the full matter/document/version tuple for D04/v1. `read_matter_document` opens the review and that target, and can separately open D06/v2. | D04/v1 still returns the reviewed draft after D06/v2 exists; approval is not carried to v2. The regression briefing retains the fixture's required citation sets. |

Integration tests prove these routes, same-user access, denied cross-matter
access, propagated backend errors, and exact-version reopening after newer
versions/notices exist. Saved citations and approval targets use complete
matter/document/version tuples. The model cannot choose an arbitrary identity
through tool arguments. No MCP component accesses PostgreSQL directly.

### M5 — Briefing agent and fictional-scenario evaluation

**Outcome:** The read-only agent answers the Director-meeting question and the
fixture's regression question with verifiable, appropriately limited claims.

**Dependencies:** M4; an agreed agent runtime/model configuration.

**Status:** Planned. Acceptance expectations exist; no agent is implemented or
evaluated.

**Evidence:** [expected fields and two-run procedure](../fixtures/matters/ALA-DEMO-001/acceptance.md#two-runs-with-the-same-briefing-question).

#### Delivery and verification checklist

- [ ] Select and record the agent runtime/model configuration and constrain the agent to the
  two read-only MCP tools.
- [ ] Implement structured briefing fields and exact source-tuple citations, with
  matter-header metadata provenance kept distinct from document evidence.
- [ ] Demonstrate party/representation identification through the authorized header in
  `get_matter_timeline` without invented document citations.
- [ ] Evaluate the Director-meeting question and the fixture's regression question against
  the supplied fictional facts.
- [ ] Verify the agent distinguishes the held mention from scheduled hearings and preserves
  Rangi's unconfirmed attendance.
- [ ] Verify approval targets D04/v1 through D05/v1 while the latest response is D06/v2;
  preserve the lack of recorded v2 approval or established dispatch.
- [ ] Reopen every factual source citation through `read_matter_document` and compare the
  returned exact version/content with the supported claim.
- [ ] Follow the approval target and reopen D04/v1 after D06/v2 exists, using the complete
  matter/document/version tuple.
- [ ] Repeat each identical question against unchanged D01–D06 evidence; verify every
  structured field and citation set in the repeatability table below.
- [ ] Repeat each identical question with D07 already present and evidence unchanged; verify
  the same per-field repeatability requirements.
- [ ] Run the separate before/after-D07 regression with the identical fixture question,
  current user, and matter; permit only the hearing field/citation to change.
- [ ] Reopen saved D03/v1 after D07 exists and verify the original notice remains available
  while the current hearing uses D07/v1.
- [ ] Verify normalized attention gaps and uncertainty remain evidence-backed; label
  recommendations and do not invent deadlines or actions.
- [ ] Evaluate untrusted source instructions and missing/tool-failure cases; retain the
  read-only boundary and avoid fabricated facts.
- [ ] Record evidence snapshots, runtime/model settings, commands, actual evaluation
  results, and limitations; run local checks and verify actual CI agent evaluations
  for grounding, uncertainty, exact citation reopening, unchanged evidence, and D07.
- [ ] When explicitly requested after meaningful agent verification, produce a Career
  Development engineering handover without inventing learning or assessment outcomes.

**Exit criteria:** Automated evaluations check required fields, exact citation
sets, source reopening, and unsupported claims. Through the two MCP tools, the
agent identifies parties from the authorized matter header returned by
`get_matter_timeline`, follows changed hearing information, and reopens the exact
approved draft with `read_matter_document`. D04/v1 still opens after D06/v2;
D05's approval remains attached to v1; neither approval nor dispatch is inferred
for v2. D02's attendance uncertainty survives the briefing.

**Unchanged-evidence repeatability:** Repeat an identical question with the same
current user, matter, evidence snapshot, and recorded runtime/model configuration.
Apply this check to each demonstration question; compare each question with its
own repeat, both before D07 and with D07 present. The following structured values
and per-field citation sets must match; citations resolve to the same full
matter/document/version tuples:

| Structured fields | Matching evidence/provenance |
| --- | --- |
| Matter reference; representing firm; represented client; party identities, roles, and respondent numbers | Same authorized matter-header values and metadata provenance; no invented document citations. |
| Dispute | Same value and `[D01@v1]`. |
| Last documented held court session: kind, date, and known/unknown time | Same values and `[D02@v1]`. |
| Attendance for Kito, Mtoni, and Rangi, including confirmation/uncertainty status | Same values and `[D02@v1]`; Rangi remains unconfirmed. |
| Current hearing date/time and supersession relationship | Same values and `[D03@v1]` before D07, or `[D07@v1]` with D07 present. |
| Latest response document/version and content change | Same v2 identity/content and `[D06@v2]`. |
| Approval: approved v1 target tuple, approval-to-send scope, and no recorded v2 approval | Same values and citation set `{[D05@v1], [D06@v2]}`. |
| Dispatch: not established by supplied records, including no recorded v2 dispatch | Same values and citation set `{[D05@v1], [D06@v2]}`. |
| Attention evidence gaps: Rangi's unconfirmed attendance, unrecorded v2 approval, and unestablished dispatch | Same normalized gap/status and affected party/version references; `[D02@v1]` for attendance and `{[D05@v1], [D06@v2]}` for approval/dispatch. |

Compare citation sets without depending on their presentation order. Exact prose
and clearly labeled recommendation wording may vary; required facts, uncertainty
statuses, evidence gaps, source versions, and citation sets may not. Reopen the
citations on each repetition, including the exact approved-draft target.

**Before/after-D07 regression:** Separately use the same fixture question, current
user, and matter across the evidence change. Adding only D07 changes the hearing
field and its citation from D03/v1 to D07/v1; every other required field and
citation set remains identical. A saved D03/v1 citation still opens the original
notice. This regression does not replace the unchanged-evidence repeatability
check.

The agent distinguishes held and scheduled events and presents attention items
as evidence-backed gaps or clearly labeled recommendations. It uses only the
read-only tools, treats source content as evidence rather than authority to
change its behavior, and reports unavailable evidence/tool failures without
fabrication. Evaluation inputs, runtime/model settings, failures, and limitations
are recorded; no unperformed assessment is claimed.

### M6 — End-to-end demonstration, repeatability, and handover

**Outcome:** Another local run can reproduce the intended product outcome and
inspect the evidence supporting it.

**Dependencies:** M0–M5 and their passing applicable local and CI checks, built
incrementally from M1 Phase A Checkpoint 1B. No separate delayed CI gate remains.

**Status:** Planned; no complete application demonstration has been executed.

**Evidence:** [acceptance procedure](../fixtures/matters/ALA-DEMO-001/acceptance.md#acceptance-procedure)
and [handover instructions](../AGENTS.md#milestone-handovers).

#### Delivery and verification checklist

- [ ] Complete and verify Ubuntu WSL setup instructions from a suitable fresh checkout,
  including runtime/dependencies and the committed migration source.
- [ ] Document developer-controlled configuration and intended migration targeting without
  exposing credentials; apply configuration only personally or through explicit delegation.
- [ ] Verify service startup, intended database connection, agent/tool connectivity, and
  safe shutdown using documented commands.
- [ ] Rebuild D01–D06 reproducibly through the Registry CLI and demonstrate the
  Director-meeting and fixture questions as an authorized registry user.
- [ ] Add D07 to the same matter and run the complete changed-hearing demonstration without
  modifying earlier sources.
- [ ] Reopen every demonstration citation, including the exact approved D04/v1 draft and the
  superseded D03/v1 notice.
- [ ] Run the end-to-end CLI → backend and agent → MCP → backend paths, plus an unauthorized
  current-user case for relevant reads/writes.
- [ ] Verify repeatable setup/scenario execution and safe cleanup/recovery boundaries
  without resetting arbitrary development data.
- [ ] Run applicable database, HTTP, authorization, CLI, MCP, agent, type-checking, and CI
  checks, including demonstration and release-readiness verification; retain current
  machine-readable results, commands/files/counts, and identify missing or failed
  verification. This is verification only, not deployment or hosting automation.
- [ ] Document identity/secrets handling, role/retention limits, operational recovery notes,
  and remaining reliability gaps.
- [ ] When explicitly requested at the meaningful verified demonstration milestone, produce
  the Career Development engineering handover with branch/commit, actual commands/results,
  limitations, and explicit next milestone/resume point.

**Exit criteria:** Documented Ubuntu WSL commands cover prerequisites,
developer-controlled configuration, migration application to the intended
environment, service startup, scenario construction, both briefing questions,
D07 addition, citation reopening, verification, and safe shutdown. An end-to-end
test exercises CLI → backend and agent → MCP → backend, including an unauthorized
user case and the changed-hearing regression.

Database, HTTP, authorization, CLI, MCP, and agent checks run through repeatable
commands; automation retains actual results and identifies infrastructure
failures rather than silently skipping them. Operational notes cover identity
and secret handling, role/retention limits, recovery and cleanup boundaries, and
known reliability gaps. A milestone handover, when explicitly requested, records
the implementation, commands, verification, unresolved limits, and resume point.

## Open decisions

- Choose the local current-user identity mechanism, trusted propagation through
  CLI/MCP, and permission/membership policy for creating a matter.
- Choose the MCP transport and agent runtime/model, including local operational
  configuration and how repeatable evaluations record runtime changes.
- Reassess the restricted bundled-Effect risk by 7 January 2027 or earlier if
  upstream remediation or exposure changes.
- Finalize test-infrastructure resource limits, Docker availability/networking,
  role provisioning, and cleanup guarantees locally and in CI in Phase B.
  GitHub Actions hosted Linux, common Docker lifecycle, dedicated PostgreSQL,
  Vitest, Prisma Migrate, and `pg` are selected; execution remains unverified.

Branching and review ownership follow the [development workflow](development-workflow.md);
they are established practices, not unresolved architecture choices. PR #1
integrated the matter model and Stage B infrastructure into `staging`.

## Maintenance rule

Update each milestone's status when verification evidence changes, recording
what ran and its limits. Assess new scope against the demonstration outcome
before adding it. Keep implementation and operational documentation in this
repository; Career Skills Lab remains separate. At meaningful verified milestones,
call for a Career Development engineering handover; generate it when explicitly
requested under the [handover instructions](../AGENTS.md#milestone-handovers),
not after every commit. Ground it in the commands actually executed, actual
results, verification limitations, and an explicit next milestone and resume
point. Do not invent learning or assessment evidence, expose sensitive values,
or access Career Skills Lab without authorization. Do not replace recorded
evidence with completion claims based only on plans, reviews, or declared
dependencies.

Use the [development workflow](development-workflow.md#documentation-ownership) for
document responsibilities and authorized task/review/integration procedures. Its
[handover template](development-workflow.md#milestone-handover-template) retains
all twelve required fields; the explicit-request rule remains in AGENTS.md.
