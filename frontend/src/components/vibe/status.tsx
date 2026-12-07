import * as React from "react"

import { cn } from "@/lib/utils"

const dot = {
  live: "text-live",
  wait: "text-wait",
  down: "text-down",
  off: "text-ink-3",
} as const

/** A small dot and a label for the state of something. The live dot pulses. */
export function StatusDot({
  state = "live",
  className,
  children,
}: {
  state?: keyof typeof dot
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-sm tracking-control",
        state === "off" ? "text-ink-2" : "text-foreground",
        className
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 shrink-0 rounded-full bg-current",
          dot[state],
          state === "live" && "animate-pulse-ring"
        )}
      />
      {children}
    </span>
  )
}

const hue = {
  good: "bg-live",
  warn: "bg-wait",
  bad: "bg-down",
  info: "bg-brand",
} as const

/**
 * A quiet line in a well, led by a coloured dot and a short bold-ish lead:
 * <Notice kind="good" title="Saved.">Your changes are live.</Notice>
 */
export function Notice({
  kind = "info",
  title,
  className,
  children,
}: {
  kind?: keyof typeof hue
  title?: React.ReactNode
  className?: string
  children?: React.ReactNode
}) {
  return (
    <p
      role={kind === "bad" ? "alert" : "status"}
      className={cn(
        "flex gap-2.5 rounded-lg bg-well px-3 py-2 text-sm leading-[1.45] text-ink-2",
        className
      )}
    >
      <span
        aria-hidden
        className={cn("mt-[7px] size-[5px] shrink-0 rounded-full", hue[kind])}
      />
      <span>
        {title && <span className="text-foreground">{title} </span>}
        {children}
      </span>
    </p>
  )
}
