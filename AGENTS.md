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
  user. Only the backend accesses PostgreSQL.
- The backend checks the current user's access on every matter-scoped request.
  For a document-version read, also verify that the version belongs to the
  requested document and matter. Apply the same checks when reopening a citation.

## Evidence and acceptance

- Cite the exact source record and version for each factual briefing claim.
  The registry user must be able to reopen the citation and verify the claim.
- Preserve uncertainty. An attendance note can leave attendance unconfirmed.
  Approval applies to the specific draft reviewed. Dispatch requires its own
  evidence.
- Use `fixtures/matters/ALA-DEMO-001/acceptance.md` as the reference for the
  first scenario. Run the same briefing before and after adding D07. Only the
  hearing date/time and its citation should change.

## Working with the developer

- Work on the agreed step in milestone order: model the fictional matter,
  build the registry API, expose the MCP tools, then add and evaluate the agent.
- Give commands for Ubuntu WSL. Explain what each command does, the expected
  result, and how the developer can verify it in the VS Code terminal.
- When a summit presentation informs a decision, identify the deck and slide
  by title or number and describe a test we can run locally. Ask for the slide
  or excerpt if the source is unavailable in the current session.
- Keep changes focused. Leave implementation changes unstaged for review
  unless the developer asks for a Git action. After the foundation commit,
  use feature branches from `staging`, with release PRs from `staging` to `main`.
- End each session with what changed, what was verified, and where to resume.
  Distinguish checks actually run from checks proposed for a later milestone.

## Project-driven technical learning

- Integrate technical learning into implementation to support the developer's
  professional growth in software engineering, AI agent engineering, MCP,
  DevOps, security, and reliability. Keep discussions relevant to the current
  project; avoid unrelated tutorials and standalone exercises during development.
- Establish the engineering problem and agreed requirements before substantial
  changes. Follow the milestone order above through incremental, maintainable,
  verifiable implementation steps.
- Explain important architectural decisions, trade-offs, and implementation
  approaches. Encourage critical thinking, constructive technical discussion,
  and consideration of alternatives so the developer understands the
  implementation, decisions, and their implications.
- Extend the command explanations above to significant code, configurations,
  and dependencies. Consult relevant technical references when available,
  preserving the source requirements above for summit presentations.
- Identify security, reliability, maintainability, and operational considerations
  as they arise throughout development.
- Report actual test results, errors, established root causes, resolutions, and
  verification limitations. Distinguish implemented, verified, proposed, and
  unconfirmed work; label suspected causes as unconfirmed.
- Keep application architecture, implementation, and operational documentation
  in this repository.

## Milestone handovers

Generate a concise engineering handover only when explicitly requested at a
meaningful milestone, not after every commit. Include:

1. Project, date, milestone, and implementation status.
2. Branch and commit reference, when available.
3. Engineering objective.
4. Implemented changes and architectural decisions.
5. Technical concepts studied or identified for review.
6. Important commands, configurations, and dependencies.
7. Problems encountered and their resolutions.
8. Actual verification evidence and outstanding limitations.
9. Independently performed versus assisted work, based on available evidence.
10. Independent assessment status, if known; otherwise mark it unknown.
11. Potential Career Skills Lab documentation and revision topics.
12. Next implementation milestone and resume point.

Do not invent learning outcomes, test results, or assessment evidence. Do not
include credentials, sensitive configuration values, or confidential information.

## Repository boundaries and review ownership

- Career Skills Lab is a separate repository for transferable engineering
  knowledge, independent assessments, progress tracking, and revision. Do not
  access or modify it without explicit authorization.
- The developer retains responsibility for reviewing implementation, staging,
  committing, and pushing changes. Follow the Git-action authorization and
  branch requirements above.
