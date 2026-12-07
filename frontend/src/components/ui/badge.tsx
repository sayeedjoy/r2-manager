import * as React from "react"

import {
  AnimatedBadge,
  type AnimatedBadgeStatus,
} from "@/components/motion/animated-badge"
import { cn } from "@/lib/utils"

type BadgeVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "success"
  | "outline"
  | "ghost"
  | "link"
  | "brand"
  | "tag"

const STATUS: Record<BadgeVariant, AnimatedBadgeStatus> = {
  default: "neutral",
  secondary: "neutral",
  destructive: "danger",
  success: "success",
  outline: "neutral",
  ghost: "neutral",
  link: "neutral",
  brand: "neutral",
  tag: "neutral",
}

/* Tints on top of beUI's status pill; status text uses the AA text tokens. */
const TONE: Record<BadgeVariant, string> = {
  default: "border-border bg-card text-foreground",
  secondary: "border-transparent bg-accent text-muted-foreground",
  destructive: "text-danger-text",
  success: "text-success-text",
  outline: "border-border-strong bg-transparent text-muted-foreground",
  ghost: "border-transparent bg-transparent text-muted-foreground",
  link: "border-transparent bg-transparent text-foreground underline decoration-border-strong underline-offset-3",
  brand: "border-primary/30 bg-card text-foreground",
  tag: "h-4 px-1.5",
}

/* Call sites lead with an inline icon (data-icon="inline-start"); beUI takes it
   as its icon slot so it rolls with the status. */
function splitIcon(children: React.ReactNode) {
  let icon: React.ReactElement | null = null
  const rest: React.ReactNode[] = []
  React.Children.forEach(children, (child) => {
    if (
      icon === null &&
      rest.length === 0 &&
      React.isValidElement<{ "data-icon"?: string }>(child) &&
      child.props["data-icon"] === "inline-start"
    ) {
      icon = child
      return
    }
    if (child != null && typeof child !== "boolean") rest.push(child)
  })
  return {
    icon,
    label: rest.length === 0 ? undefined : rest.length === 1 ? rest[0] : rest,
  }
}

function Badge({
  className,
  variant = "default",
  children,
  ...props
}: Omit<React.ComponentProps<typeof AnimatedBadge>, "status" | "size"> & {
  variant?: BadgeVariant | null
}) {
  const tone = variant ?? "default"
  const { icon, label } = splitIcon(children)
  return (
    <AnimatedBadge
      data-slot="badge"
      data-variant={tone}
      status={STATUS[tone]}
      size="sm"
      icon={icon ?? undefined}
      showIcon={icon !== null}
      className={cn(
        "h-5 px-2 [&_[data-badge-icon]_svg]:size-3",
        TONE[tone],
        className
      )}
      {...props}
    >
      {label}
    </AnimatedBadge>
  )
}

export { Badge }
