/** Hands a promise to the platform so it outlives the response (Vercel's `waitUntil`). */
export type WaitUntil = (promise: Promise<unknown>) => void;

/** Runs `task` after the response, without waiting for it. A failure is logged, never thrown. */
export type RunAfterResponse = (label: string, task: () => Promise<unknown>) => void;

/**
 * R5.4: work the response doesn't depend on (sending email, mostly) runs after it.
 * - Node (Dokploy): the process stays up, so an unawaited promise is enough.
 * - Vercel: the function may be frozen once the response is sent, so the promise also goes to `waitUntil`.
 * Failures are logged with the request's correlation id, because nobody is left to show them to.
 */
export function afterResponseRunner(
  correlationId: string,
  waitUntil?: WaitUntil,
): RunAfterResponse {
  return (label, task) => {
    const run = Promise.resolve()
      .then(task)
      .then(
        () => undefined,
        (err: unknown) => {
          console.error(`[${correlationId}] ${label} failed`, err);
        },
      );
    waitUntil?.(run);
  };
}
