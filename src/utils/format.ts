export function formatDuration(seconds?: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatBytes(bytes?: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) {
    return "—";
  }
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith("http://") || trimmed.startsWith("https://");
}

export function extractDroppedUrl(uriList: string, plainText: string): string | null {
  const candidates = [
    ...uriList
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#")),
    plainText.trim(),
  ];

  for (const candidate of candidates) {
    if (isValidHttpUrl(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function resolveOutputExtensionHint(config: {
  extract_audio: boolean;
  audio_format: string;
  recode_video: string;
  remux_video: string;
  merge_output_format: string;
}): string {
  if (config.extract_audio) {
    return `.${config.audio_format}`;
  }
  if (config.recode_video.trim()) {
    return `.${config.recode_video.trim()}`;
  }
  if (config.remux_video.trim()) {
    return `.${config.remux_video.trim()}`;
  }
  if (config.merge_output_format && config.merge_output_format !== "auto") {
    return `.${config.merge_output_format}`;
  }
  return ".%(ext)s";
}
