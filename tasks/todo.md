# Tasks: Performance pass, V1

Spec: [docs/specs/performance.md](../docs/specs/performance.md) · Plan: [tasks/plan.md](plan.md)

> **Status, 2026-12-07:**
>
> - T1–T6 are committed on `perf/pass-1`. The first-load budget is now 230 KB (you chose option (a)); the current first load is 224 KB. On 2026-12-08 the budget moved to 260 KB after the beUI move brought the first load to 254.77 KB (see PERF.md).
> - Still open from Phase 0–1:
>   - T2's migration hasn't been applied to a real Postgres (Docker isn't running).
>   - CI's format step fails until the whole repo is formatted with oxfmt (263 of 272 files aren't yet).
>   - Checkpoint B's Lighthouse run and browser click-through haven't been done (no browser here).
> - Blocked: T7 onward needs the `r2m-perf-test` bucket. Until then, the tasks that need no storage measurements (T20, T23–T25, T27, T28, T30) go first.

Every task finishes with `pnpm check` green and one commit. `perf:` tasks also record their before and after numbers in `PERF.md`; a change that makes no measurable difference is reverted, and the revert is recorded too.

## Phase 0: Setup and blockers

- [x] **T1: Create the branch and the results ledger**
  - Acceptance:
    - `perf/pass-1` is branched off `main`, after your in-progress work is committed.
    - `PERF.md` exists with the method (3 runs, median, spread) and the bundle baseline: 1,234 KB / 380 KB gzipped.
    - The glossary, ADR, spec and plan are committed as `docs:`.
  - Verify: `git log --oneline -3`, `git status` is clean.
  - Files: `PERF.md`. Size: XS. Depends on: your commit of the in-progress work.

- [x] **T2: Store the upload size as a 64-bit integer (R0.1)**
  - Acceptance:
    - `upload_sessions.size` is `bigint` (number mode), with a migration generated.
    - Creating an upload of 3 GiB inserts without error.
  - Verify: `pnpm db:generate && pnpm db:migrate` against local Postgres. Then call `POST /uploads` with `size: 3221225472` and get a 200.
  - Files: `server/src/db/schema.ts`, `server/src/db/migrations/*`. Size: XS. Depends on: T1.

- [x] **T3: Add CI and the bundle-size check (R0.2, R1.2)**
  - Acceptance:
    - `.github/workflows/ci.yml` runs install, `pnpm check`, `pnpm format:check`, `pnpm build` and `pnpm --filter frontend check:size` on push and pull request.
    - `check:size` gzips the JS that `index.html` loads on first visit (entry plus modulepreload) and fails when it's over 230 KB.
  - Verify:
    - Run `check:size` locally. It **fails** today at 380 KB, so the CI size step stays failing until T5; that's expected.
    - Validate the workflow with `act`, or by reading it.
  - Files: `.github/workflows/ci.yml`, `frontend/scripts/check-size.mjs`, `frontend/package.json`. Size: S. Depends on: T1.

### Checkpoint A

- [ ] The migration applies and the tests pass. CI is green except the size step, which is expected until T5.

## Phase 1: First load (R1)

- [x] **T4: Load routes on demand**
  - Acceptance:
    - The admin pages, account, login, setup, forgot-password and reset-password are `React.lazy`, inside `Suspense` with the existing loading state.
    - Signing in and every admin page still work.
  - Verify:
    - `pnpm --filter frontend build` shows separate chunks.
    - Click through every route in `pnpm dev`.
    - Record the size delta.
  - Files: `frontend/src/App.tsx`, possibly one fallback component. Size: S. Depends on: T3.

- [x] **T5: Load heavy dialogs on demand**
  - Acceptance:
    - `PreviewSheet`, `EditorDialog`, `UploadDialog`, `MoveCopyDialog`, `ShareDialog`, `MetadataDialog` and the Calendar inside `date-range-filter` load when first opened.
    - `check:size` passes (≤ 230 KB gzipped).
  - Verify: `check:size` passes. Each dialog opens and works in `pnpm dev`. Record the size delta.
  - Files: `frontend/src/pages/browser.tsx`, `frontend/src/features/files/date-range-filter.tsx`, `frontend/src/main.tsx` (if the toaster moves). Size: M. Depends on: T4.

