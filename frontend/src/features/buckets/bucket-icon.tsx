import type { LucideProps } from "lucide-react"
import type { BucketAppearance } from "@r2-manager/shared"
import { cn } from "@/lib/utils"
import {
  BUCKET_COLOR_TEXT,
  BUCKET_ICON_COMPONENTS,
  useBucketAppearance,
} from "./bucket-appearance"

/** FILE-01: a bucket's icon in the color an admin picked for it (Admin can change it from the bucket's page). */
export function BucketIcon({
  bucket,
  appearance: override,
  className,
  ...props
}: LucideProps & { bucket: string; appearance?: BucketAppearance }) {
  const stored = useBucketAppearance(bucket)
  const { icon, color } = override ?? stored
  const Icon = BUCKET_ICON_COMPONENTS[icon]
  return (
    <Icon
      aria-hidden
      {...props}
      // The picked color wins over a caller's default text color; "neutral" leaves the caller's in place.
      className={cn(className, BUCKET_COLOR_TEXT[color])}
    />
  )
}
