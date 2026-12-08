import { Switch as MotionSwitch } from "@/components/motion/switch"

type SwitchProps = {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  id?: string
  className?: string
  "aria-label"?: string
}

/* beUI switch behind the shadcn call signature. Sounds stay off. */
function Switch({
  checked = false,
  onCheckedChange,
  "aria-label": ariaLabel,
  ...props
}: SwitchProps) {
  return (
    <MotionSwitch
      checked={checked}
      onCheckedChange={(next) => onCheckedChange?.(next)}
      ariaLabel={ariaLabel}
      {...props}
    />
  )
}

export { Switch }
