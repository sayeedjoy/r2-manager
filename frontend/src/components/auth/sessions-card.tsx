import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { AuthMode, SessionInfo } from "@r2-manager/shared"
import {
  ChevronDown,
  Clock3,
  FingerprintPattern,
  Globe,
  LogOut,
  Monitor,
  MonitorSmartphone,
  Network,
  Smartphone,
  Tablet,
} from "lucide-react"
import { useConfirm } from "@/components/confirm-dialog"
import { RelativeTime } from "@/components/relative-time"
import { toast } from "@/components/toaster"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Item,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { api } from "@/lib/api"
import { pluralize } from "@/lib/format"
import { notifyError } from "@/lib/notify"
import { describeSessionDevice } from "@/lib/session-device"
import { redirectAfterSignOut } from "@/lib/sign-out"

const sessionKey = ["account", "sessions"] as const
const deviceIcons = {
  computer: Monitor,
  phone: Smartphone,
  tablet: Tablet,
  unknown: MonitorSmartphone,
}
type SignOutTarget = "all" | "others" | SessionInfo

export function SessionsCard({
  authMode,
  demo,
}: {
  authMode: AuthMode
  demo?: boolean
}) {
  const qc = useQueryClient()
  const confirm = useConfirm()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: sessionKey,
    queryFn: api.listSessions,
  })
  const sessions = [...(data?.sessions ?? [])].sort(
    (a, b) => Number(b.current) - Number(a.current)
  )
  const others = sessions.filter((session) => !session.current).length

  const signOut = useMutation({
    mutationFn: async (target: SignOutTarget) => {
      if (target === "all") return api.revokeAllSessions()
      if (target === "others") return api.revokeOtherSessions()
      if (demo && target.current) return api.logout()
      return api.revokeSession(target.id)
    },
    onSuccess: (_, target) => {
      if (target === "all" || (target !== "others" && target.current)) {
        redirectAfterSignOut(authMode)
        return
      }
      qc.setQueryData<{ sessions: SessionInfo[] }>(
        sessionKey,
        (previous) =>
          previous && {
            sessions: previous.sessions.filter((session) =>
              target === "others" ? session.current : session.id !== target.id
            ),
          }
      )
      toast.add({
        status: "success",
        title:
          target === "others"
            ? "Signed out of other devices"
            : "Device signed out",
      })
      void qc.invalidateQueries({ queryKey: sessionKey })
    },
    onError: (error) => {
      notifyError("Couldn't sign out", error)
      void qc.invalidateQueries({ queryKey: sessionKey })
    },
  })

  async function requestSignOut(target: SignOutTarget) {
    const options =
      target === "all"
        ? {
            title: "Sign out all devices?",
            description: "Every session, including this browser, will end.",
          }
        : target === "others"
          ? {
              title: "Sign out other devices?",
              description: `${pluralize(others, "other session")} will end. This browser stays signed in.`,
            }
          : {
              title: target.current
                ? "Sign out of this browser?"
                : `Sign out ${describeSessionDevice(target.userAgent).label}?`,
              description: "This session will end and require a new sign-in.",
            }

    if (
      await confirm({ ...options, confirmLabel: "Sign out", destructive: true })
    ) {
      signOut.mutate(target)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Where you're signed in</CardTitle>
        <CardDescription>
          Sessions end after a day without activity, or after a week at most.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-24 rounded-lg" />
        ) : isError && !data ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p>Couldn't load your sessions.</p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active sessions to display.
          </p>
        ) : (
          <ItemGroup className="gap-2">
            {sessions.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                showSignInTime={!demo}
                disabled={signOut.isPending}
                pending={signOut.isPending && signOut.variables === session}
                onSignOut={() => void requestSignOut(session)}
              />
            ))}
          </ItemGroup>
        )}
      </CardContent>
      {!demo && sessions.length > 0 && (
        <CardFooter className="flex-wrap justify-end gap-2">
          {others > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={signOut.isPending}
              onClick={() => void requestSignOut("others")}
            >
              {signOut.isPending && signOut.variables === "others" && (
                <Spinner data-icon="inline-start" />
              )}
              Sign out others
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={signOut.isPending}
            onClick={() => void requestSignOut("all")}
          >
            {signOut.isPending && signOut.variables === "all" ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <LogOut data-icon="inline-start" />
            )}
            Sign out all devices
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}

function SessionRow({
  session,
  showSignInTime,
  disabled,
  pending,
  onSignOut,
}: {
  session: SessionInfo
  showSignInTime: boolean
  disabled: boolean
  pending: boolean
  onSignOut: () => void
}) {
  const device = describeSessionDevice(session.userAgent)
  const DeviceIcon = deviceIcons[device.kind]
  const ip = session.ip && session.ip !== "unknown" ? session.ip : null

  return (
    <Item
      role="listitem"
      variant="outline"
      className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
    >
      <ItemMedia className="size-9 rounded-lg bg-muted text-muted-foreground">
        <DeviceIcon className="size-4" aria-hidden="true" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="max-w-full flex-wrap">
          <span className="min-w-0 wrap-anywhere">{device.label}</span>
          {session.current && <Badge variant="secondary">This device</Badge>}
        </ItemTitle>
        <div className="grid gap-1 text-xs text-muted-foreground">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="size-3 shrink-0" aria-hidden="true" />
              {device.browser}
              {device.version ? ` ${device.version}` : ""} · {device.platform}
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Network className="size-3 shrink-0" aria-hidden="true" />
              <span className="wrap-anywhere">
                IP{" "}
                {ip ? <bdi className="tabular-nums">{ip}</bdi> : "unavailable"}
              </span>
            </span>
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-3 shrink-0" aria-hidden="true" />
              {session.current ? (
                <span>Active now</span>
              ) : (
                <RelativeTime value={session.lastSeenAt} prefix="Last active" />
              )}
            </span>
            {showSignInTime && (
              <RelativeTime value={session.createdAt} prefix="Signed in" />
            )}
          </p>
          {session.userAgent && (
            <details className="group/device mt-1">
              <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <FingerprintPattern className="size-3" aria-hidden="true" />
                Browser details
                <ChevronDown
                  className="size-3 group-open/device:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <dl className="mt-2 space-y-1 rounded-md bg-muted px-2.5 py-2">
                <div>
                  <dt className="inline font-medium text-foreground">
                    Device type
                  </dt>{" "}
                  <dd className="inline">{device.type}</dd>
                </div>
                <div>
                  <dt className="font-medium text-foreground">User agent</dt>
                  <dd className="mt-0.5 font-mono wrap-anywhere">
                    {session.userAgent}
                  </dd>
                </div>
              </dl>
            </details>
          )}
        </div>
      </ItemContent>
      <Button
        size="sm"
        variant="ghost"
        className="col-start-2 justify-self-start sm:col-start-3"
        aria-label={
          session.current
            ? "Sign out of this device"
            : `Sign out ${device.label}`
        }
        disabled={disabled}
        onClick={onSignOut}
      >
        {pending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <LogOut data-icon="inline-start" />
        )}
        Sign out
      </Button>
    </Item>
  )
}
