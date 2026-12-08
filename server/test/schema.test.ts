import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { uploadSessions } from "../src/db/schema";

describe("upload_sessions schema", () => {
  // XFER-03: the default upload limit is 5 GiB, past a 32-bit integer's ~2 GiB ceiling.
  it("stores the upload size as a 64-bit integer", () => {
    const size = getTableConfig(uploadSessions).columns.find((c) => c.name === "size");
    expect(size?.getSQLType()).toBe("bigint");
  });
});
