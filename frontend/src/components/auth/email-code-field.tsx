import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

export function EmailCodeField({
  id,
  value,
  onChange,
  send,
  disabled,
  sendDisabled,
}: {
  id: string
  value: string
  onChange: (code: string) => void
  send: () => Promise<{ resendAfterSeconds: number }>
  disabled?: boolean
  sendDisabled?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown === 0) return
    const timer = window.setTimeout(
      () => setCooldown((seconds) => seconds - 1),
      1000
    )
    return () => window.clearTimeout(timer)
  }, [cooldown])

  async function handleSend() {
    setBusy(true)
    setError(null)
    try {
      const result = await send()
      setSent(true)
      setCooldown(result.resendAfterSeconds)
      onChange("")
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Couldn't send an email code"
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Field>
      <FieldLabel htmlFor={id}>Email code</FieldLabel>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={id}
          value={value}
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, "").slice(0, 8))
          }
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="8-digit code"
          disabled={disabled || busy}
          aria-describedby={sent || error ? `${id}-status` : undefined}
          className="min-w-28 flex-1 font-mono"
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled || sendDisabled || busy || cooldown > 0}
          onClick={() => void handleSend()}
        >
          {busy && <Spinner data-icon="inline-start" />}
          {cooldown
            ? `Resend in ${cooldown}s`
            : sent
              ? "Resend code"
              : "Send code"}
        </Button>
      </div>
      {error ? (
        <FieldDescription
          id={`${id}-status`}
          role="alert"
          className="text-danger-text"
        >
          {error}
        </FieldDescription>
      ) : sent ? (
        <FieldDescription id={`${id}-status`} role="status">
          Code sent to your account email. It expires in 5 minutes.
        </FieldDescription>
      ) : null}
    </Field>
  )
}
