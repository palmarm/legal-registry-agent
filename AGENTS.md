# AGENTS.md

## Project

Build a local Legal Registry & Matter Briefing Agent as a standalone personal
learning project. Use fictional firms, parties, documents, and court sessions
throughout. Explain legal terms in plain language when introducing them in
documentation for registry users.

Use TypeScript, NestJS, Prisma, PostgreSQL, and the MCP TypeScript SDK. Prefer
open-source components where practical.

Use **developer** for the person building the project, **registry user** for
the person operating the application, and **Registry CLI** for its command-line
interface. Preserve **current user** in access-control descriptions.

## Configuration ownership

- The project developer normally applies configuration changes personally,
  including credentials, databases, ports, volumes, environment variables, and
  Prisma connections.
- Discuss the configuration choice, provide Ubuntu WSL commands or precise file
  edits, explain the expected result, and show how the developer can verify it.
- The developer can explicitly delegate a specific configuration task to Codex,
  as with Prisma installation and connection setup. Codex applies configuration
  changes only within that explicitly delegated task.
- Never request or print the developer's password or full connection URL.

## Architecture

- The Registry CLI calls the registry backend for `create_demo_matter`,
  `add_demo_event`, and `explain_registry_term`.
- The briefing agent calls the MCP server. Expose exactly two read-only tools:
  `get_matter_timeline` and `read_matter_document`.
- The MCP server requests records from the backend on behalf of the current
  user. Only the backend accesses PostgreSQL during normal application operation.
- The backend checks the current user's access on every matter-scoped read/write.
  For a document-version read, also verify that the version belongs to the
  requested document and matter. Apply the same checks when reopening a citation;
  never substitute the latest version. Follow [architecture](docs/architecture.md).

## Evidence and acceptance

- Document-supported claims require exact document/version citations. The registry
  user must be able to reopen each citation and verify the claim. Attribute
  authorized matter-header metadata to that metadata; do not invent document
  citations for it. Do not present unsupported claims as facts; identify gaps and
  uncertainty explicitly.
- Preserve uncertainty. An attendance note can leave attendance unconfirmed.
  Approval applies to the specific draft reviewed. Dispatch requires its own
  evidence.
- Use the [ALA/DEMO/001 acceptance fixture](fixtures/matters/ALA-DEMO-001/acceptance.md) for the
  first scenario. Run the same briefing before and after adding D07. Only the
  hearing date/time and its citation should change.

## Working with the developer

- Follow the [development workflow](docs/development-workflow.md) and
  [roadmap](docs/roadmap.md): model the matter, build the registry API and CLI,
  expose MCP, then evaluate the agent. Preserve all safety and verification gates.
- For substantial features, agree the problem, requirements, exclusions, research
  questions, and acceptance criteria before implementation. Use proportionate
  research under the [research guide](docs/research/legal-ai-references.md).
- Prioritize working application capabilities and established tools. Avoid
  infrastructure expansion and speculative abstractions without a demonstrated
  requirement. Obtain approval before major scope expansion or external integration.
- Use one cohesive objective per task branch from synchronized `staging`; multiple
  related commits are allowed. Read-only assessment needs no new branch. Git
  publication and branch-management actions require explicit developer authorization;
  documenting the workflow grants none. Release PRs go from `staging` to `main`.
- Implement incrementally, run applicable [verification](docs/testing.md), obtain
  independent review, and correct demonstrated defects before claiming readiness.
  Leave changes unstaged unless the developer authorizes a Git action.
- When a summit presentation informs a decision, identify the deck and slide
  by title or number and describe a test we can run locally. Ask for the slide
  or excerpt if the source is unavailable in the current session.
- End each session with what changed, what was verified, and where to resume.
  Distinguish checks actually run from checks proposed for a later milestone.

## Project-driven technical learning

- Integrate technical learning into implementation to support the developer's
  professional growth in software engineering, AI agent engineering, MCP,
  DevOps, security, and reliability. Keep discussions relevant to the current
  project; avoid unrelated tutorials and standalone exercises during development.
- Explain important architectural decisions, trade-offs, and implementation
  approaches. Encourage critical thinking, constructive technical discussion,
  and consideration of alternatives so the developer understands the
  implementation, decisions, and their implications.
- Give Ubuntu WSL commands and explain significant commands, code, configurations,
  and dependencies: purpose, expected result, and verification in the VS Code
  terminal. Consult relevant technical references when available; preserve the
  source requirements above for summit presentations. Operational procedures
  belong in [development setup](docs/development-setup.md) and the testing guide.
- Identify security, reliability, maintainability, and operational considerations
  as they arise throughout development.
- Report actual test results, errors, established root causes, resolutions, and
  verification limitations. Distinguish implemented, verified, proposed, and
  unconfirmed work; label suspected causes as unconfirmed.
- Keep application architecture, implementation, and operational documentation
  in this repository.

## Milestone handovers

Generate a concise engineering handover only when explicitly requested at a
meaningful milestone, not after every commit. Use every field in the
[twelve-field handover template](docs/development-workflow.md#milestone-handover-template).

Do not invent learning outcomes, test results, or assessment evidence. Do not
include credentials, sensitive configuration values, or confidential information.

## Repository boundaries and review ownership

- Career Skills Lab is a separate repository for transferable engineering
  knowledge, independent assessments, progress tracking, and revision. Do not
  access or modify it without explicit authorization.
- The developer retains responsibility for reviewing implementation, staging,
  committing, and pushing changes. Follow the Git-action authorization and
  branch requirements above.
