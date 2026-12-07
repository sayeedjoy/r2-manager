import * as React from "react"

import {
  Card as MotionCard,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter as MotionCardFooter,
  CardHeader,
  CardTitle,
} from "@/components/motion/card"
import { cn } from "@/lib/utils"

/* beUI card behind the shadcn call signature: size "sm" maps to "compact". */
function Card({
  size = "default",
  className,
  ...props
}: Omit<React.ComponentProps<typeof MotionCard>, "size"> & {
  size?: "default" | "sm"
}) {
  return (
    <MotionCard
      size={size === "sm" ? "compact" : "default"}
      data-size={size}
      // Call sites inset their own rows with --card-spacing; match beUI's part inset.
      className={cn(
        "group/card",
        size === "sm"
          ? "[--card-spacing:--spacing(4)]"
          : "[--card-spacing:--spacing(6)]",
        className
      )}
      {...props}
    />
  )
}

/* The app's footers hold a form's submit row, set off by a hairline. */
function CardFooter({
  className,
  ...props
}: React.ComponentProps<typeof MotionCardFooter>) {
  return (
    <MotionCardFooter
      className={cn("border-t border-border pt-5", className)}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
