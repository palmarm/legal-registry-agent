import { describe, expect, test, vi } from "vitest";
import {
  DatabaseTargetValidationError,
  validateDatabaseTarget,
  withValidatedDatabaseTarget,
  type DatabaseTargetErrorCode,
} from "../helpers/database-target.ts";

const runId = "123456789abc4def8abc123456789abc";
const otherRunId = "abcdef01234546789abc0123456789ab";
const secret = "fictional-secret-sentinel";
const unexpectedProperty = "fictional-unexpected-property";

function expectedContext() {
  return { runId, host: "127.0.0.1", port: 15432 };
}

function candidate() {
  return {
    ...expectedContext(),
    database: `legal_registry_test_${runId}`,
    migrationRole: { username: `legal_registry_owner_${runId}`, password: "  Fictional! 雨 \t" },
    testRole: { username: `legal_registry_runner_${runId}`, password: "fictional:pass/@?%" },
  };
}

function rejection(input: unknown, expected: unknown, code: DatabaseTargetErrorCode) {
  const action = vi.fn();
  const output = ["log", "info", "warn", "error", "debug"] as const;
  const consoles = output.map(method => vi.spyOn(console, method).mockImplementation(() => {}));
  let error: unknown;
  try {
    withValidatedDatabaseTarget(input, expected, action);
  } catch (caught) {
    error = caught;
  }
  expect(action).not.toHaveBeenCalled();
  expect(error).toBeInstanceOf(DatabaseTargetValidationError);
  const controlled = error as DatabaseTargetValidationError;
  expect(controlled.code).toBe(code);
  expect(controlled.cause).toBeUndefined();
  expect(controlled).not.toHaveProperty("issues");
  const diagnostics = JSON.stringify({
    message: controlled.message,
    error: controlled,
    properties: Object.fromEntries(
      Object.getOwnPropertyNames(controlled).map(key => [key, Reflect.get(controlled, key)]),
    ),
    console: consoles.map(spy => spy.mock.calls),
  });
  expect(diagnostics).not.toContain(secret);
  expect(diagnostics).not.toContain(unexpectedProperty);
  for (const spy of consoles) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }
  return controlled;
}

const invalidRunIds = [
  ["uppercase", runId.toUpperCase()],
  ["hyphenated", "12345678-9abc-4def-8abc-123456789abc"],
  ["short", runId.slice(1)],
  ["long", runId + "a"],
  ["wrong version", runId.slice(0, 12) + "5" + runId.slice(13)],
  ["wrong variant", runId.slice(0, 16) + "7" + runId.slice(17)],
  ["malformed", "g".repeat(32)],
  ["trailing newline", runId + "\n"],
  ["wrong type", 123],
] as const;
const invalidHosts = ["127.0.0.2", "127.1", "localhost", "::1", "192.0.2.1", "127.0.0.1 ", 127, null];
const invalidPorts = ["15432", 1.5, NaN, Infinity, -Infinity, 0, -1, 65536, null, undefined];

