import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { compressResponses, staticCacheControl } from "../src/middleware/static-delivery";

const big = "x".repeat(4096);

function appWith(path: string, contentType: string) {
  const app = new Hono();
  app.use("*", compressResponses());
  app.get(path, (c) => c.body(big, 200, { "content-type": contentType }));
  return app;
}

describe("compressResponses (R1.3)", () => {
  it("gzips JSON API responses", async () => {
    const res = await appWith("/api/v1/buckets", "application/json").request("/api/v1/buckets", {
      headers: { "accept-encoding": "gzip" },
    });
    expect(res.headers.get("content-encoding")).toBe("gzip");
  });

  it("gzips built frontend assets", async () => {
    const res = await appWith("/assets/index-abc.js", "text/javascript").request(
      "/assets/index-abc.js",
      {
        headers: { "accept-encoding": "gzip" },
      },
    );
    expect(res.headers.get("content-encoding")).toBe("gzip");
  });

  it("leaves user files served by /objects/content alone, even when they're text", async () => {
    const res = await appWith("/api/v1/objects/content", "text/csv").request(
      "/api/v1/objects/content",
      {
        headers: { "accept-encoding": "gzip" },
      },
    );
    expect(res.headers.get("content-encoding")).toBeNull();
  });

  it("leaves share-link downloads alone", async () => {
    const res = await appWith("/s/token", "text/plain").request("/s/token", {
      headers: { "accept-encoding": "gzip" },
    });
    expect(res.headers.get("content-encoding")).toBeNull();
  });
});

describe("staticCacheControl (R1.4)", () => {
  it("caches hashed assets for a year, immutably", () => {
    expect(staticCacheControl("../frontend/dist/assets/index-DZ9KF0sP.js")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  it("makes the browser revalidate index.html and other unhashed files", () => {
    expect(staticCacheControl("../frontend/dist/index.html")).toBe("no-cache");
    expect(staticCacheControl("../frontend/dist/favicon.ico")).toBe("no-cache");
  });
});
