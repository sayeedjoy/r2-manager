import { createHmac, randomInt } from "node:crypto";
import { and, eq, gt, isNull, lt, lte, or, sql } from "drizzle-orm";
import { AppError } from "@r2-manager/shared";
import type { AppConfig } from "../config";
import type { Database } from "../db/client";
import { sessions } from "../db/schema";
import { checkRateLimit, isRateLimited } from "../middleware/rate-limit";
import { timingSafeStringEqual } from "./crypto";
import { twoFactorCodeEmail } from "./email-templates";
import { isMailConfigured, sendMail } from "./mailer";

const CODE_MINUTES = 5;
const RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const ACCOUNT_LIMIT = { max: 5, windowSeconds: 15 * 60 };
const IP_LIMIT = { max: 25, windowSeconds: 15 * 60 };
const TOO_MANY = "Too many email codes requested. Wait a few minutes and try again.";
const EMPTY_CODE = {
  emailCodeHash: null,
  emailCodePurpose: null,
  emailCodeExpiresAt: null,
  emailCodeAttempts: 0,
};

type Purpose = NonNullable<(typeof sessions.$inferSelect)["emailCodePurpose"]>;
type CodeSession = { id: string; userId: string; purpose: Purpose; binding?: string };

function codeHash(secret: string, session: CodeSession, code: string): string {
  return createHmac("sha256", secret)
    .update(
      JSON.stringify([
        "r2-manager:email-2fa",
        session.userId,
        session.id,
        session.purpose,
        session.binding,
        code,
      ]),
    )
    .digest("hex");
}

export async function issueEmailCode(
  db: Database,
  config: AppConfig,
  session: CodeSession,
  to: string,
  ip: string,
): Promise<{ resendAfterSeconds: number }> {
  const accountKey = `mfa-email-user:${session.userId}`;
  const ipKey = `mfa-email-ip:${ip}`;
  if (
    (await isRateLimited(db, accountKey, ACCOUNT_LIMIT)) ||
    (await isRateLimited(db, ipKey, IP_LIMIT))
  ) {
    throw new AppError("RATE_LIMITED", TOO_MANY);
  }
  if (!(await isMailConfigured(db))) {
    throw new AppError(
      "PRECONDITION_FAILED",
      "Email delivery is unavailable. Try another method or contact an administrator.",
    );
  }

  const now = Date.now();
  const code = randomInt(100_000_000).toString().padStart(8, "0");
  const digest = codeHash(config.env.SESSION_SECRET, session, code);
  const updated = await db
    .update(sessions)
    .set({
      emailCodeHash: digest,
      emailCodeExpiresAt: new Date(now + CODE_MINUTES * 60_000),
      emailCodePurpose: session.purpose,
      emailCodeAttempts: 0,
    })
    .where(
      and(
        eq(sessions.id, session.id),
        eq(sessions.userId, session.userId),
        eq(sessions.mfaPending, session.purpose === "login"),
        gt(sessions.expiresAt, new Date(now)),
        or(
          isNull(sessions.emailCodeExpiresAt),
          lte(
            sessions.emailCodeExpiresAt,
            new Date(now + (CODE_MINUTES * 60 - RESEND_SECONDS) * 1000),
          ),
        ),
      ),
    )
    .returning({ id: sessions.id });
  if (updated.length === 0)
    throw new AppError("RATE_LIMITED", "Wait a minute before requesting another email code.");

  try {
    if (
      !(await checkRateLimit(db, accountKey, ACCOUNT_LIMIT)).allowed ||
      !(await checkRateLimit(db, ipKey, IP_LIMIT)).allowed
    ) {
      throw new AppError("RATE_LIMITED", TOO_MANY);
    }
    try {
      await sendMail(
        db,
        config,
        twoFactorCodeEmail(to, code, CODE_MINUTES, session.purpose === "login"),
      );
    } catch {
      throw new AppError(
        "UPSTREAM_ERROR",
        "Couldn't send the email code. Try again or use another method.",
      );
    }
  } catch (error) {
    await db
      .update(sessions)
      .set(EMPTY_CODE)
      .where(and(eq(sessions.id, session.id), eq(sessions.emailCodeHash, digest)));
    throw error;
  }
  return { resendAfterSeconds: RESEND_SECONDS };
}

/** Consumes exactly one code, and records failed guesses even when verification fails. */
export async function consumeEmailCode(
  db: Pick<Database, "update">,
  config: AppConfig,
  session: CodeSession,
  code: string,
): Promise<boolean> {
  const now = new Date();
  const [attempt] = await db
    .update(sessions)
    .set({ emailCodeAttempts: sql`${sessions.emailCodeAttempts} + 1` })
    .where(
      and(
        eq(sessions.id, session.id),
        eq(sessions.userId, session.userId),
        eq(sessions.mfaPending, session.purpose === "login"),
        gt(sessions.expiresAt, now),
        eq(sessions.emailCodePurpose, session.purpose),
        gt(sessions.emailCodeExpiresAt, now),
        lt(sessions.emailCodeAttempts, MAX_ATTEMPTS),
      ),
    )
    .returning({ hash: sessions.emailCodeHash });
  if (
    !attempt?.hash ||
    !timingSafeStringEqual(attempt.hash, codeHash(config.env.SESSION_SECRET, session, code))
  )
    return false;
  const consumed = await db
    .update(sessions)
    .set(EMPTY_CODE)
    .where(and(eq(sessions.id, session.id), eq(sessions.emailCodeHash, attempt.hash)))
    .returning({ id: sessions.id });
  return consumed.length > 0;
}

export async function clearEmailCode(
  db: Pick<Database, "update">,
  sessionId: string,
): Promise<void> {
  await db.update(sessions).set(EMPTY_CODE).where(eq(sessions.id, sessionId));
}
