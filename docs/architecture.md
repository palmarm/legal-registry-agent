# Legal Registry & Matter Briefing Agent

This standalone TypeScript project supports the developer's personal learning by
modeling a small legal registry and an agent that produces evidence-backed
matter briefings. All firms, parties, documents, and court sessions are fictional.

The **developer** builds the project. A **registry user** operates the application
through its command-line interface, the **Registry CLI**. Access-control
descriptions use **current user** for the identity whose access the backend checks.

```mermaid
flowchart LR
    CLI["Registry CLI"] -->|"create_demo_matter / add_demo_event / explain_registry_term"| API["NestJS registry backend"]
    Agent["Briefing agent"] -->|"get_matter_timeline / read_matter_document"| MCP["Separate MCP server: MCP TypeScript SDK"]
    MCP -->|"Requests on behalf of the current user"| API
    API -->|"Authorized reads and writes via Prisma / PostgreSQL adapter"| DB[(PostgreSQL)]
```

## Components and responsibilities

- **Registry CLI:** Lets a registry user call the NestJS registry backend for
  three operations: `create_demo_matter` creates a fictional matter,
  `add_demo_event` adds a fictional event to a selected matter, and
  `explain_registry_term` explains registry vocabulary in plain language.
- **Registry backend:** Uses NestJS for the registry API and Prisma Client with
  the PostgreSQL adapter (`@prisma/adapter-pg`) for persistence. It owns validation
  and access checks. Only this component accesses PostgreSQL. For every
  matter-scoped request, including Registry CLI writes and MCP reads, it checks
  that the current user has access to the selected matter before returning or
  changing records.
- **MCP server:** Runs separately from the backend and uses the MCP TypeScript
  SDK. It exposes exactly two tools: `get_matter_timeline` and
  `read_matter_document`. These tools are read-only. The server requests records
  from the backend on behalf of the current user, preserving that user's
  identity for authorization; it does not access PostgreSQL directly.
- **Briefing agent:** Uses those two MCP tools to read the timeline and source
  documents, distinguish confirmed facts from uncertainty, and cite exact source
  versions in its briefing. It cannot create or modify registry records.
- **PostgreSQL:** Stores matters, parties, events, documents, document versions,
  and the access records used by the backend.

## Configuration ownership

The project developer normally applies configuration changes personally,
including credentials, databases, ports, volumes, environment variables, and
Prisma connections. Discuss the choice, provide Ubuntu WSL commands or precise
file edits, explain the expected result, and show how to verify it. Codex can
apply configuration changes only when the developer explicitly delegates that
specific task, as with Prisma setup. Never request or print the developer's
password or full connection URL.

## Document versions and reopening citations

A document-version read must pass the matter access check and verify that the
requested version belongs to the requested document and selected matter. A
version identifier alone is never enough to authorize a read.

Each citation identifies the matter, document, and exact version supporting its
claim. Reopening a citation uses `read_matter_document` and the backend's same
access and ownership checks, even if the registry user previously read the
source. It must retrieve the cited version rather than silently substituting
the latest version. The registry user reopens every citation and checks the
claim against that source.

## Milestone order

1. **Model the matter:** Define matters, parties, events, documents, immutable
   source versions, and registry user access relationships using fictional
   fixtures.
2. **Verify migrations and build the registry API:** Establish disposable
   provisioning and migration execution, then implement NestJS features starting
   with matter creation. Verify the relevant SQL enforcement, validation and
   authorization with each feature. Add Registry CLI operations through the API.
3. **Expose the read-only MCP tools:** Build the separate TypeScript SDK server
   with only `get_matter_timeline` and `read_matter_document`, delegating all
   record access and authorization to the backend.
4. **Add and evaluate the agent:** Produce cited briefings and evaluate them
   against the two-run scenario in
   [ALA-DEMO-001 acceptance](../fixtures/matters/ALA-DEMO-001/acceptance.md),
   including exact-version citation reopening.

## Runtime validation and schema ownership

Runtime validation uses Zod, starting with the implemented Checkpoint 2C
offline database target boundary. Independent re-review and local/hosted
verification supported formal acceptance on 16 December 2026.
TypeScript checks code at development time; runtime schemas check values arriving
at configuration and component boundaries. Infer TypeScript types from schemas
where appropriate, while retaining explicit custom checks for domain invariants
and security policies. Successful parsing never substitutes for authorization,
database constraints, or evidence interpretation.

Schemas belong to the component that owns their meaning. The first implementation
is the testing infrastructure's Checkpoint 2 test-target contract. Backend, CLI,
and MCP schemas follow their actual interfaces as those features arrive. A common
validation library does not imply a common schema package. Introduce a shared
workspace contracts package only when implemented interfaces demonstrate genuine
reuse; do not place test-target configuration or database credentials in it.

