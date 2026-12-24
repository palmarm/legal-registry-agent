import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { password } from "./auth.contract.ts";

const derive = promisify(argon2);
const profile = { memory: 19_456, passes: 2, parallelism: 1, tagLength: 32 };
const prefix = "$argon2id$v=19$m=19456,t=2,p=1";
const encoded = /^\$argon2id\$v=19\$m=19456,t=2,p=1\$([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/;
const dummySalt = randomBytes(16);
const dummyTag = randomBytes(profile.tagLength);
const base64 = (value: Buffer) => value.toString("base64").replace(/=+$/, "");

export async function hashPassword(value: string): Promise<string> {
  if (!password.safeParse(value).success) throw new Error("Invalid password length.");
  const salt = randomBytes(16);
  const tag = await derive("argon2id", { ...profile, message: value, nonce: salt });
  return `${prefix}$${base64(salt)}$${base64(tag)}`;
}

export async function verifyPassword(value: string, stored: string | null): Promise<boolean> {
  if (!password.safeParse(value).success) return false;
  // Allow only the supported profile and canonical lengths before scheduling a native job.
  const match = stored?.length === prefix.length + 67 ? encoded.exec(stored) : null;
  const salt = match ? Buffer.from(match[1], "base64") : dummySalt;
  const tag = match ? Buffer.from(match[2], "base64") : dummyTag;
  const valid = !!match && match[1] === base64(salt) && match[2] === base64(tag);
  // Missing or invalid credentials still pay for the same derivation.
  const derived = await derive("argon2id", { ...profile, message: value, nonce: valid ? salt : dummySalt });
  return timingSafeEqual(derived, valid ? tag : dummyTag) && valid;
}
