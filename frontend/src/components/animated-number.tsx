import { lazy, Suspense, type ComponentProps } from "react"
import type { Format } from "@number-flow/react"

// R1.1: NumberFlow loads on demand. Until it arrives (and for the first render after) the plain,
// formatted number shows in the same spot, so nothing shifts.
const NumberFlow = lazy(() => import("@number-flow/react"))

type AnimatedNumberProps = {
  value: number
  format?: Format
  suffix?: string
  className?: string
} & Pick<ComponentProps<"span">, "aria-hidden">

/** A number whose digits roll when it changes (counts, percentages). Respects reduced motion. */
export function AnimatedNumber({
  value,
  format,
  suffix,
  className,
  ...rest
}: AnimatedNumberProps) {
  const plain = `${new Intl.NumberFormat(undefined, format).format(value)}${suffix ?? ""}`
  return (
    <Suspense
      fallback={
        <span className={className} {...rest}>
          {plain}
        </span>
      }
    >
      <NumberFlow
        value={value}
        format={format}
        suffix={suffix}
        className={className}
        willChange
        {...rest}
      />
    </Suspense>
  )
}
