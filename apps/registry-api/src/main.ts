import { credentialTracingEnabled, credentialTracingMessage } from "./config/credential-tracing.ts";

async function start(): Promise<void> {
  const port = Number(process.env.REGISTRY_API_PORT ?? "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("Invalid registry API port.");
  const { getDatabaseUrl } = await import("./config/database.ts");
  const { createRegistryApp } = await import("./registry-app.ts");
  const app = await createRegistryApp(getDatabaseUrl(), process.env.JWT_SIGNING_KEY_FILE);
  try {
    await app.listen(port, "127.0.0.1");
  } catch {
    await app.close();
    throw new Error("Registry API could not listen on the selected loopback port.");
  }
  console.log(`Registry API listening on 127.0.0.1:${port}.`);

  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    const deadline = setTimeout(() => {
      console.error("Registry shutdown exceeded its deadline.");
      process.exit(1);
    }, 10_000);
    try {
      await app.close();
    } catch {
      console.error("Registry shutdown failed; details withheld.");
      process.exit(1);
    } finally {
      clearTimeout(deadline);
    }
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}

if (credentialTracingEnabled()) {
  console.error(credentialTracingMessage);
  process.exitCode = 1;
} else {
  try {
    await start();
  } catch {
    console.error("Registry startup failed. Check the signing-key file, database availability, and loopback port.");
    process.exitCode = 1;
  }
}
