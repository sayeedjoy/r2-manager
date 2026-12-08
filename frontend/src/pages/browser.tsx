import {
  lazy,
  Suspense,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react"
import { useNavigate, useParams } from "react-router-dom"
import { useQueryClient } from "@tanstack/react-query"
import {
  ChevronDown,
  CornerLeftUp,
  Download,
  Folder,
  Eye,
  File as FileIcon,
  FolderOpen,
  FolderPlus,
  FolderUp,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Search,
  SearchX,
  Square,
  SquareCheck,
  Tags,
  TextCursorInput,
  Trash2,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react"
import type { ObjectEntry } from "@r2-manager/shared"
import {
  baseName,
  InvalidKeyError,
  isEditableKind,
  normalizeKey,
  parentPrefix,
  previewKindFor,
} from "@r2-manager/shared"
import { Button } from "@/components/ui/button"
import { ButtonGroup, ButtonGroupSeparator } from "@/components/ui/button-group"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { toast } from "@/components/toaster"
import { PageHeader } from "@/components/layout/page-header"
import { bucketPath } from "@/components/layout/nav"
import { useConfirm } from "@/components/confirm-dialog"
import { api } from "@/lib/api"
import { formatBytes, pluralize } from "@/lib/format"
import { notifyError, notifyInfo } from "@/lib/notify"
import { retryableImport } from "@/lib/retryable-import"
import { LISTING_LOAD_STEP, useListing } from "@/hooks/use-listing"
import { useUploadQueue } from "@/features/upload/upload-queue"
import { DropZone } from "@/features/upload/drop-zone"
import {
  filesFromDataTransfer,
  type DroppedFile,
} from "@/features/upload/file-system-entries"
import type { FileAction } from "@/features/files/file-table"
import { BulkActionsBar } from "@/features/files/bulk-actions-bar"
import {
  useFileClipboard,
  type FileClipboard,
} from "@/features/files/file-clipboard"
import { transferEntries } from "@/features/files/transfer"
import {
  fileCategory,
  TYPE_FILTERS,
  type TypeFilter,
} from "@/features/files/file-kind"
import {
  nextSort,
  readViewOptions,
  sortEntries,
  writeViewOptions,
  type ViewOptions,
} from "@/features/files/view-options"
import { ViewOptionsPopover } from "@/features/files/view-options-popover"
import { DateRangeFilter } from "@/features/files/date-range-filter"
import {
  inDateRange,
  isDateRangeActive,
  type DateRange,
} from "@/features/files/listing-filters"
import {
  useRegisterCommands,
  type PaletteCommand,
} from "@/features/command/commands"
import { recordRecentFolder } from "@/lib/recent-folders"
import { cn } from "@/lib/utils"
import { BucketIcon } from "@/features/buckets/bucket-icon"
import { FolderIcon } from "@/features/buckets/folder-icon"
import { useMe } from "@/hooks/use-me"

// R1.1: these only mount while open, so their code (and heavy libraries such as the Markdown
// renderer in the preview) loads the first time one is opened, not with the page.
const UploadDialog = lazy(() =>
  import("@/features/upload/upload-dialog").then((m) => ({
    default: m.UploadDialog,
  }))
)
const MoveCopyDialog = lazy(() =>
  import("@/features/files/move-copy-dialog").then((m) => ({
    default: m.MoveCopyDialog,
  }))
)
const ShareDialog = lazy(() =>
  import("@/features/shares/share-dialog").then((m) => ({
    default: m.ShareDialog,
  }))
)
const PreviewSheet = lazy(() =>
  import("@/features/preview/preview-sheet").then((m) => ({
    default: m.PreviewSheet,
  }))
)
const EditorDialog = lazy(() =>
  import("@/features/editor/editor-dialog").then((m) => ({
    default: m.EditorDialog,
  }))
)
// FILE-01: admins only, so the picker loads for them and never ships to everyone else's first screen.
const BucketAppearancePicker = lazy(() =>
  import("@/features/buckets/bucket-appearance-picker").then((m) => ({
    default: m.BucketAppearancePicker,
  }))
)
const FolderColorPicker = lazy(() =>
  import("@/features/buckets/folder-color-picker").then((m) => ({
    default: m.FolderColorPicker,
  }))
)
const MetadataDialog = lazy(() =>
  import("@/features/metadata/metadata-dialog").then((m) => ({
    default: m.MetadataDialog,
  }))
)

// R1.1: the table and grid (virtualization, drag and drop) are their own chunk. The import starts when this module
// runs, so it downloads alongside the folder listing request and is usually ready before the listing is.
// If that early download fails, the render downloads it again instead of showing the failure.
const listingViewChunk = retryableImport(
  () => import("@/features/files/listing-view")
)
listingViewChunk.prefetch()
const ListingView = lazy(listingViewChunk.load)

type ViewMode = "list" | "grid"
const VIEW_STORAGE_KEY = "r2-manager:browser-view"

/** The list/grid choice is a per-browser convenience, so storage failing (private mode, blocked site data) just means the default. */
function readViewPreference(): ViewMode {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === "grid" ? "grid" : "list"
  } catch {
    return "list"
  }
}

function writeViewPreference(view: ViewMode) {
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, view)
  } catch {
    // Not persisting the preference is fine.
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || !!target.closest("input, textarea, select"))
  )
}

