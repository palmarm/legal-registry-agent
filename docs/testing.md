# Testing and verification

This guide owns verification procedures, safeguards, evidence interpretation, and
historical execution records. The [roadmap](roadmap.md) owns status and gates;
[architecture](architecture.md#verification-architecture-and-ci-decisions) owns
decision rationale. The [development workflow](development-workflow.md) owns
task planning, independent review, and authorized Git integration.

## Current implementation and acceptance status

Stage B was integrated into `staging` at `a4673fe`, the merge of PR #1.
Stage A credential-free generation is committed in `dd46038`; Stage B isolated
verification infrastructure, native npm policy, tooling regressions, and the
empty-suite execution guard are committed in `614e711`. Implementation and
independent review are complete for Stage B. Formal Docker acceptance, independent
acceptance review and developer closure of Checkpoint 1B.2 are now recorded
[below](#formal-docker-acceptance-and-closure--checkpoint-1b2c3).

| Area | Status and evidence boundary |
| --- | --- |
| Checkpoint 1 | Implemented in `795639d`; its original **7 passed, 0 failed, 0 skipped** and both compiler checks remain historical results. |
| Stage A / 1B.2A | Credential-free generation implemented; fresh locked-install, network-disabled execution verified at formal acceptance. |
| Stage B / 1B.2B | Verification image/helpers, strict lifecycle approvals and permanent regressions integrated. Latest recorded results: **74 tooling tests**, **22 registry offline tests**, and both compiler checks passed. |
| Final Stage B review | Empty-suite P2 closed using retained execution evidence, matching source hashes and preservation checks. Fresh subprocess probes were blocked by EPERM; they were not successful independent reruns. |
| Dependency security / 1B.2C.1–2 | Targeted remediation is complete. The developer reaffirmed restricted acceptance of the affected Prisma CLI bundle on 15 December 2026, with review due 7 January 2027. |
| Formal Docker Stage C / 1B.2C.3 | Exact revision `b41a11f` accepted on 8 December 2026, including real Docker negative controls and cleanup. Independent review satisfactory; developer approved Checkpoint 1B.2 closure. Earlier smoke snapshots remain preliminary evidence only. |
| Checkpoints 1B.3–5 | PR #5 integrated offline CI into `staging` at `0729adc`. Hosted verification and formal CI foundation acceptance are complete as of 15 December 2026. The [hosted acceptance record](#hosted-ci-verification-and-acceptance--checkpoints-1b4-and-1b5) covers execution evidence and developer-confirmed operational controls. |
| Checkpoint 2 / Phase A | Formally accepted on 16 December 2026 at staging `3bcc0af` after PR #7. Zod guards, independent re-review and local/hosted execution satisfy the [closure record](#formal-checkpoint-2-acceptance-and-phase-a-closure). Phase A is complete. |
| Phase B/C | Local and hosted baseline success paths passed. Cancellation, recovery, concurrent isolation and remaining SQL/privilege verification are open. Milestone 1 stays open. |
| M2 creation | Local authentication, creation and applicable SQL verification are recorded below. Independent review and hosted execution for the feature remain open. |

Commands and safeguards below describe current implementation or explicitly
planned work. Sections labeled historical retain source/checkpoint-specific
results, failures and limitations. The Checkpoint 1B.2C.2 record below identifies
its remediation execution evidence separately. The formal acceptance record links
retained execution evidence; inspecting it for this documentation update is not a
new execution. Local artifacts do not establish hosted CI success.

## Dependencies and configuration

The registry workspace pins Vitest **5.1.2** and Vite **8.4.0** as development
dependencies. Their npm metadata accepts the project's Node **24.21.0** and
existing Node types. Reuse root TypeScript **7.0.2** and Node types; no additional
framework, transformer, coverage, or HTTP package is required here. No direct
`pg` types are used by this checkpoint.

Version selection used npm package metadata and official
[Vitest requirements](https://vitest.dev/guide/) and
[Vite requirements](https://vite.dev/guide/). Runtime compatibility must also be
demonstrated by the commands below; metadata alone is insufficient.

Separate configuration entry points keep database configuration outside the
offline import graph:

- [Offline configuration](../apps/registry-api/vitest.config.ts) discovers only
  `test/offline/**/*.test.ts` and is the default Vitest configuration.
- [Database configuration](../apps/registry-api/vitest.database.config.ts)
  discovers only `test/database/**/*.test.ts`. A separate controller owns
  the disposable lifecycle and launches the database worker.
- [Shared settings](../apps/registry-api/test/vitest.shared.ts) disable `.env`
  loading, select Node execution and isolated forks, restore mocks and stubbed
  environments/globals, prohibit focused-only tests, and fail empty discovery.
  Files run serially with one worker. Console and JSON reporters run together.

The shared configuration contains no lifecycle hooks. Database lifecycle
code stays under the database controller and its helpers. Neither
configuration imports the development database helper or Prisma configuration.

Disabling environment-file loading does not clear inherited process variables
or implement a safe database target. Test-target validation and secret-safe
validation diagnostics are implemented in Checkpoint 2. Actual connectivity,
session identity and privileges belong to Phase B.

## Local commands

Run from the repository root in the Ubuntu WSL terminal:

```bash
npm run typecheck --workspace @legal-registry/registry-api
npm run typecheck:test --workspace @legal-registry/registry-api
npm run test:offline --workspace @legal-registry/registry-api
```

The first command checks application source without emission. The second uses
[the test TypeScript configuration](../apps/registry-api/tsconfig.test.json) to
check source, tests/helpers, scripts, Prisma configuration, and Vitest
configuration without emission. Type-checking a configuration or connection
script does not execute it. Existing ESM, NodeNext, strictness, and decorator
settings are inherited unchanged.

The third command executes the offline infrastructure suite. A successful run
has exit code zero, names the executed test file, and prints test totals. It also
writes `apps/registry-api/.vitest/offline.json`. Reports and runner artifacts in
that directory are ignored by Git; inspect the report from the current run,
rather than assuming an older file establishes success.

The generated Prisma client is ignored by Git. Existing generated output was
used for Checkpoint 1's local checks. Use `prisma:generate:offline` to prepare it
without development settings, following the [setup guide](development-setup.md#prisma-validation-and-generation).
The existing `prisma:generate` command still uses the development configuration.
Do not run `prisma:check-connection` as part of offline commands. Generation and
connectivity are different operations; preliminary generation evidence below does
not establish fresh dependency installation or hosted CI success.

Database discovery can be inspected without evaluating test modules:

```bash
npm exec --workspace @legal-registry/registry-api -- vitest list --filesOnly --config vitest.database.config.ts
```

The database command and its prerequisites are in
[disposable migration verification](#disposable-migration-verification).

## Tooling regression tests

Registry application/infrastructure tests remain in Vitest. Root JavaScript helper
regressions use Node's built-in test runner and `node:assert/strict`, with no new
dependencies. They run independently and do not change the 22 registry tests or
the Docker runtime's verification sequence.

```bash
npm run test:tooling:unit
npm run test:tooling:integration
npm run test:tooling
```

Both commands list their required files explicitly and use the shared
[execution guard](../scripts/test/run.mjs). It checks every file's syntax/existence
before starting a single native, process-isolated run, then passes structured
execution events through Node's TAP reporter. Files execute serially, with the
existing 120-second test deadline.

Each required entry must supply exactly one successful per-file summary and at
least one matching completed, passing test without a skip/TODO directive. The
summary's passed count must match those test events; a successful final summary
is also required. Node's synthetic file wrappers lack `entryFile` and cannot
satisfy this rule. Empty files, code-only files, empty suites and skipped/TODO-only
entries fail even when other entries pass. Imported and nested tests count against
their entry file; suite containers do not count as tests. This uses the documented
[Node 24.21.0 execution events](https://nodejs.org/download/release/v24.21.0/docs/api/test.html#class-testsstream),
not source-text searches or TAP parsing.

The aggregate retains `&&`: unit failure stops it, and integration failure also
returns nonzero. Isolated positive/negative controls exercise the actual scripts
and guard, including the four-empty-file reproduction, missing/invalid files,
failed/cancelled/incomplete execution, imported/nested tests and count growth.
This proves nonempty execution per required file, not preservation of every
intended assertion or historical test case. Existing compiler commands check
registry TypeScript; root JavaScript is verified through syntax and execution.

| Permanent coverage | Location and responsibility |
| --- | --- |
| Workspace and report integrity | [Container helper tests](../scripts/test/unit/verify-container.test.mjs): independent snapshot/discovery inventories, valid growth, missing/altered/duplicate inputs, malformed/stale/contradictory/failing reports. File-level inventory does not independently prove every individual test case was discovered. |
| Source, logging and host lifecycle | [Host helper tests](../scripts/test/unit/verify-docker.test.mjs): component/sibling containment before copying, asynchronous log completion/errors, command errors, mocked evidence/ownership/cleanup failures, cancellation/timeout and exit preservation. Mocked Docker does not contact a daemon. |
| Real Linux process groups | [Process integration](../scripts/test/integration/process-lifecycle.test.mjs): silent SIGTERM-ignoring descendants, timeout/cancellation/logging variants, graceful exit, held pipes, hard-drain/unref and immediate success. |
| Native npm policy | [npm integration](../scripts/test/integration/npm-policy.test.mjs): unreviewed/version-mismatch rejection, approved hooks, denial precedence, protected overrides and a valid control. |

Use the pinned Node **24.21.0** and npm **11.19.0** on Linux/Ubuntu WSL, with Git
and `tar` for controlled snapshots/packages. Process integration additionally
requires **Python 3**, its standard-library `ctypes`, Linux `/proc`, and
`PR_SET_CHILD_SUBREAPER`. Python was already available in the development environment;
this facility is explicit rather than an npm dependency or a silent skip. It is
process-local, requires no root privileges, and must be checked in a future CI
runner. Other platforms are unsupported for these process tests.

Fixtures live in uniquely owned OS temporary directories and use sanitized child
environments and separate empty npm user/global files. Real development `.env`,
host caches, PostgreSQL and the Docker daemon are not used. The npm fixture creates
one harmless tarball, seeds an empty cache with `npm cache add --offline`, then
uses `npm ci --offline` and a synthetic lockfile/integrity hash. Only fictional
marker-writing hooks execute; no real Prisma hook, application installation or
public registry download is involved. Offline npm flags do not constitute general
OS network confinement.

Process readiness uses IPC and explicit output markers. The Node helper still
uses production defaults; only fixtures shorten operation/grace/drain deadlines.
Independent `/proc` observations distinguish live processes from zombies. A separate
Python supervisor reaps orphan fixtures and can kill only its own adopted children
if the implementation fails. Mocked host fixtures also retain an independent
PID/start/group check for emergency termination. Temporary resources are removed
on success and failure; externally forced supervisor/host termination remains a
limitation. Escaped descendants and daemon-managed Docker work remain outside the
helper's ownership guarantees. Numeric group-ID reuse remains a residual risk.

The controlled Docker snapshot explicitly includes these tests/fixtures and hashes
them, including while uncommitted. No ignored reports/caches are included. The
Docker runtime continues to run registry verification only: host process/npm
regressions are not automatically executed in the image. Minimal host testability
options select a fixture project, mock Docker executable and short deadlines;
normal CLI defaults and safeguards are unchanged.

### Recorded tooling verification

Verification on 2026-12-08 used Node 24.21.0, npm 11.19.0 and Python 3.14.4
outside the restricted sandbox on Linux/WSL. With the execution guard, the final
aggregate passed **74 / 0 failed / 0 cancelled / 0 skipped**: 57 unit and 17
integration tests. Node totals include parent tests and nested cases, exclude
suite containers, and are not fixed discovery requirements.

| Measured execution | Tests passed | Wall time |
| --- | ---: | ---: |
| Unit command | 57 | 61.66 s |
| Integration command | 17 | 20.82 s |
| Aggregate command | 74 | 82.76 s |

All 17 isolated execution controls passed, including the exact four-empty-file
case: both standalone commands and the aggregate changed from exit `0` before
the guard to exit `1` afterward. Passing file wrappers remain visible in native
TAP output but do not establish successful required execution. Both compiler
checks and the unchanged 22-test registry suite also passed.

These are observed runs, not CI estimates or performance guarantees. Logs, native
event probes, before/after exit statuses and measurement summaries are retained
under ignored `apps/registry-api/.vitest/tooling/178021b2-7147-4314-8fa0-7bc391fd3bf8/`.
The earlier 60-pass aggregate remains historical evidence at
`1643e384-582d-49fb-843c-eff22196e35e`; it did not test empty required entries.

The first unit run had 40 passes and two reported failures (the missing-file case
and its parent), exposing the runner's partial missing-file behavior. Required-file
checks corrected that result; final execution passed. A controlled temporary
mutation removed only the termination-completion settlement guard: the permanent
process fixture rejected the old defect, and its independent supervisor killed and
reaped the surviving descendant. Actual helper source was unchanged by that probe.
Mutation evidence is retained under run `279248c0-82a3-432f-9c52-64375775adc4`.
Neither test execution nor these mocked host cases establish actual Docker layer,
engine acquisition or daemon-failure behavior; those remain Docker acceptance work.

### Execution frequency

Run units while changing helpers; run both tooling suites before submitting tooling,
policy or toolchain changes. Future CI should run both suites on push/PR changes to
those inputs, alongside registry verification, once its Linux prerequisites are
verified. Keep application-only iteration on the existing registry commands.
The [formal Stage C record](#formal-docker-acceptance-and-closure--checkpoint-1b2c3)
separately establishes exact-revision Docker execution and actual negative controls.
No Docker acceptance or hosted CI success follows from these regressions alone.

## What the infrastructure tests establish

[infrastructure.test.ts](../apps/registry-api/test/offline/infrastructure.test.ts)
runs the installed CLI against disposable ESM projects containing controlled
fictional TypeScript files. It uses the actual offline/database configurations
with a temporary root. These probes establish:

- Typed ESM imports and top-level await execute, with matching console/JSON
  success results.
- Offline discovery excludes database and unrelated files that would throw if
  evaluated. Database file listing selects only its own directory without
  evaluating those files.
- Fictional sentinels in `.env`, `.env.local`, `.env.test`, and `.env.test.local`
  remain absent from Node and Vite environments.
- Missing tests in either suite exit nonzero specifically because discovery is
  empty. An intentional assertion mismatch also exits nonzero and records a
  failed JSON result.
- Mock/environment/global restoration and module isolation work across test
  cases and files.

Subprocesses receive a small environment containing no inherited database
settings or application secrets. Temporary projects are removed after each
test. No committed database tests, real legal data, or database driver calls are
involved. Intentional failing subprocess tests are expected negative probes;
their enclosing infrastructure tests must pass. Report the enclosing suite's
totals separately from these probe results.

Some restricted execution sandboxes suppress subprocess output. Console and
exit-code verification must run where child-process pipes work normally; do not
remove output assertions to accommodate such restrictions.

## Dependency review and remaining verification

Checkpoint 1 used `--ignore-scripts` while dependency scripts were reviewed; its
checks reused existing Prisma assets rather than proving fresh engine acquisition.
That historical installation procedure is superseded by the approved native
policy in the [setup guide](development-setup.md#prerequisites-and-dependencies).
The lockfile flags optional macOS `fsevents` for install scripts, but later
checksum-verified tarball inspection found neither an install hook nor
`binding.gyp`. Other operating systems remain unverified.

Before/after npm audits must distinguish existing findings from new ones. Do
not perform automatic fixes or unrelated upgrades as part of test installation.
Record exact verification commands, test files and totals, errors/resolutions,
type checks, audit comparison, limitations, and final Git status in the checkpoint
report. Test execution transforms TypeScript; the separate compiler commands
provide type-checking evidence.

The earlier Checkpoint 1 audit comparison recorded the same three pre-existing high
package findings in the Prisma/config/Effect chain and no new findings; this is
historical evidence, not a fresh audit. Nest decorator metadata and dependency
injection still need verification in M2; Checkpoint 1 adds no alternative
transformer. No PostgreSQL integrity claim follows from its infrastructure suite.

The later [dependency-security evidence](#dependency-security-evidence) records
three high and one critical finding against the then-unchanged dependencies.
The following remediation record supersedes those resolved-package counts;
lifecycle approval, functional tests and a clean audit do not establish clearance
of affected bundled code.

## Targeted dependency-security remediation — Checkpoint 1B.2C.2

On 2026-12-08, from `d9e899b` on `fix/dependency-security`, npm generated exactly
two changed lock entries: cross-spawn `7.0.6` to `7.1.2` and Effect `3.20.0` to
`3.22.6`, including their registry URLs/integrities. Direct versions, parent
requirements, peer dependencies, `.npmrc`, and exact lifecycle approvals are
unchanged. No unrelated resolution moved. Cross-spawn uses the existing
`foreground-child@3.3.1` range `^7.0.6`, without a direct dependency or override.
Version `7.1.2` covers
[GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m),
[GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh), and
[GHSA-w3gc-668g-rf8f](https://github.com/moxystudio/node-cross-spawn/security/advisories/GHSA-w3gc-668g-rf8f),
plus the [subsequent 7.x compatibility fix](https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.2).

Root `package.json` scopes the Effect override to `@prisma/config@7.10.1` and
pins `effect` to `3.22.6`. This intentionally supersedes the parent's exact
`3.20.0` pin to mitigate
[GHSA-7589-6fvf-x4pw / CVE-2026-121707](https://github.com/advisories/GHSA-7589-6fvf-x4pw).
The 15 December 2026 investigation identified no stable Prisma release newer
than `7.10.1`. The Prisma v7 development source had updated the CLI and config
to Effect `3.22.1`, and Prisma 8 release candidates were left out of the project.
A replacement requires inspection of the shipped CLI bundle. See the
[npm release history](https://registry.npmjs.org/prisma),
[latest stable GitHub release](https://github.com/prisma/orm/releases/latest),
[v7 CLI source](https://github.com/prisma/orm/blob/02e21298cac8e44638489773422a24a99a7251c0/packages/cli/package.json)
and [upstream issue #31125](https://github.com/prisma/orm/issues/31125).
Remove the override once a supported stable parent supplies patched Effect
natively and the replacement passes the same verification. Reassess it on Prisma
upgrades. An initial `npm install --package-lock-only` retained old Effect;
targeted `npm update effect --package-lock-only` produced the required resolution.

**Execution evidence at the December 8 checkpoint:** `npm audit --json` and
`npm audit --omit=dev --json` both returned exit `0`, zero findings, against the
unchanged `https://registry.npmjs.org/`. `npm ls ... --all --json` and both
`npm explain ... --json` checks returned `0`: one resolved Effect `3.22.6`
(explicitly overridden) and one cross-spawn `7.1.2`, through the original paths.
The production Prisma Client optional-peer path to Prisma still exists.

A Git-derived temporary snapshot excluded development `.env`, host dependencies,
generated clients and old reports. With Node `24.21.0` / npm `11.19.0`, separate
empty user/global npm configs and an isolated home/cache,
`npm ci --include=dev --include=optional --foreground-scripts` installed 290
packages from the candidate lockfile (exit `0`, 78.99 seconds). The unchanged
strict policy permitted only Prisma's preinstall and engines' postinstall;
updated-package metadata declares no preinstall/install/postinstall hooks.
Existing engine checks verified package `7.10.1`, executable mode `0755`,
`debian-openssl-3.0.x`, revision
`d1b3f377ca835d73fd50954a5e22128b9ebdd6b8`, and installed/cache SHA-256
`7116e00278a793ee13db6f0a732c1aaec10f795a37bc02e3a7df3b06b2f1311f`.
Checksum evidence came from Prisma's checked-download cache, not an independently
fetched checksum response. No client existed after installation.

Docker was unavailable inside and outside the restricted execution context.
Compatibility checks instead ran as UID 1000 in an isolated Linux network
namespace (`unshare --user --map-current-user --net`), with no network interfaces
or routes and no database credentials. The unchanged generation command loaded
`prisma.generate.config.ts`, generated all nine model exports with the embedded
source schema, and both compiler commands passed. The offline suite passed
**22/22**, two files, no failures/skips/TODOs. Independent discovery, timestamps,
counts and raw report integrity were checked. The temporary report adapter first
failed on snapshot paths; explicit containment-checked mapping to the validator's
`/workspace` prefix resolved that adapter error without changing the helper or raw
JSON. The checkout then synchronized only the two installed packages from that
cache. Its `npm run test:tooling` passed **57 unit + 17 integration = 74** results,
zero failures/cancellations/skips/TODOs, in 88.98 seconds. This is compatibility
evidence, not Docker execution or formal Stage C acceptance.
The unchanged Docker host helper rejects uncommitted lockfile overlays; its
allowlist was not expanded for this task. Formal Docker verification must use the
reviewed committed/integrated lockfile as its Git baseline.

Evidence is retained outside Git at `/tmp/legal-registry-remediation-dkystt_9/`:
audit/execution JSON, dependency paths, install/test logs, `clean-verification.json`,
the initial adapter failure, unchanged raw `offline.json`, report validation and
`bundled-effect-after.json`. Temporary directories are not durable fresh-checkout
evidence; retain required records before removing them.

**Restricted temporary acceptance of bundled Effect.**
The developer approved the local and disposable Docker scope on 8 December 2026
and explicitly reaffirmed the disposition on 15 December 2026 for local
development, disposable Docker verification, and reviewed hosted CI execution.
Prisma's CLI artifact
`node_modules/prisma/build/cli.js` remains byte-identical to the assessed bundle
(SHA-256 `4ab8a95f0072dfa7c3db869a5ff8f775499f22c346a4556991c0ae28eb1220fd`).
It still contains Effect `3.20.0` and the affected `Schema.TemplateLiteral` decoding
path. Cross-spawn `7.1.2`, the scoped `@prisma/config@7.10.1` override to Effect
`3.22.6`, and the existing lifecycle-script restrictions remain in effect. The
override applies to the separately resolved package. A clean npm audit does not
cover the embedded Effect bytes. The reviewed generation path uses controlled
schema and config inputs. Reachability of the affected decoder remains uncertain.

| Approved restricted temporary disposition | Required boundary or revisit condition |
| --- | --- |
| Affected component | GHSA-7589-6fvf-x4pw in Effect `3.20.0` bundled into Prisma CLI `7.10.1`. |
| Current exposure | Developer-controlled configuration/schema and tooling; no project-owned affected TemplateLiteral validation or demonstrated external input path. Uncertain bundled reachability remains. |
| Restrictions | Use only reviewed, trusted source revisions. Exclude untrusted inputs and production use. Keep tooling inaccessible to registry and agent users. Preserve credential isolation and strict lifecycle approvals. Keep the disposable Docker runtime network-disabled. Apply the reviewed-input controls to network-enabled hosted CI. |
| Review deadline | **7 January 2027**. Reassess earlier when an upstream fix or an exposure change occurs. The 15 December reaffirmation retains the original deadline. |
| Upstream trigger | Reassess immediately when a supported stable upstream fix becomes available; inspect the replacement artifact and rerun generation, compilers, tests, engine checks and audits. |
| Immediate reassessment | New reachability evidence/advisory, externally controlled input, exposed tooling/service, platform changes, or Prisma/Effect upgrades. |
| Override removal | Remove the scoped Effect override when a supported parent supplies patched Effect natively and compatibility verification passes. |
| Approval and gate | The project developer approved Stage C on 8 December and reaffirmed the restricted dependency-risk decision for the stated scope on 15 December 2026. The bundled vulnerability remains present. |

## Formal Docker acceptance and closure — Checkpoint 1B.2C.3

**Accepted revision:** `b41a11f5e3169d6e10b16c19d57394bccd862c57`, executed
8 December 2026 using the real Linux Docker daemon (`29.8.2`). Checkpoint 1B.2
is closed following independent acceptance review and explicit developer approval.
This closes generation, verification infrastructure, dependency-security assessment
and remediation, and formal Docker acceptance (1B.2A/B/C.1–3), not Checkpoint 1B
or M1 as a whole.

**Retained evidence (ignored local artifacts):**

- [Exact-run host record](../apps/registry-api/.vitest/docker/aa5470e7-54bf-4a65-9122-79161801841d/host.json),
  with `run.json`, `assets.json`, `offline.json`, source manifest and logs beside it.
- [Acceptance summary](../apps/registry-api/.vitest/acceptance/20e8cd16-2fa7-4ea5-9926-4b149eb6e639/acceptance-summary.json),
  with source/hash validation, actual container inspection, audits, tooling results,
  layer inspection, negative-control evidence and resource-preservation records.

These paths are retained evidence, not tracked fresh-checkout inputs. The summary
records the pre-approval state; this dated closure records the subsequent developer
approval and independent verdict. No tests, audit or Docker operations were repeated
by the 1B.2 closure documentation task.

### Exact-revision execution and layer diagnostic

Run `aa5470e7-54bf-4a65-9122-79161801841d` executed the unchanged authoritative
`node scripts/verify-docker.mjs`. All **51 source hashes** matched the committed
revision, including both workspace manifests; no unauthorized source overlays,
development configuration, host dependencies, generated client or old reports
entered the context. The fresh build used `--pull --no-cache --platform linux/amd64`
and pinned official base image
`node:24.21.0-bookworm@sha256:9af606de2e947cfb3f276633b7c5130c4cd22365aa10f5a647b7675d5cfce0c0`.
Node **24.21.0** / npm **11.19.0** were verified. Locked installation under native
strict lifecycle enforcement ran only the approved Prisma preinstall and
`@prisma/engines` postinstall hooks; no client existed after installation.

Engine package `7.10.1`, platform `debian-openssl-3.0.x`, executable mode `0755`,
revision `d1b3f377ca835d73fd50954a5e22128b9ebdd6b8` and SHA-256
`7116e00278a793ee13db6f0a732c1aaec10f795a37bc02e3a7df3b06b2f1311f`
agreed with retained Prisma checked-download checksum evidence. No independent
upstream checksum response was fetched.

Actual container inspection confirmed user `1000:1000` (runtime UID 1000), network `none`,
all capabilities dropped, no-new-privileges, no privileged execution, published
ports or mounts, and no injected development database credentials. Explicit
credential-free generation succeeded with networking disabled; fresh entry points,
all nine model exports and the embedded source schema were verified. Both compiler
checks passed; the registry suite passed **22/22** across two files, with no
failures, skips or TODOs. Current-run extraction and authoritative validation of
identity, freshness, independent suite inventory, counts and hashes passed without
path rewriting. Container and host exited **0**.

Separate diagnostic `4109d575-884e-4074-8b67-97e9a4ff0b5f` used a **cache-enabled**
build, not the uncached acceptance run. Its source-manifest SHA-256 matched that run:
`78875709a0a48800663a27d9e78f54fdce3fa8c4dd7b70b7a14361903458ca54`.
Inspection of all **17 exported image layers** found no npm-cache entries and
preserved the executable engine and three required Prisma cache/checksum files.
The diagnostic image, export and context were removed; no size benchmark is claimed.

A separate `npm run test:tooling` passed **74** actual test results (57 unit,
17 integration), with zero failures, cancellations, skips or TODOs, in 225.08 seconds.
The execution guard required nonempty actual test execution in all four entry files;
these host tooling tests do not substitute for the real Docker controls below.

### Actual Docker negative controls and cleanup

Only isolated fixture runtime helpers were intentionally modified; these runs
are not exact-revision success evidence. The host helper and production deadlines
remained unchanged, and every scenario used the real Docker CLI and daemon.

| Control / run ID | Observed result |
| --- | --- |
| A — failing registry test: `57c96fc3-5327-45e2-84c4-41bf4ff96533` | Container/host exited **1**. The added harmless failing assertion produced 22 passes and 1 failure; valid failing evidence was retained and authoritatively validated. Primary verification failure was preserved. |
| B — missing current report: `23e9ffac-43f1-469f-8859-7729b3b3105f` | Runtime checks, including 22 tests, passed; container exited **0**. Removing its current report caused required host extraction to fail and host exit **1**, before JSON validation. Host `tests: not_run` means no validated host-side test evidence was available, not that runtime tests did not execute. No historical report substituted. |
| C — cancellation: `a6b6fbcd-87c0-435b-a0c1-2745bc13ac6e` | Actual runtime readiness preceded SIGINT. Host preserved `cancelled` and exit **130**; daemon-managed container activity persisted until explicit owned cleanup removed it. Cleanup completed approximately **13.37 seconds** after the signal. Generation/tests were not reached. |

All acceptance-owned containers/images, temporary contexts, fixture copies and
diagnostic resources were removed. Seven pre-existing containers, ten images,
five networks and three volumes were preserved. Permitted shared base images
and build cache remained; no global pruning, database operations or credential
access occurred. All 51 tracked files remained unchanged during acceptance.

### Review, security reaffirmation and limits

The independent review concluded: “Formal Docker acceptance satisfactory; ready
for developer approval and checkpoint closure.” It reviewed retained evidence;
it did not independently repeat the execution. The developer has now approved
closure and reaffirmed the [restricted bundled-Effect disposition](#targeted-dependency-security-remediation--checkpoint-1b2c2)
on 8 December 2026. The Stage C security reassessment is complete: full and
production-subset audits both exited **0**, with zero reported findings; resolved
Effect `3.22.6` remains mitigated and cross-spawn `7.1.2` remediated. No supported
stable upstream Prisma remediation was identified during that reassessment.
Bundled Effect `3.20.0` remains affected and complete reachability remains uncertain.
The original restrictions, immediate reassessment triggers, override-removal rule
and **7 January 2027** absolute deadline applied to the subsequent hosted review.

Acceptance does not establish an independently fetched engine checksum, inspection
of the exact success image's layers (the diagnostic was separate), or unmodified
source for negative controls. Daemon-outage and externally forced host-termination
behavior were not exercised. Container isolation is not an absolute security
boundary. At closure, hosted CI was neither implemented nor verified. The next step
was **Checkpoint 1B.3 — GitHub Actions implementation**, followed by the
[hosted verification and acceptance record](#hosted-ci-verification-and-acceptance--checkpoints-1b4-and-1b5).

## Checkpoint 1B — CI foundation

GitHub Actions runs offline verification on GitHub-hosted Linux. Ubuntu WSL is
the local development environment. Formal Docker acceptance for Checkpoint 1B.2
and hosted evidence for Checkpoints 1B.4 and 1B.5 have separate records.

Plan push and pull request runs using the committed lockfile and `npm ci`.
Explicitly establish compatibility with Node `24.21.0`, npm `11.19.0`, and the
root manifest/`.nvmrc`; do not rely on whichever versions a runner preinstalls.
Preserve the root dependency-script allowlist and review necessary lifecycle
execution. Do not resolve install problems by broadly enabling scripts,
upgrading unrelated dependencies, or weakening security controls.

Review action provenance and full commit-SHA pins, minimal workflow permissions
(read-only repository contents unless a specific step requires otherwise), safe
PR event handling, and current-run artifact retention. Untrusted PR code must
not gain privileged tokens or secrets. Choose runner image/architecture and
inspect its actual software/network behavior; hosted image updates remain a
compatibility consideration even with pinned actions and runtime versions.

### Initial offline workflow — Checkpoint 1B.3

The [workflow](../.github/workflows/ci.yml) triggers on every push and ordinary
`pull_request`, without branch/path filters. One sequential job, **Offline
verification (Linux)** (`offline-verification`), uses `ubuntu-24.04`, read-only
`contents` permissions and a 15-minute timeout. Concurrency groups include the
workflow, event name and ref; superseded runs cancel within that group. Push and
PR checks remain separate. No `pull_request_target`, secrets, database service,
Docker execution, deployment or write/OIDC permissions are introduced.

Official upstream release/tag/commit metadata and each pinned `action.yml` were
inspected on 9 December 2026:

| Action / stable release | Immutable commit |
| --- | --- |
| [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| [upload-artifact v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |

All three use the Node 24 action runtime; checkout documents runner `2.327.1`
or later for that runtime. The official [Node 24.21.0 npm manifest](https://github.com/nodejs/node/blob/v24.21.0/deps/npm/package.json)
records bundled npm `11.19.0`; no separate npm installation is planned. The
[Ubuntu 24.04 image inventory](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md)
is compatibility information, not execution evidence or a frozen runner image.
The workflow follows [GitHub workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)
and [secure-use guidance](https://docs.github.com/en/actions/reference/security/secure-use).
Recheck release provenance and inputs when renewing action pins.

Execution order:

1. Shallow checkout of `github.sha`, with persisted credentials disabled and no
   submodules. For PRs this is the normal test merge revision, not the head branch.
2. setup-node reads `.nvmrc`, selects x64 and explicitly disables package-manager
   caching. No dependency cache or `node_modules` is restored.
3. The [CI adapter](../scripts/verify-ci.mjs) checks `HEAD == GITHUB_SHA`, Linux x64,
   Node `24.21.0`, npm `11.19.0`, Python 3, `/proc` and process-local child-subreaper
   support. It refuses existing development `.env` paths, dependency directories,
   generated clients and old reports without reading development credentials.
   Exclusive run/attempt state, empty isolated npm user/global configs and a fresh
   npm cache live under `RUNNER_TEMP`. Runner-specific paths are supplied in the
   preflight step's environment (where `runner` context is available), then only
   those three non-secret npm paths are persisted through `GITHUB_ENV`. Existing
   effective-policy checks run before
   installation; version/policy errors stop the job rather than installing another
   toolchain or weakening lifecycle controls.
4. `npm ci --include=dev --include=optional` installs from the committed lockfile,
   preserving native strict enforcement, exact approvals/denial and the scoped
   Effect override. Foreground hook diagnostics remain in the job log.
5. The adapter reuses engine identity/checked-download validation, executes
   `prisma:generate:offline` and verifies newly generated entry points, model
   exports and embedded schema. No client is instantiated. This hosted job is
   network-enabled; credential-free generation does **not** claim the network
   isolation established separately by Docker acceptance.
6. Existing application/test type checks, registry offline tests, then
   `npm run test:tooling` run sequentially. All retain their discovery/execution
   guards. Any required command failure fails the job; normal later verification
   steps stop after a failure.

#### Current-run evidence and failure handling

The adapter uses existing Vitest `list` discovery and `inspectReport`, with an
explicit hosted workspace root; Docker defaults remain unchanged. It rejects
pre-existing reports, records run ID/attempt/event SHA, execution timestamps and
independently discovered file inventory, and validates format, freshness, suite
coverage, uniqueness, assertion/aggregate consistency and nonempty execution.
A suite-load failure can be retained as failure evidence even without assertions;
an otherwise passing empty or skipped/TODO-only file cannot establish success.
File-level inventory does not prove every intended individual test remains present.

Only validated current `offline.json` and a matching `run.json` (identity,
execution window, inventory, command status, report hash and verdict) enter the
nonhidden `RUNNER_TEMP/registry-ci-<run-id>-<attempt>/artifacts` directory. A final
recheck requires both exact selected files and validates identity/hash/contents
again before publication. The unchanged Node tooling guard independently rejects
empty, skipped/TODO-only and incomplete required tooling entry execution.

A valid failing registry report is retained, but the adapter preserves its command
failure. A passing JSON report cannot override a nonzero command status. Missing,
stale, malformed or incomplete expected evidence fails verification and is not
published as validated evidence. Setup/discovery failure before registry execution
means no test report was expected; job logs show the failure, not a passing or
fabricated test result. Tooling failure after successful registry execution leaves
registry evidence available and the job failed; tooling diagnostics remain in logs.

Artifact recheck/upload use explicit `!cancelled()` conditions, so valid registry
evidence can be retained after test/tooling failure without making the job green.
Cancelled jobs do not force upload; interruption before validation may leave no
artifact. GitHub handles runner cancellation/teardown; abrupt termination does not
guarantee fixture cleanup or diagnostics. These are not Docker daemon lifecycle
claims. No `continue-on-error` masks failures; required upload failure fails the job.

Retrieve **offline-verification-<run-id>-<attempt>-<sha>** from the workflow run's
Artifacts section. Retention is **seven days**, `if-no-files-found: error`, hidden
files excluded. Only the two named JSON files are selected, never entire report
folders, environment dumps, dependencies, generated code or unrelated logs. Reports
can include checkout paths, test names and assertion diagnostics: use fictional
fixtures only and review diagnostic changes. Validation is not a general secret
scrubber and cannot make malicious PR code trustworthy.

#### Publication prerequisite and hosted acceptance

The [restricted bundled-Effect acceptance](#targeted-dependency-security-remediation--checkpoint-1b2c2)
requires reviewed, trusted source revisions. An ordinary PR can execute proposed
code on a network-enabled runner even with read-only permissions and strict
dependency approvals. The developer verifies Actions access, visibility,
contributor permissions and approval settings before publication or execution.
Review the complete revision before any same-repository push, proposed PR run,
update or rerun. Review and approve the complete proposed revision before allowing
an outside contributor's workflow to execute. Fork-run approval applies to fork
events. See [GitHub's fork-run approval procedure](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/approve-runs-from-forks).

If these restrictions cannot be met, pause publication and execution pending a
new developer security decision. The **7 January 2027** review deadline and the
earlier reassessment triggers apply.


#### Local implementation verification — 9 December 2026

On `feat/ci-offline-verification` from `0c352ce`, the focused helper file passed
**37 tests** outside the sandbox. Full `npm run test:tooling` then passed **76 unit
and 17 integration tests (93 total)**, zero failures/cancellations/skips/TODOs;
native suite durations were 265.69 and 37.19 seconds. Nineteen added tests exercise
the actual CI adapter/validators with synthetic reports and isolated subprocess
fixtures; all previous tooling assertions remain. Both registry compiler commands
passed, and `test:offline` passed the unchanged **22 tests** across two files
(54.99 seconds). The current JSON report confirmed those totals. Counts record
this execution, not discovery limits or future runner performance.

A source-only temporary preflight fixture, without dependencies or development
`.env`, verified the actual checkout/toolchain/policy/Python subreaper checks
(final probe: exit 0, 3.78 seconds); reusing its run state failed (exit 1). It performed no
installation or database operation, and its temporary tree was removed. Adapter
CLI controls preserved an intentional test exit 17 while retaining valid failing
evidence; missing/malformed reports and stale identity exited 1 without advertising
validated evidence. Fixture processes/files use existing owned temporary cleanup.

The initial sandbox-focused attempt failed with only a file-wrapper diagnostic;
it is not a pass. The subsequent run outside the sandbox passed as reported above.
After correcting step-scoped npm-path export against GitHub's
[context availability rules](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability),
the affected helper file passed again (37/37, 7.96 seconds), and the final preflight
probe verified all three `GITHUB_ENV` exports. The full tooling run above preceded
this small preflight correction; unrelated integration suites were not repeated.
No assertions were weakened. Syntax/whitespace, documentation links and YAML
parse/structure checks passed; official action inputs and SHA pins were compared
to upstream metadata. `actionlint` was unavailable and was not installed, so these
checks are not a complete workflow semantic validation or a GitHub-hosted run.
Raw local logs/current report and preflight results are retained under ignored
`apps/registry-api/.vitest/ci-implementation/` and `.vitest/offline.json` in that
workspace. No fresh install, Docker acceptance, audit or hosted run was repeated.

### Hosted CI verification and acceptance — Checkpoints 1B.4 and 1B.5

The developer formally accepted the CI foundation and completed Checkpoint 1B.5
on 15 December 2026 after confirming the remaining operational requirements.
At that closure Phase A and Milestone 1 remained open, with Checkpoint 2's
offline guards and validation diagnostics next. Its later acceptance is recorded
under [Checkpoint 2 closure](#formal-checkpoint-2-acceptance-and-phase-a-closure).

This acceptance record covers the six reviewed executions from
9 December and the post-merge staging verification. All six reviewed runs used
attempt 1. The feature push ran on `refs/heads/feat/ci-offline-verification`.
The PR ran on `refs/pull/5/merge`. Controls R1–R4 were pushes to the same
temporary remote ref identified under evidence preservation below.

| Execution | GitHub run | Actual checkout | Observed result |
| --- | --- | --- | --- |
| Feature push (`push`) | [48296140253](https://github.com/palmarm/legal-registry-agent/actions/runs/48296140253) | `4239309c52a06af1916c1d9d2a55efde189e905b` | Success. 53 s job, 3.396 s registry command. Artifact `16281040492`. |
| PR #5 (`pull_request`) | [48299889366](https://github.com/palmarm/legal-registry-agent/actions/runs/48299889366) | `1dfa3f20f2520f8d8f5de227422f207bced832f1` | Success. 58 s job, 4.197 s registry command. Artifact `16283395409`. |
| R1 automatic cancellation (`push`) | [48314560898](https://github.com/palmarm/legal-registry-agent/actions/runs/48314560898) | `73fa9a1a30c76c3f6c973f3fd79a613ad077e605` | GitHub cancelled R1 when R2 queued in the same workflow/event/ref concurrency group, about 106 s into R1's 300 s readiness window. The cancellation annotation identifies the waiting request. Registry tests never started and no artifact was produced. |
| R2 intentional assertion failure (`push`) | [48314917798](https://github.com/palmarm/legal-registry-agent/actions/runs/48314917798) | `ab75d188e624fef1c11730213de009d7bb499e6b` | 22 original assertions passed and one fictional assertion failed across three files, with zero skipped. Exit 1 skipped tooling. The artifact recheck and upload succeeded while the job stayed failed. Artifact `16291473158` retains the original failing report. |
| R3 missing report (`push`) | [48315879336](https://github.com/palmarm/legal-registry-agent/actions/runs/48315879336) | `061fb5771ff605e36e8e22491755299e05b2f79f` | 22 tests passed and wrote a report, then the run-specific control deleted it immediately before the required-report read. The registry step failed validation with exit 1. No artifact recheck or upload ran. |
| R4 empty discovery (`push`) | [48316434228](https://github.com/palmarm/legal-registry-agent/actions/runs/48316434228) | `40f5653b871b962fdf419eb423fe7adb724cdba6` | Both compiler checks passed and the control recorded `inventory=[]`. The discovery guard failed before `test:offline`. No report or artifact was published. |

Both positive executions used standard hosted Ubuntu 24.04 image
`20261129.29.1`, runner `2.338.2`, Linux x64, Node `24.21.0`, npm `11.19.0`,
and Python `3.12.3` with working child subreaper support. The locked install ran
only Prisma's preinstall and the engines package's postinstall. The engine
checked-cache guard and fresh Prisma Client generation passed, followed by
both `tsc --noEmit` checks. The registry passed all 22 tests across
`development-config.test.ts` (15) and `infrastructure.test.ts` (7). Tooling
passed 76 unit and 17 integration tests. Neither suite skipped tests. No
development database configuration, credentials, connection, provisioning, or
migration was used. Engine acquisition evidence comes from the checked-cache
guard. The upstream checksum response was not independently retained.

PR #5 reported feature head `4239309c52a06af1916c1d9d2a55efde189e905b`. The
checkout log and artifact instead identify the synthetic merge commit listed
above. Its parents were staging `0c352cea02126dbb66e92d32de9681137bf0773b` and
the feature head, and its tree matched the feature tree. The independent review
found the hosted evidence technically satisfactory and found no actionable
patch defect. The four control diffs matched the prepared patches and changed
only the intended file in each case. Source diffs and logs support the R3/R4
rejection boundaries. The retained logs contain no inner exception traces for
those controls. Malformed-report and upload-failure handling were reviewed
through local guard evidence and workflow conditions. Hosted execution covered
the specific controls above.

#### Artifact integrity and staging integration

The three original hosted artifact ZIPs were retrieved within their seven-day
retention window. Each contained exactly `run.json` and `offline.json`.
Independent review recomputed the archive SHA-256 values against the GitHub API
digests and matched ZIP members to the retained extracted bytes. It also checked
report hashes, run identities, timestamps, discovered files, and assertion
counts. The positive original Windows downloads matched the retrieved ZIPs.
The preserved records include `report-integrity.json`, `REPORT_SHA256SUMS`,
`six-run-assessment.json`, `PR-merge-commit.json`, and the attempt-specific job
records and logs.

[PR #5](https://github.com/palmarm/legal-registry-agent/pull/5) merged into
`staging` at `0729adc335c6450bad63c86cf13b7c6d6e26c386` on 15 December 2026.
The integrated tree matches the reviewed feature and synthetic merge trees.
The developer confirmed all post-merge checks passed. GitHub records and job
`152516991184` corroborate that result for the
[`staging` push run 49537335270](https://github.com/palmarm/legal-registry-agent/actions/runs/49537335270),
attempt 1, whose checkout and report identify the staging merge revision.
The locked install, fresh Prisma Client generation, both compiler checks, 22
registry tests across the same two files, 76 unit and 17 integration tooling
tests, evidence recheck, and upload all succeeded. No tests were skipped.
The archived registry execution took 4.108 seconds.

The developer's retained Downloads ZIP
`offline-verification-49537335270-1-0729adc335c6450bad63c86cf13b7c6d6e26c386.zip`
contains exactly `run.json` and `offline.json`. The 1,998-byte archive SHA-256
`33013b2e1268d00a8ac69003079018a03d00599a58baa33b1dfbed6e765b498f` matches
the API and upload log for artifact `16879010501`. Both ZIP members passed the
archive CRC check. The computed report SHA-256
`42916c66e0ce209e532f54da8516836df520c7d8493efaeac6498c7be5b10bdd` matches
`run.json`, which records the run/attempt/SHA, matching suite inventory, exit 0,
and all 22 tests passing. This post-merge ZIP is separate from the earlier
preservation inventory.

#### Focused Docker regression review

The Dockerfile, lockfile, `/workspace` layout, runtime isolation and lifecycle
were preserved. The shared helper accepted explicit workspace roots while
keeping its Docker defaults, and the context overlay added three reviewed
entries. The review replayed a retained real Docker report through both
validators, which matched its hash and 22 passing tests. Both rejected stale,
empty and out-of-root variants. The existing generated client passed a
structural check, and hosted tooling covered mocked Docker context and lifecycle
behavior. The real-daemon record covers its historical revision. The focused
review did not include a fresh Docker build, daemon run, or Docker-side client
generation. See the [formal Docker record](#formal-docker-acceptance-and-closure--checkpoint-1b2c3).

#### Evidence preservation and cleanup

The primary worktree's ignored
`apps/registry-api/.vitest/hosted-ci-acceptance/2026-12-15/` holds both complete
trees, `hosted-assessment-2026-12-15/` and
`hosted-negative-controls-preparation/`. The preserved 272 files total
1,238,711 bytes. Independently computed source and destination SHA-256 values,
relative paths, counts and sizes agreed. The unchanged inventories and
`relocation-manifest.json` record the mapping and checks. Historical absolute
paths are indexed in that manifest. The copied evidence remains readable without
the disposable worktree. Raw archives, logs, reports and control fixtures are
kept outside source control.

The intended control branch was `test/ci-hosted-negative-controls`. The actual
destination
`refs/heads/test/ci-hosted-negative-controlsCONTROL_REF=refs/heads/test/ci-hosted-negative-controls`
was an unintended publication deviation. The developer confirmed on
15 December 2026 that this destination was outside the publication authorization.
Local Git shows the disposable
worktree and control branch removed. A live remote ref listing confirms both
control branch names are absent. The merged feature branch is also absent
locally and remotely. Local and remote `main` still point to `052aff3` and
`staging` to `0729adc`. The implementation remains in staging and none of the
control fixtures were integrated.

#### Hosted security and operations

Independent verification established that the repository was public and the
six jobs used the standard hosted runner. Their effective token permissions
were `Contents: read` and `Metadata: read`. Checkout did not persist credentials.
The reviewed workflow configured no project-secret injection, write permission,
OIDC or deployment, and the reviewed logs and selected evidence showed no
credential disclosure. The three pinned action commits matched the runner logs
and upstream action manifests. See the [workflow](../.github/workflows/ci.yml).

The successful jobs fit the 15-minute timeout. The three original uploaded
archives totaled 6,338 bytes and the workflow used no package-manager cache.
Standard hosted compute for public repositories is free under
[GitHub's Actions billing terms](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
The developer confirmed on 15 December 2026 that no outstanding GitHub storage,
billing or budget concerns affect current CI usage.

On 15 December 2026, the developer explicitly confirmed that the tightened
GitHub Actions security settings had been applied and verified and that the
developer is the only person with write and administrative repository access.
The developer also confirmed all remaining operational acceptance requirements.
These are developer-confirmed facts. Independent technical verification is
recorded above from source, run records and retained artifacts.

The repository restrictions were strengthened on 15 December, after the six
original executions. Their enforcement during those earlier runs remains
unconfirmed. The dated run records establish the workflow controls used by those
runs. The developer requires complete source revisions to be reviewed before
publication, workflow approval or rerun, including proposed PR revisions and
updates.

The developer confirmed on 15 December that the original feature push, PR #5,
and all four negative-control source revisions had been reviewed and authorized
before publication. This confirmation covers the source revisions listed
above. The malformed remote destination was unintended and outside that
authorization. The historical run metadata identifies the owner as the actor.
The developer reaffirmed the restricted dependency-risk acceptance under the
existing conditions through the unchanged 7 January 2027 review deadline.
See the
[dependency-risk decision](#targeted-dependency-security-remediation--checkpoint-1b2c2).

### Fresh-checkout generation assessment

The [Prisma config](../apps/registry-api/prisma.config.ts) immediately calls
[getDatabaseUrl](../apps/registry-api/src/config/database.ts), which always reads
root development `.env`. Setting `DATABASE_URL` cannot redirect that helper.
This behavior remains unchanged for the existing development commands.

**Checkpoint 1B.2A — implemented and formally execution-verified:**
[prisma.generate.config.ts](../apps/registry-api/prisma.generate.config.ts) provides
an independent schema-only configuration. The registry script invokes the installed
CLI as `prisma generate --config prisma.generate.config.ts --generator client --require-models`.
Installed Prisma `7.10.1` help confirms all arguments; its config types permit an
omitted datasource. The new configuration is included explicitly in
[test type-checking](../apps/registry-api/tsconfig.test.json). The schema, generator,
development configuration/helper, and migrations are unchanged. The
[setup guide](development-setup.md#prisma-validation-and-generation) owns usage and
the distinction between this explicit path and a universal CLI security boundary.

#### Historical Stage A execution evidence

Preliminary verification on 2026-12-04 used a temporary source snapshot of tracked
working-tree files plus the new config. Source hashes matched the implementation
under test. It contained no development `.env`, previous generated client, or old
test reports. Installed dependencies were copied into the snapshot, excluding
default generated-client/cache directories; all 14 dependency symlinks resolved
within it, including workspace links. No original source or generated-client path
was used as a dependency fallback.

The generation command ran with an explicit environment allowlist, fresh HOME,
cache and temporary directories, separate empty npm user/global config files, and
dependency lifecycle scripts disabled. No database/configuration variables,
`NODE_OPTIONS`, or `NODE_PATH` were inherited. No datasource URL or credentials
were supplied. Node `24.21.0`, npm `11.19.0`, and the existing installed Prisma
`7.10.1` toolchain were reused; this was not a clean dependency installation.

Generation exited zero and produced 17 TypeScript files. Inspection verified
freshly created `client.ts`, `browser.ts`, `enums.ts`, `models.ts`, and
`internal/class.ts`, all nine model
exports/files, and an embedded schema matching the source. Git's existing ignore
rule covers generated output. No generated client was imported, instantiated, or
connected. No engine download was reported; installed dependency assets were
reused. Temporary source, dependency copy, output, and caches were removed.

The initial verification harness stopped before Prisma ran because npm rejected
using `/dev/null` for both user and global config. Distinct empty temporary files
resolved that harness issue without changing project configuration.

Both existing type-check commands passed in the original checkout. The full offline
suite first recorded 10 passed, 12 failed, and 0 skipped under restricted child
output capture; that run was a failure. An unchanged rerun outside the sandbox
passed all 22 tests across the two files, with 0 failed/skipped, corroborated by
the newly written JSON report. Existing tests and assertions were preserved. No
permanent test was added: the isolated real-generation check supplies focused
verification, and the next Docker stage will automate the generation command.

**Unverified at completion of Checkpoint 1B.2A:** Fresh installation from the
lockfile, engine preparation from
that installation, generation/type checks/tests in a disposable container, and
hosted GitHub Actions execution. Networking was not disabled in this preliminary
check. The following Checkpoint 1B.2B section records the subsequent Docker
implementation and its own evidence. No Dockerfile, ignore file, container, or
workflow was created by Checkpoint 1B.2A. Keep roadmap acceptance items unchecked
until their complete requirements execute successfully.

### Disposable Docker verification — Checkpoint 1B.2B

The [verification Dockerfile](../Dockerfile.verify), conventional
[.dockerignore](../.dockerignore), [host helper](../scripts/verify-docker.mjs), and
[runtime helper](../scripts/verify-container.mjs) implement the verification
environment. This is separate from the development database Compose service and
from any future application deployment image. This Docker path does not execute
the separate GitHub Actions workflow.

**Base image selection:** The official `node:24.21.0-bookworm` tag was resolved
with `docker buildx imagetools inspect`. Its multi-platform OCI index is
`sha256:3d27e5c11e5786e309ec3e03f93ae536eb36e6e5eb3714d5eb3300a36157add0`.
The Dockerfile pins the Linux amd64 image manifest:
`sha256:9af606de2e947cfb3f276633b7c5130c4cd22365aa10f5a647b7675d5cfce0c0`.
These are different objects; this verification image intentionally targets x64.
Registry annotations identify the [official source revision](https://github.com/nodejs/docker-node/blob/93a7bafc324a85ac1ee461604cff87cffacb6d7a/24/bookworm/Dockerfile).

A disposable non-root base-image probe, with networking disabled and no mounts,
confirmed Node `24.21.0`, bundled npm `11.19.0`, UID `1000`, and the presence of
Debian's `libc6`, `libssl3`, `libstdc++6`, and `zlib1g`. No npm replacement or
system-package installation is needed; the build fails if exact versions differ.
This establishes provenance and observed compatibility, not an image vulnerability
assessment or an absolute supply-chain guarantee.

**Build responsibilities:** The `dependencies` stage copies the root lockfile,
root/workspace manifests, `.nvmrc`, the reviewed root `.npmrc`, and the runtime
helper and the source manifest. As the existing `node` user it runs the helper's
`--workspaces` gate (including the effective-policy check), then
exactly `npm ci --include=dev --include=optional`. Native strict approval permits
only reviewed dependency versions. Foreground lifecycle logging records hook
output; it does not relax approval. No host dependencies, broad script enablement,
manual lifecycle execution, or build-time client generation is used.

The helper's `--assets` check verifies the installed engine and package versions
against the unchanged lockfile, Linux x64/glibc/OpenSSL 3 compatibility, a nonempty
ELF executable, executable permissions, and its reported locked revision. It
compares installed/cache binary hashes with the checksum retained by Prisma's
checked download and requires the compressed checksum evidence too. No checksum
or engine-revision override is accepted. These are Prisma-provided checked-download
records, not an independently acquired checksum response. No repeated network
request is needed. A hook's successful exit alone is insufficient because its
downloader can suppress errors. The cache layout check is tied to the locked
Prisma version and must be reassessed on upgrades.

Build evidence is saved as `verification-assets.json`. Installation, engine checks,
and removal of `/home/node/.npm` occur in one `RUN` layer, so the populated npm
cache is not exported in an earlier dependency layer and merely hidden later.
The Prisma checked-download cache under `/home/node/.cache/prisma` is retained.
The final stage preserves dependencies/evidence and adds reviewed source. Runtime rechecks effective policy and engine identity,
compares the lockfile hash, and links the build evidence to `run.json` by SHA-256.
All work/evidence directories remain writable by UID/GID `1000:1000`.

**Controlled context:** The host helper reads exact baseline revision blobs from
Git and overlays only the Dockerfile, ignore file, two verification helpers,
root manifest/policy, README, these two operational documents, and the explicitly
listed root tooling tests/fixtures. It rejects
other tracked modifications. Unrelated
untracked and ignored files are never copied. Source hashes and the baseline/overlay
inventory are retained in `source-manifest.json`; a matching manifest travels in
the image and is checked before generation. The ignore file additionally excludes
Git metadata, environment/secrets, host dependencies, generated clients, reports,
outputs and caches, while retaining root `.env.example`, documentation and fixtures.
The allowlist is deliberately scoped: review it when another implementation step
requires new uncommitted inputs. Root `.npmrc` is now tracked in `614e711` and
included in the integrated baseline. Before that commit it was an explicitly
authorized untracked input, never obtained from a blanket untracked-file copy.
Its exact content must be `strict-allow-scripts=true` followed by a newline. The
host helper rejects other content without printing it. The ignore file makes a
root-only exception for that policy while other `.npmrc` files remain excluded.
Source hashes cover `.npmrc` and `package.json`. Preserve the committed non-secret
policy; host npm configuration/tokens remain excluded.
No live repository directory is mounted. Before reading each overlay, the host
rejects symlinks and unexpected types at every component below the canonical
repository root. Canonical containment uses path components rather than a string
prefix, so a sibling with a similar name is outside the root. These checks are
not atomic against a concurrent malicious writer between validation and reading;
keep reviewed inputs unchanged during snapshot preparation.

The complete snapshot establishes workspace inventory before the dependency stage
exists. `npm pkg get name --workspaces --json` resolves names with separate empty
temporary user/global configuration files. The helper checks unique names and
explicit declared paths against hashed snapshot manifests. The source manifest
carries that inventory; the pre-install gate checks root/lock/workspace bytes and
npm resolution again in the dependency stage. Missing, altered, duplicate, or
unexpected inputs fail before `npm ci`. Current literal workspace paths are
supported; glob/ambiguous declarations fail closed pending review. A new workspace
requires an explicit Dockerfile manifest copy as well as its reviewed declaration;
otherwise the install gate fails. No custom workspace glob resolver is used.

Run the preliminary build/runtime verification from the repository root:

```bash
node scripts/verify-docker.mjs
```

The helper's initial acceptance build uses `docker build --pull --no-cache
--platform linux/amd64` with an explicit temporary Dockerfile and context. This
prevents dependency-layer reuse; downloaded base layers and Docker's build cache
may still remain in the daemon. Host Docker configuration is isolated in a temporary
directory; only the Buildx executable can be linked for plugin discovery. No host
registry credentials, npm configuration, proxy configuration, home content, or
database settings are forwarded to the build or runtime.

**Runtime:** A UUID identifies the owned image tag/container and evidence. Creation
uses `--network none --user 1000:1000 --cap-drop ALL
--security-opt no-new-privileges:true --init --pids-limit 256`, with no privileged
mode, ports, mounts, host network, socket, or database volume. Only non-secret run
identity/source hash variables are supplied. The host verifies actual container
settings before starting it. Runtime preflight checks identity/toolchain, loopback-only
interfaces, source hashes, and absence of development settings, old generated
output, and reports. It then runs the existing generation, application type-check,
test type-check, and offline test scripts in that order.

After generation, the runtime checks fresh entry points, model exports/files
derived from the schema, and the embedded schema without importing/instantiating
a database client. After type checks and before tests, it runs the installed
`vitest list --config vitest.config.ts --filesOnly --json` in the registry workspace.
This uses the same config and scope as `test:offline`; a changed script or named
Vitest project requires review rather than silently mismatching discovery. The
nonempty unique file inventory and discovery time are saved in `run.json`,
independently of test results. Discovery does not evaluate test modules.

The report must contain exactly those normalized suite-file paths, with no missing,
unexpected, or duplicate files. It validates file statuses, assertion statuses/counts,
nonnegative aggregate totals, suite-total partitions, freshness, and failure
consistency. Vitest 5.1.2 counts file tasks and nested `describe` tasks in suite
totals: the two current files produce four suites, not two. Assertion ancestry
provides a lower bound, not an exact reconstruction of empty or duplicate-named
`describe` blocks. Suite aggregate partitions must still agree, and a failed file
cannot be hidden by aggregate success. Valid failing reports remain failure evidence.

The current acceptance baseline is 22 tests in two files; genuine additions are
accepted through discovery without fixed maximum counts. This is file-level
completeness, not independent test-case collection: a report that consistently
omits cases within a present file may escape detection. Case-level discovery would
require collecting/evaluating modules a second time and additional identity handling
for parameterized/duplicate names. Reassess that cost if stronger case completeness
is required. Empty execution, skips/todos, malformed/stale reports, failed suites
or assertions, and nonzero commands cannot produce successful verification.

**Evidence and cleanup:** Every reached step updates `/evidence/run.json`; later
steps remain `not_run` after an earlier failure. The host captures the stopped
container's actual exit code, copies available build/runtime metadata and the current
offline JSON, checks run/source identity, timestamps and asset/report SHA-256, and
reuses the same report validator. Valid failed reports are retained as failures;
missing required evidence also fails. Logs and extracted evidence are stored only
under ignored `apps/registry-api/.vitest/docker/<run-id>/`. No substitute passing
report is generated. Errors are stage descriptions, not configuration dumps.

Cleanup checks run labels before removing the owned container and unique image
tag, and removes the owned temporary context/configuration. Failures remain nonzero
and cleanup errors do not replace an earlier nonzero verification result. Build and
runtime logs use Node's `finished` stream monitoring: open/write/finalization errors
fail the operation, terminate it if active, and reach cleanup. Successful child
exit alone is insufficient until required logging finishes. Primary failure kind
and secondary operation errors are retained without dumping configuration.

Each Linux/WSL CLI command owns a detached process group. Command failure,
timeout, cancellation, logging or process errors request SIGTERM. If it returns
`ESRCH`, group termination is complete and bounded stream handling continues.
Otherwise the supervisor allows five seconds, then sends SIGKILL to the owned
group. Once termination begins, settlement additionally waits for group
escalation: direct-child exit and completed logs do not prove that a silent
same-group descendant has stopped. The grace timer survives that ordinary
completion and sends SIGKILL to the group created by the helper's detached spawn,
even when its direct child is absent. Only that spawn's positive PID identifies
the signal target; no caller-supplied group or unrelated process tree is targeted.
When the initial signal found the group, the grace period still applies if its
members exit gracefully. Normal successful commands do not wait for termination
timers. After group termination, completed child/log handling can settle
immediately; otherwise a further two-second bound destroys held pipes/log streams
and settles the operation. Process exit with unfinished streams also has a
two-second completion deadline before termination begins; waiting solely for group
escalation does not create a spurious stream-completion failure. Normal build/runtime deadlines remain 15/10
minutes. Cancellation is exit 130; timeout is 124; command failure retains its
nonzero code. Evidence/setup and logging failures are identified separately.
Cleanup commands use independent 30-second deadlines, two seconds of graceful
termination, and one second of final drainage. Container/image cleanup are attempted
independently, with ownership checks, even if one fails. Killing a CLI process is
not proof that daemon-managed builds/containers stopped: explicit owned-resource
cleanup remains necessary. A daemon build can finish after a failed cleanup check
and create a late image; inspect run labels manually when daemon state is uncertain. SIGINT/SIGTERM reach this path; hard kills, daemon
outages, escaped subprocess groups, or host crashes can leave
owned resources requiring label-based manual inspection. No broad prune operation
is used. Base layers and shared build cache are deliberately not pruned. Container
isolation shares the host kernel and is not an absolute security boundary.

**Acceptance boundary:** [Formal Stage C](#formal-docker-acceptance-and-closure--checkpoint-1b2c3)
verified the committed revision from its controlled context, fresh build/runtime,
current evidence/security settings and actual failure, cancellation, missing-report
and cleanup paths. Historical smoke snapshots and mocked tests remain separate
evidence. The [hosted CI record](#hosted-ci-verification-and-acceptance--checkpoints-1b4-and-1b5)
covers the GitHub Actions execution. M1 database acceptance remains pending.

### Historical Stage B execution and correction evidence

The records below describe their specific implementation snapshots, not formal
acceptance of the final integrated source. Failures remain failures and not-run
stages remain not run. The [current acceptance boundary](#disposable-docker-verification--checkpoint-1b2b)
preserves the required safeguards; subsequent formal closure is recorded separately
above. Pending requirements in these historical narratives describe their checkpoint
at the time, not the current Stage C status.

#### Initial implementation and smoke attempts

**Focused implementation evidence:** Both helper syntax checks and existing local
type checks passed. Eight synthetic report checks covered the 22-case baseline,
growth beyond that count, failed assertions, stale/incomplete/inconsistent reports,
skipped cases, and malformed input. Seven mocked Docker CLI lifecycle scenarios
covered success, failed-test evidence retention, generation failure with tests not
run, missing/malformed reports, cleanup failure, and build failure with later work
explicitly not run. Mock artifacts were removed;
these checks did not call a Docker daemon or replace the existing 22 tests.

The first real smoke attempt (`f3a48cb0-2e82-487e-b2e0-2f92710fce41`) installed
dependencies successfully but was interrupted during image export after a
322-second recursive ownership step. It returned `130`; no verification container
or final image tag was created, and its temporary context was removed. The final
Dockerfile instead installs as `node` and assigns ownership while copying files,
avoiding the recursive dependency ownership rewrite.

The revised real smoke attempt (`c6752512-3ea2-4ebc-a345-648d3d351126`) built
successfully with `--pull --no-cache`, installing 290 packages and auditing 293.
The revised cache-removal step took approximately 4 seconds. Its baseline was
`dd460383187cc18a14a154f47f7085eaade4c784`, with 36 hashed source inputs and source
manifest SHA-256
`5b813575ca3350ea917eabb3d92087953d8dc76447ad1fb0b4ef3408ca751a5a`.
That manifest identifies the exact then-current overlay, not later documentation
edits or the subsequent host metadata refinement for failed builds.

Actual container inspection confirmed UID/GID `1000:1000`, network `none`, all
capabilities dropped, `no-new-privileges:true`, no privileged execution, and no
mounts. Runtime preflight confirmed Node `24.21.0`, npm `11.19.0`, UID `1000`,
source integrity, and absence of development configuration, old generated output,
and old reports. Generation then failed with exit `1`: Prisma attempted to fetch
`debian-openssl-3.0.x/schema-engine.gz.sha256` for engine revision
`d1b3f377ca835d73fd50954a5e22128b9ebdd6b8` from `binaries.prisma.sh` and received
`EAI_AGAIN` with networking disabled. This is missing engine-asset acquisition,
not a PostgreSQL connection or a request for database credentials.

Generated-artifact verification, both container type checks, and all 22 offline
tests were **not run**. No offline JSON report was created or substituted. The
host retained current build/runtime logs, source manifest, `run.json`, and
`host.json`, extracted the generation failure successfully, and returned `1`.
Its owned container, unique image tag, and temporary context were removed. The
base image and shared build cache were retained. Local type checks passed using
the existing installed dependencies/generated client; they do not establish
container compatibility after generation.

**Superseded proposal:** Direct invocation of the engine postinstall hook was
proposed after the blanket-suppression failure, but was never adopted. Native npm
strict approval replaces that proposal. Do not invoke hooks manually, bypass
checksums, or enable runtime networking to hide missing assets.

#### Native-policy experiments and adoption

**Controlled native-policy evidence:** Five isolated synthetic cases verified
unreviewed rejection, approved execution, version-mismatch rejection, denial
precedence, and suppression behavior. Only the approved fixture's three hooks
executed; unreviewed/version-mismatch cases returned `1` before any hook ran.
Two fresh no-cache candidate installs (`bd7c7682-c3a8-4475-a5df-d3a6907dbf11` and
`c608928a-514e-4207-b3aa-97ec6c5bb348`) each installed 290 packages and audited 293.
Only Prisma's reviewed preinstall and engine postinstall executed. Those overall
builds failed respectively on the temporary checker's unwritable evidence path
and a follow-up checksum-fetch timeout; installation success did not turn those
failures into passing builds.

The bounded follow-up (`1752a52f-e7f3-43a4-8ebe-9d433034f663`) reused a completed
strict-install layer and verified the retained checked-download checksum evidence.
It confirmed a 23,516,472-byte engine with mode `0755`, revision
`d1b3f377ca835d73fd50954a5e22128b9ebdd6b8`, and SHA-256
`7116e00278a793ee13db6f0a732c1aaec10f795a37bc02e3a7df3b06b2f1311f`.
Before runtime there was no development configuration or generated application
client. With networking disabled and the existing security settings, generation,
nine-model artifact checks, both type checks and all **22 offline tests across two
files** passed (0 failed, 0 skipped). Current JSON/identity/freshness checks and
extraction passed, exit status was `0`, and owned container/image/temporary resources
were removed. Evidence remains locally under ignored
`apps/registry-api/.vitest/lifecycle-policy/<run-id>/`. This is controlled candidate
evidence, not formal Stage C acceptance or hosted CI evidence.

**Permanent policy adoption:** Root `.npmrc` and manifest approvals now implement
the [approved installation procedure](development-setup.md#prerequisites-and-dependencies).
Changing only approval metadata needs no dependency resolution change: the lockfile
remains unchanged. The helper's policy/asset modes reuse native npm enforcement;
no custom hook executor, direct Prisma lifecycle command, or private npm policy
API is introduced. Formal Stage C must still repeat a complete successful uncached
run of the reviewed implementation and exercise actual failure/cancellation,
missing-report and cleanup paths. Roadmap completion remains unchanged.

The permanent-policy smoke run (`45467f9a-1702-4ae6-b220-d041d3549285`) used
`node scripts/verify-docker.mjs`, Docker `29.8.2`, and a 37-input controlled
snapshot with source-manifest SHA-256
`0251acb690e34ad3277ccd2f0e56ebf4450871ba6c41aee251125a54a97a5745`.
Its `--pull --no-cache` build performed a fresh locked install; the dependency
layer was not reused. Effective policy passed before installation; foreground
logs recorded the approved hooks. Package/platform/engine, executable permissions,
revision, retained checksum evidence and absence of generated output checks passed.
Runtime policy/asset checks, network-disabled generation, all nine model artifacts,
both compiler checks and **22 offline tests across two files** passed (0 failed,
0 skipped). Current `assets.json`, `run.json` and `offline.json` were extracted
with identity/freshness/hash checks. Container and host exit codes were `0`;
owned container, image tag and temporary context were removed. Logs and evidence
remain under ignored `apps/registry-api/.vitest/docker/<run-id>/`. Later edits
recording this result and refining documentation do not change the tested policy
or executable helpers. This smoke run is preliminary evidence, not formal Stage C.
Root helper syntax checks, both local compiler checks, controlled-context checks
and documentation checks also passed. A sandbox-local policy check could not
establish the toolchain; the same command passed outside the sandbox and in Docker.

**Historical lifecycle regression proposal:** Before permanent tooling coverage,
the proposed candidate was one future offline file with five cases for
unreviewed rejection, approved execution, version mismatch, denial precedence,
and policy-override rejection. Temporary probes established that synthetic tarballs
seeded into an isolated npm cache, a fixed fixture lockfile and `npm ci --offline`
exercise exact-version behavior without an HTTP registry or private npm APIs.
All five groups passed; the override group covered four overrides and a valid
control. Measured wall time was 101.5 seconds, including 34.9 seconds for cache
preparation, while a Docker install was also running. This is an observed host
cost, not a prediction for CI. A permanent implementation could share one minimal
hook fixture across policy variants rather than retain the probe's three packages.
Cache/fixture upkeep and npm-specific assertions remain maintenance costs. The
existing policy check supplies override detection. Scope, timing on an otherwise
idle Linux runner, setup timeouts and the choice to add this cost to the default
offline suite required review before expansion. The approved implementation now
shares one package fixture in the separate [tooling integration suite](#tooling-regression-tests);
the registry offline suite remains unchanged.

#### Dependency-security evidence

Fresh installation reported 3 high and 1 critical npm vulnerability. A read-only
audit of the unchanged lockfile also returned those four findings (exit `1`); the
critical package is transitive `cross-spawn`, with Windows-related advisories
[GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) and
[GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh).
This differs from the historical 3-high report; no dependencies changed and no
fix or vulnerability exception was applied. Reachability and remediation require
separate review before selecting CI audit policy. Functional verification is not
a clean dependency-security result. The audit JSON is retained beside the first
attempt's logs, separately from test evidence.

#### Independent review correction probes

The initial correction probe run passed 34 of 39 scenarios. Five failures exposed
npm refusing the same `/dev/null` file for both user/global configuration; separate
empty temporary files corrected that implementation error. The rerun passed
**39/39**, with no skipped probes, outside the restricted sandbox on Linux/WSL.
Results are retained under ignored
`apps/registry-api/.vitest/corrections/11ea6553-a31e-48d2-bd41-72df84dc31f1/results.json`.
A subsequent expanded run passed **42/42** with no skips, including the actual host
helper's mocked log-open and user-cancellation cleanup paths, plus bounded unfinished
log finalization. Its record is
`apps/registry-api/.vitest/corrections/68ddaca2-7d6b-4bb1-b1f6-0103528ed372/results.json`.
Separate isolated original-code probes reproduced the ancestor containment bypass,
failed-file report acceptance, and unhandled log-open failure; results are retained
beside that record. They used fictional external files and a mocked Docker command.
The correction probes cover contained/symlink/ancestor/sibling paths and actual
snapshot rejection;
npm workspace growth, omissions and altered manifests; real-format and synthetic
report consistency; stream open/write/finalization failures; process errors,
timeout, cancellation, ignored SIGTERM, descendant-held pipes; and a mocked Docker
cleanup failure preserving the original exit. All temporary fixture resources were
removed. These are targeted host/synthetic probes, not permanent suite additions
or evidence of actual Docker failure handling. The original 22 tests are unchanged.

The final host correction also releases an unresponsive child handle after the
hard deadline. Its 42-probe rerun passed **42/42**, no skips, recorded at
`apps/registry-api/.vitest/corrections/5b7e3c42-fe95-4fa0-b5b9-7d72d00f2e29/results.json`.
One intermediate rerun recorded 41 passes and one failure at an outer 20-second
mock-test deadline during concurrent Docker work. That probe did not distinguish
setup from cancellation time, so contention is not an established root cause.
The refined probe separately bounds setup and post-signal completion; the passing
run measured 2.895 seconds of setup and 5.697 seconds from signal through cleanup.
Production timeouts/grace periods were unchanged. No owned mock process remained.

A corrected Docker smoke run, `1f98b146-af9f-4d23-9bb4-090f6b506547`, passed on
Docker `29.8.2`. It used the pinned Node/npm image and `--pull --no-cache`, verified
both workspace manifests before fresh installation, ran only approved hooks,
validated the locked engine, then generated with networking disabled as UID 1000.
Both compiler checks and **22/22 offline tests** passed (two files, no skips).
The independently discovered inventory, report/asset hashes, extraction, and
container exit `0` were verified; owned container, image tag and temporary context
were removed. Evidence remains under ignored
`apps/registry-api/.vitest/docker/1f98b146-af9f-4d23-9bb4-090f6b506547/`.

A separate inspection of that owned image's actual Docker export examined all
17 layers: **zero `/home/node/.npm` entries**, three retained Prisma cache/checksum
files, and the required engine executable. The temporary export archive was
removed. No comparable image-size/export benchmark is claimed. Fresh installation
still reported three high and one critical vulnerability; policy, versions and
resolutions were unchanged.

Smoke source-manifest SHA-256 was
`778540a0f37747b188114d2b3cc091d9f84ffb7cc9aa5168cc01cbeca8788a58`.
Later host-helper termination corrections and testing-document updates postdate
that snapshot. Those changes are covered by targeted synthetic probes, not that
Docker execution. An exact final-snapshot run and actual Docker
failure/cancellation/cleanup scenarios remain formal Stage C requirements. No
permanent regression suite, CI workflow, or roadmap completion was introduced at
that correction checkpoint. Permanent tooling coverage is described above.

The subsequent process-group escalation correction is recorded under ignored
`apps/registry-api/.vitest/corrections/7e1e76ad-2377-404b-a4f5-ddb43b82c1af/`.
The exact before-fix reproducer settled 12 ms after SIGTERM and left a silent,
SIGTERM-ignoring descendant alive beyond its 300 ms grace plus 250 ms drain window.
After the fix, direct-child/log completion no longer cancelled escalation: timeout,
cancellation and logging probes sent SIGKILL at 300–301 ms and preserved their
primary failure kinds. Independent Linux process-state/exit-status observations
confirmed termination; a probe-only subreaper reaped every orphan, including zombies.
All six final process scenarios passed, including graceful group exit, held pipes
and normal success without a grace delay. The unchanged 42 correction probes also
passed again (`88a5b9ba-3b50-4c94-9e6b-6f02d0798339`). Initial readiness guards failed
before the synthetic scenarios could complete; final runs used a larger controlled
startup window with the same short escalation deadlines. Production defaults remain
five seconds plus two seconds. This is synthetic-process/mocked-Docker evidence;
no new Docker execution or formal Stage C acceptance was performed.

### Initial workflow acceptance and evidence

After reproducible installation and assessed client generation, run the existing
application/test type checks and offline test command from the local commands
section. Checkpoint 2 later adds its guard/validation tests to that same workflow.
No provisioning, database connection, or migration belongs to the initial job.

Retain current-run machine-readable JSON reports, including failing test runs,
under reviewed artifact paths and retention limits. Missing expected tests,
assertion errors, type errors, install/generation errors, or required artifact
failures must produce failed verification. Failed setup may prevent a report
from existing; identify that failure rather than uploading stale output or
claiming skipped tests passed. Verify actual push/PR success and controlled
failure paths, recording commands, files, counts, versions, artifacts, and limits.

When repository visibility, runner selection or artifact policy changes, review
Actions availability, compute/storage limits, timeout and retention against
the new conditions. CI covers verification.

## Checkpoint 2 — Accepted test-target contract

Use the [approved Zod strategy](architecture.md#runtime-validation-and-schema-ownership)
for structural runtime validation, with explicit custom invariant/security
checks. This supersedes the manually implemented structural-validation proposal;
the safety architecture remains unchanged. The contract belongs inside registry
testing infrastructure, not a future shared application-contract package.

Checkpoint 2A assessed the baseline at `d8f06a8`. Checkpoint 2C declares exact
`zod: 4.6.7` as a registry-api development dependency. That version was already
installed and locked transitively through MCP core/server `2.4.0`, whose
`^4.2.0` requirement it satisfies. It is MIT licensed, has ESM exports, no
runtime dependencies and no install lifecycle hooks. Node `24.21.0`, npm
`11.19.0`, strict TypeScript `7.0.2` and NodeNext remain the baseline. The
workspace installation changes only its manifest and lockfile declaration.
Existing lifecycle approvals, dependency remediation, scoped Effect override
and the restricted Prisma risk decision retain their conditions and
**7 January 2027** review deadline.

The contract and offline tests must preserve these requirements:

| Policy | Required planned validation/evidence |
| --- | --- |
| UUID v4 run identity | Require exactly 32 compact lowercase hexadecimal characters, with UUID version 4 and variant bits. Reject hyphens, uppercase and other representations without normalization. |
| Exact database and role names | Derive and compare exact run-specific names against independently supplied expected run context. Reject development/system identities and inconsistent or unexpected fields. An input cannot serve as its own independent ownership evidence. |
| Separate roles | Preserve controller/bootstrap separation, a migration owner, and a restricted non-owner test runner. Keep administrative credentials out of test workers. Offline checks establish declared identity consistency, not actual grants. |
| Structured connections | Require explicit host, port, database, role, and credential fields with no fallback to development `.env`, `DATABASE_URL`, ambient `PG*`, or driver defaults. No implicit coercion of security-sensitive values. |
| Network policy | Require exact host `127.0.0.1` and a numeric integer port from 1 through 65535. Reject ports 5432, 5433 and 5434. This contract has no configurable reservation extension. |
| Immutable validated configuration | Infer types from schemas where appropriate and preserve runtime immutability, including nested connection settings. Readonly types or a parsing clone alone must not permit post-validation target mutation. |
| Validation before execution | Keep a minimal boundary that validates before invoking a side-effecting action. Test valid controls and missing, malformed, unsafe, conflicting, and boundary inputs with fake actions; reject before provisioning/migration calls. |
| Secret-safe errors | Return allowlisted error identifiers/field descriptions. Never expose raw Zod errors, rejected inputs, credentials, full URLs, or nested secret-bearing causes in logs/reports. Test with fictional sentinels. |

### Offline guard implementation — Checkpoint 2C

The test-owned [validator](../apps/registry-api/test/helpers/database-target.ts)
exports `validateDatabaseTarget(input: unknown, expected: unknown)` and
`withValidatedDatabaseTarget(input, expected, action)`. The candidate has
`runId`, `host`, `port`, `database`, `migrationRole` and `testRole`.
Each role has `username` and `password`. Expected context has only `runId`,
`host` and `port`. Strict Zod schemas validate every object level and both
inputs at runtime. Expected context is copied, validated and frozen before
candidate access. The returned target and both role objects are separate
copies frozen at runtime, with readonly types inferred from the schemas.

Expected context, candidate target and both nested roles must be plain data
records whose prototype is `Object.prototype` or null. Every supplied property
must be an own, enumerable, string-keyed data property permitted by that object's
strict schema. Required fields must be own data. Non-enumerable and symbol-keyed
properties, accessors, custom prototypes, class instances and unsupported object
types are rejected.

The descriptor boundary uses `Reflect.ownKeys()`, prototype inspection and own
property descriptors to copy data without invoking getters or setters. Zod sees
only those inspected snapshots. Nested roles are inspected from the root snapshot
without re-reading input properties. Inspection failures use the existing invalid
expected-context or invalid-target diagnostic.

This API supports ordinary data records. JavaScript reflection can invoke proxy
traps, and proxy identity cannot be universally detected through this boundary.
It does not provide safe execution of hostile proxies or arbitrary executable
JavaScript objects. The caller retains responsibility for supplying supported
records and establishing trusted-context provenance.

The approved full identifiers are `legal_registry_test_<runId>` for the database,
`legal_registry_owner_<runId>` for the migration owner, and
`legal_registry_runner_<runId>` for the restricted runner. Compare each complete
identifier derived from the expected run ID. Passwords must be strings containing
at least one non-whitespace character and no NUL. Accepted whitespace, punctuation
and Unicode are preserved exactly. No coercion, defaults, trimming, case conversion
or arbitrary password-length limit is applied.

The controller must supply the expected identity and endpoint independently of
the candidate. A schema cannot establish that provenance. The module reads no
environment or files and constructs no client. Bootstrap/admin credentials stay
outside this target. Future database actions must consume the validated target
through the execution boundary using explicit connection fields, avoiding ambient
driver defaults. Port allocation, live ownership/session checks and role grants
remain Phase B work.

Validation errors expose only `DatabaseTargetValidationError`, a stable `code`,
and a fixed message. The diagnostic precedence is expected structure, expected
reserved port, candidate structure, candidate reserved port, context agreement,
then full resource names.

| Code | Fixed message |
| --- | --- |
| `INVALID_EXPECTED_CONTEXT` | Expected database context is invalid. |
| `INVALID_DATABASE_TARGET` | Database target configuration is invalid. |
| `RESERVED_PORT` | Database target port is reserved. |
| `TARGET_CONTEXT_MISMATCH` | Database target does not match the expected context. |
| `INVALID_RESOURCE_NAME` | Database resource names are invalid. |

Raw Zod issues, arbitrary input keys/values and input-access exceptions stay inside
the parser boundary. Public errors carry no secret-bearing cause. The action runs
after all validation, outside its error handler. Its result, promise, synchronous
exception or asynchronous rejection passes through. The module emits no console
diagnostics and introduces no live connection diagnostics.

The [offline tests](../apps/registry-api/test/offline/database-target.test.ts) cover
valid endpoints and UUID variants, rejected identities/endpoints/names/credentials,
unknown properties and redirection fields, conflicting ambient settings, immutable
copies, expected-context snapshot order, and action result/failure propagation.
Each invalid-input probe uses a fake action and asserts zero calls, fixed error
categories, withheld causes/issues, no sentinel disclosure and no console output.
Valid actions assert exactly one call. No PostgreSQL operation is involved.

The unchanged CI workflow discovers the new offline file alongside the original
two, runs both compiler checks, and validates the current JSON inventory and
counts. The subsequent [formal acceptance](#formal-checkpoint-2-acceptance-and-phase-a-closure)
records independent re-review and hosted verification of these changes.

#### Local verification — 16 December 2026

On `feat/database-safety-guards` from `d8f06a8`, both registry compiler
commands passed. The offline suite outside the sandbox passed **109 tests across
three files**, with zero failed/skipped/TODO tests. The original 22 assertions
remain passing in `development-config.test.ts` (15) and
`infrastructure.test.ts` (7). The new guard file passed **87 tests**. The full
run took 15.01 seconds. Its preserved raw report is
`apps/registry-api/.vitest/database-safety-guards/passing-offline.json`.

The initial sandbox attempt passed the then-current 81 guard tests, but failed
12 original subprocess-output assertions, recording 91 passed and 12 failed.
Those assertions received empty captured output. The failed report is retained
under `.vitest/database-safety-guards/initial-sandbox-offline.json`. The next
execution was requested outside the sandbox after adding six guard cases and
passed as recorded above. Empty output is an observed symptom. The retained JSON
alone establishes neither its root cause nor the execution permission mode. The
original tests were preserved. The initial offline dependency install also failed
with `ENOTCACHED`; the authorized network-enabled workspace installation then
succeeded. No fresh client generation was necessary.

At completion of 2C these were local execution results, with review and hosted
verification still pending. The later correction and closure are recorded below.

#### Object-property correction — Checkpoint 2D

Independent review demonstrated that strict Zod parsing accepted unexpected hidden
and symbol-keyed properties while discarding them from output. Descriptor
inspection now enforces the supported data-record model before strict parsing.
The 24 added regression cases cover all four object levels, hidden and symbol
properties, getters/setters with zero invocation counters, custom prototypes,
inherited required data, class instances, unsupported built-ins, controlled
inspection failures, and positive ordinary/null-prototype records.

All 109 existing test cases are retained. One previous accessor-based context
mutation fixture now expects `INVALID_DATABASE_TARGET` and checks that expected
context remains unchanged, because accessors are rejected before invocation.
Rejection probes continue to assert zero fake action calls, no console output,
and withheld secret sentinels and arbitrary unexpected property names. The proxy
exception probe verifies controlled error handling for that specific trap.

Both registry compiler checks passed after the correction. Focused execution
passed **111 guard tests**, retaining the previous 87 cases plus 24 regressions.
The subsequent single complete offline run passed **133 tests across three
files** in 18.52 seconds, with zero failed/skipped/TODO tests. The original
22 tests passed in their original files (15 development configuration and seven
infrastructure tests). No subprocess-output capture failure recurred in this run.
The full run was requested with escalated execution through the command tool.

Reports under ignored `apps/registry-api/.vitest/database-safety-guards/`
include `2d-focused.json`, `2d-full-offline.json` and the preserved
`pre-2d-offline.json`. Earlier `passing-offline.json` and
`initial-sandbox-offline.json` remain retained. These are local execution
results from before the independent re-review and hosted verification below.

### Formal Checkpoint 2 acceptance and Phase A closure

**Accepted on 16 December 2026.** Implementation
`ebe43349982f5f86c537875c8f27257c86b447da` integrated through
[PR #7](https://github.com/palmarm/legal-registry-agent/pull/7) into staging
`3bcc0affa861d7049d693a6992a6183b73186670`. The implementation, PR synthetic
merge and integrated staging revision have the same tree,
`10e9953ff307b6befc746cd9ba530bf2b219c941`.

Acceptance covers exact registry-api development dependency Zod `4.6.7`,
component-owned strict schemas and custom safety checks, independently supplied
expected context, approved full resource names, exact loopback/protected-port
policy, validated unnormalized credentials, immutable copies and validation before
action execution. The existing five fixed diagnostic categories, normal action
results/failures and development database behavior are preserved. The supported
data-record model and hostile-proxy limitation above remain part of the contract.

The initial independent review found P2, unexpected hidden/symbol properties
accepted by strict parsing. Descriptor snapshots corrected the finding. The
focused independent re-review verified rejection of both kinds of extra property,
zero action calls and secret-safe diagnostics, and independently passed both
compiler checks. It found the implementation satisfactory and ready for
developer-approved publication. The reviewer inspected retained full-suite
results and did not independently rerun the complete suite.

Local reports establish the progression from the initial 87 guard cases and
22 original registry tests to 24 added regressions, 111 focused guards and
133 complete offline tests. The successful final execution had zero failures,
skips or TODOs. The earlier 91-pass/12-failure report remains retained with its
empty subprocess-output symptoms. Its precise cause was not independently
established.

#### Hosted execution and artifact integrity

All three executions below completed successfully on attempt 1, with 133 registry
tests across three files, zero failed/skipped/TODO tests, both compiler checks,
fresh credential-free Prisma Client generation, and 76 unit plus 17 integration
tooling tests passing. Job logs and step records establish installation,
generation, compilation, report recheck and upload success.

| Execution and event | Run | Actual checkout | Artifact |
| --- | --- | --- | --- |
| Feature branch `push` | [49790767678](https://github.com/palmarm/legal-registry-agent/actions/runs/49790767678) | `ebe43349982f5f86c537875c8f27257c86b447da` | `16995034135` |
| PR #7 `pull_request` | [49791913966](https://github.com/palmarm/legal-registry-agent/actions/runs/49791913966) | `4157e46fc47427219059b144936c3229004570c4` | `16996745062` |
| Post-merge staging `push` | [49792893620](https://github.com/palmarm/legal-registry-agent/actions/runs/49792893620) | `3bcc0affa861d7049d693a6992a6183b73186670` | `16996581056` |

The PR API reports feature head `ebe4334`. Checkout logs and artifact identity
establish the synthetic merge SHA above, whose parents are `d8f06a8` and
`ebe4334`. Each report contains 15 development-configuration tests, seven
infrastructure tests and 111 guard tests. Each `run.json` identifies its actual
run, attempt and checkout, exit 0, matching file inventory and execution window.

All three downloaded ZIPs passed CRC checks, contained exactly `run.json` and
`offline.json`, and matched the retained GitHub API archive sizes and SHA-256
digests. Recomputed report hashes matched `run.json`; assertion counts and
timestamps matched the run/job records.

| Run | ZIP bytes | Verified archive SHA-256 |
| --- | --- | --- |
| `49790767678` | 4,918 | `ebc7574ba7ce39d380016339021bece951733d96890b60297df9cbeedb9f2d4d` |
| `49791913966` | 4,911 | `7b15f48616299cf03f9cbc41119727049776955729259e24a2ae796ab46ede87` |
| `49792893620` | 4,901 | `15f72e87b65e6ddc4836996072c5cea3bbed7772020e9f321f04010c92aa2f70` |

Retained local reports are under ignored
`apps/registry-api/.vitest/database-safety-guards/`. The
[`hosted-acceptance-2026-12-16/integrity.json`](../apps/registry-api/.vitest/database-safety-guards/hosted-acceptance-2026-12-16/integrity.json)
records archive/report digests and identities. Beside it are three original ZIPs,
exact extracted member bytes, run/attempt-job/artifact metadata, job logs, PR #7
metadata and synthetic merge metadata. These records were inspected and retained
for acceptance without repeating verification execution.

**Checkpoint 2 and Milestone 1 Phase A are complete.** Phase B — Isolated migration
execution — is next. Actual PostgreSQL connectivity, session identity, run-marker
and ownership verification, privileges, provisioning, migrations and owned-resource
cleanup remain Phase B requirements. Milestone 1 remains open. The restricted
dependency-risk acceptance, reviewed-input conditions and **7 January 2027**
reassessment deadline continue to apply.

Offline schemas cannot prove actual database ownership, endpoint ownership,
connected identity, role privileges, or successful cleanup. Test-target names,
UUID matching, and reserved ports alone are insufficient. Checkpoint 2 acceptance
establishes structural/security/error tests and type checks locally and in the
established CI workflow, without real database activity.

## Phase B/C and later CI extensions

### Disposable migration verification

From the repository root in Ubuntu WSL, use the local Docker Engine socket and
retrieve the exact image pinned in `compose.yaml`. Docker Engine 29.8.2 was
used for the local preflight. Docker assigns the host port on IPv4 loopback.

```bash
docker --host unix:///var/run/docker.sock pull postgres:17.12-bookworm@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7
npm run test:database --workspace @legal-registry/registry-api
```

The command starts the controller with a reduced environment. The controller
uses generated credentials, a named per-run bridge, a loopback port and
container tmpfs for PostgreSQL data. Docker commands target the local socket.
The controller checks the image, Docker labels and IDs, binding and storage,
then validates the target against the independently observed endpoint and
generated run identity. Bootstrap SQL runs inside the owned container through
stdin. Docker retains the bootstrap password in the owned container's
environment configuration until the container is removed. Both
client roles verify database owner, session and effective identity, server
version and the bootstrap-owned marker.

Use an absent directory under a private temporary parent when supplying
`-- --report-dir <path>`. The controller creates that directory itself.

The test-only Prisma config receives validated structured inputs via an explicit
child environment. It runs the locked local CLI and reviewed migration files with
the migration-owner role. The controller sets `CHECKPOINT_DISABLE=1`. The
installed Prisma `7.10.1` code checks it before starting the detached Checkpoint
client. A focused subprocess check verified that the effective environment
carries the setting and excludes an ambient datasource URL.
The controller checks history, both pinned file checksums, migration completion,
expected objects and the new user columns, then compares the same state after a
second deployment. The restricted role receives selected CRUD grants
on model tables and diagnostic read access to the marker. The smoke test
verifies representative privilege boundaries, then launches Vitest in its own
process group with just the restricted runner connection, run ID and tool path.
Vitest and its fork receive no bootstrap or migration-owner credentials in
their arguments, environment, configuration or reports. The worker verifies
its own session, reads a migrated table, exercises the API over loopback and
checks creation constraints. It generates its own signing key in a private
controller-owned directory outside the report tree. The worker receives the
file path and writes the key with mode `0600`. The controller removes the
directory during teardown even if the worker exits before its hooks. The controller and worker run
under the same OS user, so the worker retains that user's Docker socket
access. This separates operational responsibilities and prevents accidental
credential inheritance. It provides no sandbox for untrusted code, and
verification requires reviewed source revisions. Phase C supplies the full
enforcement and privilege matrix.

The controller gives provisioning, migrations and worker execution a shared
210-second budget. Each command is capped by time left, and the worker has a
60-second cap within that budget. The controller gives PostgreSQL sessions
the remaining execution time to close gracefully, then destroys a stalled
transport. The supervisor completes bounded TERM/KILL escalation for a
failed worker's process group even when the leader's pipes close early.
After execution settles, the controller starts a separate 90-second teardown
budget, checks resource name, immutable ID and ownership, and verifies removal
of the run-labelled container and network. The controller awaits cleanup even
when the worker fails or times out. Cleanup failure fails verification, with
the primary failure recorded alongside it. `database.json` records the worker
failure category and, for a numeric worker exit, the original exit code. The
controller still exits nonzero and excludes worker output from this report.
Hard kills, daemon loss and hosted
cancellation cleanup still require verification.

CI gives the database step seven minutes, including a bounded image pull,
and checks that enough job time remains before starting it. The same
controller checks all named lifecycle stages and the current worker report,
including every required test in its designated file, passed statuses, consistent assertion and
suite totals, and a current execution timestamp. Vitest counts file suites and
nested suites. Its success flag can be true with a pending suite, so the
controller checks failed and pending suite counts separately. Empty, stale,
missing, skipped, TODO and failed checks fail verification. The controller
validates raw Vitest `.internal/worker.json` in the attempt's private directory
and suppresses the worker's console output. CI uploads only `database.json` and
`worker-summary.json` from that directory. The summary contains the controller's
run ID, worker execution window, fixed required-check identities and statuses,
and validated passed, failed, skipped/pending and TODO counts. Unusable reports
produce an unavailable summary with unknown checks and no counts. Worker
failure preserves the controller's nonzero result and any valid sanitized
evidence. Raw Vitest reports can contain credentials or stack traces and are
internal evidence. The initial-migration hosted run is recorded below. Hosted
execution of the M2 changes remains pending.

See [Prisma v7 deploy](https://www.prisma.io/docs/orm/reference/prisma-cli-reference#migrate-deploy),
[Prisma configuration](https://www.prisma.io/docs/orm/reference/prisma-config-reference),
[Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)
and [PostgreSQL 17 roles](https://www.postgresql.org/docs/17/sql-createrole.html).

#### Hosted migration baseline after PR #9

On 17 December 2026 the staging workflow at
`210b31c95b3bf04fe842301aa19701f0831078d6` completed successfully. The
disposable PostgreSQL step and evidence upload passed in the Linux job.
Artifact `17121606202` contains `database.json` and `worker-summary.json`.
They share run ID `7ff8cbd51dfd438c93e6139939eda6eb`. All eight controller
checks passed, covering the fresh initial migration, unchanged repeat deploy,
restricted grants and successful owned cleanup. Both migration-worker tests
passed, with zero failures, skips or TODOs. This evidence covers the first
migration and successful lifecycle on staging. [Hosted run 50062786400](https://github.com/palmarm/legal-registry-agent/actions/runs/50062786400) · [Database artifact](https://github.com/palmarm/legal-registry-agent/actions/runs/50062786400/artifacts/17121606202)

#### Local execution before controller separation

Both registry compiler checks and all 133 offline tests passed. The first live
preflight passed ownership, binding and storage checks, PostgreSQL 17.12
database owner, marker and both session identities. It removed its owned
container and network. Its focused report is retained under
`apps/registry-api/.vitest/disposable-database/initial-preflight.json`.
The first filtered run selected only preflight, so its two skipped cases do
not establish migration or failure cleanup.

A second filtered run created two fresh disposable databases. The normal
preflight and the intentional failure after session verification both passed,
with the Prisma migration case skipped by the filter. The failure surfaced
as a controlled test-action error. A separate Docker lookup by exact run label
confirmed all three preflight containers and networks were absent.
The second report and offline result are retained alongside the first as
`preflight-and-failure.json` and `offline.json`.
A third filtered run passed preflight and cleanup with conflicting fictional
`PGHOST`, `PGPORT`, `PGSERVICE`, `DATABASE_URL` and `DOCKER_HOST` values.
The launcher kept the local Docker socket and verified disposable session.
Its report is `ambient-preflight.json`.

#### Initial live migration verification and dependency-risk scope

The developer extended the temporary bundled-Effect acceptance to reviewed
Prisma migration execution against verified, run-owned disposable PostgreSQL
locally and in hosted CI. The live path adds database protocol responses to
schema-only CLI use. The controller limits those responses to the pinned
loopback-published database and checks the owner, sessions, server version and
run marker before invoking the installed Prisma CLI. The migration child gets
an allowlisted environment, an empty temporary home, generated disposable
credentials and a dedicated config pointing at the reviewed schema and migration
files. It uses the migration-owner identity. The bootstrap credential stays
outside the migration and restricted sessions. The existing reviewed-input
and lifecycle restrictions apply. Production and untrusted inputs remain
excluded. Reassess by **7 January 2027**, or sooner if remediation or exposure
changes.

The local database suite passed **3 of 3 tests**, with zero failures, skips or
TODOs. Prisma CLI `7.10.1` applied
`20261127081006_initial_matter_model` on a fresh disposable PostgreSQL
`17.12` instance. The SQL bytes matched the committed migration at `d7c473b`.
The single completed history row matched checksum
`cee31bcb88a8b890f07085e3261c6cafcd59b5e3b85bb967603dfea4d1543f66`
with one applied step and no rollback. The schema contained the nine model
tables, migration history table, five enums and expected named checks,
partial unique index and retention trigger. A second `migrate deploy`
completed with the same history row, timestamps and schema object inventory.
The restricted session read the empty Matter table after passing representative
grant checks.

Success and the intentional pre-migration action failure both cleaned up.
Docker inventories taken immediately before and after the full suite matched
for containers and their states, networks, volumes and images. The preflight,
migration and failure test each reported removal of its own container and
network. See the
[full database report](../apps/registry-api/.vitest/disposable-database/migration-verification-6824348d066a/database.json).
That directory also contains the execution log and before/after inventories.
Both registry compiler checks and the 133-test offline suite passed at that
implementation stage.

A second fresh instance independently passed the migration and repeat
deployment case and reported owned cleanup. The focused run selected one test
and skipped the other two by filter. It also wrote its report to a temporary
directory outside the checkout, as the hosted step does. See the
[repeatability report](../apps/registry-api/.vitest/disposable-database/migration-repeat-ee5ec7bf4c68/database.json).

The CI extension uses the pinned image on the local runner socket with read-only
workflow permissions and the existing reviewed-revision approval policy.
Workflow YAML and shell syntax were checked locally. Hosted execution,
cancellation and daemon-loss cleanup, concurrent isolation and the full
SQL/privilege matrix remain open.

#### Controller review corrections — 17 December 2026

Both registry compiler checks passed. The focused controller regression suite
passed 18 tests, including omitted, skipped and TODO worker cases, empty
discovery, stale and missing reports, failed or missing controller stages,
child timeout/nonzero exit and combined primary/cleanup failures. The complete
offline suite passed 151 tests across four files, with zero failures, skips or
TODOs. The previously verified 133 tests still passed.

The corrected controller applied the committed initial migration, verified its
history/checksum and schema objects, and repeated deployment with the same
history row and object inventory. All eight required controller checks and
both restricted-worker tests passed. Containers and their states, networks,
volumes and images matched the pre-run inventory after cleanup. A separate
live timeout control migrated a new owned database and deliberately timed
out the restricted child. The controller reported the worker failure, awaited
cleanup, and the Docker inventory again matched. Focused tests also exercised
a nonzero child exit and proved cleanup failure preserves the original error.

The first live attempt stopped before provisioning because the Docker CLI path
was unavailable. After WSL Docker access returned, the next attempt exposed a
TypeScript parameter property that Node's type stripping could not load.
Explicit assignment preserved the guard error contract and allowed the
controller to start. The [failed launch log](../apps/registry-api/.vitest/disposable-database/review-corrections-h57dixio/controller.log)
and [corrected evidence](../apps/registry-api/.vitest/disposable-database/review-corrections-5enqabas/)
are retained. The corrected directory contains the controller and worker reports,
the complete offline report, the timeout control and Docker inventory checks.
The [focused report](../apps/registry-api/.vitest/disposable-database/controller-regressions.json)
is retained alongside them.

#### Session shutdown and worker termination follow-up

The initial sandboxed fixture run failed two cases with `listen EPERM`.
A second run, labeled authorized, also failed the two fixture assertions.
After the fixture was changed to use an in-memory transport, an intermediate
run still failed two assertions and the corrected run passed 21 of 21. The
successful report does not independently establish its permission mode. See the
[sandbox report](../apps/registry-api/.vitest/disposable-database/shutdown-regressions.json),
[authorized attempt](../apps/registry-api/.vitest/disposable-database/shutdown-regressions-authorized.json) and
[intermediate report](../apps/registry-api/.vitest/disposable-database/shutdown-regressions-final.json).

Both registry compiler checks passed. The focused suite passed 21 tests and
the complete offline suite passed 154 across four files, with zero failures,
skips or TODOs. The three new cases verify that pg 8.23.1 closes a stalled
transport at the deadline and proceeds to teardown, including with a primary
operation error, and that exit code 7 survives termination of a descendant
that holds no leader pipes and ignores TERM. Two targeted shared-supervisor
tests also passed. See the
[focused report](../apps/registry-api/.vitest/disposable-database/shutdown-regressions-verified.json)
and [offline report](../apps/registry-api/.vitest/disposable-database/shutdown-corrections-ehws0gx7/offline.json).

The first live attempt timed out at the readiness gate before migration.
Docker recorded successful `pg_isready` exits, but the controller did not
receive a successful probe within its budget. The controller removed its
container and network, and the Docker inventories matched before and after. The
[startup failure report](../apps/registry-api/.vitest/disposable-database/shutdown-corrections-ehws0gx7/live/database.json)
and [inventory verification](../apps/registry-api/.vitest/disposable-database/shutdown-corrections-ehws0gx7/verification.json)
are retained.

The retry, run `7a6232257d234622816be7e48df5fe8d`, passed all eight controller
checks and both restricted-worker tests. Prisma applied the committed initial
migration to PostgreSQL 17.12. The controller checked its completed history
and schema objects, then confirmed that repeat deployment left both unchanged.
The run-owned container and network were absent after cleanup, and all four
Docker inventories matched. See the
[controller report](../apps/registry-api/.vitest/disposable-database/shutdown-live-retry-zc7t7eht/live/database.json),
[internal worker report](../apps/registry-api/.vitest/disposable-database/shutdown-live-retry-zc7t7eht/live/worker.json) and
[inventory verification](../apps/registry-api/.vitest/disposable-database/shutdown-live-retry-zc7t7eht/verification.json).

The worker failure evidence follow-up passed both compiler checks, 24 focused
tests and all 157 offline tests. A real child process exited `7` and left a
descendant for the supervisor to terminate. The controller's final report
retained `workerFailure: { kind: "exit", exitCode: 7 }` alongside a simulated
cleanup failure, without worker output. All 48 affected supervisor unit and
process integration tests passed, including absent groups, signalling errors
and bounded log settlement. See the
[focused report](../apps/registry-api/.vitest/disposable-database/worker-failure-regressions.json),
[offline report](../apps/registry-api/.vitest/disposable-database/worker-evidence-mnexztci/offline.json) and
[supervisor output](../apps/registry-api/.vitest/disposable-database/worker-evidence-mnexztci/supervisor.tap).

The publication correction passed both compiler checks, 33 focused tests and
166 offline tests, with zero failures, skips or TODOs. The regressions checked
that worker diagnostics stay out of both sanitized reports and console output.
A local workflow gate check rejected raw-only evidence and preserved the exit
status when sanitized failure evidence was present. Replaying the retained live
worker report confirmed both required passes without running another migration.
See the [focused report](../apps/registry-api/.vitest/disposable-database/worker-publication-focused.json),
[offline report](../apps/registry-api/.vitest/disposable-database/worker-publication-pfwur9ir/offline.json),
[workflow check](../apps/registry-api/.vitest/disposable-database/worker-publication-pfwur9ir/workflow-check.json) and
[retained worker replay](../apps/registry-api/.vitest/disposable-database/worker-publication-pfwur9ir/retained-worker-replay.json).

The suite validation correction passed both compiler checks, 37 focused tests
and 170 offline tests. A Vitest 5.1.2 fixture reported three suites for one
file. The unchanged live worker report passed replay, a pending-suite mutation
produced a sanitized failure summary, and failed-suite totals contradicting
`success: true` were rejected. See the
[before-and-after replay](../apps/registry-api/.vitest/disposable-database/suite-validation-VUrxNF/),
[focused report](../apps/registry-api/.vitest/disposable-database/suite-validation-VUrxNF/focused.json) and
[offline report](../apps/registry-api/.vitest/disposable-database/suite-validation-VUrxNF/offline.json).

External cancellation, hard termination and daemon failure, hosted failure
cleanup, concurrent isolation and the remaining privilege and SQL matrix still
require verification. The hosted success baseline is recorded above.
Descendants that escape the managed process group
remain outside the supervisor's reach. The reviewed-input risk authorization and
**7 January 2027** deadline continue to apply.

Phase B implements one Docker-managed isolated PostgreSQL lifecycle used by the
same local and CI commands. Use the pinned project image with per-run storage,
run ownership, separate roles, and dynamic loopback ports; never reuse development
services or volumes. Do not introduce a second lifecycle based on CI-specific
database services. Verify Docker availability, networking/port mapping, resource
limits, startup readiness, and concurrency isolation in both WSL and hosted Linux.

Independently verify actual resource ownership, connected database/session,
role identity/privileges, expected run context/marker, and server version before
migration or test mutation. Apply the actual migration, verify a repeated deploy,
and close clients/processes and remove only owned resources after success and
startup/migration/test/cancellation failures. Cleanup failures fail verification
and must not mask the original error; document hard-kill and stale-resource limits.
Fresh local and actual hosted runs must establish these outcomes.

Phase C adds the detailed SQL matrix and actual constraint, unique-index,
restrictive-FK, trigger, retention, subsequent-version, fixture-storage, and role
privilege tests. Use valid controls, exact SQLSTATE/identifiers, transaction and
savepoint recovery, and test rollback without disabling retention triggers.
Distinguish a permission rejection from exercising a constraint or trigger.
Verify enforcement and cleanup locally and in CI, retaining current-run results.

### M2 authenticated matter creation verification

The feature started on a clean `feat/matter-creation` at
`210b31c95b3bf04fe842301aa19701f0831078d6`. Local `staging`, the tracking
ref and the live GitHub staging SHA matched. `git ls-remote` verified the live
ref. The hosted baseline above pertains to that starting revision.

Node 24.21.0 and npm 11.19.0 were installed. The Node runtime exposed the
asynchronous native Argon2id API and passed the salt, hash, and invalid input
tests. npm metadata for `@nestjs/jwt@12.0.6` accepts the installed Nest
`12.6.0` line and declares `jsonwebtoken@9.0.3` and
`@types/jsonwebtoken@9.0.10`. The change adds one direct runtime dependency,
16 supporting lockfile entries, and promotes Zod 4.6.7 from a development
dependency. Previously resolved versions stayed the same. The install used
the existing strict lifecycle policy. All 17 added lock entries lack install
hook flags. [Node crypto API](https://nodejs.org/download/release/v24.21.0/docs/api/crypto.html#cryptoargon2algorithm-parameters-callback) · [Nest JWT package](https://registry.npmjs.org/@nestjs%2fjwt/12.0.6)

`npm audit --json` on 23 December 2026, before and after installation,
reported the same two high package entries for one advisory. The locked route
in both runs was `registry-api → prisma@7.10.1 → mysql2@3.24.4`.

| npm audit entry | Observed finding |
| --- | --- |
| `mysql2` | npm advisory `1253786`, GHSA-f763-mv98-7rv9 / CVE-2026-139877. npm listed the affected range as `<=3.24.6`. The first patched npm version is `3.25.0`. |
| `prisma` | Parent finding propagated from `mysql2`. npm listed the affected parent range as `6.20.0-dev.1 - 7.11.0-dev.18 \|\| >=8.1.0-dev.1`. |

The mysql2 maintainer published the advisory upstream on **30 November 2026
at 01:13 UTC**. npm published the driver fix `3.25.0` on **29 November** and
`3.26.1` on **3 December**. GitHub's reviewed advisory record was published
on **21 December at 19:32 UTC**. The earlier zero-finding audit was recorded on
8 December. The retained npm audit responses establish that npm reported both
entries by 23 December. The exact date npm first included the advisory is
unconfirmed. The driver and parent resolutions were identical in both M2
audits, so the JWT addition and Zod promotion had no effect on this finding.
[Maintainer advisory](https://github.com/sidorares/node-mysql2/security/advisories/GHSA-f763-mv98-7rv9) · [Reviewed advisory record](https://osv.dev/vulnerability/GHSA-f763-mv98-7rv9) · [Driver releases](https://registry.npmjs.org/mysql2)

The advisory affects mysql2's MySQL text-query path when the server uses
`NO_BACKSLASH_ESCAPES`. The registry runtime uses the PostgreSQL adapter
and the disposable controller runs Prisma migrations against PostgreSQL.
npm proposed the major upgrade to `prisma@8.0.1`, which pins
`mysql2@3.26.1`. See the [replacement assessment](#prisma-801-replacement-assessment)
for evidence about the driver fix and project compatibility.

The bundled Prisma CLI SHA-256 remained
`4ab8a95f0072dfa7c3db869a5ff8f775499f22c346a4556991c0ae28eb1220fd`.
The existing reviewed-input, lifecycle and environment restrictions still
apply to that bundle. Reassess by **7 January 2027**, or earlier if an existing
trigger is met. [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)

#### Developer dependency-risk decisions — 23 December 2026

The developer explicitly approved proceeding with the M2 implementation under
the following two separate, restricted dependency-risk dispositions. These
decisions record risk acceptance for the stated project scope; they do not
establish that either upstream issue is fixed or that the Prisma 8 replacement
has passed compatibility verification.

| Finding | Developer decision and restrictions | Reassessment triggers and deadline |
| --- | --- | --- |
| mysql2 `3.24.4`, GHSA-f763-mv98-7rv9 / CVE-2026-139877, npm advisory `1253786`, reached through `registry-api → prisma@7.10.1 → mysql2@3.24.4` | Accept the currently resolved exposure for this fictional, PostgreSQL-only local and disposable verification scope, including the reviewed hosted CI workflow. The vulnerable MySQL text-query path with `NO_BACKSLASH_ESCAPES` is not used by the application or migration verification. Keep source revisions and CI inputs reviewed and trusted, preserve credential isolation, strict lifecycle approvals, isolated disposable database ownership and sanitized evidence. No production or MySQL use, and no untrusted-input or unreviewed workflow execution. This is distinct from the bundled Effect decision. | Reassess immediately if MySQL use or the affected query path is introduced, untrusted inputs can reach the path, the dependency route or version changes, new reachability/advisory evidence appears, or the CI/review boundary changes. Reassess by **7 January 2027** at the latest. The Prisma 8.0.1 candidate's patched mysql2 resolution is not an approved or verified upgrade. |
| Effect `3.20.0` embedded in the Prisma CLI `7.10.1` bundle, GHSA-7589-6fvf-x4pw / CVE-2026-121707 | Separately reaffirm the existing temporary exception for reviewed local development, disposable PostgreSQL verification and reviewed hosted CI only. Continue the scoped `@prisma/config@7.10.1` override to resolved Effect `3.22.6`; it does not alter the bundled bytes. Keep the CLI limited to reviewed trusted schema/configuration, inaccessible to registry and agent users, with credential isolation and strict lifecycle controls. Exclude production and untrusted inputs. Bundled reachability remains uncertain and the affected code remains present. | Reassess immediately on an upstream fix, new reachability/advisory evidence, externally controlled input, exposed tooling/service, platform change, or Prisma/Effect upgrade. Inspect replacement artifacts and rerun the established generation, compiler, test, engine and audit checks before changing the override. The existing **7 January 2027** deadline remains in force; this decision does not extend it. |

The developer also elected to proceed without commissioning further independent
review of the final raw UTF-8 request-validation correction, relying on its
reported implementation verification. This records the review choice only; it
does not describe that correction as independently reviewed. The reported
verification is recorded in [Raw UTF-8 request verification](#raw-utf-8-request-verification).

The local verification commands were run from the repository root.

```bash
npm view @nestjs/jwt@12.0.6 version engines peerDependencies dependencies scripts dist.integrity --json
npm audit --json
npm install --workspace apps/registry-api --save-exact @nestjs/jwt@12.0.6
npm audit --json
npm run prisma:generate:offline -w apps/registry-api
npm run typecheck -w apps/registry-api
npm run typecheck:test -w apps/registry-api
npm run build -w apps/registry-api
npm run test:offline -w apps/registry-api -- --outputFile.json=.vitest/m2-offline-verified.json
npm run test:tooling
registry_report_root=$(mktemp -d)
npm run test:database -w apps/registry-api -- --report-dir "$registry_report_root/evidence"
```

Both compiler checks, offline generation and the build passed. A direct
compiled-module startup probe rejected a missing key before database
initialization. The offline suite passed **174 tests**, zero failures, skips or
TODOs, across `database-target.test.ts` (111), `database-verification.test.ts`
(38), `development-config.test.ts` (15), `infrastructure.test.ts` (7) and
`local-auth.test.ts` (3). [Offline report](../apps/registry-api/.vitest/m2-offline-verified.json)

The tooling run passed **96 tests** across four files, with zero failures,
cancellations, skips or TODOs. `verify-container.test.mjs` and
`verify-docker.test.mjs` accounted for 78 unit checks.
`process-lifecycle.test.mjs` and `npm-policy.test.mjs` accounted for 18
integration checks, including strict lifecycle allowlist enforcement.

The successful local disposable PostgreSQL 17.12 run
`eeaaa0cfaa6d40e098894bdc0bac3097` passed all eight controller checks
and **11 worker tests**, zero failures, skips or TODOs. The worker ran two
migration tests, eight HTTP and lifecycle tests, and one SQL test with
savepoint-isolated numbering, uniqueness, relationship and represented-client
negatives. A table lock blocked creator membership while a matter write was
in progress. The API returned HTTP 503 and all three table counts were
unchanged after rollback. The lifecycle check exercised a stalled startup
connection, listener shutdown and closure of the application's PostgreSQL
sessions. Before and after Docker inventories matched for containers and
their states, networks, volumes and images. [Controller report](../apps/registry-api/.vitest/disposable-database/m2-verified/database.json) · [Worker summary](../apps/registry-api/.vitest/disposable-database/m2-verified/worker-summary.json)

Fresh and repeat deployments verified the following file bytes and matching
Prisma migration history. The repeat had the same history rows, schema
inventory and authentication column defaults. The original migration is
unchanged. The second migration was applied from the review worktree.

| Migration | SHA-256 |
| --- | --- |
| `20261127081006_initial_matter_model` | `cee31bcb88a8b890f07085e3261c6cafcd59b5e3b85bb967603dfea4d1543f66` |
| `20261223090000_local_matter_creation_auth` | `ddad449739623d136790ceb24c62ab500b8639c07c027c575ecf9227f433c592` |

Initial sandbox probes could neither resolve npm and GitHub DNS nor connect to
the Docker socket. The approved execution context resolved all three. The
sandboxed registry offline run passed 162 tests and failed 12
subprocess-based assertions with missing child output. The sandboxed tooling
run failed its two unit suite wrappers, so the integration step did not run.
The offline and tooling reruns in the approved execution context passed.
The first disposable launch supplied
an existing report directory and failed during setup. The next run completed
both migrations and all 11 worker tests, but the controller reported cleanup
failure. The four Docker inventories matched afterward. The precise cleanup
failure cause is unconfirmed. The standalone retry passed cleanup and all
other checks. [First worker pass and controller cleanup failure](../apps/registry-api/.vitest/disposable-database/m2-cleanup-failed/database.json)

The persistent development database was outside this verification. Independent
review, hosted execution of the M2 changes, and hosted failure and cancellation
cleanup remain open. Hard termination, daemon loss, concurrent isolation and
the remaining M1 fixture, retention, privilege and SQL checks also remain open.

#### Targeted M2 review corrections

The installed Prisma PostgreSQL adapter creates its diagnostic logger at
module load. Enabling `prisma:driver-adapter:pg` can log a complete query
object and its bound arguments. The positive control sent a synthetic hash
through the actual adapter using a stubbed pool and observed it on stderr.
There was no database connection. With tracing disabled the adapter omitted
the hash from both streams. The API and provisioning subprocesses also
omitted it when launched with the Prisma namespace, a wildcard, Node HTTP
debugging, and a pre-initialized Prisma global namespace. A loader probe checked
that both entry points rejected tracing before reaching their database
configuration or Prisma imports. [Focused report](../apps/registry-api/.vitest/m2-review-focused.json)

Both compiler checks and the application build passed. The focused offline run
passed **43 tests** in the tracing and database-controller files. The full
offline run passed **179 tests in six files**, and the tooling run passed
**78 unit and 18 integration tests**. All three runs had zero failures, skips
or TODOs. [Offline report](../apps/registry-api/.vitest/m2-review-offline.json) · [Tooling output](../apps/registry-api/.vitest/disposable-database/m2-review/tooling.tap)

Disposable PostgreSQL run `15b43ac654b44e429458d66b8cd5b8e0` passed all
eight controller checks and **12 required worker tests in three files**, with
zero failures, skips or TODOs. Both migrations and their unchanged repeat
deployment passed again. The Unicode check sent each kind of unpaired
surrogate in both the firm and party fields. Each request returned HTTP 400
and all three table counts stayed the same. A subsequent valid request
round-tripped supplementary characters and the original combining sequence
through the HTTP response and PostgreSQL. Container, network, volume, image
and scratch-directory inventories matched before and after the run.
[Controller report](../apps/registry-api/.vitest/disposable-database/m2-review/database.json) · [Worker summary](../apps/registry-api/.vitest/disposable-database/m2-review/worker-summary.json)

The [focused controller regression](../apps/registry-api/test/helpers/verify-worker-key-cleanup.ts)
uses a worker with no Vitest hooks against the same disposable lifecycle. It
verified a `0600` key in the controller's `0700` scratch directory before
teardown. Both normal worker exit
(`365a8c4350134f1c818f584436c7efa6`) and worker SIGKILL
(`56e2eb01f0cd4547aea1c52c2ae5723d`) removed the file and parent directory
and passed the cleanup stage. The SIGKILL control preserved the primary
restricted-worker failure while cleanup passed. These results cover a killed
worker under a live controller. The earlier controller cleanup failure remains
unexplained, and abrupt controller termination and daemon-loss cleanup remain
open. [Cleanup controls](../apps/registry-api/.vitest/disposable-database/m2-review/worker-key-regression.log)

Run these commands from the repository root in Ubuntu WSL.

```bash
npm run typecheck -w apps/registry-api
npm run typecheck:test -w apps/registry-api
npm run build -w apps/registry-api
npm run test:offline -w apps/registry-api -- test/offline/credential-tracing.test.ts test/offline/database-verification.test.ts --outputFile.json=.vitest/m2-review-focused.json
npm run test:offline -w apps/registry-api -- --outputFile.json=.vitest/m2-review-offline.json
npm run test:tooling
registry_review_report_root=$(mktemp -d)
npm run test:database -w apps/registry-api -- --report-dir "$registry_review_report_root/evidence"
env -i PATH="$PATH" node apps/registry-api/test/helpers/verify-worker-key-cleanup.ts
```

#### Raw UTF-8 request verification

The API uses one Express JSON parser registered through Nest. Nest's automatic
parsers and its raw-body collector are disabled. The raw-body collector would
replace the custom verification callback. Express checks the 24 KiB limit
before passing a buffer to that callback. A fatal UTF-8 `TextDecoder` rejects
malformed bytes without substituting characters. Express keeps its usual
JSON decoding and syntax checks. The existing error filter sends fixed
responses and omits request content. [Express parser verification](https://expressjs.com/en/resources/middleware/body-parser.html#bodyparserjsonoptions) · [Node.js TextDecoder](https://nodejs.org/download/release/v24.21.0/docs/api/util.html#class-utiltextdecoder)

Before the fix, disposable run `c8644893a975467ea7d4d438c0790925`
passed 12 worker checks and failed both new wire-byte regressions. The
malformed matter request returned 201, and the malformed login returned 401.
The controller recorded the worker failure and passed cleanup.
[Before-fix worker summary](../apps/registry-api/.vitest/disposable-database/m2-utf8/before/worker-summary.json)

After the fix, disposable run `c37c362f3d5d488fb2c99743d9120e3a` passed all
eight controller checks and **14 worker checks**, with zero failures, skips
or TODOs. Raw overlong, surrogate and truncated byte sequences in both
matter-name fields returned HTTP 400. The matter, party and membership counts
stayed unchanged. A UTF-16LE request returned HTTP 415. A correctly encoded
UTF-8 U+FFFD round-tripped through creation and PostgreSQL. The escaped
surrogate, supplementary character and combining sequence checks passed.
Malformed login bytes returned the fixed HTTP 400 body with
`Cache-Control: no-store`, with no request data in the response or console.
The existing JSON syntax and 24 KiB limit checks also passed.
[Controller report](../apps/registry-api/.vitest/disposable-database/m2-utf8/after/database.json) · [Worker summary](../apps/registry-api/.vitest/disposable-database/m2-utf8/after/worker-summary.json)

Both compiler checks and the build passed after typing the parser callback
parameters explicitly. All **43 focused offline tests** passed across the
worker evidence and credential-tracing files. Run the checks below from the
repository root in Ubuntu WSL. Database verification uses disposable PostgreSQL.
[Focused report](../apps/registry-api/.vitest/m2-utf8-focused.json)

```bash
npm run typecheck -w apps/registry-api
npm run typecheck:test -w apps/registry-api
npm run build -w apps/registry-api
npm run test:offline -w apps/registry-api -- test/offline/database-verification.test.ts test/offline/credential-tracing.test.ts --outputFile.json=.vitest/m2-utf8-focused.json
registry_utf8_report_root=$(mktemp -d)
npm run test:database -w apps/registry-api -- --report-dir "$registry_utf8_report_root/evidence"
```

### Prisma 8.0.1 replacement assessment

The stable v8.0.1 tag was released on 22 December 2026 at 19:21 UTC and npm
published `prisma@8.0.1` at 20:09 UTC. That release triggered the existing
bundled-Effect reassessment. As of the 23 December check, npm's latest stable
Prisma 7 release remained 7.10.1. Preserve the **7 January 2027** decision
deadline and the existing limits on reviewed inputs, local and disposable
execution, and hosted CI. [Release](https://github.com/prisma/orm/releases/tag/v8.0.1) · [npm metadata](https://registry.npmjs.org/prisma)

The two tagged internal manifests declare ArkType and no direct Effect
dependency. The npm package exposes `dist/prisma.js` plus a
`prisma/config` subpath that delegates to `@prisma/cli-engine@0.12.5`.
There is no published `@prisma/config@8.0.1`. In an isolated temporary
directory, `npm pack --ignore-scripts` downloaded the CLI, CLI engine,
PostgreSQL runtime and toolchain tarballs. Their SHA-512 digests matched the
npm pack integrity values. A static scan of all shipped JS and native binary
files in those tarballs looked for the affected Effect package, schema module
and template-literal markers. The same scan detected the schema markers in
the assessed v7 bundle. It found no matching markers in the scanned v8
artifacts. The `prisma@8.0.1` tarball SHA-256 was
`0441e7de3f32b84ec993a55920ee258273d58f73d33d72d23a9db08d9c4a50db`,
and the executable's was
`7da0ec809999b2d29a5ac42ff3f5282cf9050697d983e07bbd3bca19a3609e97`.
[Tagged CLI manifest](https://github.com/prisma/orm/blob/v8.0.1/packages/1-framework/3-tooling/cli/package.json) · [Tagged config manifest](https://github.com/prisma/orm/blob/v8.0.1/packages/1-framework/1-core/config/package.json) · [Published CLI manifest](https://registry.npmjs.org/prisma/8.0.1)

The isolated dependency resolution used `npm install --ignore-scripts --no-audit --no-fund`
and then `npm audit --json`. It resolved ArkType 2.2.10 and Effect 4.2.0
through Composer and its supporting packages. Effect 4.2.0 is outside
GHSA-7589-6fvf-x4pw's published range of `<=3.22.0`. The artifact and graph
checks found no evidence of the affected Effect 3.20.0 code in the replacement.
The graph contained `mysql2@3.26.1` and the audit no longer reported the
mysql2 advisory or its parent Prisma finding. The candidate audit did report
one high package entry for `tar@7.5.24` through
`prisma → @prisma/compute-sdk@0.53.0 → @vercel/nft@1.11.18 → @mapbox/node-pre-gyp@2.0.3 → tar`.
That parent declares `tar: ^7.4.0`. The report includes advisories fixed
in tar 8.0.2. These findings concern this resolved candidate graph.
[Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw) · [Example tar advisory from the candidate audit](https://github.com/advisories/GHSA-7c32-79xj-j3jp)

| Project surface | Required change and evidence |
| --- | --- |
| Schema and generated types | Keep the v7 schema as a source via `prisma7Schema(...)` with PostgreSQL 17 and driver capabilities. `prisma contract emit` replaces `prisma generate`. The isolated v8 CLI exited 2 with `CLI.V7_COMMAND` for `generate`. A network-disabled, credential-free `contract emit` on a copy of this project's schema passed and emitted `contract.json` and `contract.d.ts` with all nine model roots and the M2 user fields. It did not emit the names of the existing hand-written respondent check, represented-client index or version-retention trigger. The emitted contract alone is insufficient as a baseline. |
| Runtime client and PostgreSQL adapter | Replace generated v7 client imports and `@prisma/adapter-pg` with the PostgreSQL runtime from `@prisma/orm-postgres` and its JSON contract. Adopt the v8 query, transaction, SQL and error APIs. Re-establish connection limits, lock semantics, atomic writes, conflict responses and trace safety. The existing Node 24, TypeScript and PostgreSQL 17 meet documented floors. Runtime behavior and integration with this application still require verification. |
| Configuration and migrations | Replace v7 `defineConfig` files with `definePrismaConfig` and a PostgreSQL contract configuration. Carry forward credential-free generation and separately validated live targets. For migration handover, evaluate `db sign` on a migrated disposable database, `migration plan` for the baseline and `db migrate` for fresh and repeated runs. v8 uses contract signatures and versioned refs instead of the existing `_prisma_migrations` history contract. Preserve both original SQL files and checksums. Verify all hand-written constraints and the retention trigger in a fresh v8 baseline as well as on adoption. |
| Install, assets and CI | The candidate lock has an `esbuild@0.28.2` postinstall and no v7 `@prisma/engines` or `@prisma/engines-version` entries. Reassess exact lifecycle permissions and verify the candidate artifacts actually used. Replace the v7 schema-engine binary, revision and cache verification with specific candidate asset integrity checks. Verify offline emission in the credential-free environment and keep isolated migration roles, scope checks, sanitized evidence and bounded cleanup. No candidate lifecycle hooks executed during this assessment. |

The first source-manifest lookup used the v7 source layout. The release tag
tree identified the v8 paths linked above. The first offline CLI launch used a
minimal path that omitted Node. The retry used the absolute Node 24.21.0
executable inside a network namespace without connection settings.
[PostgreSQL upgrade guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql) · [Offline contract emission](https://www.prisma.io/docs/cli/contract-emit) · [Supported versions](https://www.prisma.io/docs/orm/supported-versions) · [Migration behavior](https://www.prisma.io/docs/orm/migrations/how-migrations-work)

**Disposition.** Keep the M2 lockfile and the scoped v7 override. Do not
adopt 8.0.1 as a dependency-only fix. A complete v8 replacement would remove
the `@prisma/config@7.10.1` parent and therefore the need for its override.
A side-by-side route that keeps the v7 CLI would retain the assessed bundle
and still need its existing controls. Prefer a compatible, inspected v7 fix
if one is released. Otherwise, seek developer approval for a separate v8
handover that resolves the candidate tar finding and verifies the baseline,
runtime and lifecycle contracts above. Any major upgrade, override change or
extension of the existing risk exception requires explicit developer approval.

### Phase C SQL verification matrix

| Area | Required verification alongside the relevant feature |
| --- | --- |
| Valid graph and identities | Build valid fictional prerequisite records for all nine models with explicit UUIDs. Verify primary keys, generated unique indexes and their matter/document scope, nullable respondent-number uniqueness, required fields, enum/datatype rejection, represented-client default, and preserved unknown event date/time. |
| Relationships and checks | Exercise each same-matter composite foreign key and missing-parent rejection with other prerequisites valid. Verify restrictive parent deletes/key updates, positive version numbers, applicant/respondent null and numbering rules, and rejection of self-links with successful distinct-version controls. |
| Represented client | Exercise insertion and update rejection by the partial unique index, with cross-matter and unrepresented-party controls. |
| Immutable versions | Reject updates, no-op updates, metadata/content changes, upsert updates and deletes, including unreferenced versions. Verify failed multi-row operations preserve originals. Insert a later version and reopen the original byte for byte at its exact tuple. |
| Fixture storage | Verify before/after-D07 counts of 5/6 logical documents, 6/7 versions, 2/2 court events, and 2/3 event records. Preserve D01–D06 and the original notice. |
| Privilege and failure isolation | Verify real owner/runner grants and forbidden operations. Require exact SQLSTATE and applicable constraint/function identifiers with transaction/savepoint recovery. Distinguish privilege, foreign-key and trigger rejection. Roll back each test and clean up without suppressing triggers or deleting immutable versions. |
| Execution evidence | Run complete SQL and compiler checks with fresh owned resources locally and in CI. Retain machine-readable results and cleanup evidence. Privileged trigger disabling, `TRUNCATE` and schema drops are outside the row trigger's protection. |

### Historical Milestone 1 foundations

The M0 foundation originated at `052aff3`. The earlier Node/npm checks matched
declared versions. `npm run db:config` passed, Compose reported a healthy
development database, and the bounded read-only Prisma connection checker
reached the intended database and role. These are historical development checks.
The nine-model schema originated at `5592577`. Earlier Prisma validation,
generation and registry TypeScript checks passed. The static SQL review found no
blockers, and `d7c473b` committed the initial migration and migration lock.
Roadmap/research integration originated at `2835371`, offline infrastructure at
`795639d`, credential-free generation at `dd46038`, and Docker tooling at
`614e711`. PR #1 integrated the model and verification infrastructure at
`a4673fe`. Its completed feature branch was removed locally and remotely.
The full historical roadmap remains available at `c8867d1:docs/roadmap.md`.

### Briefing repeatability evidence

For each demonstration question, compare its own identical repeat under the
same user, matter, evidence and recorded runtime/model settings, both before
and after D07. Match all required structured fields and source sets, including
authorized metadata provenance, D01 dispute, D02 held session and uncertainty,
D03/D07 hearing and supersession, D06 version and changes, D05 approval of the
exact D04/v1 target, and the absence of evidence establishing dispatch or v2
approval. Match normalized attention gaps and affected parties or versions.
Compare citation sets independently of presentation order and reopen every
citation on every run. Wording can vary within the same supported claims and
gap statuses. Keep this repeatability check alongside the fixture's separate
before/after-D07 change check.

M2 adds backend/HTTP behavior and per-matter authorization checks; M3 adds CLI
integration; M4 adds MCP contracts/authorization; M5 adds agent grounding and
evaluation; M6 verifies applicable demonstration and release readiness. Each
extension records actual commands, files, counts, artifacts, and limitations,
with failure on setup errors, missing tests, or cleanup errors. Existing
application authorization and read-only agent boundaries remain unchanged.
