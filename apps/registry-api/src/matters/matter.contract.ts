import * as z from "zod";

// In Unicode mode a valid surrogate pair is one supplementary code point.
const text = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\p{Cc}\p{Cs}]+$/u);
const represented = z.boolean().default(false);
const party = z.discriminatedUnion("role", [
  z.strictObject({
    name: text(180), role: z.literal("APPLICANT"), respondentNumber: z.null().optional(),
    isRepresentedClient: represented,
  }),
  z.strictObject({
    name: text(180), role: z.literal("RESPONDENT"), respondentNumber: z.number().int().min(1).max(2_147_483_647),
    isRepresentedClient: represented,
  }),
]);

export const createMatterRequest = z.strictObject({
  reference: z.string().min(1).max(80).regex(/^[A-Z0-9]+(?:[/-][A-Z0-9]+)*$/),
  representingFirm: text(180),
  metadataProvenance: z.literal("scenario_metadata"),
  parties: z.array(party).min(2).max(50),
}).refine(({ parties }) => {
  const respondents = parties.flatMap(entry => entry.role === "RESPONDENT" ? [entry.respondentNumber] : []);
  return respondents.length > 0 && respondents.length < parties.length &&
    new Set(respondents).size === respondents.length &&
    parties.filter(entry => entry.isRepresentedClient).length === 1;
});
