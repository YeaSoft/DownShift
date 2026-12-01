import { describe, expect, it } from "vitest";
import { summarizeYtDlpError } from "./errorSummary";

describe("summarizeYtDlpError", () => {
  it("detects authentication/cookie errors", () => {
    const res = summarizeYtDlpError("exit code 1", [
      "ERROR: [youtube] Sign in to confirm you're not a bot.",
    ]);
    expect(res?.title).toContain("Authentication");
  });

  it("detects geo-restricted errors", () => {
    const res = summarizeYtDlpError(null, [
      "ERROR: This video is not available in your country.",
    ]);
    expect(res?.title).toContain("Geo-Restricted");
  });

  it("detects missing ffmpeg errors", () => {
    const res = summarizeYtDlpError(null, [
      "ERROR: You have requested merging of multiple formats but ffmpeg is not installed.",
    ]);
    expect(res?.title).toContain("FFmpeg");
  });

  it("returns null when no known pattern matches", () => {
    expect(summarizeYtDlpError("unknown failure", ["some log"])).toBeNull();
  });
});
