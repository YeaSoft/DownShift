import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Settings,
  X,
} from "lucide-react";
import {
  installManagedFfmpeg,
  saveSettings,
  updateManagedYtDlp,
} from "../api";
import type { AppSettings, CombinedBinaryStatuses } from "../types";

interface SetupModalProps {
  isOpen: boolean;
  settings: AppSettings;
  statuses: CombinedBinaryStatuses;
  onClose: () => void;
  onOpenSettings: () => void;
  onSetupComplete: (updatedSettings: AppSettings) => Promise<void>;
}

export function SetupModal({
  isOpen,
  settings,
  statuses,
  onClose,
  onOpenSettings,
  onSetupComplete,
}: SetupModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const missingYtDlp = !statuses.yt_dlp.available;
  const missingFfmpeg = !statuses.ffmpeg.available;

  const handleDownloadMissing = async () => {
    setDownloading(true);
    setError(null);
    try {
      const updatedSettings: AppSettings = {
        ...settings,
        yt_dlp_mode: missingYtDlp ? "managed" : settings.yt_dlp_mode,
        ffmpeg_mode: missingFfmpeg ? "managed" : settings.ffmpeg_mode,
      };
      await saveSettings(updatedSettings);

      if (missingYtDlp) {
        setProgressMsg("Downloading yt-dlp...");
        await updateManagedYtDlp();
      }
      if (missingFfmpeg) {
        setProgressMsg("Downloading and extracting FFmpeg...");
        await installManagedFfmpeg();
      }

      setProgressMsg("Verifying installed tools...");
      await onSetupComplete(updatedSettings);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDownloading(false);
      setProgressMsg(null);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome Setup"
    >
      <div className="modal-card modal-card-sm">
        <div className="modal-header">
          <h2>Welcome to DownShift — Tool Setup</h2>
          <button
            className="icon-btn"
            onClick={onClose}
            disabled={downloading}
            aria-label="Close setup"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p className="hint-text" style={{ margin: 0 }}>
            DownShift checked your system PATH and common installation folders.
            Some required tools were not found automatically:
          </p>

          {error && (
            <div className="alert-error">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="status-grid" style={{ marginBottom: 0 }}>
            <div className="status-item">
              <div className="status-item-title">
                {statuses.yt_dlp.available ? (
                  <CheckCircle2 size={18} className="text-ok" />
                ) : (
                  <AlertCircle size={18} className="text-err" />
                )}
                <strong>yt-dlp</strong>
              </div>
              <span className="status-detail">
                {statuses.yt_dlp.available
                  ? `Found: ${statuses.yt_dlp.path} (${statuses.yt_dlp.version ?? "ready"})`
                  : "Not found — will be downloaded as Managed (in-app)"}
              </span>
            </div>

            <div className="status-item">
              <div className="status-item-title">
                {statuses.ffmpeg.available ? (
                  <CheckCircle2 size={18} className="text-ok" />
                ) : (
                  <AlertCircle size={18} className="text-err" />
                )}
                <strong>FFmpeg</strong>
              </div>
              <span className="status-detail">
                {statuses.ffmpeg.available
                  ? `Found: ${statuses.ffmpeg.path} (${statuses.ffmpeg.version ?? "ready"})`
                  : "Not found — will be downloaded as Managed (in-app)"}
              </span>
            </div>
          </div>

          {progressMsg && (
            <div className="hint-text" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Loader2 size={14} className="spin" />
              <span>{progressMsg}</span>
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={downloading}
          >
            Skip for Now
          </button>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              disabled={downloading}
            >
              <Settings size={15} />
              Choose Manually...
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleDownloadMissing()}
              disabled={downloading || (!missingYtDlp && !missingFfmpeg)}
            >
              {downloading ? (
                <>
                  <Loader2 size={15} className="spin" />
                  Downloading...
                </>
              ) : (
                <>
                  <Download size={15} />
                  Download Missing Tools
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
