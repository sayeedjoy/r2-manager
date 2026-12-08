import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  EllipsisVertical,
  type LucideIcon,
} from "lucide-react"
import { TableVirtuoso, type TableComponents } from "react-virtuoso"
import type { BucketColor, ObjectEntry } from "@r2-manager/shared"
import { baseName } from "@r2-manager/shared"
import { Checkbox } from "@/components/ui/checkbox"
import { actionGroups } from "./file-actions"
import { TableCell, TableHead, TableRow } from "@/components/ui/table"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { RelativeTime } from "@/components/relative-time"
import { formatBytes } from "@/lib/format"
import { cn } from "@/lib/utils"
import { FileKindIcon } from "./file-icon"
import { typeLabel } from "./file-kind"
import { useEntryDnd } from "./file-dnd"
import type {
  Density,
  DisplayProperty,
  SortColumn,
  SortState,
} from "./view-options"

export interface FileAction {
  label: string
  icon?: LucideIcon
  onSelect: (entry: ObjectEntry) => void
  destructive?: boolean
  /** Restricts the action to matching entries (e.g. files only). Shown for everything when omitted. */
  showFor?: (entry: ObjectEntry) => boolean
}

export interface FileTableProps {
  /** Already sorted by the page (view-options.ts sortEntries), so the table, grid and folder cards agree. */
  entries: ObjectEntry[]
  selected: Set<string>
  onToggleSelect: (key: string) => void
  onSelectAll: (checked: boolean) => void
  onOpen: (entry: ObjectEntry) => void
  actions: FileAction[]
  sort: SortState
  onSort: (column: SortColumn) => void
  properties: Record<DisplayProperty, boolean>
  density: Density
  /** The element that scrolls the listing. The table renders only the rows near its viewport. */
  scrollParent: HTMLElement
  /** Called when the last rows come into view, to load the next part of a long folder. */
  onEndReached?: () => void
  /** Colors an admin picked for folders in this bucket, by folder key (useFolderColors). */
  folderColors?: Record<string, BucketColor>
}

type RowContext = Pick<
  FileTableProps,
  | "selected"
  | "onToggleSelect"
  | "onOpen"
  | "actions"
  | "properties"
  | "folderColors"
>

// Virtuoso remounts anything whose component identity changes, so these live at module level and read the
// per-render values from `context`.
const COMPONENTS: TableComponents<ObjectEntry, RowContext> = {
  Table: ({ style, children }) => (
    <table style={style} className="w-full caption-bottom text-sm">
      {children}
    </table>
  ),
  TableHead: ({ style, children, ref }) => (
    // Virtuoso keeps the head sticky; the cells carry the background and the bottom rule so rows don't show through.
    <thead
      ref={ref}
      style={style}
      className="z-10 [&_tr]:border-b-0 [&_tr]:hover:bg-transparent"
    >
      {children}
    </thead>
  ),
  TableBody: ({ style, children, ref }) => (
    <tbody ref={ref} style={style}>
      {children}
    </tbody>
  ),
  TableRow: FileRow,
}

/**
 * FILE-02/FILE-06: sortable list view with multi-select, a right-click context menu, and an always-visible "more
 * actions" menu so the same actions work for touch, keyboard, and assistive technology users. Virtualized, so a
 * folder of tens of thousands of keys scrolls as smoothly as one with ten.
 */
