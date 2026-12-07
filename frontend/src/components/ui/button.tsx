import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// DESIGN.md §8: 28px tall, 7px corners, 12px medium text. The call to action is a glossy key, the secondary is a
// white raised button, and every button presses in slightly. On touch screens they grow to 40px.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border-0 text-sm leading-[18px] font-medium tracking-control whitespace-nowrap transition-[scale,background-color,color,box-shadow,opacity] outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid active:not-aria-[haspopup]:scale-[0.97] disabled:pointer-events-none disabled:opacity-60 aria-invalid:outline-2 aria-invalid:outline-destructive aria-invalid:outline-solid pointer-coarse:min-h-10 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        // The call to action: glossy near-black (it flips to a light key in dark mode).
        default: "gloss-ink",
        // The one blue thing on a screen.
        brand: "gloss-brand",
        // The white raised button that sits beside a primary one.
        outline:
          "bg-raised text-foreground shadow-raised hover:bg-surface aria-expanded:bg-well",
        secondary:
          "bg-raised text-foreground shadow-raised hover:bg-surface aria-expanded:bg-well",
        ghost:
          "text-ink-2 hover:bg-foreground/5 hover:text-foreground aria-expanded:bg-foreground/5 aria-expanded:text-foreground",
        // Status colours are never fills: destructive is a white button with red text.
        destructive:
          "bg-raised text-destructive shadow-raised hover:bg-surface",
        link: "h-auto! px-0! text-foreground underline decoration-edge underline-offset-3 hover:decoration-current active:scale-100",
      },
      size: {
        default:
          "h-7 px-[11px] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-md px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-[26px] gap-1 px-2.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
        lg: "h-8 px-[13px] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        icon: "size-7 pointer-coarse:min-w-10",
        "icon-xs":
          "size-6 rounded-md in-data-[slot=button-group]:rounded-lg pointer-coarse:min-w-10 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-[26px] pointer-coarse:min-w-10",
        "icon-lg": "size-8 pointer-coarse:min-w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
