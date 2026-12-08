import { useState, type FormEvent, type ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { TriangleAlert } from "lucide-react"
import type { AppSettings } from "@r2-manager/shared"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/toaster"
import { PageHeader } from "@/components/layout/page-header"
import { MimeTypeInput } from "@/features/settings/mime-type-input"
import {
  MB,
  isSizeKey,
  toForm,
  toPayload,
  validateSettings,
  type SettingsForm,
  type TextKey,
} from "@/features/settings/settings-form"
import { api } from "@/lib/api"
import { formatBytes } from "@/lib/format"
import { notifyError } from "@/lib/notify"

type Row =
  | {
      kind: "number"
      key: TextKey
      label: string
      description: string
      unit: string
      /** Blank means "no limit" for share defaults; size limits are always required. */
      optional?: boolean
    }
  | {
      kind: "types"
      key: "allowedUploadTypes"
      label: string
      description: ReactNode
    }

const SECTIONS: { title: string; description: string; rows: Row[] }[] = [
  {
    title: "Uploads and downloads",
    description: "Caps on what goes in and out in one go.",
    rows: [
      {
        kind: "number",
        key: "maxUploadSizeBytes",
        label: "Max upload size",
        description: "Largest single file anyone can upload.",
        unit: "MB",
      },
      {
        kind: "types",
        key: "allowedUploadTypes",
        label: "Allowed file types",
        description: (
          <>
            Uploads must match one of these MIME types exactly. Leave the list
            empty to allow any type.
          </>
        ),
      },
      {
        kind: "number",
        key: "maxBulkDownloadBytes",
        label: "Max zip download",
        description: "Largest total for a multi-file zip download.",
        unit: "MB",
      },
    ],
  },
  {
    title: "Preview and editing",
    description: "Files above these sizes fall back to a download.",
    rows: [
      {
        kind: "number",
        key: "maxPreviewSizeBytes",
        label: "Max preview size",
        description: "Largest file shown in the preview panel.",
        unit: "MB",
      },
      {
        kind: "number",
        key: "maxEditorSizeBytes",
        label: "Max editor size",
        description: "Largest text file the in-browser editor opens.",
        unit: "MB",
      },
    ],
  },
  {
    title: "Share link defaults",
    description:
      "Prefilled when someone creates a share link. They can still change them per link.",
    rows: [
      {
        kind: "number",
        key: "defaultShareExpiryHours",
        label: "Expires after",
        description: "Leave blank for links that don't expire.",
        unit: "hours",
        optional: true,
      },
      {
        kind: "number",
        key: "defaultShareMaxDownloads",
        label: "Download limit",
        description: "Leave blank for unlimited downloads.",
        unit: "downloads",
        optional: true,
      },
    ],
  },
  {
    title: "Audit log",
    description:
      "How long sign-ins, file changes and admin actions stay in the audit log.",
    rows: [
      // R6.1: the scheduled cleanup deletes events older than this.
      {
        kind: "number",
        key: "auditRetentionDays",
        label: "Keep events for",
        description: "Older events are deleted. Enter 0 to keep them forever.",
        unit: "days",
      },
    ],
  },
]

/** ADMIN-02: administrator-configurable limits. */
export function AdminSettingsPage() {
  const { data, isLoading, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: api.getSettings,
  })

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <PageHeader
        title="Settings"
        description="Limits that apply to everyone. Changes take effect on the next request."
      />
      {isLoading && <SettingsSkeleton />}
      {error && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TriangleAlert />
            </EmptyMedia>
            <EmptyTitle>Couldn't load settings</EmptyTitle>
            <EmptyDescription>{error.message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      )}
      {/* Keyed on the fetch time, so the form starts from the saved values again after every save or refetch. */}
      {data && <SettingsFormView key={dataUpdatedAt} initial={data} />}
    </div>
  )
}

