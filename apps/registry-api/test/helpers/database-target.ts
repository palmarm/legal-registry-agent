import * as z from "zod";

const runIdSchema = z.string().length(32).regex(
  /^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/,
);
const endpointShape = {
  runId: runIdSchema,
  host: z.literal("127.0.0.1"),
  port: z.number().int().min(1).max(65535),
};
const passwordSchema = z.string().refine(
  password => /\S/u.test(password) && !password.includes("\0"),
);
const roleSchema = z.strictObject({
  username: z.string(),
  password: passwordSchema,
}).readonly();
const expectedSchema = z.strictObject(endpointShape).readonly();
const targetSchema = z.strictObject({
  ...endpointShape,
  database: z.string(),
  migrationRole: roleSchema,
  testRole: roleSchema,
}).readonly();

export type ExpectedRunContext = z.infer<typeof expectedSchema>;
export type ValidatedDatabaseTarget = z.infer<typeof targetSchema>;

const messages = {
  INVALID_EXPECTED_CONTEXT: "Expected database context is invalid.",
  INVALID_DATABASE_TARGET: "Database target configuration is invalid.",
  RESERVED_PORT: "Database target port is reserved.",
  TARGET_CONTEXT_MISMATCH: "Database target does not match the expected context.",
  INVALID_RESOURCE_NAME: "Database resource names are invalid.",
} as const;

export type DatabaseTargetErrorCode = keyof typeof messages;

export class DatabaseTargetValidationError extends Error {
  readonly code: DatabaseTargetErrorCode;

  constructor(code: DatabaseTargetErrorCode) {
    super(messages[code]);
    this.name = "DatabaseTargetValidationError";
    this.code = code;
  }
}

function snapshotRecord(input: unknown): Record<string, unknown> {
  if (typeof input !== "object" || input === null) throw new Error();
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) throw new Error();
  const snapshot: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(input)) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (
      typeof key !== "string" ||
      !descriptor?.enumerable ||
      !Object.hasOwn(descriptor, "value")
    ) throw new Error();
    snapshot[key] = descriptor.value;
  }
  return snapshot;
}

function parseConfiguration<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
  code: DatabaseTargetErrorCode,
  nestedRecords: readonly string[] = [],
): z.output<Schema> {
  // Keep library issues and exceptions from input access inside this boundary.
  try {
    const snapshot = snapshotRecord(input);
    for (const key of nestedRecords) snapshot[key] = snapshotRecord(snapshot[key]);
    const result = schema.safeParse(snapshot);
    if (result.success) return result.data;
  } catch {
    // Inspection failures must not disclose their exception or supplied values.
  }
  throw new DatabaseTargetValidationError(code);
}

function rejectReservedPort(port: number): void {
  if (port === 5432 || port === 5433 || port === 5434) {
    throw new DatabaseTargetValidationError("RESERVED_PORT");
  }
}

export function validateDatabaseTarget(
  input: unknown,
  expected: unknown,
): ValidatedDatabaseTarget {
  // The caller supplies this independently. Parse a frozen snapshot first.
  const context = parseConfiguration(expectedSchema, expected, "INVALID_EXPECTED_CONTEXT");
  rejectReservedPort(context.port);
  const target = parseConfiguration(
    targetSchema, input, "INVALID_DATABASE_TARGET", ["migrationRole", "testRole"],
  );
  rejectReservedPort(target.port);
  if (
    target.runId !== context.runId ||
    target.host !== context.host ||
    target.port !== context.port
  ) {
    throw new DatabaseTargetValidationError("TARGET_CONTEXT_MISMATCH");
  }
  if (
    target.database !== `legal_registry_test_${context.runId}` ||
    target.migrationRole.username !== `legal_registry_owner_${context.runId}` ||
    target.testRole.username !== `legal_registry_runner_${context.runId}`
  ) {
    throw new DatabaseTargetValidationError("INVALID_RESOURCE_NAME");
  }
  return target;
}

export function withValidatedDatabaseTarget<Result>(
  input: unknown,
  expected: unknown,
  action: (target: ValidatedDatabaseTarget) => Result,
): Result {
  const target = validateDatabaseTarget(input, expected);
  return action(target);
}
