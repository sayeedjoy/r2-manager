import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-[18px] w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full px-[7px] text-xs leading-[14px] font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-raised text-ink-2 shadow-raised",
        secondary: "bg-well text-ink-2",
        destructive: "bg-raised text-destructive shadow-raised",
        success:
          "bg-green-tint text-green-ink shadow-[0_0_0_1px_color-mix(in_srgb,var(--green-ink)_14%,transparent)]",
        outline: "text-ink-2 shadow-[0_0_0_1px_var(--border)]",
        ghost: "text-ink-2 hover:bg-foreground/5",
        link: "text-foreground underline decoration-edge underline-offset-3",
        // The one blue chip, for something new or chosen.
        brand:
          "bg-brand-tint text-brand-ink shadow-[0_0_0_1px_color-mix(in_srgb,var(--brand-ink)_14%,transparent)]",
        // A tiny tag after a label ("New", "Pro").
        tag: "h-4 rounded-sm bg-brand-tint px-[5px] text-[10px] leading-4 tracking-normal text-brand-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