export function FileTable({
  entries,
  selected,
  onToggleSelect,
  onSelectAll,
  onOpen,
  actions,
  sort,
  onSort,
  properties,
  density,
  scrollParent,
  onEndReached,
  folderColors,
}: FileTableProps) {
  const selectedCount = entries.filter((e) => selected.has(e.key)).length
  const allSelected = entries.length > 0 && selectedCount === entries.length
  const sortProps = { sort, onSort }

  return (
    <div
      // Once anything is selected every row shows its checkbox, so the rest can be picked without hunting for them.
      data-selecting={selectedCount > 0 || undefined}
      className={cn(
        "group/table",
        density === "comfortable" && "[&_tbody_td]:py-3.5"
      )}
    >
      <TableVirtuoso<ObjectEntry, RowContext>
        customScrollParent={scrollParent}
        data={entries}
        context={{
          selected,
          onToggleSelect,
          onOpen,
          actions,
          properties,
          folderColors,
        }}
        computeItemKey={(_, entry) => entry.key}
        increaseViewportBy={{ top: 400, bottom: 600 }}
        endReached={onEndReached}
        components={COMPONENTS}
        fixedHeaderContent={() => (
          <TableRow className="[&>th]:h-9 [&>th]:bg-background [&>th]:text-xs [&>th]:shadow-[inset_0_-1px_0_var(--color-border)]">
            <TableHead className="w-10 pl-3">
              {/* Select all only appears once something is selected; Ctrl/⌘+A does the same from the start. */}
              <Checkbox
                className={cn(selectedCount === 0 && "invisible")}
                checked={allSelected}
                indeterminate={selectedCount > 0 && !allSelected}
                onCheckedChange={() => onSelectAll(!allSelected)}
                aria-label="Select all"
              />
            </TableHead>
            <SortableHead label="Name" column="name" {...sortProps} />
            {properties.type && (
              <SortableHead
                label="Type"
                column="type"
                className="hidden w-28 sm:table-cell"
                {...sortProps}
              />
            )}
            {properties.size && (
              <SortableHead
                label="Size"
                column="size"
                className="w-28"
                {...sortProps}
              />
            )}
            {properties.modified && (
              <SortableHead
                label="Modified"
                column="modified"
                className="hidden w-36 md:table-cell"
                {...sortProps}
              />
            )}
            <TableHead className="w-12 pr-3">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        )}
        itemContent={(_, entry, ctx) => <RowCells entry={entry} ctx={ctx} />}
      />
    </div>
  )
}

