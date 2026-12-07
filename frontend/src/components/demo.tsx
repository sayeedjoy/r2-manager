import { Navigate, Outlet } from "react-router-dom"
import { FlaskConical } from "lucide-react"
import { useAuthStatus } from "@/hooks/use-auth-status"

/**
 * DEMO_MODE has no setup (registration) or password reset, so those routes send visitors to the file browser, which
 * sends them on to the demo sign-in if they haven't been through it.
 */
export function HiddenInDemo() {
  const { data } = useAuthStatus()
  return data?.demo ? <Navigate to="/" replace /> : <Outlet />
}

/** Tells demo visitors why their changes won't stick. Renders nothing outside DEMO_MODE. */
export function DemoBanner() {
  const { data } = useAuthStatus()
  if (!data?.demo) return null
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b-[0.5px] border-line bg-well px-4 py-1.5 text-center text-sm text-ink-2"
    >
      {/* DESIGN.md notice: a coloured dot leads, the lead words are ink and the rest ink-2. */}
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-wait" />
      <FlaskConical className="size-3.5 shrink-0 text-ink-3" aria-hidden />
      <p>
        <span className="text-foreground">Read-only demo.</span>{" "}
        <span>
          Browse the sample files and the admin pages. Uploads, edits, deletes
          and settings changes are turned off.
        </span>
      </p>
    </div>
  )
}
