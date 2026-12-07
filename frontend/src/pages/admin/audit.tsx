import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import {
  CircleCheck,
  CircleX,
  RefreshCw,
  ScrollText,
  Search,
  TriangleAlert,
  X,
} from "lucide-react"
import { AUDIT_PAGE_SIZES } from "@r2-manager/shared"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Pagination } from "@/components/motion/pagination"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { PageHeader } from "@/components/layout/page-header"
import { TableCard, TableSkeleton } from "@/components/layout/table-card"
import { RelativeTime } from "@/components/relative-time"
import { api, type AuditEvent } from "@/lib/api"
import { CopyButton } from "@/components/motion/copy-button"
import { cn } from "@/lib/utils"

type OutcomeFilter = "all" | AuditEvent["outcome"]

const DEFAULT_PAGE_SIZE = AUDIT_PAGE_SIZES[0]

/** ADMIN-01: audit trail, paginated on the server. Page, page size and filters live in the URL, so views can be linked. */
export function AdminAuditPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const topRef = useRef<HTMLDivElement>(null)

  const page = Math.max(1, Math.floor(Number(searchParams.get("page"))) || 1)
  const sizeParam = Number(searchParams.get("size"))
  const pageSize = (AUDIT_PAGE_SIZES as readonly number[]).includes(sizeParam)
    ? sizeParam
    : DEFAULT_PAGE_SIZE
  const outcomeParam = searchParams.get("outcome")
  const outcome: OutcomeFilter =
    outcomeParam === "success" || outcomeParam === "failure"
      ? outcomeParam
      : "all"
  const q = searchParams.get("q") ?? ""

  /** Updates URL params. Changing a filter or page size goes back to page 1; paging itself adds a history entry. */
  function updateParams(
    patch: Record<string, string | null>,
    { resetPage = true, replace = true } = {}
  ) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(patch)) {
          if (value === null || value === "") next.delete(key)
          else next.set(key, value)
        }
        if (resetPage) next.delete("page")
        return next
      },
      { replace }
    )
  }

  function goToPage(target: number) {
    updateParams(
      { page: target === 1 ? null : String(target) },
      { resetPage: false, replace: false }
    )
    topRef.current?.scrollIntoView({ block: "start" })
  }

  function hrefFor(target: number) {
    const next = new URLSearchParams(searchParams)
    if (target === 1) next.delete("page")
    else next.set("page", String(target))
    const qs = next.toString()
    return qs ? `?${qs}` : "?"
  }

  // The search box updates the URL 300ms after typing stops, so each keystroke doesn't fire a request.
  const [searchInput, setSearchInput] = useState(q)
  const [syncedQ, setSyncedQ] = useState(q)
  if (q !== syncedQ) {
    // The URL changed from outside the box (back button, a link), so show that search.
    setSyncedQ(q)
    setSearchInput(q)
  }
  useEffect(() => {
    if (searchInput.trim() === q) return
    const id = setTimeout(() => updateParams({ q: searchInput.trim() }), 300)
    return () => clearTimeout(id)
    // updateParams is recreated each render; the timer only needs to restart when the input or URL value changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, q])

  const { data, isLoading, error, refetch, isFetching, isPlaceholderData } =
    useQuery({
      queryKey: ["admin", "audit", { page, pageSize, outcome, q }],
      queryFn: () =>
        api.getAudit({
          limit: pageSize,
          offset: (page - 1) * pageSize,
          outcome: outcome === "all" ? undefined : outcome,
          q: q || undefined,
        }),
      // Keep the current page on screen while the next one loads instead of flashing a skeleton.
      placeholderData: keepPreviousData,
    })
  // Events only carry the actor's id; the users list (already cached by the Users page) turns it into a name.
  const { data: usersData } = useQuery({
    queryKey: ["admin", "users"],
    queryFn: api.listUsers,
  })
  const actorNames = useMemo(
    () => new Map(usersData?.users.map((u) => [u.id, u.displayName])),
    [usersData]
  )

  const events = data?.events ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const filtered = outcome !== "all" || q !== ""
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  let content
  if (isLoading) {
    content = (
      <TableCard>
        <TableSkeleton rows={8} />
      </TableCard>
    )
  } else if (error) {
    content = (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TriangleAlert />
          </EmptyMedia>
          <EmptyTitle>Couldn't load the audit log</EmptyTitle>
          <EmptyDescription>{error.message}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    )
  } else if (total === 0 && !filtered) {
    content = (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ScrollText />
          </EmptyMedia>
          <EmptyTitle>Nothing recorded yet</EmptyTitle>
          <EmptyDescription>
            Uploads, deletes, shares and admin changes are logged here as they
            happen.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  } else {
    content = (
      <>
        <TableCard
          className={cn(
            "transition-opacity duration-150",
            isPlaceholderData && "opacity-60"
          )}
          aria-busy={isPlaceholderData}
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Time</TableHead>
                <TableHead>Action</TableHead>
                <TableHead className="hidden sm:table-cell">Actor</TableHead>
                <TableHead className="hidden md:table-cell">Target</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead className="hidden lg:table-cell">
                  Correlation ID
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={6}
                    className="h-24 text-center text-muted-foreground"
                  >
                    {total === 0 ? (
                      "No events match these filters."
                    ) : (
                      // Only reachable by editing the URL to a page past the end.
                      <>
                        There's no page {page}.{" "}
                        <Button
                          variant="link"
                          className="h-auto p-0"
                          onClick={() => goToPage(1)}
                        >
                          Go to the first page
                        </Button>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              )}
              {events.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="text-muted-foreground max-sm:whitespace-normal">
                    <RelativeTime value={e.createdAt} />
                  </TableCell>
                  <TableCell className="max-sm:whitespace-normal">
                    <code className="text-xs max-sm:break-all">{e.action}</code>
                  </TableCell>
                  <TableCell className="hidden max-w-40 truncate sm:table-cell">
                    {e.actorId ? (
                      (actorNames.get(e.actorId) ?? (
                        <span className="text-muted-foreground">
                          Unknown user
                        </span>
                      ))
                    ) : (
                      <span className="text-muted-foreground">System</span>
                    )}
                  </TableCell>
                  <TableCell
                    className="hidden max-w-72 truncate text-xs md:table-cell"
                    title={e.target ?? undefined}
                  >
                    {e.target ?? (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <OutcomeBadge outcome={e.outcome} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <CopyableId value={e.correlationId} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>

        {total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm">
            <p
              className="text-muted-foreground tabular-nums"
              aria-live="polite"
            >
              {from.toLocaleString()}–{to.toLocaleString()} of{" "}
              {total.toLocaleString()} {total === 1 ? "event" : "events"}
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="audit-page-size"
                  className="text-muted-foreground max-sm:sr-only"
                >
                  Rows per page
                </label>
                <NativeSelect
                  id="audit-page-size"
                  size="sm"
                  className="w-20"
                  value={String(pageSize)}
                  onChange={(e) =>
                    updateParams({
                      size:
                        e.target.value === String(DEFAULT_PAGE_SIZE)
                          ? null
                          : e.target.value,
                    })
                  }
                >
                  {AUDIT_PAGE_SIZES.map((size) => (
                    <NativeSelectOption key={size} value={size}>
                      {size}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              {totalPages > 1 && (
                // beUI pagination: page numbers slide as the window moves. Each page is a real link (shareable,
                // opens in a new tab); a plain click stays in the app.
                <Pagination
                  className="mx-0 w-auto"
                  totalPages={totalPages}
                  page={Math.min(page, totalPages)}
                  onPageChange={goToPage}
                  getHref={hrefFor}
                  renderLink={({ onClick, ...props }) => (
                    <a
                      {...props}
                      onClick={(event) => {
                        onClick?.(event)
                        if (
                          !event.metaKey &&
                          !event.ctrlKey &&
                          !event.shiftKey &&
                          !event.altKey
                        )
                          event.preventDefault()
                      }}
                    />
                  )}
                />
              )}
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <div ref={topRef} className="flex scroll-mt-4 flex-col gap-4 p-4 md:p-6">
      <PageHeader
        title="Audit log"
        description="Every change made through R2 Manager, newest first."
        actions={
          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            {isFetching ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RefreshCw data-icon="inline-start" />
            )}
            Refresh
          </Button>
        }
      />

      {(total > 0 || filtered) && (
        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="max-w-xs">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              placeholder="Action, target or correlation ID"
              aria-label="Search the audit log"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setSearchInput("")}
            />
            {searchInput && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-xs"
                  aria-label="Clear search"
                  onClick={() => setSearchInput("")}
                >
                  <X />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
          <ToggleGroup
            variant="outline"
            spacing={0}
            aria-label="Filter by outcome"
            value={[outcome]}
            onValueChange={(value) =>
              value[0] &&
              updateParams({ outcome: value[0] === "all" ? null : value[0] })
            }
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="success">Success</ToggleGroupItem>
            <ToggleGroupItem value="failure">Failure</ToggleGroupItem>
          </ToggleGroup>
        </div>
      )}

      {content}
    </div>
  )
}

function OutcomeBadge({ outcome }: { outcome: AuditEvent["outcome"] }) {
  return outcome === "success" ? (
    <Badge variant="success">
      <CircleCheck data-icon="inline-start" />
      {/* Phones keep the icon and leave the word to screen readers, so the row fits. */}
      <span className="max-sm:sr-only">Success</span>
    </Badge>
  ) : (
    <Badge variant="destructive">
      <CircleX data-icon="inline-start" />
      <span className="max-sm:sr-only">Failure</span>
    </Badge>
  )
}

/** Correlation IDs are what support asks for, so copying one is a single click (beUI copy button).
 *  Clipboard can be unavailable (insecure origin, denied permission); the ID is still selectable text. */
function CopyableId({ value }: { value: string }) {
  return (
    <div className="flex items-center gap-1">
      <code
        className="max-w-36 truncate text-xs text-muted-foreground tabular-nums"
        title={value}
      >
        {value}
      </code>
      <Tooltip>
        <TooltipTrigger
          render={
            <CopyButton
              value={value}
              aria-label="Copy correlation ID"
              className="size-6 justify-center border-transparent px-0"
            />
          }
        />
        <TooltipContent>Copy</TooltipContent>
      </Tooltip>
    </div>
  )
}
