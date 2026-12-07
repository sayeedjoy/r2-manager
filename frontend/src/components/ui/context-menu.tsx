import * as React from "react"
import { mergeProps } from "@base-ui/react/merge-props"

import {
  ContextMenu as BeContextMenu,
  ContextMenuCheckboxItem as BeCheckboxItem,
  ContextMenuContent as BeContent,
  ContextMenuItem as BeItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem as BeRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger as BeTrigger,
} from "@/components/motion/context-menu"
import { cn } from "@/lib/utils"

/* beUI context menu behind the shadcn (base-ui) call signature. beUI has no
   context submenus; nothing in the app used them. */

const ROW =
  "gap-2 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg:not([class*='text-'])]:text-muted-foreground"

function ContextMenu(props: React.ComponentProps<typeof BeContextMenu>) {
  return <BeContextMenu {...props} />
}

/* base-ui composes with `render={<El />}`; beUI clones its one child. */
function ContextMenuTrigger({
  render,
  children,
  disabled,
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & {
  render?: React.ReactElement
  disabled?: boolean
  ref?: React.Ref<HTMLElement>
}) {
  const own = (render?.props ?? {}) as Record<string, unknown>
  const element = render ? (
    React.cloneElement(render, {
      ...(mergeProps(own as React.HTMLAttributes<HTMLElement>, props) as Record<
        string,
        unknown
      >),
      ref: props.ref ?? (own.ref as React.Ref<unknown>),
      "data-slot": "context-menu-trigger",
      children: children ?? own.children,
    } as Record<string, unknown>)
  ) : (
    <div
      data-slot="context-menu-trigger"
      {...props}
      ref={props.ref as React.Ref<HTMLDivElement>}
    >
      {children}
    </div>
  )
  return (
    <BeTrigger disabled={disabled} className={className}>
      {element as React.ComponentProps<typeof BeTrigger>["children"]}
    </BeTrigger>
  )
}

function ContextMenuContent({
  className,
  children,
}: {
  className?: string
  children?: React.ReactNode
}) {
  return <BeContent className={cn("min-w-40", className)}>{children}</BeContent>
}

function ContextMenuGroup({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="group"
      data-slot="context-menu-group"
      className={className}
      {...props}
    />
  )
}

function ContextMenuItem({
  children,
  className,
  disabled,
  variant = "default",
  inset,
  onClick,
  closeOnClick = true,
}: {
  children?: React.ReactNode
  className?: string
  disabled?: boolean
  variant?: "default" | "destructive"
  inset?: boolean
  onClick?: () => void
  closeOnClick?: boolean
}) {
  return (
    <BeItem
      disabled={disabled}
      tone={variant}
      inset={inset}
      closeOnSelect={closeOnClick}
      className={cn(ROW, className)}
      onSelect={onClick}
    >
      {children}
    </BeItem>
  )
}

function ContextMenuCheckboxItem({
  className,
  ...props
}: React.ComponentProps<typeof BeCheckboxItem>) {
  return <BeCheckboxItem className={cn(ROW, className)} {...props} />
}

function ContextMenuRadioItem({
  className,
  ...props
}: React.ComponentProps<typeof BeRadioItem>) {
  return <BeRadioItem className={cn(ROW, className)} {...props} />
}

/* Portals are built into the beUI panel. */
function ContextMenuPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

export {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuCheckboxItem,
  ContextMenuRadioItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuGroup,
  ContextMenuPortal,
  ContextMenuRadioGroup,
}
