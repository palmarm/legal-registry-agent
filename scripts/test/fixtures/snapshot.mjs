import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { project, put } from "./common.mjs";

// No commits, index mutations, ignored files, node_modules or development .env.
// The read-only Git metadata link lets actual prepareContext inspect this worktree.
export function sourceProject(root) {
  const archive = spawnSync("git", ["-C", project, "archive", "HEAD"], { maxBuffer: 8 * 1024 * 1024 });
  assert.equal(archive.status, 0);
  assert.equal(spawnSync("tar", ["-xf", "-", "-C", root], { input: archive.stdout }).status, 0);
  symlinkSync(join(project, ".git"), join(root, ".git"));
  const files = [".github/workflows/ci.yml", "scripts/verify-ci.mjs", "docs/roadmap.md",
    "Dockerfile.verify", ".dockerignore", ".npmrc", "package.json", "README.md",
    "scripts/verify-container.mjs", "scripts/verify-docker.mjs", "docs/testing.md", "docs/development-setup.md"];
  function tests(path) {
    for (const entry of readdirSync(join(project, path), { withFileTypes: true })) {
      const next = `${path}/${entry.name}`;
      if (entry.isDirectory()) tests(next);
      else if (entry.isFile() && /\.(mjs|py)$/.test(next)) files.push(next);
      else assert.fail("Unexpected tooling source input.");
    }
  }
  tests("scripts/test");
  for (const file of files) put(join(root, file), readFileSync(join(project, file)));
  return root;
}
