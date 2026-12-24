import { createSecretKey, type KeyObject } from "node:crypto";
import { constants, openSync, fstatSync, readSync, closeSync } from "node:fs";
import { isAbsolute } from "node:path";

export function loadSigningKey(path: string | undefined): KeyObject {
  let fd: number | undefined;
  const contents = Buffer.alloc(66);
  try {
    if (!path || !isAbsolute(path)) throw new Error();
    fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
    const file = fstatSync(fd);
    if (!file.isFile() || (file.mode & 0o077) !== 0 || file.size < 64 || file.size > 65) throw new Error();
    const count = readSync(fd, contents, 0, contents.length, 0);
    const hex = contents.toString("latin1", 0, 64);
    if (count !== file.size || (count === 65 && contents[64] !== 10) || !/^[0-9a-f]{64}$/.test(hex)) {
      throw new Error();
    }
    const bytes = Buffer.from(hex, "hex");
    try {
      if (bytes.every(byte => byte === bytes[0])) throw new Error();
      return createSecretKey(bytes);
    } finally {
      bytes.fill(0);
    }
  } catch {
    throw new Error("JWT_SIGNING_KEY_FILE must identify a readable private file containing a valid signing key.");
  } finally {
    contents.fill(0);
    if (fd !== undefined) closeSync(fd);
  }
}
