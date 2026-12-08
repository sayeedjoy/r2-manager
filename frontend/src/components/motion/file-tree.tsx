"use client"
/* eslint-disable react-refresh/only-export-components */
// beui.dev/components/motion/file-tree, in its original design.
// One change from the original: picking a row only selects it (the tree keeps its shape while you browse);
// folders open and close from the chevron or the arrow keys.
// Motion: a hover pill glides between rows (SharedLayoutBg), the selection glides on its own layer, rows press
// to 0.97, the chevron nudges toward a closed folder's contents on hover, and a collapsing folder's rows fade
// out while the rows below glide up. Reduced motion keeps the colour changes and drops every movement.

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { ChevronRight, File, Folder, FolderOpen } from "lucide-react"
import {
  Children,
  Fragment,
  useCallback,
  useId,
  isValidElement,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { SharedLayoutBg } from "@/components/motion/shared-layout-bg"
import { EASE_OUT, SPRING_LAYOUT, SPRING_PRESS, SPRING_SWAP } from "@/lib/ease"
import { useMessages } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type FileTreeItem = {
  value: string
  name: string
  type: "file" | "folder"
  children?: FileTreeItem[]
  icon?: ReactNode
  iconClassName?: string
  iconStyle?: CSSProperties
  disabled?: boolean
  className?: string
}

export interface FileTreeFolderProps {
  /** Unique id, used for selection and in `expandedIds`. */
  value: string
  /** Text shown on the row. */
  name: string
  /** Replaces the default folder icon. */
  icon?: ReactNode
  /** Classes for the icon cell, such as a color; they replace the muted and hover colors. */
  iconClassName?: string
  /** Inline style for the icon cell, such as a custom color's variable. */
  iconStyle?: CSSProperties
  /** Blocks selecting and expanding the folder. */
  disabled?: boolean
  children?: ReactNode
  /** Classes merged onto the folder's row. */
  className?: string
}

export interface FileTreeFileProps {
  /** Unique id, passed to `onValueChange` when the file is selected. */
  value: string
  /** Text shown on the row. */
  name: string
  /** Replaces the default file icon. */
  icon?: ReactNode
  /** Blocks selecting the file. */
  disabled?: boolean
  /** Classes merged onto the file's row. */
  className?: string
}

export type FileTreeClassNames = {
  /** The tree root element. */
  tree?: string
  /** Each file or folder row. */
  item?: string
  /** The file or folder icon in a row. */
  icon?: string
  /** The name text in a row. */
  label?: string
}

/** English defaults. Override per instance with `labels`, or app-wide with `LocaleProvider`. */
export const fileTreeMessages = {
  label: "Files",
}

export type FileTreeMessages = typeof fileTreeMessages

export interface FileTreeProps {
  children: ReactNode
  /** The selected row's value, for controlled use. */
  value?: string | null
  /** The initially selected row's value when uncontrolled. Default: null */
  defaultValue?: string | null
  /** Called with the row's value when a file or folder is selected. */
  onValueChange?: (value: string) => void
  /** Values of the open folders, for controlled use. */
  expandedIds?: string[]
  /** Values of the folders open at first when uncontrolled. Default: [] */
  defaultExpandedIds?: string[]
  /** Called with every open folder's value when a folder opens or closes. */
  onExpandedChange?: (expandedIds: string[]) => void
  /** Accessible name for the tree. Default: "Files" */
  ariaLabel?: string
  /** Override any built-in string. */
  labels?: Partial<FileTreeMessages>
  /** Extra left padding per nesting level, in pixels. Default: 18 */
  indent?: number
  /** Classes merged onto the root element. */
  className?: string
  /** Classes for the tree, each row, its icon and its label. */
  classNames?: FileTreeClassNames
}

type FlatFileTreeItem = {
  item: FileTreeItem
  depth: number
  parentId: string | null
  position: number
  setSize: number
}

// These declarative parts are read by FileTree and turned into one flattened,
// keyboard-navigable collection. They intentionally render nothing alone.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- read by FileTree from the element, not rendered
export function FileTreeFolder(_props: FileTreeFolderProps) {
  return null
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- read by FileTree from the element, not rendered
export function FileTreeFile(_props: FileTreeFileProps) {
  return null
}

const ROW_ENTER = { duration: 0.22, ease: EASE_OUT } as const
// Exits are quicker than entrances and mirror them.
const ROW_EXIT = {
  opacity: 0,
  y: -4,
  transition: { duration: 0.12, ease: EASE_OUT },
} as const
const ROW_EXIT_REDUCED = { opacity: 0, transition: { duration: 0 } } as const
const BRANCH_DRAW = { duration: 0.3, ease: EASE_OUT } as const
const NO_MOTION = { duration: 0 } as const

function flattenItems(
  items: FileTreeItem[],
  expanded: ReadonlySet<string>,
  depth = 0,
  parentId: string | null = null
): FlatFileTreeItem[] {
  return items.flatMap((item, index) => {
    const row = {
      item,
      depth,
      parentId,
      position: index + 1,
      setSize: items.length,
    }

    if (
      item.type !== "folder" ||
      !expanded.has(item.value) ||
      !item.children?.length
    ) {
      return [row]
    }

    return [
      row,
      ...flattenItems(item.children, expanded, depth + 1, item.value),
    ]
  })
}

function itemsFromChildren(children: ReactNode): FileTreeItem[] {
  const items: FileTreeItem[] = []

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return

    if (child.type === Fragment) {
      const props = child.props as { children?: ReactNode }
      items.push(...itemsFromChildren(props.children))
      return
    }

    if (child.type === FileTreeFolder) {
      const props = child.props as FileTreeFolderProps
      items.push({
        value: props.value,
        name: props.name,
        type: "folder",
        icon: props.icon,
        iconClassName: props.iconClassName,
        iconStyle: props.iconStyle,
        disabled: props.disabled,
        className: props.className,
        children: itemsFromChildren(props.children),
      })
      return
    }

    if (child.type === FileTreeFile) {
      const props = child.props as FileTreeFileProps
      items.push({
        value: props.value,
        name: props.name,
        type: "file",
        icon: props.icon,
        disabled: props.disabled,
        className: props.className,
      })
    }
  })

  return items
}

