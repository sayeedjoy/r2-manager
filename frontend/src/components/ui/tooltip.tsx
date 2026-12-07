import * as React from "react"
import { mergeProps } from "@base-ui/react/merge-props"

import {
  Tooltip as BeTooltip,
  TooltipContent as BeTooltipContent,
  TooltipProvider,
  TooltipTrigger as BeTooltipTrigger,
  type TooltipAlign,
  type TooltipSide,
} from "@/components/motion/tooltip"

/* beUI tooltip behind the shadcn (base-ui) call signature. */

function Tooltip(props: React.ComponentProps<typeof BeTooltip>) {
  return <BeTooltip {...props} />
}

/* base-ui composes with `render={<El />}`; beUI with `asChild`. */
function TooltipTrigger({
  render,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  render?:
    | React.ReactElement
    | ((props: Record<string, unknown>, state: object) => React.ReactElement)
}) {
  if (!render) {
    return (
      <BeTooltipTrigger data-slot="tooltip-trigger" {...props}>
        {children}
      </BeTooltipTrigger>
    )
  }
  if (typeof render === "function") {
    return (
      <BeTooltipTrigger asChild>
        {render({ ...props, "data-slot": "tooltip-trigger", children }, {})}
      </BeTooltipTrigger>
    )
  }
  const element = render as React.ReactElement<Record<string, unknown>>
  const merged = mergeProps(
    element.props as React.ComponentProps<"button">,
    props
  ) as Record<string, unknown>
  return (
    <BeTooltipTrigger asChild>
      {React.cloneElement(element, {
        ...merged,
        "data-slot": "tooltip-trigger",
        ref: props.ref ?? (element.props.ref as React.Ref<unknown>),
        children: children ?? element.props.children,
      } as Record<string, unknown>)}
    </BeTooltipTrigger>
  )
}

const LOGICAL_SIDE: Record<string, TooltipSide> = {
  "inline-start": "left",
  "inline-end": "right",
}

function TooltipContent({
  className,
  side = "top",
  sideOffset = 4,
  align = "center",
  hidden,
  children,
}: {
  className?: string
  side?: TooltipSide | "inline-start" | "inline-end"
  sideOffset?: number
  align?: TooltipAlign
  /** Keeps the tooltip from showing (e.g. sidebar labels while expanded). */
  hidden?: boolean
  children?: React.ReactNode
}) {
  return (
    <BeTooltipContent
      side={LOGICAL_SIDE[side] ?? (side as TooltipSide)}
      sideOffset={sideOffset}
      align={align}
      className={className}
    >
      {hidden ? null : children}
    </BeTooltipContent>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
