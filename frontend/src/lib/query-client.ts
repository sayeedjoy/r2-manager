import { QueryClient } from "@tanstack/react-query"
import { ApiError } from "@/lib/api"

const FIVE_MINUTES = 5 * 60_000

/**
 * R5.5: freshness is set here, per query key, rather than at each call site.
 * - listing: fresh for 30 s, and not refetched when the window regains focus. Every change the app makes invalidates
 *   it, so a refetch on focus mostly re-lists a big folder for nothing.
 * - buckets and settings rarely change, and the admin settings page invalidates "settings" when it saves.
 * The current user ("me") stays at Infinity in use-me.ts: sign-in, sign-out and account changes invalidate it.
 */
export function createQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        // Retrying a 4xx (signed out, forbidden, not found) just delays the screen that explains it.
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status < 500) &&
          failureCount < 3,
      },
    },
  })
  client.setQueryDefaults(["listing"], {
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
  client.setQueryDefaults(["buckets"], { staleTime: FIVE_MINUTES })
  client.setQueryDefaults(["settings"], { staleTime: FIVE_MINUTES })
  return client
}
