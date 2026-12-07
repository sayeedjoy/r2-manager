import { describe, expect, it, vi } from "vitest";
import { can, requireCapability } from "../src/services/authz";
import type { Database } from "../src/db/client";
import type { AuthUser } from "../src/types";

function fakeDb(rows: { bucket: string; prefix: string }[]) {
  const findMany = vi.fn(async () => rows.map((r, i) => ({ id: String(i), userId: "u1", ...r })));
  return { db: { query: { grants: { findMany } } } as unknown as Database, findMany };
}

const editor = (): AuthUser => ({
  id: "u1",
  identity: "e@example.com",
  displayName: "E",
  role: "editor",
});

describe("can (AUTH-04)", () => {
  it("allows a key inside a granted prefix and refuses one outside it", async () => {
    const { db } = fakeDb([{ bucket: "b", prefix: "team/" }]);
    const user = editor();
    await expect(can(db, user, "object:read", { bucket: "b", key: "team/a.txt" })).resolves.toBe(
      true,
    );
    await expect(can(db, user, "object:read", { bucket: "b", key: "other/a.txt" })).resolves.toBe(
      false,
    );
    await expect(
      can(db, user, "object:read", { bucket: "other", key: "team/a.txt" }),
    ).resolves.toBe(false);
  });

  // R5.1: bulk delete and zip check every key; that must not be one grants query per key.
  it("loads a request's grants once, however many keys it checks", async () => {
    const { db, findMany } = fakeDb([{ bucket: "b", prefix: "" }]);
    const user = editor();
    for (let i = 0; i < 50; i++) {
      await requireCapability(db, user, "object:delete", { bucket: "b", key: `k${i}` });
    }
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("loads grants again for the next request", async () => {
    const { db, findMany } = fakeDb([{ bucket: "b", prefix: "" }]);
    // authGate builds a new user object for every request.
    await can(db, editor(), "object:read", { bucket: "b", key: "a" });
    await can(db, editor(), "object:read", { bucket: "b", key: "a" });
    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it("never reads grants for an admin", async () => {
    const { db, findMany } = fakeDb([]);
    await expect(
      can(db, { ...editor(), role: "admin" }, "object:delete", { bucket: "b", key: "a" }),
    ).resolves.toBe(true);
    expect(findMany).not.toHaveBeenCalled();
  });
});
