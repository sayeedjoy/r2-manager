import { eq } from "drizzle-orm";
import {
  bucketAppearanceSchema,
  isBucketColor,
  type BucketAppearance,
  type BucketColor,
} from "@r2-manager/shared";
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

const FOLDER_KEY = "folder_appearance";
export type FolderColors = Record<string, Record<string, BucketColor>>;

/** FILE-01: folder icon colors an admin picked, as bucket → folder key → color. Malformed entries are dropped. */
export async function getFolderColors(db: Database): Promise<FolderColors> {
  const row = await db.query.appSettings.findFirst({ where: eq(appSettings.key, FOLDER_KEY) });
  const stored = (row?.value ?? {}) as Record<string, unknown>;
  const result: FolderColors = {};
  for (const [bucket, folders] of Object.entries(stored)) {
    if (!folders || typeof folders !== "object") continue;
    for (const [prefix, color] of Object.entries(folders as Record<string, unknown>)) {
      if (prefix.endsWith("/") && isBucketColor(color)) (result[bucket] ??= {})[prefix] = color;
    }
  }
  return result;
}

/** Sets a folder's color, or clears it back to the default with `null`. */
export async function setFolderColor(
  db: Database,
  bucket: string,
  prefix: string,
  color: BucketColor | null,
): Promise<FolderColors> {
  const next = await getFolderColors(db);
  const folders = { ...next[bucket] };
  if (color) folders[prefix] = color;
  else delete folders[prefix];
  if (Object.keys(folders).length > 0) next[bucket] = folders;
  else delete next[bucket];
  await db
    .insert(appSettings)
    .values({ key: FOLDER_KEY, value: next, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}

/** Only the folders a user's grants reach, so a folder's name doesn't leak to someone who can't open it. */
export function visibleFolderColors(
  colors: FolderColors,
  grants: { bucket: string; prefix: string }[],
): FolderColors {
  const result: FolderColors = {};
  for (const [bucket, folders] of Object.entries(colors)) {
    const prefixes = grants.filter((g) => g.bucket === bucket).map((g) => g.prefix);
    if (prefixes.length === 0) continue;
    for (const [prefix, color] of Object.entries(folders)) {
      if (prefixes.some((p) => prefix.startsWith(p))) (result[bucket] ??= {})[prefix] = color;
    }
  }
  return result;
}
