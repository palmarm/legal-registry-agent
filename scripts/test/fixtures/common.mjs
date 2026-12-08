import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const project = fileURLToPath(new URL("../../../", import.meta.url));
export const put = (path, bytes) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
};
export const json = path => JSON.parse(readFileSync(path, "utf8"));
export function temporary(t, beforeRemoval = () => {}) {
  const root = mkdtempSync(join(tmpdir(), "registry-tooling-"));
  t.after(() => {
    try { beforeRemoval(root); }
    finally { rmSync(root, { recursive: true, force: true }); }
    assert(!existsSync(root), "Temporary fixture was not removed.");
  });
  return root;
}
export function environment(root) {
  for (const name of ["user.npmrc", "global.npmrc"]) put(join(root, name), "");
  return {
    PATH: process.env.PATH, HOME: root, TMPDIR: root, NO_COLOR: "1",
    npm_config_userconfig: join(root, "user.npmrc"),
    npm_config_globalconfig: join(root, "global.npmrc"),
    npm_config_cache: join(root, "cache"), npm_config_offline: "true",
    npm_config_audit: "false", npm_config_fund: "false", npm_config_update_notifier: "false",
  };
}
export function command(file, args, { cwd, env = environment(cwd), timeout = 60_000 } = {}) {
  return new Promise((done, reject) => {
    execFile(file, args, { cwd, env, timeout, killSignal: "SIGKILL", maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error && typeof error.code !== "number") return reject(error);
        done({ code: error?.code ?? 0, stdout, stderr });
      });
  });
}
