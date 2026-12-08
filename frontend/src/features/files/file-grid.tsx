import { useState } from "react"
import { VirtuosoGrid, type GridComponents } from "react-virtuoso"
import type { BucketColor, ObjectEntry } from "@r2-manager/shared"
import { baseName, previewKindFor } from "@r2-manager/shared"
import { Checkbox } from "@/components/ui/checkbox"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { api } from "@/lib/api"
import { formatBytes } from "@/lib/format"
import { cn } from "@/lib/utils"
import { FileKindIcon } from "./file-icon"
import { useEntryDnd } from "./file-dnd"
import { actionGroups } from "./file-actions"
import type { FileAction } from "./file-table"

export interface FileGridProps {
  bucket: string
  /** Already sorted by the page, in the order the View menu picked. */
  entries: ObjectEntry[]
  selected: Set<string>
  onToggleSelect: (key: string) => void
  onOpen: (entry: ObjectEntry) => void
  /** The same actions as the list view's row menu, on right-click. */
  actions: FileAction[]
  /** The element that scrolls the listing. Only the tiles near its viewport are rendered. */
  scrollParent: HTMLElement
  onEndReached?: () => void
  /** Colors an admin picked for folders in this bucket, by folder key (useFolderColors). */
  folderColors?: Record<string, BucketColor>
}

type TileContext = Pick<
  FileGridProps,
  | "bucket"
  | "selected"
  | "onToggleSelect"
  | "onOpen"
  | "actions"
  | "folderColors"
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
  actions,
  scrollParent,
  onEndReached,
  folderColors,
}: FileGridProps) {
  const selecting = entries.some((e) => selected.has(e.key))
  return (
    <div data-selecting={selecting || undefined} className="group/grid">
      <VirtuosoGrid<ObjectEntry, TileContext>
        customScrollParent={scrollParent}
        data={entries}
        context={{
          bucket,
          selected,
          onToggleSelect,
          onOpen,
          actions,
          folderColors,
        }}
        computeItemKey={(_, entry) => entry.key}
        increaseViewportBy={600}
        endReached={onEndReached}
        components={COMPONENTS}
        itemContent={(_, entry, ctx) => <Tile entry={entry} ctx={ctx} />}
      />
    </div>
  )
}

function Tile({ entry, ctx }: { entry: ObjectEntry; ctx: TileContext }) {
  const name = baseName(entry.key)
  const isSelected = ctx.selected.has(entry.key)
  const { ref, dragListeners, isDragged, isDropTarget } = useEntryDnd(entry)
  const groups = actionGroups(ctx.actions, entry)

  return (
    <>
      <ContextMenu>
        {/* Radius is concentric: rounded-xl tile minus p-1.5 padding gives the rounded-md preview inside it. */}
        <ContextMenuTrigger
          render={
            <button
              ref={ref}
              type="button"
              {...dragListeners}
              onClick={() => ctx.onOpen(entry)}
              data-selected={isSelected || undefined}
              data-drop-target={isDropTarget || undefined}
              className={cn(
                "flex w-full flex-col gap-2 rounded-xl p-2 pb-2.5 text-left shadow-hair transition-[background-color,box-shadow,opacity] outline-none hover:shadow-seg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid data-drop-target:bg-accent data-drop-target:ring-2 data-drop-target:ring-primary data-selected:bg-accent data-selected:shadow-[0_0_0_1px_var(--primary)]",
                isDragged && "opacity-40"
              )}
            />
          }
        >
          <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-card">
            <TilePreview
              bucket={ctx.bucket}
              entry={entry}
              folderColor={ctx.folderColors?.[entry.key]}
            />
          </div>
          <div className="min-w-0 px-1">
            <p className="truncate text-sm font-medium" title={name}>
              {name}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {entry.type === "folder" ? "Folder" : formatBytes(entry.size)}
            </p>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-44">
          {groups.map((group, i) => (
            <ContextMenuGroup key={i}>
              {i > 0 && <ContextMenuSeparator />}
              {group.map(
                ({ label, icon: ActionIcon, destructive, onSelect }) => (
                  <ContextMenuItem
                    key={label}
                    variant={destructive ? "destructive" : "default"}
                    onClick={() => onSelect(entry)}
                  >
                    {ActionIcon && <ActionIcon />}
                    {label}
                  </ContextMenuItem>
                )
              )}
            </ContextMenuGroup>
          ))}
        </ContextMenuContent>
      </ContextMenu>
      {/* A sibling rather than a child: a checkbox can't be nested inside the tile's button. Hidden until right-click >
          Select starts a selection. */}
      <Checkbox
        className="pointer-events-none absolute top-3 left-3 bg-background opacity-0 transition-opacity group-data-selecting/grid:pointer-events-auto group-data-selecting/grid:opacity-100 has-focus-visible:opacity-100"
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
  folderColor,
}: {
  bucket: string
  entry: ObjectEntry
  folderColor?: BucketColor
}) {
  const [failed, setFailed] = useState(false)
  const showThumbnail =
    !failed &&
    entry.type === "file" &&
    previewKindFor(entry.key) === "image" &&
    (entry.size ?? 0) <= MAX_THUMBNAIL_BYTES

  if (!showThumbnail)
    return <FileKindIcon entry={entry} size="xl" folderColor={folderColor} />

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
