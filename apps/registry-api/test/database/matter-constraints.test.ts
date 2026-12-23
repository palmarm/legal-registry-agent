import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { matterSqlTest } from "../helpers/database-worker-contract.ts";
import { inRestrictedSession } from "../helpers/restricted-session.ts";

test(matterSqlTest, async () => {
  await inRestrictedSession(async client => {
    const assertRejected = async (code: string, constraint: string, sql: string, params: unknown[]) => {
      await client.query("SAVEPOINT expected_rejection");
      let result: unknown;
      try {
        await client.query(sql, params);
      } catch (error) {
        if (error instanceof Error && "code" in error && "constraint" in error) {
          result = { code: error.code, constraint: error.constraint };
        }
      } finally {
        await client.query("ROLLBACK TO SAVEPOINT expected_rejection");
        await client.query("RELEASE SAVEPOINT expected_rejection");
      }
      expect(result).toEqual({ code, constraint });
    };

    await client.query("BEGIN");
    try {
      const matter = randomUUID();
      const other = randomUUID();
      const user = randomUUID();
      const unknown = randomUUID();
      const applicant = randomUUID();
      const anotherApplicant = randomUUID();
      const createMatter = `INSERT INTO public."Matter" ("id","reference","representingFirm","metadataProvenance")
        VALUES ($1,$2,'Alder Lane Advocates','scenario_metadata')`;
      const party = `INSERT INTO public."MatterParty" ("id","matterId","name","role","respondentNumber")
        VALUES ($1,$2,'Fictional Workshop',$3,$4)`;
      const representedParty = `INSERT INTO public."MatterParty"
        ("id","matterId","name","role","respondentNumber","isRepresentedClient")
        VALUES ($1,$2,'Fictional Workshop',$3,$4,true)`;
      const access = 'INSERT INTO public."MatterAccess" ("matterId","userId") VALUES ($1,$2)';

      await client.query(createMatter, [matter, "ALA/DEMO/SQL1"]);
      await client.query(createMatter, [other, "ALA/DEMO/SQL2"]);
      const { rows: [defaults] } = await client.query(`INSERT INTO public."RegistryUser" ("id","authenticationIdentity")
        VALUES ($1,'fictional-sql-user') RETURNING "canCreateMatter", "passwordHash" IS NULL AS "credentialless"`, [user]);
      expect(defaults).toEqual({ canCreateMatter: false, credentialless: true });
      await client.query(access, [matter, user]);

      await client.query(representedParty, [applicant, matter, "APPLICANT", null]);
      await client.query(representedParty, [randomUUID(), other, "APPLICANT", null]);
      const { rows: [unrepresented] } = await client.query(party + ' RETURNING "isRepresentedClient"',
        [anotherApplicant, matter, "APPLICANT", null]);
      expect(unrepresented).toEqual({ isRepresentedClient: false });
      await client.query(party, [randomUUID(), matter, "RESPONDENT", 1]);
      await client.query(party, [randomUUID(), other, "RESPONDENT", 1]);

      await assertRejected("23505", "Matter_reference_key", createMatter, [unknown, "ALA/DEMO/SQL1"]);
      await assertRejected("23505", "MatterParty_matterId_respondentNumber_key", party, [unknown, matter, "RESPONDENT", 1]);
      for (const [role, number] of [["RESPONDENT", 0], ["RESPONDENT", -1], ["RESPONDENT", null], ["APPLICANT", 2]]) {
        await assertRejected("23514", "MatterParty_role_respondentNumber_check", party, [unknown, matter, role, number]);
      }
      await assertRejected("23505", "MatterParty_one_represented_client_per_matter_key",
        representedParty, [unknown, matter, "RESPONDENT", 2]);
      await assertRejected("23505", "MatterParty_one_represented_client_per_matter_key",
        'UPDATE public."MatterParty" SET "isRepresentedClient" = true WHERE "id" = $1', [anotherApplicant]);
      await assertRejected("23503", "MatterParty_matterId_fkey", party, [unknown, unknown, "APPLICANT", null]);
      await assertRejected("23503", "MatterAccess_matterId_fkey", access, [unknown, user]);
      await assertRejected("23503", "MatterAccess_userId_fkey", access, [matter, unknown]);
      await assertRejected("23505", "MatterAccess_pkey", access, [matter, user]);
      await assertRejected("23503", "MatterAccess_userId_fkey", 'DELETE FROM public."RegistryUser" WHERE "id" = $1', [user]);
      await assertRejected("23503", "MatterParty_matterId_fkey", 'DELETE FROM public."Matter" WHERE "id" = $1', [other]);
      const { rows } = await client.query('SELECT "id" FROM public."MatterParty" WHERE "matterId" = $1', [matter]);
      expect(rows).toHaveLength(3);
    } finally {
      await client.query("ROLLBACK");
    }
  });
});
