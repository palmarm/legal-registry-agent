# Legal AI research and architecture references

## 1. Purpose and research objectives

This living reference supports implementation of the independent Legal Registry
& Matter Briefing Agent. Research should answer a concrete engineering question
at the relevant implementation milestone, explain alternatives, and support a
small, verifiable decision. It does not create additional product requirements.

The governing references are the [project instructions](../../AGENTS.md),
[architecture](../architecture.md), [roadmap](../roadmap.md), and fictional
[ALA/DEMO/001 acceptance scenario](../../fixtures/matters/ALA-DEMO-001/acceptance.md).
They take precedence over architectural inspiration from external projects.
The [development workflow](../development-workflow.md) owns task planning,
branching, implementation, independent review, and authorized Git integration;
this guide owns the research methods and records used within that lifecycle.

Research objectives are to understand suitable backend, MCP, and agent patterns;
evaluate evidence grounding and exact-version citations; and identify security,
reliability, maintenance, and operational trade-offs. Learning remains tied to
the implementation problem. An external project's feature list is not a backlog
for this project.

## 2. Selected reference projects and their relevance

The developer selected the following references. **The interests below are
investigation targets, not verified descriptions of repository capabilities.**
All three currently have **Reference** status. This records their intended use
as research references, not a recommendation to adopt their code or dependencies.

