/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { CornerLeftUp, Folder, Files } from "lucide-react"
import type { ObjectEntry } from "@r2-manager/shared"
import { baseName, parentPrefix } from "@r2-manager/shared"
import { FileKindIcon } from "./file-icon"
import { BucketIcon } from "@/features/buckets/bucket-icon"

/**
 * FILE-05: drag files and folders onto a folder (a row or tile, or an ancestor in the "Move to" strip) to move
 * them there. Mouse only: touch scrolls the list, and keyboard and touch users have Move in the actions menu and the
 * bulk bar, which run the same transfer. Dragging a selected entry carries the whole selection.
 */

interface DragState {
  entries: ObjectEntry[]
  keys: Set<string>
}

interface FileDndContextValue {
  dragging: DragState | null
  /** Whether `destPrefix` can take the entries being dragged. */
  canDropInto: (destPrefix: string) => boolean
}

const FileDndContext = createContext<FileDndContextValue>({
  dragging: null,
  canDropInto: () => false,
})

interface DropData {
  prefix: string
}

interface FileDndProviderProps {
  bucket: string
  prefix: string
  /** All entries in the listing, to resolve the selection when a selected one is dragged. */
  entries: ObjectEntry[]
  selected: Set<string>
  onMoveInto: (entries: ObjectEntry[], destPrefix: string) => void
  children: ReactNode
}

export function FileDndProvider({
  bucket,
  prefix,
  entries,
  selected,
  onMoveInto,
  children,
}: FileDndProviderProps) {
  const [dragging, setDragging] = useState<DragState | null>(null)
  // A short travel threshold keeps clicks, double-clicks and checkbox taps from turning into drags.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } })
  )

  const canDropInto = useCallback(
    (destPrefix: string) => {
      if (!dragging) return false
      // Not into a dragged folder or anywhere inside it, and not where everything already is.
      if (
        dragging.entries.some(
          (e) => e.type === "folder" && destPrefix.startsWith(e.key)
        )
      )
        return false
      return !dragging.entries.every((e) => parentPrefix(e.key) === destPrefix)
    },
    [dragging]
  )

  function handleDragStart(event: DragStartEvent) {
    const entry = (event.active.data.current as { entry: ObjectEntry }).entry
    const group = selected.has(entry.key)
      ? entries.filter((e) => selected.has(e.key))
      : [entry]
    setDragging({ entries: group, keys: new Set(group.map((e) => e.key)) })
  }

  function handleDragEnd(event: DragEndEvent) {
    const dest = event.over?.data.current as DropData | undefined
    if (dragging && dest && canDropInto(dest.prefix))
      onMoveInto(dragging.entries, dest.prefix)
    setDragging(null)
  }

  const value = useMemo(
    () => ({ dragging, canDropInto }),
    [dragging, canDropInto]
  )

  return (
    <FileDndContext.Provider value={value}>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDragging(null)}
        accessibility={{
          screenReaderInstructions: { draggable: "" },
          announcements: {
            onDragStart: ({ active }) =>
              `Picked up "${baseName((active.data.current as { entry: ObjectEntry }).entry.key)}".`,
            onDragOver: ({ over }) =>
              over
                ? `Over ${dropLabel((over.data.current as DropData).prefix, bucket)}.`
                : "",
            onDragEnd: ({ over }) =>
              over
                ? `Dropped on ${dropLabel((over.data.current as DropData).prefix, bucket)}.`
                : "Dropped.",
            onDragCancel: () => "Move canceled.",
          },
        }}
      >
        <AncestorDropStrip bucket={bucket} prefix={prefix} />
        {children}
        <DragOverlay dropAnimation={null}>
          {dragging && <DragPreview entries={dragging.entries} />}
        </DragOverlay>
      </DndContext>
    </FileDndContext.Provider>
  )
}

function dropLabel(prefix: string, bucket: string): string {
  return prefix ? baseName(prefix) : bucket
}

/**
 * Drag and drop for one listing entry. Every entry can be dragged; folders are also drop targets.
 * Spread `dragListeners` on the element that starts a drag and pass `ref` to it.
 */
