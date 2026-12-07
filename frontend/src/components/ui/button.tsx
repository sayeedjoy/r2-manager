import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { ComponentProps } from "react"
import {
  Button as MotionButton,
  type ButtonVariant as MotionButtonVariant,
} from "@/components/motion/button/base"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// beUI: every button is a pill. 32px by default (the app is dense), 40px at lg; 14px medium text.
// One primary per region (flat near-black, near-white in dark); hover changes colour only; press scales to 0.97.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-transparent text-sm font-medium whitespace-nowrap transition-[scale,background-color,color,border-color,opacity] duration-150 ease-out outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground focus-visible:outline-solid disabled:pointer-events-none disabled:opacity-50 aria-invalid:outline-2 aria-invalid:outline-destructive aria-invalid:outline-solid pointer-coarse:min-h-10 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // The emphasis: primary fill, near-black (it flips to near-white in dark mode).
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        // Kept for existing call sites; beUI has no blue, so it is the primary fill too.
        brand: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline:
          "border-border-strong bg-transparent text-foreground hover:bg-accent aria-expanded:bg-accent",
        secondary:
          "border-border bg-card text-foreground hover:border-border-strong aria-expanded:border-border-strong",
        ghost:
          "text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground",
        // Status colour is a tint, never a solid fill: rose text on a 10% wash.
        destructive:
          "bg-destructive/10 text-danger-text hover:bg-destructive/15",
        link: "h-auto! rounded-none px-0! text-foreground underline decoration-border-strong underline-offset-3 hover:decoration-current active:scale-100",
      },
      size: {
        default:
          "h-8 px-3.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        // In-row actions inside 32px rows only.
        xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1 px-3 text-xs has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-8 pointer-coarse:min-w-10",
        "icon-xs":
          "size-6 pointer-coarse:min-w-10 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm":
          "size-7 pointer-coarse:min-w-10 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-10 pointer-coarse:min-w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

// beUI's motion button underneath: the spring press, ripple and sound hooks come from
// components/motion/button/base. Buttons that render as another element (render={<Link />}, menu
// and tooltip triggers passing their own element) stay on base-ui's primitive with a CSS press.
const MOTION_VARIANT: Record<
  NonNullable<VariantProps<typeof buttonVariants>["variant"]>,
  MotionButtonVariant
> = {
  default: "primary",
  brand: "primary",
  outline: "outline",
  secondary: "secondary",
  ghost: "ghost",
  destructive: "secondary",
  link: "ghost",
}

type ButtonProps = ButtonPrimitive.Props & VariantProps<typeof buttonVariants>

function Button({
  className,
  variant = "default",
  size = "default",
  render,
  nativeButton,
  focusableWhenDisabled,
  ...props
}: ButtonProps) {
  const classes = buttonVariants({ variant, size, className })
  if (render || nativeButton === false || focusableWhenDisabled) {
    return (
      <ButtonPrimitive
        data-slot="button"
        data-variant={variant}
        render={render}
        nativeButton={nativeButton}
        focusableWhenDisabled={focusableWhenDisabled}
        className={cn(
          classes,
          variant !== "link" &&
            "transition-[scale,background-color,color,border-color,opacity] active:not-aria-[haspopup]:scale-[0.97]"
        )}
        {...props}
      />
    )
  }
  return (
    <MotionButton
      data-slot="button"
      data-variant={variant}
      variant={MOTION_VARIANT[variant ?? "default"]}
      // The link variant reads as text, so it doesn't press.
      pressScale={variant === "link" ? 1 : 0.97}
      className={classes}
      {...(props as Omit<ComponentProps<typeof MotionButton>, "variant">)}
    />
  )
}

export { Button, buttonVariants }