function DefaultIcon({
  item,
  open,
  reduce,
}: {
  item: FileTreeItem
  open: boolean
  reduce: boolean
}) {
  if (item.type === "file") return <File className="size-4" />
  if (reduce) {
    return open ? (
      <FolderOpen className="size-4" />
    ) : (
      <Folder className="size-4" />
    )
  }

  return (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span
        key={open ? "open" : "closed"}
        initial={{ opacity: 0, scale: 0.75, rotate: open ? -8 : 8 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        exit={{ opacity: 0, scale: 0.75, rotate: open ? 8 : -8 }}
        transition={SPRING_SWAP}
        className="absolute inset-0 grid place-items-center"
      >
        {open ? (
          <FolderOpen className="size-4" />
        ) : (
          <Folder className="size-4" />
        )}
      </motion.span>
    </AnimatePresence>
  )
}

export function FileTree({
  children,
  value,
  defaultValue = null,
  onValueChange,
  expandedIds,
  defaultExpandedIds = [],
  onExpandedChange,
  ariaLabel,
  labels,
  indent = 18,
  className,
  classNames,
}: FileTreeProps) {
  const reduce = useReducedMotion() ?? false
  const selectionLayoutId = `file-tree-selection-${useId()}`
  const t = useMessages("fileTree", fileTreeMessages, labels)
  const [internalValue, setInternalValue] = useState(defaultValue)
  const [internalExpandedIds, setInternalExpandedIds] =
    useState(defaultExpandedIds)
  const [focusedId, setFocusedId] = useState<string | null>(
    value ?? defaultValue
  )
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())
  const selectedId = value === undefined ? internalValue : value
  const currentExpandedIds = expandedIds ?? internalExpandedIds
  const expanded = useMemo(
    () => new Set(currentExpandedIds),
    [currentExpandedIds]
  )
  const items = useMemo(() => itemsFromChildren(children), [children])
  const rows = useMemo(() => flattenItems(items, expanded), [expanded, items])

  // Keep a real row tabbable in the first commit and immediately after a
  // collapse removes the previously focused descendant.
  const focusedRow =
    focusedId !== null && rows.some(({ item }) => item.value === focusedId)
      ? focusedId
      : (rows[0]?.item.value ?? null)
  if (focusedId !== focusedRow) setFocusedId(focusedRow)

  const focusRow = useCallback((id: string) => {
    setFocusedId(id)
    const row = rowRefs.current.get(id)
    if (row) row.focus()
    else requestAnimationFrame(() => rowRefs.current.get(id)?.focus())
  }, [])

  const selectItem = useCallback(
    (item: FileTreeItem) => {
      if (item.disabled) return
      if (value === undefined) setInternalValue(item.value)
      onValueChange?.(item.value)
    },
    [onValueChange, value]
  )

  const setExpanded = useCallback(
    (next: string[]) => {
      if (expandedIds === undefined) setInternalExpandedIds(next)
      onExpandedChange?.(next)
    },
    [expandedIds, onExpandedChange]
  )

  const toggleFolder = useCallback(
    (id: string) => {
      const next = new Set(currentExpandedIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      setExpanded(Array.from(next))
    },
    [currentExpandedIds, setExpanded]
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, row: FlatFileTreeItem) => {
      const index = rows.findIndex(({ item }) => item.value === row.item.value)
      const previous = rows[index - 1]
      const next = rows[index + 1]
      const isFolder = row.item.type === "folder"
      const isOpen = expanded.has(row.item.value)

      if (event.key === "ArrowDown" && next) {
        event.preventDefault()
        focusRow(next.item.value)
      } else if (event.key === "ArrowUp" && previous) {
        event.preventDefault()
        focusRow(previous.item.value)
      } else if (event.key === "Home" && rows[0]) {
        event.preventDefault()
        focusRow(rows[0].item.value)
      } else if (event.key === "End" && rows.at(-1)) {
        event.preventDefault()
        focusRow(rows.at(-1)?.item.value ?? row.item.value)
      } else if (event.key === "ArrowRight" && isFolder) {
        event.preventDefault()
        if (!isOpen && !row.item.disabled) toggleFolder(row.item.value)
        else if (next?.parentId === row.item.value) focusRow(next.item.value)
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        if (isFolder && isOpen && !row.item.disabled)
          toggleFolder(row.item.value)
        else if (row.parentId) focusRow(row.parentId)
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        selectItem(row.item)
      }
    },
    [expanded, focusRow, rows, selectItem, toggleFolder]
  )

  return (
    <SharedLayoutBg
      role="tree"
      aria-label={ariaLabel ?? t("label")}
      aria-multiselectable="false"
      inset={0}
      presence
      pillClassName="rounded-full bg-foreground/[0.04]"
      pillContainerClassName="inset-y-auto top-0 h-9"
      className={cn("min-w-0", className, classNames?.tree)}
    >
      {rows.map((row) => {
        const isFolder = row.item.type === "folder"
        const isOpen = isFolder && expanded.has(row.item.value)
        const isSelected = selectedId === row.item.value
        const canPress = !reduce && !row.item.disabled

        return (
          <motion.div
            layout={reduce ? false : "position"}
            key={row.item.value}
            exit={reduce ? ROW_EXIT_REDUCED : ROW_EXIT}
            initial={reduce ? false : { opacity: 0, y: -6 }}
            animate={{
              opacity: row.item.disabled ? 0.42 : 1,
              y: 0,
              transition: reduce
                ? { duration: 0 }
                : {
                    ...ROW_ENTER,
                    delay: Math.min(row.position * 0.025, 0.1),
                  },
            }}
            transition={reduce ? { duration: 0 } : SPRING_LAYOUT}
          >
            <motion.button
              ref={(node) => {
                if (node) rowRefs.current.set(row.item.value, node)
                else rowRefs.current.delete(row.item.value)
              }}
              type="button"
              role="treeitem"
              aria-level={row.depth + 1}
              aria-posinset={row.position}
              aria-setsize={row.setSize}
              aria-selected={isSelected}
              aria-expanded={isFolder ? isOpen : undefined}
              aria-disabled={row.item.disabled || undefined}
              tabIndex={focusedRow === row.item.value ? 0 : -1}
              onFocus={() => setFocusedId(row.item.value)}
              onKeyDown={(event) => handleKeyDown(event, row)}
              onClick={() => selectItem(row.item)}
              whileTap={canPress ? { scale: 0.97 } : undefined}
              transition={SPRING_PRESS}
              className={cn(
                "group/file-tree relative flex h-9 w-full items-center gap-2 rounded-full pr-3 text-left text-sm text-muted-foreground outline-none",
                "transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                "aria-disabled:cursor-not-allowed",
                isSelected && "font-medium text-foreground",
                classNames?.item,
                row.item.className
              )}
              style={{ paddingLeft: 12 + row.depth * indent }}
            >
              {/* The selection is its own layer, so it glides from row to row under the hover pill's wash. */}
              {isSelected ? (
                <motion.span
                  aria-hidden="true"
                  layoutId={selectionLayoutId}
                  transition={reduce ? NO_MOTION : SPRING_LAYOUT}
                  className="pointer-events-none absolute inset-0 rounded-full bg-foreground/[0.08]"
                />
              ) : null}

              {row.depth > 0 ? (
                <motion.span
                  aria-hidden="true"
                  initial={reduce ? false : { opacity: 0, scaleY: 0 }}
                  animate={{ opacity: 1, scaleY: 1 }}
                  transition={reduce ? { duration: 0 } : BRANCH_DRAW}
                  className="absolute top-0 bottom-0 w-px origin-top bg-border/70"
                  style={{ left: 20 + (row.depth - 1) * indent }}
                />
              ) : null}

              <motion.span
                aria-hidden="true"
                animate={{ rotate: isOpen ? 90 : 0 }}
                transition={reduce ? { duration: 0 } : SPRING_SWAP}
                onClick={(event) => {
                  if (!isFolder || row.item.disabled) return
                  event.stopPropagation()
                  toggleFolder(row.item.value)
                }}
                className={cn(
                  "relative z-10 grid size-4 shrink-0 place-items-center rounded-full transition-colors duration-150",
                  isFolder
                    ? "hover:bg-foreground/10"
                    : "pointer-events-none opacity-0"
                )}
              >
                {/* On hover a closed folder's chevron leans toward its contents; reduced motion skips it. */}
                <ChevronRight
                  className={cn(
                    "size-3.5 transition-transform duration-200 ease-out",
                    isFolder &&
                      !isOpen &&
                      !reduce &&
                      !row.item.disabled &&
                      "group-hover/file-tree:translate-x-px"
                  )}
                />
              </motion.span>

              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 grid size-4 shrink-0 place-items-center transition-colors",
                  row.item.iconClassName ??
                    cn(
                      "text-muted-foreground group-hover/file-tree:text-foreground",
                      isFolder && isOpen && "text-foreground"
                    ),
                  classNames?.icon
                )}
                style={row.item.iconStyle}
              >
                {row.item.icon ?? (
                  <DefaultIcon item={row.item} open={isOpen} reduce={reduce} />
                )}
              </span>

              <span
                className={cn(
                  "relative z-10 min-w-0 flex-1 truncate",
                  classNames?.label
                )}
              >
                {row.item.name}
              </span>
            </motion.button>
          </motion.div>
        )
      })}
    </SharedLayoutBg>
  )
}
