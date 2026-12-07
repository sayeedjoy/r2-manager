import { useState } from "react"
import { VirtuosoGrid, type GridComponents } from "react-virtuoso"
import type { ObjectEntry } from "@r2-manager/shared"
import { baseName, previewKindFor } from "@r2-manager/shared"
import { Checkbox } from "@/components/ui/checkbox"
import { api } from "@/lib/api"
import { formatBytes } from "@/lib/format"
import { cn } from "@/lib/utils"
import { FileKindIcon } from "./file-icon"
import { useEntryDnd } from "./file-dnd"

export interface FileGridProps {
  bucket: string
  /** Already sorted by the page, in the order the View menu picked. */
  entries: ObjectEntry[]
  selected: Set<string>
  onToggleSelect: (key: string) => void
  onOpen: (entry: ObjectEntry) => void
  /** The element that scrolls the listing. Only the tiles near its viewport are rendered. */
  scrollParent: HTMLElement
  onEndReached?: () => void
}

type TileContext = Pick<
  FileGridProps,
  "bucket" | "selected" | "onToggleSelect" | "onOpen"
>

/** Thumbnails fetch the whole object, so skip them for images too large to be worth it in a grid. */
const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024

// Module level, so Virtuoso doesn't remount the list on every render.
const COMPONENTS: GridComponents<TileContext> = {
  List: ({ style, children, ref }) => (
    <ul
      ref={ref as React.Ref<HTMLUListElement>}
      style={style}
      className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3 p-3"
    >
      {children}
    </ul>
  ),
  Item: ({ children, ref, "data-index": index }) => (
    <li
      ref={ref as React.Ref<HTMLLIElement>}
      data-index={index}
      className="group/tile relative"
    >
      {children}
    </li>
  ),
}

/** FILE-02: grid view, as an alternative to the list view in file-table.tsx. Virtualized like the table. */
export function FileGrid({
  bucket,
  entries,
  selected,
  onToggleSelect,
  onOpen,
  scrollParent,
  onEndReached,
}: FileGridProps) {
  return (
    <VirtuosoGrid<ObjectEntry, TileContext>
      customScrollParent={scrollParent}
      data={entries}
      context={{ bucket, selected, onToggleSelect, onOpen }}
      computeItemKey={(_, entry) => entry.key}
      increaseViewportBy={600}
      endReached={onEndReached}
      components={COMPONENTS}
      itemContent={(_, entry, ctx) => <Tile entry={entry} ctx={ctx} />}
    />
  )
}

function Tile({ entry, ctx }: { entry: ObjectEntry; ctx: TileContext }) {
  const name = baseName(entry.key)
  const isSelected = ctx.selected.has(entry.key)
  const { ref, dragListeners, isDragged, isDropTarget } = useEntryDnd(entry)

  return (
    <>
      {/* Radius is concentric: rounded-xl tile minus p-1.5 padding gives the rounded-md preview inside it. */}
      <button
        ref={ref}
        type="button"
        {...dragListeners}
        onClick={() => ctx.onOpen(entry)}
        data-selected={isSelected || undefined}
        data-drop-target={isDropTarget || undefined}
        className={cn(
          "flex w-full flex-col gap-2 rounded-xl p-1.5 pb-2.5 text-left shadow-hair transition-[background-color,box-shadow,opacity] outline-none hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid data-drop-target:bg-primary/10 data-drop-target:ring-2 data-drop-target:ring-primary data-selected:bg-muted data-selected:ring-2 data-selected:ring-primary",
          isDragged && "opacity-40"
        )}
      >
        <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md bg-muted">
          <TilePreview bucket={ctx.bucket} entry={entry} />
        </div>
        <div className="min-w-0 px-1">
          <p className="truncate text-sm font-medium" title={name}>
            {name}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {entry.type === "folder" ? "Folder" : formatBytes(entry.size)}
          </p>
        </div>
      </button>
      {/* A sibling rather than a child: a checkbox can't be nested inside the tile's button. */}
      <Checkbox
        className="absolute top-3 left-3 bg-background opacity-0 transition-opacity group-hover/tile:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 data-checked:opacity-100"
        checked={isSelected}
        onCheckedChange={() => ctx.onToggleSelect(entry.key)}
        aria-label={`Select ${name}`}
      />
    </>
  )
}

function TilePreview({
  bucket,
  entry,
}: {
  bucket: string
  entry: ObjectEntry
}) {
  const [failed, setFailed] = useState(false)
  const showThumbnail =
    !failed &&
    entry.type === "file" &&
    previewKindFor(entry.key) === "image" &&
    (entry.size ?? 0) <= MAX_THUMBNAIL_BYTES

  if (!showThumbnail) return <FileKindIcon entry={entry} size="xl" />

  return (
    <img
      src={api.contentUrl(bucket, entry.key)}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className="size-full rounded-md object-cover outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
    />
  )
}
