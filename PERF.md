# Performance ledger

Every measured attempt from the performance pass ([spec](docs/specs/performance.md), [tasks](tasks/todo.md)), whether it was kept or reverted. Read this before trying an optimization, so an idea that already failed isn't tried again.

## Method

- **Bundle sizes** are deterministic. One production build (`vite build`) per change, read from Vite's output. "First-load JS" is what `dist/index.html` loads before any lazy chunk, gzipped. `frontend/scripts/check-size.mjs` measures it; its numbers come out about 1% lower than Vite's because Node uses a different gzip level.
- **Timings against storage** use the `r2m-perf-test` bucket only. Each is 3 runs on the same machine and connection, reported as the median, with the spread (max − min) alongside. A change is kept only if its gain is larger than the spread.
- A change that makes no measurable difference is **reverted**, and the revert is logged here too.

## First load

| Change | Before → After (first-load JS, gzipped) | Verdict | Why |
|---|---|---|---|
| Baseline | 1,234.03 kB minified / **380.24 kB** gzipped, one chunk | – | No code splitting at all. |
| T4: load admin, account and sign-in routes on demand | 380.24 → **350.36 kB** | kept | −29.9 kB. Ten pages and `input-otp` moved out. |
| T5a: load the six browser dialogs and the Preview on demand; load the toast stack on demand | 350.36 → **238.85 kB** | kept | −111.5 kB. `motion` (~470 kB raw), the Markdown renderer, the dialogs and the date picker moved out. |
| T5b: mark `@r2-manager/shared` as `"sideEffects": false` | 238.85 → **237.68 kB** | kept | −1.2 kB. Small, because `auth.ts` still pulled in zod (see T5c). Costs nothing and lets T5c work. |
| T5c: move the zod-free auth helpers to `shared/src/auth-mode.ts` | 237.68 → **223.66 kB** | kept | −14.0 kB. The first load no longer includes zod or any request schema. |

**Where the remaining 223.66 kB goes** (decoded from the source map, minified bytes): react-dom 202 KB (29.5%), @base-ui/react 173 KB (25.2%), the app's ui components 52 KB, react-router 39 KB, @tanstack/query-core 32 KB, `cn`/tailwind-merge 25 KB, date-fns 21 KB, lucide-react 20 KB. Nearly all of this is the framework that the file browser needs on its first render.

## Dokploy delivery (T6)

Verified with `curl` against the Node entry in demo mode:

| Request | Before | After |
|---|---|---|
| `/assets/index-*.js` | uncompressed, no `Cache-Control` | `gzip`, `public, max-age=31536000, immutable` |
| `/` (`index.html`) | no `Cache-Control` | `no-cache` (under the 1 KB gzip threshold, so sent as is) |
| `/api/v1/auth/status` (JSON) | uncompressed | `gzip` |
| `/api/v1/objects/content` (user file) | uncompressed | uncompressed (excluded on purpose) |

## Uploads, Folder operations, delivery

Waiting on the `r2m-perf-test` bucket (T7).

## P1

| Change | Before → After | Verdict | Why |
|---|---|---|---|
| T20: load grants once per request | Grants queries for a 50-key bulk delete or zip: **50 → 1** (counted in `server/test/authz.test.ts`) | kept | Query count is deterministic. Admins never read grants, before or after. |
| T23: transfer cookie skips the share rate limit | Rate-limit writes for 60 follow-up ranges of one transfer: **60 → 0**, and no 429 while seeking (counted in `server/test/share-gateway.test.ts`) | kept | Requests without a valid cookie for the same share still hit the 30-per-minute limit. The share dialog now preselects redirect delivery for video and audio. First-load JS 221.71 → 221.84 kB. |
| T30: no prepared statements on Vercel | Not timed: this is about compatibility, not speed. Before, a transaction-mode pooler failed with `prepared statement "…" does not exist`; after, it works (options checked in `server/test/db-client.test.ts`) | kept | Lets Vercel use Supabase's transaction pooler, which shares connections across instances best. Dokploy keeps prepared statements and a pool of 10. |
| T27: cron prunes old rate limits, transfers and settled uploads | Not timed: this keeps the tables from growing rather than speeding up a request. `/internal/cron` now reports `pruned: { rateLimits, shareTransfers, uploadSessions }`. Cutoffs and filters are checked in `server/test/retention.test.ts` | kept | Hasn't been run against Postgres yet (Docker was down). Run `/internal/cron` once `pnpm services:up` works. |
| T28: audit retention setting | Not timed: this caps how big the table grows. Admin > Settings > Audit log, default 365 days, 0 keeps events forever. The cron reports `pruned.auditEvents`. Checked in `server/test/{settings,retention}.test.ts` | kept | Hasn't been edited in `pnpm dev` yet (needs Postgres). T29 measures the audit query on 100k rows. |
| T25: query freshness per key | Listing requests when the window regains focus: **1 → 0** (counted in `frontend/src/lib/query-client.test.tsx`). Folder picker on a Folder the browser already listed: **1 → 0** requests (shares the `["listing", …]` key). Settings stay cached 5 min, up from 60 s. Buckets stay cached 5 min, up from 0 | kept | Changes still show up straight away: every change the app makes invalidates the listing, and saving settings invalidates `settings`. `me` stays at Infinity, with explicit invalidation. |
| T24: email after the response | `/password/forgot` for an existing account no longer waits on SMTP: with SMTP stalled, before it was **still waiting after 500 ms**, after it responds straight away (`server/test/after-response.test.ts`). An existing and an unknown email now run the same code before the response (rate limit, mail-configured check) | kept | Not yet timed against real SMTP and Postgres (Docker was down). Mail failures that used to be swallowed by `.catch(() => {})` are now logged with the correlation id. Trade-off: an admin's "send invite or reset" now reports success before the email is sent, so a mail failure shows only in the server log. |
| T26a: sort once, then filter, with the filter text deferred | Cost of one keystroke on 10,000 entries (median of 25 runs, Node): clearing the box **23.51 → 0.10 ms**, first letter **6.90 → 0.83 ms**, `rep` 3.44 → 0.83 ms, a narrow match 1.13 → 1.02 ms | kept | Same order as before: filtering keeps the order, and the sort ends on a name tiebreak. |
| T26b: memoize `FileRow`, format `RelativeTime` tooltips lazily | Not measured | not done | The virtualized list renders only the ~30 visible rows. Showing a gain would need the React profiler in a real browser, and an unmeasured change isn't kept. Revisit if the profiler shows selection lag. |
