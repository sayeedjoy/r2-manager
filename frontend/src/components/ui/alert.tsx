import * as React from "react"

import {
  Alert as MotionAlert,
  AlertAction as MotionAlertAction,
  AlertContent,
  AlertDescription as MotionAlertDescription,
  AlertIcon,
  AlertTitle as MotionAlertTitle,
} from "@/components/motion/alert"
import { cn } from "@/lib/utils"

type AlertVariant = "default" | "destructive"

/* beUI's destructive tint uses the raw destructive hue as text; the AA status
   text token keeps titles readable in both themes. */
const VARIANT_CLASS: Record<AlertVariant, string> = {
  default: "border border-border",
  destructive: "border border-destructive/20 text-danger-text",
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <MotionAlertTitle
      className={cn(
        "[&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <MotionAlertDescription
      className={cn(
        "text-sm [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  )
}

function AlertAction(props: React.ComponentProps<"div">) {
  return <MotionAlertAction {...props} />
}

/* Call sites compose the shadcn way (icon, title, description as siblings).
   beUI lays its row out as icon | content | action, so sort the children into
   those slots. */
function slotChildren(children: React.ReactNode) {
  let icon: React.ReactNode = null
  const content: React.ReactNode[] = []
  const actions: React.ReactNode[] = []
  React.Children.forEach(children, (child) => {
    if (child == null || typeof child === "boolean") return
    if (React.isValidElement(child)) {
      if (child.type === AlertAction) {
        actions.push(child)
        return
      }
      if (
        child.type !== AlertTitle &&
        child.type !== AlertDescription &&
        icon === null &&
        content.length === 0
      ) {
        icon = child
        return
      }
    }
    content.push(child)
  })
  return { icon, content, actions }
}

function Alert({
  className,
  variant = "default",
  children,
  ...props
}: Omit<React.ComponentProps<typeof MotionAlert>, "variant" | "children"> & {
  variant?: AlertVariant | null
  children?: React.ReactNode
}) {
  const tone = variant ?? "default"
  const { icon, content, actions } = slotChildren(children)
  return (
    <MotionAlert
      variant={tone}
      className={cn(VARIANT_CLASS[tone], className)}
      {...props}
    >
      {icon ? <AlertIcon>{icon}</AlertIcon> : null}
      <AlertContent>
        {content}
        {actions}
      </AlertContent>
    </MotionAlert>
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
