import * as React from "react"
import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border-0 bg-well px-2.5 py-1.5 text-sm text-foreground transition-shadow outline-none placeholder:text-ink-3 focus-visible:shadow-[0_0_0_2px_var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:shadow-[0_0_0_2px_color-mix(in_srgb,var(--destructive)_55%,transparent)]",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
