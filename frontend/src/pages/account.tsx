import { useState, type FormEvent } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Download,
  Mail,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
} from "lucide-react"
import { usesPasswordLogin } from "@r2-manager/shared"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { OTPInput } from "@/components/motion/otp-input"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { CopyButton as BeCopyButton } from "@/components/motion/copy-button"
import { AnimatedQrCode } from "@/components/motion/qr-code"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { PageHeader } from "@/components/layout/page-header"
import { NewPasswordFields } from "@/components/auth/new-password-fields"
import { validateNewPassword } from "@/lib/password"
import { PasswordInput } from "@/components/auth/password-input"
import { EmailCodeField } from "@/components/auth/email-code-field"
import { Input } from "@/components/ui/input"
import { SessionsCard } from "@/components/auth/sessions-card"
import { toast } from "@/components/toaster"
import { useMe } from "@/hooks/use-me"
import { api, type Me } from "@/lib/api"
import { notifyError } from "@/lib/notify"

/** The signed-in user's own sign-in settings: password, two-factor authentication and active sessions. */
export function AccountPage() {
  const { data: me } = useMe()
  if (!me) return null
  const passwordLogin = usesPasswordLogin(me.authMode)

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <PageHeader
        title="Account and security"
        description={`Signed in as ${me.identity}`}
      />
      {!passwordLogin && (
        <Alert>
          <ShieldCheck />
          <AlertTitle>Sign-in is managed by Cloudflare Access</AlertTitle>
          <AlertDescription>
            Your password and two-factor settings live with your identity
            provider, not here.
          </AlertDescription>
        </Alert>
      )}
      {passwordLogin && (
        <>
          <ChangePasswordCard />
          <TwoFactorCard me={me} />
          <SessionsCard authMode={me.authMode} demo={me.demo} />
        </>
      )}
    </div>
  )
}

function ChangePasswordCard() {
  const [current, setCurrent] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [showErrors, setShowErrors] = useState(false)
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()

  const errors = validateNewPassword(password, confirm)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!current || Object.keys(errors).length > 0) {
      setShowErrors(true)
      return
    }
    setBusy(true)
    try {
      await api.changePassword(current, password)
      toast.add({
        status: "success",
        title: "Password changed",
        description: "Your other sessions were signed out.",
      })
      setCurrent("")
      setPassword("")
      setConfirm("")
      setShowErrors(false)
      void qc.invalidateQueries({ queryKey: ["account", "sessions"] })
    } catch (err) {
      notifyError("Couldn't change your password", err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>
          Changing it signs you out on every other device.
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit} noValidate className="contents">
        <CardContent>
          <FieldGroup className="max-w-sm">
            {/* Lets password managers file the new password under the right account. */}
            <input
              type="text"
              autoComplete="username"
              value=""
              readOnly
              hidden
            />
            <Field data-invalid={(showErrors && !current) || undefined}>
              <FieldLabel htmlFor="current-password">
                Current password
              </FieldLabel>
              <PasswordInput
                id="current-password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                aria-invalid={(showErrors && !current) || undefined}
              />
            </Field>
            <NewPasswordFields
              idPrefix="new"
              label="New password"
              password={password}
              confirm={confirm}
              onPasswordChange={setPassword}
              onConfirmChange={setConfirm}
              errors={showErrors ? errors : undefined}
            />
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" disabled={busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Change password
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}

