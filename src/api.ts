import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import type {
  AnalyzeOptions,
  AppSettings,
  AutoDetectResult,
  BinaryStatus,
  CombinedBinaryStatuses,
  CommandPreview,
  JobConfig,
  LatestReleaseInfo,
  MediaInfo,
  OutputDirValidation,
  Preset,
  PresetConfig,
  QueueJob,
  QueueSnapshot,
  StreamRules,
} from "./types";

export async function getSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("get_settings");
}

export async function saveSettings(newSettings: AppSettings): Promise<AppSettings> {
  return invoke<AppSettings>("save_settings", { newSettings });
}

export async function setLastPresetId(presetId: string | null): Promise<void> {
  return invoke("set_last_preset_id", { presetId });
}

export async function getBinaryStatuses(): Promise<CombinedBinaryStatuses> {
  return invoke<CombinedBinaryStatuses>("get_binary_statuses");
}

export async function autoDetectBinaries(force = false): Promise<AutoDetectResult> {
  return invoke<AutoDetectResult>("auto_detect_binaries", { force });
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

export async function analyzeUrl(
  url: string,
  options?: AnalyzeOptions
): Promise<MediaInfo> {
  return invoke<MediaInfo>("analyze_url", { url, options: options ?? null });
}

export async function cancelAnalyze(): Promise<void> {
  return invoke("cancel_analyze");
}

export async function previewCommand(config: JobConfig): Promise<CommandPreview> {
  return invoke<CommandPreview>("preview_command", { config });
}

export async function readClipboardText(): Promise<string> {
  return invoke<string>("read_clipboard_text");
}

export async function getQueueSnapshot(): Promise<QueueSnapshot> {
  return invoke<QueueSnapshot>("get_queue_snapshot");
}

export async function validateOutputDir(path: string): Promise<OutputDirValidation> {
  return invoke<OutputDirValidation>("validate_output_dir", { path });
}

export async function createOutputDir(path: string): Promise<OutputDirValidation> {
  return invoke<OutputDirValidation>("create_output_dir", { path });
}

export async function enqueueJob(
  title: string,
  thumbnailUrl: string | null,
  config: JobConfig,
  startImmediately: boolean
): Promise<QueueJob> {
  return invoke<QueueJob>("enqueue_job", {
    title,
    thumbnailUrl,
    config,
    startImmediately,
  });
}

export async function startQueue(): Promise<void> {
  return invoke("start_queue");
}

export async function pauseQueue(): Promise<void> {
  return invoke("pause_queue");
}

export async function stopCurrentJob(): Promise<void> {
  return invoke("stop_current_job");
}

export async function moveQueueJob(id: string, direction: -1 | 1): Promise<void> {
  return invoke("move_queue_job", { id, direction });
}

export async function reorderQueueJob(
  sourceId: string,
  targetId: string
): Promise<void> {
  return invoke("reorder_queue_job", { sourceId, targetId });
}

export async function removeQueueJob(id: string): Promise<void> {
  return invoke("remove_queue_job", { id });
}

export async function retryQueueJob(id: string): Promise<void> {
  return invoke("retry_queue_job", { id });
}

export async function clearCompletedJobs(): Promise<void> {
  return invoke("clear_completed_jobs");
}

export async function clearAllJobs(): Promise<void> {
  return invoke("clear_all_jobs");
}

export async function editQueueJob(id: string): Promise<void> {
  return invoke("edit_queue_job", { id });
}

export async function openQueueWindow(): Promise<void> {
  return invoke("open_queue_window");
}

export async function revealInFileManager(path: string): Promise<void> {
  return invoke("reveal_in_file_manager", { path });
}

export async function openFileWithDefaultApp(path: string): Promise<void> {
  return invoke("open_file_with_default_app", { path });
}

export async function listPresets(): Promise<Preset[]> {
  return invoke<Preset[]>("list_presets");
}

export async function saveUserPreset(
  name: string,
  category: string | null,
  config: PresetConfig,
  streamRules: StreamRules | null,
  existingId: string | null
): Promise<Preset> {
  return invoke<Preset>("save_user_preset", {
    name,
    category,
    config,
    streamRules,
    existingId,
  });
}

export async function deleteUserPreset(id: string): Promise<void> {
  return invoke("delete_user_preset", { id });
}

export async function exportUserPresets(exportPath: string): Promise<number> {
  return invoke<number>("export_user_presets", { exportPath });
}

export async function importUserPresets(importPath: string): Promise<Preset[]> {
  return invoke<Preset[]>("import_user_presets", { importPath });
}

export async function pickSaveJsonFile(defaultName = "downshift-presets.json"): Promise<string | null> {
  const result = await save({
    defaultPath: defaultName,
    filters: [{ name: "JSON Presets", extensions: ["json"] }],
  });
  return typeof result === "string" ? result : null;
}

export async function pickOpenJsonFile(): Promise<string | null> {
  const result = await open({
    directory: false,
    multiple: false,
    filters: [{ name: "JSON Presets", extensions: ["json"] }],
  });
  return typeof result === "string" ? result : null;
}
