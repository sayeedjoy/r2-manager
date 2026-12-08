import * as React from "react"
import { mergeRefs, useErrorShake } from "@/lib/hooks/use-error-shake"
import { cn } from "@/lib/utils"

function Textarea({
  className,
  ref,
  ...props
}: React.ComponentProps<"textarea">) {
  const invalid =
    props["aria-invalid"] === true || props["aria-invalid"] === "true"
  const shakeRef = useErrorShake<HTMLTextAreaElement>(invalid)
  const setRef = React.useMemo(() => mergeRefs(ref, shakeRef), [ref, shakeRef])
  return (
    <textarea
      ref={setRef}
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-2xl border border-input bg-background px-3.5 py-2 text-sm text-foreground transition-[border-color,box-shadow] duration-200 outline-none placeholder:text-muted-foreground hover:border-foreground/20 focus-visible:border-foreground/40 focus-visible:ring-2 focus-visible:ring-foreground/15 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
