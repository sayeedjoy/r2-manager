import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { mergeRefs, useErrorShake } from "@/lib/hooks/use-error-shake"
import { cn } from "@/lib/utils"

function Input({
  className,
  type,
  ref,
  ...props
}: React.ComponentProps<"input">) {
  const invalid =
    props["aria-invalid"] === true || props["aria-invalid"] === "true"
  const shakeRef = useErrorShake<HTMLInputElement>(invalid)
  const setRef = React.useMemo(() => mergeRefs(ref, shakeRef), [ref, shakeRef])
  return (
    <InputPrimitive
      ref={setRef}
      type={type}
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-full border border-input bg-background px-3.5 py-1 text-sm text-foreground transition-[border-color,box-shadow] duration-200 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground hover:border-foreground/20 focus-visible:border-foreground/40 focus-visible:ring-2 focus-visible:ring-foreground/15 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25 pointer-coarse:h-11",
        className
      )}
      {...props}
    />
  )
}

export { Input }
