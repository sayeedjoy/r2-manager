import { useSyncExternalStore } from "react"

/** A folder the user opened, for the Overview's "Jump back in". Kept per browser, like the view options. */
export interface RecentFolder {
  bucket: string
  prefix: string
  /** When it was last opened, as epoch milliseconds. */
  at: number
}

const STORAGE_KEY = "r2-manager:recent-folders"
const MAX = 8
const listeners = new Set<() => void>()
let cache: RecentFolder[] | null = null

function read(): RecentFolder[] {
  if (cache) return cache
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]")
    cache = Array.isArray(raw)
      ? raw.filter(
          (r): r is RecentFolder =>
            typeof r?.bucket === "string" &&
            typeof r?.prefix === "string" &&
            typeof r?.at === "number"
        )
      : []
  } catch {
    cache = []
  }
  return cache
}

/** Moves the folder to the front of the list. Storage failing (private mode) just means the list isn't kept. */
export function recordRecentFolder(bucket: string, prefix: string) {
  const next = [
    { bucket, prefix, at: Date.now() },
    ...read().filter((r) => r.bucket !== bucket || r.prefix !== prefix),
  ].slice(0, MAX)
  cache = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Not persisting is fine.
  }
  listeners.forEach((l) => l())
}

/** Drops folders from buckets the user can no longer see (a revoked grant, a removed bucket). */
export function useRecentFolders(
  visibleBuckets: string[] | undefined
): RecentFolder[] {
  const all = useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, read)
  return visibleBuckets
    ? all.filter((r) => visibleBuckets.includes(r.bucket))
    : []
}
