import { z } from "zod";

export const SMTP_PROVIDERS = ["gmail", "resend", "custom"] as const;
export type SmtpProvider = (typeof SMTP_PROVIDERS)[number];

/**
 * Connection presets. Gmail needs an app password (Google Account -> Security -> App passwords) since
 * it refuses plain account passwords over SMTP.
 */
export const SMTP_PRESETS: Record<"gmail", { host: string; port: number; secure: boolean }> = {
  gmail: { host: "smtp.gmail.com", port: 465, secure: true },
};

/** Admin email settings with write-only credentials. */
export const smtpSettingsSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(SMTP_PROVIDERS),
  host: z.string(),
  port: z.number().int(),
  /** true = implicit TLS (usually 465); false = STARTTLS, which the mailer then requires (usually 587). */
  secure: z.boolean(),
  username: z.string(),
  passwordSet: z.boolean(),
  apiKeySet: z.boolean(),
  fromEmail: z.string(),
  fromName: z.string(),
  updatedAt: z.string().datetime().nullable(),
});
export type SmtpSettings = z.infer<typeof smtpSettingsSchema>;

const emailSettingsFields = z.object({
  enabled: z.boolean(),
  fromEmail: z.string().trim().max(320),
  fromName: z.string().trim().max(100),
});

export const resendApiKeySchema = z
  .string()
  .trim()
  .max(512)
  .regex(/^(?:re_[A-Za-z0-9_-]+)?$/, "Enter a Resend API key beginning with re_");

export const updateSmtpSettingsSchema = z
  .discriminatedUnion("provider", [
    emailSettingsFields.extend({
      // Older clients can still submit the SMTP preset that was saved before Resend.
      provider: z.enum(["gmail", "brevo", "custom"]),
      host: z.string().trim().max(255),
      port: z.number().int().min(1).max(65535),
      secure: z.boolean(),
      username: z.string().trim().max(320),
      password: z.string().max(1024).optional(),
    }),
    emailSettingsFields.extend({
      provider: z.literal("resend"),
      apiKey: resendApiKeySchema.optional(),
    }),
  ])
  .superRefine((v, ctx) => {
    if (!v.enabled) return;
    if (v.provider !== "resend" && !v.host)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["host"], message: "Enter the SMTP host" });
    if (!z.string().email().safeParse(v.fromEmail).success)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fromEmail"],
        message: "Enter a valid sender address",
      });
  });
export type UpdateSmtpSettings = z.infer<typeof updateSmtpSettingsSchema>;

export const sendTestEmailSchema = z.object({ to: z.string().trim().email() });
