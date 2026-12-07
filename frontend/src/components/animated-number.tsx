import type { ComponentProps } from "react"

import { NumberTicker } from "@/components/motion/number-ticker"

type AnimatedNumberProps = {
  value: number
  format?: Intl.NumberFormatOptions
  suffix?: string
  className?: string
} & Pick<ComponentProps<"span">, "aria-hidden">

/** A number whose digits roll when it changes (counts, percentages): beUI's
 *  number ticker. Respects reduced motion. */
export function AnimatedNumber({
  value,
  format,
  suffix,
  className,
  "aria-hidden": ariaHidden,
}: AnimatedNumberProps) {
  const formatter = new Intl.NumberFormat(undefined, format)
  const ticker = (
    <NumberTicker
      value={value}
      decimals={format?.maximumFractionDigits ?? 0}
      format={(n) => formatter.format(n)}
      suffix={suffix}
      startOnView={false}
      duration={0.6}
      className={className}
    />
  )
  return ariaHidden ? <span aria-hidden={ariaHidden}>{ticker}</span> : ticker
}
