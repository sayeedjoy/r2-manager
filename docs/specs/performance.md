# Spec: Performance pass, V1

Status: approved (decisions settled in the 2026-12-07 grilling session)

## Objective

Make R2 Manager feel fast before it gets more users. Nobody has reported a specific slowdown, so this is proactive hardening. Success is judged by three things a user notices:

1. **First load**: how long the file browser takes to become usable.
2. **Large upload**: how long it takes to upload big files, and many small ones.
3. **Large Folder operation**: how long it takes to copy, move or delete a **Folder** with thousands of objects.

A change that moves none of the three waits, except the correctness fixes listed below.

**Deployment:** Dokploy is the main target, and every change must stay within Vercel's limits ([ADR 0001](../adr/0001-dokploy-primary-within-vercel-limits.md)).

**Design scale:** under 20 users, **Folders** of up to 10,000 objects, files up to 5 GiB, and photo **Folders** of a few hundred images.

Terms in bold are defined in [GLOSSARY.md](../../GLOSSARY.md).

## Tech Stack

- **Server:** Hono 4, Drizzle with postgres-js, R2 through its S3 API using aws4fetch, and Vitest. Runs on Node (Dokploy) or as a Vercel function.
- **Frontend:** Vite 8, React 19, TanStack Query 5, React Router 7, Tailwind 4, shadcn on `@base-ui/react`, and Vitest with Testing Library.
- **New dependencies approved for this pass:**
  - `client-zip` (server): builds the bulk zip as a stream.
  - `@vercel/functions` (server): provides `waitUntil` for work after the response on Vercel.

## Commands

```bash
pnpm install
pnpm services:up                                   # local Postgres :5433 + SeaweedFS :8333
pnpm dev                                           # server :8787 + Vite :5173
pnpm check                                         # oxlint + typecheck + tests
pnpm format:check                                  # oxfmt
pnpm build                                         # shared typecheck -> frontend build -> server tsc
pnpm --filter frontend check:size                  # NEW: first-load JS budget (<= 260 KB gzipped)
pnpm --filter server exec vitest run test/<file>.test.ts
pnpm --filter frontend exec vitest run src/<path>.test.ts
pnpm db:generate && pnpm db:migrate                # after editing server/src/db/schema.ts
```

## Project Structure

```
server/src/routes/v1/     thin HTTP handlers (parse -> bucket check -> capability -> service -> audit)
server/src/services/      business logic, no HTTP
server/src/storage/       Storage interface + R2 S3 adapter (demo/storage.ts is the read-only demo adapter)
server/src/entry/         node.ts (Dokploy) and vercel.ts entry points
server/test/              server Vitest suites
frontend/src/features/    feature UI and client logic (upload/, files/, preview/, ...)
frontend/src/pages/       route pages
frontend/scripts/         NEW: check-size.mjs
shared/src/schemas/       zod request/response schemas shared by client and server
docs/specs/               this spec
tasks/                    plan.md, todo.md
PERF.md                   NEW: ledger of every measured attempt, kept or reverted
.github/workflows/ci.yml  NEW: CI
```

## Code Style

Follow the existing code: a doc comment that cites the SRS requirement ID, small functions that take their dependencies as arguments, and `AppError` for failures. Server files use semicolons and the frontend omits them. oxfmt settles any formatting question.

```ts
/**
 * FILE-05: deletes one page of a Folder's objects with a single batch request.
 * Not atomic across the tree; each key's outcome is reported (NFR-09).
 */
export async function deleteTreePage(
  storage: Storage,
  req: TreeOperationRequest,
): Promise<TreeOperationResponse> {
  const listing = await storage.list(req.sourceBucket, req.sourcePrefix, {
    cursor: req.cursor,
    limit: req.batchSize,
  });
  const keys = listing.objects.map((o) => o.key).filter((key) => key !== req.sourcePrefix);
  const failed = await storage.deleteMany(req.sourceBucket, keys);
  // ...
}
```

Commits are one line, `type: what changed (SRS-ID)`. A `perf:` commit also carries its before and after numbers, for example `perf: upload parts 4 at a time (XFER-01) 1 GiB 212s -> 61s`.

## Testing Strategy

- **Server:** Vitest with a fake `Storage`, following the pattern in `server/test/naming.test.ts`.
  - Add a small in-memory fake that accepts writes, for the Folder operation, upload and zip tests. It stays a test helper, not a third adapter.
  - Database-backed code (authz grants, retention) is tested where it can take a fake `db`. Full Postgres-backed tests (PGlite) are out of scope.
