import { Checkbox as MotionCheckbox } from "@/components/motion/checkbox"

type CheckboxProps = {
  checked?: boolean
  indeterminate?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  id?: string
  className?: string
  "aria-label"?: string
  "aria-describedby"?: string
}

/* beUI checkbox behind the shadcn call signature. */
function Checkbox({
  checked = false,
  onCheckedChange,
  ...props
}: CheckboxProps) {
  return (
    <MotionCheckbox
      checked={checked}
      onCheckedChange={(next) => onCheckedChange?.(next)}
      {...props}
    />
  )
}

export { Checkbox }
