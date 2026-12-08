import {
  DateRangePicker,
  DateRangePickerCalendar,
  DateRangePickerGrid,
  DateRangePickerHeader,
  type DateRangePickerProps,
} from "@/components/motion/date-range-picker"

/**
 * FILE-02: the beUI range calendar without its own summary and footer. The filter popover already has a
 * footer with its note and Clear button. Loaded on demand by date-range-filter.tsx.
 */
export default function DateRangeCalendar(
  props: Omit<DateRangePickerProps, "children">
) {
  return (
    <DateRangePicker {...props}>
      <DateRangePickerCalendar className="rounded-none border-0 bg-transparent p-2">
        <DateRangePickerHeader />
        <DateRangePickerGrid />
      </DateRangePickerCalendar>
    </DateRangePicker>
  )
}
