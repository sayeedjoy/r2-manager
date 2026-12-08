import { Hono } from "hono";
import type { HonoEnv } from "../../types";
import type { BucketsResponse } from "@r2-manager/shared";
import { grantsFor } from "../../services/authz";
import {
  getBucketAppearance,
  getFolderColors,
  visibleFolderColors,
} from "../../services/bucket-appearance";

const app = new Hono<HonoEnv>();

/** FILE-01: lists buckets the current user may browse, derived from role/grants. Denied buckets are never listed. */
app.get("/", async (c) => {
  const user = c.get("user");
  const db = c.get("db");
  const config = c.get("config");

  const grants = await grantsFor(db, user, config.buckets);
  const buckets = [...new Set(grants.map((g) => g.bucket))];
  // The demo has no database, so its buckets and folders keep the default look.
  const stored = config.demo ? {} : await getBucketAppearance(db);
  const folderColors = config.demo ? {} : visibleFolderColors(await getFolderColors(db), grants);
  const appearance = Object.fromEntries(
    Object.entries(stored).filter(([bucket]) => buckets.includes(bucket)),
  );

  return c.json({ buckets, appearance, folderColors } satisfies BucketsResponse);
});

export default app;