/** File shortcuts leave fields, dialogs and menus alone, so their own copy, paste and select-all keep working. */
function isListingShortcutTarget(target: EventTarget | null): boolean {
  return (
    !isEditableTarget(target) &&
    !(
      target instanceof Element &&
      target.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')
    )
  )
}

const PASTE_SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent)
  ? "⌘V"
  : "Ctrl+V"

export function BrowserPage() {
  const { bucket = "", "*": splat = "" } = useParams()
  const prefix = splat ? `${splat}/` : ""
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { enqueue } = useUploadQueue()
  const confirm = useConfirm()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const filterInputRef = useRef<HTMLInputElement>(null)

  const { data, isLoading, error, refetch, isLoadingMore, capped, loadMore } =
    useListing(bucket, prefix)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [newFolderOpen, setNewFolderOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState("")
  const { data: me } = useMe()
  const [shareTarget, setShareTarget] = useState<ObjectEntry | null>(null)
  const [renameTarget, setRenameTarget] = useState<ObjectEntry | null>(null)
  const [renameValue, setRenameValue] = useState("")
  const [previewTarget, setPreviewTarget] = useState<ObjectEntry | null>(null)
  const [editTarget, setEditTarget] = useState<ObjectEntry | null>(null)
  const [metadataTarget, setMetadataTarget] = useState<ObjectEntry | null>(null)
  const [view, setView] = useState<ViewMode>(readViewPreference)
  const [filter, setFilter] = useState("")
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all")
  const [dateRange, setDateRange] = useState<DateRange>({})
  // The listing scrolls inside the drop zone; the virtualized table and grid measure against it.
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null)
  const [viewOptions, setViewOptions] = useState<ViewOptions>(readViewOptions)
  const [moveCopyMode, setMoveCopyMode] = useState<"move" | "copy" | null>(null)
  const [dialogBusy, setDialogBusy] = useState(false)
  const [clipboard, setClipboard] = useFileClipboard()
  const pastingRef = useRef(false)

  // Selection and filter belong to one folder. Reset them during render when the folder changes, so the bulk bar
  // never offers to act on rows from the folder the user just left.
  const location = `${bucket}/${prefix}`
  const [scope, setScope] = useState(location)
  if (scope !== location) {
    setScope(location)
    setSelected(new Set())
    setFilter("")
    setTypeFilter("all")
    setDateRange({})
  }

  // Narrowing or reordering the list starts again from the top, where the best matches now are.
  const listScope = `${location}|${filter}|${typeFilter}|${dateRange.from?.getTime()}|${dateRange.to?.getTime()}|${viewOptions.sort.column}:${viewOptions.sort.dir}`
  useEffect(() => {
    scrollEl?.scrollTo({ top: 0 })
  }, [listScope, scrollEl])

  // The Overview's "Jump back in" lists the folders opened most recently.
  useEffect(() => {
    if (bucket) recordRecentFolder(bucket, prefix)
  }, [bucket, prefix])

  // "/" jumps to the filter, as in most file and code browsers.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableTarget(event.target)
      )
        return
      event.preventDefault()
      filterInputRef.current?.focus()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  function changeView(next: ViewMode) {
    setView(next)
    writeViewPreference(next)
  }

  // NFR-05: what the ⌘K palette offers while this folder is open. Only stable setters, refs and navigate are used,
  // so the list only changes with the folder, its subfolders and the view.
  const subfolders = useMemo(
    () => (data?.entries ?? []).filter((e) => e.type === "folder"),
    [data]
  )
  const paletteCommands = useMemo<PaletteCommand[]>(() => {
    const here = "This folder"
    const nextView: ViewMode = view === "list" ? "grid" : "list"
    const commands: PaletteCommand[] = [
      {
        id: "here:upload",
        group: here,
        label: "Upload files",
        icon: Upload,
        run: () => setUploadOpen(true),
      },
      {
        id: "here:upload-folder",
        group: here,
        label: "Upload folder",
        icon: FolderUp,
        run: () => folderInputRef.current?.click(),
      },
      {
        id: "here:new-folder",
        group: here,
        label: "New folder",
        icon: FolderPlus,
        keywords: ["create", "mkdir"],
        run: () => setNewFolderOpen(true),
      },
      {
        id: "here:filter",
        group: here,
        label: "Search this folder",
        icon: Search,
        keywords: ["filter", "find"],
        shortcut: "/",
        run: () => filterInputRef.current?.focus(),
      },
      {
        id: "here:view",
        group: here,
        label:
          nextView === "grid" ? "Switch to grid view" : "Switch to list view",
        icon: nextView === "grid" ? LayoutGrid : List,
        keywords: ["layout", "view"],
        run: () => {
          setView(nextView)
          writeViewPreference(nextView)
        },
      },
    ]
    if (prefix) {
      commands.push({
        id: "here:up",
        group: here,
        label: "Go to parent folder",
        icon: CornerLeftUp,
        keywords: ["up", "back"],
        run: () => navigate(bucketPath(bucket, parentPrefix(prefix))),
      })
    }
    for (const folder of subfolders) {
      commands.push({
        id: `folder:${folder.key}`,
        group: "Folders here",
        label: baseName(folder.key),
        icon: Folder,
        keywords: ["open", "folder"],
        run: () => navigate(bucketPath(bucket, folder.key)),
      })
    }
    return commands
  }, [bucket, prefix, subfolders, view, navigate])
  useRegisterCommands("browser", paletteCommands)

  function changeViewOptions(next: ViewOptions) {
    setViewOptions(next)
    writeViewOptions(next)
  }

  function refresh() {
    qc.invalidateQueries({ queryKey: ["listing", bucket, prefix] })
    setSelected(new Set())
  }

  // FILE-02: name, type and date filtering within the current (already loaded) location, in the order the View menu
  // set. Everything downstream (pages, table, grid, gallery, copy) works on this one list, so they always agree.
  // R5.6: sort once per listing or sort change, then filter the sorted list, so a keystroke only filters
  // (10,000 entries: 23.5 ms -> 0.1 ms when the box is cleared, 6.9 -> 0.8 ms on the first letter). Filtering keeps the
  // order, and the sort ends on a name tiebreak, so the result is the same as filtering first.
  const sortedEntries = useMemo(
    () => (data ? sortEntries(data.entries, viewOptions.sort) : []),
    [data, viewOptions.sort]
  )
  // The input stays responsive while a big folder is being filtered.
  const deferredFilter = useDeferredValue(filter)
  const filteredEntries = useMemo(() => {
    const needle = deferredFilter.trim().toLowerCase()
    return sortedEntries.filter(
      (e) =>
        (!needle || baseName(e.key).toLowerCase().includes(needle)) &&
        (typeFilter === "all" || fileCategory(e) === typeFilter) &&
        inDateRange(e, dateRange)
    )
  }, [sortedEntries, deferredFilter, typeFilter, dateRange])

  const filtersActive =
    !!filter.trim() || typeFilter !== "all" || isDateRangeActive(dateRange)

  /**
   * FILE-01: infinite scroll. Reaching the end of an unfiltered list loads the next part of a capped folder. While
   * filtering, the bar below asks first, so a narrow search can't walk a huge folder on its own.
   */
  function handleEndReached() {
    if (capped && !filtersActive) loadMore()
  }

  // PREV-01: the image preview steps through the images shown in this folder, in the same filter and sort order.
  const galleryEntries = useMemo(
    () =>
      filteredEntries.filter(
        (e) => e.type === "file" && previewKindFor(e.key) === "image"
      ),
    [filteredEntries]
  )

  const selectedEntries = useMemo(
    () => filteredEntries.filter((e) => selected.has(e.key)),
    [filteredEntries, selected]
  )

  const summary = useMemo(() => {
    if (!data) return null
    const files = data.entries.filter((e) => e.type === "file")
    const folders = data.entries.length - files.length
    // Only what is there: "3 files · 1.8 KB" reads better than "0 folders · 3 files · 1.8 KB".
    const parts: string[] = []
    if (folders > 0) parts.push(pluralize(folders, "folder"))
    if (files.length > 0) parts.push(pluralize(files.length, "file"))
    if (parts.length === 0) parts.push("Empty")
    if (files.length > 0)
      parts.push(
        formatBytes(files.reduce((total, e) => total + (e.size ?? 0), 0))
      )
    if (isLoadingMore) parts.push("loading more…")
    else if (data.truncated) parts.push("more not loaded")
    return parts.join(" · ")
  }, [data, isLoadingMore])

  /** The header checkbox and Ctrl/⌘+A act on everything the filters show. */
  function setAllSelected(checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const e of filteredEntries) {
        if (checked) next.add(e.key)
        else next.delete(e.key)
      }
      return next
    })
  }

  function toggleSelect(key: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function handleOpen(entry: ObjectEntry) {
    if (entry.type === "folder") {
      navigate(bucketPath(bucket, entry.key))
    } else {
      setPreviewTarget(entry)
    }
  }

  /**
   * XFER-01/02: uploads dropped/selected files, preserving folder structure when present; rejects unsafe paths.
   * Returns each file's upload queue id in input order, or null where the file was skipped.
   */
  function handleFiles(files: DroppedFile[]): (string | null)[] {
    const skipped: string[] = []
    const ids = files.map(({ file, relativePath }) => {
      let key: string
      try {
        key = normalizeKey(`${prefix}${relativePath}`)
      } catch (err) {
        if (err instanceof InvalidKeyError) {
          skipped.push(`"${relativePath}": ${err.message}`)
          return null
        }
        throw err
      }
      return enqueue(file, bucket, key, refresh)
    })
    if (skipped.length > 0) {
      toast.add({
        status: "warning",
        title: `Skipped ${skipped.length} ${skipped.length === 1 ? "item" : "items"} with unsafe names`,
        description:
          skipped.slice(0, 3).join("; ") + (skipped.length > 3 ? "; …" : ""),
      })
    }
    return ids
  }

  // FILE-04: Ctrl/⌘+A selects everything shown (again to unselect), Ctrl/⌘+C or X puts the selection on the in-app clipboard, and
  // Ctrl/⌘+V pastes it into this folder. Copy and paste use the clipboard events rather than keydown, so they also
  // follow the platform's own shortcuts and leave copying selected text to the browser.
  const onSelectAllKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key.toLowerCase() !== "a" ||
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.shiftKey
    )
      return
    if (!isListingShortcutTarget(event.target) || filteredEntries.length === 0)
      return
    event.preventDefault()
    // Pressing it again with everything already selected clears the selection.
    setAllSelected(!filteredEntries.every((e) => selected.has(e.key)))
  })

  const onCopyOrCut = useEffectEvent((event: ClipboardEvent) => {
    if (!isListingShortcutTarget(event.target) || selectedEntries.length === 0)
      return
    if (window.getSelection()?.isCollapsed === false) return // the user is copying text they highlighted
    event.preventDefault()
    const mode = event.type === "cut" ? "move" : "copy"
    setClipboard({ mode, bucket, entries: selectedEntries })
    // The system clipboard gets the paths as text, so pasting into a chat or a terminal still does something useful.
    event.clipboardData?.setData(
      "text/plain",
      selectedEntries.map((e) => `${bucket}/${e.key}`).join("\n")
    )
    notifyInfo(
      `${mode === "move" ? "Cut" : "Copied"} ${pluralize(selectedEntries.length, "item")}`,
      `Open the destination folder and press ${PASTE_SHORTCUT} to ${mode === "move" ? "move" : "copy"} ${selectedEntries.length === 1 ? "it" : "them"} there.`
    )
  })

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    if (!isListingShortcutTarget(event.target)) return
    // Files copied outside the browser (a screenshot, files from Explorer or Finder) upload here, like a drop would.
    if (event.clipboardData && event.clipboardData.files.length > 0) {
      event.preventDefault()
      // Read the entries now: clipboardData is emptied once this handler returns.
      filesFromDataTransfer(event.clipboardData).then(handleFiles, (err) =>
        notifyError("Couldn't read the pasted files", err)
      )
      return
    }
    if (!clipboard) return
    event.preventDefault()
    void pasteEntries(clipboard)
  })

  useEffect(() => {
    window.addEventListener("keydown", onSelectAllKey)
    window.addEventListener("copy", onCopyOrCut)
    window.addEventListener("cut", onCopyOrCut)
    window.addEventListener("paste", onPaste)
    return () => {
      window.removeEventListener("keydown", onSelectAllKey)
      window.removeEventListener("copy", onCopyOrCut)
      window.removeEventListener("cut", onCopyOrCut)
      window.removeEventListener("paste", onPaste)
    }
  }, [])

  /** FILE-04/FILE-05: runs a paste. Cut items move here and leave the clipboard; copied ones can be pasted again. */
  async function pasteEntries(clip: FileClipboard) {
    if (pastingRef.current) return // a held-down Ctrl+V would otherwise start the same move several times
    const sameBucket = clip.bucket === bucket
    if (
      clip.mode === "move" &&
      sameBucket &&
      clip.entries.every((e) => parentPrefix(e.key) === prefix)
    ) {
      notifyInfo(
        "Already in this folder",
        "Open another folder to move these items there."
      )
      return
    }
    const intoItself =
      sameBucket &&
      clip.entries.find((e) => e.type === "folder" && prefix.startsWith(e.key))
    if (intoItself) {
      notifyError(`Can't paste "${baseName(intoItself.key)}" inside itself`)
      return
    }

    const move = clip.mode === "move"
    const summary =
      clip.entries.length === 1
        ? `"${baseName(clip.entries[0].key)}"`
        : pluralize(clip.entries.length, "item")
    pastingRef.current = true
    try {
      await toast.promise(
        transferEntries({
          mode: clip.mode,
          sourceBucket: clip.bucket,
          entries: clip.entries,
          destBucket: bucket,
          destPrefix: prefix,
        }),
        {
          loading: `${move ? "Moving" : "Copying"} ${summary}…`,
          success: `${move ? "Moved" : "Copied"} ${summary}`,
          // NFR-09: tree ops aren't atomic, so some items may already have been transferred.
          error: (err: unknown) => ({
            title: `${move ? "Move" : "Copy"} stopped partway`,
            description: err instanceof Error ? err.message : undefined,
          }),
        }
      )
      if (move) setClipboard(null)
    } catch {
      // The toast already reports the failure; the refresh below shows what made it.
    } finally {
      pastingRef.current = false
      // A move also changes the folder it came from, so refresh every listing, not just this one.
      qc.invalidateQueries({ queryKey: ["listing"] })
      setSelected(new Set())
    }
  }

  /** FILE-05: drag-to-move. The drop target already refused a folder into itself and items onto their own folder. */
  async function moveInto(entries: ObjectEntry[], destPrefix: string) {
    const summary =
      entries.length === 1
        ? `"${baseName(entries[0].key)}"`
        : pluralize(entries.length, "item")
    const dest = destPrefix ? `"${baseName(destPrefix)}"` : bucket
    try {
      await toast.promise(
        transferEntries({
          mode: "move",
          sourceBucket: bucket,
          entries,
          destBucket: bucket,
          destPrefix,
        }),
        {
          loading: `Moving ${summary} to ${dest}…`,
          success: `Moved ${summary} to ${dest}`,
          // NFR-09: tree ops aren't atomic, so some items may already have been moved.
          error: (err: unknown) => ({
            title: "Move stopped partway",
            description: err instanceof Error ? err.message : undefined,
          }),
        }
      )
    } catch {
      // The toast already reports the failure; the refresh below shows what made it.
    } finally {
      qc.invalidateQueries({ queryKey: ["listing"] })
      setSelected(new Set())
    }
  }

  async function handleCreateFolder(event: FormEvent) {
    event.preventDefault()
    if (!newFolderName.trim()) return
    setDialogBusy(true)
    try {
      await api.createFolder(bucket, `${prefix}${newFolderName.trim()}`)
    } catch (err) {
      notifyError("Couldn't create the folder", err)
      return
    } finally {
      setDialogBusy(false)
    }
    setNewFolderOpen(false)
    setNewFolderName("")
    refresh()
  }

  async function handleRenameConfirm(event: FormEvent) {
    event.preventDefault()
    if (!renameTarget || !renameValue.trim()) return
    setDialogBusy(true)
    try {
      await api.rename(bucket, renameTarget.key, renameValue.trim())
    } catch (err) {
      notifyError("Couldn't rename", err)
      return
    } finally {
      setDialogBusy(false)
    }
    setRenameTarget(null)
    refresh()
  }

  /**
   * FILE-05/FILE-07: deletes files and folders after confirming exactly what will be affected. Folders run as
   * cursor-batched tree ops, because deleting a folder's own key only removes its placeholder, not its contents.
   */
  async function deleteEntries(entries: ObjectEntry[]) {
    const ok = await confirm({
      title:
        entries.length === 1
          ? `Delete "${baseName(entries[0].key)}"?`
          : `Delete ${entries.length} items?`,
      description: entries.some((e) => e.type === "folder")
        ? "Folders are deleted with everything inside them. This can't be undone."
        : "This can't be undone.",
      confirmLabel: "Delete",
      destructive: true,
    })
    if (!ok) return
    const files = entries.filter((e) => e.type === "file")
    const folders = entries.filter((e) => e.type === "folder")

    try {
      if (files.length > 0)
        await api.deleteObjects(
          bucket,
          files.map((e) => e.key)
        )
      for (const folder of folders) {
        let cursor: string | undefined
        for (;;) {
          const result = await api.treeOp({
            op: "delete",
            sourceBucket: bucket,
            sourcePrefix: folder.key,
            cursor,
          })
          if (result.done) break
          cursor = result.cursor ?? undefined
        }
        await api.deleteObjects(bucket, [folder.key]) // remove the now-empty folder placeholder itself
      }
    } catch (err) {
      // NFR-09: folder deletes aren't atomic, so some items may already be gone. The refresh below shows what's left.
      notifyError("Delete stopped partway", err)
    }
    refresh()
  }

  /** XFER-06: bulk download as a zip, within the server's configured size limit. */
  async function handleBulkDownload() {
    const files = selectedEntries.filter((e) => e.type === "file")
    if (files.length === 0) {
      notifyInfo(
        "Select at least one file to download",
        "Folders aren't included in bulk downloads."
      )
      return
    }
    try {
      await api.downloadZip(
        bucket,
        files.map((e) => e.key)
      )
    } catch (err) {
      notifyError("Bulk download failed", err)
    }
  }

  const actions: FileAction[] = [
    // Checkboxes stay out of sight until a selection starts, so the row menu is where one starts.
    {
      label: "Select",
      icon: SquareCheck,
      onSelect: (entry) => toggleSelect(entry.key),
      showFor: (e) => !selected.has(e.key),
    },
    {
      label: "Unselect",
      icon: Square,
      onSelect: (entry) => toggleSelect(entry.key),
      showFor: (e) => selected.has(e.key),
    },
    {
      label: "Preview",
      icon: Eye,
      onSelect: (entry) => setPreviewTarget(entry),
      showFor: (e) => e.type === "file",
    },
    {
      label: "Download",
      icon: Download,
      onSelect: (entry) =>
        window.open(api.contentUrl(bucket, entry.key), "_blank"),
      showFor: (e) => e.type === "file",
    },
    {
      label: "Edit",
      icon: Pencil,
      onSelect: (entry) => {
        if (isEditableKind(previewKindFor(entry.key))) setEditTarget(entry)
        else notifyInfo("This file type can't be opened in the text editor")
      },
      showFor: (e) => e.type === "file",
    },
    {
      label: "Rename",
      icon: TextCursorInput,
      onSelect: (entry) => {
        setRenameTarget(entry)
        setRenameValue(baseName(entry.key))
      },
    },
    {
      label: "Share",
      icon: Link2,
      onSelect: (entry) => setShareTarget(entry),
      showFor: (e) => e.type === "file",
    },
    {
      label: "Metadata",
      icon: Tags,
      onSelect: (entry) => setMetadataTarget(entry),
      showFor: (e) => e.type === "file",
    },
    {
      label: "Delete",
      icon: Trash2,
      onSelect: (entry) => deleteEntries([entry]),
      destructive: true,
    },
  ]

  const folderName = splat ? splat.split("/").pop()! : bucket
  const typeFilterLabel =
    TYPE_FILTERS.find((t) => t.value === typeFilter)?.label ?? ""

  // Empty states sit in a compact frame at the top of the list rather than in the middle of a tall, blank pane.
  const emptyFrame =
    "mt-1 flex-none border border-foreground/15 bg-muted/20 py-12"

  let listing
  if (isLoading) {
    listing = <ListingSkeleton />
  } else if (error) {
    listing = (
      <Empty className={emptyFrame}>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TriangleAlert />
          </EmptyMedia>
          <EmptyTitle>Couldn't load this folder</EmptyTitle>
          <EmptyDescription>{error.message}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    )
  } else if (data && data.entries.length === 0) {
    listing = (
      <Empty className={emptyFrame}>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpen />
          </EmptyMedia>
          <EmptyTitle>This folder is empty</EmptyTitle>
          <EmptyDescription>
            Drag files or folders here, or upload them from your computer.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button onClick={() => setUploadOpen(true)}>
            <Upload data-icon="inline-start" />
            Upload files
          </Button>
          <Button variant="outline" onClick={() => setNewFolderOpen(true)}>
            <FolderPlus data-icon="inline-start" />
            New folder
          </Button>
        </EmptyContent>
      </Empty>
    )
  } else if (filteredEntries.length === 0) {
    listing = (
      <Empty className={emptyFrame}>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchX />
          </EmptyMedia>
          <EmptyTitle>
            {filter.trim() ? (
              <>Nothing matches “{filter.trim()}”</>
            ) : typeFilter !== "all" ? (
              "Nothing of this type here"
            ) : (
              "Nothing modified in this range"
            )}
          </EmptyTitle>
          <EmptyDescription>
            {typeFilter !== "all"
              ? `Showing ${typeFilterLabel.toLowerCase()} in this folder only.`
              : isDateRangeActive(dateRange)
                ? "The date filter only looks at files in this folder. Folders have no date."
                : "The search only looks at names in this folder."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            variant="outline"
            onClick={() => {
              setFilter("")
              setTypeFilter("all")
              setDateRange({})
            }}
          >
            Clear filters
          </Button>
        </EmptyContent>
      </Empty>
    )
  } else if (scrollEl) {
    listing = (
      <Suspense fallback={<ListingSkeleton />}>
        <ListingView
          view={view}
          bucket={bucket}
          prefix={prefix}
          entries={filteredEntries}
          selected={selected}
          onToggleSelect={toggleSelect}
          onSelectAll={setAllSelected}
          onOpen={handleOpen}
          actions={actions}
          sort={viewOptions.sort}
          onSort={(column) =>
            changeViewOptions({
              ...viewOptions,
              sort: nextSort(viewOptions.sort, column),
            })
          }
          properties={viewOptions.properties}
          density={viewOptions.density}
          scrollParent={scrollEl}
          onEndReached={handleEndReached}
          onMoveInto={moveInto}
        />
      </Suspense>
    )
  } else {
    listing = <ListingSkeleton />
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
      <PageHeader
        icon={
          splat ? (
            <FolderIcon bucket={bucket} prefix={prefix} />
          ) : (
            <BucketIcon bucket={bucket} className="text-ink-2" />
          )
        }
        iconButton={
          me?.role === "admin" ? (
            <Suspense
              fallback={
                <span
                  aria-hidden
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-card ring-1 ring-border [&_svg]:size-5"
                >
                  {splat ? (
                    <FolderIcon bucket={bucket} prefix={prefix} />
                  ) : (
                    <BucketIcon bucket={bucket} className="text-ink-2" />
                  )}
                </span>
              }
            >
              {splat ? (
                <FolderColorPicker
                  bucket={bucket}
                  prefix={prefix}
                  name={folderName}
                />
              ) : (
                <BucketAppearancePicker bucket={bucket} />
              )}
            </Suspense>
          ) : undefined
        }
        title={folderName}
        description={<span aria-live="polite">{summary ?? "Loading…"}</span>}
        actions={
          <>
            <Button variant="outline" onClick={() => setNewFolderOpen(true)}>
              <FolderPlus data-icon="inline-start" />
              New folder
            </Button>
            <ButtonGroup>
              <Button onClick={() => setUploadOpen(true)}>
                <Upload data-icon="inline-start" />
                Upload
              </Button>
              <ButtonGroupSeparator />
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button size="icon" aria-label="More upload options" />
                  }
                >
                  <ChevronDown />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => setUploadOpen(true)}>
                      <FileIcon />
                      Upload files
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => folderInputRef.current?.click()}
                    >
                      <FolderUp />
                      Upload folder
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </ButtonGroup>
          </>
        }
      />

      <div className="relative flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="w-full sm:w-72">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              ref={filterInputRef}
              placeholder="Search this folder"
              aria-label="Search this folder by name"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setFilter("")}
            />
            <InputGroupAddon align="inline-end">
              {filter ? (
                <InputGroupButton
                  size="icon-xs"
                  aria-label="Clear search"
                  onClick={() => setFilter("")}
                >
                  <X />
                </InputGroupButton>
              ) : (
                <Kbd className="hidden sm:inline-flex">/</Kbd>
              )}
            </InputGroupAddon>
          </InputGroup>
          <Select
            items={TYPE_FILTERS}
            value={typeFilter}
            onValueChange={(value) =>
              value && setTypeFilter(value as TypeFilter)
            }
          >
            <SelectTrigger className="w-28 sm:w-32" aria-label="Filter by type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} align="start">
              <SelectGroup>
                {TYPE_FILTERS.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
          {/* One group, so on a narrow screen the layout switch and View wrap together, to the right. */}
          <div className="ml-auto flex items-center gap-2">
            <ToggleGroup
              variant="outline"
              spacing={0}
              aria-label="Layout"
              value={[view]}
              onValueChange={(value) =>
                value[0] && changeView(value[0] as ViewMode)
              }
            >
              <ToggleGroupItem value="list" aria-label="List view">
                <List />
              </ToggleGroupItem>
              <ToggleGroupItem value="grid" aria-label="Grid view">
                <LayoutGrid />
              </ToggleGroupItem>
            </ToggleGroup>
            <ViewOptionsPopover
              options={viewOptions}
              onChange={changeViewOptions}
              listView={view === "list"}
            />
          </div>
        </div>
        {/* The bulk bar floats over the rows only, so it never covers the page controls below them. */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <DropZone
            onFiles={handleFiles}
            pickerRef={fileInputRef}
            folderPickerRef={folderInputRef}
            ref={setScrollEl}
            className={cn(
              "-mx-1 flex min-h-0 flex-1 flex-col overflow-auto rounded-xl px-1",
              // Room under the last row, so the floating bulk bar doesn't cover it.
              selectedEntries.length > 0 && "pb-20"
            )}
          >
            {listing}
          </DropZone>
          <BulkActionsBar
            count={selectedEntries.length}
            onDownloadZip={handleBulkDownload}
            onMove={() => setMoveCopyMode("move")}
            onCopy={() => setMoveCopyMode("copy")}
            onDelete={() => deleteEntries(selectedEntries)}
            onClear={() => setSelected(new Set())}
          />
        </div>
        {capped && filtersActive && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted/50 px-3 py-2 text-sm">
            <p className="mr-auto text-muted-foreground">
              Filters cover the first {data?.entries.length.toLocaleString()}{" "}
              items loaded so far.
            </p>
            <Button variant="outline" size="sm" onClick={loadMore}>
              Load {LISTING_LOAD_STEP.toLocaleString()} more
            </Button>
          </div>
        )}
      </div>

      <Dialog
        open={newFolderOpen}
        onOpenChange={(open) => {
          setNewFolderOpen(open)
          if (!open) setNewFolderName("")
        }}
      >
        <DialogContent>
          <form onSubmit={handleCreateFolder} className="contents">
            <DialogHeader>
              <DialogTitle>New folder</DialogTitle>
              <DialogDescription>
                Creates an empty folder in {folderName}.
              </DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="new-folder-name">Name</FieldLabel>
                <Input
                  id="new-folder-name"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  autoComplete="off"
                  autoFocus
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>
                Cancel
              </DialogClose>
              <Button
                type="submit"
                disabled={dialogBusy || !newFolderName.trim()}
              >
                Create folder
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!renameTarget}
        onOpenChange={(open) => !open && setRenameTarget(null)}
      >
        <DialogContent>
          <form onSubmit={handleRenameConfirm} className="contents">
            <DialogHeader>
              <DialogTitle>Rename</DialogTitle>
              <DialogDescription
                className="line-clamp-2 wrap-anywhere"
                title={renameTarget ? baseName(renameTarget.key) : undefined}
              >
                {renameTarget && baseName(renameTarget.key)}
              </DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="rename-value">New name</FieldLabel>
                <Input
                  id="rename-value"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  autoComplete="off"
                  autoFocus
                  // Select the name without its extension, which is almost always the part being changed.
                  onFocus={(e) => {
                    const dot = e.currentTarget.value.lastIndexOf(".")
                    const end =
                      renameTarget?.type === "file" && dot > 0
                        ? dot
                        : e.currentTarget.value.length
                    e.currentTarget.setSelectionRange(0, end)
                  }}
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>
                Cancel
              </DialogClose>
              <Button
                type="submit"
                disabled={dialogBusy || !renameValue.trim()}
              >
                Rename
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* No fallback: a dialog just appears once its code has loaded, a moment after the first open. */}
      <Suspense fallback={null}>
        {uploadOpen && (
          <UploadDialog
            folderName={folderName}
            onUpload={(files) =>
              handleFiles(
                files.map((file) => ({ file, relativePath: file.name }))
              )
            }
            onClose={() => setUploadOpen(false)}
          />
        )}

        {shareTarget && (
          <ShareDialog
            bucket={bucket}
            entry={shareTarget}
            onClose={() => setShareTarget(null)}
          />
        )}

        {metadataTarget && (
          <MetadataDialog
            bucket={bucket}
            entry={metadataTarget}
            onClose={() => setMetadataTarget(null)}
            onSaved={() => {
              setMetadataTarget(null)
              refresh()
            }}
          />
        )}

        {moveCopyMode && (
          <MoveCopyDialog
            mode={moveCopyMode}
            sourceBucket={bucket}
            entries={selectedEntries}
            onClose={() => setMoveCopyMode(null)}
            onDone={() => {
              setMoveCopyMode(null)
              refresh()
            }}
          />
        )}

        {previewTarget && (
          <PreviewSheet
            bucket={bucket}
            entry={previewTarget}
            onClose={() => setPreviewTarget(null)}
            gallery={galleryEntries}
            onNavigate={setPreviewTarget}
            onEdit={() => {
              setEditTarget(previewTarget)
              setPreviewTarget(null)
            }}
          />
        )}

        {editTarget && (
          <EditorDialog
            bucket={bucket}
            entry={editTarget}
            onClose={() => setEditTarget(null)}
            onSaved={() => {
              setEditTarget(null)
              refresh()
            }}
          />
        )}
      </Suspense>
    </div>
  )
}

function ListingSkeleton() {
  return (
    <div
      className="flex flex-col gap-1 p-3"
      aria-busy="true"
      aria-label="Loading folder"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex h-10 items-center gap-3 px-2">
          <Skeleton className="size-4" />
          <Skeleton className="size-4" />
          <Skeleton className="h-4 max-w-64 flex-1" />
          <Skeleton className="ml-auto h-4 w-16" />
          <Skeleton className="h-4 w-28" />
        </div>
      ))}
    </div>
  )
}
