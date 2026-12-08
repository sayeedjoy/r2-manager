import { describe, expect, it } from "vitest"
import { describeSessionDevice } from "./session-device"

describe("describeSessionDevice", () => {
  it("uses the actual browser token ahead of Chrome on Windows", () => {
    const agent =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.45"
    expect(describeSessionDevice(agent)).toMatchObject({
      label: "Windows PC",
      kind: "computer",
      platform: "Windows",
      browser: "Microsoft Edge",
      version: "131.0.2903.45",
    })
  })

  it("recognizes iPadOS with the desktop-style Mac token", () => {
    const agent =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1"
    expect(describeSessionDevice(agent)).toMatchObject({
      label: "iPad",
      kind: "tablet",
      platform: "iPadOS",
      browser: "Safari",
      version: "18.2",
    })
  })

  it("uses a reported Android model and omits reduced Chrome version segments", () => {
    const agent =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36"
    expect(describeSessionDevice(agent)).toMatchObject({
      label: "Pixel 8",
      kind: "phone",
      platform: "Android",
      browser: "Chrome",
      version: "131",
    })
  })

  it("handles sessions with no browser data", () => {
    expect(describeSessionDevice(null)).toMatchObject({
      label: "Unknown device",
      kind: "unknown",
      platform: "Unknown OS",
      browser: "Unknown browser",
      version: undefined,
    })
  })
})
