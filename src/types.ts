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

export type MergeOutputFormat = "auto" | "mp4" | "mkv" | "webm";
export type AudioExtractFormat = "mp3" | "m4a" | "flac" | "opus" | "wav";
export type SponsorBlockMode = "off" | "mark" | "remove";
export type CookiesMode = "none" | "browser" | "file";

export interface JobConfig {
  // Streams / Summary
  url: string;
  output_dir: string;
  filename: string;
  selected_combined_id: string | null;
  selected_video_id: string | null;
  selected_audio_ids: string[];

  // Format / Post-Processing
  merge_output_format: MergeOutputFormat;
  extract_audio: boolean;
  audio_format: AudioExtractFormat;
  audio_quality: string;
  remux_video: string;
  recode_video: string;

  // Subtitles
  sub_all: boolean;
  sub_include_auto: boolean;
  sub_langs: string[];
  sub_embed: boolean;
  sub_format: string;
  sub_convert: string;

  // Metadata & Extras
  embed_metadata: boolean;
  embed_thumbnail: boolean;
  embed_chapters: boolean;
  sponsorblock_mode: SponsorBlockMode;
  sponsorblock_categories: string[];

  // Network & Auth
  cookies_mode: CookiesMode;
  cookies_browser: string;
  cookies_file: string;
  proxy: string;
  limit_rate: string;
  concurrent_fragments: number | null;

  // Advanced
  extra_args: string;
}

export interface CommandPreview {
  args: string[];
  formatted: string;
}

export function createDefaultJobConfig(outputDir = ""): JobConfig {
  return {
    url: "",
    output_dir: outputDir,
    filename: "",
    selected_combined_id: null,
    selected_video_id: null,
    selected_audio_ids: [],
    merge_output_format: "auto",
    extract_audio: false,
    audio_format: "mp3",
    audio_quality: "",
    remux_video: "",
    recode_video: "",
    sub_all: false,
    sub_include_auto: false,
    sub_langs: [],
    sub_embed: true,
    sub_format: "srt",
    sub_convert: "",
    embed_metadata: true,
    embed_thumbnail: false,
    embed_chapters: true,
    sponsorblock_mode: "off",
    sponsorblock_categories: [],
    cookies_mode: "none",
    cookies_browser: "chrome",
    cookies_file: "",
    proxy: "",
    limit_rate: "",
    concurrent_fragments: null,
    extra_args: "",
  };
}

export type JobStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export interface QueueJob {
  id: string;
  created_at: string;
  url: string;
  title: string;
  thumbnail_url: string | null;
  output_path: string;
  final_file_path: string | null;
  config: JobConfig;
  resolved_args: string[];
  resolved_command: string;
  status: JobStatus;
  progress_percent: number;
  speed: string | null;
  eta: string | null;
  phase: string | null;
  error_message: string | null;
  logs: string[];
}

export interface QueueSnapshot {
  jobs: QueueJob[];
  paused: boolean;
}

export interface JobProgressEvent {
  id: string;
  progress_percent: number;
  speed: string | null;
  eta: string | null;
  phase: string | null;
}

export interface JobLogEvent {
  id: string;
  line: string;
}
