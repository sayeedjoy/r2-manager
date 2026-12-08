import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { Pencil, Pipette } from "lucide-react"
import {
  BUCKET_COLORS,
  isCustomColor,
  parseCustomColor,
  type BucketColor,
  type CustomColor,
  type PresetColor,
} from "@r2-manager/shared"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { BUCKET_COLOR_SWATCH, PRESET_HEX } from "./bucket-appearance"

const colorLabel = (color: PresetColor) =>
  color.charAt(0).toUpperCase() + color.slice(1)

/**
 * The color choice in every appearance picker: nine preset swatches, then a custom color from the system picker or a
 * typed hex code. The presets are a nine-column grid that stretches to its container, so none wraps onto a second
 * line, and the selection ring is drawn inside each cell, so it never spills into the gap or over a neighbour. Arrow
 * keys move between presets, like any radio group.
 */
export function ColorSwatches({
  value,
  onChange,
  label = "Color",
  disabled,
  className,
}: {
  value: BucketColor
  onChange: (color: BucketColor) => void
  label?: string
  disabled?: boolean
  className?: string
}) {
  const groupRef = useRef<HTMLDivElement>(null)
  const presetIndex = (BUCKET_COLORS as readonly string[]).indexOf(value)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = BUCKET_COLORS.length - 1
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0
    const edge = event.key === "Home" ? 0 : event.key === "End" ? last : -1
    if (!step && edge < 0) return
    event.preventDefault()
    // From a custom color, the arrows start at either end of the presets.
    const index =
      edge >= 0
        ? edge
        : presetIndex < 0
          ? step > 0
            ? 0
            : last
          : (presetIndex + step + BUCKET_COLORS.length) % BUCKET_COLORS.length
    onChange(BUCKET_COLORS[index])
    groupRef.current
      ?.querySelectorAll<HTMLButtonElement>("[role=radio]")
      [index]?.focus()
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div
        ref={groupRef}
        role="radiogroup"
        aria-label={label}
        aria-disabled={disabled || undefined}
        onKeyDown={onKeyDown}
        className="grid grid-cols-9 gap-1"
      >
        {BUCKET_COLORS.map((color, i) => {
          const checked = value === color
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={colorLabel(color)}
              title={colorLabel(color)}
              // One stop in the tab order: the picked preset, or the first one while a custom color is on.
              tabIndex={checked || (presetIndex < 0 && i === 0) ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(color)}
              className={cn(
                "grid aspect-square w-full min-w-0 place-items-center rounded-full p-1 transition-shadow duration-150 outline-none ring-inset focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring focus-visible:outline-solid disabled:pointer-events-none disabled:opacity-50",
                checked
                  ? "ring-2 ring-foreground"
                  : "hover:ring-1 hover:ring-border-strong"
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-full rounded-full ring-1 ring-foreground/10 ring-inset",
                  BUCKET_COLOR_SWATCH[color]
                )}
              />
            </button>
          )
        })}
      </div>
      <CustomColorField value={value} onChange={onChange} disabled={disabled} />
    </div>
  )
}

/**
 * Any color, from the system color picker (the swatch) or as a hex code (the field). The picker reports every move
 * while it's open; only the color it closes on is saved, so dragging doesn't send a request per step. The field saves
 * on Enter or when it loses focus, and accepts "#abc", "aabbcc" and any case.
 */
function CustomColorField({
  value,
  onChange,
  disabled,
}: {
  value: BucketColor
  onChange: (color: BucketColor) => void
  disabled?: boolean
}) {
  const active = isCustomColor(value)
  const pickerRef = useRef<HTMLInputElement>(null)
  // The color under the system picker while it's open, before it's saved.
  const [draft, setDraft] = useState<CustomColor | null>(null)
  const [text, setText] = useState<string>(active ? value : "")
  // A new value (picked here, a preset, or someone else's change) resets the draft and the field.
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setDraft(null)
    setText(active ? value : "")
  }

  const commit = (next: CustomColor | null) => {
    if (next && next !== value) onChange(next)
  }

  // React's onChange on a color input is the `input` event (every move); the native `change` fires once, on close.
  useEffect(() => {
    const input = pickerRef.current
    if (!input) return
    const onClose = () => commit(parseCustomColor(input.value))
    input.addEventListener("change", onClose)
    return () => input.removeEventListener("change", onClose)
  })

  const shown = draft ?? (active ? value : null)
  const invalid = text.trim() !== "" && parseCustomColor(text) === null

  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-xs text-muted-foreground">Custom</span>
      <span
        className={cn(
          "relative grid size-7 shrink-0 place-items-center rounded-full p-1 transition-shadow duration-150 ring-inset has-focus-visible:outline-2 has-focus-visible:outline-ring has-focus-visible:outline-solid pointer-coarse:size-9",
          active
            ? "ring-2 ring-foreground"
            : "ring-1 ring-border hover:ring-border-strong",
          disabled && "opacity-50"
        )}
      >
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-full text-muted-foreground ring-1 ring-foreground/10 ring-inset [&_svg]:size-3"
          style={shown ? { backgroundColor: shown } : undefined}
        >
          {!shown && <Pipette />}
        </span>
        <input
          ref={pickerRef}
          type="color"
          aria-label="Pick a custom color"
          title="Pick a custom color"
          disabled={disabled}
          value={
            draft ??
            (active
              ? value
              : (PRESET_HEX[value as PresetColor] ?? PRESET_HEX.neutral))
          }
          onChange={(event) => setDraft(parseCustomColor(event.target.value))}
          className="absolute inset-0 size-full cursor-pointer rounded-full opacity-0 disabled:cursor-not-allowed"
        />
      </span>
      <Input
        aria-label="Custom color hex code"
        placeholder="#rrggbb"
        value={text}
        maxLength={8}
        spellCheck={false}
        autoComplete="off"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return
          event.preventDefault()
          commit(parseCustomColor(text))
        }}
        onBlur={() => {
          const next = parseCustomColor(text)
          if (next) commit(next)
          else setText(active ? value : "")
        }}
        className="h-7 w-24 px-3 font-mono text-xs pointer-coarse:h-9"
      />
    </div>
  )
}

/**
 * The round 44px icon tile that opens an appearance picker, with a pencil badge on hover, focus and touch. Use it as a
 * PopoverTrigger's `render`; it takes the trigger's children and replaces the page header's static icon tile.
 */
export function EditableIconTile({
  children,
  className,
  ...props
}: React.ComponentProps<"button"> & { children?: ReactNode }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "group/appearance relative grid size-11 shrink-0 place-items-center rounded-full bg-card ring-1 ring-border transition-colors duration-150 outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid [&_svg]:size-5",
        className
      )}
    >
      {children}
      <span
        aria-hidden
        className="absolute -right-0.5 -bottom-0.5 grid size-4.5 place-items-center rounded-full bg-background text-muted-foreground opacity-0 ring-1 ring-border transition-opacity duration-150 group-hover/appearance:opacity-100 group-focus-visible/appearance:opacity-100 pointer-coarse:opacity-100 [&_svg]:size-2.5!"
      >
        <Pencil />
      </span>
    </button>
  )
}
