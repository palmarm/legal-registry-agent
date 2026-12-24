import {
  BadRequestException, Body, Controller, Header, HttpCode, HttpException, Inject, Post,
  ServiceUnavailableException, UnauthorizedException,
} from "@nestjs/common";
import { performance } from "node:perf_hooks";
import { RegistryDatabase } from "../registry-database.ts";
import { AccessTokens, accessTokenLifetime } from "./access-tokens.ts";
import { loginRequest } from "./auth.contract.ts";
import { verifyPassword } from "./password.ts";

@Controller("auth")
export class AuthController {
  private windowEnds = 0;
  private attempts = 0;
  private inFlight = 0;

  constructor(
    @Inject(RegistryDatabase) private readonly database: RegistryDatabase,
    @Inject(AccessTokens) private readonly tokens: AccessTokens,
  ) {}

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async login(@Body() body: unknown) {
    const request = loginRequest.safeParse(body);
    if (!request.success) throw new BadRequestException();

    // All clients share the loopback listener. A process-wide cap bounds
    // guessing and native KDF work even when every username is different.
    const now = performance.now();
    if (now >= this.windowEnds) {
      this.windowEnds = now + 60_000;
      this.attempts = 0;
    }
    if (this.attempts >= 30 || this.inFlight >= 2) throw new HttpException("Login temporarily limited", 429);
    this.attempts++;
    this.inFlight++;
    try {
      const user = await this.database.client.registryUser.findUnique({
        where: { authenticationIdentity: request.data.username },
        select: { id: true, passwordHash: true },
      }).catch(() => { throw new ServiceUnavailableException(); });
      const valid = await verifyPassword(request.data.password, user?.passwordHash ?? null);
      if (!user || !valid) throw new UnauthorizedException();
      return { accessToken: await this.tokens.issue(user.id), tokenType: "Bearer", expiresIn: accessTokenLifetime };
    } finally {
      this.inFlight--;
    }
  }
}
