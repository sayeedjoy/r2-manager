import { describe, expect, it } from "vitest";
import { bucketAppearanceSchema, folderColorRequestSchema } from "@r2-manager/shared";
import type { Database } from "../src/db/client";
import {
  getBucketAppearance,
  getFolderColors,
  setBucketAppearance,
  setFolderColor,
  visibleFolderColors,
} from "../src/services/bucket-appearance";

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
  it("accepts only the listed icons, and named or six-digit hex colors", () => {
    expect(bucketAppearanceSchema.parse({ icon: "archive", color: "teal" })).toEqual({
      icon: "archive",
      color: "teal",
    });
    expect(() => bucketAppearanceSchema.parse({ icon: "<svg>", color: "teal" })).toThrow();
    expect(bucketAppearanceSchema.parse({ icon: "archive", color: "#FF00aa" })).toEqual({
      icon: "archive",
      color: "#ff00aa",
    });
    for (const color of ["#fff", "ff0000", "#ff00001", "#gg0000", "red;", "url(x)", "purple"])
      expect(() => bucketAppearanceSchema.parse({ icon: "archive", color })).toThrow();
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

// FILE-01: folders can carry a color too.
describe("folder colors", () => {
  it("sets and clears a folder's color, dropping the bucket once it has none", async () => {
    const { db, stored } = fakeDb(undefined);
    await setFolderColor(db, "backup", "db/", "teal");
    await setFolderColor(db, "backup", "logs/", "red");
    expect(stored()).toEqual({ backup: { "db/": "teal", "logs/": "red" } });
    await setFolderColor(db, "backup", "db/", null);
    await setFolderColor(db, "backup", "logs/", null);
    expect(stored()).toEqual({});
  });

  it("accepts a custom hex color in the request, lowercased", () => {
    expect(
      folderColorRequestSchema.parse({ bucket: "backup", prefix: "db/", color: "#ABCDEF" }).color,
    ).toBe("#abcdef");
    expect(() =>
      folderColorRequestSchema.parse({ bucket: "backup", prefix: "db/", color: "#abc" }),
    ).toThrow();
  });

  it("drops malformed stored entries", async () => {
    const { db } = fakeDb({
      backup: { "db/": "teal", "no-slash": "red", "x/": "#fff", "y/": "#12ab34", "z/": "#12AB34;" },
      junk: 4,
    });
    expect(await getFolderColors(db)).toEqual({ backup: { "db/": "teal", "y/": "#12ab34" } });
  });

  it("shows a user only the folders their grants reach", () => {
    const colors = {
      backup: { "a/": "red" as const, "a/b/": "blue" as const, "z/": "teal" as const },
      media: { "x/": "pink" as const },
    };
    expect(visibleFolderColors(colors, [{ bucket: "backup", prefix: "a/" }])).toEqual({
      backup: { "a/": "red", "a/b/": "blue" },
    });
    expect(visibleFolderColors(colors, [{ bucket: "media", prefix: "" }])).toEqual({
      media: { "x/": "pink" },
    });
  });
});