function TwoFactorCard({ me }: { me: Me }) {
  const qc = useQueryClient()
  const [dialog, setDialog] = useState<
    "setup" | "disable" | "regenerate" | "email-enable" | "email-disable" | null
  >(null)
  const refreshMe = () => {
    void qc.invalidateQueries({ queryKey: ["me"] })
    void qc.invalidateQueries({ queryKey: ["account", "sessions"] })
  }
  const methods = me.twoFactorMethods ?? (me.twoFactorEnabled ? ["totp"] : [])
  const authenticatorOn = methods.includes("totp")
  const emailOn = methods.includes("email")
  const options = [
    {
      name: "Authenticator app",
      icon: Smartphone,
      enabled: authenticatorOn,
      description:
        emailOn && !me.emailTwoFactorAvailable && !authenticatorOn
          ? "Email delivery is required to confirm this change."
          : "Use a time-based code from your authenticator app.",
      available: !emailOn || !!me.emailTwoFactorAvailable,
      setup: "setup",
      disable: "disable",
    },
    {
      name: "Email verification",
      icon: Mail,
      enabled: emailOn,
      description: me.emailTwoFactorAvailable
        ? `Send a one-time code to ${me.identity}.`
        : "Email delivery is unavailable. Contact an administrator.",
      available: !!me.emailTwoFactorAvailable,
      setup: "email-enable",
      disable: "email-disable",
    },
  ] as const
  const lowOnCodes = me.twoFactorEnabled && me.recoveryCodesRemaining <= 3

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Two-factor authentication
          {me.twoFactorEnabled ? (
            <Badge>On</Badge>
          ) : (
            <Badge variant="outline">Off</Badge>
          )}
        </CardTitle>
        <CardDescription>
          Enable either method or both. At sign-in, use one enabled method after
          entering your password.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ItemGroup className="gap-2">
          {options.map(
            ({
              name,
              icon: Icon,
              enabled,
              description,
              available,
              setup,
              disable,
            }) => (
              <Item key={name} role="listitem" variant="outline">
                <ItemMedia variant="icon">
                  <Icon aria-hidden="true" />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="flex-wrap">
                    {name}{" "}
                    <Badge variant={enabled ? "secondary" : "outline"}>
                      {enabled ? "On" : "Off"}
                    </Badge>
                  </ItemTitle>
                  <ItemDescription>{description}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`${enabled ? "Turn off" : "Set up"} ${name.toLowerCase()}`}
                    disabled={!enabled && !available}
                    onClick={() => setDialog(enabled ? disable : setup)}
                  >
                    {enabled ? "Turn off" : "Set up"}
                  </Button>
                </ItemActions>
              </Item>
            )
          )}
          {me.twoFactorEnabled && (
            <Item role="listitem" variant="outline">
              <ItemContent>
                <ItemTitle>Recovery codes</ItemTitle>
                <ItemDescription>
                  {me.recoveryCodesRemaining} of 10 left. Each works once when
                  you can't use an enabled method.
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  variant={lowOnCodes ? "default" : "outline"}
                  size="sm"
                  onClick={() => setDialog("regenerate")}
                >
                  Get new codes
                </Button>
              </ItemActions>
            </Item>
          )}
        </ItemGroup>
      </CardContent>

      {dialog === "setup" && (
        <TotpSetupDialog
          account={me.identity}
          emailEnabled={emailOn}
          onClose={() => setDialog(null)}
          onEnabled={refreshMe}
        />
      )}
      {(dialog === "email-enable" || dialog === "email-disable") && (
        <EmailFactorDialog
          me={me}
          enable={dialog === "email-enable"}
          authenticatorOn={authenticatorOn}
          onClose={() => setDialog(null)}
          onChanged={refreshMe}
        />
      )}
      {dialog === "disable" && (
        <DisableTotpDialog
          onClose={() => setDialog(null)}
          onDisabled={refreshMe}
        />
      )}
      {dialog === "regenerate" && (
        <RegenerateCodesDialog
          onClose={() => setDialog(null)}
          onDone={refreshMe}
        />
      )}
    </Card>
  )
}

function CodeInput({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  invalid?: boolean
}) {
  return (
    <OTPInput
      id={id}
      length={6}
      value={value}
      onChange={onChange}
      status={invalid ? "error" : "idle"}
      aria-label="Authentication code"
    />
  )
}

