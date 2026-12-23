import "reflect-metadata";
import { BadRequestException, Catch, HttpException, Inject, Module, UnsupportedMediaTypeException } from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import { APP_FILTER, HttpAdapterHost, NestFactory } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Server } from "node:http";
import { AccessTokens } from "./auth/access-tokens.ts";
import { AuthController } from "./auth/auth.controller.ts";
import { loadSigningKey } from "./auth/signing-key.ts";
import { MattersController } from "./matters/matters.controller.ts";
import { RegistryDatabase } from "./registry-database.ts";

const messages = new Map([
  [400, "Invalid request."], [401, "Authentication failed."], [403, "Matter creation denied."],
  [404, "Route not found."], [409, "Matter reference already exists."], [413, "Request is too large."],
  [415, "Unsupported request encoding."], [429, "Login temporarily limited."],
  [500, "Registry request failed."], [503, "Registry database unavailable."],
]);
const jsonDecoder = new TextDecoder("utf-8", { fatal: true });

@Catch()
class RegistryErrors implements ExceptionFilter {
  constructor(@Inject(HttpAdapterHost) private readonly host: HttpAdapterHost) {}

  catch(error: unknown, context: ArgumentsHost): void {
    const code = error instanceof HttpException ? error.getStatus()
      : typeof error === "object" && error && "statusCode" in error ? error.statusCode : undefined;
    const status = typeof code === "number" && messages.has(code) ? code : 500;
    const { httpAdapter } = this.host;
    const response = context.switchToHttp().getResponse();
    httpAdapter.setHeader(response, "Cache-Control", "no-store");
    httpAdapter.reply(response, { statusCode: status, message: messages.get(status) }, status);
  }
}

@Module({})
class RegistryModule {}

export async function createRegistryApp(connectionString: string, signingKeyFile: string | undefined) {
  const key = loadSigningKey(signingKeyFile);
  const app = await NestFactory.create<NestExpressApplication>({
    module: RegistryModule,
    imports: [JwtModule.register({ secret: key })],
    controllers: [AuthController, MattersController],
    providers: [AccessTokens, { provide: RegistryDatabase, useValue: new RegistryDatabase(connectionString) },
      { provide: APP_FILTER, useClass: RegistryErrors }],
  }, { logger: false, abortOnError: false, bodyParser: false, rawBody: false, forceCloseConnections: true });

  app.disable("x-powered-by");
  // Install one parser before routes. Nest's rawBody option would replace this verifier.
  app.useBodyParser("json", {
    limit: "24kb",
    inflate: false,
    verify(_request: unknown, _response: unknown, bytes: Buffer, encoding: string) {
      if (encoding !== jsonDecoder.encoding) throw new UnsupportedMediaTypeException();
      try {
        jsonDecoder.decode(bytes);
      } catch {
        throw new BadRequestException();
      }
    },
  });
  const server: Server = app.getHttpServer();
  server.headersTimeout = 5_000;
  server.requestTimeout = 10_000;
  server.setTimeout(10_000);
  try {
    await app.init();
  } catch {
    await app.close();
    throw new Error("Registry database startup failed; connection details withheld.");
  }
  return app;
}
