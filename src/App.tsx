import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FolderPlus,
  ListOrdered,
  Play,
  Plus,
  Settings,
  Square,
} from "lucide-react";
import { checkYtDlpLatest, getBinaryStatuses, getSettings } from "./api";
import { SettingsModal } from "./components/SettingsModal";
import type { AppSettings, CombinedBinaryStatuses } from "./types";
import { applyTheme } from "./utils/theme";

export function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [statuses, setStatuses] = useState<CombinedBinaryStatuses | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [updateBanner, setUpdateBanner] = useState<string | null>(null);

  const refreshStatuses = useCallback(async () => {
    const next = await getBinaryStatuses();
    setStatuses(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await getSettings();
        if (cancelled) return;
        setSettings(loaded);
        applyTheme(loaded.theme);

        const binStatuses = await getBinaryStatuses();
        if (cancelled) return;
        setStatuses(binStatuses);

        if (
          loaded.check_updates_on_launch &&
          loaded.yt_dlp_mode === "managed" &&
          binStatuses.yt_dlp.available &&
          binStatuses.yt_dlp.version
        ) {
          try {
            const latest = await checkYtDlpLatest();
            if (!cancelled && latest.tag_name !== binStatuses.yt_dlp.version) {
              setUpdateBanner(
                `A newer yt-dlp release (${latest.tag_name}) is available. Open Settings to update.`
              );
            }
          } catch {
            // Silently ignore offline/rate-limit update checks on launch
          }
        }
      } catch (err) {
        console.error("Failed to initialize settings:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const readyCount =
    (statuses?.yt_dlp.available ? 1 : 0) + (statuses?.ffmpeg.available ? 1 : 0);

  return (
    <div className="app-shell">
      {/* HandBrake-inspired Top Toolbar */}
      <header className="toolbar">
        <div className="toolbar-group">
          <button
            className="toolbar-btn toolbar-btn-primary"
            disabled
            title="Coming in Milestone 2"
          >
            <FolderPlus size={17} />
            <span>Open Source</span>
          </button>

          <button className="toolbar-btn" disabled title="Coming in Milestone 4">
            <Play size={17} />
            <span>Start</span>
          </button>

          <button className="toolbar-btn" disabled title="Coming in Milestone 4">
            <Square size={17} />
            <span>Stop</span>
          </button>

          <button className="toolbar-btn" disabled title="Coming in Milestone 4">
            <Plus size={17} />
            <span>Add to Queue</span>
          </button>
        </div>

        <div className="toolbar-group">
          <button className="toolbar-btn" disabled title="Coming in Milestone 4">
            <ListOrdered size={17} />
            <span>Queue (0)</span>
          </button>

          <button
            className="toolbar-btn"
            onClick={() => setSettingsOpen(true)}
            title="Settings"
          >
            <Settings size={17} />
            <span>Settings</span>
          </button>
        </div>
      </header>

      {updateBanner && (
        <div className="banner-info">
          <span>{updateBanner}</span>
          <button className="link-btn" onClick={() => setSettingsOpen(true)}>
            Open Settings
          </button>
        </div>
      )}

      {/* Main Content Area (Empty / Welcome State for Milestone 1) */}
      <main className="main-content">
        <div className="welcome-card">
          <h1>project-y</h1>
          <p className="subtitle">
            HandBrake-inspired GUI wrapper for <code>yt-dlp</code> &amp;{" "}
            <code>ffmpeg</code>
          </p>

          <div className="status-grid">
            <div className="status-item">
              <div className="status-item-title">
                {statuses?.yt_dlp.available ? (
                  <CheckCircle2 size={18} className="text-ok" />
                ) : (
                  <AlertCircle size={18} className="text-err" />
                )}
                <strong>yt-dlp</strong>
              </div>
              <span className="status-detail">
                {statuses?.yt_dlp.available
                  ? `Ready (${statuses.yt_dlp.version})`
                  : "Not configured — open Settings to download or select external path"}
              </span>
            </div>

            <div className="status-item">
              <div className="status-item-title">
                {statuses?.ffmpeg.available ? (
                  <CheckCircle2 size={18} className="text-ok" />
                ) : (
                  <AlertCircle size={18} className="text-err" />
                )}
                <strong>FFmpeg</strong>
              </div>
              <span className="status-detail">
                {statuses?.ffmpeg.available
                  ? `Ready (${statuses.ffmpeg.version})`
                  : "Not configured — open Settings to download or select external path"}
              </span>
            </div>
          </div>

          <div className="welcome-actions">
            <button className="btn btn-primary" onClick={() => setSettingsOpen(true)}>
              <Settings size={16} />
              Configure Binaries &amp; Settings
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Status Bar */}
      <footer className="status-bar">
        <span>Idle</span>
        <span>Binaries ready: {readyCount}/2</span>
      </footer>

      {settings && (
        <SettingsModal
          isOpen={settingsOpen}
          initialSettings={settings}
          statuses={statuses}
          onClose={() => setSettingsOpen(false)}
          onSettingsSaved={(updated) => setSettings(updated)}
          onStatusesChanged={refreshStatuses}
        />
      )}
    </div>
  );
}

export default App;
