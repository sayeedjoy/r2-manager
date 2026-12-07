import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import shareGateway from "../src/share-gateway/routes";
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

/** A share gateway over a fake database whose rate limiter counts each write, the way the real upsert does. */
function gateway() {
  let rateLimitCount = 0;
  const execute = vi.fn(async () => [{ count: ++rateLimitCount }]);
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
  return { app, execute };
}

const range = (n: number) => ({ range: `bytes=${n * 10}-${n * 10 + 9}` });

describe("share gateway range requests (R5.3, SHARE-04)", () => {
  it("doesn't rate-limit the follow-up ranges of a transfer, so seeking a video never gets a 429", async () => {
    const { app, execute } = gateway();
    const first = await app.request("/s/tok", { headers: range(0) });
    expect(first.status).toBe(206);
    const cookie = first.headers.get("set-cookie")!.split(";")[0]!;
    const writesAfterFirst = execute.mock.calls.length;

    for (let i = 1; i <= 60; i++) {
      const res = await app.request("/s/tok", { headers: { ...range(i), cookie } });
      expect(res.status).toBe(206);
    }
    expect(execute.mock.calls.length).toBe(writesAfterFirst);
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
