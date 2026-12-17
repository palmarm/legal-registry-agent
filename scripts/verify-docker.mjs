import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createWriteStream, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { finished } from "node:stream";
import { fileURLToPath } from "node:url";
import { digest, inspectReport, workspaceInventory } from "./verify-container.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const changes = new Set([
  "Dockerfile.verify", ".dockerignore", "scripts/verify-container.mjs", "scripts/verify-docker.mjs",
  "docs/development-setup.md", "docs/testing.md", "README.md", "package.json", ".npmrc",
  ".github/workflows/ci.yml", "scripts/verify-ci.mjs", "docs/roadmap.md",
  "scripts/test/run.mjs",
  "scripts/test/unit/verify-container.test.mjs", "scripts/test/unit/verify-docker.test.mjs",
  "scripts/test/integration/process-lifecycle.test.mjs", "scripts/test/integration/npm-policy.test.mjs",
  "scripts/test/fixtures/common.mjs", "scripts/test/fixtures/report.mjs", "scripts/test/fixtures/snapshot.mjs",
  "scripts/test/fixtures/mock-docker.mjs", "scripts/test/fixtures/host-driver.mjs",
  "scripts/test/fixtures/process-case.mjs", "scripts/test/fixtures/process-actor.mjs", "scripts/test/fixtures/subreaper.py",
]);
const forbidden = path => path !== ".npmrc" && (path.split("/").some(part =>
  [".git", "node_modules", ".vitest", ".prisma", "dist", "coverage", ".cache", ".npmrc", ".aws", ".ssh"].includes(part) ||
  part === ".env" || part.startsWith(".env.") && path !== ".env.example" || /\.(pem|key)$/.test(part)) ||
  path.includes("/src/generated/"));

function git(project, args) {
  const result = spawnSync("git", ["-C", project, ...args], { maxBuffer: 8 * 1024 * 1024 });
  assert(result.status === 0, "Git source inspection failed.");
  return result.stdout;
}

// Validate all components before opening an overlay. This is not an atomic snapshot
// against a concurrent writer; the developer must keep reviewed inputs quiescent.
export function containedFile(project, path) {
  const base = realpathSync(project);
  assert(!isAbsolute(path) && path.split(/[\\/]/).every(part => part && part !== "." && part !== ".."),
    "Invalid source path.");
  let current = base;
  const parts = path.split("/");
  for (const [index, part] of parts.entries()) {
    current = join(current, part);
    const info = lstatSync(current);
    assert(!info.isSymbolicLink() && (index === parts.length - 1 ? info.isFile() : info.isDirectory()),
      "Symlink or unexpected source type.");
  }
  const canonical = realpathSync(current);
  const inside = relative(base, canonical);
  assert(inside && !isAbsolute(inside) && inside !== ".." && !inside.startsWith(`..${sep}`),
    "Source escapes repository.");
  return canonical;
}

