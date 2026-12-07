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
import {
  DEFAULT_BUCKET_APPEARANCE,
  type BucketAppearance,
  type BucketColor,
  type BucketIcon as BucketIconName,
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
export const BUCKET_COLOR_TEXT: Record<BucketColor, string> = {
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
export const BUCKET_COLOR_SWATCH: Record<BucketColor, string> = {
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

/** The icon and color an admin picked for `bucket`, or the default. Reads the cached bucket list. */
export function useBucketAppearance(bucket: string): BucketAppearance {
  const { data } = useBuckets()
  return data?.appearance?.[bucket] ?? DEFAULT_BUCKET_APPEARANCE
}
