import { and, inArray, lt, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { auditEvents, rateLimits, shareTransfers, uploadSessions } from "../db/schema";

/**
 * R6.1: deletes rows that only grow with traffic and that nothing reads once they are old.
 * - rate_limits: the longest window is an hour, so a row is dead after that; it is kept a day past that window.
 * - share_transfers: kept 30 days. The transfer cookie is signed and carries its own expiry, so nothing reads old rows.
 * - upload_sessions: completed, aborted or expired ones are kept 7 days. Pending ones are left for upload-cleanup,
 *   which aborts the upload in R2 first.
 * Counts come from the driver's affected-row count, so a flood of rate-limit keys isn't sent back to the app.
 */
export async function pruneOldRecords(
  db: Database,
): Promise<{ rateLimits: number; shareTransfers: number; uploadSessions: number }> {
  const rateLimitRows = await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, sql`now() - interval '25 hours'`));
  const transferRows = await db
    .delete(shareTransfers)
    .where(lt(shareTransfers.reservedAt, sql`now() - interval '30 days'`));
  const uploadRows = await db
    .delete(uploadSessions)
    .where(
      and(
        inArray(uploadSessions.status, ["completed", "aborted", "expired"]),
        lt(uploadSessions.createdAt, sql`now() - interval '7 days'`),
      ),
    );
  return {
    rateLimits: rateLimitRows.count,
    shareTransfers: transferRows.count,
    uploadSessions: uploadRows.count,
  };
}

/** R6.1: deletes audit events older than the admin's audit retention setting. 0 keeps them forever. */
export async function pruneAuditEvents(db: Database, retentionDays: number): Promise<number> {
  if (retentionDays <= 0) return 0;
  const deleted = await db
    .delete(auditEvents)
    .where(lt(auditEvents.createdAt, sql`now() - make_interval(days => ${retentionDays})`));
  return deleted.count;
}
