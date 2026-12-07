// Zod-free on purpose: the client's first screen imports these constants, and the schemas pull zod in.

/** FILE-01: icons an admin can give a bucket. Names, not markup, so the client decides how each one is drawn. */
export const BUCKET_ICONS = [
  "database",
  "archive",
  "hard-drive",
  "server",
  "cloud",
  "folder",
  "box",
  "package",
  "image",
  "film",
  "music",
  "file-text",
  "code",
  "book",
  "briefcase",
  "camera",
  "globe",
  "shield",
  "lock",
  "star",
] as const;
export type BucketIcon = (typeof BUCKET_ICONS)[number];

/** Named colors, so both themes can map each one to a readable shade. */
export const BUCKET_COLORS = [
  "neutral",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "cyan",
  "blue",
  "pink",
] as const;
export type BucketColor = (typeof BUCKET_COLORS)[number];

/** A bucket's icon and color, as an admin picked them. Validated by bucketAppearanceSchema. */
export interface BucketAppearance {
  icon: BucketIcon;
  color: BucketColor;
}

export const DEFAULT_BUCKET_APPEARANCE: BucketAppearance = { icon: "database", color: "neutral" };
