import { MAX_IN_MEMORY_ZIP_BYTES, type AppSettings } from "@r2-manager/shared"

/** ADMIN-02: the admin settings form's state, validation and wire format. Sizes are edited in MB. */

export const MB = 1024 * 1024
const MAX_ZIP_MB = MAX_IN_MEMORY_ZIP_BYTES / MB
const MAX_ALLOWED_TYPES = 100

export type SizeKey =
  | "maxUploadSizeBytes"
  | "maxBulkDownloadBytes"
  | "maxPreviewSizeBytes"
  | "maxEditorSizeBytes"
export type CountKey =
  | "defaultShareExpiryHours"
  | "defaultShareMaxDownloads"
  | "auditRetentionDays"
export type TextKey = SizeKey | CountKey

export type SettingsForm = Record<TextKey, string> & {
  /** Empty means any type may be uploaded. */
  allowedUploadTypes: string[]
}
export type SettingsErrors = Partial<
  Record<TextKey | "allowedUploadTypes", string>
>

export const SIZE_KEYS: readonly SizeKey[] = [
  "maxUploadSizeBytes",
  "maxBulkDownloadBytes",
  "maxPreviewSizeBytes",
  "maxEditorSizeBytes",
]

export function isSizeKey(key: TextKey): key is SizeKey {
  return (SIZE_KEYS as readonly string[]).includes(key)
}

export function toForm(s: AppSettings): SettingsForm {
  const mb = (bytes: number) => String(Number((bytes / MB).toFixed(2)))
  const optional = (n: number | null) => (n ? String(n) : "")
  return {
    maxUploadSizeBytes: mb(s.maxUploadSizeBytes),
    maxBulkDownloadBytes: mb(s.maxBulkDownloadBytes),
    maxPreviewSizeBytes: mb(s.maxPreviewSizeBytes),
    maxEditorSizeBytes: mb(s.maxEditorSizeBytes),
    allowedUploadTypes: s.allowedUploadTypes ?? [],
    defaultShareExpiryHours: optional(s.defaultShareExpiryHours),
    defaultShareMaxDownloads: optional(s.defaultShareMaxDownloads),
    auditRetentionDays: String(s.auditRetentionDays),
  }
}

export function toPayload(form: SettingsForm): AppSettings {
  const bytes = (key: SizeKey) => Math.round(Number(form[key]) * MB)
  const optional = (key: CountKey) =>
    form[key].trim() ? Number(form[key]) : null
  return {
    maxUploadSizeBytes: bytes("maxUploadSizeBytes"),
    allowedUploadTypes: form.allowedUploadTypes.length
      ? form.allowedUploadTypes
      : null,
    maxPreviewSizeBytes: bytes("maxPreviewSizeBytes"),
    maxEditorSizeBytes: bytes("maxEditorSizeBytes"),
    maxBulkDownloadBytes: bytes("maxBulkDownloadBytes"),
    defaultShareExpiryHours: optional("defaultShareExpiryHours"),
    defaultShareMaxDownloads: optional("defaultShareMaxDownloads"),
    auditRetentionDays: Number(form.auditRetentionDays),
  }
}

export function validateSettings(form: SettingsForm): SettingsErrors {
  const errors: SettingsErrors = {}
  for (const key of SIZE_KEYS) {
    const value = Number(form[key])
    if (
      !form[key].trim() ||
      !Number.isFinite(value) ||
      Math.round(value * MB) < 1
    )
      errors[key] = "Enter a size above zero."
  }
  // The server builds zips in memory and refuses anything above this cap.
  if (
    !errors.maxBulkDownloadBytes &&
    Number(form.maxBulkDownloadBytes) > MAX_ZIP_MB
  )
    errors.maxBulkDownloadBytes = `Zip downloads can be at most ${MAX_ZIP_MB} MB.`
  for (const key of [
    "defaultShareExpiryHours",
    "defaultShareMaxDownloads",
  ] as const) {
    if (form[key].trim() && !/^[1-9]\d*$/.test(form[key].trim()))
      errors[key] = "Enter a whole number above zero, or leave it blank."
  }
  if (
    !/^\d+$/.test(form.auditRetentionDays.trim()) ||
    Number(form.auditRetentionDays) > 36500
  )
    errors.auditRetentionDays =
      "Enter a whole number of days, or 0 to keep events forever."
  if (form.allowedUploadTypes.length > MAX_ALLOWED_TYPES)
    errors.allowedUploadTypes = `List at most ${MAX_ALLOWED_TYPES} types.`
  return errors
}

const MIME_PART = /^[a-z0-9][a-z0-9!#$&^_.+-]*$/

/**
 * One entry of the allowed-upload-types list. The upload route compares the browser's Content-Type
 * (lowercased, parameters dropped) with each entry exactly, so wildcards and extensions would never match.
 */
export function parseMimeType(
  input: string
): { value: string; error?: undefined } | { value?: undefined; error: string } {
  const value = input.split(";", 1)[0]!.trim().toLowerCase()
  if (value.includes("*"))
    return {
      error: "Wildcards aren't supported. List each type, like image/png.",
    }
  const [type, subtype, ...rest] = value.split("/")
  if (
    rest.length > 0 ||
    !type ||
    !subtype ||
    !MIME_PART.test(type) ||
    !MIME_PART.test(subtype)
  )
    return {
      error: "Enter a MIME type like image/png, not a file extension.",
    }
  return { value }
}
