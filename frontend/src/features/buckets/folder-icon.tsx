import { Folder, type LucideProps } from "lucide-react"
import { cn } from "@/lib/utils"
import { folderTint, useFolderColor } from "./bucket-appearance"

/**
 * The folder glyph for the folder at `prefix` ("a/b/") in `bucket`, in the color an admin picked for it. For a single
 * folder, such as a page header or a recent-folders row; listings look colors up once with useFolderColors.
 */
export function FolderIcon({
  bucket,
  prefix,
  className,
  style,
  ...props
}: LucideProps & { bucket: string; prefix: string }) {
  const tint = folderTint(useFolderColor(bucket, prefix))
  return (
    <Folder
      aria-hidden
      strokeWidth={1.75}
      {...props}
      className={cn(className, tint.className)}
      style={{ ...style, ...tint.style }}
    />
  )
}
