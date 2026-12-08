import { Hono } from "hono";
import type { HonoEnv } from "../../types";
import { cleanupExpiredUploads } from "../../jobs/upload-cleanup";
import { cleanupAuthRecords } from "../../jobs/auth-cleanup";
import { pruneAuditEvents, pruneOldRecords } from "../../jobs/retention";
import { getSettings } from "../../services/settings";
import { timingSafeStringEqual } from "../../services/crypto";

const app = new Hono<HonoEnv>();

/** Vercel Cron / Dokploy schedule trigger for background jobs (upload cleanup, expired sessions and reset links,
 * and R6.1 pruning of old rate-limit, transfer, upload and audit rows). */
app.post("/cron", async (c) => {
  const { config, db, storage } = c.var;
  const secret = config.env.CRON_SECRET;
  const provided = c.req.header("x-cron-secret");
  if (!secret || !provided || !timingSafeStringEqual(provided, secret))
    return c.json({ error: "Unauthorized" }, 401);

  const expiredUploads = await cleanupExpiredUploads(db, storage);
  const expiredAuth = await cleanupAuthRecords(db);
  // Runs after upload cleanup, so uploads it just marked expired are kept the full 7 days.
  const pruned = await pruneOldRecords(db);
  const { auditRetentionDays } = await getSettings(db);
  const prunedAuditEvents = await pruneAuditEvents(db, auditRetentionDays);
  return c.json({
    ok: true,
    expiredUploads,
    expiredAuth,
    pruned: { ...pruned, auditEvents: prunedAuditEvents },
  });
});

export default app;
