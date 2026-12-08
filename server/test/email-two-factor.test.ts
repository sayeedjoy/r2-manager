import { afterEach, describe, expect, it, vi } from "vitest";
import { twoFactorMethods } from "../src/services/auth";
import type { AppConfig } from "../src/config";
import type { Database } from "../src/db/client";
import type { OutgoingMail } from "../src/services/mailer";
import { consumeEmailCode, issueEmailCode } from "../src/services/email-two-factor";

const send = vi.hoisted(() => vi.fn<(message: OutgoingMail) => Promise<void>>());
vi.mock("../src/services/mailer", () => ({
  isMailConfigured: async () => true,
  sendMail: (_db: Database, _config: AppConfig, message: OutgoingMail) => send(message),
}));
vi.mock("../src/middleware/rate-limit", () => ({
  isRateLimited: async () => false,
  checkRateLimit: async () => ({ allowed: true }),
}));

const config = { env: { SESSION_SECRET: "config-secret-for-email-2fa-tests" } } as AppConfig;
const pending = { id: "pending-session", userId: "example-user", purpose: "login" } as const;

function challengeStore() {
  let hash: string | null = null;
  const writes: Record<string, unknown>[] = [];
  const db = {
    update: () => ({
      set: (fields: Record<string, unknown>) => ({
        where: () => {
          writes.push(fields);
          if ("emailCodeHash" in fields) hash = fields.emailCodeHash as string | null;
          return { returning: async () => [{ id: pending.id, hash }] };
        },
      }),
    }),
  } as unknown as Database;
  return { db, writes };
}

afterEach(() => send.mockReset());

describe("email verification", () => {
  it("lists each enrolled method independently", () => {
    const enrolled = new Date();
    const noFactors = { totpSecret: null, totpEnabledAt: null, emailTwoFactorEnabledAt: null };
    const authenticator = { ...noFactors, totpSecret: "test-secret", totpEnabledAt: enrolled };
    expect(twoFactorMethods(noFactors)).toEqual([]);
    expect(twoFactorMethods(authenticator)).toEqual(["totp"]);
    expect(twoFactorMethods({ ...noFactors, emailTwoFactorEnabledAt: enrolled })).toEqual([
      "email",
    ]);
    expect(twoFactorMethods({ ...authenticator, emailTwoFactorEnabledAt: enrolled })).toEqual([
      "totp",
      "email",
    ]);
  });

  it("stores a keyed digest and checks the session and purpose before clearing the code", async () => {
    const { db, writes } = challengeStore();
    const before = Date.now();
    await issueEmailCode(db, config, pending, "owner@example.test", "192.0.2.1");
    const code = send.mock.calls[0]?.[0].text.match(/\b\d{8}\b/)?.[0];
    expect(code).toBeDefined();
    expect(writes[0]?.emailCodeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(writes[0]?.emailCodePurpose).toBe("login");
    expect(Number(writes[0]?.emailCodeExpiresAt)).toBeGreaterThanOrEqual(before + 300_000);
    await expect(
      consumeEmailCode(db, config, { ...pending, id: "another-session" }, code!),
    ).resolves.toBe(false);
    await expect(
      consumeEmailCode(db, config, { ...pending, purpose: "enable" }, code!),
    ).resolves.toBe(false);
    await expect(consumeEmailCode(db, config, pending, code!)).resolves.toBe(true);
    expect(writes.at(-1)?.emailCodeHash).toBeNull();
    await expect(consumeEmailCode(db, config, pending, code!)).resolves.toBe(false);
  });

  it("clears the challenge if the email provider rejects delivery", async () => {
    const { db, writes } = challengeStore();
    send.mockRejectedValueOnce(new Error("Provider internal error"));
    await expect(
      issueEmailCode(db, config, pending, "owner@example.test", "192.0.2.1"),
    ).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
      message: "Couldn't send the email code. Try again or use another method.",
    });
    expect(writes.at(-1)?.emailCodeHash).toBeNull();
  });
});
