import { lazy, Suspense } from "react"
import { useUploadQueue } from "./upload-queue"

// R1.1: the panel (and its file-type icons) loads with the first upload, not with the app.
const Panel = lazy(() => import("./upload-panel"))

/** XFER-01: shows the upload queue while it has anything in it. */
export function UploadQueuePanel() {
  const { uploads } = useUploadQueue()
  if (uploads.length === 0) return null
  return (
    <Suspense fallback={null}>
      <Panel uploads={uploads} />
    </Suspense>
  )
}
