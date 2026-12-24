import { randomBytes } from "node:crypto";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { hashPassword, verifyPassword } from "../../src/auth/password.ts";
import { loadSigningKey } from "../../src/auth/signing-key.ts";

test("uses unique salts and verifies the supported Argon2id profile", async () => {
  const password = randomBytes(24).toString("base64url");
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  expect(first.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
  expect(first.split("$")[4] === second.split("$")[4]).toBe(false);
  expect(await verifyPassword(password, first)).toBe(true);
  expect(await verifyPassword(password, second)).toBe(true);
  expect(await verifyPassword(password + "x", first)).toBe(false);
});

test("rejects missing and malformed credentials and unbounded hashing inputs", async () => {
  const password = randomBytes(24).toString("base64url");
  const stored = await hashPassword(password);
  for (const invalid of [null, "", stored + "\n", stored.replace("m=19456", "m=999999999"),
    stored.replace("t=2", "t=9"), stored.replace("p=1", "p=8"), stored.replace("argon2id", "argon2i")]) {
    expect(await verifyPassword(password, invalid)).toBe(false);
  }
  expect(await verifyPassword("é".repeat(129), stored)).toBe(false);
  await expect(hashPassword("")).rejects.toThrow("Invalid password length.");
});

test("accepts only a readable private signing-key file of the supported format", async () => {
  const directory = await mkdtemp(join(tmpdir(), "registry-m2-key-check-"));
  const file = join(directory, "key");
  const valid = randomBytes(32).toString("hex");
  const message = "JWT_SIGNING_KEY_FILE must identify a readable private file containing a valid signing key.";
  try {
    for (const invalid of [file, undefined, "relative", directory]) {
      expect(() => loadSigningKey(invalid)).toThrow(message);
    }
    for (const contents of ["", valid.slice(2), valid + "00", "w".repeat(64), "00".repeat(32), valid + " "]) {
      await writeFile(file, contents, { mode: 0o600 });
      expect(() => loadSigningKey(file)).toThrow(message);
    }
    for (const contents of [valid, valid + "\n"]) {
      await writeFile(file, contents);
      const key = loadSigningKey(file);
      expect(key.symmetricKeySize).toBe(32);
      expect((key.export() as Buffer).equals(Buffer.from(valid, "hex"))).toBe(true);
    }
    await chmod(file, 0o644);
    expect(() => loadSigningKey(file)).toThrow(message);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
