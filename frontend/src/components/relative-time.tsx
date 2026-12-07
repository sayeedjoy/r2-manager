import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { formatDateTime, formatRelativeDate } from "@/lib/format"
import { cn } from "@/lib/utils"

interface RelativeTimeProps {
  /** ISO 8601 timestamp. */
  value: string
  /** Text before the relative time, e.g. "expires" gives "expires in 3 days". */
  prefix?: string
  className?: string
}

/** "2 hours ago", with the exact local time and GMT offset in a tooltip. */
export function RelativeTime({ value, prefix, className }: RelativeTimeProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <time
            dateTime={value}
            className={cn(
              "cursor-default underline decoration-muted-foreground/40 decoration-dotted underline-offset-4",
              className
            )}
          />
        }
      >
        {prefix && `${prefix} `}
        {formatRelativeDate(value)}
      </TooltipTrigger>
      <TooltipContent>
        <span className="font-medium tabular-nums">
          {formatDateTime(value)}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}
