import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Headers, HttpException,
  Inject, Post, ServiceUnavailableException, UnauthorizedException,
} from "@nestjs/common";
import { AccessTokens } from "../auth/access-tokens.ts";
import { Prisma } from "../generated/prisma/client.ts";
import { RegistryDatabase } from "../registry-database.ts";
import { createMatterRequest } from "./matter.contract.ts";

@Controller("matters")
export class MattersController {
  constructor(
    @Inject(RegistryDatabase) private readonly database: RegistryDatabase,
    @Inject(AccessTokens) private readonly tokens: AccessTokens,
  ) {}

  @Post()
  async create(@Headers("authorization") authorization: string | string[] | undefined, @Body() body: unknown) {
    const userId = await this.tokens.subject(authorization);
    const request = createMatterRequest.safeParse(body);
    if (!request.success) throw new BadRequestException();
    const { parties, ...header } = request.data;

    try {
      return await this.database.client.$transaction(async tx => {
        // A shared row lock holds current-user permission stable through the write.
        const [currentUser] = await tx.$queryRaw<{ canCreateMatter: boolean }[]>`
          SELECT "canCreateMatter" FROM public."RegistryUser"
          WHERE "id" = ${userId}::uuid AND "passwordHash" IS NOT NULL
          FOR SHARE
        `;
        if (!currentUser) throw new UnauthorizedException();
        if (!currentUser.canCreateMatter) throw new ForbiddenException();
        const matter = await tx.matter.create({
          data: { ...header, parties: { create: parties }, access: { create: { userId } } },
          select: {
            id: true, reference: true, representingFirm: true, metadataProvenance: true,
            parties: { select: { name: true, role: true, respondentNumber: true, isRepresentedClient: true } },
          },
        });
        return matter;
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      // Only the matter reference is supplied for a unique key on Matter.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
          error.meta?.modelName === "Matter") throw new ConflictException();
      throw new ServiceUnavailableException();
    }
  }
}
