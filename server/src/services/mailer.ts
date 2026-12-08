import { eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { AppError, type SmtpSettings, type UpdateSmtpSettings } from "@r2-manager/shared";
import type { AppConfig } from "../config";
import type { Database } from "../db/client";
import { appSettings } from "../db/schema";
import { decryptSecret, encryptSecret } from "./crypto";

const SMTP_KEY = "smtp";

/** The encrypted credential is the SMTP password or Resend API key for the active provider. */
interface StoredSmtp {
  enabled: boolean;
  provider: SmtpSettings["provider"];
  host: string;
  port: number;
  secure: boolean;
  username: string;
  passwordEncrypted: string | null;
  fromEmail: string;
  fromName: string;
}

const DEFAULT_SMTP: StoredSmtp = {
  enabled: false,
  provider: "gmail",
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  username: "",
  passwordEncrypted: null,
  fromEmail: "",
  fromName: "R2 Manager",
};

async function readStored(db: Database): Promise<{ value: StoredSmtp; updatedAt: Date | null }> {
  const row = await db.query.appSettings.findFirst({ where: eq(appSettings.key, SMTP_KEY) });
  if (!row) return { value: DEFAULT_SMTP, updatedAt: null };
  const { provider, ...stored } = row.value as Partial<Omit<StoredSmtp, "provider">> & {
    provider?: StoredSmtp["provider"] | "brevo";
  };
  const value: StoredSmtp = {
    ...DEFAULT_SMTP,
    ...stored,
    provider: provider === "brevo" ? "custom" : (provider ?? DEFAULT_SMTP.provider),
  };
  return { value, updatedAt: row.updatedAt };
}

/** Admin view exposes only whether the credential is set. */
export async function getSmtpSettings(db: Database): Promise<SmtpSettings> {
  const { value, updatedAt } = await readStored(db);
  const { passwordEncrypted, ...rest } = value;
  return {
    ...rest,
    passwordSet: value.provider !== "resend" && !!passwordEncrypted,
    apiKeySet: value.provider === "resend" && !!passwordEncrypted,
    updatedAt: updatedAt?.toISOString() ?? null,
  };
}

export async function updateSmtpSettings(
  db: Database,
  config: AppConfig,
  input: UpdateSmtpSettings,
): Promise<SmtpSettings> {
  const { value: current } = await readStored(db);
  const { enabled, provider, fromEmail, fromName } = input;
  const resend = input.provider === "resend";
  const credential = resend ? input.apiKey : input.password;
  const sameTransport = resend === (current.provider === "resend");
  const passwordEncrypted = credential
    ? encryptSecret(credential, config.env.SESSION_SECRET)
    : sameTransport
      ? current.passwordEncrypted
      : null;
  if (resend && enabled && !passwordEncrypted) {
    throw new AppError("VALIDATION_ERROR", "Enter a Resend API key to enable email delivery.");
  }

  const next: StoredSmtp = {
    enabled,
    provider: provider === "brevo" ? "custom" : provider,
    fromEmail,
    fromName,
    passwordEncrypted,
    ...(resend
      ? { host: "", port: 587, secure: false, username: "" }
      : {
          host: input.host,
          port: input.port,
          secure: input.secure,
          username: input.username,
        }),
  };
  await db
    .insert(appSettings)
    .values({ key: SMTP_KEY, value: next, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: next, updatedAt: new Date() } });
  return getSmtpSettings(db);
}

export async function isMailConfigured(db: Database): Promise<boolean> {
  const { value } = await readStored(db);
  return isConfigured(value);
}

function isConfigured(settings: StoredSmtp): boolean {
  return (
    settings.enabled &&
    !!settings.fromEmail &&
    (settings.provider === "resend" ? !!settings.passwordEncrypted : !!settings.host)
  );
}

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Sends one email with the saved delivery settings. */
export async function sendMail(db: Database, config: AppConfig, mail: OutgoingMail): Promise<void> {
  const { value: smtp } = await readStored(db);
  if (!isConfigured(smtp)) {
    throw new AppError(
      "PRECONDITION_FAILED",
      "Email delivery isn't set up. Ask an administrator to configure it under Email delivery.",
    );
  }

  let pass: string | undefined;
  if (smtp.passwordEncrypted) {
    try {
      pass = decryptSecret(smtp.passwordEncrypted, config.env.SESSION_SECRET);
    } catch {
      throw new AppError(
        "PRECONDITION_FAILED",
        `The saved ${smtp.provider === "resend" ? "Resend API key" : "SMTP password"} can't be read. Enter it again.`,
      );
    }
  }

  if (smtp.provider === "resend") {
    if (!pass)
      throw new AppError("PRECONDITION_FAILED", "Enter a Resend API key under Email delivery.");
    return sendWithResend(smtp, pass, mail);
  }

  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    // Without implicit TLS, insist on STARTTLS instead of silently sending credentials in the clear.
    requireTLS: !smtp.secure,
    auth: smtp.username ? { user: smtp.username, pass } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  try {
    await transport.sendMail({
      from: { name: smtp.fromName || "R2 Manager", address: smtp.fromEmail },
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
  } catch (err) {
    // SMTP errors ("535 Authentication failed", "ECONNREFUSED") are what an admin needs to fix the settings.
    const message = err instanceof Error ? err.message : String(err);
    throw new AppError("UPSTREAM_ERROR", `The SMTP server refused the message: ${message}`);
  } finally {
    transport.close();
  }
}

async function sendWithResend(settings: StoredSmtp, apiKey: string, mail: OutgoingMail) {
  const name = (settings.fromName || "R2 Manager").replace(/[\r\n]/g, " ");
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "User-Agent": "R2-Manager",
      },
      body: JSON.stringify({
        ...mail,
        from: `${JSON.stringify(name)} <${settings.fromEmail}>`,
        to: [mail.to],
      }),
    });
  } catch {
    throw new AppError("UPSTREAM_ERROR", "Couldn't reach the Resend API. Try again later.");
  }

  await response.body?.cancel().catch(() => {});
  if (response.ok) return;

  // Provider responses can contain customer data. Report the status and a safe diagnostic.
  const detail =
    response.status === 429
      ? "Check your Resend usage limits and try again later."
      : response.status < 500
        ? "Check the API key permissions and verify the sender domain in Resend."
        : "Try again later.";
  throw new AppError(
    "UPSTREAM_ERROR",
    `Resend rejected the email (HTTP ${response.status}). ${detail}`,
  );
}