- [x] **T6: Compress and cache the frontend on Dokploy (R1.3, R1.4)**
  - Acceptance:
    - The Node entry gzips the built frontend and JSON API responses, but not `/api/v1/objects/content` or `/s/*`.
    - `/assets/*` gets `public, max-age=31536000, immutable`. `index.html` gets `no-cache`.
  - Verify: Run `curl -sI -H 'Accept-Encoding: gzip'` against an asset, `index.html`, an API JSON route and `/objects/content`, and check the headers.
  - Files: `server/src/entry/node.ts`. Size: S. Depends on: T1.

### Checkpoint B: First load

- [ ] `check:size` ≤ 230 KB gzipped. Lighthouse ≥ 90 on `/login` and the browser page (desktop, production build). Numbers recorded in `PERF.md`. Review with you.

## Phase 2: Baseline (needs the `r2m-perf-test` bucket and `.env.perf`)

- [ ] **T7: Measurement scripts and storage baselines**
  - Acceptance:
    - `scripts/perf/seed.mjs` fills **only** `r2m-perf-test`:
      - a Folder of 10,000 small objects
      - a Folder of 1,000 objects to copy
      - a 1 GiB file
      - 300 photos
      - 500 local files of 100 KB to upload
    - `scripts/perf/bench-tree.mjs` times a tree delete and a tree copy through the API, and logs per-request times.
    - `PERF.md` has baselines for:
      - the 1 GiB upload and the 500-file upload (browser, Network panel)
      - tree delete and copy
      - Thumbnail bytes on a second visit
      - zip time and peak memory
  - Verify: The scripts refuse to run unless the bucket name is `r2m-perf-test`. Baselines are recorded as 3 runs and the median.
  - Files: `scripts/perf/seed.mjs`, `scripts/perf/bench-tree.mjs`, `PERF.md`, `.gitignore`. Size: M. Depends on: T1 and your bucket.

## Phase 3: Uploads (R2)

- [ ] **T8: Sign upload parts in batches and re-check permission (R2.1, R2.3)**
  - Acceptance:
    - `POST /uploads/sign-parts {uploadId, from, count≤20}` returns that many URLs. `sign-part` is removed.
    - `sign-parts`, `complete` and `abort` call `requireCapability(object:write)` for the session's bucket and key.
  - Verify (tests first): a range is signed. Requests over 20 parts or outside the file's parts are refused. A revoked grant gets 403.
  - Files: `shared/src/schemas/upload.ts`, `server/src/services/uploads.ts`, `server/src/routes/v1/uploads.ts`, `server/test/uploads.test.ts`. Size: M. Depends on: T7.

- [ ] **T9: Single-PUT path for small files (R2.2)**
  - Acceptance:
    - `createUpload` for a file of at most 16 MiB returns `{ mode: "single", url }` from the new `Storage.signPutUrl`. The session row has no R2 multipart ID.
    - `complete` checks the object with a HEAD and marks the session completed.
    - Cleanup leaves single-PUT sessions alone.
  - Verify (tests first): both modes, the size check in `complete`, the demo adapter refusing.
  - Files: `server/src/storage/{storage,r2-s3}.ts`, `server/src/demo/storage.ts`, `server/src/services/uploads.ts`, `server/src/db/schema.ts` and migration, `server/test/uploads.test.ts`. Size: M. Depends on: T2, T8.

- [ ] **T10: Parallel parts, prefetched signing and retries in the client (R2.4)**
  - Acceptance:
    - 4 parts in flight. The next signed batch is fetched before the current one runs out.
    - A part is retried 3 times with exponential backoff.
    - The single-PUT mode is used for small files.
    - Cancel aborts every in-flight part and the session.
  - Verify (Vitest, `fetch` mocked): never more than 4 parts at once, retry then success, retry exhausted then error, cancel. Then time the 1 GiB and 500-file uploads.
  - Files: `frontend/src/features/upload/multipart-client.ts`, `frontend/src/features/upload/multipart-client.test.ts`, `frontend/src/lib/api.ts`. Size: M. Depends on: T8, T9.

- [ ] **T11: Upload state that doesn't re-render the page (R2.5, R2.6)**
  - Acceptance:
    - Actions come from a stable context. State is read through `useSyncExternalStore`, so `BrowserPage` doesn't re-render on progress.
    - Progress updates are applied at most every 250 ms.
    - At most 3 files upload at once, the rest showing "queued".
    - The listing refreshes once when the queue empties.
  - Verify (Vitest): the queue limit and throttling. React Profiler: `BrowserPage` doesn't re-render during an upload.
  - Files: `frontend/src/features/upload/upload-queue.tsx`, `frontend/src/features/upload/upload-queue.test.tsx`, `frontend/src/pages/browser.tsx`, `frontend/src/components/layout/nav-user.tsx`. Size: M. Depends on: T10.

