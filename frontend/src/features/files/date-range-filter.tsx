import { lazy, Suspense, useState } from "react"
import { format, isSameDay, isSameYear, parseISO } from "date-fns"
import { CalendarRange, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { PageLoading } from "@/components/page-loading"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import {
  DATE_PRESETS,
  isDateRangeActive,
  presetRange,
  type DatePreset,
  type DateRange,
} from "./listing-filters"

interface DateRangeFilterProps {
  value: DateRange
  onChange: (next: DateRange) => void
}

// R2 stamps objects when they're written, and R2 itself dates from 2022, so earlier years only pad the dropdown.
const FIRST_DAY = "2020-01-01"

// R1.1: the date picker is only needed once the popover opens.
const DateRangePicker = lazy(() => import("./date-range-calendar"))

/** The picker speaks local calendar days as YYYY-MM-DD. */
const toDay = (date: Date) => format(date, "yyyy-MM-dd")

function matchingPreset(range: DateRange): DatePreset | undefined {
  const { from, to } = range
  if (!from || !to) return undefined
  return DATE_PRESETS.find(({ value }) => {
    const preset = presetRange(value)
    return isSameDay(preset.from!, from) && isSameDay(preset.to!, to)
  })?.value
}

function formatDay(date: Date, other?: Date): string {
  return format(
    date,
    other && isSameYear(date, other) && isSameYear(date, new Date())
      ? "MMM d"
      : "MMM d, yyyy"
  )
}

/** The trigger's text: the preset's name when the range is one, otherwise the dates themselves. */
function describeDateRange(range: DateRange): string {
  const preset = matchingPreset(range)
  if (preset) return DATE_PRESETS.find((p) => p.value === preset)!.label
  const { from, to } = range
  if (from && to)
    return isSameDay(from, to)
      ? formatDay(from)
      : `${formatDay(from, to)} – ${formatDay(to, from)}`
  if (from) return `Since ${formatDay(from)}`
  if (to) return `Until ${formatDay(to)}`
  return "Any date"
}

/** FILE-02: narrows the listing to files modified within a range of days, from a preset or picked on a calendar. */
export function DateRangeFilter({ value, onChange }: DateRangeFilterProps) {
  const active = isDateRangeActive(value)
  const preset = matchingPreset(value)
  // The picker only takes a starting month, so a preset remounts it to show the month the range ends in.
  const [calendarKey, setCalendarKey] = useState(0)

  function applyPreset(next: DatePreset) {
    onChange(presetRange(next))
    setCalendarKey((key) => key + 1)
  }

  return (
    <Popover>
      {/* The trigger stays mounted in one place while the clear button comes and goes beside it. Moving it into a
          group on the first pick would remount it and leave the open popover anchored to nothing, at the corner. */}
      <ButtonGroup>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              aria-label={
                active
                  ? `Modified: ${describeDateRange(value)}`
                  : "Filter by date modified"
              }
              // Square on phones: 32px, or 40px where touch makes every control at least 40px tall.
              className={cn(
                !active && "max-sm:w-8 max-sm:px-0! pointer-coarse:max-sm:w-10"
              )}
            />
          }
        >
          <CalendarRange data-icon="inline-start" />
          <span
            className={cn(
              "max-w-44 truncate max-sm:max-w-28",
              // Phones show just the calendar icon until a range is picked; the trigger's aria-label still names it.
              !active && "text-muted-foreground max-sm:sr-only"
            )}
          >
            {active ? describeDateRange(value) : "Modified"}
          </span>
        </PopoverTrigger>
        {active && (
          <Button
            variant="outline"
            size="icon"
            aria-label="Clear date filter"
            onClick={() => onChange({})}
          >
            <X />
          </Button>
        )}
      </ButtonGroup>
      {/* On a phone the presets and calendar can be taller than the space left, so the popover scrolls. */}
      <PopoverContent
        align="end"
        className="max-h-(--available-height) w-auto gap-0 overflow-y-auto p-0"
      >
        <div className="flex flex-col sm:flex-row">
          <ToggleGroup
            orientation="vertical"
            spacing={1}
            size="sm"
            aria-label="Date presets"
            className="w-full p-2 sm:w-36"
            value={preset ? [preset] : []}
            // Pressing the active preset again would un-press it. It still describes the range, so ignore that.
            onValueChange={(values) =>
              values[0] && applyPreset(values[0] as DatePreset)
            }
          >
            {DATE_PRESETS.map((p) => (
              <ToggleGroupItem
                key={p.value}
                value={p.value}
                className="justify-start"
              >
                {p.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Separator orientation="vertical" className="hidden sm:block" />
          <Separator className="sm:hidden" />
          {/* The fallback holds roughly the calendar's footprint, so the popover doesn't jump when it arrives. */}
          <Suspense
            fallback={<PageLoading className="min-h-[18rem] min-w-[16.5rem]" />}
          >
            <DateRangePicker
              key={calendarKey}
              label="Date modified"
              value={
                value.from
                  ? {
                      from: toDay(value.from),
                      to: value.to ? toDay(value.to) : undefined,
                    }
                  : null
              }
              onValueChange={(range) =>
                onChange(
                  range
                    ? {
                        from: parseISO(range.from),
                        to: range.to ? parseISO(range.to) : undefined,
                      }
                    : {}
                )
              }
              defaultMonth={toDay(value.to ?? value.from ?? new Date())}
              min={FIRST_DAY}
              max={toDay(new Date())}
            />
          </Suspense>
        </div>
        <Separator />
        <div className="flex items-center justify-between gap-3 p-2 pl-3">
          <p className="text-xs text-muted-foreground">
            Files only. Folders have no date.
          </p>
          <Button
            variant="ghost"
            size="sm"
            disabled={!active}
            onClick={() => onChange({})}
          >
            Clear
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
