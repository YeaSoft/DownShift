import { strings } from "../i18n";

export interface ErrorSummary {
  title: string;
  hint: string;
}

export function summarizeYtDlpError(
  errorMessage: string | null | undefined,
  logs: string[]
): ErrorSummary | null {
  const combined = `${errorMessage ?? ""}\n${logs.slice(-40).join("\n")}`.toLowerCase();
  if (!combined.trim()) return null;

  const s = strings.errorSummaries;

  if (
    combined.includes("sign in to confirm") ||
    combined.includes("not a bot") ||
    combined.includes("age-restricted") ||
    combined.includes("private video") ||
    combined.includes("cookies") ||
    combined.includes("http error 403")
  ) {
    return { title: s.authTitle, hint: s.authHint };
  }

  if (
    combined.includes("not available in your country") ||
    combined.includes("geo-restricted") ||
    combined.includes("georestricted") ||
    combined.includes("uploader has not made this video available in your country")
  ) {
    return { title: s.geoTitle, hint: s.geoHint };
  }

  if (
    combined.includes("ffmpeg is not installed") ||
    combined.includes("ffprobe and ffmpeg not found") ||
    combined.includes("ffmpeg not found") ||
    combined.includes("postprocessing:")
  ) {
    return { title: s.ffmpegTitle, hint: s.ffmpegHint };
  }

  if (
    combined.includes("unable to download") ||
    combined.includes("connection reset") ||
    combined.includes("timed out") ||
    combined.includes("nameresolutionerror") ||
    combined.includes("ssl:")
  ) {
    return { title: s.networkTitle, hint: s.networkHint };
  }

  if (
    combined.includes("unsupported url") ||
    combined.includes("video unavailable") ||
    combined.includes("http error 404")
  ) {
    return { title: s.unavailableTitle, hint: s.unavailableHint };
  }

  return null;
}
