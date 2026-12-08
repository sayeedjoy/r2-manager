import { useState, type ClipboardEvent, type KeyboardEvent } from "react"
import { Plus, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { parseMimeType } from "./settings-form"

/** Common picks, offered as one-click adds until they're in the list. */
const SUGGESTIONS = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "video/mp4",
  "text/plain",
]

/**
 * ADMIN-02: the allowed-upload-types list as removable chips. Enter, comma or a paste adds entries;
 * Backspace in the empty input removes the last one. Typed text is committed on blur; text that isn't a valid
 * type stays in the input and is reported through `onDraftInvalid`, so the form can refuse to save without it.
 */
export function MimeTypeInput({
  id,
  value,
  onChange,
  onDraftInvalid,
  describedBy,
  invalid,
}: {
  id: string
  value: string[]
  onChange: (next: string[]) => void
  onDraftInvalid?: (invalid: boolean) => void
  describedBy?: string
  invalid?: boolean
}) {
  const [draft, setDraft] = useState("")
  const [entryError, setEntryErrorState] = useState<string | null>(null)
  const errorId = `${id}-entry-error`

  function setEntryError(message: string | null) {
    setEntryErrorState(message)
    onDraftInvalid?.(message !== null)
  }

  /** Adds every entry in `text`; keeps the text and reports the first bad one. */
  function commit(text: string): boolean {
    const parts = text.split(/[\s,]+/).filter(Boolean)
    if (parts.length === 0) return true
    const next = [...value]
    for (const part of parts) {
      const parsed = parseMimeType(part)
      if (parsed.error !== undefined) {
        setEntryError(`${part}: ${parsed.error}`)
        if (next.length !== value.length) onChange(next)
        setDraft(part)
        return false
      }
      if (!next.includes(parsed.value)) next.push(parsed.value)
    }
    if (next.length !== value.length) onChange(next)
    setDraft("")
    setEntryError(null)
    return true
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      // Enter would otherwise submit the whole settings form.
      event.preventDefault()
      commit(draft)
    } else if (event.key === "Backspace" && draft === "" && value.length) {
      onChange(value.slice(0, -1))
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text")
    if (!/[\s,]/.test(text.trim())) return
    event.preventDefault()
    commit(draft + text)
  }

  const suggestions = SUGGESTIONS.filter((type) => !value.includes(type))
  const showError = invalid || !!entryError

  return (
    <div className="flex flex-col gap-2.5">
      {/* The whole well focuses the input, like a single field. */}
      <div
        onClick={(event) => {
          if (event.target === event.currentTarget)
            document.getElementById(id)?.focus()
        }}
        className={cn(
          "flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-2xl border border-input bg-background p-1.5 transition-[border-color,box-shadow] duration-200 hover:border-foreground/20 has-[input:focus-visible]:border-foreground/40 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-foreground/15",
          showError &&
            "border-destructive ring-2 ring-destructive/25 hover:border-destructive"
        )}
      >
        {value.length > 0 && (
          <ul aria-label="Allowed types" className="contents">
            {value.map((type) => (
              <li
                key={type}
                className="inline-flex h-7 items-center gap-0.5 rounded-full bg-muted pr-0.5 pl-2.5 font-mono text-xs text-foreground"
              >
                {type}
                <button
                  type="button"
                  aria-label={`Remove ${type}`}
                  onClick={() => onChange(value.filter((t) => t !== type))}
                  className="grid size-6 place-items-center rounded-full text-muted-foreground transition-colors duration-150 outline-none hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground active:scale-[0.97] pointer-coarse:size-8"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          id={id}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            if (entryError) setEntryError(null)
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={() => commit(draft)}
          placeholder={value.length ? "Add another" : "Any type is allowed"}
          aria-invalid={showError || undefined}
          aria-describedby={
            [entryError ? errorId : null, describedBy]
              .filter(Boolean)
              .join(" ") || undefined
          }
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          className="h-7 min-w-40 flex-1 bg-transparent px-2 font-mono text-sm outline-none placeholder:font-sans placeholder:text-muted-foreground"
        />
      </div>
      {entryError && (
        <p id={errorId} role="alert" className="text-sm text-danger-text">
          {entryError}
        </p>
      )}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">Quick add</span>
          {suggestions.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onChange([...value, type])}
              className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-border-strong px-2 font-mono text-xs text-muted-foreground transition-colors duration-150 outline-none hover:border-foreground/30 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground active:scale-[0.97] pointer-coarse:h-8"
            >
              <Plus className="size-3" aria-hidden />
              {type}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