- [ ] **T12: Lighter upload panel (R2.7)**
  - Acceptance:
    - The panel renders only visible rows (`@tanstack/react-virtual`).
    - No motion `layout` on upload rows.
    - `usePanelOffset` has correct dependencies.
    - `StatusIcon` renders only the current icon.
  - Verify: Drop 1,000 files. The Performance panel shows no long tasks during progress.
  - Files: `frontend/src/features/upload/upload-queue-panel.tsx`, `frontend/src/components/motion/attachment-upload.tsx`. Size: S. Depends on: T11.

### Checkpoint C: Uploads

- [ ] 1 GiB at least 2× faster, 500 files at least 3× faster, a small file costs at most 2 API calls plus 1 PUT, a 3 GiB upload succeeds. Recorded in `PERF.md`. Review with you.

## Phase 4: Folder operations (R3)

- [ ] **T13: Batch tree delete and per-key results (R3.1, R3.5 server)**
  - Acceptance:
    - `deleteMany` parses `DeleteResult` and returns the keys that failed.
    - A tree delete removes each page of up to 1,000 keys with one request, and skips the top-level **Folder marker**.
    - `batchSize` allows up to 1,000 for delete.
  - Verify (tests first, with a fake storage that accepts writes): per-key failures are reported, the marker is skipped, there's one `deleteMany` per page. Then bench a 10,000-object delete.
  - Files: `server/src/storage/r2-s3.ts`, `server/src/services/tree-ops.ts`, `shared/src/schemas/objects.ts`, `server/test/tree-ops.test.ts`, `server/test/helpers/memory-storage.ts`. Size: M. Depends on: T7.

- [ ] **T14: Parallel copy and move without extra round trips (R3.2, R3.3)**
  - Acceptance:
    - Copy and move pages of up to 100 keys, 8 at a time.
    - No verifying HEAD after a copy.
    - `rename` names come from one listing of the destination folder.
  - Verify (tests first): never more than 8 at once, rename picks free names without HEAD probes, per-key failures are reported. Then bench a 1,000-object copy and check p95 under 5 s.
  - Files: `server/src/services/{tree-ops,objects,naming}.ts`, `server/test/{tree-ops,naming}.test.ts`. Size: M. Depends on: T13.

- [ ] **T15: One client module for copy, move and delete (R3.4, R3.5 client)**
  - Acceptance:
    - `features/files/entry-operations.ts` replaces `transfer.ts` and the delete loop in `browser.tsx`.
    - It runs 4 entries at a time, keeps going past failures and returns a summary.
    - It deletes the Folder marker last, and only with zero failures under that Folder.
    - The UI shows the failed keys.
  - Verify (Vitest, `api` mocked): failures are aggregated, the marker rule holds, concurrency stays capped. Then do it by hand in `pnpm dev`.
  - Files: `frontend/src/features/files/entry-operations.ts`, its test, `frontend/src/pages/browser.tsx`, `frontend/src/features/files/move-copy-dialog.tsx`; `transfer.ts` is deleted. Size: M. Depends on: T13, T14.

### Checkpoint D: Folder operations

- [ ] Deleting 10,000 objects takes at most 10 R2 delete requests and is at least 5× faster. Copying 1,000 is at least 3× faster. p95 under 5 s. Review with you.

## Phase 5: Delivery (R4)

- [ ] **T16: Redirect Thumbnails and downloads to cacheable presigned URLs (R4.1, R4.4)**
  - Acceptance:
    - `signGetUrl` takes a fixed signing time.
    - `GET /objects/content?delivery=redirect` returns a 302 to a URL signed at the start of the hour with a 2-hour expiry, and sends `Cache-Control: private, max-age=<seconds left>`.
    - In demo mode it falls back to streaming.
  - Verify (tests first): the same URL within the hour, a different URL in the next hour, the correct max-age, the demo fallback.
  - Files: `server/src/storage/{storage,r2-s3}.ts`, `server/src/routes/v1/objects.ts`, `server/test/presign.test.ts`. Size: M. Depends on: T7.

- [ ] **T17: 304 for unchanged Previews (R4.2)**
  - Acceptance:
    - `If-None-Match` is passed to R2. A 304 is passed back without a body.
    - The adapter's `fetch` accepts a 304.
  - Verify (tests first): a matching ETag returns 304, a changed one returns 200. Check `curl` with `If-None-Match`.
  - Files: `server/src/storage/r2-s3.ts`, `server/src/routes/v1/objects.ts`, `server/test/objects-content.test.ts`. Size: S. Depends on: T16.

