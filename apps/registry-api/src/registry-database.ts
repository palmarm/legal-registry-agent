import type { OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.ts";

export class RegistryDatabase implements OnModuleInit, OnApplicationShutdown {
  readonly client: PrismaClient;

  constructor(connectionString: string) {
    const adapter = new PrismaPg({
      connectionString,
      max: 4,
      connectionTimeoutMillis: 2_000,
      statement_timeout: 3_000,
      query_timeout: 4_000,
      idle_in_transaction_session_timeout: 5_000,
    });
    this.client = new PrismaClient({ adapter, transactionOptions: { maxWait: 2_000, timeout: 5_000 } });
  }

  async onModuleInit(): Promise<void> {
    // The adapter creates a pool lazily. Query the server before listening.
    await this.client.$queryRaw`SELECT 1`;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client.$disconnect();
  }
}
