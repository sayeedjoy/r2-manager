import { Hono, type Context } from "hono";
import { and, desc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import {
  AppError,
  accountEmailCodeRequestSchema,
  changePasswordRequestSchema,
  disableEmailTwoFactorSchema,
  enableEmailTwoFactorSchema,
  regenerateRecoveryCodesRequestSchema,
  totpDisableRequestSchema,
  totpEnableRequestSchema,
  type RecoveryCodesResponse,
  type SessionInfo,
  type TotpSetupResponse,
} from "@r2-manager/shared";
import type { HonoEnv } from "../../types";
import type { Database, DatabaseTransaction } from "../../db/client";
import { sessions, users } from "../../db/schema";
import { checkRateLimit, isRateLimited, type RateLimitOptions } from "../../middleware/rate-limit";
import { recordAudit } from "../../services/audit";
import {
  assertPasswordLogin,
  checkPassword,
  consumeRecoveryCode,
  isTwoFactorEnabled,
  isTotpEnabled,
  setPassword,
  verifyUserTotp,
} from "../../services/auth";
import { decryptSecret, encryptSecret } from "../../services/crypto";
import { clearEmailCode, consumeEmailCode, issueEmailCode } from "../../services/email-two-factor";
import { passwordChangedEmail } from "../../services/email-templates";
import { isMailConfigured, sendMail } from "../../services/mailer";
import {
  clearSessionCookie,
  lockSessionUser,
  requestIp,
  revokeUserSessions,
  SESSION_IDLE_SECONDS,
} from "../../services/sessions";
import {
  generateRecoveryCodes,
  generateTotpSecret,
  otpauthUrl,
  recoveryCodeHash,
  verifyTotp,
} from "../../services/totp";

const app = new Hono<HonoEnv>();

/** Re-entering the password (or a 2FA code) to confirm a sensitive change counts against this, failures only. */
const REAUTH_LIMIT: RateLimitOptions = { max: 10, windowSeconds: 15 * 60 };
type User = typeof users.$inferSelect;

app.use("*", async (c, next) => {
  assertPasswordLogin(c.get("config"));
  await next();
  c.header("Cache-Control", "no-store");
});

async function loadSelf(c: Context<HonoEnv>) {
  const user = await c.var.db.query.users.findFirst({ where: eq(users.id, c.get("user").id) });
  if (!user) throw new AppError("NOT_FOUND", "User not found");
  return user;
}

/** Throws unless `password` is the signed-in user's current password. */
async function confirmPassword(c: Context<HonoEnv>, password: string) {
  const { db } = c.var;
  const self = c.get("user");
  const key = `reauth:${self.id}`;
  if (await isRateLimited(db, key, REAUTH_LIMIT))
    throw new AppError("RATE_LIMITED", "Too many attempts. Wait a few minutes and try again.");
  const user = await checkPassword(db, self.identity, password);
  if (!user) {
    await checkRateLimit(db, key, REAUTH_LIMIT);
    throw new AppError("VALIDATION_ERROR", "Your current password is incorrect");
  }
  return user;
}

function audit(c: Context<HonoEnv>, action: string, db: Pick<Database, "insert"> = c.var.db) {
  return recordAudit(db, {
    actorId: c.get("user").id,
    action,
    target: c.get("user").identity,
    outcome: "success",
    correlationId: c.get("correlationId"),
  });
}

function challengeBinding(user: User): string {
  return JSON.stringify([
    user.identity,
    user.passwordChangedAt,
    user.totpEnabledAt,
    user.emailTwoFactorEnabledAt,
  ]);
}

async function withFactorUser<T>(
  c: Context<HonoEnv>,
  change: (tx: DatabaseTransaction, user: User, id: string) => Promise<T>,
) {
  const id = c.get("sessionId");
  if (!id) throw new AppError("UNAUTHENTICATED", "Sign in to continue");
  return c.var.db.transaction(async (tx) => {
    const user = await lockSessionUser(tx, c.var.user.id, id, false);
    if (!user) throw new AppError("UNAUTHENTICATED", "Sign in to continue");
    return change(tx, user, id);
  });
}

async function recordFactorChange(
  c: Context<HonoEnv>,
  tx: DatabaseTransaction,
  id: string,
  action: string,
) {
  await clearEmailCode(tx, id);
  await revokeUserSessions(tx, c.var.user.id, id);
  await audit(c, action, tx);
}

/** Changes the password and signs out every other session. */
app.post("/password", async (c) => {
  const { db, config } = c.var;
  const body = changePasswordRequestSchema.parse(await c.req.json());
  const user = await confirmPassword(c, body.currentPassword);
  await setPassword(db, user.id, body.newPassword);
  await revokeUserSessions(db, user.id, c.get("sessionId"));
  await audit(c, "account.password.change");
  // R5.4: a heads-up in case it wasn't them, sent after the response. The change itself already succeeded.
  c.var.runAfterResponse("password changed email", () =>
    sendMail(db, config, passwordChangedEmail(user.identity, user.displayName)),
  );
  return c.json({ ok: true });
});

/** Starts 2FA enrollment: a new secret for the authenticator app. Nothing changes until /2fa/enable confirms a code. */
app.post("/2fa/setup", async (c) => {
  const { db, config } = c.var;
  const user = await loadSelf(c);
  if (isTotpEnabled(user))
    throw new AppError("CONFLICT", "The authenticator app is already enabled");
  const secret = generateTotpSecret();
  await db
    .update(users)
    .set({ totpPendingSecret: encryptSecret(secret, config.env.SESSION_SECRET) })
    .where(eq(users.id, user.id));
  return c.json({
    secret,
    otpauthUrl: otpauthUrl("R2 Manager", user.identity, secret),
  } satisfies TotpSetupResponse);
});

/** Finishes enrollment once the app produces a valid code, and returns the recovery codes (shown only this once). */
app.post("/2fa/enable", async (c) => {
  const { db, config } = c.var;
  const { code, emailCode } = totpEnableRequestSchema.parse(await c.req.json());
  const key = `reauth:${c.var.user.id}`;
  if (await isRateLimited(db, key, REAUTH_LIMIT))
    throw new AppError("RATE_LIMITED", "Too many attempts. Wait a few minutes and try again.");
  const result = await withFactorUser(c, async (tx, user, id) => {
    if (isTotpEnabled(user))
      throw new AppError("CONFLICT", "The authenticator app is already enabled");
    if (!user.totpPendingSecret)
      throw new AppError("PRECONDITION_FAILED", "Start two-factor setup first");
    const step = verifyTotp(
      decryptSecret(user.totpPendingSecret, config.env.SESSION_SECRET),
      code,
      null,
    );
    if (step === null)
      return { error: "That authenticator code didn't match. Try the newest code." };
    if (
      user.emailTwoFactorEnabledAt &&
      (!emailCode ||
        !(await consumeEmailCode(
          tx,
          config,
          {
            id,
            userId: user.id,
            purpose: "authenticator",
            binding: challengeBinding(user),
          },
          emailCode,
        )))
    )
      return { error: "That email code is invalid or expired. Request a new code." };

    const recoveryCodes = isTwoFactorEnabled(user) ? [] : generateRecoveryCodes();
    await tx
      .update(users)
      .set({
        totpSecret: user.totpPendingSecret,
        totpPendingSecret: null,
        totpEnabledAt: new Date(),
        totpLastStep: step,
        ...(recoveryCodes.length
          ? { recoveryCodeHashes: recoveryCodes.map(recoveryCodeHash) }
          : {}),
      })
      .where(eq(users.id, user.id));
    await recordFactorChange(c, tx, id, "account.2fa.enable");
    return { recoveryCodes } satisfies RecoveryCodesResponse;
  });
  if (!result.recoveryCodes) {
    await checkRateLimit(db, key, REAUTH_LIMIT);
    throw new AppError("VALIDATION_ERROR", result.error);
  }
  return c.json({ recoveryCodes: result.recoveryCodes } satisfies RecoveryCodesResponse);
});

app.post("/2fa/email/code", async (c) => {
  const { db, config } = c.var;
  const { purpose, password, authenticatorCode } = accountEmailCodeRequestSchema.parse(
    await c.req.json(),
  );
  const checked = await confirmPassword(c, password);
  if (!(await isMailConfigured(db)))
    throw new AppError("PRECONDITION_FAILED", "Email delivery is unavailable.");
  const result = await withFactorUser(c, async (tx, user, id) => {
    if (checked.passwordHash !== user.passwordHash)
      throw new AppError("UNAUTHENTICATED", "Confirm your password again.");
    if (purpose === "enable" ? user.emailTwoFactorEnabledAt : !user.emailTwoFactorEnabledAt) {
      throw new AppError(
        "CONFLICT",
        purpose === "enable"
          ? "Email verification is already enabled"
          : "Email verification isn't enabled",
      );
    }
    if (purpose === "authenticator" && isTotpEnabled(user))
      throw new AppError("CONFLICT", "The authenticator app is already enabled");
    if (
      purpose === "enable" &&
      isTotpEnabled(user) &&
      (!authenticatorCode || !(await verifyUserTotp(tx, config, user, authenticatorCode)))
    )
      return null;
    return {
      session: { id, userId: user.id, purpose, binding: challengeBinding(user) },
      to: user.identity,
    };
  });
  if (!result) {
    await checkRateLimit(db, `reauth:${checked.id}`, REAUTH_LIMIT);
    throw new AppError("VALIDATION_ERROR", "Enter a fresh code from your authenticator app.");
  }
  return c.json(await issueEmailCode(db, config, result.session, result.to, requestIp(c)));
});

app.post("/2fa/email/enable", async (c) => {
  const { emailCode } = enableEmailTwoFactorSchema.parse(await c.req.json());
  const recoveryCodes = await withFactorUser(c, async (tx, user, id) => {
    if (user.emailTwoFactorEnabledAt)
      throw new AppError("CONFLICT", "Email verification is already enabled");
    if (
      !(await consumeEmailCode(
        tx,
        c.var.config,
        { id, userId: user.id, purpose: "enable", binding: challengeBinding(user) },
        emailCode,
      ))
    )
      return null;
    const codes = isTwoFactorEnabled(user) ? [] : generateRecoveryCodes();
    await tx
      .update(users)
      .set({
        emailTwoFactorEnabledAt: new Date(),
        ...(codes.length ? { recoveryCodeHashes: codes.map(recoveryCodeHash) } : {}),
      })
      .where(eq(users.id, user.id));
    await recordFactorChange(c, tx, id, "account.2fa.email.enable");
    return codes;
  });
  if (!recoveryCodes)
    throw new AppError(
      "VALIDATION_ERROR",
      "That email code is invalid or expired. Request a new code.",
    );
  return c.json({ recoveryCodes } satisfies RecoveryCodesResponse);
});

app.post("/2fa/email/disable", async (c) => {
  const { db, config } = c.var;
  const input = disableEmailTwoFactorSchema.parse(await c.req.json());
  const checked = "password" in input ? await confirmPassword(c, input.password) : null;
  const ok = await withFactorUser(c, async (tx, user, id) => {
    if (!user.emailTwoFactorEnabledAt)
      throw new AppError("CONFLICT", "Email verification isn't enabled");
    if (checked && checked.passwordHash !== user.passwordHash)
      throw new AppError("UNAUTHENTICATED", "Confirm your password again.");
    const valid =
      "emailCode" in input
        ? await consumeEmailCode(
            tx,
            config,
            { id, userId: user.id, purpose: "disable", binding: challengeBinding(user) },
            input.emailCode,
          )
        : "authenticatorCode" in input
          ? isTotpEnabled(user) && (await verifyUserTotp(tx, config, user, input.authenticatorCode))
          : await consumeRecoveryCode(tx, user.id, input.recoveryCode);
    if (!valid) return false;
    await tx
      .update(users)
      .set({
        emailTwoFactorEnabledAt: null,
        ...(!isTotpEnabled(user) ? { recoveryCodeHashes: [] } : {}),
      })
      .where(eq(users.id, user.id));
    await recordFactorChange(c, tx, id, "account.2fa.email.disable");
    return true;
  });
  if (!ok) {
    if (checked) await checkRateLimit(db, `reauth:${checked.id}`, REAUTH_LIMIT);
    throw new AppError("VALIDATION_ERROR", "That code is invalid or expired.");
  }
  return c.json({ ok: true });
});

/** Turns 2FA off. Needs both the password and a current code, so a hijacked session alone can't do it. */
app.post("/2fa/disable", async (c) => {
  const { db, config } = c.var;
  const body = totpDisableRequestSchema.parse(await c.req.json());
  const checked = await confirmPassword(c, body.password);
  const ok = await withFactorUser(c, async (tx, user, id) => {
    if (!isTotpEnabled(user))
      throw new AppError("CONFLICT", "The authenticator app is already disabled");
    if (checked.passwordHash !== user.passwordHash)
      throw new AppError("UNAUTHENTICATED", "Confirm your password again.");
    if (!(await verifyUserTotp(tx, config, user, body.code))) return false;
    await tx
      .update(users)
      .set({
        totpSecret: null,
        totpPendingSecret: null,
        totpEnabledAt: null,
        totpLastStep: null,
        ...(!user.emailTwoFactorEnabledAt ? { recoveryCodeHashes: [] } : {}),
      })
      .where(eq(users.id, user.id));
    await recordFactorChange(c, tx, id, "account.2fa.disable");
    return true;
  });
  if (!ok) {
    await checkRateLimit(db, `reauth:${checked.id}`, REAUTH_LIMIT);
    throw new AppError("VALIDATION_ERROR", "That code didn't work. Try the newest one.");
  }
  return c.json({ ok: true });
});

/** Replaces all recovery codes (e.g. after using some, or if the old list may have leaked). */
app.post("/2fa/recovery-codes", async (c) => {
  const { db } = c.var;
  const body = regenerateRecoveryCodesRequestSchema.parse(await c.req.json());
  const user = await confirmPassword(c, body.password);
  if (!isTwoFactorEnabled(user))
    throw new AppError("PRECONDITION_FAILED", "Turn on two-factor authentication first");
  const recoveryCodes = generateRecoveryCodes();
  await db
    .update(users)
    .set({ recoveryCodeHashes: recoveryCodes.map(recoveryCodeHash) })
    .where(eq(users.id, user.id));
  await audit(c, "account.2fa.recovery-codes");
  return c.json({ recoveryCodes } satisfies RecoveryCodesResponse);
});

/** Where this account is signed in. */
app.get("/sessions", async (c) => {
  const now = new Date();
  const rows = await c.var.db
    .select({
      id: sessions.id,
      userAgent: sessions.userAgent,
      ip: sessions.ip,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
    })
    .from(sessions)
    .where(
      and(
        eq(sessions.userId, c.get("user").id),
        eq(sessions.mfaPending, false),
        gt(sessions.expiresAt, now),
        gt(sessions.lastSeenAt, new Date(now.getTime() - SESSION_IDLE_SECONDS * 1000)),
      ),
    )
    .orderBy(desc(sessions.lastSeenAt));
  const current = c.get("sessionId");
  return c.json({
    sessions: rows.map((s): SessionInfo => ({
      id: s.id,
      current: s.id === current,
      userAgent: s.userAgent,
      ip: s.ip,
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
    })),
  });
});

app.post("/sessions/revoke-others", async (c) => {
  const current = c.get("sessionId");
  if (!current) throw new AppError("UNAUTHENTICATED", "Sign in to continue");
  await c.var.db.transaction(async (tx) => {
    await revokeUserSessions(tx, c.get("user").id, current);
    await audit(c, "account.sessions.revoke-others", tx);
  });
  return c.json({ ok: true });
});

app.post("/sessions/revoke-all", async (c) => {
  await c.var.db.transaction(async (tx) => {
    await revokeUserSessions(tx, c.get("user").id);
    await audit(c, "account.sessions.revoke-all", tx);
  });
  clearSessionCookie(c);
  return c.json({ ok: true });
});

app.delete("/sessions/:id", async (c) => {
  const id = z.string().uuid().parse(c.req.param("id"));
  await c.var.db.transaction(async (tx) => {
    const deleted = await tx
      .delete(sessions)
      .where(and(eq(sessions.id, id), eq(sessions.userId, c.get("user").id)))
      .returning({ id: sessions.id });
    if (deleted.length === 0) throw new AppError("NOT_FOUND", "Session not found");
    await audit(c, "account.sessions.revoke", tx);
  });
  if (id === c.get("sessionId")) clearSessionCookie(c);
  return c.json({ ok: true });
});

export default app;
