import { eq } from "drizzle-orm";
import { bucketAppearanceSchema, type BucketAppearance } from "@r2-manager/shared";
import type { Database } from "../db/client";
import { appSettings } from "../db/schema";

const KEY = "bucket_appearance";

/** FILE-01: per-bucket icon and color an admin picked, keyed by bucket name. Unknown or malformed entries are dropped. */
export async function getBucketAppearance(db: Database): Promise<Record<string, BucketAppearance>> {
  const row = await db.query.appSettings.findFirst({ where: eq(appSettings.key, KEY) });
  const stored = (row?.value ?? {}) as Record<string, unknown>;
  const result: Record<string, BucketAppearance> = {};
  for (const [bucket, value] of Object.entries(stored)) {
    const parsed = bucketAppearanceSchema.safeParse(value);
    if (parsed.success) result[bucket] = parsed.data;
  }
  return result;
}

/** Sets a bucket's appearance, or clears it back to the default with `null`. */
export async function setBucketAppearance(
  db: Database,
  bucket: string,
  appearance: BucketAppearance | null,
): Promise<Record<string, BucketAppearance>> {
  const next = { ...(await getBucketAppearance(db)) };
  if (appearance) next[bucket] = appearance;
  else delete next[bucket];
  await db
    .insert(appSettings)
    .values({ key: KEY, value: next, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}
