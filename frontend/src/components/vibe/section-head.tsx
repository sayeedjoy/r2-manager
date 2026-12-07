import * as React from "react"

import { cn } from "@/lib/utils"

/** A section's heading row: a 16px title and a muted line on the left, an action on the right. */
export function SectionHead({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-1 pb-6 sm:flex-row sm:items-end sm:gap-6",
        className
      )}
    >
      <div className="flex-1">
        <h2 className="text-xl font-medium">{title}</h2>
        {description && <p className="mt-1 text-ink-2">{description}</p>}
      </div>
      {action}
    </div>
  )
}

/** The small mono line above a big statement: "pro.example.com", "Explore", "Step 1". */
export function Eyebrow({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("text-xs font-normal text-ink-3", className)}
      {...props}
    />
  )
}

/** The page's own title, 22px. */
export function PageTitle({ className, ...props }: React.ComponentProps<"h1">) {
  return (
    <h1
      className={cn(
        "text-[22px] leading-7 font-medium tracking-[-0.03em]",
        className
      )}
      {...props}
    />
  )
}
