import * as z from "zod";

export const restrictedConnection = z.strictObject({
  runId: z.string().length(32).regex(/^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/),
  host: z.literal("127.0.0.1"),
  port: z.number().int().min(1).max(65535).refine(port => ![5432, 5433, 5434].includes(port)),
  database: z.string(),
  user: z.string(),
  password: z.string().length(64).regex(/^[0-9a-f]+$/),
}).refine(target => target.database === `legal_registry_test_${target.runId}` &&
  target.user === `legal_registry_runner_${target.runId}`);

export const migrationTests = [
  "uses only a restricted runner connection and its run identity",
  "reads the migrated Matter table through the restricted role",
] as const;

export const matterApiTests = [
  "authenticates a provisioned user without revealing credentials",
  "rejects missing, tampered, expired and incorrectly scoped access tokens",
  "resolves current-user permission from PostgreSQL on every creation",
  "creates the fictional matter and exactly one creator membership",
  "rejects invalid and forged matter requests and duplicate references",
  "rolls back the matter and parties if creator membership fails",
  "bounds login attempts and active password checks",
  "bounds database connection and application shutdown",
  "rejects ill-formed Unicode without writes and preserves valid Unicode",
  "rejects malformed JSON bytes without writes and preserves literal replacement characters",
  "rejects malformed login bytes without credential disclosure",
] as const;

export const matterSqlTest = "enforces matter, numbering, membership and represented-client SQL rules";
export const requiredWorkerSuites: Readonly<Record<string, readonly string[]>> = {
  "migrations.test.ts": migrationTests,
  "matter-creation.test.ts": matterApiTests,
  "matter-constraints.test.ts": [matterSqlTest],
};
export const requiredWorkerTests = Object.values(requiredWorkerSuites).flat();
