import { Link } from "react-router-dom"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/motion/breadcrumb"
import { bucketPath } from "@/components/layout/nav"
import { BucketIcon } from "@/features/buckets/bucket-icon"

interface FileBreadcrumbsProps {
  bucket: string
  prefix: string
}

/** Deeper than this, the middle folders fold into beUI's "…" disclosure so the header stays one line. */
const MAX_VISIBLE_SEGMENTS = 2

/** FILE-01: breadcrumbs for the current bucket/prefix (beUI breadcrumb: crumbs slide in and out as you move).
 *  Every ancestor is a real link, so it opens in a new tab too. */
export function FileBreadcrumbs({ bucket, prefix }: FileBreadcrumbsProps) {
  const segments = prefix
    .split("/")
    .filter(Boolean)
    .map((name, i, all) => ({
      name,
      prefix: all.slice(0, i + 1).join("/") + "/",
    }))
  const hiddenCount = Math.max(0, segments.length - MAX_VISIBLE_SEGMENTS)

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList
        className="flex-nowrap"
        // The bucket, the "…", and the last two folders.
        maxItems={MAX_VISIBLE_SEGMENTS + 2}
        overflowLabel={`Show ${hiddenCount} more folders`}
      >
        <BreadcrumbItem key={`bucket:${bucket}`} className="min-w-0">
          {segments.length === 0 ? (
            <BreadcrumbPage>
              <BucketIcon bucket={bucket} />
              <span className="truncate">{bucket}</span>
            </BreadcrumbPage>
          ) : (
            <BreadcrumbLink
              render={(props) => <Link to={bucketPath(bucket)} {...props} />}
            >
              <BucketIcon bucket={bucket} />
              <span className="truncate">{bucket}</span>
            </BreadcrumbLink>
          )}
        </BreadcrumbItem>
        {segments.map((segment, i) => (
          <BreadcrumbItem key={segment.prefix} className="min-w-0">
            <BreadcrumbSeparator />
            {i === segments.length - 1 ? (
              <BreadcrumbPage>
                <span className="truncate">{segment.name}</span>
              </BreadcrumbPage>
            ) : (
              <BreadcrumbLink
                render={(props) => (
                  <Link to={bucketPath(bucket, segment.prefix)} {...props} />
                )}
              >
                <span className="truncate">{segment.name}</span>
              </BreadcrumbLink>
            )}
          </BreadcrumbItem>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
