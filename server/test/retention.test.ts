import { describe, expect, it } from "vitest";
import { getTableName, type SQL, type Table } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import type { Database } from "../src/db/client";
import { pruneAuditEvents, pruneOldRecords } from "../src/jobs/retention";

const dialect = new PgDialect();

/** Records each DELETE as its table and rendered WHERE clause, and reports `counts[table]` rows deleted. */
function fakeDb(counts: Record<string, number>) {
  const deletes: { table: string; where: string; params: unknown[] }[] = [];
  const db = {
    delete(table: Table) {
      return {
        where(condition: SQL) {
          const { sql, params } = dialect.sqlToQuery(condition);
          const name = getTableName(table);
          deletes.push({ table: name, where: sql, params });
          return Promise.resolve({ count: counts[name] ?? 0 });
        },
      };
    },
  };
  return { db: db as unknown as Database, deletes };
}

// R6.1: tables that grow with traffic are pruned by the cron so they don't grow forever.
describe("pruneOldRecords", () => {
  it("returns how many rows it deleted from each table", async () => {
    const { db } = fakeDb({ rate_limits: 120, share_transfers: 7, upload_sessions: 3 });
    expect(await pruneOldRecords(db)).toEqual({
      rateLimits: 120,
      shareTransfers: 7,
      uploadSessions: 3,
    });
  });

  it("deletes rate limits a day past their window, transfers after 30 days, and settled uploads after 7 days", async () => {
    const { db, deletes } = fakeDb({});
    await pruneOldRecords(db);
    const byTable = Object.fromEntries(deletes.map((d) => [d.table, d]));

    expect(byTable.rate_limits!.where).toContain(`"window_start" < now() - interval '25 hours'`);
    expect(byTable.share_transfers!.where).toContain(`"reserved_at" < now() - interval '30 days'`);

    const uploads = byTable.upload_sessions!;
    expect(uploads.where).toContain(`"created_at" < now() - interval '7 days'`);
    // A pending upload is still in progress (or waiting for upload-cleanup to abort it in R2), so it is never pruned.
    expect(uploads.where).toMatch(/"status" in \(\$\d+, \$\d+, \$\d+\)/);
    expect(uploads.params).toEqual(["completed", "aborted", "expired"]);
  });
});

// R6.1: audit events are kept for the admin's audit retention setting.
describe("pruneAuditEvents", () => {
  it("deletes nothing when retention is 0 (keep forever)", async () => {
    const { db, deletes } = fakeDb({ audit_events: 50 });
    expect(await pruneAuditEvents(db, 0)).toBe(0);
    expect(deletes).toEqual([]);
  });

  it("deletes events older than the configured number of days", async () => {
    const { db, deletes } = fakeDb({ audit_events: 50 });
    expect(await pruneAuditEvents(db, 90)).toBe(50);
    expect(deletes).toHaveLength(1);
    expect(deletes[0]!.table).toBe("audit_events");
    expect(deletes[0]!.where).toMatch(/"created_at" < now\(\) - make_interval\(days => \$\d+\)/);
    expect(deletes[0]!.params).toEqual([90]);
  });
});
