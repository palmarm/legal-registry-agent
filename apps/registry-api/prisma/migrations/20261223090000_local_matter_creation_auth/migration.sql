ALTER TABLE "RegistryUser"
    ADD COLUMN "passwordHash" TEXT,
    ADD COLUMN "canCreateMatter" BOOLEAN NOT NULL DEFAULT false;
