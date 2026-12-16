import { expect, test } from "vitest";
import { withVerifiedDatabase, withMigratedDatabase } from "../helpers/disposable-database.ts";

test("verifies disposable ownership and both database sessions before Prisma", async () => {
  await withVerifiedDatabase(async client => {
    const result = await client.query("SELECT to_regclass('public._prisma_migrations') AS history");
    expect(result.rows).toEqual([{ history: null }]);
  });
}, 90_000);

test("applies the committed migration and repeats deployment on an owned database", async () => {
  await withMigratedDatabase(async client => {
    const result = await client.query('SELECT count(*)::int AS count FROM public."Matter"');
    expect(result.rows).toEqual([{ count: 0 }]);
  });
}, 240_000);

test("cleans up a fresh disposable database after a pre-migration action fails", async () => {
  let actionReached = false;
  await expect(withVerifiedDatabase(async () => {
    actionReached = true;
    throw new Error("fictional failure");
  })).rejects.toMatchObject({
    constructor: Error,
    message: /^Disposable database failed during test action \(run [a-f0-9]{32}\)\.$/,
  });
  expect(actionReached).toBe(true);
}, 90_000);
