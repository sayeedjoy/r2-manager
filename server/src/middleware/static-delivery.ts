import type { MiddlewareHandler } from "hono";
import { compress } from "hono/compress";

/**
 * R1.3 (Dokploy): gzips the built frontend and JSON API responses. Vercel's edge already compresses,
 * so only the Node entry uses this. User files are left alone: /objects/content and share links
 * serve whatever is in the bucket, and compressing a large CSV or log on every download costs CPU
 * for bytes that are often already compressed or fetched by range.
 */
export function compressResponses(): MiddlewareHandler {
  const gzip = compress();
  return (c, next) => {
    const path = c.req.path;
    if (path.startsWith("/s/") || path === "/api/v1/objects/content") return next();
    return gzip(c, next);
  };
}

/**
 * R1.4: Vite puts a content hash in every file under /assets/, so a changed file gets a new URL and
 * these can be cached for good. Anything else (index.html, favicons) must be revalidated, or a deploy
 * would leave browsers on a stale index.html pointing at assets that no longer exist.
 */
export function staticCacheControl(filePath: string): string {
  return /[\\/]assets[\\/]/.test(filePath) ? "public, max-age=31536000, immutable" : "no-cache";
}
