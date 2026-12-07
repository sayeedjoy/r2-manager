import { useEffect, useMemo, useState } from "react"
import {
  useInfiniteQuery,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { baseName } from "@r2-manager/shared"
import { fileCategory, type FileCategory } from "@/features/files/file-kind"
import { api } from "@/lib/api"

export function useBuckets() {
  return useQuery({ queryKey: ["buckets"], queryFn: api.listBuckets })
}

/** R2's own page limit: one ListObjectsV2 call returns at most 1,000 keys. */
const LIST_PAGE_SIZE = 1000
/** How many entries load before stopping to ask, so a folder with millions of keys can't run away with the tab. */
export const LISTING_LOAD_STEP = 10_000

/**
 * FILE-01/FILE-02: walks the folder's R2 cursor pages in the background, up to LISTING_LOAD_STEP entries, so search,
 * sort, date filters and page counts cover the whole folder rather than the first page. `loadMore` raises the cap.
 */
export function useListing(bucket: string, prefix: string) {
  const [budget, setBudget] = useState(LISTING_LOAD_STEP)
  const [budgetScope, setBudgetScope] = useState(`${bucket}/${prefix}`)
  if (budgetScope !== `${bucket}/${prefix}`) {
    setBudgetScope(`${bucket}/${prefix}`)
    setBudget(LISTING_LOAD_STEP)
  }

  const query = useInfiniteQuery({
    queryKey: ["listing", bucket, prefix],
    queryFn: ({ pageParam }) =>
      api.listObjects({
        bucket,
        prefix,
        cursor: pageParam,
        limit: LIST_PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.truncated ? (last.cursor ?? undefined) : undefined,
    enabled: !!bucket,
  })
  const {
    data,
    hasNextPage,
    isFetchingNextPage,
    isFetching,
    isError,
    fetchNextPage,
  } = query

  const listing = useMemo(
    () =>
      data && {
        entries: data.pages.flatMap((page) => page.entries),
        truncated: !!hasNextPage,
      },
    [data, hasNextPage]
  )
  const loaded = listing?.entries.length ?? 0
  const wantsMore = !!hasNextPage && loaded < budget

  useEffect(() => {
    // isFetching also covers a refetch of the pages already loaded, which must finish before the next one starts.
    if (wantsMore && !isFetching && !isError) void fetchNextPage()
    // `loaded` re-runs this after every page: a fast page can batch isFetching's true-and-back-to-false into one
    // render, which would otherwise leave the dependencies unchanged and stall the walk partway.
  }, [wantsMore, isFetching, isError, fetchNextPage, loaded])

  return {
    data: listing,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    /** Still walking cursor pages toward the cap. */
    isLoadingMore: wantsMore || isFetchingNextPage,
    /** The cap stopped loading before the folder ended. */
    capped: !!hasNextPage && !wantsMore && !isFetchingNextPage,
    loadMore: () => setBudget(loaded + LISTING_LOAD_STEP),
  }
}

export function useInvalidateListing() {
  const qc = useQueryClient()
  return (bucket: string, prefix: string) =>
    qc.invalidateQueries({ queryKey: ["listing", bucket, prefix] })
}

/**
 * The listing's pages for a folder, through the same infinite query the browser uses: cached pages when there are any,
 * otherwise the first one. Callers that only need a summary share the browser's cache and its invalidations.
 */
function fetchListingPages(
  qc: ReturnType<typeof useQueryClient>,
  bucket: string,
  prefix: string
) {
  return qc.fetchInfiniteQuery({
    queryKey: ["listing", bucket, prefix],
    queryFn: ({ pageParam }: { pageParam: string | undefined }) =>
      api.listObjects({
        bucket,
        prefix,
        cursor: pageParam,
        limit: LIST_PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: Awaited<ReturnType<typeof api.listObjects>>) =>
      last.truncated ? (last.cursor ?? undefined) : undefined,
  })
}

/**
 * FILE-01: the subfolders of each given folder, for the sidebar tree. It reads through the listing's own cache key, so a
 * folder already open in the browser costs no request, and every change that invalidates a listing refreshes the tree.
 * Only pages already loaded (or the first one) count, so a folder with more than 1,000 keys may show some of them.
 */
export function useSubfolders(nodes: { bucket: string; prefix: string }[]) {
  const qc = useQueryClient()
  return useQueries({
    queries: nodes.map(({ bucket, prefix }) => ({
      queryKey: ["listing", bucket, prefix, "folders"],
      queryFn: async () => {
        const data = await fetchListingPages(qc, bucket, prefix)
        return data.pages
          .flatMap((page) => page.entries)
          .filter((e) => e.type === "folder" && e.key !== prefix)
          .map((e) => e.key)
          .sort((a, b) =>
            baseName(a).localeCompare(baseName(b), undefined, { numeric: true })
          )
      },
    })),
  })
}

export interface BucketSummary {
  folders: number
  files: number
  bytes: number
  /** Bytes per kind of file, for the storage mix. */
  bytesByCategory: Partial<Record<FileCategory, number>>
  /** The newest file's last-modified time, if any file has one. */
  lastModified: string | null
  /** More keys exist past the pages counted, so the numbers are a floor. */
  partial: boolean
}

/**
 * The top level of each bucket, counted from the listing cache (the first page, or whatever the browser loaded). R2 has
 * no cheap bucket-wide total, so this describes what sits at the root, not everything in the bucket.
 */
export function useBucketSummaries(buckets: string[]) {
  const qc = useQueryClient()
  return useQueries({
    queries: buckets.map((bucket) => ({
      queryKey: ["listing", bucket, "", "summary"],
      queryFn: async (): Promise<BucketSummary> => {
        const data = await fetchListingPages(qc, bucket, "")
        const entries = data.pages.flatMap((page) => page.entries)
        const summary: BucketSummary = {
          folders: 0,
          files: 0,
          bytes: 0,
          bytesByCategory: {},
          lastModified: null,
          partial: !!data.pages.at(-1)?.truncated,
        }
        for (const e of entries) {
          if (e.type === "folder") {
            summary.folders++
            continue
          }
          const size = e.size ?? 0
          const category = fileCategory(e)
          summary.files++
          summary.bytes += size
          summary.bytesByCategory[category] =
            (summary.bytesByCategory[category] ?? 0) + size
          if (
            e.lastModified &&
            (!summary.lastModified || e.lastModified > summary.lastModified)
          )
            summary.lastModified = e.lastModified
        }
        return summary
      },
    })),
  })
}
