// Plain values with no zod, kept apart from auth.ts so the frontend can use them on its first load without
// pulling in zod and every request schema (R1.2). The schemas that use them live in auth.ts.

/**
 * AUTH-03: how management routes authenticate.
 * - "password": the app's own email + password login (with optional TOTP 2FA).
 * - "access": Cloudflare Access only; the Access email must match an active user.
 * - "both": Access in front AND a password session, for the same email.
 */
export const AUTH_MODES = ["password", "access", "both"] as const;
export type AuthMode = (typeof AUTH_MODES)[number];

export function usesPasswordLogin(mode: AuthMode): boolean {
  return mode !== "access";
}

export const PASSWORD_MIN_LENGTH = 10;
/** scrypt cost grows with input length; capping it keeps a login request from being used to burn CPU. */
export const PASSWORD_MAX_LENGTH = 256;