- **Frontend:** Vitest with Testing Library and `fetch` mocked. This covers the multipart client (concurrency, retries, the single-request path), the entry-operations module (failure aggregation, the **Folder marker** rule) and the upload store (throttling, concurrency limit).
- **Behaviour changes are test-first:** write a failing test, make it pass, then simplify.
- **Performance claims are measured** against the `r2m-perf-test` bucket and recorded in `PERF.md`:
  - Run each measurement 3 times and take the median.
  - Keep a change only if the gain beats the run-to-run spread.
  - A change that makes no measurable difference is reverted.
- **Bundle:** `check:size` runs in CI. Lighthouse runs by hand against a production build.

## Requirements

### R0. Correctness blockers

- R0.1 Upload session size is stored as a 64-bit integer, so uploads over 2 GiB (up to the 5 GiB default limit) succeed (XFER-03).
- R0.2 CI runs `pnpm check`, `pnpm format:check`, `pnpm build` and `check:size` on every push and pull request.

### R1. First load

- R1.1 Admin, account and sign-in pages load on demand by route. Preview, editor, upload, move/copy, share and metadata dialogs and the date-picker calendar load on demand when opened.
- R1.2 First-load JavaScript is at most 260 KB gzipped, enforced in CI. (Changed from 230 KB on 2026-12-08: the beUI components on the first screen need motion's slim runtime, about 25 KB gzipped, even with their animation features loaded lazily; shrinking the first screen's motion use is a follow-up. Changed from 200 KB on 2026-12-07: react-dom and Base UI alone are over half of what the file browser needs on its first render, so 200 KB was only reachable by lazy-loading the file browser itself, which slows real visits. See PERF.md.)
- R1.3 The Node entry gzips the built frontend and JSON API responses only, never `/api/v1/objects/content` or `/s/*`.
- R1.4 The Node entry caches hashed `/assets/*` with `public, max-age=31536000, immutable` and serves `index.html` with `no-cache`.

### R2. Uploads (XFER-01, XFER-03, XFER-04)

- R2.1 `POST /uploads/sign-parts` signs a range of at most 20 parts in one call and replaces `sign-part`.
- R2.2 A file of at most one part (16 MiB) uses a single presigned PUT. It still gets an upload session, and `complete` checks the object with a HEAD.
- R2.3 Upload signing, `complete` and `abort` re-check the user's `object:write` capability for the session's bucket and key (AUTH-04).
- R2.4 The client keeps 4 parts in flight per file and fetches the next batch of part URLs before it runs out. A part is retried up to 3 times with exponential backoff.
- R2.5 At most 3 files upload at once. The rest wait in a "queued" state.
- R2.6 Pages that only start uploads don't re-render on progress. Progress updates are applied at most every 250 ms. The listing refreshes once when the queue empties, not once per file.
- R2.7 The upload panel renders only visible rows, and its rows don't use layout animation.

### R3. Folder operations (FILE-04, FILE-05, NFR-09)

- R3.1 A tree delete removes each page of up to 1,000 keys with one `deleteMany` request and reports each key's outcome, including per-key errors that R2 returns inside a 200 response.
- R3.2 Tree copy and move handle pages of up to 100 keys, 8 objects at a time. A copy is not followed by a verifying HEAD.
- R3.3 Conflict-free names for `rename` come from one listing of the destination folder, not from one HEAD per candidate name.
- R3.4 The client runs up to 4 entries at a time, keeps going past failures, and finishes with a summary of the keys that failed.
- R3.5 A **Folder marker** is deleted only after everything else under its **Folder** was deleted without failure. Server batches skip the top-level marker; the client deletes it last.
- R3.6 Every tree-op request finishes well inside Vercel's function time limit. Measured: under 5 s at p95 against R2.

### R4. Delivery (XFER-05, PREV-*)

- R4.1 **Thumbnails** and `attachment` downloads get a 302 redirect to a presigned R2 GET URL. The URL is signed with the time rounded down to the hour and expires after 2 hours, so it is identical within that hour and the browser caches it (`Cache-Control: private, max-age=<seconds left in the window>`).
- R4.2 **Previews** keep streaming through the app with the safety headers. They answer `304 Not Modified` when `If-None-Match` matches the object's ETag.
- R4.3 The management CSP allows images from the configured R2 endpoint origin. The share gateway CSP is unchanged.
- R4.4 In demo mode, redirect requests fall back to streaming, because the demo storage can't sign URLs.
- R4.5 Image **Previews** load through `<img src>`. Requests for skipped **Previews** are aborted, and the next and previous images are prefetched. The size check uses the size from the listing, without a separate metadata call.
- R4.6 The editor checks the file size before downloading it (EDIT-01).

### R5. Further fixes (P1)

