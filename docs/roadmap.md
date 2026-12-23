# Legal Registry & Matter Briefing Agent roadmap

Build a local learning project where a registry user can create a fictional
matter, record events and obtain a briefing grounded in exact source versions.
The demonstration uses the [ALA/DEMO/001 acceptance fixture](../fixtures/matters/ALA-DEMO-001/acceptance.md)
and the Director-meeting question below.

> Meeting the Director about this matter. Who are the parties, what happened at
> the last court session, which draft was approved, and what needs attention?

## Current position and next step

- **M0 complete.** The repository, runtime, development PostgreSQL setup and
  earlier read-only connectivity checks form the local baseline.
- **M1 Phase A complete.** Testing infrastructure, Docker verification, offline
  CI and Zod test-target guards were accepted. Checkpoint 2 closed on
  16 December 2026 at `3bcc0af` through PR #7. The matter model and initial
  migration are committed. See the [Phase A acceptance](testing.md#formal-checkpoint-2-acceptance-and-phase-a-closure).
- **M1 Phase B.** The baseline controller passed disposable migration, repeat
  deployment, restricted-worker checks and owned cleanup locally and on hosted
  staging after PR #9. Cancellation, recovery and concurrent-run checks remain
  open. See [hosted migration evidence](testing.md#hosted-migration-baseline-after-pr-9).
- **M2 in progress.** Authenticated fictional matter creation is the first
  Registry API feature. Independent review and hosted verification of this
  change remain acceptance gates. See [M2](#m2--registry-backend-identity-and-matter-authorization).

## Architecture and evidence boundaries

The Registry CLI calls the NestJS backend for `create_demo_matter`,
`add_demo_event` and `explain_registry_term`. Only the backend accesses
PostgreSQL during application operation. The briefing agent uses the separate
MCP server's two read-only tools, `get_matter_timeline` and
`read_matter_document`. The server forwards requests on behalf of the current
user and the backend enforces authorization and exact version ownership.
The authorized timeline header supplies party and representation metadata.
Document claims require exact matter/document/version citations that can be
reopened with current access checks. See [architecture](architecture.md).

## Feature-driven implementation sequence

1. Verify disposable provisioning, actual target identity, migration, repeat
   deployment and owned cleanup before starting backend features.
2. Build fictional matter creation, then add events and sources and implement
   authorized reads. Develop M1 Phase C enforcement tests alongside the M2
   features that depend on those rules. Keep M1 open until all its criteria pass.
3. Extend local checks and CI as each feature arrives. Before accepting a feature,
   verify the database rules it relies on, input validation, access control and
   its public contract. Before accepting the first backend feature, establish
   repeatable local and hosted execution of the disposable database path.
4. Add the Registry CLI, read-only MCP and briefing agent in dependency order.
   Verify the complete fictional demonstration once the pieces work together.

Use the [development workflow](development-workflow.md) for focused research,
implementation and review. Record commands, executed files, counts, outcomes
and limitations in [testing](testing.md). CI retains current machine-readable
evidence and fails on setup, missing-test, execution or cleanup errors as
applicable. Earlier passes establish only the revision and scope recorded.

## Delivery milestones

### M0 — Repository and local infrastructure foundations

**Complete.** A developer can use the declared TypeScript toolchain, validate
Compose configuration, generate the Prisma client, type-check and verify the
intended development connection using bounded, secret-safe commands. No prior
milestone is required. Fresh-checkout demonstration and shutdown checks are
part of M6. See [development setup](development-setup.md) and
[foundation evidence](testing.md#historical-milestone-1-foundations).

### M1 — Matter model, migration, and automated database enforcement

**Open.** Depends on M0. The nine-model [Prisma schema](../apps/registry-api/prisma/schema.prisma)
preserves matter membership, logical documents and exact source versions,
version-targeted evidence, independent matter metadata, and unknown event dates
or times. The reviewed [initial migration](../apps/registry-api/prisma/migrations/20261127081006_initial_matter_model/migration.sql)
and migration lock originated in `d7c473b`.

#### Phase A — Tooling, early CI, and offline guards

**Complete.** Checkpoint 1 established offline discovery, failure handling and
type checks. Checkpoint 1B accepted credential-free generation, Docker
verification, dependency remediation and the hosted offline workflow.
Checkpoint 2 accepted strict Zod target validation before use. The records
distinguish local, Docker, hosted and independent review evidence. See
[Docker acceptance](testing.md#formal-docker-acceptance-and-closure--checkpoint-1b2c3),
[hosted CI acceptance](testing.md#hosted-ci-verification-and-acceptance--checkpoints-1b4-and-1b5)
and [Phase A closure](testing.md#formal-checkpoint-2-acceptance-and-phase-a-closure).

#### Phase B — Isolated migration execution

Local execution established provisioning, session identity, migration history
and expected schema objects, repeat deployment and cleanup after success and a
controlled failure. The staging run after PR #9 established the hosted success
path for the initial migration and two restricted-worker checks. Matter
creation extends the same controller, with hosted execution for the new
migration and checks still due before feature acceptance.

- Provision the pinned PostgreSQL image with owned storage and a dynamic
  loopback endpoint. Keep bootstrap, migration-owner and restricted runner
  identities separate. Keep bootstrap credentials out of test workers.
- Validate the target independently of development configuration. Verify Docker
  ownership, endpoint, actual session/database identity, server version, run
  marker and relevant role privileges before migration or test mutation.
- Apply the reviewed migrations through a test-only Prisma configuration.
  Verify migration history and schema objects, then deploy again and prove
  history and state are unchanged.
- Close clients and processes and remove only owned resources. Verify success,
  startup/migration/test failure and cancellation cleanup. Preserve the
  original failure and report cleanup or hard-kill limitations.
- Reproduce fresh runs locally and in CI with one lifecycle. Verify networking,
  resource limits, role setup and concurrent-run isolation. Retain actual
  execution and cleanup evidence before accepting the first backend feature.

#### Phase C — SQL enforcement

Run the [SQL verification matrix](testing.md#phase-c-sql-verification-matrix)
with the relevant backend features. M1 closes when the lifecycle and all
applicable SQL rules, fixture integrity, retention and privilege checks pass
locally and in CI. Database constraints complement backend authorization and
evidence semantics.

### M2 — Registry backend, identity, and matter authorization

**In progress.** The first feature adds local username/password authentication
and a bearer token for creating a fictional matter. PostgreSQL supplies
creation permission and stores the creator membership with the matter and
parties in one transaction. M1 Phase C overlaps with M2. Event and source
addition, term explanation, authorized timeline/header reads and exact-version
reads follow creation. See the [HTTP contracts](architecture.md#local-authentication-and-matter-creation).

Accept each feature with NestJS HTTP integration checks, component-owned Zod
contracts, relevant SQL enforcement, bounded connections and shutdown, and
secret-safe errors.
Creation checks permission and establishes membership atomically. Failed writes
leave no partial records. Every matter-scoped read/write checks current-user
access. Cover missing or untrusted identities, cross-matter access, forged
version tuples and revocation when reopening saved citations. Exercise evidence
targeting and supersession cycles/conflicts in backend tests.

### M3 — Registry CLI and repeatable fictional scenario

**Planned.** Depends on M2's verified request and identity contracts. The three
CLI operations call the backend, propagate identity, explain terms plainly and
test useful errors and exit codes, including denied writes and backend failure.
A repeatable routine builds D01–D06 and adds only D07 to the same matter and
hearing event. Verify source labels, exact relationships, counts and preserved
unknowns and earlier evidence. Define safe repeat runs without resetting
arbitrary development data. Document Ubuntu WSL commands and verify the CLI
integration locally and in CI.

### M4 — Read-only MCP access backed by the registry API

**Planned.** Depends on the M2 API and identity contracts and M3 fixture.
Verify discovery and validated inputs for exactly the two read-only tools,
including trusted identity propagation, authorized metadata, timeline assertions,
supersession and the exact approval target. Verify denial for malformed or
cross-matter tuples and revoked access, failure propagation, and source
reopening after newer evidence exists. The model cannot select the current
user through tool arguments. Verify protocol, access and type checks locally
and in CI.

### M5 — Briefing agent and fictional-scenario evaluation

**Planned.** Depends on M4 and a recorded runtime/model configuration.
Produce structured evidence-backed briefings for the Director-meeting and
fixture questions. Use the authorized matter header for parties, distinguish
the held mention from the scheduled hearing, keep Rangi's attendance
unconfirmed and preserve v1 approval without inferring v2 approval or dispatch.
Report evidence gaps and tool failures. Treat source text as evidence and
preserve exact citation tuples.

Evaluate instructions embedded in untrusted source documents, missing evidence,
and failures from either an MCP tool or the backend. Each case must preserve
read-only behavior, report uncertainty or failure, and avoid fabricated claims.
Record evidence snapshots, runtime settings and local and hosted evaluation
results for the ordinary and negative cases.

Repeat each question with the same matter, user, snapshot and runtime/model
settings, both before and after D07. Match required structured values,
uncertainty, gaps and per-field citation sets, independent of presentation
order. Reopen every citation, including the exact approved draft. Then compare
the same fixture question before and after adding only D07. Only the hearing
field and its citation may change, and the original D03/v1 notice must still
open. The fixture owns exact dates, parties, sources, citations and expected
fields. See the [two-run procedure](../fixtures/matters/ALA-DEMO-001/acceptance.md#two-runs-with-the-same-briefing-question)
and [repeatability criteria](testing.md#briefing-repeatability-evidence).

### M6 — End-to-end demonstration, repeatability, and handover

**Planned.** Depends on M0–M5 with their applicable checks. Verify fresh Ubuntu
WSL setup, developer-controlled configuration, migration targeting, startup,
database and tool connectivity, safe shutdown and recovery. Build the fixture
via the Registry CLI and exercise both briefing questions, D07, reopening all
citations and unauthorized read/write cases. Run applicable SQL, HTTP,
authorization, CLI, MCP, agent, compiler and CI checks and preserve results and
operational limits for identity, secrets, roles, retention and recovery.
Produce a [milestone handover](development-workflow.md#milestone-handover-template)
when explicitly requested. Deployment and hosting are outside project scope.

## Open decisions and verification

- Choose the trusted local current-user identity, CLI/MCP propagation and
  creation/membership policy before the relevant features.
- Select MCP transport and agent runtime/model and record settings for
  repeatable evaluations.
- Verify remaining Phase B repeatability, cancellation, isolation and privilege
  boundaries, then complete Phase C enforcement with the relevant features.
- Reassess the restricted bundled-Effect risk by **7 January 2027**, or sooner
  on an existing trigger. See [dependency-risk decision](testing.md#targeted-dependency-security-remediation--checkpoint-1b2c2).