function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      {[3, 2, 2].map((rows, i) => (
        <div key={i} className="flex flex-col gap-5 rounded-2xl border p-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-64" />
          </div>
          {Array.from({ length: rows }, (_, j) => (
            <div key={j} className="flex items-center justify-between gap-8">
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-8 w-44 rounded-full" />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function sameForm(a: SettingsForm, b: SettingsForm, key: keyof SettingsForm) {
  const x = a[key]
  const y = b[key]
  return Array.isArray(x) && Array.isArray(y)
    ? x.length === y.length && x.every((v, i) => v === y[i])
    : x === y
}

function SettingsFormView({ initial }: { initial: AppSettings }) {
  const qc = useQueryClient()
  const [saved] = useState(() => toForm(initial))
  const [form, setForm] = useState(saved)
  const [showErrors, setShowErrors] = useState(false)
  const [busy, setBusy] = useState(false)
  // Text left in the type list's input that isn't a valid type; saving would silently drop it.
  const [typesDraftInvalid, setTypesDraftInvalid] = useState(false)
  // Bumped by Discard, so the type input forgets its draft too.
  const [resetCount, setResetCount] = useState(0)

  const errors = validateSettings(form)
  const changed = (Object.keys(form) as (keyof SettingsForm)[]).filter(
    (k) => !sameForm(form, saved, k)
  ).length

  function update<K extends keyof SettingsForm>(
    key: K,
    value: SettingsForm[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (Object.keys(errors).length > 0 || typesDraftInvalid) {
      setShowErrors(true)
      // Take the admin to the first problem, which may be off screen above the save bar.
      const first = SECTIONS.flatMap((s) => s.rows).find(
        (r) =>
          errors[r.key] || (r.key === "allowedUploadTypes" && typesDraftInvalid)
      )
      if (first) document.getElementById(first.key)?.focus()
      return
    }
    setBusy(true)
    try {
      await api.updateSettings(toPayload(form))
      toast.add({ status: "success", title: "Settings saved" })
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin", "settings"] }),
        // The read-only copy other screens use (the share dialog's defaults, the upload dialog's accept list).
        qc.invalidateQueries({ queryKey: ["settings"] }),
      ])
    } catch (err) {
      notifyError("Couldn't save settings", err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
      {SECTIONS.map((section) => (
        <Card key={section.title}>
          <CardHeader>
            <CardTitle>{section.title}</CardTitle>
            <CardDescription>{section.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col divide-y divide-border">
              {section.rows.map((row) => {
                const error = showErrors ? errors[row.key] : undefined
                const descriptionId = `${row.key}-description`
                const errorId = `${row.key}-error`
                const describedBy = error
                  ? `${errorId} ${descriptionId}`
                  : descriptionId
                const isChanged = !sameForm(form, saved, row.key)

                if (row.kind === "types")
                  return (
                    <SettingRow
                      key={row.key}
                      htmlFor={row.key}
                      label={row.label}
                      changed={isChanged}
                      description={row.description}
                      descriptionId={descriptionId}
                      error={error}
                      errorId={errorId}
                      stacked
                    >
                      <MimeTypeInput
                        key={resetCount}
                        id={row.key}
                        value={form.allowedUploadTypes}
                        onChange={(next) => update("allowedUploadTypes", next)}
                        onDraftInvalid={setTypesDraftInvalid}
                        describedBy={describedBy}
                        invalid={!!error}
                      />
                    </SettingRow>
                  )

                const value = form[row.key]
                const isSize = isSizeKey(row.key)
                const bytes = Math.round(Number(value) * MB)
                return (
                  <SettingRow
                    key={row.key}
                    htmlFor={row.key}
                    label={row.label}
                    changed={isChanged}
                    description={row.description}
                    descriptionId={descriptionId}
                    error={error}
                    errorId={errorId}
                    // Echo big values back in the largest sensible unit, e.g. "5120 MB" reads as "5.0 GB".
                    hint={
                      isSize && !error && bytes >= 1024 * MB
                        ? `= ${formatBytes(bytes)}`
                        : undefined
                    }
                  >
                    <InputGroup>
                      <InputGroupInput
                        id={row.key}
                        inputMode={isSize ? "decimal" : "numeric"}
                        value={value}
                        placeholder={row.optional ? "No limit" : undefined}
                        aria-invalid={!!error || undefined}
                        aria-describedby={describedBy}
                        onChange={(e) => update(row.key, e.target.value)}
                        className="text-right tabular-nums"
                      />
                      <InputGroupAddon align="inline-end">
                        <InputGroupText className="min-w-[4.5ch]">
                          {row.unit}
                        </InputGroupText>
                      </InputGroupAddon>
                    </InputGroup>
                  </SettingRow>
                )
              })}
            </div>
          </CardContent>
        </Card>
      ))}

      {/* Only shown with unsaved changes, floating like the file browser's bulk bar. The save toast confirms. */}
      {changed > 0 && (
        <div className="sticky bottom-4 flex items-center gap-2 rounded-full bg-popover p-1.5 pl-5 text-popover-foreground shadow-float transition-[opacity,translate] duration-200 ease-out-strong starting:opacity-0 motion-safe:starting:translate-y-2">
          <p className="mr-auto text-sm" aria-live="polite">
            {/* "2 changes" on phones, so the bar stays one line beside its buttons. */}
            {changed} <span className="max-sm:hidden">unsaved</span>{" "}
            {changed === 1 ? "change" : "changes"}
          </p>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setForm(saved)
              setShowErrors(false)
              setTypesDraftInvalid(false)
              setResetCount((n) => n + 1)
            }}
          >
            Discard
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Save changes
          </Button>
        </div>
      )}
    </form>
  )
}

/**
 * One setting: its name and help on the left, the control on the right (stacked on narrow screens,
 * and always for wide controls like the type list).
 */
function SettingRow({
  htmlFor,
  label,
  changed,
  description,
  descriptionId,
  error,
  errorId,
  hint,
  stacked,
  children,
}: {
  htmlFor: string
  label: string
  changed: boolean
  description: ReactNode
  descriptionId: string
  error?: string
  errorId: string
  hint?: string
  stacked?: boolean
  children: ReactNode
}) {
  return (
    <div
      role="group"
      aria-labelledby={`${htmlFor}-label`}
      data-invalid={!!error || undefined}
      className={
        stacked
          ? "flex flex-col gap-3 py-5 first:pt-0 last:pb-0"
          : "grid gap-3 py-5 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_13rem] sm:items-start sm:gap-8"
      }
    >
      <div className="flex min-w-0 flex-col gap-1">
        <label
          id={`${htmlFor}-label`}
          htmlFor={htmlFor}
          className="flex items-center gap-2 text-sm font-medium"
        >
          {label}
          {changed && (
            <>
              <span
                aria-hidden
                title="Changed"
                className="size-1.5 rounded-full bg-foreground"
              />
              <span className="sr-only">(changed)</span>
            </>
          )}
        </label>
        <p
          id={descriptionId}
          className="text-sm text-pretty text-muted-foreground"
        >
          {description}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        {children}
        {error ? (
          <p id={errorId} className="text-sm text-danger-text">
            {error}
          </p>
        ) : (
          hint && (
            <p className="px-3 text-right text-xs text-muted-foreground tabular-nums">
              {hint}
            </p>
          )
        )}
      </div>
    </div>
  )
}
