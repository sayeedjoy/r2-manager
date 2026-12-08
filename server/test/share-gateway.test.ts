import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import shareGateway, { TRANSFER_RANGES_PER_MINUTE } from "../src/share-gateway/routes";
import type { HonoEnv } from "../src/types";

const share = {
  id: "share-1",
  tokenHash: "hash",
  bucket: "b",
  key: "videos/clip.mp4",
  passwordHash: null,
  expiresAt: null,
  maxDownloads: null,
  reservedDownloads: 0,
  revokedAt: null,
  deliveryMode: "stream",
  inlinePreview: true,
  createdBy: "u1",
  createdAt: new Date(),
};

const dialect = new PgDialect();

/**
 * A share gateway over a fake database whose rate limiter counts each write per key, the way the real upsert does.
 * Its first parameter is the key (see middleware/rate-limit.ts). Read-only checks see the count without adding to it.
 */
function gateway() {
  const counts = new Map<string, number>();
  const execute = vi.fn(async (query: SQL) => {
    const { sql, params } = dialect.sqlToQuery(query);
    const key = String(params[0]);
    if (sql.trimStart().startsWith("INSERT")) counts.set(key, (counts.get(key) ?? 0) + 1);
    return [{ count: counts.get(key) ?? 0 }];
  });
  const chain = (result: unknown) => {
    const c: any = {};
    for (const m of ["update", "set", "where", "insert", "values"]) c[m] = () => c;
    c.returning = async () => result;
    return c;
  };
  const db = {
    execute,
    query: { shares: { findFirst: vi.fn(async () => share) } },
    transaction: async (cb: (tx: unknown) => unknown) => {
      const tx = {
        update: () => chain([{ id: share.id }]),
        insert: () => chain([{ id: "transfer-1" }]),
      };
      return cb(tx);
    },
  };
  const storage = {
    get: vi.fn(
      async (_b: string, _k: string, opts?: { range?: { start: number; end?: number } }) => {
        const start = opts?.range?.start ?? 0;
        const end = opts?.range?.end ?? 999;
        return {
          key: share.key,
          size: 1000,
          etag: "e",
          lastModified: new Date(),
          contentType: "video/mp4",
          customMetadata: {},
          body: new Response("x".repeat(end - start + 1)).body!,
          range: opts?.range ? { start, end, total: 1000 } : undefined,
        };
      },
    ),
  };
  const config = {
    env: {
      SESSION_SECRET: "0123456789abcdef0123456789abcdef",
      TRUST_PROXY_HOPS: 0,
      NODE_ENV: "test",
    },
  };

  const app = new Hono<HonoEnv>();
  app.use("*", async (c, next) => {
    c.set("config", config as never);
    c.set("db", db as never);
    c.set("storage", storage as never);
    await next();
  });
  app.route("/s", shareGateway);
  return { app, counts };
}

const range = (n: number) => ({ range: `bytes=${n * 10}-${n * 10 + 9}` });

describe("share gateway range requests (R5.3, SHARE-04)", () => {
  it("doesn't count the follow-up ranges of a transfer against the visitor's limit, so seeking never gets a 429", async () => {
    const { app, counts } = gateway();
    const first = await app.request("/s/tok", { headers: range(0) });
    expect(first.status).toBe(206);
    expect(first.headers.get("content-security-policy")).toMatch(/^sandbox;/);
    expect(first.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    const cookie = first.headers.get("set-cookie")!.split(";")[0]!;
    const ipCountAfterFirst = counts.get("share:unknown");

    for (let i = 1; i <= 60; i++) {
      const res = await app.request("/s/tok", { headers: { ...range(i), cookie } });
      expect(res.status).toBe(206);
    }
    expect(counts.get("share:unknown")).toBe(ipCountAfterFirst);
    expect(counts.get("share-transfer:transfer-1")).toBe(60);
  });

  it("still caps one transfer's ranges, so a cookie can't be used to hammer the link", async () => {
    const { app } = gateway();
    const first = await app.request("/s/tok", { headers: range(0) });
    const cookie = first.headers.get("set-cookie")!.split(";")[0]!;

    const statuses: number[] = [];
    for (let i = 1; i <= TRANSFER_RANGES_PER_MINUTE + 1; i++) {
      statuses.push(
        (await app.request("/s/tok", { headers: { ...range(i % 90), cookie } })).status,
      );
    }
    expect(statuses.slice(0, TRANSFER_RANGES_PER_MINUTE).every((s) => s === 206)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });

  it("still rate-limits requests that don't carry the transfer cookie", async () => {
    const { app } = gateway();
    const statuses: number[] = [];
    for (let i = 0; i < 35; i++)
      statuses.push((await app.request("/s/tok", { headers: range(i) })).status);
    expect(statuses).toContain(429);
  });

  it("still rate-limits a forged transfer cookie", async () => {
    const { app } = gateway();
    const statuses: number[] = [];
    for (let i = 0; i < 35; i++) {
      const res = await app.request("/s/tok", {
        headers: {
          ...range(i),
          cookie: `r2_share_transfer=share-1:transfer-1:${Date.now() + 60_000}.forged`,
        },
      });
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });
});
