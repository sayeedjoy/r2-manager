import type { ReactNode } from "react"
import {
  QueryClientProvider,
  focusManager,
  type QueryClient,
} from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ListObjectsResponse } from "@r2-manager/shared"
import { api } from "@/lib/api"
import { useListing } from "@/hooks/use-listing"
import { createQueryClient } from "./query-client"

vi.mock("@/lib/api", () => ({
  api: { listObjects: vi.fn() },
  ApiError: class extends Error {},
}))
const listObjects = vi.mocked(api.listObjects)

let client: QueryClient
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

// R5.5: switching back to the tab shouldn't re-list the folder, and rarely changing data stays cached for 5 minutes.
describe("createQueryClient", () => {
  beforeEach(() => {
    listObjects.mockReset()
    listObjects.mockImplementation(async ({ bucket, prefix }) => {
      return {
        bucket,
        prefix,
        entries: [],
        cursor: null,
        truncated: false,
      } satisfies ListObjectsResponse
    })
    client = createQueryClient()
  })
  afterEach(() => {
    client.clear()
    focusManager.setFocused(undefined)
  })

  it("keeps the listing fresh for 30 s and doesn't refetch it when the window regains focus", async () => {
    const { result } = renderHook(() => useListing("b", "p/"), { wrapper })
    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(listObjects).toHaveBeenCalledTimes(1)

    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(listObjects).toHaveBeenCalledTimes(1)
    expect(client.getQueryDefaults(["listing", "b", "p/"]).staleTime).toBe(
      30_000
    )
  })

  it("keeps buckets and settings fresh for 5 minutes", () => {
    expect(client.getQueryDefaults(["buckets"]).staleTime).toBe(5 * 60_000)
    expect(client.getQueryDefaults(["settings"]).staleTime).toBe(5 * 60_000)
  })
})
