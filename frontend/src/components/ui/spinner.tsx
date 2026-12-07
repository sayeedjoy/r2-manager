import { cn } from "@/lib/utils"

/** DESIGN.md §8: a 1em ring, its top arc in full currentColor, turning in 700ms. */
function Spinner({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn(
        "inline-block size-4 shrink-0 animate-spin rounded-full border-[1.5px] border-current/20 border-t-current [animation-duration:700ms] motion-reduce:[animation-duration:2.4s]",
        className
      )}
      {...props}
    />
  )
}

export { Spinner }