// Each Linux operation owns a new process group, including inherited pipe holders.
// Never signal the host helper's group. Daemon resources still need explicit cleanup.
export function runOperation(command, args, { env, cwd, log, output, capture = false,
  quiet = false, allowFailure = false, signal, timeout = 900_000, grace = 5_000, drain = 2_000 } = {}) {
  return new Promise((done, reject) => {
    let child, closed = false, logDone = !log && !output, settled = false, stdout = "", failure;
    let terminationDone = true;
    const secondary = [];
    const timers = new Set();
    const later = (callback, ms) => { const timer = setTimeout(callback, ms); timers.add(timer); return timer; };
    const logStream = output ?? (log ? createWriteStream(log) : undefined);
    const record = (kind, error) => {
      const entry = { kind, code: error?.code };
      if (!failure) failure = Object.assign(new Error(`Operation ${kind}.`), { kind, code: entry.code, secondary });
      else secondary.push(entry);
    };
    const finish = () => {
      if (settled || !closed || !logDone || !terminationDone) return;
      settled = true;
      for (const timer of timers) clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      if (failure) reject(failure);
      else done({ code: child.exitCode ?? 1, signal: child.signalCode, stdout: stdout.trim() });
    };
    const send = name => {
      // Only the positive PID returned by our detached Linux spawn identifies
      // the owned group. An absent direct child does not imply an empty group.
      const group = child?.pid;
      if (!Number.isInteger(group) || group <= 1 || group === process.pid) return false;
      try { process.kill(-group, name); }
      catch (error) {
        if (error.code === "ESRCH") return false;
        secondary.push({ kind: "signal", code: error.code });
      }
      return true;
    };
    const finishTermination = () => {
      terminationDone = true;
      finish();
      if (settled) return;
      later(() => {
        // Bound pipe/log completion even if a child escaped the owned group.
        record("termination-incomplete");
        child?.stdout?.destroy(); child?.stderr?.destroy();
        child?.unref(); // Do not retain an unresponsive child handle after the hard deadline.
        logStream?.destroy();
        closed = true; logDone = true;
        finish();
      }, drain);
    };
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      terminationDone = false;
      if (!send("SIGTERM")) {
        finishTermination();
        return;
      }
      later(() => {
        send("SIGKILL");
        // Child/log closure cannot discharge group escalation: a silent
        // descendant may still be alive. Settle only after this responsibility.
        finishTermination();
      }, grace);
    };
    const fail = (kind, error) => { record(kind, error); stop(); finish(); };
    const cancel = () => fail("cancelled");
    // finished registers error/finish/close handlers before the stream can fail.
    if (logStream) finished(logStream, { readable: false }, error => {
      logDone = true;
      if (error) fail("logging", error);
      else finish();
    });
    if (signal?.aborted) { record("cancelled"); closed = true; logStream?.end(); finish(); return; }
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      child = spawn(command, args, { env, cwd, detached: true, stdio: ["ignore", "pipe", "pipe"] });
      const consume = (stream, target, collect) => stream.on("data", bytes => {
        if (collect) stdout += bytes;
        else if (!quiet) target.write(bytes);
        if (logStream && !logStream.destroyed && !logStream.write(bytes)) {
          stream.pause(); logStream.once("drain", () => stream.resume());
        }
      });
      child.stdout.on("error", error => fail("stdio", error));
      child.stderr.on("error", error => fail("stdio", error));
      consume(child.stdout, process.stdout, capture);
      consume(child.stderr, process.stderr, false);
      child.once("error", error => fail("process", error));
      child.once("exit", code => {
        // A failed leader can leave descendants alive even after its pipes close.
        if (code !== 0 && !allowFailure) fail("command", { code: code ?? undefined });
        // close may never arrive while a descendant retains stdout/stderr.
        later(() => { if (!settled && (!closed || !logDone)) fail("completion-timeout"); }, drain);
      });
      child.once("close", () => { closed = true; logStream?.end(); finish(); });
      later(() => fail("timeout"), timeout);
    } catch (error) {
      closed = true; logStream?.end(); fail("process", error);
    }
  });
}

// Baseline blobs plus only the explicitly reviewed working-tree overlay.
export function prepareContext(project, context) {
  const baseline = git(project, ["rev-parse", "HEAD"]).toString().trim();
  const modified = git(project, ["diff", "HEAD", "--name-only", "-z"]).toString().split("\0").filter(Boolean);
  assert(modified.every(path => changes.has(path)), "Unapproved tracked changes; review before building.");
  const tracked = git(project, ["ls-tree", "-r", "--name-only", "-z", baseline]).toString().split("\0").filter(Boolean);
  const paths = new Set([...tracked, ...changes]);
  const files = {};
  const overlay = [];
  for (const path of paths) {
    if (forbidden(path)) continue;
    let bytes;
    if (changes.has(path)) {
      bytes = readFileSync(containedFile(project, path));
      overlay.push(path);
    } else {
      bytes = git(project, ["show", `${baseline}:${path}`]);
    }
    if (path === ".npmrc") {
      assert(bytes.toString() === "strict-allow-scripts=true\n", "Unexpected root npm policy content.");
    }
    const destination = join(context, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, bytes);
    files[path] = digest(bytes);
    assert(digest(readFileSync(destination)) === files[path], "Snapshot copy hash mismatch.");
  }
  const workspaces = workspaceInventory(context, files);
  const manifest = { baseline, overlay, files, workspaces };
  const bytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(join(context, "verification-source.json"), bytes);
  return { manifest, sourceSha256: digest(bytes) };
}

