import { describe, expect, it } from "vitest";
import {
  extractDroppedUrl,
  formatBytes,
  formatDuration,
  resolveOutputExtensionHint,
} from "./format";

describe("formatDuration", () => {
  it("formats minutes and hours cleanly", () => {
    expect(formatDuration(95)).toBe("01:35");
    expect(formatDuration(3661)).toBe("1:01:01");
    expect(formatDuration(null)).toBe("—");
  });
});

describe("formatBytes", () => {
  it("formats file sizes into human units", () => {
    expect(formatBytes(1024 * 1024 * 15)).toBe("15.0 MB");
    expect(formatBytes(null)).toBe("—");
  });
});

describe("extractDroppedUrl", () => {
  it("extracts valid http(s) URLs from uri-list or plain text", () => {
    expect(
      extractDroppedUrl("# comment\nhttps://www.arte.tv/de/videos/128061-000-A/\n", "")
    ).toBe("https://www.arte.tv/de/videos/128061-000-A/");
    expect(extractDroppedUrl("", "https://youtu.be/HciQuGyjL9I")).toBe(
      "https://youtu.be/HciQuGyjL9I"
    );
    expect(extractDroppedUrl("", "not-a-url")).toBeNull();
  });
});

describe("resolveOutputExtensionHint", () => {
  it("derives extension hint from format settings", () => {
    expect(
      resolveOutputExtensionHint({
        extract_audio: true,
        audio_format: "mp3",
        recode_video: "",
        remux_video: "",
        merge_output_format: "mkv",
      })
    ).toBe(".mp3");
    expect(
      resolveOutputExtensionHint({
        extract_audio: false,
        audio_format: "mp3",
        recode_video: "",
        remux_video: "mkv",
        merge_output_format: "auto",
      })
    ).toBe(".mkv");
    expect(
      resolveOutputExtensionHint({
        extract_audio: false,
        audio_format: "mp3",
        recode_video: "",
        remux_video: "",
        merge_output_format: "auto",
      })
    ).toBe(".%(ext)s");
  });
});
