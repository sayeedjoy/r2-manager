import { describe, expect, it } from "vitest";
import { suggestedDeliveryMode } from "@r2-manager/shared";

// R5.3 / SHARE-04: media players seek with many range requests, so the share dialog suggests redirect delivery for them.
describe("suggestedDeliveryMode", () => {
  it("suggests redirect for video and audio by extension", () => {
    for (const key of [
      "clips/a.mp4",
      "a.MOV",
      "b.webm",
      "c.mkv",
      "song.mp3",
      "x.m4a",
      "y.flac",
      "z.wav",
      "w.ogg",
      "v.opus",
    ]) {
      expect(suggestedDeliveryMode(key)).toBe("redirect");
    }
  });

  it("suggests redirect for video and audio by content type when the extension says nothing", () => {
    expect(suggestedDeliveryMode("recording", "video/mp4")).toBe("redirect");
    expect(suggestedDeliveryMode("voice-note", "audio/mpeg")).toBe("redirect");
  });

  it("keeps stream for everything else", () => {
    expect(suggestedDeliveryMode("report.pdf")).toBe("stream");
    expect(suggestedDeliveryMode("photo.jpg", "image/jpeg")).toBe("stream");
    expect(suggestedDeliveryMode("archive", "application/zip")).toBe("stream");
    expect(suggestedDeliveryMode("mp4")).toBe("stream");
  });
});
