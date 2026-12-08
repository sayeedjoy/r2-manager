import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import {
  ChevronRight,
  CircleCheck,
  Database,
  HardDrive,
  Mail,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react"
import type { AuthMode } from "@r2-manager/shared"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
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
import { Spinner } from "@/components/ui/spinner"
import { Notice, StatusDot } from "@/components/vibe/status"
import { PageHeader } from "@/components/layout/page-header"
import { bucketPath } from "@/components/layout/nav"
import { BucketIcon } from "@/features/buckets/bucket-icon"
import { useMe } from "@/hooks/use-me"
import { api } from "@/lib/api"
import { formatRelativeDate, pluralize } from "@/lib/format"
import { cn } from "@/lib/utils"

const REFRESH_MS = 30_000

interface CheckContext {
  firstBucket?: string
  authMode?: AuthMode
}

interface CheckInfo {
  label: string
  icon: LucideIcon
  ok: (ctx: CheckContext) => string
  error: string
  /** Where to go to fix it, when the fix lives in the app rather than the deployment. */
  fix?: { to: string; label: string }
}

const AUTH_LABEL: Record<AuthMode, string> = {
  password: "Password sign-in",
  access: "Cloudflare Access",
  both: "Cloudflare Access and password sign-in",
}

/** What each server check means, and what to look at when it fails. Unknown checks fall back to their raw name. */
const CHECKS: Record<string, CheckInfo> = {
  database: {
    label: "Postgres",
    icon: Database,
    ok: () => "Connected and answering queries.",
    error:
      "The database isn't reachable. Check DATABASE_URL and that Postgres is up.",
  },
  storage: {
    label: "R2 storage",
    icon: HardDrive,
    ok: ({ firstBucket }) =>
      firstBucket
        ? `Listing ${firstBucket}, the first configured bucket, works.`
        : "Listing the first configured bucket works.",
    error:
      "Listing the first bucket failed. Check the R2 endpoint, access keys and bucket names.",
  },
  authMode: {
    label: "Authentication",
    icon: ShieldCheck,
    ok: ({ authMode }) =>
      authMode
        ? `${AUTH_LABEL[authMode]} is configured, and this request passed it.`
        : "An auth mode is configured, and this request passed it.",
    error: "Authentication isn't configured correctly.",
  },
  smtp: {
    label: "Email delivery",
    icon: Mail,
    ok: () => "Configured, so password reset links and invites can be sent.",
    error:
      "No email provider is set up, so password reset links and invites can't be sent.",
    fix: { to: "/admin/email", label: "Set up email" },
  },
}

/** ADMIN-03: deployment health for R2, Postgres, and auth configuration, without exposing secrets. */
export function AdminHealthPage() {
  const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } =
    useQuery({
      queryKey: ["admin", "health"],
      queryFn: api.getHealth,
      refetchInterval: REFRESH_MS,
    })
  const { data: me } = useMe()

  // Failing checks first, so the thing to fix is the first thing read.
  const checks = data
    ? Object.entries(data.checks).sort(
        ([, a], [, b]) => Number(a === "ok") - Number(b === "ok")
      )
    : []
  const failing = checks.filter(([, status]) => status !== "ok").length
  const ctx: CheckContext = {
    firstBucket: data?.buckets[0],
    authMode: me?.authMode,
  }

  return (
    <div className="flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6">
      <PageHeader
        title="Health"
        description={
          dataUpdatedAt ? (
            <CheckedAgo at={dataUpdatedAt} />
          ) : (
            "Checks re-run every 30 seconds."
          )
        }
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
            Check now
          </Button>
        }
      />

      {error && !data && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TriangleAlert />
            </EmptyMedia>
            <EmptyTitle>Couldn't run the health checks</EmptyTitle>
            <EmptyDescription>{error.message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {/* A background re-check failed: keep the last results on screen, but say they're stale. */}
      {error && data && (
        <Notice kind="bad" title="The last check didn't finish.">
          {error.message} The results below are from{" "}
          {formatRelativeDate(new Date(dataUpdatedAt).toISOString())}.
        </Notice>
      )}

      {isLoading && <HealthSkeleton />}

      {data && (
        <>
          <Summary
            failing={failing}
            checks={checks}
            bucketCount={data.buckets.length}
          />

          <Card>
            <CardHeader>
              <CardTitle>Checks</CardTitle>
              <CardDescription>
                Run by the server against this deployment. Secrets are never
                shown.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y divide-border">
                {checks.map(([name, status]) => (
                  <CheckRow key={name} name={name} status={status} ctx={ctx} />
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Buckets</CardTitle>
              <CardDescription>
                From R2_BUCKETS. Only these are reachable through the app.
              </CardDescription>
              <CardAction>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {data.buckets.length}
                </span>
              </CardAction>
            </CardHeader>
            <CardContent>
              {data.buckets.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  None configured.
                </p>
              ) : (
                // Rows sit 8px inside the panel's 24px padding (beUI's concentric radii).
                <ul className="-mx-2 flex flex-col">
                  {data.buckets.map((bucket, i) => (
                    <li key={bucket}>
                      <Link
                        to={bucketPath(bucket)}
                        className="group/bucket flex h-11 items-center gap-3 rounded-lg px-2 text-sm transition-colors duration-150 outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-foreground"
                      >
                        <BucketIcon
                          bucket={bucket}
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {bucket}
                        </span>
                        {i === 0 && (
                          <span className="text-xs text-muted-foreground">
                            Used for the storage check
                          </span>
                        )}
                        <ChevronRight
                          aria-hidden
                          className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover/bucket:translate-x-0.5 motion-reduce:transition-none"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

/** The verdict first, then one segment per check so a failure stands out at a glance. */
function Summary({
  failing,
  checks,
  bucketCount,
}: {
  failing: number
  checks: [string, string][]
  bucketCount: number
}) {
  const healthy = failing === 0
  const Icon = healthy ? CircleCheck : TriangleAlert
  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className={cn(
              "grid size-12 shrink-0 place-items-center rounded-full [&_svg]:size-5",
              healthy
                ? "bg-success/12 text-success-text"
                : "bg-destructive/12 text-danger-text"
            )}
          >
            <Icon />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5" role="status">
            <h2 className="font-heading text-xl font-medium">
              {healthy
                ? "All systems working"
                : `${failing} ${failing === 1 ? "check needs" : "checks need"} attention`}
            </h2>
            <p className="text-sm text-muted-foreground">
              {checks.length - failing} of {pluralize(checks.length, "check")}{" "}
              passing · {pluralize(bucketCount, "bucket")} configured
            </p>
          </div>
        </div>
        <ul aria-hidden className="flex gap-1">
          {checks.map(([name, status]) => (
            <li
              key={name}
              title={`${CHECKS[name]?.label ?? name}: ${status === "ok" ? "healthy" : "error"}`}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                status === "ok" ? "bg-success" : "bg-destructive"
              )}
            />
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

/** A check the page doesn't know yet shows its raw status rather than nothing. */
function describeCheck(
  info: CheckInfo | undefined,
  ok: boolean,
  status: string,
  ctx: CheckContext
) {
  if (!info) return status
  return ok ? info.ok(ctx) : info.error
}

function CheckRow({
  name,
  status,
  ctx,
}: {
  name: string
  status: string
  ctx: CheckContext
}) {
  const info = CHECKS[name]
  const Icon = info?.icon ?? CircleCheck
  const ok = status === "ok"
  return (
    <li className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
      <span
        aria-hidden
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full ring-1 [&_svg]:size-4",
          ok
            ? "text-muted-foreground ring-border"
            : "bg-destructive/8 text-danger-text ring-destructive/20"
        )}
      >
        <Icon />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h3 className="text-sm font-medium">{info?.label ?? name}</h3>
          <StatusDot state={ok ? "live" : "down"}>
            {ok ? "Healthy" : "Error"}
          </StatusDot>
        </div>
        <p
          className={cn(
            "text-sm text-pretty",
            ok ? "text-muted-foreground" : "text-danger-text"
          )}
        >
          {describeCheck(info, ok, status, ctx)}
        </p>
        {!ok && info?.fix && (
          <Button
            variant="outline"
            size="sm"
            className="mt-1.5 self-start"
            render={<Link to={info.fix.to} />}
          >
            {info.fix.label}
            <ChevronRight data-icon="inline-end" />
          </Button>
        )}
      </div>
    </li>
  )
}

function HealthSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="flex flex-col gap-5 rounded-2xl border p-6">
        <div className="flex items-center gap-4">
          <Skeleton className="size-12 rounded-full" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3.5 w-64" />
          </div>
        </div>
        <Skeleton className="h-1.5 rounded-full" />
      </div>
      <div className="flex flex-col gap-5 rounded-2xl border p-6">
        <Skeleton className="h-4 w-24" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-start gap-3">
            <Skeleton className="size-9 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** "Checked 12 seconds ago", kept current between the 30s refetches. */
function CheckedAgo({ at }: { at: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(id)
  }, [])
  // A refetch can land between ticks, leaving `now` behind `at`; treat anything that recent as just now.
  const ago =
    now - at < 10_000
      ? "just now"
      : formatRelativeDate(new Date(at).toISOString())
  return <>Checked {ago}. Checks re-run every 30 seconds.</>
}
