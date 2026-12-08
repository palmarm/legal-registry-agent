// Executed by a generated shim; never talks to Docker, sockets or a database.
import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { digest } from "../../verify-container.mjs";
import { report } from "./report.mjs";
const [configPath, ...args] = process.argv.slice(2);
const config = JSON.parse(readFileSync(configPath));
const statePath = configPath + ".state";
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath)) : {};
const save = () => writeFileSync(statePath, JSON.stringify(state));
appendFileSync(configPath + ".calls", JSON.stringify(args) + "\n");
const value = flag => args[args.indexOf(flag) + 1];
const say = value => console.log(typeof value === "string" ? value : JSON.stringify(value));
const fail = code => process.exit(code);
if (args[0] === "version") say("mock-only");
else if (args[0] === "build") {
  state.runId = value("--label").split("=")[1]; state.image = true; save();
  if (config.scenario === "command-cleanup") fail(7);
  if (["timeout", "cancelled"].includes(config.scenario)) {
    state.active = { pid: process.pid, start: readFileSync("/proc/self/stat", "utf8").split(/\) /).at(-1).split(" ")[19] }; save();
    if (config.scenario === "cancelled") process.kill(process.ppid, "SIGINT");
    process.on("SIGTERM", () => {}); setInterval(() => {}, 1000);
  }
} else if (args[0] === "image" && args[1] === "inspect") say(args.includes("--format") && value("--format").includes("Labels") ? state.runId : "mock-image");
else if (args[0] === "image" && args[1] === "ls") { if (state.image) say("mock-image"); }
else if (args[0] === "image" && args[1] === "rm") { state.image = false; save(); }
else if (args[0] === "create") {
  state.created = true;
  state.sourceSha256 = args.find(value => value.startsWith("VERIFY_SOURCE_SHA256=")).split("=")[1]; save();
} else if (args[0] === "inspect") {
  if (!args.includes("--format")) say([{ Config: { User: "1000:1000" }, HostConfig: {
    NetworkMode: "none", CapDrop: ["ALL"], SecurityOpt: ["no-new-privileges:true"], Privileged: false,
  }, Mounts: [] }]);
  else if (value("--format").includes("Labels")) say(config.scenario === "ownership" ? "unrelated-run" : state.runId);
  else say({ Status: "exited", ExitCode: 0 });
} else if (args[0] === "start") {
  const now = Date.now(); const result = report(); result.startTime = now;
  const bytes = config.scenario === "malformed-report" ? "{" : JSON.stringify(result);
  const assets = JSON.stringify({ fictional: true });
  state.assets = assets; state.report = bytes;
  state.run = JSON.stringify({ runId: state.runId, sourceSha256: state.sourceSha256, exitCode: 0,
    startedAt: now - 5, finishedAt: now + 5, assetsSha256: digest(assets),
    inventory: { files: [result.testResults[0].name] },
    steps: { offline: { status: "passed", startedAt: now - 5, finishedAt: now + 5 } },
    report: { sha256: digest(bytes) },
  }); save();
} else if (args[0] === "cp") {
  if (args[1].endsWith("offline.json") && config.scenario === "missing-report") fail(9);
  const bytes = args[1].endsWith("offline.json") ? state.report : args[1].endsWith("run.json") ? state.run : state.assets;
  writeFileSync(args[2], bytes);
} else if (args[0] === "container") {
  if (config.scenario === "command-cleanup") fail(9);
  if (state.created) say("mock-container");
} else if (args[0] === "rm") { state.created = false; save(); }
else throw new Error("Unexpected mock Docker operation.");
