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

export const requiredWorkerTests = [
  "uses only a restricted runner connection and its run identity",
  "reads the migrated Matter table through the restricted role",
] as const;
