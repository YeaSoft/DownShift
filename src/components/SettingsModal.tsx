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
import { strings, t } from "../i18n";
import type {
  AppSettings,
  BinaryMode,
  BinaryStatus,
  CombinedBinaryStatuses,
  LatestReleaseInfo,
  ThemeMode,
} from "../types";
import { applyTheme } from "../utils/theme";
import { AuthProxyFields } from "./AuthProxyFields";

type SettingsTabId = "general" | "binaries" | "network";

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
  const [activeTab, setActiveTab] = useState<SettingsTabId>("general");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [ytDlpBusy, setYtDlpBusy] = useState(false);
  const [ffmpegBusy, setFfmpegBusy] = useState(false);
  const [latestYtDlp, setLatestYtDlp] = useState<LatestReleaseInfo | null>(null);
  const [ytDlpVerifyResult, setYtDlpVerifyResult] = useState<BinaryStatus | null>(null);
  const [ffmpegVerifyResult, setFfmpegVerifyResult] = useState<BinaryStatus | null>(null);
  const [detecting, setDetecting] = useState(false);
  const s = strings.settingsModal;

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
    if (!status) return <span className="badge badge-muted">{s.checking}</span>;
    if (status.available) {
      return (
        <span className="badge badge-ok" title={status.path}>
          <CheckCircle2 size={14} />
          {status.version ?? s.available}
        </span>
      );
    }
    return (
      <span className="badge badge-err" title={status.error ?? status.path}>
        <AlertCircle size={14} />
        {s.notFound}
      </span>
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={s.title}>
      <div className="modal-card">
        <div className="modal-header">
          <h2>{s.title}</h2>
          <button className="icon-btn" onClick={handleCancel} aria-label={s.closeLabel}>
            <X size={18} />
          </button>
        </div>

        <nav className="modal-tabs-bar" aria-label={s.title}>
          {(
            [
              { id: "general", label: s.tabs.general },
              { id: "binaries", label: s.tabs.binaries },
              { id: "network", label: s.tabs.network },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`tab-btn ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="modal-body">
          {error && (
            <div className="alert-error">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {activeTab === "binaries" && (
            <>
              {/* yt-dlp Section */}
              <section className="settings-section">
            <div className="section-header">
              <h3>{s.ytDlpHeading}</h3>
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
                <span>{s.managedMode}</span>
              </label>
              <label className="radio-option">
                <input
                  type="radio"
                  name="yt-dlp-mode"
                  checked={draft.yt_dlp_mode === "external"}
                  onChange={() => handleModeChange("yt_dlp", "external")}
                />
                <span>{s.externalMode}</span>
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
                  {ytDlpBusy ? s.updatingYtDlp : s.updateYtDlp}
                </button>
                {latestYtDlp && (
                  <span className="hint-text">
                    {t(s.latestTag, { tag: latestYtDlp.tag_name })}
                  </span>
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
                  placeholder={s.ytDlpPlaceholder}
                />
                <button
                  className="btn btn-secondary"
                  onClick={() => handleBrowseExecutable(false)}
                >
                  {s.browse}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => handleVerifyExternal(false)}
                >
                  {s.verify}
                </button>
              </div>
            )}
          </section>

          {/* ffmpeg Section */}
          <section className="settings-section">
            <div className="section-header">
              <h3>{s.ffmpegHeading}</h3>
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
                <span>{s.managedMode}</span>
              </label>
              <label className="radio-option">
                <input
                  type="radio"
                  name="ffmpeg-mode"
                  checked={draft.ffmpeg_mode === "external"}
                  onChange={() => handleModeChange("ffmpeg", "external")}
                />
                <span>{s.externalMode}</span>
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
                  {ffmpegBusy ? s.installingFfmpeg : s.installFfmpeg}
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
                  placeholder={s.ffmpegPlaceholder}
                />
                <button
                  className="btn btn-secondary"
                  onClick={() => handleBrowseExecutable(true)}
                >
                  {s.browse}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => handleVerifyExternal(true)}
                >
                  {s.verify}
                </button>
              </div>
            )}
          </section>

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
                <span>{s.checkUpdatesOnLaunch}</span>
              </label>
            </>
          )}

          {activeTab === "general" && (
            <section className="settings-section">
              <h3>{s.generalHeading}</h3>

              <div className="field-group">
                <label className="field-label">{s.defaultOutputFolder}</label>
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
                    {s.choose}
                  </button>
                </div>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.notify_on_queue_complete}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      notify_on_queue_complete: e.target.checked,
                    }))
                  }
                />
                <span>{s.notifyOnComplete}</span>
              </label>

              <div className="field-group">
                <label className="field-label">{s.appearance}</label>
                <div className="theme-selector">
                  <button
                    type="button"
                    className={`theme-btn ${draft.theme === "system" ? "active" : ""}`}
                    onClick={() => handleThemeChange("system")}
                  >
                    <Monitor size={15} />
                    {s.themeSystem}
                  </button>
                  <button
                    type="button"
                    className={`theme-btn ${draft.theme === "light" ? "active" : ""}`}
                    onClick={() => handleThemeChange("light")}
                  >
                    <Sun size={15} />
                    {s.themeLight}
                  </button>
                  <button
                    type="button"
                    className={`theme-btn ${draft.theme === "dark" ? "active" : ""}`}
                    onClick={() => handleThemeChange("dark")}
                  >
                    <Moon size={15} />
                    {s.themeDark}
                  </button>
                </div>
              </div>
            </section>
          )}

          {activeTab === "network" && (
            <section className="settings-section">
              <h3>{s.networkAuthHeading}</h3>
              <p className="hint-text" style={{ margin: 0 }}>
                {s.networkAuthHint}
              </p>
              <AuthProxyFields
                idPrefix="settings-"
                value={{
                  cookies_mode: draft.default_cookies_mode,
                  cookies_browser: draft.default_cookies_browser,
                  cookies_file: draft.default_cookies_file,
                  proxy: draft.default_proxy,
                }}
                onChange={(patch) =>
                  setDraft((prev) => ({
                    ...prev,
                    ...(patch.cookies_mode !== undefined
                      ? { default_cookies_mode: patch.cookies_mode }
                      : {}),
                    ...(patch.cookies_browser !== undefined
                      ? { default_cookies_browser: patch.cookies_browser }
                      : {}),
                    ...(patch.cookies_file !== undefined
                      ? { default_cookies_file: patch.cookies_file }
                      : {}),
                    ...(patch.proxy !== undefined
                      ? { default_proxy: patch.proxy }
                      : {}),
                  }))
                }
              />
            </section>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void handleAutoDetect()}
            disabled={detecting || saving}
            title={s.autoDetectTooltip}
          >
            <Wand2 size={15} />
            {detecting ? s.detecting : s.autoDetect}
          </button>

          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn btn-secondary" onClick={handleCancel}>
              {s.cancel}
            </button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? s.saving : s.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
