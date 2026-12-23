import pg from "pg";
import { restrictedConnection } from "./database-worker-contract.ts";

export function connection() {
  try {
    const parsed = restrictedConnection.safeParse(JSON.parse(process.env.REGISTRY_TEST_TARGET ?? ""));
    if (parsed.success) return parsed.data;
  } catch {
    // Keep the supplied connection and parser causes out of diagnostics.
  }
  throw new Error("Restricted database worker connection is invalid.");
}

export function restrictedUrl(): string {
  const { host, port, database, user, password } = connection();
  const url = new URL(`postgresql://${host}:${port}/${database}`);
  url.username = user;
  url.password = password;
  return url.href;
}

export async function inRestrictedSession(action: (client: pg.Client, target: ReturnType<typeof connection>) => Promise<void>) {
  const target = connection();
  const { host, port, database, user, password } = target;
  const client = new pg.Client({
    host, port, database, user, password, ssl: false,
    connectionTimeoutMillis: 3_000, statement_timeout: 6_000, query_timeout: 8_000,
  });
  try {
    await client.connect();
    await action(client, target);
  } finally {
    await client.end();
  }
}
