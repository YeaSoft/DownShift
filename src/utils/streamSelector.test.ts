import { describe, expect, it } from "vitest";
import type { StreamFormat, StreamRules } from "../types";
import {
  friendlyCodecLabel,
  selectStreamsByRules,
  sortAudioFormats,
} from "./streamSelector";

function makeFormat(overrides: Partial<StreamFormat>): StreamFormat {
  return {
    format_id: "id",
    ext: "mp4",
    kind: "video_only",
    vcodec: null,
    acodec: null,
    resolution: null,
    width: null,
    height: null,
    fps: null,
    tbr: null,
    vbr: null,
    abr: null,
    filesize: null,
    filesize_approx: null,
    format_note: null,
    language: null,
    protocol: null,
    ...overrides,
  };
}

describe("selectStreamsByRules", () => {
  const sampleFormats: StreamFormat[] = [
    makeFormat({ format_id: "v-4k-av1", kind: "video_only", vcodec: "av01.0.12M", height: 2160, vbr: 8000 }),
    makeFormat({ format_id: "v-1080-hev", kind: "video_only", vcodec: "hev1.2.4", height: 1080, vbr: 4000 }),
    makeFormat({ format_id: "v-1080-avc", kind: "video_only", vcodec: "avc1.640028", height: 1080, vbr: 3500 }),
    makeFormat({ format_id: "a-de-high", kind: "audio_only", acodec: "mp4a.40.2", language: "de", abr: 192 }),
    makeFormat({ format_id: "a-de-opus", kind: "audio_only", acodec: "opus", language: "de", abr: 160 }),
    makeFormat({ format_id: "a-de-low", kind: "audio_only", acodec: "mp4a.40.2", language: "de", abr: 96 }),
    makeFormat({ format_id: "a-fr", kind: "audio_only", acodec: "mp4a.40.2", language: "fr", abr: 192 }),
    makeFormat({ format_id: "a-en", kind: "audio_only", acodec: "opus", language: "en", abr: 160 }),
  ];

  it("respects max_height and video codec precedence fallback", () => {
    const rules: StreamRules = {
      mode: "best_video_and_audio",
      max_height: 1080,
      preferred_vcodecs: ["vp9", "hev", "avc"],
      preferred_acodecs: [],
      preferred_audio_langs: ["en"],
      select_all_matching_audio: false,
    };

    const res = selectStreamsByRules(sampleFormats, rules);
    expect(res.selected_video_id).toBe("v-1080-hev");
    expect(res.selected_audio_ids).toEqual(["a-en"]);
  });

  it("selects best track per matching language in multi-audio mode", () => {
    const rules: StreamRules = {
      mode: "best_video_and_audio",
      max_height: null,
      preferred_vcodecs: ["av01"],
      preferred_acodecs: [],
      preferred_audio_langs: ["de", "fr"],
      select_all_matching_audio: true,
    };

    const res = selectStreamsByRules(sampleFormats, rules);
    expect(res.selected_video_id).toBe("v-4k-av1");
    expect(res.selected_audio_ids).toEqual(["a-de-high", "a-fr"]);
  });

  it("respects audio codec precedence with fallback per language", () => {
    const rules: StreamRules = {
      mode: "best_video_and_audio",
      max_height: null,
      preferred_vcodecs: ["av01"],
      preferred_acodecs: ["flac", "opus", "aac"],
      preferred_audio_langs: ["de", "fr"],
      select_all_matching_audio: true,
    };

    const res = selectStreamsByRules(sampleFormats, rules);
    expect(res.selected_audio_ids).toEqual(["a-de-opus", "a-fr"]);
  });

  it("selects only audio in audio_only mode", () => {
    const rules: StreamRules = {
      mode: "audio_only",
      max_height: null,
      preferred_vcodecs: [],
      preferred_acodecs: ["opus", "aac"],
      preferred_audio_langs: [],
      select_all_matching_audio: false,
    };

    const res = selectStreamsByRules(sampleFormats, rules);
    expect(res.selected_video_id).toBeNull();
    expect(res.selected_audio_ids).toEqual(["a-de-opus"]);
  });

  it("prefers shorter format_note over special tracks like Audio Description for the same language", () => {
    const arteFormats: StreamFormat[] = [
      makeFormat({
        format_id: "a-de-ad",
        kind: "audio_only",
        acodec: "mp4a.40.2",
        language: "de",
        format_note: "Deutsch (Audiodeskription)",
        abr: 192,
      }),
      makeFormat({
        format_id: "a-de-main",
        kind: "audio_only",
        acodec: "mp4a.40.2",
        language: "de",
        format_note: "Deutsch",
        abr: 128,
      }),
      makeFormat({
        format_id: "a-fr-comm",
        kind: "audio_only",
        acodec: "mp4a.40.2",
        language: "fr",
        format_note: "Français - Director's commentary",
        abr: 128,
      }),
      makeFormat({
        format_id: "a-fr-main",
        kind: "audio_only",
        acodec: "mp4a.40.2",
        language: "fr",
        format_note: "Français",
        abr: 128,
      }),
    ];

    const rules: StreamRules = {
      mode: "audio_only",
      max_height: null,
      preferred_vcodecs: [],
      preferred_acodecs: ["aac"],
      preferred_audio_langs: ["de", "fr"],
      select_all_matching_audio: true,
    };

    const res = selectStreamsByRules(arteFormats, rules);
    expect(res.selected_audio_ids).toEqual(["a-de-main", "a-fr-main"]);
  });

  it("prefers shorter format_id when format_note is absent (e.g. ARTE Klare Sprache)", () => {
    const arteHlsFormats: StreamFormat[] = [
      makeFormat({
        format_id: "VOA-STA-audio_0-Deutsch__Klare_Sprache_",
        kind: "audio_only",
        acodec: "mp4a.40.2",
        language: "de",
        format_note: null,
        abr: null,
      }),
      makeFormat({
        format_id: "VOA-STA-audio_0-Französisch",
        kind: "audio_only",
        acodec: "mp4a.40.2",
        language: "fr",
        format_note: null,
        abr: null,
      }),
      makeFormat({
        format_id: "VOA-STA-audio_0-Französisch__Klare_Sprache_",
        kind: "audio_only",
        acodec: "mp4a.40.2",
        language: "fr",
        format_note: null,
        abr: null,
      }),
      makeFormat({
        format_id: "VOA-STA-audio_0-Deutsch",
        kind: "audio_only",
        acodec: "mp4a.40.2",
        language: "de",
        format_note: null,
        abr: null,
      }),
    ];

    const rules: StreamRules = {
      mode: "audio_only",
      max_height: null,
      preferred_vcodecs: [],
      preferred_acodecs: ["aac"],
      preferred_audio_langs: ["de", "fr"],
      select_all_matching_audio: true,
    };

    const res = selectStreamsByRules(arteHlsFormats, rules);
    expect(res.selected_audio_ids).toEqual([
      "VOA-STA-audio_0-Deutsch",
      "VOA-STA-audio_0-Französisch",
    ]);
  });

  it("picks highest-bitrate audio deterministically even if a lower-bitrate track has a shorter format_note", () => {
    const formats: StreamFormat[] = [
      makeFormat({
        format_id: "a-low",
        kind: "audio_only",
        acodec: "opus",
        format_note: "low",
        abr: 64,
      }),
      makeFormat({
        format_id: "a-high",
        kind: "audio_only",
        acodec: "opus",
        format_note: "Default (high quality)",
        abr: 192,
      }),
    ];

    const rules: StreamRules = {
      mode: "audio_only",
      max_height: null,
      preferred_vcodecs: [],
      preferred_acodecs: ["opus"],
      preferred_audio_langs: [],
      select_all_matching_audio: false,
    };

    const res = selectStreamsByRules(formats, rules);
    expect(res.selected_audio_ids).toEqual(["a-high"]);
  });
});

