-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PartyRole" AS ENUM ('APPLICANT', 'RESPONDENT');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('CLIENT_LETTER', 'ATTENDANCE_NOTE', 'HEARING_NOTICE', 'DRAFT_RESPONSE', 'REVIEW', 'DISPATCH_RECORD');

-- CreateEnum
CREATE TYPE "SourceRelation" AS ENUM ('APPROVES_TO_SEND', 'SUPERSEDES', 'RECORDS_DISPATCH');

-- CreateEnum
CREATE TYPE "CourtEventKind" AS ENUM ('MENTION', 'HEARING');

-- CreateEnum
CREATE TYPE "EventAssertion" AS ENUM ('HELD', 'SCHEDULED');

-- CreateTable
CREATE TABLE "RegistryUser" (
    "id" UUID NOT NULL,
    "authenticationIdentity" TEXT NOT NULL,

    CONSTRAINT "RegistryUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Matter" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "representingFirm" TEXT NOT NULL,
    "metadataProvenance" TEXT NOT NULL,

    CONSTRAINT "Matter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatterAccess" (
    "matterId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "MatterAccess_pkey" PRIMARY KEY ("matterId","userId")
);

-- CreateTable
CREATE TABLE "MatterParty" (
    "id" UUID NOT NULL,
    "matterId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "role" "PartyRole" NOT NULL,
    "respondentNumber" INTEGER,
    "isRepresentedClient" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "MatterParty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" UUID NOT NULL,
    "matterId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentVersion" (
    "id" UUID NOT NULL,
    "matterId" UUID NOT NULL,
    "documentId" UUID NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "sourceCode" TEXT NOT NULL,
    "content" TEXT NOT NULL,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceLink" (
    "matterId" UUID NOT NULL,
    "sourceVersionId" UUID NOT NULL,
    "relation" "SourceRelation" NOT NULL,
    "targetVersionId" UUID NOT NULL,

    CONSTRAINT "SourceLink_pkey" PRIMARY KEY ("matterId","sourceVersionId","relation","targetVersionId")
);

-- CreateTable
CREATE TABLE "CourtEvent" (
    "id" UUID NOT NULL,
    "matterId" UUID NOT NULL,
    "kind" "CourtEventKind" NOT NULL,

    CONSTRAINT "CourtEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventRecord" (
    "matterId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "sourceVersionId" UUID NOT NULL,
    "assertion" "EventAssertion" NOT NULL,
    "date" DATE,
    "localTime" TIME(0),

    CONSTRAINT "EventRecord_pkey" PRIMARY KEY ("matterId","eventId","sourceVersionId","assertion")
);

-- CreateIndex
CREATE UNIQUE INDEX "RegistryUser_authenticationIdentity_key" ON "RegistryUser"("authenticationIdentity");

-- CreateIndex
CREATE UNIQUE INDEX "Matter_reference_key" ON "Matter"("reference");

-- CreateIndex
CREATE INDEX "MatterAccess_userId_idx" ON "MatterAccess"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MatterParty_matterId_respondentNumber_key" ON "MatterParty"("matterId", "respondentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Document_matterId_id_key" ON "Document"("matterId", "id");

-- CreateIndex
CREATE INDEX "DocumentVersion_matterId_documentId_idx" ON "DocumentVersion"("matterId", "documentId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_matterId_id_key" ON "DocumentVersion"("matterId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_matterId_sourceCode_key" ON "DocumentVersion"("matterId", "sourceCode");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_documentId_versionNumber_key" ON "DocumentVersion"("documentId", "versionNumber");

-- CreateIndex
CREATE INDEX "SourceLink_matterId_targetVersionId_idx" ON "SourceLink"("matterId", "targetVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "CourtEvent_matterId_id_key" ON "CourtEvent"("matterId", "id");

-- CreateIndex
CREATE INDEX "EventRecord_matterId_sourceVersionId_idx" ON "EventRecord"("matterId", "sourceVersionId");

-- AddForeignKey
ALTER TABLE "MatterAccess" ADD CONSTRAINT "MatterAccess_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MatterAccess" ADD CONSTRAINT "MatterAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "RegistryUser"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MatterParty" ADD CONSTRAINT "MatterParty_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_matterId_documentId_fkey" FOREIGN KEY ("matterId", "documentId") REFERENCES "Document"("matterId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SourceLink" ADD CONSTRAINT "SourceLink_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SourceLink" ADD CONSTRAINT "SourceLink_matterId_sourceVersionId_fkey" FOREIGN KEY ("matterId", "sourceVersionId") REFERENCES "DocumentVersion"("matterId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SourceLink" ADD CONSTRAINT "SourceLink_matterId_targetVersionId_fkey" FOREIGN KEY ("matterId", "targetVersionId") REFERENCES "DocumentVersion"("matterId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CourtEvent" ADD CONSTRAINT "CourtEvent_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "EventRecord" ADD CONSTRAINT "EventRecord_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "EventRecord" ADD CONSTRAINT "EventRecord_matterId_eventId_fkey" FOREIGN KEY ("matterId", "eventId") REFERENCES "CourtEvent"("matterId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "EventRecord" ADD CONSTRAINT "EventRecord_matterId_sourceVersionId_fkey" FOREIGN KEY ("matterId", "sourceVersionId") REFERENCES "DocumentVersion"("matterId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Project-specific additions below; the Prisma-generated baseline above is unchanged.

-- Source versions start at 1. NOT NULL is already part of the baseline.
ALTER TABLE "public"."DocumentVersion"
    ADD CONSTRAINT "DocumentVersion_versionNumber_positive_check"
    CHECK ("versionNumber" > 0);

-- CHECK accepts SQL UNKNOWN, so explicitly reject NULL numbers for respondents.
-- Applicants have no respondent number; respondents require a positive number.
ALTER TABLE "public"."MatterParty"
    ADD CONSTRAINT "MatterParty_role_respondentNumber_check"
    CHECK (
        (
            "role" = 'RESPONDENT'
            AND "respondentNumber" IS NOT NULL
            AND "respondentNumber" > 0
        )
        OR
        (
            "role" = 'APPLICANT'
            AND "respondentNumber" IS NULL
        )
    );

-- Both endpoint IDs are NOT NULL. Longer replacement cycles remain backend checks.
ALTER TABLE "public"."SourceLink"
    ADD CONSTRAINT "SourceLink_distinct_versions_check"
    CHECK ("sourceVersionId" <> "targetVersionId");

-- At most one client per matter, while allowing zero clients and many other parties.
CREATE UNIQUE INDEX "MatterParty_one_represented_client_per_matter_key"
    ON "public"."MatterParty" ("matterId")
    WHERE "isRepresentedClient" IS TRUE;

-- Reject mutations of every stored version, even versions with no incoming links.
-- Inserts are unaffected: revisions must be stored as new DocumentVersion rows.
CREATE FUNCTION "public"."reject_document_version_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'DocumentVersion rows are immutable; insert a new version instead.'
        USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "DocumentVersion_prevent_update_delete"
    BEFORE UPDATE OR DELETE ON "public"."DocumentVersion"
    FOR EACH ROW
    EXECUTE FUNCTION "public"."reject_document_version_mutation"();

-- Retention limits: this row trigger does not intercept TRUNCATE or schema drops.
-- Privileged administrators can disable/drop triggers or suppress their execution.
-- It protects DocumentVersion rows, not edits/deletions of other evidence records.
-- Role privileges, backups, and controlled migrations must complement this guard.
-- Authorization, evidence interpretation, and replacement cycles/conflicts remain
-- backend responsibilities; a foreign key or immutable version is not authorization.
