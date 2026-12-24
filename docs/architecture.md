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

## Local authentication and matter creation

`POST /auth/login` takes a JSON object with `username` and `password`. The
username is an exact lowercase local identifier, 3–64 characters, beginning
with a letter and using letters, digits, periods, underscores or hyphens.
Passwords are capped at 256 UTF-8 bytes. Developer provisioning creates
accounts with a password of at least 12 characters. A legacy account with a
null hash cannot log in. The backend uses the same failure response and
performs a dummy password derivation when the account or its hash is unusable.

Node 24.21.0 provides asynchronous Argon2id. It runs password derivation off the
JavaScript event loop and requires no additional native dependency. Each
password gets a random 16-byte salt. The stored value encodes Argon2id v19,
19 MiB of memory, two passes, one lane, and a 32-byte tag. Verification accepts
only this profile and checks the tag with a timing-safe comparison. The local
process allows 30 well-formed attempts per 60-second window and at most two
concurrent checks. A busy or exhausted process returns HTTP 429. The shared
limit resets on restart and can temporarily block other registry users on the
same process. [Node crypto API](https://nodejs.org/download/release/v24.21.0/docs/api/crypto.html#cryptoargon2algorithm-parameters-callback) · [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

Successful login returns HTTP 200 with `accessToken`, `tokenType: "Bearer"`,
and `expiresIn: 900`. The backend signs through `@nestjs/jwt` using HS256 and
the configured file key. It verifies the signature, HS256, the
`legal-registry-api` issuer, the `legal-registry-local` audience, a UUID
subject, and the mandatory issued-at and expiration claims for the
15-minute window. The token carries identity. PostgreSQL supplies the current
user's creation permission for each request. Deleting a user or clearing the
user's password hash blocks use of that token. Replacing a password hash lets
existing tokens expire on schedule. [JWT best current practice](https://www.rfc-editor.org/rfc/rfc8725.html)

`POST /matters` uses `Authorization: Bearer <accessToken>`. Its JSON body has
`reference`, `representingFirm`, `metadataProvenance: "scenario_metadata"`
and `parties`. A reference uses uppercase ASCII letters and digits, with
optional slash or hyphen separators, and is at most 80 characters. Party and
firm names are trimmed and limited to 180 characters. The list allows 2–50
parties, including at least one applicant (the party bringing the application)
and one respondent (a party responding to it). Applicants
omit `respondentNumber` or send null. Respondents supply unique positive
PostgreSQL integers within the matter. Exactly one party is identified as
the represented client using `isRepresentedClient: true`. That flag defaults
to false. A respondent can be the represented client when that is what the
scenario metadata supplies. Strict Zod objects reject extra keys, including
identities, access grants, and permission claims. Firm and party names must
contain well-formed Unicode. Supplementary characters and combining sequences
are preserved.

The backend locks the current user's row while checking creation permission
and writing the matter, parties and creator membership in one PostgreSQL
transaction. A failed write rolls back the whole group. HTTP 201 returns the new
matter ID and header with its parties. Party names and representation belong
to the authorized matter header, with `scenario_metadata` as their source.
Document citations start with the source-backed features. [Prisma transactions](https://www.prisma.io/docs/orm/fundamentals/transactions) · [ALA/DEMO/001](../fixtures/matters/ALA-DEMO-001/acceptance.md)

Both routes accept UTF-8 `application/json` with an omitted charset or an
explicit `charset=UTF-8`. The JSON parser caps requests at 24 KiB and checks
the original bytes before decoding the body. Malformed UTF-8, invalid JSON
and invalid fields return HTTP 400. Other JSON character encodings return
HTTP 415. A correctly encoded U+FFFD remains a valid character. The parser
returns fixed error messages without echoing request content. [Express JSON parser](https://expressjs.com/en/resources/middleware/body-parser.html#bodyparserjsonoptions) · [Node.js TextDecoder](https://nodejs.org/download/release/v24.21.0/docs/api/util.html#class-utiltextdecoder)

HTTP 401 covers bad credentials or an unusable authenticated identity, 403
covers missing creation permission, 409 covers a duplicate reference, and
503 covers database failure. The application listens only on IPv4 loopback.
The API and provisioning command reject inherited diagnostic tracing before
importing Prisma. Local key setup, provisioning, shutdown and future Compose
secret integration are documented in
[development setup](development-setup.md#run-the-local-registry-api).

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
`4.6.7` dependency and Checkpoint 2C declared that exact version for registry
testing infrastructure. M2 moves the same version to registry runtime
dependencies for backend-owned request and token claim contracts.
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
