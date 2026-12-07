import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import type { HonoEnv } from "../src/types";

const mail = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock("../src/services/mailer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/mailer")>()),
  sendMail: mail.sendMail,
}));
const audit = vi.hoisted(() => ({ recordAudit: vi.fn(async () => {}) }));
vi.mock("../src/services/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/audit")>()),
  recordAudit: audit.recordAudit,
}));
vi.mock("../src/services/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/auth")>()),
  createPasswordResetToken: vi.fn(async () => "reset-token"),
}));

const { default: admin } = await import("../src/routes/v1/admin");

const USER_ID = "7b0f6c1e-2a4d-4c8b-9f3e-1d2c3b4a5e6f";

function adminApp() {
  const runAfterResponse = vi.fn();
  const app = new Hono<HonoEnv>();
  app.use("*", async (c, next) => {
    c.set("correlationId", "cid");
    c.set("config", {
      env: { AUTH_MODE: "password", APP_BASE_URL: "https://files.example.com" },
    } as never);
    c.set("user", {
      id: "admin-1",
      identity: "admin@example.com",
      displayName: "Admin",
      role: "admin",
    });
    c.set("db", {
      query: {
        users: {
          findFirst: async () => ({
            id: USER_ID,
            identity: "ada@example.com",
            displayName: "Ada",
            status: "active",
            passwordHash: null,
          }),
        },
      },
    } as never);
    c.set("runAfterResponse", runAfterResponse);
    await next();
  });
  app.route("/", admin);
  const send = () => app.request(`/users/${USER_ID}/send-reset`, { method: "POST" });
  return { send, runAfterResponse };
}

afterEach(() => vi.clearAllMocks());

// An admin sending an invite or reset needs to know if it didn't go out (the review of R5.4): unlike forgot-password,
// there is no account-existence timing to hide here, so this one waits for the email.
describe("POST /users/:id/send-reset", () => {
  it("sends the email before answering, then records the audit event", async () => {
    mail.sendMail.mockResolvedValue(undefined);
    const { send, runAfterResponse } = adminApp();
    const res = await send();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, purpose: "invite" });
    expect(mail.sendMail).toHaveBeenCalledTimes(1);
    expect(runAfterResponse).not.toHaveBeenCalled();
    expect(audit.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "admin.user.invite", target: "ada@example.com" }),
    );
  });

  it("reports a failed email to the admin and records no success", async () => {
    mail.sendMail.mockRejectedValue(new Error("smtp down"));
    const { send } = adminApp();
    const res = await send();
    expect(res.status).toBe(500);
    expect(audit.recordAudit).not.toHaveBeenCalled();
  });
});
