import { describe, expect, it } from "vitest";
import { appSettingsSchema } from "@r2-manager/shared";
import type { Database } from "../src/db/client";
import { DEFAULT_SETTINGS, getSettings } from "../src/services/settings";

// R6.1: how long audit events are kept is an admin setting. 0 keeps them forever.
describe("audit retention setting", () => {
  const patch = appSettingsSchema.partial();

  it("accepts 0 (keep forever) and a whole number of days", () => {
    expect(patch.parse({ auditRetentionDays: 0 })).toEqual({ auditRetentionDays: 0 });
    expect(patch.parse({ auditRetentionDays: 365 })).toEqual({ auditRetentionDays: 365 });
  });

  it("rejects negative and fractional days", () => {
    expect(() => patch.parse({ auditRetentionDays: -1 })).toThrow();
    expect(() => patch.parse({ auditRetentionDays: 1.5 })).toThrow();
  });

  it("defaults to 365 days, also for settings saved before the setting existed", async () => {
    expect(DEFAULT_SETTINGS.auditRetentionDays).toBe(365);
    const { auditRetentionDays: _omitted, ...older } = DEFAULT_SETTINGS;
    const db = {
      query: {
        appSettings: {
          findFirst: async () => ({ key: "app", value: { ...older, maxEditorSizeBytes: 1 } }),
        },
      },
    } as unknown as Database;
    const settings = await getSettings(db);
    expect(settings.auditRetentionDays).toBe(365);
    expect(settings.maxEditorSizeBytes).toBe(1);
  });
});
