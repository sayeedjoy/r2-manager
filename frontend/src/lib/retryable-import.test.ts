import { describe, expect, it, vi } from "vitest"
import { retryableImport } from "./retryable-import"

// R1.1: a chunk prefetched early must not stay broken for the rest of the visit if that first download fails.
describe("retryableImport", () => {
  it("downloads once and shares the result", async () => {
    const load = vi.fn(async () => ({ default: "module" }))
    const get = retryableImport(load)
    await expect(get()).resolves.toEqual({ default: "module" })
    await expect(get()).resolves.toEqual({ default: "module" })
    expect(load).toHaveBeenCalledTimes(1)
  })

  it("tries again after a failed download instead of reusing the failure", async () => {
    const load = vi
      .fn<() => Promise<{ default: string }>>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ default: "module" })
    const get = retryableImport(load)
    await expect(get()).rejects.toThrow("network")
    await expect(get()).resolves.toEqual({ default: "module" })
    expect(load).toHaveBeenCalledTimes(2)
  })
})
