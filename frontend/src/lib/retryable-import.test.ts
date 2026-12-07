import { describe, expect, it, vi } from "vitest"
import { retryableImport } from "./retryable-import"

type Module = { default: string }
const MODULE: Module = { default: "module" }

/** A download that stays in flight until the test settles it. */
function pendingDownload() {
  let fail!: (err: Error) => void
  const promise = new Promise<Module>((_, reject) => {
    fail = reject
  })
  return { promise, fail }
}

// R1.1: a chunk prefetched early must not stay broken for the rest of the visit if that first download fails.
describe("retryableImport", () => {
  it("shares the prefetched download with the render that needs it", async () => {
    const download = vi.fn(async () => MODULE)
    const chunk = retryableImport(download)
    chunk.prefetch()
    await expect(chunk.load()).resolves.toEqual(MODULE)
    await expect(chunk.load()).resolves.toEqual(MODULE)
    expect(download).toHaveBeenCalledTimes(1)
  })

  it("downloads again when the prefetch failed before the render", async () => {
    const download = vi
      .fn<() => Promise<Module>>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(MODULE)
    const chunk = retryableImport(download)
    chunk.prefetch()
    await Promise.resolve()
    await expect(chunk.load()).resolves.toEqual(MODULE)
    expect(download).toHaveBeenCalledTimes(2)
  })

  it("downloads again when the prefetch fails while the render is waiting on it", async () => {
    const first = pendingDownload()
    const download = vi
      .fn<() => Promise<Module>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(MODULE)
    const chunk = retryableImport(download)
    chunk.prefetch()
    const rendered = chunk.load()
    first.fail(new Error("timeout"))
    await expect(rendered).resolves.toEqual(MODULE)
    expect(download).toHaveBeenCalledTimes(2)
  })

  it("gives up after one fresh attempt, and tries again on the next load", async () => {
    const download = vi
      .fn<() => Promise<Module>>()
      .mockRejectedValueOnce(new Error("first"))
      .mockRejectedValueOnce(new Error("second"))
      .mockResolvedValueOnce(MODULE)
    const chunk = retryableImport(download)
    chunk.prefetch()
    await expect(chunk.load()).rejects.toThrow("second")
    expect(download).toHaveBeenCalledTimes(2)
    await expect(chunk.load()).resolves.toEqual(MODULE)
    expect(download).toHaveBeenCalledTimes(3)
  })
})
