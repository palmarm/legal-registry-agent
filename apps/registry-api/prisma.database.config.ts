import { defineConfig } from "prisma/config";
import { validateDatabaseTarget } from "./test/helpers/database-target.ts";

// The disposable controller supplies both snapshots to a child with an allowlisted environment.
function datasourceUrl(): string {
  try {
    const target = validateDatabaseTarget(
      JSON.parse(process.env.REGISTRY_MIGRATION_TARGET ?? ""),
      JSON.parse(process.env.REGISTRY_MIGRATION_EXPECTED ?? ""),
    );
    const url = new URL("postgresql://127.0.0.1");
    url.port = String(target.port);
    url.pathname = target.database;
    url.username = target.migrationRole.username;
    url.password = target.migrationRole.password;
    url.searchParams.set("schema", "public");
    url.searchParams.set("sslmode", "disable");
    url.searchParams.set("connect_timeout", "5");
    return url.href;
  } catch {
    throw new Error("Disposable Prisma migration target is invalid.");
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: datasourceUrl() },
});
