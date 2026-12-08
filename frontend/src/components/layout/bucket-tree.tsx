import { useMemo, useState, type ReactNode } from "react"
import { useMatch, useNavigate } from "react-router-dom"
import { CircleAlert } from "lucide-react"
import { baseName } from "@r2-manager/shared"
import {
  FileTree,
  FileTreeFile,
  FileTreeFolder,
} from "@/components/motion/file-tree"
import { Spinner } from "@/components/ui/spinner"
import { useSidebar } from "@/components/ui/sidebar"
import { useBuckets, useSubfolders } from "@/hooks/use-listing"
import { bucketPath } from "./nav"
import { BucketIcon } from "@/features/buckets/bucket-icon"
import { iconTint } from "@/features/buckets/bucket-appearance"

// Bucket names can't contain ":", so it safely separates the bucket from the folder prefix.
const nodeId = (bucket: string, prefix: string) => `${bucket}:${prefix}`
function parseId(id: string) {
  const i = id.indexOf(":")
  return { bucket: id.slice(0, i), prefix: id.slice(i + 1) }
}

/**
 * What has to be open for the row of `prefix` to show: the bucket root and every folder above `prefix`. The folder
 * itself stays as it was, so opening a folder doesn't change the tree's shape unless its row was out of sight.
 */
function ancestorIds(bucket: string, prefix: string): string[] {
  const ids = [nodeId(bucket, "")]
  const parts = prefix.split("/").filter(Boolean)
  for (let i = 1; i < parts.length; i++)
    ids.push(nodeId(bucket, `${parts.slice(0, i).join("/")}/`))
  return ids
}

/**
 * FILE-01/NFR-05: buckets and their folders as a tree in the sidebar. Folders load when opened (sharing the listing
 * cache) from their chevron, the folders above the current one open by themselves, and picking a row opens that
 * folder in the listing without opening or closing it in the tree.
 * R1.1: loaded on demand by app-sidebar.tsx, which shows the plain bucket list until it arrives.
 */
export default function BucketTree({ buckets }: { buckets: string[] }) {
  const navigate = useNavigate()
  const { isMobile, setOpenMobile } = useSidebar()
  const match = useMatch("/b/:bucket/*")
  const bucket = match?.params.bucket
  const splat = match?.params["*"] ?? ""
  const here = bucket ? nodeId(bucket, splat ? `${splat}/` : "") : null

  const [expanded, setExpanded] = useState<string[]>(() =>
    bucket ? ancestorIds(bucket, splat ? `${splat}/` : "") : []
  )
  // Navigating anywhere (the tree, the listing, breadcrumbs, the palette) reveals the current folder's row, keeping
  // what was open.
  const [seen, setSeen] = useState(here)
  if (seen !== here) {
    setSeen(here)
    if (bucket) {
      const add = ancestorIds(bucket, splat ? `${splat}/` : "").filter(
        (id) => !expanded.includes(id)
      )
      if (add.length > 0) setExpanded([...expanded, ...add])
    }
  }

  const nodes = useMemo(() => expanded.map(parseId), [expanded])
  const results = useSubfolders(nodes)
  const children = new Map(expanded.map((id, i) => [id, results[i]]))
  const folderColors = useBuckets().data?.folderColors

  // A folder that is loading shows a spinner in place of its icon rather than a "Loading…" row, so the rows below
  // move once, when its folders arrive. Every folder keeps its chevron, because whether one holds folders is only
  // known once it is opened; an open folder with none says so.
  function folder(b: string, prefix: string, name: string, icon?: ReactNode) {
    const id = nodeId(b, prefix)
    const color = prefix ? folderColors?.[b]?.[prefix] : undefined
    const tint = color && color !== "neutral" ? iconTint(color) : undefined
    const result = children.get(id) // none while closed: its rows aren't shown, so they aren't loaded
    let rows: ReactNode = null
    if (result?.isError) {
      rows = (
        <FileTreeFile
          value={`${id}:error`}
          name="Couldn't load"
          disabled
          icon={<CircleAlert className="size-3.5" />}
        />
      )
    } else if (result?.data?.length === 0) {
      rows = (
        <FileTreeFile
          value={`${id}:empty`}
          name="No folders"
          disabled
          icon={<span />}
          className="text-xs italic"
        />
      )
    } else if (result?.data) {
      rows = result.data.map((key) => folder(b, key, baseName(key)))
    }
    return (
      <FileTreeFolder
        key={id}
        value={id}
        name={name}
        icon={result?.isPending ? <Spinner className="size-3.5" /> : icon}
        iconClassName={tint?.className}
        iconStyle={tint?.style}
      >
        {rows}
      </FileTreeFolder>
    )
  }

  return (
    <FileTree
      ariaLabel="Buckets and folders"
      value={here}
      expandedIds={expanded}
      onExpandedChange={setExpanded}
      indent={12}
      onValueChange={(value) => {
        const { bucket: b, prefix } = parseId(value)
        navigate(bucketPath(b, prefix))
        if (isMobile) setOpenMobile(false)
      }}
    >
      {buckets.map((b) =>
        folder(b, "", b, <BucketIcon bucket={b} className="size-4" />)
      )}
    </FileTree>
  )
}
