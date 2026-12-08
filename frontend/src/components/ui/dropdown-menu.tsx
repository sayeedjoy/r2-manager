import * as React from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { useNavigate } from "react-router-dom"

import {
  DropdownMenu as BeDropdownMenu,
  DropdownMenuCheckboxItem as BeCheckboxItem,
  DropdownMenuContent as BeContent,
  DropdownMenuItem as BeItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem as BeRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut as BeShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger as BeTrigger,
} from "@/components/motion/dropdown-menu"
import { cn } from "@/lib/utils"

/* beUI dropdown menu behind the shadcn (base-ui) call signature. The base-ui
   original stays in dropdown-menu-base.tsx for menubar.tsx. */

// Rows lead with a lucide icon, as the shadcn menu laid them out.
const ROW =
  "gap-2 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg:not([class*='text-'])]:text-muted-foreground"

function DropdownMenu({
  children,
  open,
  defaultOpen,
  onOpenChange,
}: {
  children: React.ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <BeDropdownMenu
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
    >
      {children}
    </BeDropdownMenu>
  )
}

/* base-ui composes with `render={<El />}`; beUI clones its one child. */
function DropdownMenuTrigger({
  render,
  children,
  disabled,
  ...props
}: React.ComponentProps<"button"> & { render?: React.ReactElement }) {
  let element: React.ReactElement
  if (render) {
    const own = render.props as Record<string, unknown>
    element = React.cloneElement(render, {
      ...(mergeProps(own as React.ComponentProps<"button">, props) as Record<
        string,
        unknown
      >),
      ref: props.ref ?? (own.ref as React.Ref<unknown>),
      "data-slot": "dropdown-menu-trigger",
      children: children ?? own.children,
    } as Record<string, unknown>)
  } else {
    element = (
      <button
        type="button"
        data-slot="dropdown-menu-trigger"
        disabled={disabled}
        {...props}
      >
        {children}
      </button>
    )
  }
  return (
    <BeTrigger disabled={disabled}>
      {element as React.ComponentProps<typeof BeTrigger>["children"]}
    </BeTrigger>
  )
}

function DropdownMenuContent({
  className,
  side = "bottom",
  align = "start",
  sideOffset = 6,
  children,
}: {
  className?: string
  side?: "top" | "bottom" | "left" | "right" | "inline-start" | "inline-end"
  align?: "start" | "center" | "end"
  sideOffset?: number
  alignOffset?: number
  children?: React.ReactNode
}) {
  // beUI places menus above or below; a side menu (the account menu at the
  // sidebar's foot) opens upward instead.
  const vertical = side === "top" || side === "bottom" ? side : "top"
  return (
    <BeContent
      side={vertical}
      align={align}
      sideOffset={sideOffset}
      className={cn("min-w-40", className)}
    >
      {children}
    </BeContent>
  )
}

function DropdownMenuGroup({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="group"
      data-slot="dropdown-menu-group"
      className={className}
      {...props}
    />
  )
}

type ItemProps = {
  children?: React.ReactNode
  className?: string
  disabled?: boolean
  variant?: "default" | "destructive"
  inset?: boolean
  onClick?: (event: React.MouseEvent<HTMLElement>) => void
  closeOnClick?: boolean
  /** A router Link (or anchor) to follow when the row is chosen. */
  render?: React.ReactElement<{ to?: string; href?: string }>
}

function DropdownMenuItem({
  children,
  className,
  disabled,
  variant = "default",
  inset,
  onClick,
  closeOnClick = true,
  render,
}: ItemProps) {
  const navigate = useNavigate()
  const to = render?.props.to
  const href = render?.props.href
  return (
    <BeItem
      disabled={disabled}
      tone={variant}
      inset={inset}
      closeOnSelect={closeOnClick}
      className={cn(ROW, className)}
      onSelect={() => {
        onClick?.({} as React.MouseEvent<HTMLElement>)
        if (to) navigate(to)
        else if (href) window.location.assign(href)
      }}
    >
      {children}
    </BeItem>
  )
}

function DropdownMenuCheckboxItem({
  className,
  checked = false,
  onCheckedChange,
  closeOnClick = false,
  ...props
}: Omit<React.ComponentProps<typeof BeCheckboxItem>, "checked"> & {
  checked?: boolean
  closeOnClick?: boolean
}) {
  return (
    <BeCheckboxItem
      checked={checked}
      onCheckedChange={onCheckedChange}
      closeOnSelect={closeOnClick}
      className={cn(ROW, className)}
      {...props}
    />
  )
}

function DropdownMenuRadioItem({
  className,
  closeOnClick = false,
  ...props
}: React.ComponentProps<typeof BeRadioItem> & { closeOnClick?: boolean }) {
  return (
    <BeRadioItem
      closeOnSelect={closeOnClick}
      className={cn(ROW, className)}
      {...props}
    />
  )
}

/* beUI's shortcut, keeping the `title` hint some rows give. */
function DropdownMenuShortcut({
  title,
  ...props
}: React.ComponentProps<typeof BeShortcut> & { title?: string }) {
  if (!title) return <BeShortcut {...props} />
  return (
    <span title={title} className="ml-auto flex">
      <BeShortcut {...props} />
    </span>
  )
}

/* Portals are built into the beUI panel. */
function DropdownMenuPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
}
