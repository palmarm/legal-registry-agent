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
| PostgreSQL, Docker, Docker Compose | Pinned local database image and development service configured; isolated database-test lifecycle remains planned. |
| Prisma and `pg` | CLI, client, adapter, and driver dependencies installed; schema and initial SQL migration prepared. Migration application/enforcement remain unverified. |
| MCP TypeScript SDK | MCP workspace dependency declared and locally installed as `@modelcontextprotocol/server`; server and tools remain planned. |
| Vitest and Vite | Installed development dependencies supporting the implemented offline infrastructure suite and reporting. |
| Zod | Approved runtime-validation strategy; component-owned schemas and direct version selection remain pending. An existing transitive dependency is not an implemented project validation layer. |
| GitHub Actions | Approved CI platform with GitHub-hosted Linux initially; no workflow or hosted verification yet. |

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
Read [AGENTS.md](AGENTS.md) for collaboration, configuration ownership, and review
requirements. The developer retains responsibility for staging and publishing
changes.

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
├── docs/                     # Architecture, roadmap, and testing documentation
│   └── research/             # Living architectural research reference
├── fixtures/matters/ALA-DEMO-001/  # Fictional acceptance specification
├── AGENTS.md
├── compose.yaml
├── .env.example
├── .gitignore
├── .nvmrc
├── package.json
├── package-lock.json
└── tsconfig.base.json
```

Generated clients, installed dependencies, private environment files, and test
reports are excluded from this overview. There is no implemented Registry CLI
or agent entry point yet.

## Getting started

### Prerequisites and dependency setup

Ubuntu WSL is the local development environment. Use the Node.js version in
[.nvmrc](.nvmrc) and the npm version declared in [package.json](package.json).
Docker Engine access and the Docker Compose v2 plugin with `up --wait` support
are needed for development database work, not for offline tests.

Run commands from the repository root. If using an existing nvm installation:

```bash
nvm install
nvm use
node --version
npm --version
```

Confirm both versions against the repository declarations; do not assume the
bundled npm version matches. A conservative lockfile installation entry point is:

```bash
npm ci --ignore-scripts
```

This deliberately suppresses dependency lifecycle execution. Preserve the root
allowlist and assess any required script separately. Existing local installation
and checks have recorded results; this complete fresh-checkout procedure has
not yet been verified. In particular, ignored Prisma output must be generated
explicitly when needed, and clean CI generation is still an assessment task.

### Optional development database setup

Configuration is developer-owned. Review [.env.example](.env.example) and
[compose.yaml](compose.yaml) before creating a private root `.env`. Copy only
when no file already exists, then restrict its permissions:

```bash
if [ ! -e .env ]; then cp .env.example .env; fi
chmod 600 .env
```

Replace every placeholder with reviewed local settings and set a private
password without printing or committing it. The example currently sets port
`5433` while its comment reserves that port for LessonForge; Compose defaults to
`5434`. Choose an explicit nonconflicting development port before proceeding.
The example's password-generation comment expects an empty value, whereas the
current template contains a placeholder; it is not a ready-to-run setup script.
The existing connection checker expects database `legal_registry_dev` and role
`legal_registry`; align settings with that check or review the mismatch first.

After reviewing those settings and confirming Docker/Compose availability:

```bash
npm run db:config
npm run db:up
npm run db:status
```

These commands quietly validate Compose configuration, start/wait for the
development service, and display its status. Earlier foundation work recorded
readiness and read-only connectivity checks; a new machine still needs its own
verification. `npm run db:down` stops the Compose stack while retaining its named
development volume. Changing the environment password does not reset a user in
an already initialized volume.

### Prisma configuration and generation

The current [Prisma config](apps/registry-api/prisma.config.ts) reads root `.env`
through the development helper even for generation. Setting `DATABASE_URL` does
not redirect that helper. After the developer verifies that configuration:

```bash
npm run prisma:validate --workspace @legal-registry/registry-api
npm run prisma:generate --workspace @legal-registry/registry-api
```

These validate the schema and generate the ignored client; they do not establish
database connectivity or apply the migration. The separate
`prisma:check-connection` workspace script makes a real read-only development
database connection and is not part of offline verification.

The initial migration is prepared and statically reviewed. Fresh PostgreSQL
application and integrity enforcement are still pending isolated tests. Routine
setup here deliberately includes no migration-execution command. Fresh-checkout
generation without development settings must be assessed before CI implementation;
see the [generation assessment](docs/testing.md#fresh-checkout-generation-assessment).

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
selects `test/database/**/*.test.ts`. The database suite is not implemented.
`npm run test:database --workspace @legal-registry/registry-api` currently fails
empty discovery as intended, rather than reporting a passing placeholder suite.

Offline runs print console results and write
`apps/registry-api/.vitest/offline.json`, ignored by Git. Inspect the current
run's exit status and report. Restricted sandboxes can suppress subprocess output;
use a normal WSL terminal to verify console/exit-code probes rather than removing
their assertions.

GitHub Actions CI is approved but unimplemented. Checkpoint 1B will establish
fresh-checkout offline verification before Checkpoint 2 introduces Zod-based
test-target guards. Database verification will join CI in later M1 phases.
See [testing details and limitations](docs/testing.md).

## Development status

| Area | Current position |
| --- | --- |
| Foundations | npm workspaces, runtime configuration, development PostgreSQL configuration, and Prisma tooling established; earlier connectivity checks recorded. |
| Matter model | Nine Prisma models and an initial SQL migration exist. SQL is prepared and statically reviewed; fresh migration application and database enforcement are unverified. |
| Local testing | Testing infrastructure, offline suite, JSON reporting, and application/test type checks implemented with recorded passing results. |
| Current planning | Architecture/roadmap reconciliation introduces incremental CI and Zod; documentation review precedes implementation. |
| Next implementation | Checkpoint 1B CI foundation, then Checkpoint 2 runtime validation and offline guards; both pending. |
| Application workflow | Backend endpoints/authorization, CLI operations, MCP server/tools, and briefing agent/evaluations remain planned. No complete product demonstration has run. |

The [roadmap](docs/roadmap.md) is authoritative for milestone status, dependencies,
and exit criteria. Update this overview when those statuses change; retain the
distinction between implementation, static review, local execution, and hosted
verification.

## Project documentation

- [Architecture](docs/architecture.md): responsibilities, evidence boundaries,
  runtime validation, CI decisions, alternatives, and trade-offs.
- [Roadmap](docs/roadmap.md): M0–M6 delivery sequence and observable completion gates.
- [Testing](docs/testing.md): commands, infrastructure evidence, planned CI,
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
