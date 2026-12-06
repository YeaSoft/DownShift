import type { StreamFormat, StreamRules } from "../types";

export interface StreamSelectionResult {
  selected_combined_id: string | null;
  selected_video_id: string | null;
  selected_audio_ids: string[];
}

export function friendlyCodecLabel(codec: string | null | undefined): string {
  if (!codec || codec === "none") return "—";
  const c = codec.toLowerCase();
  if (c.startsWith("avc1") || c.includes("h264")) return "H.264";
  if (c.startsWith("hev1") || c.startsWith("hvc1") || c.includes("hevc") || c.includes("h265")) {
    return "HEVC";
  }
  if (c.startsWith("av01") || c === "av1") return "AV1";
  if (c.startsWith("vp09") || c.startsWith("vp9")) return "VP9";
  if (c.startsWith("vp8")) return "VP8";
  if (c.startsWith("mp4a")) return "AAC";
  if (c.includes("opus")) return "Opus";
  if (c.includes("vorbis")) return "Vorbis";
  if (c.includes("flac")) return "FLAC";
  if (c.startsWith("ec-3") || c.includes("eac3")) return "EAC3";
  if (c.startsWith("ac-3") || c.includes("ac3")) return "AC3";
  if (c.includes("mp3") || c.startsWith("mp4a.40.34")) return "MP3";
  return codec;
}

function matchesCodecToken(codec: string | null | undefined, token: string): boolean {
  if (!codec) return false;
  const c = codec.toLowerCase();
  const t = token.trim().toLowerCase();
  if (!t) return false;
  if (c.includes(t)) return true;
  if (t === "h264" || t === "avc") return c.startsWith("avc1") || c.includes("h264");
  if (t === "hevc" || t === "h265" || t === "hev") {
    return c.startsWith("hev1") || c.startsWith("hvc1") || c.includes("hevc");
  }
  if (t === "av1" || t === "av01") return c.startsWith("av01") || c === "av1";
  if (t === "vp9") return c.startsWith("vp09") || c.startsWith("vp9");
  if (t === "aac" || t === "mp4a") return c.startsWith("mp4a") || c.includes("aac");
  if (t === "opus") return c.includes("opus");
  if (t === "vorbis") return c.includes("vorbis");
  if (t === "flac") return c.includes("flac");
  if (t === "eac3" || t === "ec-3") return c.startsWith("ec-3") || c.includes("eac3");
  if (t === "ac3" || t === "ac-3") return c.startsWith("ac-3") || c.includes("ac3");
  if (t === "mp3") return c.includes("mp3") || c.startsWith("mp4a.40.34");
  return false;
}

function matchesLanguage(streamLang: string | null | undefined, ruleLang: string): boolean {
  if (!streamLang) return false;
  const s = streamLang.toLowerCase().trim();
  const r = ruleLang.toLowerCase().trim();
  if (!r) return false;
  return s === r || s.startsWith(`${r}-`) || s.startsWith(`${r}_`);
}

export function sortVideoFormats(formats: StreamFormat[]): StreamFormat[] {
  return [...formats].sort((a, b) => {
    const hDiff = (b.height ?? 0) - (a.height ?? 0);
    if (hDiff !== 0) return hDiff;
    const fpsDiff = (b.fps ?? 0) - (a.fps ?? 0);
    if (fpsDiff !== 0) return fpsDiff;
    return (b.vbr ?? b.tbr ?? 0) - (a.vbr ?? a.tbr ?? 0);
  });
}

function audioNoteLength(f: StreamFormat): number {
  return (f.format_note ?? "").trim().length;
}

export function sortAudioFormats(formats: StreamFormat[]): StreamFormat[] {
  return [...formats].sort((a, b) => {
    const brDiff = (b.abr ?? b.tbr ?? 0) - (a.abr ?? a.tbr ?? 0);
    if (brDiff !== 0) return brDiff;
    const noteLenDiff = audioNoteLength(a) - audioNoteLength(b);
    if (noteLenDiff !== 0) return noteLenDiff;
    if (a.language && b.language && a.language === b.language) {
      return a.format_id.length - b.format_id.length;
    }
    return 0;
  });
}

function sortSameLanguageAudio(formats: StreamFormat[]): StreamFormat[] {
  return [...formats].sort((a, b) => {
    const noteLenDiff = audioNoteLength(a) - audioNoteLength(b);
    if (noteLenDiff !== 0) return noteLenDiff;
    const brDiff = (b.abr ?? b.tbr ?? 0) - (a.abr ?? a.tbr ?? 0);
    if (brDiff !== 0) return brDiff;
    return a.format_id.length - b.format_id.length;
  });
}

