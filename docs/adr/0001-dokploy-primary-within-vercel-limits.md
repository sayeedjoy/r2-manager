# Dokploy is the primary target, but every change stays within Vercel's limits

The app is tuned for a long-running Dokploy (Docker) deployment, yet it must keep working on Vercel. So request handlers stay serverless-safe: folder operations and other bulk work run in bounded, cursor-resumable batches that finish well inside a Vercel function's time limit, file bytes go browser-to-R2 rather than through a function body, and nothing relies on a long-lived process (in-memory queues, background timers). Dokploy-only concerns, like compressing and caching the built frontend, live in the Node entry point.

## Considered Options

- **Dokploy only, using long-running jobs**: simpler bulk operations, but it drops Vercel as a deploy option.
- **Vercel only**: Vercel already handles compression and asset caching, but that's not where the main instance runs.
