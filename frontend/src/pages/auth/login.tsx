import { useRef, useState, type FormEvent } from "react"
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom"
import { useQueryClient } from "@tanstack/react-query"
import { CircleAlert, CircleCheck, FlaskConical } from "lucide-react"
import {
  usesPasswordLogin,
  type AuthStatus,
  type LoginResponse,
  type LoginVerifyRequest,
  type TwoFactorMethod,
} from "@r2-manager/shared"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { OTPInput } from "@/components/motion/otp-input"
import { Spinner } from "@/components/ui/spinner"
import { AuthLayout } from "@/components/auth/auth-layout"
import { PasswordInput } from "@/components/auth/password-input"
import { EmailCodeField } from "@/components/auth/email-code-field"
import { useAuthStatus } from "@/hooks/use-auth-status"
import { api } from "@/lib/api"
import { safeNextPath } from "@/lib/sign-out"

/** AUTH-02: email + password sign-in, then a 2FA code for accounts that have it on. */
export function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data: status, isLoading } = useAuthStatus()
  const [mfa, setMfa] = useState<LoginResponse | null>(null)
  const next = safeNextPath(params.get("next"))

  if (isLoading) return null
  if (status?.setupRequired) return <Navigate to="/setup" replace />
  if (status && !usesPasswordLogin(status.authMode))
    return <Navigate to="/" replace />

  // Drop everything cached while signed out (notably the failed /me) so the app starts fresh.
  const finish = () => {
    qc.clear()
    navigate(next, { replace: true })
  }

  if (mfa) {
    return (
      <MfaStep
        challenge={mfa}
        onDone={finish}
        onRestart={() =>
          void api
            .logout()
            .catch(() => {})
            .finally(() => setMfa(null))
        }
      />
    )
  }

  return (
    <AuthLayout
      title="Sign in"
      description={
        status?.demoLogin
          ? "This is a read-only demo. Sign in with the demo account below."
          : "Use the email and password for your R2 Manager account."
      }
    >
      <PasswordStep
        signedOut={params.has("signedOut")}
        resetAvailable={!!status?.passwordResetAvailable}
        demoLogin={status?.demoLogin}
        onMfaRequired={setMfa}
        onDone={finish}
      />
    </AuthLayout>
  )
}

function PasswordStep({
  signedOut,
  resetAvailable,
  demoLogin,
  onMfaRequired,
  onDone,
}: {
  signedOut: boolean
  resetAvailable: boolean
  /** DEMO_MODE: the public demo account, shown above the form and filled in to start with. */
  demoLogin?: AuthStatus["demoLogin"]
  onMfaRequired: (challenge: LoginResponse) => void
  onDone: () => void
}) {
  const [email, setEmail] = useState(demoLogin?.email ?? "")
  const [password, setPassword] = useState(demoLogin?.password ?? "")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const result = await api.login(email.trim(), password)
      if (result.mfaRequired) onMfaRequired(result)
      else onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign in")
      setPassword(demoLogin?.password ?? "")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <FieldGroup>
        {signedOut && !error && (
          <Alert>
            <CircleCheck />
            <AlertDescription>You're signed out.</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {demoLogin && (
          <Alert>
            <FlaskConical />
            <AlertTitle>Demo account</AlertTitle>
            <AlertDescription>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3">
                <dt>Email</dt>
                <dd className="break-all text-foreground select-all">
                  {demoLogin.email}
                </dd>
                <dt>Password</dt>
                <dd className="break-all text-foreground select-all">
                  {demoLogin.password}
                </dd>
              </dl>
            </AlertDescription>
          </Alert>
        )}
        <Field>
          <FieldLabel htmlFor="login-email">Email</FieldLabel>
          <Input
            id="login-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
          />
        </Field>
        <Field>
          <div className="flex items-center">
            <FieldLabel htmlFor="login-password">Password</FieldLabel>
            {resetAvailable && (
              <Link
                to="/forgot-password"
                className="ml-auto text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {!resetAvailable && !demoLogin && (
            <FieldDescription>
              Forgot it? Ask an administrator to reset it for you.
            </FieldDescription>
          )}
        </Field>
        <Button type="submit" disabled={busy || !email.trim() || !password}>
          {busy && <Spinner data-icon="inline-start" />}
          Sign in
        </Button>
      </FieldGroup>
    </form>
  )
}