Security-sensitive configuration must have no implicit coercion or development
fallback. Reject unexpected fields where required, apply explicit cross-field
and security checks, and return controlled, secret-safe errors. Never log raw
Zod errors, inputs, credentials, or complete connection URLs. The
[testing strategy](testing.md#checkpoint-2--accepted-test-target-contract) owns
the detailed test-target policy and its verification limits.

Before installing Zod, assess installed Node.js/TypeScript compatibility, the
actual MCP TypeScript SDK package's requirements, existing direct/transitive
copies, exact version selection, audit impact, lifecycle scripts, and
manifest/lockfile consistency. Checkpoint 2A assessed the existing Zod
`4.6.7` dependency and Checkpoint 2C declares that exact version for registry
testing infrastructure.
The [official Zod guide](https://zod.dev/basics) supplies schema/type-inference
background; Checkpoint 2's compiler and local/hosted evidence is recorded in the
testing guide.

## Verification architecture and CI decisions

GitHub Actions uses GitHub-hosted Linux runners, with Ubuntu WSL for local work.
The initial workflow landed in M1 Phase A Checkpoint 1B and was verified on
`staging` after PR #5. Expand verification alongside each feature and keep local
checks. This decision covers continuous integration.

Initial CI checks are offline: lockfile-based installation under the existing
dependency-script restrictions, assessed fresh-checkout Prisma generation, type
checks, tests, and machine-readable results. Use minimal workflow permissions and
reviewed actions pinned to immutable full commit SHAs. Do not supply development
database credentials or provision/connect/migrate a database in Checkpoint 1B.
Operational acceptance and generation evidence are recorded in the
[CI testing guide](testing.md#checkpoint-1b--ci-foundation).

Later database testing uses one Docker-managed isolated PostgreSQL lifecycle
implementation locally and in CI, with separate run-owned resources in each
environment. Direct SQL is permitted only in isolated test infrastructure;
only the backend accesses PostgreSQL in the application architecture. CI evidence
must distinguish a test assertion failure from failed setup or cleanup.

### Decision rationale and reconsideration

These approved choices supersede the deferred post-M3 CI schedule and the proposed
manual implementation of structural test-target validation. Existing application
boundaries and acceptance criteria remain in force.

| Decision | Alternative and trade-off | Reconsider when |
| --- | --- | --- |
| Start CI during M1 Phase A | Deferring until after M3 reduces immediate workflow work but postpones fresh-checkout and regression feedback. Early CI adds runner, artifact, and maintenance costs while keeping the first job offline. | Verified usage constraints or workflow costs make the selected scope impractical; review a smaller sustainable check set without silently removing verification requirements. |
| GitHub-hosted Linux initially | Self-hosted runners offer environment control but add machine maintenance, isolation, and untrusted-code exposure responsibilities. Hosted runners reduce that ownership but impose changing images and usage/resource limits. | Verified compatibility, capacity, security, or allowance constraints justify evaluating self-hosting. No self-hosted runner is required now. |
| Zod structural schemas plus explicit security checks | Manual structural validation avoids a dependency but duplicates parsing/type/error logic. Zod adds dependency and upgrade obligations; it does not establish ownership, authorization, or correct policy by itself. | Compatibility, audit, licensing, lifecycle, or runtime evidence makes the selected library unsuitable; review before changing libraries or weakening checks. |
| Component-owned schemas with one validation library | A centralized package could share contracts but couples unrelated components and exposes internal configuration prematurely. Local ownership may temporarily duplicate small shapes. | Backend, CLI, or MCP interfaces demonstrate stable, genuinely shared contracts and the benefits outweigh package/version coupling. |
| One Docker lifecycle locally and in CI | CI-specific database services reduce custom workflow setup but create a second lifecycle/network/cleanup path. A common lifecycle adds Docker prerequisites while exercising the same ownership and failure handling in both environments. | Verified runner/Docker limitations prevent that lifecycle from operating safely; document and test any replacement before adoption. |
| Strict IPv4 loopback policy | Broader hostname/container networking supports more environments but enlarges target ambiguity and the policy/test surface. Loopback narrows accepted targets but depends on compatible host-port mapping. | A future execution environment requires a different network route. Review that policy explicitly and preserve equivalent ownership and authorization safeguards. |

Before CI implementation, verify hosted runner compatibility and repository-specific
usage allowances; neither is established by choosing the platform. Consult the
official [runner documentation](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners),
[security guidance](https://docs.github.com/en/actions/reference/security/secure-use),
and [usage/billing guidance](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
Do not assume a hosted runner image is immutable merely because actions are SHA-pinned.
