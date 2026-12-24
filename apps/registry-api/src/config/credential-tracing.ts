export const credentialTracingMessage = "Registry credentials require DEBUG and NODE_DEBUG tracing to be disabled.";

export function credentialTracingEnabled(): boolean {
  // Prisma's debug instances can cache their enabled state and share a global
  // namespace setting. Node's HTTP diagnostics can expose authorization headers.
  return Boolean(process.env.DEBUG || process.env.NODE_DEBUG || Reflect.get(globalThis, "DEBUG"));
}