export async function main({ project = root, dockerCommand = "docker", operationOptions = {} } = {}) {
  const runId = randomUUID();
  const name = `legal-registry-verify-${runId}`;
  const image = `legal-registry-verify:${runId}`;
  const temporary = mkdtempSync(join(tmpdir(), "legal-registry-verify-"));
  const context = join(temporary, "context");
  const artifacts = join(project, "apps/registry-api/.vitest/docker", runId);
  const host = {
    runId, startedAt: Date.now(), artifacts,
    build: "not_run", tests: "not_run", extraction: "not_run", cleanup: {},
  };
  let primary = 0;
  let created = false;
  let buildAttempted = false;
  const cancellation = new AbortController();
  const environment = {
    PATH: process.env.PATH, HOME: temporary, DOCKER_CONFIG: join(temporary, "docker"),
    DOCKER_HOST: "unix:///var/run/docker.sock", DOCKER_BUILDKIT: "1",
  };
  const plugin = join(process.env.DOCKER_CONFIG ?? join(process.env.HOME, ".docker"), "cli-plugins/docker-buildx");
  const interrupt = () => { primary ||= 130; cancellation.abort(); };
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  const docker = (args, { log, ...options } = {}) => runOperation(dockerCommand, args, {
    env: environment, signal: cancellation.signal, ...options, ...operationOptions,
    log: log ? join(artifacts, log) : undefined,
  });
  try {
    mkdirSync(context);
    mkdirSync(dirname(artifacts), { recursive: true });
    mkdirSync(artifacts, { mode: 0o700 });
    mkdirSync(join(environment.DOCKER_CONFIG, "cli-plugins"), { recursive: true });
    if (existsSync(plugin)) symlinkSync(plugin, join(environment.DOCKER_CONFIG, "cli-plugins/docker-buildx"));
    const snapshot = prepareContext(project, context);
    host.sourceSha256 = snapshot.sourceSha256;
    host.baseline = snapshot.manifest.baseline;
    writeFileSync(join(artifacts, "source-manifest.json"), JSON.stringify(snapshot.manifest, null, 2) + "\n");
    console.log(`Verification run: ${runId}; snapshot files: ${Object.keys(snapshot.manifest.files).length}`);
    host.dockerVersion = (await docker(["version", "--format", "{{.Server.Version}}"], { capture: true })).stdout;
    buildAttempted = true;
    host.build = "running";
    await docker(["build", "--pull", "--no-cache", "--platform", "linux/amd64", "--progress", "plain",
      "--file", join(context, "Dockerfile.verify"), "--tag", image,
      "--label", `legal-registry.verify.run=${runId}`, context], { log: "build.log" });
    host.build = "passed";
    host.imageId = (await docker(["image", "inspect", "--format", "{{.Id}}", image], { capture: true })).stdout;
    await docker(["create", "--name", name, "--platform", "linux/amd64", "--init", "--network", "none",
      "--user", "1000:1000", "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true",
      "--pids-limit", "256", "--label", `legal-registry.verify.run=${runId}`,
      "--env", `VERIFY_RUN_ID=${runId}`, "--env", `VERIFY_SOURCE_SHA256=${snapshot.sourceSha256}`, image]);
    created = true;
    const inspection = JSON.parse((await docker(["inspect", name], { capture: true })).stdout)[0];
    const policy = inspection.HostConfig;
    assert(inspection.Config.User === "1000:1000" && policy.NetworkMode === "none" &&
      policy.CapDrop.includes("ALL") && policy.SecurityOpt.some(option => /^no-new-privileges[:=]true$/.test(option)) &&
      !policy.Privileged && inspection.Mounts.length === 0 &&
      !Object.keys(policy.PortBindings ?? {}).length, "Unexpected runtime security settings.");
    host.security = { user: inspection.Config.User, network: policy.NetworkMode, capDrop: policy.CapDrop,
      securityOpt: policy.SecurityOpt, privileged: policy.Privileged, mounts: inspection.Mounts.length };
    const attached = await docker(["start", "--attach", name], { log: "runtime.log", allowFailure: true, timeout: 600_000 });
    const state = JSON.parse((await docker(["inspect", "--format", "{{json .State}}", name], { capture: true })).stdout);
    assert(state.Status === "exited", "Container did not stop normally.");
    host.containerExitCode = state.ExitCode;
    primary = state.ExitCode || attached.code;
    await docker(["cp", `${name}:/workspace/verification-assets.json`, join(artifacts, "assets.json")]);
    await docker(["cp", `${name}:/evidence/run.json`, join(artifacts, "run.json")]);
    const run = JSON.parse(readFileSync(join(artifacts, "run.json"), "utf8"));
    assert(run.runId === runId && run.sourceSha256 === snapshot.sourceSha256 &&
      run.exitCode === state.ExitCode && run.finishedAt >= run.startedAt, "Runtime evidence identity mismatch.");
    assert(run.assetsSha256 === digest(readFileSync(join(artifacts, "assets.json"))), "Prepared asset evidence mismatch.");
    if (run.steps.offline.status === "not_run") {
      host.tests = "not_run";
      assert(primary !== 0, "Tests skipped without a verification failure.");
    } else {
      await docker(["cp", `${name}:/workspace/apps/registry-api/.vitest/offline.json`, join(artifacts, "offline.json")]);
      const bytes = readFileSync(join(artifacts, "offline.json"));
      assert(run.report?.sha256 === digest(bytes), "Extracted report integrity mismatch.");
      host.tests = inspectReport(JSON.parse(bytes), run.steps.offline.startedAt, run.steps.offline.finishedAt, run.inventory.files);
      host.extraction = "passed";
      assert(host.tests.success && primary === 0, "Tests failed; current evidence retained.");
    }
    host.extraction = "passed";
  } catch (error) {
    primary ||= error.kind === "cancelled" ? 130 : error.kind === "timeout" ? 124 :
      error.kind === "command" && Number.isInteger(error.code) && error.code > 0 ? error.code : 1;
    host.failureKind = error.kind ?? "verification-or-evidence";
    host.failureCode = error.code;
    host.secondaryFailures = error.secondary ?? [];
    if (host.build === "running") host.build = "failed";
    host.failure = "Verification, setup, or required evidence handling failed; inspect available logs.";
    console.error(host.failure);
  } finally {
    // Cleanup ignores the interrupted-run flag but still verifies resource ownership.
    const cleanup = args => runOperation(dockerCommand, args, { env: environment, capture: true, quiet: true,
      timeout: 30_000, grace: 2_000, drain: 1_000, ...operationOptions });
    try {
      const found = await cleanup(["container", "ls", "--all", "--filter", `name=^/${name}$`, "--format", "{{.ID}}"]);
      assert(found.code === 0, "Cannot establish container cleanup state.");
      if (found.stdout.trim()) {
        const owner = await cleanup(["inspect", "--format", '{{index .Config.Labels "legal-registry.verify.run"}}', name]);
        assert(owner.code === 0 && owner.stdout.trim() === runId, "Container ownership mismatch.");
        assert((await cleanup(["rm", "--force", name])).code === 0, "Container removal failed.");
        host.cleanup.container = "removed";
      } else host.cleanup.container = created ? "already_absent" : "not_created";
    } catch (error) { host.cleanup.containerFailure = error.kind ?? "ownership-or-removal"; primary ||= 1; }
    try {
      if (buildAttempted) {
        const foundImage = await cleanup(["image", "ls", "--quiet", image]);
        assert(foundImage.code === 0, "Cannot establish image cleanup state.");
        if (foundImage.stdout.trim()) {
          const owner = await cleanup(["image", "inspect", "--format", '{{index .Config.Labels "legal-registry.verify.run"}}', image]);
          assert(owner.code === 0 && owner.stdout.trim() === runId, "Image ownership mismatch.");
          assert((await cleanup(["image", "rm", "--no-prune", image])).code === 0, "Image tag removal failed.");
          host.cleanup.image = "removed";
        } else host.cleanup.image = "not_created";
      }
    } catch (error) { host.cleanup.imageFailure = error.kind ?? "ownership-or-removal"; primary ||= 1; }
    try {
      rmSync(temporary, { recursive: true, force: true });
      host.cleanup.temporary = "removed";
    } catch { host.cleanup.temporary = "failed"; primary ||= 1; }
    process.removeListener("SIGINT", interrupt);
    process.removeListener("SIGTERM", interrupt);
    host.finishedAt = Date.now();
    host.exitCode = primary;
    process.exitCode = primary;
    if (existsSync(artifacts)) writeFileSync(join(artifacts, "host.json"), JSON.stringify(host, null, 2) + "\n");
    console.log(`Verification ${primary === 0 ? "passed" : "failed"}; evidence: ${artifacts}`);
    process.exitCode = primary;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error("Verification setup failed."); process.exitCode ||= 1; });
}
