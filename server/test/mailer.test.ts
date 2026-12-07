import { updateSmtpSettingsSchema } from "@r2-manager/shared";
import nodemailer from "nodemailer";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../src/config";
import type { Database } from "../src/db/client";
import { decryptSecret, encryptSecret } from "../src/services/crypto";
import {
  getSmtpSettings,
  isMailConfigured,
  sendMail,
  updateSmtpSettings,
} from "../src/services/mailer";

const secret = "session-secret-used-only-for-tests";
const config = { env: { SESSION_SECRET: secret } } as AppConfig;
const apiKey = "re_test_key";
const sender = { enabled: true, fromEmail: "files@example.com", fromName: "R2 Manager" };
const resend = { ...sender, provider: "resend" as const };
const legacy = {
  ...sender,
  provider: "brevo" as const,
  host: "smtp-relay.brevo.com",
  port: 587,
  secure: false,
  username: "smtp@example.com",
};
const mail = {
  to: "recipient@example.com",
  subject: "Test email",
  text: "Hello",
  html: "<p>Hello</p>",
};

function settingsDatabase(initial?: Record<string, unknown>) {
  const updatedAt = new Date();
  let row = initial ? { value: initial, updatedAt } : undefined;
  const db = {
    query: { appSettings: { findFirst: async () => row } },
    insert: () => ({
      values: (next: NonNullable<typeof row>) => ({
        onConflictDoUpdate: async () => {
          row = next;
        },
      }),
    }),
  } as unknown as Database;
  return { db, stored: () => row?.value };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Resend email delivery", () => {
  it("accepts an API key without SMTP fields and returns only the saved-key status", async () => {
    const { db, stored } = settingsDatabase();
    const input = updateSmtpSettingsSchema.parse({ ...resend, apiKey: ` ${apiKey} ` });
    const result = await updateSmtpSettings(db, config, input);
    expect(result).toMatchObject({ provider: "resend", apiKeySet: true, passwordSet: false });
    expect(result).not.toHaveProperty("passwordEncrypted");
    expect(result).not.toHaveProperty("apiKey");
    expect(decryptSecret(String(stored()?.passwordEncrypted), secret)).toBe(apiKey);
    expect(await isMailConfigured(db)).toBe(true);
    await updateSmtpSettings(db, config, { ...resend, fromName: "New sender" });
    expect(decryptSecret(String(stored()?.passwordEncrypted), secret)).toBe(apiKey);
  });

  it("requires a new API key when switching from a saved SMTP configuration", async () => {
    const { db, stored } = settingsDatabase({
      ...legacy,
      passwordEncrypted: encryptSecret("legacy-password", secret),
    });
    expect(updateSmtpSettingsSchema.safeParse({ ...resend, apiKey: "wrong" }).success).toBe(false);
    await expect(updateSmtpSettings(db, config, resend)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    expect(stored()?.provider).toBe("brevo");
    await updateSmtpSettings(db, config, { ...resend, apiKey });
    await updateSmtpSettings(db, config, legacy);
    expect(stored()?.passwordEncrypted).toBeNull();
  });

  it("posts the message through the Resend API and reports provider failures without the response body", async () => {
    const { db } = settingsDatabase();
    await updateSmtpSettings(db, config, { ...resend, apiKey });
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ id: "sent" }))
      .mockResolvedValueOnce(Response.json({ message: "provider response body" }, { status: 403 }));
    vi.stubGlobal("fetch", request);

    await sendMail(db, config, mail);
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init).toMatchObject({
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${apiKey}`, "User-Agent": "R2-Manager" },
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      ...mail,
      from: '"R2 Manager" <files@example.com>',
      to: [mail.to],
    });
    await expect(sendMail(db, config, mail)).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
      message:
        "Resend rejected the email (HTTP 403). Check the API key permissions and verify the sender domain in Resend.",
    });
  });

  it("keeps existing Brevo settings working as Other SMTP", async () => {
    const { db } = settingsDatabase({
      ...legacy,
      passwordEncrypted: encryptSecret("legacy-password", secret),
    });
    const transport = { sendMail: vi.fn().mockResolvedValue({}), close: vi.fn() };
    const createTransport = vi
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue(transport as never);
    expect(await getSmtpSettings(db)).toMatchObject({ provider: "custom", passwordSet: true });
    await sendMail(db, config, mail);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: legacy.host,
        requireTLS: true,
        auth: { user: legacy.username, pass: "legacy-password" },
      }),
    );
    expect(transport.sendMail).toHaveBeenCalledWith(expect.objectContaining(mail));
    expect(transport.close).toHaveBeenCalledOnce();
  });
});
