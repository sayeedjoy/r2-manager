import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "animate-shimmer rounded-[0.3em] bg-well bg-[linear-gradient(100deg,transparent_30%,color-mix(in_srgb,var(--raised)_55%,transparent)_50%,transparent_70%)] bg-size-[250%_100%]",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