describe("sortAudioFormats", () => {
  it("sorts audio streams by bitrate descending, using format_note length as tie-breaker", () => {
    const unsorted: StreamFormat[] = [
      makeFormat({ format_id: "low", kind: "audio_only", format_note: "low", abr: 64 }),
      makeFormat({
        format_id: "high-long-note",
        kind: "audio_only",
        format_note: "English (original)",
        abr: 192,
      }),
      makeFormat({ format_id: "mid", kind: "audio_only", format_note: null, tbr: 128 }),
      makeFormat({
        format_id: "high-short-note",
        kind: "audio_only",
        format_note: "Default",
        abr: 192,
      }),
    ];

    expect(sortAudioFormats(unsorted).map((f) => f.format_id)).toEqual([
      "high-short-note",
      "high-long-note",
      "mid",
      "low",
    ]);
  });
});

describe("friendlyCodecLabel", () => {
  it("maps raw codec IDs to readable labels", () => {
    expect(friendlyCodecLabel("avc1.640028")).toBe("H.264");
    expect(friendlyCodecLabel("hev1.2.4.L123")).toBe("HEVC");
    expect(friendlyCodecLabel("av01.0.12M")).toBe("AV1");
    expect(friendlyCodecLabel("mp4a.40.2")).toBe("AAC");
    expect(friendlyCodecLabel("opus")).toBe("Opus");
  });
});