describe("database target validation", () => {
  test.each([1, 65535, 15432])("accepts allowed integer port %s with exact names and passwords", port => {
    const input = { ...candidate(), port };
    const result = validateDatabaseTarget(input, { ...expectedContext(), port });
    expect(result).toEqual(input);
    expect(result.migrationRole.password).toBe(input.migrationRole.password);
    expect(result.testRole.password).toBe(input.testRole.password);
  });

  test.each(["8", "9", "a", "b"])("accepts UUIDv4 variant nibble %s", variant => {
    const id = runId.slice(0, 16) + variant + runId.slice(17);
    const input = candidate();
    input.runId = id;
    input.database = `legal_registry_test_${id}`;
    input.migrationRole.username = `legal_registry_owner_${id}`;
    input.testRole.username = `legal_registry_runner_${id}`;
    expect(validateDatabaseTarget(input, { ...expectedContext(), runId: id }).runId).toBe(id);
  });

  test.each(invalidRunIds)("rejects %s run identity in either input", (_label, value) => {
    rejection({ ...candidate(), runId: value }, expectedContext(), "INVALID_DATABASE_TARGET");
    rejection(candidate(), { ...expectedContext(), runId: value }, "INVALID_EXPECTED_CONTEXT");
  });

  test.each(invalidHosts)("rejects unsafe host case %# in either input", host => {
    rejection({ ...candidate(), host }, expectedContext(), "INVALID_DATABASE_TARGET");
    rejection(candidate(), { ...expectedContext(), host }, "INVALID_EXPECTED_CONTEXT");
  });

  test.each(invalidPorts)("rejects invalid port case %# in either input", port => {
    rejection({ ...candidate(), port }, expectedContext(), "INVALID_DATABASE_TARGET");
    rejection(candidate(), { ...expectedContext(), port }, "INVALID_EXPECTED_CONTEXT");
  });

  test.each([5432, 5433, 5434])("rejects protected port %s in either input", port => {
    rejection({ ...candidate(), port }, expectedContext(), "RESERVED_PORT");
    rejection(candidate(), { ...expectedContext(), port }, "RESERVED_PORT");
  });

  test("rejects independently valid mismatched run and endpoint", () => {
    rejection(candidate(), { ...expectedContext(), runId: otherRunId }, "TARGET_CONTEXT_MISMATCH");
    rejection(candidate(), { ...expectedContext(), port: 15433 }, "TARGET_CONTEXT_MISMATCH");
  });

  test.each(["database", "migrationRole", "testRole"] as const)("rejects wrong complete names for %s", field => {
    for (const name of [
      secret, "legal_registry_dev", "postgres", "template0", "template1",
      `lr_test_${runId}`, `legal_registry_test_${otherRunId}`,
      candidate().database + "_extra", candidate().migrationRole.username,
      candidate().testRole.username,
    ]) {
      const input = candidate();
      if (field === "database") {
        if (name === input.database) continue;
        input.database = name;
      } else {
        if (name === input[field].username) continue;
        input[field].username = name;
      }
      rejection(input, expectedContext(), "INVALID_RESOURCE_NAME");
    }
  });

  test("rejects swapped roles", () => {
    const input = candidate();
    [input.migrationRole, input.testRole] = [input.testRole, input.migrationRole];
    rejection(input, expectedContext(), "INVALID_RESOURCE_NAME");
  });

  test.each([null, 123, false, {}, []])("rejects invalid database type case %#", database => {
    rejection({ ...candidate(), database }, expectedContext(), "INVALID_DATABASE_TARGET");
  });

  test.each(["migrationRole", "testRole"] as const)("rejects invalid credentials for %s", role => {
    for (const password of ["", " \t\n", "\u2003", "fictional\0password", null, 123, {}, undefined]) {
      const input = { ...candidate(), [role]: { ...candidate()[role], password } };
      rejection(input, expectedContext(), "INVALID_DATABASE_TARGET");
    }
    for (const username of [null, 123, {}, undefined]) {
      rejection({ ...candidate(), [role]: { ...candidate()[role], username } },
        expectedContext(), "INVALID_DATABASE_TARGET");
    }
  });

  test.each(Object.keys(candidate()))("rejects missing target field %s", field => {
    const input: Record<string, unknown> = candidate();
    delete input[field];
    rejection(input, expectedContext(), "INVALID_DATABASE_TARGET");
  });

  test.each(["runId", "host", "port"])("rejects missing expected field %s", field => {
    const expected: Record<string, unknown> = expectedContext();
    delete expected[field];
    rejection(candidate(), expected, "INVALID_EXPECTED_CONTEXT");
  });

  test.each([undefined, null, false, 42, secret, []])("rejects non-object input case %# independently", value => {
    rejection(value, expectedContext(), "INVALID_DATABASE_TARGET");
    rejection(candidate(), value, "INVALID_EXPECTED_CONTEXT");
  });

  test.each(["migrationRole", "testRole"] as const)("rejects missing or malformed %s", role => {
    for (const value of [null, false, secret, [], {}, { username: secret }, { password: secret }]) {
      rejection({ ...candidate(), [role]: value }, expectedContext(), "INVALID_DATABASE_TARGET");
    }
  });

  test.each(["extra", secret, "connectionString", "DATABASE_URL", "options", "ssl", "service"])(
    "rejects unknown property case %# at every object level", property => {
      const extra = { [property]: secret };
      rejection({ ...candidate(), ...extra }, expectedContext(), "INVALID_DATABASE_TARGET");
      rejection(candidate(), { ...expectedContext(), ...extra }, "INVALID_EXPECTED_CONTEXT");
      for (const role of ["migrationRole", "testRole"] as const) {
        rejection({ ...candidate(), [role]: { ...candidate()[role], ...extra } },
          expectedContext(), "INVALID_DATABASE_TARGET");
      }
    },
  );

  test("rejects throwing input access without exposing its exception", () => {
    const input = { get runId() { throw new Error(secret); } };
    rejection(input, expectedContext(), "INVALID_DATABASE_TARGET");
    rejection(candidate(), input, "INVALID_EXPECTED_CONTEXT");
  });

  test("rejects candidate accessors before they can mutate expected context", () => {
    const expected = expectedContext();
    const input = candidate();
    Object.defineProperty(input, "port", {
      enumerable: true,
      get() { expected.port = 15433; return 15433; },
    });
    rejection(input, expected, "INVALID_DATABASE_TARGET");
    expect(expected.port).toBe(15432);
  });

  test("rejects invalid expected context before accessing the candidate", () => {
    const read = vi.fn(() => runId);
    const input = { get runId() { return read(); } };
    rejection(input, { ...expectedContext(), port: "15432" }, "INVALID_EXPECTED_CONTEXT");
    expect(read).not.toHaveBeenCalled();
  });

  test("copies and freezes the root and nested roles", () => {
    const input = candidate();
    const expected = expectedContext();
    const result = validateDatabaseTarget(input, expected);
    expect(result).not.toBe(input);
    expect(result.migrationRole).not.toBe(input.migrationRole);
    expect(result.testRole).not.toBe(input.testRole);
    for (const object of [result, result.migrationRole, result.testRole]) {
      expect(Object.isFrozen(object)).toBe(true);
    }
    input.host = "192.0.2.1";
    input.migrationRole.password = secret;
    input.testRole.username = secret;
    expected.port = 5434;
    expect(result).toEqual(candidate());
    expect(Reflect.set(result, "port", 5434)).toBe(false);
    expect(Reflect.set(result.migrationRole, "password", secret)).toBe(false);
    expect(Reflect.set(result.testRole, "username", secret)).toBe(false);
  });

  test("ignores ambient redirection and rejects missing inputs despite environment values", () => {
    for (const name of [
      "DATABASE_URL", "DIRECT_URL", "POSTGRES_URL", "PGHOST", "PGHOSTADDR", "PGPORT",
      "PGDATABASE", "PGUSER", "PGPASSWORD", "PGSERVICE", "PGSERVICEFILE", "PGOPTIONS",
      "PGPASSFILE", "POSTGRES_HOST", "POSTGRES_PORT", "POSTGRES_DB", "POSTGRES_USER",
      "POSTGRES_PASSWORD",
    ]) vi.stubEnv(name, secret);
    expect(validateDatabaseTarget(candidate(), expectedContext())).toEqual(candidate());
    for (const field of Object.keys(candidate())) {
      const input: Record<string, unknown> = candidate();
      delete input[field];
      rejection(input, expectedContext(), "INVALID_DATABASE_TARGET");
    }
    rejection(candidate(), undefined, "INVALID_EXPECTED_CONTEXT");
  });

  test.each([
    ["INVALID_EXPECTED_CONTEXT", "Expected database context is invalid."],
    ["INVALID_DATABASE_TARGET", "Database target configuration is invalid."],
    ["RESERVED_PORT", "Database target port is reserved."],
    ["TARGET_CONTEXT_MISMATCH", "Database target does not match the expected context."],
    ["INVALID_RESOURCE_NAME", "Database resource names are invalid."],
  ] as const)("keeps the %s message fixed", (code, message) => {
    expect(new DatabaseTargetValidationError(code).message).toBe(message);
  });
});

