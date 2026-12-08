import { z } from "zod";
import { AUTH_MODES, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./auth-mode";

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`);

/** Identities are emails, compared case-insensitively, so they're stored trimmed and lowercased. */
export const emailSchema = z
  .string()
  .trim()
  .max(320)
  .email("Enter a valid email address")
  .transform((v) => v.toLowerCase());

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code");
export const emailCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{8}$/, "Enter the 8-digit email code");
const currentPasswordSchema = z.string().min(1).max(PASSWORD_MAX_LENGTH);
const recoveryCodeSchema = z.string().trim().min(1).max(64);
const twoFactorMethodSchema = z.enum(["totp", "email"]);
export type TwoFactorMethod = z.infer<typeof twoFactorMethodSchema>;

export const authStatusSchema = z.object({
  authMode: z.enum(AUTH_MODES),
  /** No admin has been set up yet, so the app shows first-run registration instead of the login page. */
  setupRequired: z.boolean(),
  /** SETUP_TOKEN is set, so first-run registration asks for it. */
  setupTokenRequired: z.boolean(),
  /** Email delivery is configured, so "Forgot password?" can send an email. */
  passwordResetAvailable: z.boolean(),
  /** DEMO_MODE: a read-only showcase with no setup, password reset, account or admin screens. */
  demo: z.boolean().optional(),
  /** DEMO_MODE: the one shared account. It's public, so the sign-in page shows it. */
  demoLogin: z.object({ email: z.string(), password: z.string() }).optional(),
});
export type AuthStatus = z.infer<typeof authStatusSchema>;

export const setupRequestSchema = z.object({
  email: emailSchema.optional(), // taken from the Access JWT in "access" mode
  displayName: z.string().trim().min(1).max(100),
  password: passwordSchema.optional(), // unused in "access" mode
  setupToken: z.string().max(512).optional(),
});

export const loginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

export const loginVerifyRequestSchema = z.union([
  z.object({ code: totpCodeSchema }),
  z.object({ emailCode: emailCodeSchema }),
  z.object({ recoveryCode: recoveryCodeSchema }),
]);
export type LoginVerifyRequest = z.infer<typeof loginVerifyRequestSchema>;

export const loginResponseSchema = z.object({
  /** The password was right and the account has 2FA: POST /auth/login/verify next. */
  mfaRequired: z.boolean(),
  methods: z.array(twoFactorMethodSchema).optional(),
  recoveryAvailable: z.boolean().optional(),
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const forgotPasswordRequestSchema = z.object({ email: emailSchema });

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(1).max(512),
  password: passwordSchema,
});

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  newPassword: passwordSchema,
});

export const totpSetupResponseSchema = z.object({
  secret: z.string(),
  otpauthUrl: z.string(),
});
export type TotpSetupResponse = z.infer<typeof totpSetupResponseSchema>;

export const totpEnableRequestSchema = z.object({
  code: totpCodeSchema,
  emailCode: emailCodeSchema.optional(),
});

export const accountEmailCodeRequestSchema = z.object({
  purpose: z.enum(["enable", "disable", "authenticator"]),
  password: currentPasswordSchema,
  authenticatorCode: totpCodeSchema.optional(),
});
export type AccountEmailCodeRequest = z.infer<typeof accountEmailCodeRequestSchema>;
export const enableEmailTwoFactorSchema = z.object({ emailCode: emailCodeSchema });
export const disableEmailTwoFactorSchema = z.union([
  enableEmailTwoFactorSchema,
  z.object({ password: currentPasswordSchema, authenticatorCode: totpCodeSchema }),
  z.object({ password: currentPasswordSchema, recoveryCode: recoveryCodeSchema }),
]);
export type DisableEmailTwoFactor = z.infer<typeof disableEmailTwoFactorSchema>;

export const totpDisableRequestSchema = z.object({
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  code: totpCodeSchema,
});

export const regenerateRecoveryCodesRequestSchema = z.object({
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

export const recoveryCodesResponseSchema = z.object({ recoveryCodes: z.array(z.string()) });
export type RecoveryCodesResponse = z.infer<typeof recoveryCodesResponseSchema>;

export const sessionInfoSchema = z.object({
  id: z.string(),
  current: z.boolean(),
  userAgent: z.string().nullable(),
  ip: z.string().nullable(),
  createdAt: z.string().datetime(),
  lastSeenAt: z.string().datetime(),
});
export type SessionInfo = z.infer<typeof sessionInfoSchema>;

export const adminSetPasswordRequestSchema = z.object({ password: passwordSchema });
