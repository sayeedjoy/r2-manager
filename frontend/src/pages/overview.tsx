import { useMemo } from "react"
import { Link } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CircleCheck,
  Clock,
  Database,
  FilePen,
  FolderPlus,
  FolderOpen,
  KeyRound,
  Link2,
  LogIn,
  Settings,
  Trash2,
  TriangleAlert,
  Upload,
  UserCog,
  type LucideIcon,
} from "lucide-react"
import { roleHasCapability } from "@r2-manager/shared"
import { AnimatedNumber } from "@/components/animated-number"
import { RelativeTime } from "@/components/relative-time"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { PageHeader } from "@/components/layout/page-header"
import { bucketPath } from "@/components/layout/nav"
import type { FileCategory } from "@/features/files/file-kind"
import { api, type AuditEvent } from "@/lib/api"
import { formatBytes } from "@/lib/format"
import { useRecentFolders } from "@/lib/recent-folders"
import { StatusDot } from "@/components/vibe/status"
import { cn } from "@/lib/utils"
import {
  useBucketSummaries,
  useBuckets,
  type BucketSummary,
} from "@/hooks/use-listing"
import { useMe } from "@/hooks/use-me"
import { BucketIcon } from "@/features/buckets/bucket-icon"
import { FolderIcon } from "@/features/buckets/folder-icon"

/**
 * NFR-05: the signed-in landing page. Every user sees their buckets (what sits at each root, and its storage mix) and the
 * folders they opened last; admins also see system health and the latest audit events.
 */
