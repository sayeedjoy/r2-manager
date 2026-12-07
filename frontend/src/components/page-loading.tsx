import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

/** Shown while a page loaded on demand fetches its code. Fills whatever space its parent gives it. */
export function PageLoading({ className }: { className?: string }) {
  return (
    <div
      className={cn("flex flex-1 items-center justify-center p-8", className)}
    >
      <Spinner className="size-6 text-muted-foreground" />
    </div>
  )
}
