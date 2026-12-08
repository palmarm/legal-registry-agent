import { readFileSync, writeFileSync, closeSync } from "node:fs";
import { spawn } from "node:child_process";
const [role, root, mode] = process.argv.slice(2);
const fields = readFileSync("/proc/self/stat", "utf8").split(/\) /).at(-1).trim().split(/\s+/);
const identity = { pid: process.pid, group: Number(fields[2]), session: Number(fields[3]), start: fields[19] };
writeFileSync(`${root}/${role}.json`, JSON.stringify(identity));
if (role === "single") console.log("fixture-ready");
else {
  process.on("SIGTERM", () => {
    writeFileSync(`${root}/${role}-term`, "received");
    if (role === "leader" || mode === "graceful") process.exit(0);
  });
  if (role === "leader") {
    const child = spawn(process.execPath, [new URL(import.meta.url).pathname, "descendant", root, mode],
      { stdio: ["ignore", "inherit", "inherit", "ipc"] });
    child.once("message", () => console.log("fixture-ready"));
  } else {
    if (mode !== "pipes") { closeSync(1); closeSync(2); }
    process.send("ready", () => process.disconnect());
  }
  setInterval(() => {}, 1000);
}
