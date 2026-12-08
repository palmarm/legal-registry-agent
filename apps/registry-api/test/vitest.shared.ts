import { defineConfig } from "vitest/config";

export function registryTestConfig(suite: "offline" | "database") {
  return defineConfig({
    // Never load development .env files, including from a caller's working directory.
    envDir: false,
    test: {
      environment: "node",
      include: [`test/${suite}/**/*.test.ts`],
      globals: false,
      pool: "forks",
      isolate: true,
      fileParallelism: false,
      maxWorkers: 1,
      clearMocks: true,
      restoreMocks: true,
      unstubEnvs: true,
      unstubGlobals: true,
      allowOnly: false,
      passWithNoTests: false,
      setupFiles: [],
      globalSetup: [],
      testTimeout: 30_000,
      reporters: ["default", "json"],
      outputFile: { json: `.vitest/${suite}.json` },
    },
  });
}
