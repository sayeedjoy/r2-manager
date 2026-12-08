/**
 * R1.1: a code chunk that starts downloading early and is then rendered through React.lazy. React.lazy keeps the
 * first result it gets for the rest of the visit, so a failure is never handed to it while a fresh download could
 * still succeed.
 *
 * - `prefetch()` starts the download now and ignores a failure; a failed download is forgotten.
 * - `load()` is the React.lazy factory. It joins the download in flight, and if that one fails it makes one fresh
 *   attempt before giving up. A later `load()` starts over.
 */
export function retryableImport<T>(download: () => Promise<T>): {
  prefetch: () => void
  load: () => Promise<T>
} {
  let pending: Promise<T> | undefined
  const attempt = () => {
    pending ??= download().catch((err: unknown) => {
      pending = undefined
      throw err
    })
    return pending
  }
  return {
    prefetch: () => {
      attempt().catch(() => {})
    },
    load: () => attempt().catch(() => attempt()),
  }
}
