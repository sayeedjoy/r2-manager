import { Loader } from "@/components/motion/loader"
import { cn } from "@/lib/utils"

/** Tailwind's spacing unit, for turning a `size-*` class into the pixel size the loader draws at. */
const SPACING_PX = 4

function pixelSize(className: string | undefined) {
  const match = className?.match(/(?:^|\s)size-(\d+(?:\.\d+)?)(?:\s|$)/)
  return match ? Number(match[1]) * SPACING_PX : 16
}

/**
 * beUI's spinner loader (components/motion/loader) at icon size. It takes the current text colour, so it reads
 * right inside a primary button. Keeps the span wrapper: buttons read `data-icon` off it for their padding.
 */
function Spinner({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="spinner"
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        className
      )}
      {...props}
    >
      <Loader
        variant="spinner"
        size={pixelSize(className)}
        speed={0.7}
        className="text-current"
      />
    </span>
  )
}

export { Spinner }
