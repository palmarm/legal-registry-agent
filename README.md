# Legal Registry & Matter Briefing Agent

An engineering prototype exploring an internal legal matter registry and an
evidence-grounded briefing agent. This personal project develops practical
experience in backend development, database integrity, MCP, AI agents, automated
testing, and DevOps through incremental implementation and verification.

The project is under active development. Its database model and local testing
foundation exist; the registry application and briefing workflow are planned.
All matters, firms, parties, court sessions, and documents are fictional.

## Problem statement

A **matter** is a case or work file grouping parties, events, and documents. A
useful briefing needs more than the latest document: it must distinguish a held
court session from a scheduled hearing, identify which exact draft was approved,
and retain the evidence behind earlier information when a new notice arrives.

This project investigates how to organize those records and produce briefings
whose factual claims can be checked against exact source versions. Missing
evidence must remain visible: approval does not establish dispatch, and an
inconclusive attendance note does not establish attendance or absence.

## Proposed solution and scope

The planned registry backend owns persistence, validation, and current-user
authorization. The **Registry CLI**, the developer-facing command-line interface
operated as a registry user, will call it for `create_demo_matter`,
`add_demo_event`, and `explain_registry_term`.

A separate MCP server will expose exactly two read-only tools:

| Planned tool | Responsibility |
| --- | --- |
| `get_matter_timeline` | Return the authorized matter header, including parties and representation, and the event timeline with source/evidence references. |
| `read_matter_document` | Retrieve a requested document's exact source version within its matter, including when reopening a saved citation. |

The agent will compose the briefing through those tools. It will distinguish
matter-header metadata from document evidence and preserve uncertainty about
attendance, approval, or dispatch. The
[fictional ALA/DEMO/001 scenario](fixtures/matters/ALA-DEMO-001/acceptance.md)
defines the first acceptance case, including a changed hearing notice and an
approved draft that remains retrievable after a later draft exists.

## Target architecture

This diagram describes the approved target, not a fully implemented system.

```mermaid
flowchart LR
    CLI["Registry CLI"] --> API["NestJS registry backend: authorization and validation"]
    Agent["Read-only briefing agent"] -->|"Two read-only tools"| MCP["MCP server"]
    MCP -->|"On behalf of the current user"| API
    API -->|"Prisma / pg"| DB[(PostgreSQL)]
```

Only the backend accesses PostgreSQL during normal application operation. The
agent and MCP server have no direct database access. The backend must authorize
every matter-scoped read/write and check the matter/document/version relationship
on document reads and citation reopening.

Developer-controlled database administration, explicitly targeted migration
operations, and isolated integration-test SQL are separate engineering
operations. They do not give application clients a database-access path.
See [architecture and decision rationale](docs/architecture.md).

## Technology stack

Exact dependency versions belong in the [root manifest](package.json),
[registry manifest](apps/registry-api/package.json),
[MCP manifest](apps/mcp-server/package.json), and [npm lockfile](package-lock.json),
rather than a second version list here.

| Technology | Responsibility and current status |
| --- | --- |
| Node.js and TypeScript | Declared runtime/compiler; local installation and type checks verified in earlier work. Workspaces use ESM and strict NodeNext settings. |
| NestJS | Registry backend framework dependencies installed; application endpoints and authorization remain planned. |
| PostgreSQL, Docker, Docker Compose | Pinned development database configured; disposable verification infrastructure implemented. Isolated PostgreSQL migration/enforcement testing remains planned. |
| Prisma and `pg` | CLI, client, adapter, and driver dependencies installed; schema and initial SQL migration prepared. Migration application/enforcement remain unverified. |
| MCP TypeScript SDK | MCP workspace dependency declared and locally installed as `@modelcontextprotocol/server`; server and tools remain planned. |
| Vitest and Vite | Installed development dependencies supporting the implemented offline infrastructure suite and reporting. |
| Zod | Exact registry-api development dependency `4.6.7`; component-owned offline database safety guards accepted in Checkpoint 2. |
| GitHub Actions | Initial offline workflow verified on GitHub-hosted Linux and integrated into `staging`; hosted use is restricted to reviewed revisions. |

