import type { ObjectEntry } from "@r2-manager/shared"
import { useFolderColors } from "@/features/buckets/bucket-appearance"
import { FileDndProvider } from "./file-dnd"
import { FileGrid } from "./file-grid"
import { FileTable, type FileTableProps } from "./file-table"

export interface ListingViewProps extends FileTableProps {
  view: "list" | "grid"
  bucket: string
  prefix: string
  onMoveInto: (entries: ObjectEntry[], destPrefix: string) => void
}

/**
 * The folder's contents as the virtualized table or grid, with drag-to-move onto folders and the folders above.
 * R1.1: a chunk of its own (virtualization and drag and drop), which browser.tsx starts loading as soon as it runs.
 */
export default function ListingView({
  view,
  bucket,
  prefix,
  onMoveInto,
  ...table
}: ListingViewProps) {
  const { entries, selected } = table
  const folderColors = useFolderColors(bucket)

  return (
    <FileDndProvider
      bucket={bucket}
      prefix={prefix}
      entries={entries}
      selected={selected}
      onMoveInto={onMoveInto}
    >
      {view === "list" ? (
        <FileTable {...table} folderColors={folderColors} />
      ) : (
        <FileGrid
          bucket={bucket}
          entries={entries}
          selected={selected}
          onToggleSelect={table.onToggleSelect}
          onOpen={table.onOpen}
          actions={table.actions}
          scrollParent={table.scrollParent}
          onEndReached={table.onEndReached}
          folderColors={folderColors}
        />
      )}
    </FileDndProvider>
  )
}