- R5.1 A request loads the user's grants at most once, however many keys it checks (AUTH-04).
- R5.2 The bulk zip is built as a stream with `client-zip`, fetching 4 files at a time and storing files without recompressing them. It is requested by a form submit, so the browser saves it straight to disk. The maximum is 2 GiB, and the admin setting can lower it, for example on Vercel (XFER-06).
- R5.3 On **Share links**, range requests that carry a valid transfer cookie for the same **Transfer** count against that transfer's own limit (600 a minute) instead of the visitor's 30 a minute. The share dialog suggests the redirect **Delivery mode** for video and audio (SHARE-04).
- R5.4 Email is sent after the response. In forgot-password, everything done for an existing account (token, email, audit) also happens after the response, so both cases take the same time. Failures are logged. The exception is an admin sending an invite or reset: that waits for the email, so the admin sees a failure (changed after review).
- R5.5 Query freshness:
  - the listing stays fresh for 30 s and doesn't refetch on window focus
  - buckets, settings and the current user stay fresh for 5 minutes
  - the folder picker shares the listing's cache key
- R5.6 Typing in the name filter doesn't re-sort, and the filter input is deferred. File rows are memoized, and tooltip text is computed only when the tooltip opens.

### R6. Data growth (P2)

- R6.1 The cron prunes:
  - `rate_limits` rows more than 1 day past their window
  - `share_transfers` older than 30 days
  - finished, aborted or expired `upload_sessions` older than 7 days
  - `audit_events` older than the new admin setting **audit retention days**: default 365, where 0 means keep forever (ADMIN-01, ADMIN-02)
- R6.2 The audit log keeps numbered pages. `EXPLAIN ANALYZE` on 100k seeded rows is recorded in `PERF.md`. An index or a pagination change is added only if a search takes over 200 ms.
- R6.3 On Vercel, prepared statements are turned off, and `docs/deploy-vercel.md` requires the pooled connection string.

## Success Criteria

Targets are judged against the baseline in `PERF.md`, using the `r2m-perf-test` bucket:

- [ ] **First load:**
  - first-load JS at most 260 KB gzipped (baseline: one chunk, 1,234 KB / 380 KB gzipped)
  - Lighthouse performance score of at least 90 for `/login` and the file browser, desktop, production build on Dokploy
- [ ] **Uploads:**
  - one 1 GiB file uploads at least 2× faster than the baseline
  - 500 files of 100 KB upload at least 3× faster than the baseline
  - a small file costs at most 2 API requests plus 1 PUT to R2
  - a 3 GiB upload succeeds
- [ ] **Folder operations:**
  - deleting a **Folder** of 10,000 objects uses at most 10 delete requests to R2 and is at least 5× faster than the baseline
  - copying a **Folder** of 1,000 objects is at least 3× faster
  - p95 tree-op request time is under 5 s
- [ ] **Thumbnails:** a second visit to a 300-photo **Folder** within the hour sends 0 thumbnail bytes through the app and is served from the browser cache.
- [ ] **Correctness and process:**
  - all existing and new tests pass
  - demo mode still works
  - every attempt, kept or reverted, is recorded in `PERF.md`

## Boundaries

- **Always:**
  - follow the route pattern
  - cite SRS IDs
  - write the failing test first for behaviour changes
  - measure before and after every `perf:` change
  - run `pnpm check` before each commit
  - keep demo mode working
- **Ask first:**
  - any schema change beyond R0.1, R2.2 and R6.1
  - any dependency beyond `client-zip` and `@vercel/functions`
  - changing an agreed limit or target
  - pushing or opening a PR
- **Never:**
  - touch any bucket other than `r2m-perf-test`
  - commit `.env.perf` or other secrets
  - weaken or skip a test to get a green run
  - keep an optimization that made no measurable difference

## Out of Scope (Deferred)

- Real thumbnails through Cloudflare Image Transformations. They need a custom domain on the bucket.
- An email outbox table with retries. Sending after the response is enough for now.
- A storage contract test suite and a writable in-memory storage adapter (architecture review, candidate 3).
- One shared authorized-mutation pipeline for route handlers (architecture review, candidate 2).
- Postgres-backed tests with PGlite and a single attempt limiter (architecture review, candidate 4).
- Folder operations that keep running after the tab closes (a server-side job table). Revisit only if users need it.
- Time-boxed tree batches with a "start after this key" cursor. Revisit only if R3.6 fails.

## Open Questions

- The speed-up targets (2×, 3×, 5×) are proposals until the baseline is measured. Confirm or adjust them after Task 2.
- What zip limit should Vercel deployments use, given that their function time limit caps it? Suggested: 256 MiB, documented in `deploy-vercel.md`.