## Engineering principles

- Enforce current-user authorization in the backend and keep agent access read-only.
- Ground factual briefings in reopenable exact-version citations; preserve source
  history and distinguish evidence from uncertainty.
- Verify database integrity and retention behavior, rather than inferring it from
  a valid Prisma schema or prepared SQL.
- Use explicit runtime schemas with component ownership and custom security
  checks. Zod parsing will complement authorization and database constraints.
- Apply least privilege, controlled errors, and run-owned isolated database tests.
- Install from the committed lockfile under reviewed lifecycle-script restrictions
  and expand CI alongside implementation.
- Build independently, using external projects as evaluated architectural
  references rather than automatic feature commitments.

Details belong in the [architecture](docs/architecture.md),
[testing strategy](docs/testing.md), and
[research reference](docs/research/legal-ai-references.md).
Follow the [development workflow](docs/development-workflow.md) for proportionate
research, cohesive task branches, verification and independent review. Read
[AGENTS.md](AGENTS.md) for mandatory rules and authorization boundaries. The
developer retains responsibility for staging and publishing changes.

## Repository structure

```text
.
├── apps/
│   ├── registry-api/          # Backend workspace and testing foundation
│   │   ├── prisma/           # Schema and prepared migration files
│   │   ├── scripts/          # Development connection checker
│   │   ├── src/config/       # Development database configuration helper
│   │   └── test/             # Offline infrastructure tests and shared settings
│   └── mcp-server/           # SDK dependency and TypeScript workspace configuration
├── docs/                     # Architecture, workflow, setup, roadmap, and testing
│   └── research/             # Living architectural research reference
├── fixtures/matters/ALA-DEMO-001/  # Fictional acceptance specification
├── scripts/
│   ├── test/                 # Node tooling runner, regressions, and fixtures
│   ├── verify-container.mjs  # Policy, asset, and runtime verification
│   └── verify-docker.mjs     # Controlled source snapshot and disposable lifecycle
├── AGENTS.md
├── Dockerfile.verify         # Verification image; not application deployment
├── .dockerignore
├── compose.yaml
├── .env.example
├── .gitignore
├── .npmrc                    # Non-secret native strict lifecycle policy
├── .nvmrc
├── package.json
├── package-lock.json
└── tsconfig.base.json
```

Generated clients, installed dependencies, private environment files, and test
reports are excluded from this overview. There is no implemented Registry CLI
or agent entry point yet.

## Getting started

Ubuntu WSL is the local development environment. Use the Node.js and npm
versions declared in [.nvmrc](.nvmrc) and [package.json](package.json). Docker
Engine and Docker Compose v2 are required for database work; disposable
verification uses Docker Engine and Buildx.

From the repository root, with nvm already installed:

```bash
nvm install
nvm use
node --version
npm --version
node scripts/verify-container.mjs --policy
npm ci --include=dev --include=optional
```

