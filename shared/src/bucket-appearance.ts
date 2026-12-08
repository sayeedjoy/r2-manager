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

/** Named colors, so both themes can map each one to a readable shade. Admins can also pick any CustomColor. */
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
export type PresetColor = (typeof BUCKET_COLORS)[number];
/** A color an admin picked freely: "#rrggbb", lowercase. The client adjusts its lightness per theme to stay readable. */
export type CustomColor = `#${string}`;
export type BucketColor = PresetColor | CustomColor;

/** Exactly what storage and the API accept for a custom color. */
export const CUSTOM_COLOR_PATTERN = /^#[0-9a-f]{6}$/;

export const isPresetColor = (value: unknown): value is PresetColor =>
  typeof value === "string" && (BUCKET_COLORS as readonly string[]).includes(value);

export const isCustomColor = (value: unknown): value is CustomColor =>
  typeof value === "string" && CUSTOM_COLOR_PATTERN.test(value);

export const isBucketColor = (value: unknown): value is BucketColor =>
  isPresetColor(value) || isCustomColor(value);

/** Reads what someone typed ("#AbC", "aabbcc", " #a1b2c3 ") as a CustomColor, or null if it isn't a hex color. */
export function parseCustomColor(input: string): CustomColor | null {
  const hex = input.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((c) => c + c).join("")}`;
  return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : null;
}

/** A bucket's icon and color, as an admin picked them. Validated by bucketAppearanceSchema. */
export interface BucketAppearance {
  icon: BucketIcon;
  color: BucketColor;
}

export const DEFAULT_BUCKET_APPEARANCE: BucketAppearance = { icon: "database", color: "neutral" };
