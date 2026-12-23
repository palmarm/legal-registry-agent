import * as z from "zod";

export const username = z.string().regex(/^[a-z][a-z0-9._-]{2,63}$/);
export const maxPasswordBytes = 256;
export const password = z.string().min(1).max(maxPasswordBytes)
  .refine(value => Buffer.byteLength(value, "utf8") <= maxPasswordBytes);

export const loginRequest = z.strictObject({ username, password });
