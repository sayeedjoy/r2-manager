import { describe, expect, it } from "vitest";
import { bucketAppearanceSchema } from "@r2-manager/shared";
import type { Database } from "../src/db/client";
import { getBucketAppearance, setBucketAppearance } from "../src/services/bucket-appearance";

function fakeDb(initial: unknown) {
  let stored = initial;
  const db = {
    query: {
      appSettings: {
        findFirst: async () => (stored === undefined ? undefined : { value: stored }),
      },
    },
    insert: () => ({
      values: (row: { value: unknown }) => ({
        onConflictDoUpdate: async () => {
          stored = row.value;
        },
      }),
    }),
  } as unknown as Database;
  return { db, stored: () => stored };
}

// FILE-01: an admin can give each bucket its own icon and color.
describe("bucket appearance", () => {
  it("accepts only the listed icons and colors", () => {
    expect(bucketAppearanceSchema.parse({ icon: "archive", color: "teal" })).toEqual({
      icon: "archive",
      color: "teal",
    });
    expect(() => bucketAppearanceSchema.parse({ icon: "<svg>", color: "teal" })).toThrow();
    expect(() => bucketAppearanceSchema.parse({ icon: "archive", color: "#ff0000" })).toThrow();
  });

  it("drops malformed stored entries instead of failing the bucket list", async () => {
    const { db } = fakeDb({ media: { icon: "image", color: "blue" }, junk: { icon: "nope" } });
    expect(await getBucketAppearance(db)).toEqual({ media: { icon: "image", color: "blue" } });
  });

  it("sets one bucket and resets it without touching the others", async () => {
    const { db, stored } = fakeDb({ media: { icon: "image", color: "blue" } });
    await setBucketAppearance(db, "backup", { icon: "archive", color: "amber" });
    expect(stored()).toEqual({
      media: { icon: "image", color: "blue" },
      backup: { icon: "archive", color: "amber" },
    });
    await setBucketAppearance(db, "media", null);
    expect(stored()).toEqual({ backup: { icon: "archive", color: "amber" } });
  });
});
