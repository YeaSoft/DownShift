export type BinaryMode = "managed" | "external";
export type ThemeMode = "system" | "light" | "dark";
export type CookiesMode = "none" | "browser" | "file";
export type PresetCookiesMode = "default" | CookiesMode;

export interface AnalyzeOptions {
  cookies_mode?: CookiesMode;
  cookies_browser?: string;
  cookies_file?: string;
  proxy?: string;
}

export interface AppSettings {
  yt_dlp_mode: BinaryMode;
  yt_dlp_external_path: string;
  ffmpeg_mode: BinaryMode;
  ffmpeg_external_path: string;
  default_output_dir: string;
  check_updates_on_launch: boolean;
  notify_on_queue_complete: boolean;
  theme: ThemeMode;
  last_preset_id: string | null;
  default_cookies_mode: CookiesMode;
  default_cookies_browser: string;
  default_cookies_file: string;
  default_proxy: string;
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

export interface AutoDetectResult {
  settings: AppSettings;
  statuses: CombinedBinaryStatuses;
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
export type OverwriteMode = "default" | "skip" | "overwrite";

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
  overwrite_mode: OverwriteMode;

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
    overwrite_mode: "default",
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

export interface OutputDirValidation {
  valid: boolean;
  exists: boolean;
  is_dir: boolean;
  reason: string | null;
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

export type StreamSelectionMode =
  | "none"
  | "best_video_and_audio"
  | "audio_only"
  | "best_combined";

export interface StreamRules {
  mode: StreamSelectionMode;
  max_height: number | null;
  preferred_vcodecs: string[];
  preferred_acodecs: string[];
  preferred_audio_langs: string[];
  select_all_matching_audio: boolean;
}

export function createDefaultStreamRules(): StreamRules {
  return {
    mode: "none",
    max_height: null,
    preferred_vcodecs: [],
    preferred_acodecs: [],
    preferred_audio_langs: [],
    select_all_matching_audio: false,
  };
}

export interface PresetConfig {
  merge_output_format: MergeOutputFormat;
  extract_audio: boolean;
  audio_format: AudioExtractFormat;
  audio_quality: string;
  remux_video: string;
  recode_video: string;
  overwrite_mode: OverwriteMode;

  sub_all: boolean;
  sub_include_auto: boolean;
  sub_embed: boolean;
  sub_format: string;
  sub_convert: string;

  embed_metadata: boolean;
  embed_thumbnail: boolean;
  embed_chapters: boolean;
  sponsorblock_mode: SponsorBlockMode;
  sponsorblock_categories: string[];

  cookies_mode: PresetCookiesMode;
  cookies_browser: string;
  cookies_file: string;
  proxy: string;
  limit_rate: string;
  concurrent_fragments: number | null;

  extra_args: string;
}

export interface Preset {
  id: string;
  name: string;
  category: string;
  built_in: boolean;
  config: PresetConfig;
  stream_rules: StreamRules | null;
}

export function jobConfigToPresetConfig(
  job: JobConfig,
  inheritNetworkAuth = false
): PresetConfig {
  return {
    merge_output_format: job.merge_output_format,
    extract_audio: job.extract_audio,
    audio_format: job.audio_format,
    audio_quality: job.audio_quality,
    remux_video: job.remux_video,
    recode_video: job.recode_video,
    overwrite_mode: job.overwrite_mode,
    sub_all: job.sub_all,
    sub_include_auto: job.sub_include_auto,
    sub_embed: job.sub_embed,
    sub_format: job.sub_format,
    sub_convert: job.sub_convert,
    embed_metadata: job.embed_metadata,
    embed_thumbnail: job.embed_thumbnail,
    embed_chapters: job.embed_chapters,
    sponsorblock_mode: job.sponsorblock_mode,
    sponsorblock_categories: [...job.sponsorblock_categories],
    cookies_mode: inheritNetworkAuth ? "default" : job.cookies_mode,
    cookies_browser: job.cookies_browser,
    cookies_file: job.cookies_file,
    proxy: inheritNetworkAuth ? "" : job.proxy,
    limit_rate: job.limit_rate,
    concurrent_fragments: job.concurrent_fragments,
    extra_args: job.extra_args,
  };
}

export function applyPresetToJobConfig(preset: Preset, current: JobConfig): JobConfig {
  const { cookies_mode, cookies_browser, cookies_file, proxy, ...rest } = preset.config;
  const inheritAuth = cookies_mode === "default";
  return {
    ...current,
    ...rest,
    cookies_mode: inheritAuth ? current.cookies_mode : cookies_mode,
    cookies_browser: inheritAuth ? current.cookies_browser : cookies_browser,
    cookies_file: inheritAuth ? current.cookies_file : cookies_file,
    proxy: inheritAuth && !proxy ? current.proxy : proxy,
    sponsorblock_categories: [...preset.config.sponsorblock_categories],
  };
}
