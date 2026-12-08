# Implementation Plan: Performance pass, V1

Source spec: [docs/specs/performance.md](../docs/specs/performance.md)
Task list: [tasks/todo.md](todo.md)

## Overview

Make the app faster on three things a user notices: first load, large uploads, and large **Folder** operations. Then fix the P1 and P2 items. Work happens on the `perf/pass-1` branch, one commit per task. Every `perf:` change is measured before and after against the `r2m-perf-test` bucket and recorded in `PERF.md`. A change that makes no measurable difference is reverted.

## Architecture Decisions

All of these were settled in the 2026-12-07 grilling session. The spec has the full list.

- **Serverless-safe (ADR 0001).** All bulk work stays in bounded, cursor-resumable batches. Nothing relies on a long-lived process.
- **Upload signing.** URLs are signed in batches of up to 20 parts (`sign-parts`), not all up front, because part URLs expire after 15 minutes. Files of at most one part use a single presigned PUT, but keep their upload session for auditing and cleanup.
- **Storage interface changes.** Each change is added to both adapters, and the demo adapter refuses writes as it does today:
  - `deleteMany` returns the keys that failed (R2 reports per-key errors inside a 200 response)
  - `signGetUrl` accepts a fixed signing time
  - new `signPutUrl` for the single-PUT upload path
- **Thumbnail and download delivery.** A redirect to a presigned URL signed with the time rounded down to the hour, so the URL stays the same and the browser can cache it. **Previews** keep streaming and answer 304 when the ETag matches.
- **Folder marker rule.** Server batches skip the top-level **Folder marker**. The client deletes it last, and only when nothing else under the **Folder** failed.
- **Work after the response.** A small "run after the response" helper is provided by each entry point: `waitUntil` on Vercel, an unawaited promise with `.catch` on Node.

## Dependency Graph

```
T1 branch + PERF.md
 ├─ T2 bigint ─────────────────────────────┐
 ├─ T3 CI + check:size ─ T4/T5 lazy ─ T6 Node compress/cache
 └─ T7 perf harness + storage baselines (needs the bucket)
      ├─ T8 sign-parts ─┬─ T10 client multipart ─ T11 upload store ─ T12 panel
      │  T9 single PUT ─┘   (T9 needs T2's migration first)
      ├─ T13 deleteMany results ─ T14 copy/move ─ T15 client entry-ops
      ├─ T16 presigned redirect ─ T18 frontend switch + CSP
      │  T17 304 previews ─ T19 preview/editor client
      └─ T20–T26 P1 (mostly independent of each other)
            └─ T27–T31 P2 + docs ─ final review
```

## Phases

| Phase                 | Tasks   | Needs bucket | Checkpoint                                          |
| --------------------- | ------- | ------------ | --------------------------------------------------- |
| 0. Setup and blockers | T1–T3   | no           | A: CI is green and the bigint migration applies     |
| 1. First load         | T4–T6   | no           | B: first-load JS ≤ 230 KB gzipped, Lighthouse ≥ 90  |
| 2. Baseline           | T7      | **yes**      | Storage baselines recorded in `PERF.md`             |
| 3. Uploads            | T8–T12  | yes          | C: upload targets met, 3 GiB upload succeeds        |
| 4. Folder operations  | T13–T15 | yes          | D: Folder targets met, p95 under 5 s                |
| 5. Delivery           | T16–T19 | yes          | E: second-visit Thumbnail bytes through the app = 0 |
| 6. P1                 | T20–T26 | partly       | F: tests green, each change measured or justified   |
| 7. P2 and wrap-up     | T27–T31 | no           | Final: OCR delegation review, spec success criteria |

## Parallelization

Tasks run one after another in this session, because each one is measured on its own. Possible parallel groups if they're needed later:

- T4–T6 alongside T2
- T13–T15 alongside T16–T19, which touch different files
- most of T20–T26

Measurements must still run one at a time so the numbers can be attributed.

## Risks and Mitigations

| Risk                                                                         | Impact | Mitigation                                                                                                                  |
| ---------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------- |
| The CSP blocks redirected Thumbnails (`img-src 'self' blob: data:`)          | High   | T18 adds the R2 endpoint origin to `security-headers.ts` and `vercel.json`, checked in the browser.                         |
| `deleteMany` treats a 200 response with per-key `<Error>` entries as success | High   | T13 parses the `DeleteResult` body and covers it with a test.                                                               |
| The Folder marker sorts first and gets deleted in batch 1                    | Med    | Server batches skip the top-level marker (T13), and the client deletes it last (T15).                                       |
| Upload parallelism breaks progress, cancel or ETag ordering                  | Med    | Tests for concurrent parts, abort and retries (T10). `complete` sorts parts.                                                |
| R2 CORS doesn't expose `ETag` for presigned single PUTs                      | Med    | Check the bucket CORS in T9/T10. The deploy docs already require ETag to be exposed.                                        |
| Measurement noise (network variance)                                         | Med    | 3 runs and the median, same machine and link, with the spread recorded in `PERF.md`.                                        |
| Vercel's function time limit caps the streaming zip                          | Med    | The admin setting lowers the zip limit; the Vercel value is an open question (spec).                                        |
| Demo mode breaks on new routes or redirects                                  | Low    | Demo refuses non-GET requests already. Redirects fall back to streaming (T16). The existing `demo.test.ts` must stay green. |
| Your uncommitted work gets mixed into the perf commits                       | Med    | T1 starts only after your work is committed. Docs commits stage explicit paths only.                                        |

## Open Questions

- Confirm the speed-up targets after the T7 baseline.
- Zip limit for Vercel deployments: suggested 256 MiB.
