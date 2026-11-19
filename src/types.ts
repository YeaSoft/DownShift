export type BinaryMode = "managed" | "external";
export type ThemeMode = "system" | "light" | "dark";

export interface AppSettings {
  yt_dlp_mode: BinaryMode;
  yt_dlp_external_path: string;
  ffmpeg_mode: BinaryMode;
  ffmpeg_external_path: string;
  default_output_dir: string;
  check_updates_on_launch: boolean;
  theme: ThemeMode;
}

export interface BinaryStatus {
  available: boolean;
  path: string;
  version: string | null;
  error: string | null;
}

export interface CombinedBinaryStatuses {
  yt_dlp: BinaryStatus;
  ffmpeg: BinaryStatus;
}

export interface LatestReleaseInfo {
  tag_name: string;
  download_url: string;
  asset_name: string;
}

export type StreamKind = "combined" | "video_only" | "audio_only";

export interface StreamFormat {
  format_id: string;
  ext: string;
  kind: StreamKind;
  vcodec: string | null;
  acodec: string | null;
  resolution: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  tbr: number | null;
  vbr: number | null;
  abr: number | null;
  filesize: number | null;
  filesize_approx: number | null;
  format_note: string | null;
  language: string | null;
  protocol: string | null;
}

export interface SubtitleTrack {
  lang: string;
  name: string | null;
  exts: string[];
  is_auto: boolean;
}

export interface MediaInfo {
  id: string;
  title: string;
  suggested_filename: string;
  uploader: string | null;
  channel: string | null;
  duration: number | null;
  upload_date: string | null;
  thumbnail: string | null;
  webpage_url: string;
  extractor: string | null;
  formats: StreamFormat[];
  subtitles: SubtitleTrack[];
  has_chapters: boolean;
  chapter_count: number;
}

export interface JobConfig {
  url: string;
  output_dir: string;
  filename: string;
  selected_combined_id: string | null;
  selected_video_id: string | null;
  selected_audio_ids: string[];
}
