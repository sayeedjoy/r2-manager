import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { Eyebrow } from "@/components/vibe/section-head"

interface PageHeaderProps {
  /** A small mono line above the title (a date, a count, a category). */
  eyebrow?: ReactNode
  /** A glyph for what the page shows (a folder, a bucket), set in a tile beside the title. */
  icon?: ReactNode
  /** Replaces the icon tile with an interactive control of the same size (an admin's bucket appearance picker). */
  iconButton?: ReactNode
  title: ReactNode
  description?: ReactNode
  /** Primary actions for the page, right-aligned on wide screens and wrapped below the title on narrow ones. */
  actions?: ReactNode
  className?: string
}

export function PageHeader({
  eyebrow,
  icon,
  iconButton,
  title,
  description,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap justify-between gap-x-6 gap-y-3",
        icon || iconButton ? "items-center" : "items-end",
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {iconButton}
        {!iconButton && icon && (
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-full bg-card ring-1 ring-border [&_svg]:size-5"
          >
            {icon}
          </span>
        )}
        <div className="flex min-w-0 flex-col gap-0.5">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h1 className="truncate font-heading text-page">{title}</h1>
          {description && (
            <p className="text-sm text-pretty text-muted-foreground sm:truncate">
              {description}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  )
}
