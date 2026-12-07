/**
 * R1.1: wraps a dynamic import so it can start early (a prefetch) and be reused by React.lazy. A successful
 * download is shared; a failed one is forgotten, so the next call downloads again instead of handing back the same
 * rejection for the rest of the visit.
 */
export function retryableImport<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined
  return () => {
    pending ??= load().catch((err: unknown) => {
      pending = undefined
      throw err
    })
    return pending
  }
}