export function useEntryDnd(entry: ObjectEntry) {
  const { dragging, canDropInto } = useContext(FileDndContext)
  const isFolder = entry.type === "folder"
  // dnd-kit ids must be unique; the "item" namespace keeps these apart from the "Move to" strip's drop targets.
  const drag = useDraggable({ id: `item:${entry.key}`, data: { entry } })
  const disabled = !isFolder || !canDropInto(entry.key)
  const drop = useDroppable({
    id: `item:into:${entry.key}`,
    data: { prefix: entry.key } satisfies DropData,
    disabled,
  })
  const { setNodeRef: setDragRef } = drag
  const { setNodeRef: setDropRef } = drop
  const ref = useCallback(
    (node: HTMLElement | null) => {
      setDragRef(node)
      setDropRef(node)
    },
    [setDragRef, setDropRef]
  )

  return {
    ref,
    dragListeners: drag.listeners,
    /** Part of what is being dragged, so it can fade in place. */
    isDragged: !!dragging?.keys.has(entry.key),
    /** A valid drop target with the pointer over it. */
    isDropTarget: drop.isOver && !disabled,
  }
}

/** A drop target for a folder above this one, in the "Move to" strip. */
function useFolderDrop(prefix: string) {
  const { canDropInto } = useContext(FileDndContext)
  const disabled = !canDropInto(prefix)
  const drop = useDroppable({
    id: `ancestor:${prefix || "/"}`,
    data: { prefix } satisfies DropData,
    disabled,
  })
  return { ref: drop.setNodeRef, isDropTarget: drop.isOver && !disabled }
}

/** While dragging inside a subfolder, offers the folders above it as targets, so items can move up as well as down. */
function AncestorDropStrip({
  bucket,
  prefix,
}: {
  bucket: string
  prefix: string
}) {
  const { dragging } = useContext(FileDndContext)
  if (!dragging || !prefix) return null

  const ancestors: string[] = []
  for (let p = parentPrefix(prefix); ; p = parentPrefix(p)) {
    ancestors.unshift(p)
    if (!p) break
  }

  return (
    // Zero-height and sticky, so it stays at the top of the scrolling listing without pushing the rows down.
    <div className="pointer-events-none sticky top-2 z-30 flex h-0 justify-center overflow-visible px-3">
      <div
        role="group"
        aria-label="Move to a folder above"
        className="pointer-events-auto flex h-fit max-w-full animate-in items-center gap-1 overflow-x-auto rounded-xl bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-150 fade-in-0 slide-in-from-top-1"
      >
        <span className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
          <CornerLeftUp className="size-3.5" aria-hidden />
          Move to
        </span>
        {ancestors.map((p) => (
          <AncestorChip
            bucket={bucket}
            key={p || "/"}
            prefix={p}
            label={dropLabel(p, bucket)}
            isRoot={!p}
          />
        ))}
      </div>
    </div>
  )
}

function AncestorChip({
  bucket,
  prefix,
  label,
  isRoot,
}: {
  bucket: string
  prefix: string
  label: string
  isRoot: boolean
}) {
  const { ref, isDropTarget } = useFolderDrop(prefix)
  return (
    <span
      ref={ref}
      data-drop-target={isDropTarget || undefined}
      className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-150 data-drop-target:bg-primary data-drop-target:text-primary-foreground"
    >
      {isRoot ? (
        <BucketIcon bucket={bucket} className="size-3.5" />
      ) : (
        <Folder className="size-3.5" aria-hidden />
      )}
      <span className="max-w-40 truncate">{label}</span>
    </span>
  )
}

function DragPreview({ entries }: { entries: ObjectEntry[] }) {
  const single = entries.length === 1 ? entries[0] : null
  return (
    <div className="inline-flex max-w-64 cursor-grabbing items-center gap-2 rounded-full bg-popover py-1.5 pr-3.5 pl-2.5 text-sm font-medium text-popover-foreground shadow-lg ring-1 ring-foreground/10">
      {single ? (
        <FileKindIcon entry={single} />
      ) : (
        <Files className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <span className="truncate">
        {single ? baseName(single.key) : `${entries.length} items`}
      </span>
    </div>
  )
}
