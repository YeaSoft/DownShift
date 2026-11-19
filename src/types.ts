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