- [ ] **T18: Use the redirect for Thumbnails and downloads, and allow R2 images in the CSP (R4.1, R4.3)**
  - Acceptance:
    - `file-grid` Thumbnails and the download action use `delivery=redirect`.
    - The management CSP `img-src` includes the R2 endpoint origin, in both `security-headers.ts` and `vercel.json`.
    - The share gateway CSP is unchanged.
  - Verify: Browser with the console showing no CSP errors. A second visit to the 300-photo Folder sends 0 Thumbnail bytes through the app (Network panel: from the browser cache).
  - Files: `frontend/src/features/files/file-grid.tsx`, `frontend/src/lib/api.ts`, `server/src/middleware/security-headers.ts`, `vercel.json`. Size: S. Depends on: T16.

- [ ] **T19: Faster image Previews, and a size check before editing (R4.5, R4.6)**
  - Acceptance:
    - Image Previews use `<img src>`.
    - Skipped Previews are aborted. The next and previous images are prefetched.
    - The size check uses `entry.size`, with no metadata call.
    - The editor checks the size before downloading, using the cached settings query.
  - Verify: Step through 20 images in the browser. Skipped requests show as cancelled, and stepping feels instant. Opening a file over the limit makes no content request.
  - Files: `frontend/src/features/preview/preview-sheet.tsx`, `frontend/src/features/editor/editor-dialog.tsx`. Size: S. Depends on: T17.

### Checkpoint E: Delivery

- [ ] Thumbnail target met, no CSP errors, demo mode works. Review with you.

## Phase 6: P1 (R5)

- [x] **T20: Load grants once per request (R5.1)**
  - Acceptance: `can` memoizes the user's grants per request. `/delete` and `/zip` with N keys run 1 grants query.
  - Verify (tests first): a fake db counts queries.
  - Files: `server/src/services/authz.ts`, `server/src/routes/v1/objects.ts`, `server/test/authz.test.ts`. Size: S. Depends on: T1.

