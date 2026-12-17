# Research-driven development workflow

This guide owns the engineering task and review lifecycle for the developer and
assisting agents. [AGENTS.md](../AGENTS.md) contains persistent mandatory rules;
the [roadmap](roadmap.md) owns delivery order and acceptance gates. This guide
does not authorize configuration, Git, integration, or scope changes by itself.

## Development philosophy

Prioritize working application capabilities that advance the fictional matter
demonstration. Prefer established tools and proportionate, maintainable solutions.
Infrastructure work must support an actual requirement, demonstrated defect, or
existing acceptance gate. Do not add speculative abstractions or expand tooling
simply because another project uses it. This priority does not bypass required
security, database integrity, verification, or milestone gates.

Learning accompanies implementation: explain significant decisions, alternatives,
commands, code, configurations, and dependencies so the developer understands
their implications. Discuss security, reliability, maintenance, and operational
costs as they arise. Use fictional legal data and plain-language legal explanations;
keep unrelated tutorials and standalone exercises outside active development.

## Define the capability and research question

Before substantial implementation, establish:

- The capability, problem it solves, and relevant roadmap milestone.
- Requirements, exclusions, and observable acceptance criteria.
- Existing implementation, reusable components, and verification evidence.
- Unresolved engineering questions and the simplest suitable approach.
- Relevant research sources, alternatives to evaluate, and how to verify a decision.

Use the [research guide](research/legal-ai-references.md) for source selection,
licensing, compatibility, security, maintenance, cost, complexity, and evidence
classification. Investigate only questions relevant to the task; a survey of all
three reference projects is not required. Research should resolve uncertainty and
inform implementation without unnecessarily delaying it. Record when existing
repository evidence or official documentation is sufficient.

Agree the design and scope before substantial changes. Existing task authorization
covers its agreed implementation; it does not authorize major scope expansion or
an external integration. Present such changes and their implications for developer
approval. Reference findings do not automatically become roadmap commitments.

For routine changes, use one short pass through scope, implementation, relevant
checks and review. An agreed feature and its acceptance criteria are sufficient
to begin implementation. Attach relevant database enforcement, validation and
authorization checks to the feature that needs them. Record actual results and
reuse established verification commands.

## Branching strategy

- `main` is the release baseline; `staging` is the integrated development baseline.
- Short-lived feature, fix, test, and documentation branches originate from
  synchronized `staging` and serve one cohesive engineering objective.
- Multiple related commits may belong to a branch. Keep unrelated objectives in
  separate tasks and branches rather than accumulating them in one pull request.
- Read-only assessment may occur on an existing branch without creating a new one.

Before an authorized branch creation, inspect the current branch, HEAD, working
tree, and index. Synchronize `staging` with the intended remote through authorized
Git operations and verify the result; a locally recorded remote ref alone does
not establish current remote state. Preserve unrelated or uncommitted work and
report divergence rather than discarding it. Branch creation, switching, deletion,
and publication require explicit developer authorization within the current task.

## Implementation and review lifecycle

1. **Define the objective.** Establish the capability, requirements, exclusions,
   baseline, and acceptance evidence above.
2. **Conduct proportionate research.** Inspect relevant sources and record what is
   known, assumed, or still unverified under the research guide.
3. **Evaluate alternatives.** Compare the simplest local approach with relevant
   alternatives and explain their trade-offs.
4. **Agree design and scope.** Work within the approved requirements and design.
   Obtain approval for major expansion, external integration, or developer-owned
   operations not already delegated before dependent implementation.
5. **Establish the dedicated branch.** Use synchronized `staging` and authorized
   branch operations; an already prepared branch can satisfy this step.
6. **Implement incrementally.** Keep changes maintainable, reviewable, and within
   the objective; reuse existing implementation and approved tools.
7. **Run applicable verification.** Follow [testing.md](testing.md), using
   [development-setup.md](development-setup.md) for environment procedures. Update
   the responsible documentation and record actual results and limitations.
8. **Conduct independent review.** Review the complete change, including new files,
   against requirements, architecture, security boundaries, and evidence. Identify
   whether the reviewer reran checks or only inspected retained evidence.
9. **Correct demonstrated defects.** Resolve review findings within scope; raise
   substantial scope changes rather than silently expanding implementation.
10. **Repeat affected verification.** Run checks justified by the correction;
    preserve failed attempts and distinguish later passing results.
11. **Present the concrete diff and evidence.** Report changes, exact commands,
    executed files/counts, errors/resolutions, limitations, Git status, and the
    resume point for developer review. Leave changes unstaged unless authorized.

