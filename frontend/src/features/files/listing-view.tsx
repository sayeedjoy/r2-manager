import type { ObjectEntry } from "@r2-manager/shared"
import { FileDndProvider } from "./file-dnd"
import { FileGrid } from "./file-grid"
import { FileTable, type FileTableProps } from "./file-table"
import { FolderCards } from "./folder-cards"

export interface ListingViewProps extends Omit<FileTableProps, "header"> {
  view: "list" | "grid"
  bucket: string
  prefix: string
  onMoveInto: (entries: ObjectEntry[], destPrefix: string) => void
}

/**
 * The folder's contents: folder cards, then the virtualized table or grid, with drag-to-move across all of them.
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
  const folders = entries.filter((e) => e.type === "folder")
  // Cards are shortcuts for folders mixed in among files. When the list is all folders, they'd only repeat it.
  const showFolderCards =
    view === "list" && folders.length > 0 && folders.length < entries.length

  return (
    <FileDndProvider
      bucket={bucket}
      prefix={prefix}
      entries={entries}
      selected={selected}
      onMoveInto={onMoveInto}
    >
      {view === "list" ? (
        <FileTable
          {...table}
          header={
            showFolderCards && (
              <>
                <section
                  aria-labelledby="folders-heading"
                  className="flex flex-col gap-2 px-3 pt-3"
                >
                  <h2
                    id="folders-heading"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Folders
                  </h2>
                  <FolderCards folders={folders} onOpen={table.onOpen} />
                </section>
                <h2 className="px-3 pt-4 pb-1 text-xs font-medium text-muted-foreground">
                  All items
                </h2>
              </>
            )
          }
        />
      ) : (
        <FileGrid
          bucket={bucket}
          entries={entries}
          selected={selected}
          onToggleSelect={table.onToggleSelect}
          onOpen={table.onOpen}
          scrollParent={table.scrollParent}
          onEndReached={table.onEndReached}
        />
      )}
    </FileDndProvider>
  )
}
