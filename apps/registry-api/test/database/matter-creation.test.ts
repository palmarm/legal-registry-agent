import { createSecretKey, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { createConnection, createServer, type Socket } from "node:net";
import { isAbsolute } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { inspect } from "node:util";
import { JwtService } from "@nestjs/jwt";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { hashPassword } from "../../src/auth/password.ts";
import { tokenAudience, tokenIssuer } from "../../src/auth/access-tokens.ts";
import { createRegistryApp } from "../../src/registry-app.ts";
import { RegistryDatabase } from "../../src/registry-database.ts";
import { matterApiTests } from "../helpers/database-worker-contract.ts";
import { inRestrictedSession, restrictedUrl } from "../helpers/restricted-session.ts";

const fixture = {
  reference: "ALA/DEMO/001",
  representingFirm: "Alder Lane Advocates",
  metadataProvenance: "scenario_metadata",
  parties: [
    { name: "Kito Workshop Ltd", role: "APPLICANT", respondentNumber: null, isRepresentedClient: true },
    { name: "Mtoni Equipment Ltd", role: "RESPONDENT", respondentNumber: 1, isRepresentedClient: false },
    { name: "Rangi Installation Ltd", role: "RESPONDENT", respondentNumber: 2, isRepresentedClient: false },
  ],
};
const creator = { id: randomUUID(), username: "fictional-creator" };
const reader = { id: randomUUID(), username: "fictional-reader" };
const legacy = { id: randomUUID(), username: "fictional-legacy" };
const unicodeReference = "ALA/DEMO/UNICODE";
const utf8Reference = "ALA/DEMO/UTF8";
const password = randomBytes(24).toString("base64url");
const signingBytes = randomBytes(32);
const jwt = new JwtService({ secret: createSecretKey(signingBytes) });
const appUrl = new URL(restrictedUrl());
appUrl.searchParams.set("application_name", "registry-m2-http");
const setup = new RegistryDatabase(restrictedUrl()).client;
let storedHash: string;
const keyFile = process.env.REGISTRY_TEST_SIGNING_KEY_FILE ?? "";
let app: Awaited<ReturnType<typeof createRegistryApp>>;
let base: string;

beforeAll(async () => {
  if (!isAbsolute(keyFile)) throw new Error("Missing controller-owned signing-key path.");
  await writeFile(keyFile, signingBytes.toString("hex") + "\n", { mode: 0o600, flag: "wx" });
  storedHash = await hashPassword(password);
  await setup.registryUser.createMany({ data: [
    { id: creator.id, authenticationIdentity: creator.username, passwordHash: storedHash, canCreateMatter: true },
    { id: reader.id, authenticationIdentity: reader.username, passwordHash: await hashPassword(password) },
    { id: legacy.id, authenticationIdentity: legacy.username, canCreateMatter: true },
  ] });
  app = await createRegistryApp(appUrl.href, keyFile);
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();
});

afterAll(async () => {
  try {
    if (app) await app.close();
  } finally {
    try {
      // Keep the initial-migration empty-table assertion independent of suite order.
      await setup.$transaction(async tx => {
        const matter = { reference: { in: [fixture.reference, "ALA/DEMO/ROLLBACK", unicodeReference, utf8Reference] } };
        await tx.matterAccess.deleteMany({ where: { matter } });
        await tx.matterParty.deleteMany({ where: { matter } });
        await tx.matter.deleteMany({ where: matter });
        await tx.registryUser.deleteMany({ where: { id: { in: [creator.id, reader.id, legacy.id] } } });
      });
    } finally {
      await setup.$disconnect();
    }
  }
});

async function post(path: string, body: unknown, token?: string, url = base, contentType = "application/json") {
  const payload = Buffer.isBuffer(body) ? new Uint8Array(body)
    : typeof body === "string" ? body : JSON.stringify(body);
  const response = await fetch(url + path, {
    method: "POST", body: payload, signal: AbortSignal.timeout(8_000),
    headers: { "content-type": contentType, ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  return { status: response.status, cache: response.headers.get("cache-control"), text: await response.text() };
}

const login = (username: string, value = password, url = base) => post("/auth/login", { username, password: value }, undefined, url);
const sign = (subject = creator.id) => jwt.signAsync({}, {
  algorithm: "HS256", subject, issuer: tokenIssuer, audience: tokenAudience, expiresIn: 900,
});
const matter = (token?: string, body: unknown = fixture) => post("/matters", body, token);

function checkFailure(response: Awaited<ReturnType<typeof post>>, status: number, message: string) {
  expect(response.status).toBe(status);
  expect(response.cache).toBe("no-store");
  expect(response.text === JSON.stringify({ statusCode: status, message })).toBe(true);
}

function jsonWithMalformedBytes(body: unknown, bytes: number[]): Buffer {
  const [prefix, suffix] = JSON.stringify(body).split("\uFFFD");
  return Buffer.concat([Buffer.from(prefix), Buffer.from(bytes), Buffer.from(suffix)]);
}

test(matterApiTests[0], async () => {
  const result = await login(creator.username);
  expect(result.status).toBe(200);
  expect(result.cache).toBe("no-store");
  const { accessToken, tokenType, expiresIn } = JSON.parse(result.text);
  expect(Object.keys(JSON.parse(result.text)).sort()).toEqual(["accessToken", "expiresIn", "tokenType"]);
  expect({ tokenType, expiresIn }).toEqual({ tokenType: "Bearer", expiresIn: 900 });
  const claims = await jwt.verifyAsync(accessToken, { algorithms: ["HS256"], issuer: tokenIssuer, audience: tokenAudience });
  expect(claims.sub === creator.id && claims.exp - claims.iat === 900).toBe(true);
  expect(Object.keys(claims).sort()).toEqual(["aud", "exp", "iat", "iss", "sub"]);
  for (const secret of [password, storedHash, signingBytes.toString("hex"), restrictedUrl()]) {
    expect(result.text.includes(secret)).toBe(false);
  }

  checkFailure(await login(creator.username, randomBytes(24).toString("base64url")), 401, "Authentication failed.");
  checkFailure(await login("fictional-unknown"), 401, "Authentication failed.");
  checkFailure(await login(legacy.username), 401, "Authentication failed.");
  checkFailure(await post("/auth/login", { username: creator.username, password, canCreateMatter: true }),
    400, "Invalid request.");
  checkFailure(await post("/auth/login", '{"password":"' + password), 400, "Invalid request.");
  checkFailure(await login(creator.username, "é".repeat(129)), 400, "Invalid request.");
  checkFailure(await login(creator.username, "x".repeat(26_000)), 413, "Request is too large.");
});

test(matterApiTests[1], async () => {
  const valid = await sign();
  const [head, payload, signature] = valid.split(".");
  const changed = [head, payload, (signature[0] === "A" ? "B" : "A") + signature.slice(1)].join(".");
  const scope = { issuer: tokenIssuer, audience: tokenAudience, subject: creator.id, expiresIn: 900 };
  const tokens = [
    undefined, changed,
    await jwt.signAsync({ iat: Math.floor(Date.now() / 1_000) - 901 }, scope),
    await jwt.signAsync({}, { ...scope, algorithm: "HS384" }),
    await jwt.signAsync({}, { ...scope, issuer: "fictional-issuer" }),
    await jwt.signAsync({}, { ...scope, audience: "fictional-audience" }),
    await jwt.signAsync({}, { ...scope, subject: "bad-subject" }),
    await jwt.signAsync({}, { issuer: tokenIssuer, audience: tokenAudience, subject: creator.id }),
    await jwt.signAsync({}, { issuer: tokenIssuer, audience: tokenAudience, expiresIn: 900 }),
    await sign(randomUUID()), await sign(legacy.id),
  ];
  for (const token of tokens) checkFailure(await matter(token), 401, "Authentication failed.");
});

test(matterApiTests[2], async () => {
  const denied = await login(reader.username);
  expect(denied.status).toBe(200);
  checkFailure(await matter(JSON.parse(denied.text).accessToken), 403, "Matter creation denied.");
  const token = await sign();
  await setup.registryUser.update({ where: { id: creator.id }, data: { canCreateMatter: false }, select: { id: true } });
  try {
    checkFailure(await matter(token), 403, "Matter creation denied.");
  } finally {
    await setup.registryUser.update({ where: { id: creator.id }, data: { canCreateMatter: true }, select: { id: true } });
  }
});

test(matterApiTests[3], async () => {
  const result = await login(creator.username);
  expect(result.status).toBe(200);
  const response = await matter(JSON.parse(result.text).accessToken);
  expect(response.status).toBe(201);
  const created = JSON.parse(response.text);
  expect(created).toEqual({ ...fixture, id: expect.any(String), parties: expect.arrayContaining(fixture.parties) });
  expect(created.parties).toHaveLength(3);
  const record = await setup.matter.findUniqueOrThrow({
    where: { reference: fixture.reference }, include: { access: true, parties: true },
  });
  expect(record.id).toBe(created.id);
  expect(record.access).toEqual([{ matterId: created.id, userId: creator.id }]);
  expect(record.parties).toHaveLength(3);
  expect(record.metadataProvenance).toBe(fixture.metadataProvenance);
});

test(matterApiTests[4], async () => {
  const token = await sign();
  const [applicant, first, second] = fixture.parties;
  for (const invalid of [
    { ...fixture, reference: " " }, { ...fixture, representingFirm: " " }, { ...fixture, metadataProvenance: "D01/v1" },
    { ...fixture, creatorId: reader.id }, { ...fixture, access: [{ userId: reader.id }] }, { ...fixture, canCreateMatter: true },
    { ...fixture, parties: [{ ...applicant, matterId: randomUUID() }, first] },
    { ...fixture, parties: [{ ...applicant, respondentNumber: 1 }, first] },
    { ...fixture, parties: [applicant, { ...first, respondentNumber: 0 }] },
    { ...fixture, parties: [applicant, { ...first, respondentNumber: null }] },
    { ...fixture, parties: [applicant, { ...first, respondentNumber: "1" }] },
    { ...fixture, parties: [applicant, first, { ...second, respondentNumber: 1 }] },
    { ...fixture, parties: [applicant, { ...first, isRepresentedClient: true }] },
    { ...fixture, parties: [{ ...applicant, isRepresentedClient: false }, first] },
    { ...fixture, parties: [first, second] },
  ]) {
    checkFailure(await matter(token, invalid), 400, "Invalid request.");
  }
  checkFailure(await matter(token), 409, "Matter reference already exists.");
  expect(await setup.matter.count({ where: { reference: fixture.reference } })).toBe(1);
});

test(matterApiTests[8], async () => {
  const token = await sign();
  const header = { ...fixture, reference: unicodeReference };
  const counts = () => setup.$transaction([setup.matter.count(), setup.matterParty.count(), setup.matterAccess.count()]);
  const before = await counts();
  for (const malformed of ["\uD800", "\uDC00"]) {
    checkFailure(await matter(token, { ...header, representingFirm: "Fictional Firm " + malformed }),
      400, "Invalid request.");
    const parties = [{ ...header.parties[0], name: "Fictional Applicant " + malformed }, ...header.parties.slice(1)];
    checkFailure(await matter(token, { ...header, parties }), 400, "Invalid request.");
  }
  expect(await counts()).toEqual(before);

  const representingFirm = "Alder Lane Élan \u{10437}";
  const name = "Atelier Ame\u0301lie \u{10437} Ltd";
  const parties = [{ ...header.parties[0], name }, ...header.parties.slice(1)];
  const response = await matter(token, { ...header, representingFirm, parties });
  expect(response.status).toBe(201);
  expect(JSON.parse(response.text)).toMatchObject({ representingFirm, parties: expect.arrayContaining(parties) });
  const saved = await setup.matter.findUniqueOrThrow({ where: { reference: unicodeReference }, include: { parties: true } });
  expect(saved.representingFirm).toBe(representingFirm);
  expect(saved.parties.find(party => party.isRepresentedClient)?.name).toBe(name);
});

test(matterApiTests[9], async () => {
  const token = await sign();
  const representingFirm = "Alder Lane \uFFFD Advocates";
  const name = "Kito \uFFFD Workshop Ltd";
  const parties = [{ ...fixture.parties[0], name }, ...fixture.parties.slice(1)];
  const header = { ...fixture, reference: utf8Reference, representingFirm };
  const counts = () => setup.$transaction([setup.matter.count(), setup.matterParty.count(), setup.matterAccess.count()]);
  const before = await counts();

  for (const bytes of [[0xc0, 0xaf], [0xed, 0xa0, 0x80], [0xf0, 0x9f, 0x92]]) {
    checkFailure(await matter(token, jsonWithMalformedBytes(header, bytes)), 400, "Invalid request.");
    const invalidParty = { ...fixture, reference: utf8Reference, parties };
    checkFailure(await matter(token, jsonWithMalformedBytes(invalidParty, bytes)), 400, "Invalid request.");
  }
  const valid = { ...header, parties };
  const utf16 = Buffer.from(JSON.stringify(valid), "utf16le");
  checkFailure(await post("/matters", utf16, token, base, "application/json; charset=UTF-16LE"),
    415, "Unsupported request encoding.");
  expect(await counts()).toEqual(before);

  const response = await post("/matters", Buffer.from(JSON.stringify(valid)), token, base, "application/json; charset=UTF-8");
  expect(response.status).toBe(201);
  expect(JSON.parse(response.text)).toMatchObject({ representingFirm, parties: expect.arrayContaining(parties) });
  const saved = await setup.matter.findUniqueOrThrow({ where: { reference: utf8Reference }, include: { parties: true } });
  expect(saved.representingFirm).toBe(representingFirm);
  expect(saved.parties.find(party => party.isRepresentedClient)?.name).toBe(name);
});

test(matterApiTests[10], async () => {
  const token = await sign();
  const malformed = jsonWithMalformedBytes({ username: creator.username, password: password + "\uFFFD" }, [0x80]);
  const diagnostics = (["error", "warn", "log", "debug", "info"] as const)
    .map(level => vi.spyOn(console, level).mockImplementation(() => {}));
  const response = await post("/auth/login", malformed, token);
  checkFailure(response, 400, "Invalid request.");
  expect(diagnostics.every(spy => spy.mock.calls.length === 0)).toBe(true);
});

test(matterApiTests[5], async () => {
  const token = await sign();
  const reference = "ALA/DEMO/ROLLBACK";
  const before = await setup.$transaction([
    setup.matter.count(), setup.matterParty.count(), setup.matterAccess.count(),
  ]);
  const diagnostics = [vi.spyOn(console, "error"), vi.spyOn(console, "warn"), vi.spyOn(console, "log")];
  for (const spy of diagnostics) spy.mockImplementation(() => {});
  await inRestrictedSession(async client => {
    await client.query("BEGIN");
    try {
      await client.query('LOCK TABLE public."MatterAccess" IN SHARE MODE');
      const request = matter(token, { ...fixture, reference, representingFirm: "Fictional Rollback Firm" });
      // Observe the live write holding the matter lock while membership waits.
      let sawBlockedMembership = false;
      const until = performance.now() + 1_500;
      while (!sawBlockedMembership && performance.now() < until) {
        const { rows: [state] } = await client.query(`
          SELECT EXISTS (
            SELECT FROM pg_locks blocked JOIN pg_locks writing USING (pid)
            WHERE blocked.relation = 'public."MatterAccess"'::regclass AND NOT blocked.granted
              AND writing.relation = 'public."Matter"'::regclass AND writing.granted AND writing.mode = 'RowExclusiveLock'
          ) AS blocked
        `);
        sawBlockedMembership = state.blocked;
        if (!sawBlockedMembership) await delay(20);
      }
      checkFailure(await request, 503, "Registry database unavailable.");
      expect(sawBlockedMembership).toBe(true);
    } finally {
      await client.query("ROLLBACK");
    }
  });
  const after = await setup.$transaction([
    setup.matter.count(), setup.matterParty.count(), setup.matterAccess.count(),
  ]);
  expect(after).toEqual(before);
  const log = inspect(diagnostics.flatMap(spy => spy.mock.calls));
  for (const value of [token, password, storedHash, signingBytes.toString("hex"), restrictedUrl()]) {
    expect(log.includes(value)).toBe(false);
  }
});

test(matterApiTests[6], async () => {
  const limited = await createRegistryApp(restrictedUrl(), keyFile);
  try {
    await limited.listen(0, "127.0.0.1");
    const url = await limited.getUrl();
    await inRestrictedSession(async client => {
      await client.query("BEGIN");
      try {
        await client.query('LOCK TABLE public."RegistryUser" IN ACCESS EXCLUSIVE MODE');
        const attempts = [login(creator.username, password, url), login(reader.username, password, url),
          login(legacy.username, password, url)];
        const rejected = await Promise.race(attempts);
        checkFailure(rejected, 429, "Login temporarily limited.");
        await client.query("ROLLBACK");
        const statuses = (await Promise.all(attempts)).map(result => result.status);
        expect(statuses.filter(status => status === 429)).toHaveLength(1);
        expect(statuses.every(status => [200, 401, 429].includes(status))).toBe(true);
      } finally {
        await client.query("ROLLBACK");
      }
    });
    for (let attempt = 2; attempt < 30; attempt++) {
      checkFailure(await login(`fictional-unknown-${attempt}`, password, url), 401, "Authentication failed.");
    }
    checkFailure(await login(creator.username, password, url), 429, "Login temporarily limited.");
  } finally {
    await limited.close();
  }
});

test(matterApiTests[7], async () => {
  const sockets = new Set<Socket>();
  const stalled = createServer(socket => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  });
  stalled.listen(0, "127.0.0.1");
  await once(stalled, "listening");
  try {
    const address = stalled.address();
    if (!address || typeof address === "string") throw new Error("Missing transport test address.");
    const started = performance.now();
    await expect(createRegistryApp(`postgresql://fictional@127.0.0.1:${address.port}/fictional`, keyFile))
      .rejects.toThrow("Registry database startup failed; connection details withheld.");
    expect(performance.now() - started).toBeLessThan(5_000);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>(resolve => stalled.close(() => resolve()));
  }

  const socket = createConnection(Number(new URL(base).port), "127.0.0.1");
  await once(socket, "connect");
  const closed = once(socket, "close");
  const started = performance.now();
  try {
    await app.close();
    await closed;
    expect(performance.now() - started).toBeLessThan(5_000);
    await inRestrictedSession(async client => {
      const { rows: [result] } = await client.query(`
        SELECT count(*)::int AS count FROM pg_stat_activity WHERE application_name = 'registry-m2-http'
      `);
      expect(result.count).toBe(0);
    });
  } finally {
    socket.destroy();
  }
});