function EmailFactorDialog({
  me,
  enable,
  authenticatorOn,
  onClose,
  onChanged,
}: {
  me: Me
  enable: boolean
  authenticatorOn: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const options: ("email" | "totp" | "recovery")[] = []
  if (me.emailTwoFactorAvailable) options.push("email")
  if (!enable && authenticatorOn) options.push("totp")
  if (!enable && me.recoveryCodesRemaining > 0) options.push("recovery")
  const [method, setMethod] = useState(options[0])
  const [password, setPassword] = useState("")
  const [authenticatorCode, setAuthenticatorCode] = useState("")
  const [emailCode, setEmailCode] = useState("")
  const [recoveryCode, setRecoveryCode] = useState("")
  const [codes, setCodes] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const needsAuthenticator = enable && authenticatorOn
  const ready =
    method === "email"
      ? emailCode.length === 8
      : !!password &&
        (method === "totp"
          ? authenticatorCode.length === 6
          : method === "recovery" && !!recoveryCode.trim())
  const labels = {
    email: "Email code",
    totp: "Authenticator app",
    recovery: "Recovery code",
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      if (enable) {
        const result = await api.enableEmailTwoFactor(emailCode)
        if (result.recoveryCodes.length) {
          setCodes(result.recoveryCodes)
          onChanged()
          return
        }
      } else {
        await api.disableEmailTwoFactor(
          method === "email"
            ? { emailCode }
            : method === "totp"
              ? { password, authenticatorCode }
              : { password, recoveryCode }
        )
      }
      toast.add({
        status: "success",
        title: enable
          ? "Email verification enabled"
          : "Email verification turned off",
      })
      onChanged()
      onClose()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn't update email verification"
      )
    } finally {
      setBusy(false)
    }
  }

  if (codes)
    return (
      <RecoveryCodesDialog
        codes={codes}
        account={me.identity}
        title="Email verification is on"
        onClose={onClose}
      />
    )

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle>
              {enable
                ? "Set up email verification"
                : "Turn off email verification?"}
            </DialogTitle>
            <DialogDescription>
              {enable
                ? `Confirm your password and a code sent to ${me.identity}.`
                : "Confirm your identity to remove email as a sign-in method."}
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            {options.length > 1 && (
              <div
                role="group"
                aria-label="Verification method"
                className="flex flex-wrap gap-2"
              >
                {options.map((option) => (
                  <Button
                    key={option}
                    type="button"
                    size="sm"
                    disabled={busy}
                    variant={option === method ? "secondary" : "outline"}
                    aria-pressed={option === method}
                    onClick={() => {
                      setMethod(option)
                      setError(null)
                    }}
                  >
                    {labels[option]}
                  </Button>
                ))}
              </div>
            )}
            {method ? (
              <Field>
                <FieldLabel htmlFor="email-factor-password">
                  Current password
                </FieldLabel>
                <PasswordInput
                  id="email-factor-password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={busy}
                />
              </Field>
            ) : (
              <p className="text-sm text-muted-foreground">
                No verification method is available. Contact an administrator.
              </p>
            )}
            {(needsAuthenticator || method === "totp") && (
              <Field>
                <FieldLabel htmlFor="email-factor-authenticator">
                  Authenticator code
                </FieldLabel>
                <CodeInput
                  id="email-factor-authenticator"
                  value={authenticatorCode}
                  onChange={setAuthenticatorCode}
                />
              </Field>
            )}
            {method === "email" && (
              <EmailCodeField
                id="account-email-code"
                value={emailCode}
                onChange={setEmailCode}
                disabled={busy}
                sendDisabled={
                  !password ||
                  (needsAuthenticator && authenticatorCode.length !== 6)
                }
                send={() =>
                  api.sendAccountEmailCode({
                    purpose: enable ? "enable" : "disable",
                    password,
                    authenticatorCode: needsAuthenticator
                      ? authenticatorCode
                      : undefined,
                  })
                }
              />
            )}
            {method === "recovery" && (
              <Field>
                <FieldLabel htmlFor="email-factor-recovery">
                  Recovery code
                </FieldLabel>
                <Input
                  id="email-factor-recovery"
                  value={recoveryCode}
                  onChange={(event) => setRecoveryCode(event.target.value)}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  disabled={busy}
                />
              </Field>
            )}
            {error && (
              <Alert variant="destructive">
                <TriangleAlert />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
          <DialogFooter>
            <DialogClose
              render={
                <Button type="button" variant="outline" disabled={busy} />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={busy || !ready}>
              {busy && <Spinner data-icon="inline-start" />}
              {enable
                ? "Turn on email verification"
                : "Turn off email verification"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Enrollment: scan the QR code, prove it works with one code, then save the recovery codes. */
function TotpSetupDialog({
  account,
  emailEnabled,
  onClose,
  onEnabled,
}: {
  account: string
  emailEnabled: boolean
  onClose: () => void
  onEnabled: () => void
}) {
  const setup = useQuery({
    queryKey: ["account", "totp-setup"],
    queryFn: api.startTotpSetup,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
  const [code, setCode] = useState("")
  const [password, setPassword] = useState("")
  const [emailCode, setEmailCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)

  async function handleVerify(event: FormEvent) {
    event.preventDefault()
    if (code.length !== 6 || (emailEnabled && emailCode.length !== 8)) return
    setBusy(true)
    setError(null)
    try {
      const res = await api.enableTotp(
        code,
        emailEnabled ? emailCode : undefined
      )
      onEnabled()
      if (res.recoveryCodes.length) setRecoveryCodes(res.recoveryCodes)
      else {
        toast.add({ status: "success", title: "Authenticator app enabled" })
        onClose()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code didn't work")
      setCode("")
    } finally {
      setBusy(false)
    }
  }

  if (recoveryCodes) {
    return (
      <RecoveryCodesDialog
        codes={recoveryCodes}
        account={account}
        title="Two-factor authentication is on"
        onClose={onClose}
      />
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <form onSubmit={handleVerify} className="contents">
          <DialogHeader>
            <DialogTitle>Set up two-factor authentication</DialogTitle>
            <DialogDescription>
              Scan this with your authenticator app, then enter the 6-digit code
              it shows.
            </DialogDescription>
          </DialogHeader>
          {setup.isLoading && (
            <Skeleton className="mx-auto size-48 rounded-lg" />
          )}
          {setup.error && (
            <Alert variant="destructive">
              <TriangleAlert />
              <AlertDescription>{setup.error.message}</AlertDescription>
            </Alert>
          )}
          {setup.data && (
            <FieldGroup>
              {/* White backing keeps the code scannable in dark mode. */}
              <div className="mx-auto overflow-hidden rounded-2xl shadow-hair">
                <AnimatedQrCode
                  value={setup.data.otpauthUrl}
                  shown
                  variant="scan"
                  size={200}
                  labels={{ label: "QR code for your authenticator app" }}
                />
              </div>
              <Field>
                <FieldLabel>Can't scan it? Enter this key instead</FieldLabel>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 rounded-md bg-muted px-2 py-1.5 font-mono text-xs break-all">
                    {setup.data.secret.replace(/(.{4})/g, "$1 ").trim()}
                  </code>
                  <CopyButton text={setup.data.secret} label="Copy key" />
                </div>
              </Field>
              <Field
                className="items-center"
                data-invalid={!!error || undefined}
              >
                <FieldLabel htmlFor="totp-setup-code" className="self-start">
                  Code from the app
                </FieldLabel>
                <CodeInput
                  id="totp-setup-code"
                  value={code}
                  onChange={setCode}
                  invalid={!!error}
                />
                {error && (
                  <FieldDescription className="self-start text-danger-text">
                    {error}
                  </FieldDescription>
                )}
              </Field>
              {emailEnabled && (
                <>
                  <Field>
                    <FieldLabel htmlFor="totp-setup-password">
                      Current password
                    </FieldLabel>
                    <PasswordInput
                      id="totp-setup-password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </Field>
                  <EmailCodeField
                    id="totp-setup-email"
                    value={emailCode}
                    onChange={setEmailCode}
                    disabled={busy}
                    sendDisabled={!password}
                    send={() =>
                      api.sendAccountEmailCode({
                        purpose: "authenticator",
                        password,
                      })
                    }
                  />
                </>
              )}
            </FieldGroup>
          )}
          <DialogFooter>
            <DialogClose
              render={
                <Button type="button" variant="outline" disabled={busy} />
              }
            >
              Cancel
            </DialogClose>
            <Button
              type="submit"
              disabled={
                busy ||
                !setup.data ||
                code.length !== 6 ||
                (emailEnabled && emailCode.length !== 8)
              }
            >
              {busy && <Spinner data-icon="inline-start" />}
              Turn on
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RecoveryCodesDialog({
  codes,
  account,
  title,
  onClose,
}: {
  codes: string[]
  account: string
  title: string
  onClose: () => void
}) {
  function download() {
    const text = `R2 Manager recovery codes for ${account}\nEach code works once.\n\n${codes.join("\n")}\n`
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "r2-manager-recovery-codes.txt"
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    // Closing only through the button, so the codes aren't dismissed by a stray click before they're saved.
    <Dialog open onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Save these recovery codes somewhere safe, like a password manager.
            Each code signs you in once if you can't use an enabled verification
            method. This is the only time they're shown.
          </DialogDescription>
        </DialogHeader>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg bg-muted p-4 font-mono text-sm tabular-nums">
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <div className="flex gap-2">
          <CopyButton text={codes.join("\n")} label="Copy" showLabel />
          <Button variant="outline" size="sm" onClick={download}>
            <Download data-icon="inline-start" />
            Download
          </Button>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>I've saved them</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DisableTotpDialog({
  onClose,
  onDisabled,
}: {
  onClose: () => void
  onDisabled: () => void
}) {
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await api.disableTotp(password, code)
      toast.add({
        status: "success",
        title: "Authenticator app turned off",
      })
      onDisabled()
      onClose()
    } catch (err) {
      notifyError("Couldn't turn off the authenticator app", err)
      setCode("")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} className="contents">
          <DialogHeader>
            <DialogTitle>Turn off the authenticator app?</DialogTitle>
            <DialogDescription>
              Confirm with your password and a code from the authenticator app.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="disable-password">Password</FieldLabel>
              <PasswordInput
                id="disable-password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="disable-code">
                Code from your authenticator app
              </FieldLabel>
              <CodeInput id="disable-code" value={code} onChange={setCode} />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose
              render={
                <Button type="button" variant="outline" disabled={busy} />
              }
            >
              Cancel
            </DialogClose>
            <Button
              type="submit"
              variant="destructive"
              disabled={busy || !password || code.length !== 6}
            >
              {busy && <Spinner data-icon="inline-start" />}
              Turn off
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RegenerateCodesDialog({
  onClose,
  onDone,
}: {
  onClose: () => void
  onDone: () => void
}) {
  const { data: me } = useMe()
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [codes, setCodes] = useState<string[] | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const res = await api.regenerateRecoveryCodes(password)
      setCodes(res.recoveryCodes)
      onDone()
    } catch (err) {
      notifyError("Couldn't create new codes", err)
    } finally {
      setBusy(false)
    }
  }

  if (codes)
    return (
      <RecoveryCodesDialog
        codes={codes}
        account={me?.identity ?? ""}
        title="New recovery codes"
        onClose={onClose}
      />
    )

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} className="contents">
          <DialogHeader>
            <DialogTitle>Get new recovery codes?</DialogTitle>
            <DialogDescription>
              Your current codes stop working as soon as the new ones are made.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="regen-password">Password</FieldLabel>
            <PasswordInput
              id="regen-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </Field>
          <DialogFooter>
            <DialogClose
              render={
                <Button type="button" variant="outline" disabled={busy} />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={busy || !password}>
              {busy && <Spinner data-icon="inline-start" />}
              Get new codes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function CopyButton({
  text,
  label,
  showLabel,
}: {
  text: string
  label: string
  showLabel?: boolean
}) {
  return (
    <BeCopyButton
      value={text}
      showLabel={showLabel}
      labels={{ copy: label }}
      aria-label={showLabel ? undefined : label}
      onCopyError={() => notifyError("Couldn't copy to the clipboard")}
      className={showLabel ? undefined : "size-8 justify-center px-0"}
    />
  )
}
