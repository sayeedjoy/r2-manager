import { describe, expect, it } from "vitest"
import type { AppSettings } from "@r2-manager/shared"
import {
  parseMimeType,
  toForm,
  toPayload,
  validateSettings,
} from "./settings-form"

const MB = 1024 * 1024

const saved: AppSettings = {
  maxUploadSizeBytes: 5 * 1024 * MB,
  allowedUploadTypes: null,
  maxPreviewSizeBytes: 25 * MB,
  maxEditorSizeBytes: 2 * MB,
  maxBulkDownloadBytes: 64 * MB,
  defaultShareExpiryHours: 168,
  defaultShareMaxDownloads: null,
  auditRetentionDays: 365,
}

describe("parseMimeType", () => {
  it("normalizes case, whitespace and parameters", () => {
    expect(parseMimeType("  Image/PNG ")).toEqual({ value: "image/png" })
    expect(parseMimeType("text/plain; charset=utf-8")).toEqual({
      value: "text/plain",
    })
  })

  it("rejects wildcards, which the server matches literally", () => {
    expect(parseMimeType("image/*").error).toMatch(/wildcard/i)
  })

  it("rejects file extensions with a hint toward the MIME type", () => {
    expect(parseMimeType(".png").error).toMatch(/MIME type/)
    expect(parseMimeType("png").error).toMatch(/MIME type/)
  })
})

describe("toForm / toPayload", () => {
  it("round-trips saved settings, with no type restriction as an empty list", () => {
    const form = toForm(saved)
    expect(form.allowedUploadTypes).toEqual([])
    expect(form.defaultShareMaxDownloads).toBe("")
    expect(toPayload(form)).toEqual(saved)
  })

  it("keeps an allowed-type list", () => {
    const form = toForm({
      ...saved,
      allowedUploadTypes: ["image/png", "application/pdf"],
    })
    expect(toPayload(form).allowedUploadTypes).toEqual([
      "image/png",
      "application/pdf",
    ])
  })
})

describe("validateSettings", () => {
  it("accepts the saved settings", () => {
    expect(validateSettings(toForm(saved))).toEqual({})
  })

  it("caps bulk downloads at the server's in-memory zip limit", () => {
    const form = { ...toForm(saved), maxBulkDownloadBytes: "65" }
    expect(validateSettings(form).maxBulkDownloadBytes).toMatch(/64 MB/)
  })

  it("requires sizes above zero and whole share defaults", () => {
    const errors = validateSettings({
      ...toForm(saved),
      maxUploadSizeBytes: "0",
      defaultShareExpiryHours: "1.5",
      auditRetentionDays: "-1",
    })
    expect(Object.keys(errors).sort()).toEqual([
      "auditRetentionDays",
      "defaultShareExpiryHours",
      "maxUploadSizeBytes",
    ])
  })

  it("limits the allowed-type list to 100 entries", () => {
    const types = Array.from({ length: 101 }, (_, i) => `application/x-${i}`)
    expect(
      validateSettings({ ...toForm(saved), allowedUploadTypes: types })
        .allowedUploadTypes
    ).toMatch(/100/)
  })
})
