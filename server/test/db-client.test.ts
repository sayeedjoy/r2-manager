import { describe, expect, it } from "vitest";
import { postgresOptions } from "../src/db/client";

// R6.3: Vercel goes through a transaction-mode pooler, which can't keep a prepared statement between queries.
describe("postgresOptions", () => {
  it("uses one connection and no prepared statements on Vercel", () => {
    expect(postgresOptions(true)).toMatchObject({ max: 1, idle_timeout: 20, prepare: false });
  });

  it("keeps a pool of 10 and prepared statements on a long-lived Node process", () => {
    const options = postgresOptions(false);
    expect(options.max).toBe(10);
    expect(options.prepare).not.toBe(false);
  });
});
