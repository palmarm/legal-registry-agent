import { Injectable, Inject, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as z from "zod";

export const accessTokenLifetime = 900;
export const tokenIssuer = "legal-registry-api";
export const tokenAudience = "legal-registry-local";
const claims = z.strictObject({
  iss: z.literal(tokenIssuer),
  aud: z.literal(tokenAudience),
  sub: z.uuid(),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
}).refine(value => value.exp - value.iat === accessTokenLifetime &&
  value.iat <= Math.floor(Date.now() / 1_000));

@Injectable()
export class AccessTokens {
  constructor(@Inject(JwtService) private readonly jwt: JwtService) {}

  async issue(userId: string) {
    return this.jwt.signAsync({}, {
      algorithm: "HS256", issuer: tokenIssuer, audience: tokenAudience,
      subject: userId, expiresIn: accessTokenLifetime,
    });
  }

  async subject(authorization: string | string[] | undefined): Promise<string> {
    if (typeof authorization !== "string" || authorization.length > 2_048) throw new UnauthorizedException();
    const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(authorization)?.[1];
    if (!token) throw new UnauthorizedException();
    try {
      const decoded: unknown = await this.jwt.verifyAsync(token, {
        algorithms: ["HS256"], issuer: tokenIssuer, audience: tokenAudience,
      });
      const result = claims.safeParse(decoded);
      if (result.success) return result.data.sub;
    } catch {
      // Token verification diagnostics stay inside the library boundary.
    }
    throw new UnauthorizedException();
  }
}