export function OverviewPage() {
  const { data: me } = useMe()
  const { data: bucketsData, isLoading, error, refetch } = useBuckets()
  const buckets = useMemo(() => bucketsData?.buckets ?? [], [bucketsData])
  const summaries = useBucketSummaries(buckets)
  const isAdmin = !!me && roleHasCapability(me.role, "admin:manage")
  const firstName = me?.displayName.split(/[\s@]/)[0]
  const lastChange = summaries.reduce<string | null>((newest, s) => {
    const at = s.data?.lastModified
    return at && (!newest || at > newest) ? at : newest
  }, null)

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader
        eyebrow={new Date().toLocaleDateString(undefined, {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
        title={firstName ? `${greeting()}, ${firstName}` : "Overview"}
        description={
          isLoading || error ? undefined : (
            <>
              {buckets.length === 0
                ? "No buckets yet"
                : `${buckets.length} ${buckets.length === 1 ? "bucket" : "buckets"}`}
              {lastChange && (
                <>
                  {" · "}
                  <RelativeTime value={lastChange} prefix="updated" />
                </>
              )}
            </>
          )
        }
        actions={
          buckets[0] && (
            <Button render={<Link to={bucketPath(buckets[0])} />}>
              <FolderOpen data-icon="inline-start" />
              Browse files
            </Button>
          )
        }
      />

      {/* Wide screens: a main column (buckets, activity) and a side column (recent folders, health), each stacking on
          its own so a tall card on one side leaves no gap on the other. Narrow screens: the columns dissolve
          (`contents`) into one list, and `order` sets it by priority: buckets, recent folders, health, activity. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-3 lg:items-start">
        <div className="contents lg:col-span-2 lg:flex lg:flex-col lg:gap-6">
          <BucketsSection
            className="order-1 lg:order-none"
            buckets={buckets}
            summaries={summaries}
            loading={isLoading}
            error={error}
            onRetry={() => refetch()}
            isAdmin={isAdmin}
          />
          {isAdmin && <ActivityCard className="order-4 lg:order-none" />}
        </div>
        {/* pt-8 is the Buckets heading's line plus its gap, so the side column's first card lines up with the first bucket. */}
        <div className="contents lg:flex lg:flex-col lg:gap-6 lg:pt-8">
          <RecentFolders
            className="order-2 lg:order-none"
            buckets={bucketsData?.buckets}
          />
          {isAdmin && <HealthCard className="order-3 lg:order-none" />}
        </div>
      </div>
    </div>
  )
}

function greeting(now = new Date()) {
  const hour = now.getHours()
  if (hour < 5) return "Good evening"
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">{children}</h2>
      {action}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                                   Buckets                                  */
/* -------------------------------------------------------------------------- */

// The same hue per family as the file-type icons, so the bar and the listing read alike.
const CATEGORY_STYLE: Record<
  Exclude<FileCategory, "folder">,
  { label: string; color: string }
> = {
  document: { label: "Documents", color: "bg-chart-1" },
  image: { label: "Images", color: "bg-chart-3" },
  video: { label: "Video", color: "bg-chart-2" },
  audio: { label: "Audio", color: "bg-chart-4" },
  archive: { label: "Archives", color: "bg-ink-2" },
  code: { label: "Code", color: "bg-ink-3" },
  other: { label: "Other", color: "bg-edge" },
}

/**
 * One card per bucket. The figures count what sits at each bucket's root (R2 has no cheap bucket-wide total), so they
 * stay on each card rather than in page-wide totals that would read as everything stored.
 */
function BucketsSection({
  buckets,
  summaries,
  loading,
  error,
  onRetry,
  isAdmin,
  className,
}: {
  buckets: string[]
  summaries: { data?: BucketSummary; isError: boolean }[]
  loading: boolean
  error: Error | null
  onRetry: () => void
  isAdmin: boolean
  className?: string
}) {
  return (
    <section
      aria-labelledby="buckets-heading"
      className={cn("flex flex-col gap-3", className)}
    >
      <SectionTitle>
        <span id="buckets-heading">
          Buckets
          {!loading && !error && buckets.length > 0 && (
            <span className="ml-1.5 text-ink-3 tabular-nums">
              {buckets.length}
            </span>
          )}
        </span>
      </SectionTitle>
      {error ? (
        <Empty className="rounded-xl bg-surface shadow-hair">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TriangleAlert />
            </EmptyMedia>
            <EmptyTitle>Couldn't load your buckets</EmptyTitle>
            <EmptyDescription>{error.message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={onRetry}>
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : !loading && buckets.length === 0 ? (
        <Empty className="rounded-xl bg-surface shadow-hair">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Database />
            </EmptyMedia>
            <EmptyTitle>No buckets yet</EmptyTitle>
            <EmptyDescription>
              {isAdmin
                ? "Add bucket names to R2_BUCKETS in the server environment, then restart it."
                : "You don't have access to any buckets. Ask an admin to grant you one."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        // auto-fit stretches a lone bucket across the column instead of leaving it a third of the row.
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-3">
          {loading
            ? Array.from({ length: 2 }, (_, i) => (
                <Skeleton key={i} className="h-44 rounded-xl" />
              ))
            : buckets.map((bucket, i) => (
                <BucketCard
                  key={bucket}
                  bucket={bucket}
                  summary={summaries[i]?.data}
                  failed={!!summaries[i]?.isError}
                />
              ))}
        </div>
      )}
    </section>
  )
}

function BucketCard({
  bucket,
  summary,
  failed,
}: {
  bucket: string
  summary?: BucketSummary
  failed: boolean
}) {
  const mix = summary
    ? (
        Object.entries(summary.bytesByCategory) as [
          Exclude<FileCategory, "folder">,
          number,
        ][]
      )
        .filter(([, bytes]) => bytes > 0)
        .sort((a, b) => b[1] - a[1])
    : []

  return (
    <Card className="relative transition-shadow duration-150 hover:ring-foreground/20 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring has-[a:focus-visible]:outline-solid">
      <CardHeader>
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
            <BucketIcon bucket={bucket} className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <CardTitle className="truncate">
              {/* The link covers the card, so the whole card opens the bucket. */}
              <Link
                to={bucketPath(bucket)}
                className="outline-none after:absolute after:inset-0 after:rounded-xl"
              >
                {bucket}
              </Link>
            </CardTitle>
            <CardDescription className="truncate">
              {failed ? (
                "Couldn't read this bucket"
              ) : !summary ? (
                <Skeleton className="h-4 w-28" />
              ) : summary.lastModified ? (
                <RelativeTime value={summary.lastModified} prefix="Updated " />
              ) : summary.folders + summary.files === 0 ? (
                "Empty"
              ) : (
                "Folders only at the top level"
              )}
            </CardDescription>
          </div>
        </div>
        <CardAction>
          <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {summary ? (
          <>
            <dl className="grid grid-cols-3 gap-2">
              <Figure
                label="Folders"
                value={summary.folders}
                plus={summary.partial}
              />
              <Figure
                label="Files"
                value={summary.files}
                plus={summary.partial}
              />
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">Size</dt>
                <dd className="font-medium tabular-nums">
                  {formatBytes(summary.bytes)}
                </dd>
              </div>
            </dl>
            <StorageMix mix={mix} total={summary.bytes} />
          </>
        ) : failed ? null : (
          <Skeleton className="h-16 w-full" />
        )}
      </CardContent>
    </Card>
  )
}

function Figure({
  label,
  value,
  plus,
}: {
  label: string
  value: number
  plus: boolean
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">
        <AnimatedNumber value={value} suffix={plus ? "+" : undefined} />
      </dd>
    </div>
  )
}

/** A stacked bar of bytes per kind of file at the bucket's root, with the three largest named below it. */
function StorageMix({
  mix,
  total,
}: {
  mix: [Exclude<FileCategory, "folder">, number][]
  total: number
}) {
  if (total === 0) {
    return <div className="h-1.5 rounded-full bg-muted" aria-hidden />
  }
  const pct = (bytes: number) => Math.max(1, Math.round((bytes / total) * 100))
  return (
    <div className="flex flex-col gap-2">
      <div
        className="flex h-1.5 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={mix
          .map(([c, b]) => `${CATEGORY_STYLE[c].label} ${pct(b)}%`)
          .join(", ")}
      >
        {mix.map(([category, bytes]) => (
          <span
            key={category}
            className={cn(
              "h-full first:rounded-l-full last:rounded-r-full",
              CATEGORY_STYLE[category].color
            )}
            style={{ width: `${(bytes / total) * 100}%` }}
          />
        ))}
      </div>
      <ul
        className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
        aria-hidden
      >
        {mix.slice(0, 3).map(([category, bytes]) => (
          <li key={category} className="flex items-center gap-1.5">
            <span
              className={cn(
                "size-2 rounded-full",
                CATEGORY_STYLE[category].color
              )}
            />
            {CATEGORY_STYLE[category].label}
            <span className="tabular-nums">{pct(bytes)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                               Recent folders                               */
/* -------------------------------------------------------------------------- */

function RecentFolders({
  buckets,
  className,
}: {
  buckets?: string[]
  className?: string
}) {
  const recent = useRecentFolders(buckets)

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Jump back in</CardTitle>
        <CardDescription>
          The folders you opened last, in this browser.
        </CardDescription>
        <CardAction>
          <Clock className="size-4 text-muted-foreground" aria-hidden />
        </CardAction>
      </CardHeader>
      <CardContent>
        {recent.length === 0 ? (
          <p className="flex items-center gap-2.5 rounded-lg bg-muted/50 px-3 py-3 text-sm text-muted-foreground">
            <FolderOpen className="size-4 shrink-0" aria-hidden />
            Folders you open show up here.
          </p>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {recent.slice(0, 6).map((r) => {
              const parts = r.prefix.split("/").filter(Boolean)
              const name = parts.at(-1) ?? r.bucket
              return (
                <li key={`${r.bucket}:${r.prefix}`}>
                  <Link
                    to={bucketPath(r.bucket, r.prefix)}
                    className="group/recent flex items-center gap-3 rounded-lg px-2 py-2 transition-colors outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
                  >
                    {parts.length === 0 ? (
                      <BucketIcon
                        bucket={r.bucket}
                        className="size-5 shrink-0 text-muted-foreground"
                      />
                    ) : (
                      <FolderIcon
                        bucket={r.bucket}
                        prefix={r.prefix}
                        className="size-5 shrink-0"
                      />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">
                        {name}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {[r.bucket, ...parts.slice(0, -1)].join(" / ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      <RelativeTime value={new Date(r.at).toISOString()} />
                    </span>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/recent:opacity-100"
                      aria-hidden
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */
/*                                Admin: health                               */
/* -------------------------------------------------------------------------- */

const CHECK_LABELS: Record<string, string> = {
  database: "Postgres",
  storage: "R2 storage",
  authMode: "Authentication",
  smtp: "Email delivery",
}

function HealthCard({ className }: { className?: string }) {
  // Same key as the Health page, so either one fills the other's cache.
  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin", "health"],
    queryFn: api.getHealth,
  })
  const checks = data ? Object.entries(data.checks) : []
  const failing = checks.filter(([, status]) => status !== "ok").length

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>System health</CardTitle>
        <CardDescription>
          {isLoading
            ? "Checking…"
            : isError
              ? "Couldn't run the checks."
              : failing > 0
                ? `${failing} ${failing === 1 ? "check needs" : "checks need"} attention`
                : "Everything is working."}
        </CardDescription>
        <CardAction>
          {data && (
            <Badge variant={failing > 0 ? "destructive" : "success"}>
              {failing > 0 ? (
                <TriangleAlert data-icon="inline-start" />
              ) : (
                <CircleCheck data-icon="inline-start" />
              )}
              {failing > 0 ? "Attention" : "Healthy"}
            </Badge>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="flex-1">
        <ul className="flex flex-col gap-2.5">
          {isLoading
            ? Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-5" />
              ))
            : checks.map(([name, status]) => (
                <li key={name} className="flex items-center gap-2.5 text-sm">
                  <StatusDot
                    state={status === "ok" ? "live" : "down"}
                    className="flex-1"
                  >
                    {CHECK_LABELS[name] ?? name}
                  </StatusDot>
                  <span
                    className={cn(
                      "text-xs",
                      status === "ok" ? "text-ink-3" : "text-danger-text"
                    )}
                  >
                    {status === "ok" ? "Healthy" : "Error"}
                  </span>
                </li>
              ))}
        </ul>
      </CardContent>
      <CardFooter>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          render={<Link to="/admin/health" />}
        >
          Health details
          <ArrowRight data-icon="inline-end" />
        </Button>
      </CardFooter>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */
/*                               Admin: activity                              */
/* -------------------------------------------------------------------------- */

const ACTION_STYLE: {
  match: RegExp
  icon: LucideIcon
  label: (a: string) => string
}[] = [
  {
    match: /^upload\./,
    icon: Upload,
    label: (a) => (a === "upload.abort" ? "Canceled an upload" : "Uploaded"),
  },
  { match: /^object\.delete/, icon: Trash2, label: () => "Deleted" },
  {
    match: /^object\.(move|rename)/,
    icon: FilePen,
    label: (a) => (a.endsWith("rename") ? "Renamed" : "Moved"),
  },
  {
    match: /^object\./,
    icon: FilePen,
    label: (a) =>
      ({
        "object.copy": "Copied",
        "object.edit": "Edited",
        "object.bulk-download": "Downloaded a zip of",
      })[a] ?? a,
  },
  { match: /^folder\./, icon: FolderPlus, label: () => "Created folder" },
  { match: /^metadata\./, icon: Settings, label: () => "Updated metadata on" },
  {
    match: /^share\./,
    icon: Link2,
    label: (a) => (a === "share.revoke" ? "Revoked a share of" : "Shared"),
  },
  {
    match: /^auth\.(login|logout)/,
    icon: LogIn,
    label: (a) => (a.startsWith("auth.logout") ? "Signed out" : "Signed in"),
  },
  {
    match: /^auth\./,
    icon: KeyRound,
    label: (a) => (a.includes("reset") ? "Password reset" : "Account setup"),
  },
  {
    match: /^admin\./,
    icon: UserCog,
    label: (a) => `Admin: ${a.replace(/^admin\./, "").replace(/\./g, " ")}`,
  },
]

function describeAction(action: string) {
  const style = ACTION_STYLE.find((s) => s.match.test(action))
  return {
    icon: style?.icon ?? Activity,
    label: style?.label(action) ?? action,
  }
}

function ActivityCard({ className }: { className?: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: [
      "admin",
      "audit",
      { page: 1, pageSize: 6, outcome: "all", q: "", overview: true },
    ],
    queryFn: () => api.getAudit({ limit: 6, offset: 0 }),
  })
  // Same key as the Users page.
  const { data: usersData } = useQuery({
    queryKey: ["admin", "users"],
    queryFn: api.listUsers,
  })
  const names = new Map(
    usersData?.users.map((u) => [u.id, u.displayName]) ?? []
  )

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
        <CardDescription>
          {data
            ? `${data.total.toLocaleString()} events recorded`
            : "From the audit log."}
          {usersData &&
            ` · ${usersData.users.length} ${usersData.users.length === 1 ? "user" : "users"}`}
        </CardDescription>
        <CardAction>
          <Button variant="ghost" size="sm" render={<Link to="/admin/audit" />}>
            Audit log
            <ArrowRight data-icon="inline-end" />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {isError ? (
          <p className="text-sm text-muted-foreground">
            Couldn't load the audit log.
          </p>
        ) : isLoading ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : data?.events.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
        ) : (
          <ol className="relative flex flex-col">
            {data?.events.map((e, i) => (
              <ActivityRow
                key={e.id}
                event={e}
                actor={e.actorId ? names.get(e.actorId) : undefined}
                last={i === data.events.length - 1}
              />
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

function ActivityRow({
  event,
  actor,
  last,
}: {
  event: AuditEvent
  actor?: string
  last: boolean
}) {
  const { icon: Icon, label } = describeAction(event.action)
  const failed = event.outcome === "failure"
  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      {/* A rail joining the events, so the list reads as a timeline. */}
      {!last && (
        <span
          className="absolute top-8 bottom-0 left-4 w-px bg-border"
          aria-hidden
        />
      )}
      <span
        className={cn(
          "relative grid size-8 shrink-0 place-items-center rounded-full bg-raised text-ink-2 shadow-raised",
          failed && "text-danger-text"
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1">
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm">
          <span className="font-medium">{actor ?? "System"}</span>
          <span className="text-muted-foreground">{label.toLowerCase()}</span>
          {event.target && (
            <span className="max-w-full truncate text-xs">{event.target}</span>
          )}
          {failed && <Badge variant="destructive">Failed</Badge>}
        </p>
        <span className="text-xs text-muted-foreground">
          <RelativeTime value={event.createdAt} />
        </span>
      </div>
    </li>
  )
}
