import { Folder } from "lucide-react"
import type { BucketColor, ObjectEntry } from "@r2-manager/shared"
import {
  FileType,
  getFileType,
  type FileTypeProps,
} from "@/components/reui/file-type"
import { folderTint } from "@/features/buckets/bucket-appearance"
import { cn } from "@/lib/utils"

type IconSize = NonNullable<FileTypeProps["size"]>

// The folder glyph matches FileType's box at each size, so folders and files line up in a column.
const FOLDER_SIZE: Record<IconSize, string> = {
  mini: "size-4.5",
  xs: "size-6",
  sm: "size-8",
  default: "size-10",
  lg: "size-12",
  xl: "size-14",
}

/**
 * One icon per file type, in the format's own color (PDF orange, XLSX green, code in its language color), resolved
 * from the key: the family glyph at list sizes, the extension label at grid sizes. Folders get a filled folder, so they stand apart from files,
 * in the color an admin picked for them (`folderColor`, from useFolderColors) or neutral.
 */
export function FileKindIcon({
  entry,
  size = "mini",
  folderColor = "neutral",
  className,
}: {
  entry: ObjectEntry
  size?: IconSize
  folderColor?: BucketColor
  className?: string
}) {
  if (entry.type === "folder") {
    const tint = folderTint(folderColor)
    return (
      <Folder
        aria-hidden
        strokeWidth={1.75}
        className={cn("shrink-0", tint.className, FOLDER_SIZE[size], className)}
        style={tint.style}
      />
    )
  }
  // Decorative next to the visible name; the listing's Type column already says it in words.
  // Below 32px the extension label shrinks to ~6px text and blurs, so small icons show the family glyph instead.
  return (
    <FileType
      type={getFileType(entry.key)}
      size={size}
      glyph={size === "mini" || size === "xs"}
      variant={size === "mini" || size === "xs" ? "solid" : "outline"}
      aria-hidden
      aria-label={undefined}
      role={undefined}
      className={className}
    />
  )
}