- [ ] **T21: Stream the bulk zip on the server (R5.2 server)**
  - Acceptance:
    - `/objects/zip` accepts form-encoded and JSON bodies, and streams a `client-zip` archive while fetching 4 files at a time.
    - The maximum is 2 GiB, and the admin setting can lower it.
    - Peak memory stays flat (it doesn't grow with archive size).
  - Verify (tests first): archive contents, the size limit. Then bench zip time and peak RSS against the baseline.
  - Files: `server/src/services/archive.ts`, `server/src/routes/v1/objects.ts`, `shared/src/schemas/settings.ts`, `server/package.json`, `server/test/archive.test.ts`. Size: M. Depends on: T20.

- [ ] **T22: Save the zip straight to disk (R5.2 client)**
  - Acceptance: Bulk download submits a hidden same-origin `<form method="POST">`. No `res.blob()`.
  - Verify: Download a 500 MB selection. Browser memory stays flat, and the download shows progress immediately.
  - Files: `frontend/src/pages/browser.tsx`, `frontend/src/lib/api.ts`. Size: S. Depends on: T21.

- [x] **T23: Shared media plays and seeks without a 429 (R5.3)**
  - Acceptance:
    - The signed transfer cookie is checked before the rate limit. Follow-up range requests aren't counted.
    - The share dialog suggests redirect delivery for video and audio.
  - Verify (tests first): 60 range requests with a valid cookie get no 429, and without the cookie the limit still applies. Then seek a shared video by hand.
  - Files: `server/src/share-gateway/routes.ts`, `server/test/share-gateway.test.ts`, `frontend/src/features/shares/share-dialog.tsx`. Size: S. Depends on: T1.

- [x] **T24: Send email after the response (R5.4)**
  - Acceptance:
    - A `runAfterResponse` helper is on `c.var`. Node uses an unawaited promise with `.catch`, and Vercel uses `waitUntil`.
    - forgot-password does its existing-account work (token, email, audit) after the response.
    - Password-changed emails are sent after the response. Invite and admin reset emails are waited for, so the admin sees a failure (changed after review).
  - Verify (tests first): the handler returns before the email resolves, and both branches respond with the same shape. Then time `/password/forgot` for an existing and a missing email (difference within noise).
  - Files: `server/src/types.ts`, `server/src/app.ts`, `server/src/entry/{node,vercel}.ts`, `server/src/routes/v1/auth.ts` (and `account.ts`/`admin.ts` call sites). Size: M. Depends on: T1.

- [x] **T25: Query freshness defaults (R5.5)**
  - Acceptance:
    - The listing stays fresh for 30 s with no refetch on window focus.
    - Buckets, settings and the current user stay fresh for 5 minutes.
    - The folder picker uses the `["listing", …]` key.
  - Verify: `use-listing.test.tsx` stays green. Switching tabs and back makes no listing request (Network panel).
  - Files: `frontend/src/main.tsx`, `frontend/src/hooks/use-listing.ts`, `frontend/src/features/files/folder-picker.tsx`. Size: S. Depends on: T1.

- [x] **T26: Responsive filter typing and row selection (R5.6)**
  - Acceptance:
    - Sorting is memoized on data and sort only, and filtering runs after it.
    - The filter input uses `useDeferredValue`.
    - `FileRow` is memoized with stable callbacks.
    - `RelativeTime` formats its tooltip text only when the tooltip opens.
  - Verify: `listing-filters.test.ts` stays green. Profiler: typing in a 10,000-entry Folder shows no frame over 50 ms, and selecting a row re-renders one row.
  - Files: `frontend/src/pages/browser.tsx`, `frontend/src/features/files/{view-options,file-table}.ts(x)`, `frontend/src/components/relative-time.tsx`. Size: M. Depends on: T25.

### Checkpoint F: P1

- [ ] All tests green. Each change measured or justified in `PERF.md`. Demo mode works. Review with you.

## Phase 7: P2 and wrap-up (R6)

- [x] **T27: Prune rate limits, share transfers and upload sessions (R6.1)**
  - Acceptance: The cron deletes `rate_limits` rows more than 1 day past their window, `share_transfers` older than 30 days, and finished, aborted or expired `upload_sessions` older than 7 days. It returns the counts.
  - Verify (tests first): fake-db counts. Then run `/internal/cron` locally.
  - Files: `server/src/jobs/retention.ts`, `server/src/routes/v1/internal.ts`, `server/test/retention.test.ts`. Size: S. Depends on: T1.

- [x] **T28: Audit retention setting (R6.1)**
  - Acceptance:
    - The new admin setting **audit retention days** defaults to 365, with 0 meaning keep forever.
    - The cron prunes older `audit_events`.
    - The setting is shown in the admin settings page and in the demo admin fixture.
  - Verify (tests first): the settings schema and pruning with 0 or N. Then edit the setting in `pnpm dev`.
  - Files: `shared/src/schemas/settings.ts`, `server/src/services/settings.ts`, `server/src/jobs/retention.ts`, `frontend/src/pages/admin/settings.tsx`, `server/src/demo/admin.ts`. Size: M. Depends on: T27.

- [ ] **T29: Measure the audit log query (R6.2)**
  - Acceptance:
    - `EXPLAIN ANALYZE` on 100k seeded `audit_events` rows, for the page query, the count, and a search, is recorded in `PERF.md`.
    - Code changes only if a search takes over 200 ms. That would be a new task, raised with you first.
  - Verify: The plans are recorded.
  - Files: `PERF.md`, `scripts/perf/seed-audit.mjs`. Size: S. Depends on: T28.

- [x] **T30: Pooler-safe Postgres on Vercel (R6.3)**
  - Acceptance: `prepare: false` when `VERCEL` is set. `docs/deploy-vercel.md` requires the pooled connection string.
  - Verify: Unit test of the client options, or by reading the code. The docs are updated.
  - Files: `server/src/db/client.ts`, `docs/deploy-vercel.md`. Size: XS. Depends on: T1.

- [ ] **T31: Update the docs for the new behaviour**
  - Acceptance:
    - `CLAUDE.md` and the deploy docs describe `sign-parts`, the single-PUT path, the redirect delivery and CSP, the streaming zip and its limits, retention, and "run after response".
    - `PERF.md` has the final results table.
    - The spec's status is set to implemented.
  - Verify: Read the docs against the code.
  - Files: `CLAUDE.md`, `docs/deploy-dokploy.md`, `docs/deploy-vercel.md`, `PERF.md`, `docs/specs/performance.md`. Size: S. Depends on: T2–T30.

### Final checkpoint

- [ ] Every spec success criterion is met, or has a recorded reason it wasn't.
- [ ] An OCR delegation review of the branch's diff has run, with coverage accounted for and findings fixed.
- [ ] Review with you. No push or PR unless you ask.
