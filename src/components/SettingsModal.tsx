import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FolderOpen,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
  Wand2,
  X,
} from "lucide-react";
import {
  autoDetectBinaries,
  checkYtDlpLatest,
  installManagedFfmpeg,
  pickDirectory,
  pickExecutable,
  saveSettings,
  updateManagedYtDlp,
  verifyExternalBinary,
} from "../api";
import type {
  AppSettings,
  BinaryMode,
  BinaryStatus,
  CombinedBinaryStatuses,
  LatestReleaseInfo,
  ThemeMode,
} from "../types";
import { applyTheme } from "../utils/theme";

interface SettingsModalProps {
  isOpen: boolean;
  initialSettings: AppSettings;
  statuses: CombinedBinaryStatuses | null;
  onClose: () => void;
  onSettingsSaved: (updated: AppSettings) => void;
  onStatusesChanged: () => Promise<void>;
}

export function SettingsModal({
  isOpen,
  initialSettings,
  statuses,
  onClose,
  onSettingsSaved,
  onStatusesChanged,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<AppSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [ytDlpBusy, setYtDlpBusy] = useState(false);
  const [ffmpegBusy, setFfmpegBusy] = useState(false);
  const [latestYtDlp, setLatestYtDlp] = useState<LatestReleaseInfo | null>(null);
  const [ytDlpVerifyResult, setYtDlpVerifyResult] = useState<BinaryStatus | null>(null);
  const [ffmpegVerifyResult, setFfmpegVerifyResult] = useState<BinaryStatus | null>(null);
  const [detecting, setDetecting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(initialSettings);
      setError(null);
      setYtDlpVerifyResult(null);
      setFfmpegVerifyResult(null);
    }
  }, [isOpen, initialSettings]);

  if (!isOpen) return null;

  const handleModeChange = (tool: "yt_dlp" | "ffmpeg", mode: BinaryMode) => {
    setDraft((prev) =>
      tool === "yt_dlp"
        ? { ...prev, yt_dlp_mode: mode }
        : { ...prev, ffmpeg_mode: mode }
    );
  };

  const handleThemeChange = (theme: ThemeMode) => {
    setDraft((prev) => ({ ...prev, theme }));
    applyTheme(theme);
  };

  const handleCheckAndUpdateYtDlp = async () => {
    setYtDlpBusy(true);
    setError(null);
    try {
      const latest = await checkYtDlpLatest();
      setLatestYtDlp(latest);
      await updateManagedYtDlp();
      await onStatusesChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setYtDlpBusy(false);
    }
  };

  const handleInstallFfmpeg = async () => {
    setFfmpegBusy(true);
    setError(null);
    try {
      await installManagedFfmpeg();
      await onStatusesChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setFfmpegBusy(false);
    }
  };

  const handleVerifyExternal = async (isFfmpeg: boolean) => {
    setError(null);
    const path = isFfmpeg ? draft.ffmpeg_external_path : draft.yt_dlp_external_path;
    try {
      const status = await verifyExternalBinary(path, isFfmpeg);
      if (isFfmpeg) {
        setFfmpegVerifyResult(status);
      } else {
        setYtDlpVerifyResult(status);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleBrowseExecutable = async (isFfmpeg: boolean) => {
    const selected = await pickExecutable();
    if (selected) {
      setDraft((prev) =>
        isFfmpeg
          ? { ...prev, ffmpeg_external_path: selected }
          : { ...prev, yt_dlp_external_path: selected }
      );
    }
  };

  const handleBrowseOutputDir = async () => {
    const selected = await pickDirectory(draft.default_output_dir || undefined);
    if (selected) {
      setDraft((prev) => ({ ...prev, default_output_dir: selected }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveSettings(draft);
      onSettingsSaved(saved);
      await onStatusesChanged();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    applyTheme(initialSettings.theme);
    onClose();
  };

  const handleAutoDetect = async () => {
    setDetecting(true);
    setError(null);
    try {
      const res = await autoDetectBinaries(true);
      setDraft((prev) => ({
        ...prev,
        yt_dlp_mode: res.settings.yt_dlp_mode,
        yt_dlp_external_path: res.settings.yt_dlp_external_path,
        ffmpeg_mode: res.settings.ffmpeg_mode,
        ffmpeg_external_path: res.settings.ffmpeg_external_path,
      }));
      setYtDlpVerifyResult(res.statuses.yt_dlp);
      setFfmpegVerifyResult(res.statuses.ffmpeg);
      await onStatusesChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDetecting(false);
    }
  };

  const renderBinaryBadge = (status: BinaryStatus | null | undefined) => {
    if (!status) return <span className="badge badge-muted">Checking...</span>;
    if (status.available) {
      return (
        <span className="badge badge-ok" title={status.path}>
          <CheckCircle2 size={14} />
          {status.version ?? "Available"}
        </span>
      );
    }
    return (
      <span className="badge badge-err" title={status.error ?? status.path}>
        <AlertCircle size={14} />
        Not found
      </span>
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="modal-card">
        <div className="modal-header">
          <h2>Settings</h2>
          <button className="icon-btn" onClick={handleCancel} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="alert-error">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* yt-dlp Section */}
          <section className="settings-section">
            <div className="section-header">
              <h3>yt-dlp Binary</h3>
              {renderBinaryBadge(
                draft.yt_dlp_mode === "external" && ytDlpVerifyResult
                  ? ytDlpVerifyResult
                  : statuses?.yt_dlp
              )}
            </div>

            <div className="radio-row">
              <label className="radio-option">
                <input
                  type="radio"
                  name="yt-dlp-mode"
                  checked={draft.yt_dlp_mode === "managed"}
                  onChange={() => handleModeChange("yt_dlp", "managed")}
                />
                <span>Managed (in-app)</span>
              </label>
              <label className="radio-option">
                <input
                  type="radio"
                  name="yt-dlp-mode"
                  checked={draft.yt_dlp_mode === "external"}
                  onChange={() => handleModeChange("yt_dlp", "external")}
                />
                <span>External path</span>
              </label>
            </div>

            {draft.yt_dlp_mode === "managed" ? (
              <div className="managed-row">
                <button
                  className="btn btn-secondary"
                  onClick={handleCheckAndUpdateYtDlp}
                  disabled={ytDlpBusy}
                >
                  <RefreshCw size={15} className={ytDlpBusy ? "spin" : ""} />
                  {ytDlpBusy ? "Updating yt-dlp..." : "Download / Update yt-dlp"}
                </button>
                {latestYtDlp && (
                  <span className="hint-text">Latest: {latestYtDlp.tag_name}</span>
                )}
              </div>
            ) : (
              <div className="path-row">
                <input
                  type="text"
                  className="text-input"
                  value={draft.yt_dlp_external_path}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      yt_dlp_external_path: e.target.value,
                    }))
                  }
                  placeholder="/opt/homebrew/bin/yt-dlp (or leave blank for PATH)"
                />
                <button
                  className="btn btn-secondary"
                  onClick={() => handleBrowseExecutable(false)}
                >
                  Browse
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => handleVerifyExternal(false)}
                >
                  Verify
                </button>
              </div>
            )}
          </section>

          {/* ffmpeg Section */}
          <section className="settings-section">
            <div className="section-header">
              <h3>FFmpeg Binary</h3>
              {renderBinaryBadge(
                draft.ffmpeg_mode === "external" && ffmpegVerifyResult
                  ? ffmpegVerifyResult
                  : statuses?.ffmpeg
              )}
            </div>

            <div className="radio-row">
              <label className="radio-option">
                <input
                  type="radio"
                  name="ffmpeg-mode"
                  checked={draft.ffmpeg_mode === "managed"}
                  onChange={() => handleModeChange("ffmpeg", "managed")}
                />
                <span>Managed (in-app)</span>
              </label>
              <label className="radio-option">
                <input
                  type="radio"
                  name="ffmpeg-mode"
                  checked={draft.ffmpeg_mode === "external"}
                  onChange={() => handleModeChange("ffmpeg", "external")}
                />
                <span>External path</span>
              </label>
            </div>

            {draft.ffmpeg_mode === "managed" ? (
              <div className="managed-row">
                <button
                  className="btn btn-secondary"
                  onClick={handleInstallFfmpeg}
                  disabled={ffmpegBusy}
                >
                  <Download size={15} className={ffmpegBusy ? "pulse" : ""} />
                  {ffmpegBusy ? "Installing FFmpeg..." : "Download / Reinstall FFmpeg"}
                </button>
              </div>
            ) : (
              <div className="path-row">
                <input
                  type="text"
                  className="text-input"
                  value={draft.ffmpeg_external_path}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      ffmpeg_external_path: e.target.value,
                    }))
                  }
                  placeholder="/opt/homebrew/bin/ffmpeg (or leave blank for PATH)"
                />
                <button
                  className="btn btn-secondary"
                  onClick={() => handleBrowseExecutable(true)}
                >
                  Browse
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => handleVerifyExternal(true)}
                >
                  Verify
                </button>
              </div>
            )}
          </section>

          {/* General Section */}
          <section className="settings-section">
            <h3>General</h3>

            <div className="field-group">
              <label className="field-label">Default Output Folder</label>
              <div className="path-row">
                <input
                  type="text"
                  className="text-input"
                  value={draft.default_output_dir}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, default_output_dir: e.target.value }))
                  }
                />
                <button className="btn btn-secondary" onClick={handleBrowseOutputDir}>
                  <FolderOpen size={15} />
                  Choose
                </button>
              </div>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.check_updates_on_launch}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    check_updates_on_launch: e.target.checked,
                  }))
                }
              />
              <span>Check for yt-dlp updates on launch</span>
            </label>

            <div className="field-group">
              <label className="field-label">Appearance</label>
              <div className="theme-selector">
                <button
                  type="button"
                  className={`theme-btn ${draft.theme === "system" ? "active" : ""}`}
                  onClick={() => handleThemeChange("system")}
                >
                  <Monitor size={15} />
                  System
                </button>
                <button
                  type="button"
                  className={`theme-btn ${draft.theme === "light" ? "active" : ""}`}
                  onClick={() => handleThemeChange("light")}
                >
                  <Sun size={15} />
                  Light
                </button>
                <button
                  type="button"
                  className={`theme-btn ${draft.theme === "dark" ? "active" : ""}`}
                  onClick={() => handleThemeChange("dark")}
                >
                  <Moon size={15} />
                  Dark
                </button>
              </div>
            </div>
          </section>
        </div>

        <div className="modal-footer" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void handleAutoDetect()}
            disabled={detecting || saving}
            title="Search PATH and common OS package manager directories"
          >
            <Wand2 size={15} />
            {detecting ? "Detecting..." : "Auto-Detect"}
          </button>

          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn btn-secondary" onClick={handleCancel}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
