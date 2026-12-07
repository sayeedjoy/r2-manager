import * as React from "react"

import {
  Select as BeSelect,
  SelectContent as BeContent,
  SelectItem as BeItem,
  SelectTrigger as BeTrigger,
  SelectValue as BeValue,
} from "@/components/motion/select"
import { cn } from "@/lib/utils"

/* beUI select behind the shadcn (base-ui) call signature. */

function SelectTrigger(_props: {
  id?: string
  size?: "sm" | "default"
  className?: string
  "aria-label"?: string
  children?: React.ReactNode
}): React.ReactElement | null {
  // Rendered by Select below, which lifts the trigger's id onto the root.
  return null
}

const TRIGGER_SIZE = {
  // Touch gets the same 40px minimum as buttons, so a row of controls stays one height.
  default: "h-8 px-3.5 pointer-coarse:min-h-10",
  sm: "h-7 px-3 text-xs",
} as const

function Select({
  value,
  defaultValue,
  onValueChange,
  open,
  defaultOpen,
  onOpenChange,
  disabled,
  children,
}: {
  /** null (base-ui's "nothing picked") reads as no value. */
  value?: string | null
  defaultValue?: string
  onValueChange?: (value: string | null) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  disabled?: boolean
  /** base-ui's item list for labels; beUI reads labels from SelectItem text. */
  items?: readonly { value: string; label: React.ReactNode }[]
  children?: React.ReactNode
}) {
  let id: string | undefined
  const parts = React.Children.map(children, (child) => {
    if (React.isValidElement(child) && child.type === SelectTrigger) {
      const {
        id: triggerId,
        size = "default",
        className,
        "aria-label": ariaLabel,
        children: triggerChildren,
      } = child.props as React.ComponentProps<typeof SelectTrigger>
      id = triggerId
      return (
        <BeTrigger
          aria-label={ariaLabel}
          className={cn(TRIGGER_SIZE[size], className)}
        >
          {triggerChildren}
        </BeTrigger>
      )
    }
    return child
  })
  return (
    <BeSelect
      id={id}
      value={value ?? undefined}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      disabled={disabled}
      className="w-fit"
    >
      {parts}
    </BeSelect>
  )
}

function SelectValue({
  placeholder,
  className,
}: {
  placeholder?: string
  className?: string
}) {
  return <BeValue placeholder={placeholder} className={className} />
}

function SelectContent({
  className,
  children,
}: {
  className?: string
  /** base-ui positioning; beUI's panel unfolds from the trigger. */
  align?: "start" | "center" | "end"
  alignItemWithTrigger?: boolean
  side?: string
  sideOffset?: number
  children?: React.ReactNode
}) {
  return <BeContent className={cn("z-50", className)}>{children}</BeContent>
}

function SelectItem({
  value,
  disabled,
  className,
  children,
}: {
  value: string
  disabled?: boolean
  className?: string
  children?: React.ReactNode
}) {
  return (
    <BeItem value={value} disabled={disabled} className={className}>
      {children}
    </BeItem>
  )
}

function SelectGroup({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

function SelectLabel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("px-3 py-1.5 text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

function SelectSeparator({ className }: { className?: string }) {
  return <hr className={cn("-mx-1 my-1 h-px border-0 bg-border", className)} />
}

/* beUI's panel scrolls natively; kept so imports still resolve. */
function SelectScrollUpButton() {
  return null
}
function SelectScrollDownButton() {
  return null
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
