import { describe, expect, it } from "vitest";
import { strings, t } from "./index";

describe("i18n helper", () => {
  it("interpolates template placeholders cleanly", () => {
    expect(t(strings.app.toolbar.queueCount, { count: 3 })).toBe("Queue (3)");
    expect(t(strings.app.updateBanner, { tag: "2026.01.01" })).toBe(
      "A newer yt-dlp release (2026.01.01) is available. Open Settings to update."
    );
  });

  it("leaves unknown placeholders untouched", () => {
    expect(t("Hello {missing}", {})).toBe("Hello {missing}");
  });
});