function MfaStep({
  challenge,
  onDone,
  onRestart,
}: {
  challenge: LoginResponse
  onDone: () => void
  onRestart: () => void
}) {
  const methods: (TwoFactorMethod | "recovery")[] = [
    ...(challenge.methods ?? ["totp"]),
  ]
  if (challenge.recoveryAvailable !== false) methods.push("recovery")
  const [mode, setMode] = useState<TwoFactorMethod | "recovery">(
    methods[0] ?? "totp"
  )
  const [code, setCode] = useState("")
  const [emailCode, setEmailCode] = useState("")
  const [recoveryCode, setRecoveryCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const labels = {
    totp: "Authenticator app",
    email: "Email code",
    recovery: "Recovery code",
  }
  const ready =
    mode === "totp"
      ? code.length === 6
      : mode === "email"
        ? emailCode.length === 8
        : !!recoveryCode.trim()

  async function submit(body: LoginVerifyRequest) {
    if (submitting.current) return
    submitting.current = true
    setError(null)
    setBusy(true)
    try {
      await api.verifyLogin(body)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't verify the code")
      setCode("")
      setEmailCode("")
    } finally {
      setBusy(false)
      submitting.current = false
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!ready) return
    void submit(
      mode === "totp"
        ? { code }
        : mode === "email"
          ? { emailCode }
          : { recoveryCode: recoveryCode.trim() }
    )
  }

  return (
    <AuthLayout
      title="Two-factor authentication"
      description={
        mode === "totp"
          ? "Enter the 6-digit code from your authenticator app."
          : mode === "email"
            ? "Request an 8-digit code at your account email address."
            : "Enter one of your saved recovery codes. Each works once."
      }
      footer={
        <button
          type="button"
          className="underline-offset-4 hover:text-foreground hover:underline"
          onClick={onRestart}
        >
          Sign in as someone else
        </button>
      }
    >
      <form onSubmit={handleSubmit}>
        <FieldGroup>
          {error && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {methods.length > 1 && (
            <div
              role="group"
              aria-label="Verification method"
              className="flex flex-wrap gap-2"
            >
              {methods.map((method) => (
                <Button
                  key={method}
                  type="button"
                  size="sm"
                  variant={mode === method ? "secondary" : "outline"}
                  aria-pressed={mode === method}
                  disabled={busy}
                  onClick={() => {
                    setMode(method)
                    setError(null)
                  }}
                >
                  {labels[method]}
                </Button>
              ))}
            </div>
          )}
          {mode === "totp" ? (
            <Field className="items-center">
              <FieldLabel htmlFor="mfa-code" className="sr-only">
                Authentication code
              </FieldLabel>
              <OTPInput
                id="mfa-code"
                length={6}
                value={code}
                onChange={setCode}
                // Submitting as soon as the sixth digit lands saves a click; the button still works too.
                onComplete={(value) => void submit({ code: value })}
                status={error ? "error" : "idle"}
                disabled={busy}
                autoFocus
                aria-label="Authentication code"
              />
            </Field>
          ) : mode === "email" ? (
            <EmailCodeField
              id="mfa-email-code"
              value={emailCode}
              onChange={setEmailCode}
              send={api.sendLoginEmailCode}
              disabled={busy}
            />
          ) : (
            <Field>
              <FieldLabel htmlFor="mfa-recovery">Recovery code</FieldLabel>
              <Input
                id="mfa-recovery"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="XXXXX-XXXXX"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="font-mono"
                autoFocus
              />
            </Field>
          )}
          <Button type="submit" disabled={busy || !ready}>
            {busy && <Spinner data-icon="inline-start" />}
            Verify
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
