import { maxPasswordBytes, password, username } from "./auth/auth.contract.ts";
import { hashPassword } from "./auth/password.ts";
import { credentialTracingEnabled, credentialTracingMessage } from "./config/credential-tracing.ts";

async function provision(): Promise<void> {
  const [identity, permission, ...extra] = process.argv.slice(2);
  if (!username.safeParse(identity).success || extra.length || (permission && permission !== "--can-create-matter") ||
      process.stdin.isTTY) {
    throw new Error("Provide a valid username, optional --can-create-matter, and a password on standard input.");
  }
  const input = Buffer.alloc(maxPasswordBytes);
  let length = 0;
  let value: string;
  try {
    for await (const chunk of process.stdin) {
      if (!Buffer.isBuffer(chunk) || length + chunk.length > input.length) throw new Error("Invalid password length.");
      chunk.copy(input, length);
      length += chunk.length;
      chunk.fill(0);
    }
    value = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(input.subarray(0, length));
  } finally {
    input.fill(0);
  }
  if (value.length < 12 || !password.safeParse(value).success) throw new Error("Invalid password length.");

  const passwordHash = await hashPassword(value);
  const { getDatabaseUrl } = await import("./config/database.ts");
  const { RegistryDatabase } = await import("./registry-database.ts");
  const database = new RegistryDatabase(getDatabaseUrl());
  try {
    await database.client.registryUser.create({
      data: { authenticationIdentity: identity, passwordHash, canCreateMatter: permission === "--can-create-matter" },
      select: { id: true },
    });
  } finally {
    await database.onApplicationShutdown();
  }
}

if (credentialTracingEnabled()) {
  console.error(credentialTracingMessage);
  process.exitCode = 1;
} else {
  try {
    await provision();
    console.log("Registry user created.");
  } catch {
    console.error("Registry user provisioning failed. Check the input, database, and username availability.");
    process.exitCode = 1;
  }
}
