import {
  Archive,
  Book,
  Box,
  Briefcase,
  Camera,
  Cloud,
  Code,
  Database,
  FileText,
  Film,
  Folder,
  Globe,
  HardDrive,
  Image,
  Lock,
  Music,
  Package,
  Server,
  Shield,
  Star,
  type LucideIcon,
} from "lucide-react"
import type { CSSProperties } from "react"
import {
  DEFAULT_BUCKET_APPEARANCE,
  isCustomColor,
  type BucketAppearance,
  type BucketColor,
  type BucketIcon as BucketIconName,
  type CustomColor,
  type PresetColor,
} from "@r2-manager/shared"
import { useBuckets } from "@/hooks/use-listing"

export const BUCKET_ICON_COMPONENTS: Record<BucketIconName, LucideIcon> = {
  database: Database,
  archive: Archive,
  "hard-drive": HardDrive,
  server: Server,
  cloud: Cloud,
  folder: Folder,
  box: Box,
  package: Package,
  image: Image,
  film: Film,
  music: Music,
  "file-text": FileText,
  code: Code,
  book: Book,
  briefcase: Briefcase,
  camera: Camera,
  globe: Globe,
  shield: Shield,
  lock: Lock,
  star: Star,
}

/** Icon colors that keep AA contrast on the page in both themes. "neutral" inherits, so it looks like before. */
export const BUCKET_COLOR_TEXT: Record<PresetColor, string> = {
  neutral: "",
  red: "text-red-600 dark:text-red-400",
  orange: "text-orange-600 dark:text-orange-400",
  amber: "text-amber-600 dark:text-amber-400",
  green: "text-emerald-600 dark:text-emerald-400",
  teal: "text-teal-600 dark:text-teal-400",
  cyan: "text-cyan-600 dark:text-cyan-400",
  blue: "text-blue-600 dark:text-blue-400",
  pink: "text-pink-600 dark:text-pink-400",
}

/** Swatch fills for the picker. */
export const BUCKET_COLOR_SWATCH: Record<PresetColor, string> = {
  neutral: "bg-ink-3",
  red: "bg-red-500",
  orange: "bg-orange-500",
  amber: "bg-amber-500",
  green: "bg-emerald-500",
  teal: "bg-teal-500",
  cyan: "bg-cyan-500",
  blue: "bg-blue-500",
  pink: "bg-pink-500",
}

/** Folder glyph classes per color: the outline in the color and a faint fill of the same hue. */
export const FOLDER_COLOR_ICON: Record<PresetColor, string> = {
  neutral: "fill-foreground/[0.07] text-ink-2",
  red: "fill-current/15 text-red-600 dark:text-red-400",
  orange: "fill-current/15 text-orange-600 dark:text-orange-400",
  amber: "fill-current/15 text-amber-600 dark:text-amber-400",
  green: "fill-current/15 text-emerald-600 dark:text-emerald-400",
  teal: "fill-current/15 text-teal-600 dark:text-teal-400",
  cyan: "fill-current/15 text-cyan-600 dark:text-cyan-400",
  blue: "fill-current/15 text-blue-600 dark:text-blue-400",
  pink: "fill-current/15 text-pink-600 dark:text-pink-400",
}

/** Each preset as hex, to start the custom picker from the color that's on now. */
export const PRESET_HEX: Record<PresetColor, CustomColor> = {
  neutral: "#737373",
  red: "#ef4444",
  orange: "#f97316",
  amber: "#f59e0b",
  green: "#10b981",
  teal: "#14b8a6",
  cyan: "#06b6d4",
  blue: "#3b82f6",
  pink: "#ec4899",
}

/** Class and style that paint an element in `color`: a preset's class, or text-tint with the hex as --tint. */
export interface Tint {
  className: string
  style?: CSSProperties
}

const custom = (color: CustomColor, className: string): Tint => ({
  className,
  style: { "--tint": color } as CSSProperties,
})

/** An icon's text color. Neutral adds nothing, so the caller's own color stays. */
export function iconTint(color: BucketColor): Tint {
  return isCustomColor(color)
    ? custom(color, "text-tint")
    : { className: BUCKET_COLOR_TEXT[color] ?? "" }
}

/** A folder glyph's outline and faint fill. */
export function folderTint(color: BucketColor): Tint {
  return isCustomColor(color)
    ? custom(color, "fill-current/15 text-tint")
    : { className: FOLDER_COLOR_ICON[color] ?? FOLDER_COLOR_ICON.neutral }
}

const NO_FOLDER_COLORS: Record<string, BucketColor> = {}

/** The icon and color an admin picked for `bucket`, or the default. Reads the cached bucket list. */
export function useBucketAppearance(bucket: string): BucketAppearance {
  const { data } = useBuckets()
  return data?.appearance?.[bucket] ?? DEFAULT_BUCKET_APPEARANCE
}

/** Folder colors an admin picked in `bucket`, keyed by folder key ("a/b/"). One lookup per listing, not per row. */
export function useFolderColors(bucket: string): Record<string, BucketColor> {
  const { data } = useBuckets()
  return data?.folderColors?.[bucket] ?? NO_FOLDER_COLORS
}

/** The color of the folder at `prefix` ("a/b/") in `bucket`, or neutral. */
export function useFolderColor(bucket: string, prefix: string): BucketColor {
  return useFolderColors(bucket)[prefix] ?? "neutral"
}