function pickBestVideo(
  candidates: StreamFormat[],
  rules: StreamRules
): StreamFormat | null {
  if (candidates.length === 0) return null;

  const heightFiltered =
    rules.max_height != null
      ? candidates.filter((f) => f.height == null || f.height <= rules.max_height!)
      : candidates;
  const pool = sortVideoFormats(
    heightFiltered.length > 0 ? heightFiltered : candidates
  );

  for (const token of rules.preferred_vcodecs) {
    const matched = pool.filter((f) => matchesCodecToken(f.vcodec, token));
    if (matched.length > 0) {
      return matched[0];
    }
  }
  return pool[0];
}

function pickBestAudioForPool(
  sortedPool: StreamFormat[],
  preferredAcodecs: string[]
): StreamFormat | null {
  if (sortedPool.length === 0) return null;
  for (const token of preferredAcodecs) {
    const matched = sortedPool.find((f) => matchesCodecToken(f.acodec, token));
    if (matched) return matched;
  }
  return sortedPool[0];
}

function pickAudioIds(
  audioStreams: StreamFormat[],
  rules: StreamRules
): string[] {
  const sorted = sortAudioFormats(audioStreams);
  if (sorted.length === 0) return [];
  const preferredAcodecs = rules.preferred_acodecs ?? [];

  if (rules.preferred_audio_langs.length === 0) {
    const best = pickBestAudioForPool(sorted, preferredAcodecs);
    return best ? [best.format_id] : [];
  }

  if (rules.select_all_matching_audio) {
    const pickedIds: string[] = [];
    for (const lang of rules.preferred_audio_langs) {
      const langPool = sortSameLanguageAudio(
        sorted.filter((f) => matchesLanguage(f.language, lang))
      );
      const bestForLang = pickBestAudioForPool(langPool, preferredAcodecs);
      if (bestForLang && !pickedIds.includes(bestForLang.format_id)) {
        pickedIds.push(bestForLang.format_id);
      }
    }
    if (pickedIds.length > 0) return pickedIds;
    const fallback = pickBestAudioForPool(sorted, preferredAcodecs);
    return fallback ? [fallback.format_id] : [];
  }

  for (const lang of rules.preferred_audio_langs) {
    const langPool = sortSameLanguageAudio(
      sorted.filter((f) => matchesLanguage(f.language, lang))
    );
    const bestForLang = pickBestAudioForPool(langPool, preferredAcodecs);
    if (bestForLang) {
      return [bestForLang.format_id];
    }
  }
  const fallback = pickBestAudioForPool(sorted, preferredAcodecs);
  return fallback ? [fallback.format_id] : [];
}

export function selectStreamsByRules(
  formats: StreamFormat[],
  rules?: StreamRules | null
): StreamSelectionResult {
  const empty: StreamSelectionResult = {
    selected_combined_id: null,
    selected_video_id: null,
    selected_audio_ids: [],
  };
  if (!rules || rules.mode === "none") {
    return empty;
  }

  const videos = formats.filter((f) => f.kind === "video_only");
  const audios = formats.filter((f) => f.kind === "audio_only");
  const combined = formats.filter((f) => f.kind === "combined");

  if (rules.mode === "audio_only") {
    return {
      selected_combined_id: null,
      selected_video_id: null,
      selected_audio_ids: pickAudioIds(audios, rules),
    };
  }

  if (rules.mode === "best_combined") {
    const bestCombined = pickBestVideo(combined, rules);
    if (bestCombined) {
      return {
        selected_combined_id: bestCombined.format_id,
        selected_video_id: null,
        selected_audio_ids: [],
      };
    }
    // Fallback to video + audio if site only offers separate streams
  }

  const bestVideo = pickBestVideo(videos, rules);
  const selectedAudios = pickAudioIds(audios, rules);

  if (bestVideo || selectedAudios.length > 0) {
    return {
      selected_combined_id: null,
      selected_video_id: bestVideo?.format_id ?? null,
      selected_audio_ids: selectedAudios,
    };
  }

  const fallbackCombined = pickBestVideo(combined, rules);
  return {
    selected_combined_id: fallbackCombined?.format_id ?? null,
    selected_video_id: null,
    selected_audio_ids: [],
  };
}