describe("supported data record boundary", () => {
  const levels = ["expected", "target", "migrationRole", "testRole"] as const;
  function fixture(level: typeof levels[number]) {
    const input = candidate();
    const expected = expectedContext();
    const records = { expected, target: input, migrationRole: input.migrationRole, testRole: input.testRole };
    return {
      input, expected, record: records[level],
      required: level === "expected" || level === "target" ? "runId" : "username",
      code: level === "expected" ? "INVALID_EXPECTED_CONTEXT" : "INVALID_DATABASE_TARGET",
    } as const;
  }

  describe.each(levels)("%s record", level => {
    test("rejects non-enumerable properties, including otherwise permitted fields", () => {
      for (const key of ["connectionString", unexpectedProperty, fixture(level).required]) {
        const f = fixture(level);
        Object.defineProperty(f.record, key, { value: secret, enumerable: false });
        rejection(f.input, f.expected, f.code);
      }
    });

    test("rejects symbol properties regardless of enumerability", () => {
      for (const enumerable of [true, false]) {
        const f = fixture(level);
        Object.defineProperty(f.record, Symbol(unexpectedProperty), { value: secret, enumerable });
        rejection(f.input, f.expected, f.code);
      }
    });

    test("rejects required and unexpected accessors without invoking them", () => {
      for (const key of [fixture(level).required, unexpectedProperty]) {
        for (const kind of ["getter", "setter"] as const) {
          const f = fixture(level);
          const access = vi.fn(() => { throw new Error(secret); });
          const descriptor = kind === "getter" ? { get: access } : { set: access };
          Object.defineProperty(f.record, key, { ...descriptor, enumerable: true });
          rejection(f.input, f.expected, f.code);
          expect(access).not.toHaveBeenCalled();
        }
      }
    });

    test("rejects custom prototypes and inherited required data", () => {
      for (const inherited of [false, true]) {
        const f = fixture(level);
        const prototype = { [f.required]: Reflect.get(f.record, f.required) };
        Object.setPrototypeOf(f.record, prototype);
        if (inherited) Reflect.deleteProperty(f.record, f.required);
        rejection(f.input, f.expected, f.code);
      }
    });

    test("rejects class instances with otherwise valid own data", () => {
      const f = fixture(level);
      class UnsupportedRecord {}
      Object.setPrototypeOf(f.record, UnsupportedRecord.prototype);
      rejection(f.input, f.expected, f.code);
    });
  });

  test.each([false, true])("accepts copied immutable ordinary or null-prototype records case %#", nullPrototype => {
    const input = candidate();
    const expected = expectedContext();
    if (nullPrototype) {
      for (const record of [input, expected, input.migrationRole, input.testRole]) {
        Object.setPrototypeOf(record, null);
      }
    }
    const action = vi.fn(target => {
      expect(target).toEqual(candidate());
      expect(target).not.toBe(input);
      for (const record of [target, target.migrationRole, target.testRole]) {
        expect(Object.isFrozen(record)).toBe(true);
      }
      expect(target.migrationRole).not.toBe(input.migrationRole);
      expect(target.testRole).not.toBe(input.testRole);
      return "fictional-result";
    });
    expect(withValidatedDatabaseTarget(input, expected, action)).toBe("fictional-result");
    expect(action).toHaveBeenCalledOnce();
  });

  test("rejects unsupported built-in records at every object level", () => {
    for (const value of [new Date(0), new Map(), new Set(), /fictional/, () => {}]) {
      rejection(value, expectedContext(), "INVALID_DATABASE_TARGET");
      rejection(candidate(), value, "INVALID_EXPECTED_CONTEXT");
      for (const role of ["migrationRole", "testRole"] as const) {
        rejection({ ...candidate(), [role]: value }, expectedContext(), "INVALID_DATABASE_TARGET");
      }
    }
  });

  test("withholds an inspection exception", () => {
    const input = new Proxy({}, { getPrototypeOf() { throw new Error(secret); } });
    rejection(input, expectedContext(), "INVALID_DATABASE_TARGET");
    rejection(candidate(), input, "INVALID_EXPECTED_CONTEXT");
  });
});