/** The `tr`: context menu, drag source, and (for folders) drop target. Its cells come from RowCells. */
function FileRow({
  item: entry,
  context: ctx,
  children,
  style,
  ...rest
}: React.ComponentProps<
  NonNullable<TableComponents<ObjectEntry, RowContext>["TableRow"]>
>) {
  const { ref, dragListeners, isDragged, isDropTarget } = useEntryDnd(entry)
  const groups = actionGroups(ctx.actions, entry)

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <TableRow
            {...rest}
            ref={ref}
            style={style}
            {...dragListeners}
            data-state={ctx.selected.has(entry.key) ? "selected" : undefined}
            data-drop-target={isDropTarget || undefined}
            onDoubleClick={() => ctx.onOpen(entry)}
            className={cn(
              // The highlight is painted on the cells, which can round their outer corners; a row's own background can't.
              "group/row border-0 transition-opacity duration-100 *:transition-colors *:duration-100 *:first:rounded-l-lg *:last:rounded-r-lg",
              "hover:bg-transparent hover:*:bg-muted/60 has-aria-expanded:bg-transparent has-aria-expanded:*:bg-muted/60",
              "data-[state=selected]:bg-transparent data-[state=selected]:*:bg-brand-tint",
              "data-drop-target:outline-2 data-drop-target:-outline-offset-2 data-drop-target:outline-primary data-drop-target:*:bg-primary/10",
              isDragged && "opacity-40"
            )}
          />
        }
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="w-44">
        {groups.map((group, i) => (
          <ContextMenuGroup key={i}>
            {i > 0 && <ContextMenuSeparator />}
            {group.map(({ label, icon: ActionIcon, destructive, onSelect }) => (
              <ContextMenuItem
                key={label}
                variant={destructive ? "destructive" : "default"}
                onClick={() => onSelect(entry)}
              >
                {ActionIcon && <ActionIcon />}
                {label}
              </ContextMenuItem>
            ))}
          </ContextMenuGroup>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  )
}

function RowCells({ entry, ctx }: { entry: ObjectEntry; ctx: RowContext }) {
  const name = baseName(entry.key)
  const isSelected = ctx.selected.has(entry.key)
  const groups = actionGroups(ctx.actions, entry)
  const { properties } = ctx

  return (
    <>
      <TableCell
        className="pl-3"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <Checkbox
          // Hidden until something is selected: right-click (or the ⋮ menu) > Select starts a selection, then every row
          // shows its box. Keyboard focus still reveals it.
          className="pointer-events-none opacity-0 transition-opacity duration-100 group-data-selecting/table:pointer-events-auto group-data-selecting/table:opacity-100 has-focus-visible:opacity-100"
          checked={isSelected}
          onCheckedChange={() => ctx.onToggleSelect(entry.key)}
          aria-label={`Select ${name}`}
        />
      </TableCell>
      {/* max-w-0 + w-full lets the name column take the leftover width and truncate instead of widening the table. */}
      <TableCell className="w-full max-w-0">
        <button
          type="button"
          title={name}
          onClick={() => ctx.onOpen(entry)}
          className="flex max-w-full items-center gap-2.5 rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
        >
          <FileKindIcon
            entry={entry}
            size="xs"
            folderColor={ctx.folderColors?.[entry.key]}
          />
          <span className="truncate font-medium">{name}</span>
        </button>
      </TableCell>
      {properties.type && (
        <TableCell className="hidden text-muted-foreground sm:table-cell">
          {typeLabel(entry)}
        </TableCell>
      )}
      {properties.size && (
        <TableCell className="text-muted-foreground tabular-nums">
          {entry.type === "file" ? formatBytes(entry.size) : <NoValue />}
        </TableCell>
      )}
      {properties.modified && (
        <TableCell className="hidden text-muted-foreground md:table-cell">
          {entry.lastModified ? (
            <RelativeTime value={entry.lastModified} />
          ) : (
            <NoValue />
          )}
        </TableCell>
      )}
      <TableCell
        className="pr-3 text-right"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Actions for ${name}`}
                className="text-muted-foreground"
              />
            }
          >
            <EllipsisVertical />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {groups.map((group, i) => (
              <DropdownMenuGroup key={i}>
                {i > 0 && <DropdownMenuSeparator />}
                {group.map(
                  ({ label, icon: ActionIcon, destructive, onSelect }) => (
                    <DropdownMenuItem
                      key={label}
                      variant={destructive ? "destructive" : "default"}
                      onClick={() => onSelect(entry)}
                    >
                      {ActionIcon && <ActionIcon />}
                      {label}
                    </DropdownMenuItem>
                  )
                )}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </>
  )
}

/** Folders have no size or date of their own: a faint dash keeps the column readable without drawing the eye. */
function NoValue() {
  return (
    <>
      <span aria-hidden className="text-muted-foreground/40">
        —
      </span>
      <span className="sr-only">None</span>
    </>
  )
}

interface SortableHeadProps {
  label: string
  column: SortColumn
  sort: SortState
  onSort: (column: SortColumn) => void
  className?: string
}

/** Inactive columns show a faint up-down glyph so every header reads as sortable, not just the active one. */
function SortableHead({
  label,
  column,
  sort,
  onSort,
  className,
}: SortableHeadProps) {
  const active = column === sort.column
  const Icon = !active ? ChevronsUpDown : sort.dir === 1 ? ArrowUp : ArrowDown

  return (
    <TableHead
      className={className}
      aria-sort={
        active ? (sort.dir === 1 ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          "group/sort inline-flex items-center gap-1 rounded-sm font-normal text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid",
          active && "text-foreground"
        )}
      >
        {label}
        <Icon
          className={cn(
            "size-3.5 transition-opacity duration-150",
            !active && "opacity-50 group-hover/sort:opacity-100"
          )}
          aria-hidden
        />
      </button>
    </TableHead>
  )
}