The policy check verifies exact toolchain versions and effective strict lifecycle
approvals before installation. See the [setup guide](docs/development-setup.md#prerequisites-and-dependencies)
for approval rationale and override handling. Complete fresh-checkout acceptance
remains pending.

Follow the [development setup guide](docs/development-setup.md) for private
environment initialization, optional database startup, and Prisma commands.
Legal Registry uses host port `5434` and container port `5432`. Keep existing
credentials and volumes; offline tests need no development database or `.env`.
Migration execution is not part of routine setup while isolated verification is
pending.

## Testing and verification

The following implemented commands have passing local results recorded in the
project documentation. They are not claims of a new run on every checkout.

```bash
npm run typecheck --workspace @legal-registry/registry-api
npm run typecheck:test --workspace @legal-registry/registry-api
npm run test:offline --workspace @legal-registry/registry-api
```

Both compiler commands run without emission. Test checking includes source,
helpers, tests, scripts, and relevant configurations without executing those
scripts. Offline Vitest execution does not require a development database or
`.env`; it checks runner behavior with controlled fictional fixtures.

Offline discovery selects `test/offline/**/*.test.ts`; separate database discovery
selects `test/database/**/*.test.ts`. Run the database suite through
`npm run test:database --workspace @legal-registry/registry-api`.
The controller owns the disposable migration, restricted-worker execution and
cleanup. See [disposable migration verification](docs/testing.md#disposable-migration-verification).

Offline runs print console results and write
`apps/registry-api/.vitest/offline.json`, ignored by Git. Inspect the current
run's exit status and report. Restricted sandboxes can suppress subprocess output;
use a normal WSL terminal to verify console/exit-code probes rather than removing
their assertions.

Root JavaScript verification helpers have a separate Node regression suite:

```bash
npm run test:tooling
```

The tooling runner rejects required files with no executed tests, including
passing file wrappers and skipped/TODO-only files. Linux process tests require
additional prerequisites described in [testing details](docs/testing.md#tooling-regression-tests).
Tooling tests require neither a Docker daemon nor PostgreSQL.

Stage B infrastructure, formal Docker acceptance, and hosted CI verification
have recorded evidence. The developer closed CI foundation acceptance on
15 December 2026. Checkpoint 2 and Milestone 1 Phase A closed on 16 December.
Phase B — Isolated migration execution — is next.
Database verification joins CI in later M1 phases. See the
[hosted acceptance record](docs/testing.md#hosted-ci-verification-and-acceptance--checkpoints-1b4-and-1b5).

## Development status

| Area | Current position |
| --- | --- |
| Foundations | npm workspaces, runtime configuration, development PostgreSQL configuration, and Prisma tooling established; earlier connectivity checks recorded. |
| Matter model | Nine Prisma models and an initial SQL migration exist. SQL is prepared and statically reviewed; fresh migration application and database enforcement are unverified. |
| Local verification | Credential-free Prisma generation, native npm lifecycle approvals, isolated verification infrastructure and permanent tooling regressions are integrated. Local tests, compiler checks and formal Docker acceptance have recorded passing results. |
| Hosted CI foundation | Formally accepted on 15 December 2026 following hosted verification and developer confirmation of operational controls. Temporary acceptance of bundled Effect allows only reviewed, trusted hosted revisions and is due for review by 7 January 2027. |
| Database verification | Checkpoint 2 Zod guards and Phase A are complete. Phase B isolated provisioning, database diagnostics, migrations and cleanup, followed by Phase C SQL enforcement, remain pending. Milestone 1 stays open. |
| Application workflow | Backend endpoints/authorization, CLI operations, MCP server/tools, and briefing agent/evaluations remain planned. No complete product demonstration has run. |

The [roadmap](docs/roadmap.md) is authoritative for milestone status, dependencies,
and exit criteria. Update this overview when those statuses change; retain the
distinction between implementation, static review, local execution, and hosted
verification.

## Project documentation

- [Architecture](docs/architecture.md): responsibilities, evidence boundaries,
  runtime validation, CI decisions, alternatives, and trade-offs.
- [Roadmap](docs/roadmap.md): M0–M6 delivery sequence and observable completion gates.
- [Development workflow](docs/development-workflow.md): research-driven planning,
  branch/review/integration lifecycle, documentation ownership, and requested handovers.
- [Development setup](docs/development-setup.md): prerequisites, private configuration,
  database setup, Prisma tooling, and troubleshooting.
- [Testing](docs/testing.md): commands, infrastructure evidence, offline CI,
  database safety policy, and verification limitations.
- [Legal AI research references](docs/research/legal-ai-references.md): research
  objectives, adoption criteria, and reusable findings/decision template.
- [ALA/DEMO/001 acceptance scenario](fixtures/matters/ALA-DEMO-001/acceptance.md):
  fictional sources, expected fields, and before/after replacement-notice checks.
- [Engineering collaboration instructions](AGENTS.md): development conventions,
  learning integration, configuration ownership, and review responsibilities.

## Limitations and disclaimer

This is an engineering prototype under active development, not production-ready
legal software. It uses fictional legal data and does not provide legal advice.
At its current stage, it is not intended for production handling of confidential
client information. No software license file is currently provided.
