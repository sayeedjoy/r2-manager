import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import type { HonoEnv } from "../src/types";
import { afterResponseRunner } from "../src/services/after-response";

const mail = vi.hoisted(() => ({ sendMail: vi.fn(), isMailConfigured: vi.fn(async () => true) }));
vi.mock("../src/services/mailer", () => mail);
vi.mock("../src/middleware/rate-limit", () => ({
  isRateLimited: vi.fn(async () => false),
  checkRateLimit: vi.fn(async () => ({ allowed: true, remaining: 1 })),
}));
const audit = vi.hoisted(() => ({ recordAudit: vi.fn(async () => {}) }));
vi.mock("../src/services/audit", () => audit);
vi.mock("../src/services/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/auth")>()),
  createPasswordResetToken: vi.fn(async () => "reset-token"),
}));

const { default: auth } = await import("../src/routes/v1/auth");

/** A promise the test settles by hand, standing in for a slow SMTP server. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

const blocked = (ms: number) => new Promise<"blocked">((r) => setTimeout(() => r("blocked"), ms));

afterEach(() => vi.clearAllMocks());

// R5.4: email goes out after the response, through a helper that never lets a failure escape.
describe("afterResponseRunner", () => {
  it("starts the task without waiting for it and hands the promise to waitUntil", async () => {
    const waitUntil = vi.fn();
    const slow = deferred();
    const task = vi.fn(() => slow.promise);

    expect(afterResponseRunner("cid-1", waitUntil)("email", task)).toBeUndefined();
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(task).toHaveBeenCalledTimes(1);

    slow.resolve();
    await expect(waitUntil.mock.calls[0]![0]).resolves.toBeUndefined();
  });

  it("logs a failure with the correlation id instead of rejecting", async () => {
    const waitUntil = vi.fn();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    afterResponseRunner("cid-2", waitUntil)("password reset email", async () => {
      throw new Error("smtp down");
    });
    await expect(waitUntil.mock.calls[0]![0]).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith("[cid-2] password reset email failed", expect.any(Error));
    log.mockRestore();
  });

  it("still runs the task when there is no waitUntil (the Node entry)", async () => {
    const task = vi.fn(async () => {});
    afterResponseRunner("cid-3")("email", task);
    await Promise.resolve();
    expect(task).toHaveBeenCalledTimes(1);
  });
});

describe("POST /password/forgot", () => {
  function forgotApp(user: unknown) {
    const waitUntil = vi.fn();
    const findFirst = vi.fn(async () => user);
    const app = new Hono<HonoEnv>();
    app.use("*", async (c, next) => {
      c.set("correlationId", "cid");
      c.set("config", {
        env: {
          AUTH_MODE: "password",
          TRUST_PROXY_HOPS: 0,
          APP_BASE_URL: "https://files.example.com",
        },
      } as never);
      c.set("db", { query: { users: { findFirst } } } as never);
      c.set("runAfterResponse", afterResponseRunner("cid", waitUntil));
      await next();
    });
    app.route("/", auth);
    const request = () =>
      app.request("/password/forgot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "ada@example.com" }),
      });
    return { request, waitUntil, findFirst };
  }

  it("responds before the reset email is sent, then sends it and records the audit event", async () => {
    const smtp = deferred();
    mail.sendMail.mockReturnValue(smtp.promise);
    const { request, waitUntil } = forgotApp({
      id: "u1",
      identity: "ada@example.com",
      displayName: "Ada",
      status: "active",
    });

    const res = await Promise.race([request(), blocked(500)]);
    expect(res).not.toBe("blocked");
    const response = res as Response;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });

    smtp.resolve();
    await Promise.all(waitUntil.mock.calls.map(([p]) => p));
    expect(mail.sendMail).toHaveBeenCalledTimes(1);
    expect(mail.sendMail.mock.calls[0]![2]).toMatchObject({ to: "ada@example.com" });
    expect(audit.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "auth.password.reset-request", target: "ada@example.com" }),
    );
  });

  it("gives an unknown email the same response, and sends nothing", async () => {
    const { request, waitUntil, findFirst } = forgotApp(undefined);
    const response = await request();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });

    await Promise.all(waitUntil.mock.calls.map(([p]) => p));
    expect(findFirst).toHaveBeenCalledTimes(1);
    expect(mail.sendMail).not.toHaveBeenCalled();
    expect(audit.recordAudit).not.toHaveBeenCalled();
  });
});
