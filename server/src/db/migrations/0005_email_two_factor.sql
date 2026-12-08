ALTER TABLE "sessions" ADD COLUMN "email_code_hash" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "email_code_purpose" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "email_code_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "email_code_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_two_factor_enabled_at" timestamp with time zone;