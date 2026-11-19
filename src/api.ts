import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AppSettings,
  BinaryStatus,
  CombinedBinaryStatuses,
  CommandPreview,
  JobConfig,
  LatestReleaseInfo,
  MediaInfo,
} from "./types";

export async function getSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("get_settings");
}

export async function saveSettings(newSettings: AppSettings): Promise<AppSettings> {
  return invoke<AppSettings>("save_settings", { newSettings });
}

export async function getBinaryStatuses(): Promise<CombinedBinaryStatuses> {
  return invoke<CombinedBinaryStatuses>("get_binary_statuses");
}

export async function verifyExternalBinary(
  path: string,
  isFfmpeg: boolean
): Promise<BinaryStatus> {
  return invoke<BinaryStatus>("verify_external_binary", { path, isFfmpeg });
}

export async function checkYtDlpLatest(): Promise<LatestReleaseInfo> {
  return invoke<LatestReleaseInfo>("check_yt_dlp_latest");
}

export async function updateManagedYtDlp(): Promise<BinaryStatus> {
  return invoke<BinaryStatus>("update_managed_yt_dlp");
}

export async function installManagedFfmpeg(): Promise<BinaryStatus> {
  return invoke<BinaryStatus>("install_managed_ffmpeg");
}

export async function pickDirectory(defaultPath?: string): Promise<string | null> {
  const result = await open({
    directory: true,
    multiple: false,
    defaultPath,
  });
  return typeof result === "string" ? result : null;
}

export async function pickExecutable(defaultPath?: string): Promise<string | null> {
  const result = await open({
    directory: false,
    multiple: false,
    defaultPath,
  });
  return typeof result === "string" ? result : null;
}

export async function analyzeUrl(url: string): Promise<MediaInfo> {
  return invoke<MediaInfo>("analyze_url", { url });
}

export async function previewCommand(config: JobConfig): Promise<CommandPreview> {
  return invoke<CommandPreview>("preview_command", { config });
}

export async function readClipboardText(): Promise<string> {
  return invoke<string>("read_clipboard_text");
}