Implementation, static review, execution verification, and integration are distinct
states. A blocked check is not a pass; a prior green run does not verify changed
source. Independent review does not replace formal acceptance or confer permission
to publish. No application test run is implied by a documentation-only check.

## Authorized Git integration

The developer retains responsibility for reviewing, staging, committing, and
pushing changes. Agents perform publication, integration, and branch-management
actions only within explicit authorization, which may cover a stated sequence.
Permission for one operation does not imply permission for the entire sequence.
Documenting these operations is not authorization to execute them.

For an authorized task integration:

1. Review the complete working-tree diff and new files. Stage only reviewed files
   belonging to the objective; inspect the staged diff for omissions or unrelated work.
2. Create cohesive commits describing the resulting behavior or documentation.
   Multiple related commits are acceptable; preserve accurate verification evidence.
3. Push the task branch only when authorized, then open a pull request targeting
   `staging` with the problem, changes, decisions, actual verification, and limits.
4. Review the complete pull request scope against `staging`, including all commits,
   cumulative file changes, independent findings, and applicable checks. Account for
   intervening target changes and repeat affected checks where necessary.
5. Merge only with developer authorization and the required review/acceptance
   evidence. Do not infer approval from the absence of review comments.
6. Synchronize local `staging` through authorized operations and verify that the
   intended commits/files were integrated. Distinguish integration from remaining
   acceptance work; a merge alone does not prove runtime behavior.
7. Clean up completed local and remote task branches only when authorized and after
   verifying integration. Preserve unrelated work and report incomplete cleanup.

Release pull requests originate from `staging` and target `main`, subject to
developer authorization and applicable release gates. This workflow adds no
continuous deployment or hosting requirement and assumes no repository ruleset
or hosted check exists until independently established.

## Documentation ownership

| Document | Authoritative responsibility |
| --- | --- |
| [AGENTS.md](../AGENTS.md) | Persistent agent rules, safety boundaries, authorization, reporting duties, and handover trigger. |
| [README.md](../README.md) | Project orientation, concise entry commands, current overview, and documentation navigation. |
| This workflow | Task planning, branch/review/integration lifecycle, documentation ownership, and handover template. |
| [Architecture](architecture.md) | Durable component boundaries and adopted architectural decisions, rationale, trade-offs, and reconsideration conditions. |
| [Development setup](development-setup.md) | Environment, dependency installation, configuration, credentials, development database, Prisma, and operational troubleshooting. |
| [Testing](testing.md) | Test commands/prerequisites, safeguards, evidence interpretation, historical verification, and outstanding acceptance procedures. |
| [Roadmap](roadmap.md) | Milestone scope, dependencies, status, acceptance criteria, and open delivery decisions. |
| [Research guide](research/legal-ai-references.md) | Reference projects, methodology, evaluations, feature-specific findings, and decision records. |
| [Acceptance fixture](../fixtures/matters/ALA-DEMO-001/acceptance.md) | Fictional facts, exact source expectations, and before/after-D07 acceptance behavior. |

Update the owner when a decision or verification outcome changes; use short links
elsewhere rather than duplicating authoritative procedures. Research records
explain investigation; accepted durable architecture belongs in the architecture
document, and operational consequences belong in setup/testing. Retain historical
commands, failures, results, and source references in testing with their dates or
checkpoint context. Do not replace them with unsupported current-success claims.
Generated reports remain in their designated ignored locations. Documentation
summarizes and links actual evidence; it must not manufacture passing reports.
Roadmap changes require scope review; research findings do not create milestones
automatically.

## Learning and requested handovers

Keep practical engineering learning within the current implementation problem.
Record concepts studied or identified for revision, decisions, actual problems
and resolutions, and independently performed versus assisted work only where
supported by evidence. Mark unknown assessment status explicitly; do not invent
learning outcomes, mastery, test results, or independent assessment evidence.

Career Skills Lab remains a separate repository for transferable knowledge,
assessments, progress tracking, and revision. Identify potential topics here, but
do not access, modify, or publish to it without explicit authorization. Keep
application architecture, implementation, and operational documentation in this
repository. There is no automatic handover or knowledge-publication workflow.

### Milestone handover template

Generate a concise engineering handover only when explicitly requested at a
meaningful milestone, not after every commit, as required by
[AGENTS.md](../AGENTS.md#milestone-handovers). Fill all twelve fields from available
evidence; mark unknown or unperformed work explicitly. Exclude credentials,
sensitive configuration values, complete connection URLs, and confidential data.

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