describe("validated execution boundary", () => {
  test("invokes an action once with the validated copy and preserves its result", () => {
    const input = candidate();
    const value = { fictional: true };
    const action = vi.fn(target => {
      expect(target).toEqual(input);
      expect(target).not.toBe(input);
      return value;
    });
    expect(withValidatedDatabaseTarget(input, expectedContext(), action)).toBe(value);
    expect(action).toHaveBeenCalledOnce();
  });

  test("preserves a synchronous action exception", () => {
    const failure = new Error("fictional-action-failure");
    const action = vi.fn(() => { throw failure; });
    expect(() => withValidatedDatabaseTarget(candidate(), expectedContext(), action)).toThrow(failure);
    expect(action).toHaveBeenCalledOnce();
  });

  test("preserves an asynchronous action's promise and result", async () => {
    const promise = Promise.resolve({ fictional: true });
    const action = vi.fn(() => promise);
    const result = withValidatedDatabaseTarget(candidate(), expectedContext(), action);
    expect(result).toBe(promise);
    await expect(result).resolves.toEqual({ fictional: true });
    expect(action).toHaveBeenCalledOnce();
  });

  test("preserves an asynchronous action rejection", async () => {
    const failure = new Error("fictional-async-action-failure");
    const action = vi.fn(async () => { throw failure; });
    await expect(withValidatedDatabaseTarget(candidate(), expectedContext(), action)).rejects.toBe(failure);
    expect(action).toHaveBeenCalledOnce();
  });
});