| Reference | Investigation targets supplied by the developer | Potential relevance to Legal Registry |
| --- | --- | --- |
| [Judicex](https://github.com/JustVugg/judicex) | Legal AI agent architecture; MCP integration and tool design; evidence-grounded responses; answer reliability and citation validation; model-provider abstraction. | Questions about the two-tool MCP boundary and briefing evaluations in M4–M5. Provider abstraction is a question to evaluate if needed, not an agreed requirement. |
| [MikeOSS](https://github.com/open-legal-products/mike) | Full-stack legal AI architecture; backend service organization; document management and processing; AI workflows; model-provider integration; authentication and application security. | Backend boundaries and access control in M2, workflows in M3, agent integration in M5, and operational questions in M6. Full-stack research does not imply a web interface requirement. |
| [CaseCite](https://github.com/thomasunise/casecite) | Retrieval-augmented generation (RAG); document ingestion and indexing; hybrid search and retrieval; evidence grounding and citation verification; self-hosted AI infrastructure. | Questions about evidence selection and citation verification in M5 and local reproducibility in M6. RAG uses retrieved material to inform generation; neither RAG nor search/indexing infrastructure is required by the current scenario. |

The repository links were supplied by the developer. External documentation and
source code have not been accessed for this document. Licensing, actual
capabilities, compatibility, maintenance activity, and security properties remain
unconfirmed for every entry. The developer's earlier platform review supplies
context; no findings from that review are asserted here without its sources.

## 3. Research areas mapped to existing roadmap milestones

The [roadmap](../roadmap.md) owns milestone order, gates, status, and acceptance
criteria. These are optional investigation opportunities within those milestones,
not additional delivery milestones or prerequisites.

| Existing milestone | Relevant research question | Local evidence that must govern a decision |
| --- | --- | --- |
| M0 — Foundations | When a concrete compatibility or operational issue arises, does a reference offer a useful comparison? | Existing TypeScript, NestJS, Prisma, PostgreSQL, and workspace foundations remain the baseline. Research does not reopen completed work without a demonstrated problem. |
| M1 — Matter model and database enforcement | How should integrity claims be verified independently of application behavior? External platform patterns are optional context; official PostgreSQL, Prisma, and testing documentation are more directly relevant. | The schema is implemented; the migration is prepared, statically reviewed, and committed in `d7c473b` on `feat/matter-model`. Fresh PostgreSQL application and enforcement remain unverified. The selected Vitest, Prisma Migrate, and `pg` approach must prove the actual migration's behavior. Keep the detailed SQL matrix in the testing work. |
| M2 — Registry backend | Which service and authentication patterns could support explicit current-user identity, matter authorization, and exact-version reads? MikeOSS is a candidate reference. | HTTP and authorization tests must establish permitted operations, denial cases, and matter/document/version ownership. The identity mechanism remains an open roadmap decision. |
| M3 — Registry CLI | Can a documented workflow pattern help make fictional scenario setup repeatable and failures understandable? MikeOSS may provide context if relevant documentation is available. | Preserve `create_demo_matter`, `add_demo_event`, and `explain_registry_term` through the backend. Local CLI tests and repeatable Run A/Run B setup remain the proof. No external CLI capability is assumed. |
| M4 — Read-only MCP | What documented tool and identity-propagation patterns can be evaluated? Judicex is a candidate reference. | Protocol and authorization tests must prove exactly two read-only tools, authorized matter-header access, and exact-version retrieval through the registry API. |
| M5 — Briefing agent | Which grounding, citation-validation, workflow, or provider approaches address an observed problem? All three references may inform specific questions. | Agent evaluations must identify parties, preserve uncertainty, reopen citations, distinguish approval of D04/v1 from D06/v2, and pass unchanged-evidence and D07-change regressions. Retrieval infrastructure or provider abstraction requires a demonstrated need and separate scope review before becoming a commitment. |
| M6 — Demonstration and handover | Which operational practices help reproduce the local demonstration and explain its limits? MikeOSS and CaseCite are candidate references. | End-to-end execution, repeatable setup, actual test reports, and a requested milestone handover provide evidence. Self-hosting research does not introduce a deployment platform requirement. |

Continuous local testing begins with M1 Phase A and accompanies each feature.
Checkpoint 1 and Stage A/B verification prerequisites are integrated into
`staging` at `a4673fe` through PR #1. Formal Docker Stage C acceptance and hosted
CI remain outstanding; the [roadmap](../roadmap.md) owns the complete status,
including dependency-security assessment. GitHub Actions foundation remains at
Checkpoint 1B before Checkpoint 2 and expands with each phase/milestone.
Zod is the approved runtime-validation technology, with
component-owned schemas and a version still to assess; it was not selected from
these external references. See [architecture decisions](../architecture.md#runtime-validation-and-schema-ownership)
and [testing plans](../testing.md). This research reference adds no implementation
authorization or milestone commitments of its own.

## 4. Research-driven architecture and implementation process

1. **Start from the implementation requirement.** Name the milestone, problem,
   existing acceptance criterion, and simplest local approach. State what would
   justify investigating an alternative. Time spent researching must serve that
   question rather than accumulate features. Investigate relevant references only;
   do not survey all three projects for every feature. Record when existing local
   evidence or official documentation already resolves the question.
2. **Choose relevant sources.** Consult applicable official technical
   documentation for the installed versions and the question at hand. Consult
   selected external documentation when useful and within the authorized scope.
   Record what was actually accessed, its revision or version when available,
   and its limitations. Stay within the current task's authorization: selecting a
   reference grants no permission to clone, inspect code, install dependencies,
   execute an external application, send records, or introduce an integration.
3. **Separate claims from evidence.** Label user-supplied investigation targets,
   source-documented claims, assumptions, inferences, independently verified
   findings, and adopted decisions separately. A README claim is a documented
   claim, not an independently reproduced result. A local experiment supports
   only the behavior and conditions it actually exercised.
4. **Compare a small set of approaches.** Include the existing architecture or
   simplest independent implementation. Assess the criteria below and record a
   proposed adoption classification. Explain the rationale and trade-offs before
   substantial implementation.
5. **Implement only agreed work.** Reference findings do not authorize changes to
   architecture, configuration, dependencies, or roadmap scope. Integration
   requires evaluation and developer approval. Independently adapting a pattern
   must still fit the authorized milestone and existing project requirements.
   Configuration remains developer-owned unless a specific task is delegated.
6. **Verify and update the finding.** Follow the [development workflow](../development-workflow.md#implementation-and-review-lifecycle)
   and [testing guide](../testing.md) for implementation, verification, review,
   and reporting. Use fictional data and record actual evidence in the template
   below. Distinguish proposed, implemented, statically reviewed, and
   execution-verified outcomes. An external example's results never substitute
   for local evidence.

Keep feature-specific records in this document using the existing template until
substantive findings justify separate files. Name the feature question, inspected
sources, relevant findings, alternatives, evidence classification, proposed
decision, required approval, verification, and revisit conditions. Preserve earlier
decisions when recording superseding evidence. Accepted durable architecture and
operational instructions belong in their owning documents, linked from the record.

Preserve these architectural boundaries throughout:

- The Registry CLI calls the backend. Only the backend accesses PostgreSQL in
  the application architecture; isolated database test infrastructure may use
  direct SQL as already planned.
- The MCP server exposes exactly two read-only tools: `get_matter_timeline`
  and `read_matter_document`. The former includes the authorized matter header
  for party and representation metadata. The agent composes the briefing.
- The backend checks the current user's matter access on every relevant read
  and write. Document reads and citation reopening also validate the requested
  matter, document, and exact version. Previously seeing a citation does not
  grant continuing access.
- Historical citations remain resolvable to their original versions. Approval
  applies to the reviewed draft; dispatch needs separate evidence. Unknown
  attendance, dates, and times remain unknown where the records are inconclusive.
- Fictional legal data remains mandatory. Research does not authorize sending
  records to external services or introducing an integration.

## 5. Evaluation and adoption criteria

| Criterion | Questions to resolve before adoption |
| --- | --- |
| Suitability and scope | Which existing requirement does this address? Does the simplest local approach suffice? What acceptance evidence would improve? |
| Complexity and compatibility | Does it fit TypeScript, NestJS, Prisma, PostgreSQL, the MCP TypeScript SDK, and actual runtime versions? What new dependencies or abstractions would it require? |
| Licensing | What licenses and obligations apply to the specific component, revision, dependencies, and assets? Record authoritative license evidence; unknown licensing is not permission to reuse. |
| Security and privacy | Does the approach preserve current-user identity, per-matter authorization, version ownership, read-only tools, and secret handling? How does it treat untrusted document content? |
| Reliability and verification | Can factual claims be checked against reopened exact source versions? Are changed evidence, inconclusive records, errors, and denial cases testable? |
| Maintainability | Can the developer understand and maintain it? Assess documentation, dependency exposure, upgrade effort, and maintenance evidence rather than assuming project health. |
| Operations and cost | What local resources, external services, model costs, configuration, cleanup, and recovery would it need? Measure relevant costs before claiming affordability or reproducibility. |
| Learning value | Does it deepen understanding of the current engineering problem without obscuring responsibilities or adding unrelated study? Record independently performed and assisted work without inventing mastery or assessment results. |

Use these classifications for each investigated approach or component. A later
finding may have a different classification from its parent project reference.

| Classification | Meaning |
| --- | --- |
| **Reference** | Documentation and architectural inspiration. All three selected projects currently have this status. |
| **Adapt** | Independently implement a suitable engineering pattern within agreed scope. Copying code is not made license-free by calling it adaptation. |
| **Integrate** | Adopt an external component following evaluation and approval. Record the exact component, version, obligations, and verification plan. |
| **Defer** | Retain a question or approach for possible future investigation, without a roadmap commitment. |
| **Reject** | Record why an approach is unsuitable for the evaluated requirement and conditions. |

Adoption is an accepted decision expressed through these classifications, such as
**Adapt** or **Integrate**, with the applicable evaluation and approval. Learning
without implementation can remain **Reference** or **Defer**, with concepts and
revision topics recorded separately. Neither adoption nor learning is a competing
classification or evidence of implementation, mastery, or independent assessment.

## 6. MCP Dev Summit resources and official technical documentation

MCP Dev Summit resources can suggest architectural questions and local
experiments. When a presentation informs a decision, record the deck title and
slide title or number, the relevant claim, and a test that can be run locally.
If the source is unavailable, ask the developer for the slide or excerpt before
attributing a finding to it, as required by [AGENTS.md](../../AGENTS.md).
No reviewed summit deck or slide is currently recorded here; add attributed
findings only when the relevant material has actually been inspected.

Official documentation establishes API contracts, supported configuration, and
version-specific behavior to investigate; external applications provide
comparisons. Neither replaces verification in this repository. Relevant future
sources include the MCP specification and TypeScript SDK, NestJS, Prisma,
PostgreSQL, node-postgres (`pg`), Node.js, TypeScript, Vitest, and Docker
documentation when the milestone requires them. This is a source-selection
guide, not a claim that those external materials have been reviewed for a finding.

Where sources disagree, record the versions, conflicting claims, and a local
test or unresolved question. Do not silently change an agreed project decision
to match a presentation or another application.

## 7. Research limitations and current investigation status

Initial record: **27 November 2026**. Local project instructions, architecture,
roadmap, and the fictional acceptance specification were reviewed to establish
this framework. Before this addition, the checkout had no README, documentation
index, or separate testing/research document; testing plans are recorded in the
roadmap. This document does not independently reverify historical implementation
or runtime results reported there.

| Project | Adoption status | External documentation review | Independent verification | Licensing and integration decision |
| --- | --- | --- | --- | --- |
| Judicex | Reference | No review recorded | None recorded | Unconfirmed; no component adoption approved |
| MikeOSS | Reference | No review recorded | None recorded | Unconfirmed; no component adoption approved |
| CaseCite | Reference | No review recorded | None recorded | Unconfirmed; no component adoption approved |

Repository URLs have not been opened or validated. No source code was inspected,
repositories cloned, dependencies installed, external applications run, or
integrations introduced. No security audit, compatibility test, benchmark,
license review, or model-quality comparison has been performed on these
references. There is no evidence here to rank them or claim specific features.

Open research questions are which accessible documentation addresses a concrete
milestone problem, what its claims actually establish, and whether any approach
is simpler and suitable enough to evaluate locally. Identity mechanism, agent
runtime/model, and test/CI resource choices remain subject to the roadmap's
existing open decisions. Research findings must not settle them implicitly.

Update findings incrementally when a real implementation question arises or new
evidence changes a conclusion. Preserve prior decisions and explain revisions;
do not mark work verified merely because a reference documents it. Keep
application decisions and operational documentation in this repository under
their [document owners](../development-workflow.md#documentation-ownership). Transferable learning
may be identified for Career Skills Lab, but that separate repository must not
be accessed or modified without explicit authorization. Meaningful verified
milestone handovers remain subject to the existing explicit-request rule.
The complete [handover template](../development-workflow.md#milestone-handover-template)
belongs to the development workflow; this research record does not trigger one.

## 8. Reusable research finding and engineering decision template

Copy this template for a specific question when investigation begins. Leave
unknowns explicit and distinguish planned checks from actual results. Do not
include credentials, complete connection URLs, sensitive configuration, or
confidential information.

```text
Finding/decision ID and title:
Created / last updated:
Milestone, engineering problem, and existing acceptance criterion:
Investigation status (not investigated / investigating / findings recorded):
Implementation status (proposed / implemented / statically reviewed / execution-verified):
Developer and assisted contributions (based on available evidence):

Sources actually accessed:
- Project/resource, URL or local path, document/slide title, revision/version,
  access date; unavailable source or version explicitly marked unknown.
- Source type: official documentation / external project documentation /
  summit resource / local implementation or execution evidence.

Observations and evidence classification:
- User-supplied target / documented claim / assumption / inference /
  independently verified finding. Attribute each claim separately.
- What the evidence establishes and what it does not establish.

Options and evaluation:
- Existing baseline or simplest independent approach:
- Alternative(s), suitability, complexity, and compatibility:
- License evidence and unresolved obligations:
- Security, reliability, maintainability, operational cost, learning value:
- Effect on existing boundaries and scope (none unless explicitly reviewed):

Proposed classification (Reference / Adapt / Integrate / Defer / Reject):
Decision status (proposed / accepted / rejected / deferred / superseded):
Recorded developer decision/approval, date, rationale, and trade-offs:
  [Unknown until a decision is actually made; no implied integration approval.]

Planned local verification:
- Fictional input, expected behavior, relevant acceptance regression(s).
- Test location and planned commands; dependencies/configuration implications.

Actual verification (not run until performed):
- Environment/tool versions and exact commands, without secrets.
- Test files executed; total, passed, failed, skipped; type/static check results.
- Errors, established root causes, resolutions, and post-fix results.
- Limitations, unconfirmed causes, risks, and Git working tree status.

Implementation/test/documentation evidence links (only when they exist):
Learning/revision topics and assessment status (unknown unless evidenced):
Next action and explicit resume point:
Revisit trigger; previous/superseding decision reference and reason:
```
