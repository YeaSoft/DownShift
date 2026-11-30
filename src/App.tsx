import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FolderPlus,
  Link2,
  ListOrdered,
  Play,
  Plus,
  Settings,
  Square,
} from "lucide-react";
import {
  analyzeUrl,
  autoDetectBinaries,
  checkYtDlpLatest,
  enqueueJob,
  getBinaryStatuses,
  getQueueSnapshot,
  listPresets,
  openQueueWindow,
  previewCommand,
  readClipboardText,
  startQueue,
  stopCurrentJob,
} from "./api";
import { AdvancedTab } from "./components/AdvancedTab";
import { DestinationBar } from "./components/DestinationBar";
import { FormatTab } from "./components/FormatTab";
import { MetadataTab } from "./components/MetadataTab";
import { NetworkTab } from "./components/NetworkTab";
import { OpenSourceModal } from "./components/OpenSourceModal";
import { PresetBar } from "./components/PresetBar";
import { SettingsModal } from "./components/SettingsModal";
import { SetupModal } from "./components/SetupModal";
import { SourceHeader } from "./components/SourceHeader";
import { StreamsTab } from "./components/StreamsTab";
import { SubtitlesTab } from "./components/SubtitlesTab";
import {
  applyPresetToJobConfig,
  createDefaultJobConfig,
  type AppSettings,
  type CombinedBinaryStatuses,
  type CommandPreview,
  type JobConfig,
  type JobProgressEvent,
  type MediaInfo,
  type Preset,
  type QueueJob,
  type QueueSnapshot,
} from "./types";
import { extractDroppedUrl, isValidHttpUrl } from "./utils/format";
import { applyTheme } from "./utils/theme";

type TabId =
  | "streams"
  | "format"
  | "subtitles"
  | "metadata"
  | "network"
  | "advanced";

const TABS: { id: TabId; label: string }[] = [
  { id: "streams", label: "Streams / Summary" },
  { id: "format", label: "Format / Post-Processing" },
  { id: "subtitles", label: "Subtitles" },
  { id: "metadata", label: "Metadata & Extras" },
  { id: "network", label: "Network & Auth" },
  { id: "advanced", label: "Advanced" },
];

export function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [statuses, setStatuses] = useState<CombinedBinaryStatuses | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [openSourceOpen, setOpenSourceOpen] = useState(false);
  const [updateBanner, setUpdateBanner] = useState<string | null>(null);

  const [media, setMedia] = useState<MediaInfo | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [clipboardUrl, setClipboardUrl] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>("streams");
  const [jobConfig, setJobConfig] = useState<JobConfig>(() => createDefaultJobConfig());
  const [commandPreview, setCommandPreview] = useState<CommandPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [queueSnapshot, setQueueSnapshot] = useState<QueueSnapshot>({
    jobs: [],
    paused: false,
  });
  const [presets, setPresets] = useState<Preset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string>("sys-best-quality");

  const refreshStatuses = useCallback(async () => {
    const next = await getBinaryStatuses();
    setStatuses(next);
  }, []);

  const refreshPresets = useCallback(async (selectId?: string) => {
    try {
      const loaded = await listPresets();
      setPresets(loaded);
      if (selectId && loaded.some((p) => p.id === selectId)) {
        setActivePresetId(selectId);
        const target = loaded.find((p) => p.id === selectId);
        if (target) {
          setJobConfig((prev) => applyPresetToJobConfig(target, prev));
        }
      } else if (loaded.length > 0) {
        setActivePresetId((prev) =>
          loaded.some((p) => p.id === prev) ? prev : loaded[0].id
        );
      }
    } catch (err) {
      console.error("Failed to load presets:", err);
    }
  }, []);

  useEffect(() => {
    void refreshPresets();
  }, [refreshPresets]);

  const refreshClipboardUrl = useCallback(async () => {
    try {
      const text = await readClipboardText();
      const trimmed = text.trim();
      setClipboardUrl(isValidHttpUrl(trimmed) ? trimmed : null);
    } catch {
      setClipboardUrl(null);
    }
  }, []);

  useEffect(() => {
    void refreshClipboardUrl();
    const onFocus = () => void refreshClipboardUrl();
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(() => {
      if (document.hasFocus()) {
        void refreshClipboardUrl();
      }
    }, 1500);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [refreshClipboardUrl]);

  useEffect(() => {
    void getQueueSnapshot()
      .then(setQueueSnapshot)
      .catch(() => {});

    const unlistenUpdated = listen<QueueSnapshot>("queue:updated", (ev) => {
      setQueueSnapshot(ev.payload);
    });
    const unlistenProgress = listen<JobProgressEvent>(
      "queue:job-progress",
      (ev) => {
        setQueueSnapshot((prev) => ({
          ...prev,
          jobs: prev.jobs.map((j) =>
            j.id === ev.payload.id
              ? {
                  ...j,
                  progress_percent: ev.payload.progress_percent,
                  speed: ev.payload.speed,
                  eta: ev.payload.eta,
                  phase: ev.payload.phase,
                }
              : j
          ),
        }));
      }
    );

    const unlistenEdit = listen<QueueJob>("queue:edit-job", (ev) => {
      const job = ev.payload;
      setAnalyzing(true);
      setAnalyzeError(null);
      analyzeUrl(job.config.url || job.url)
        .then((info) => {
          setMedia(info);
          setJobConfig(job.config);
          setActiveTab("streams");
          setOpenSourceOpen(false);
        })
        .catch((err) => {
          setJobConfig(job.config);
          setAnalyzeError(err instanceof Error ? err.message : String(err));
          setOpenSourceOpen(true);
        })
        .finally(() => {
          setAnalyzing(false);
        });
    });

    return () => {
      void unlistenUpdated.then((u) => u());
      void unlistenProgress.then((u) => u());
      void unlistenEdit.then((u) => u());
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { settings: loaded, statuses: binStatuses } = await autoDetectBinaries(false);
        if (cancelled) return;
        setSettings(loaded);
        setStatuses(binStatuses);
        setJobConfig((prev) => ({
          ...prev,
          output_dir: prev.output_dir || loaded.default_output_dir,
        }));
        applyTheme(loaded.theme);

        if (!binStatuses.yt_dlp.available || !binStatuses.ffmpeg.available) {
          setSetupOpen(true);
        }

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

  useEffect(() => {
    if (!media) {
      setCommandPreview(null);
      setPreviewError(null);
      return;
    }
    let cancelled = false;
    previewCommand(jobConfig)
      .then((res) => {
        if (!cancelled) {
          setCommandPreview(res);
          setPreviewError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPreviewError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [media, jobConfig]);

  const handleAnalyze = useCallback(
    async (url: string) => {
      setAnalyzing(true);
      setAnalyzeError(null);
      try {
        const info = await analyzeUrl(url);
        setMedia(info);
        // Reset source-specific state while preserving general/preset settings
        setJobConfig((prev) => ({
          ...prev,
          url: info.webpage_url || url,
          output_dir: prev.output_dir || settings?.default_output_dir || "",
          filename: info.suggested_filename,
          selected_combined_id: null,
          selected_video_id: null,
          selected_audio_ids: [],
          sub_langs: [],
        }));
        setActiveTab("streams");
        setOpenSourceOpen(false);
      } catch (err) {
        setAnalyzeError(err instanceof Error ? err.message : String(err));
        setOpenSourceOpen(true);
      } finally {
        setAnalyzing(false);
      }
    },
    [settings]
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const uriList = e.dataTransfer.getData("text/uri-list");
    const plainText = e.dataTransfer.getData("text/plain");
    const droppedUrl = extractDroppedUrl(uriList, plainText);
    if (droppedUrl) {
      void handleAnalyze(droppedUrl);
    }
  };

  const runningJob = queueSnapshot.jobs.find((j) => j.status === "running") ?? null;
  const activeQueueCount = queueSnapshot.jobs.filter(
    (j) => j.status === "pending" || j.status === "running"
  ).length;

  const handleAddToQueue = async (startImmediately: boolean) => {
    if (!media) return;
    const displayTitle = jobConfig.filename.trim() || media.title;
    try {
      await enqueueJob(
        displayTitle,
        media.thumbnail,
        jobConfig,
        startImmediately
      );
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : String(err));
      setOpenSourceOpen(true);
    }
  };

  const handleStartButton = async () => {
    if (runningJob) return;
    if (queueSnapshot.paused && activeQueueCount > 0) {
      await startQueue();
      return;
    }
    if (media) {
      await handleAddToQueue(true);
    } else if (activeQueueCount > 0) {
      await startQueue();
    }
  };

  const readyCount =
    (statuses?.yt_dlp.available ? 1 : 0) + (statuses?.ffmpeg.available ? 1 : 0);

  return (
    <div
      className="app-shell"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* HandBrake-inspired Top Toolbar */}
      <header className="toolbar">
        <div className="toolbar-group">
          <button
            className="toolbar-btn toolbar-btn-primary"
            onClick={() => {
              setAnalyzeError(null);
              setOpenSourceOpen(true);
            }}
            disabled={analyzing}
          >
            <FolderPlus size={17} />
            <span>{analyzing ? "Analyzing..." : "Open URL"}</span>
          </button>

          <button
            className="toolbar-btn"
            onClick={() => clipboardUrl && void handleAnalyze(clipboardUrl)}
            disabled={analyzing || !clipboardUrl}
            title={
              clipboardUrl
                ? `Analyze clipboard URL: ${clipboardUrl}`
                : "No valid URL in clipboard"
            }
          >
            <ClipboardPaste size={17} />
            <span>Paste URL</span>
          </button>

          <button
            className="toolbar-btn"
            disabled={Boolean(runningJob) || (!media && activeQueueCount === 0)}
            onClick={() => void handleStartButton()}
            title="Start download"
          >
            <Play size={17} />
            <span>Start</span>
          </button>

          <button
            className="toolbar-btn"
            disabled={!runningJob}
            onClick={() => void stopCurrentJob()}
            title="Stop active job"
          >
            <Square size={17} />
            <span>Stop</span>
          </button>

          <button
            className="toolbar-btn"
            disabled={!media}
            onClick={() => void handleAddToQueue(false)}
            title="Add current configuration to queue"
          >
            <Plus size={17} />
            <span>Add to Queue</span>
          </button>
        </div>

        <div className="toolbar-group">
          <button
            className="toolbar-btn"
            onClick={() => void openQueueWindow()}
            title="Open Queue window"
          >
            <ListOrdered size={17} />
            <span>Queue ({activeQueueCount})</span>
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

      {presets.length > 0 && (
        <PresetBar
          presets={presets}
          activePresetId={activePresetId}
          jobConfig={jobConfig}
          onSelectPreset={(preset) => {
            setActivePresetId(preset.id);
            setJobConfig((prev) => applyPresetToJobConfig(preset, prev));
          }}
          onPresetsChanged={refreshPresets}
        />
      )}

      {dragOver && (
        <div className="drop-overlay">
          <div className="drop-overlay-card">
            <Link2 size={28} />
            <strong>Drop URL to analyze</strong>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      {!media ? (
        <main className="main-content">
          <div className="welcome-card">
            <h1>DownShift</h1>
            <p className="subtitle">
              Click <strong>Open URL</strong> or drag and drop a media URL here to
              inspect streams.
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
              <button
                className="btn btn-primary"
                onClick={() => {
                  setAnalyzeError(null);
                  setOpenSourceOpen(true);
                }}
              >
                <FolderPlus size={16} />
                Open URL
              </button>
              {clipboardUrl && (
                <button
                  className="btn btn-secondary"
                  onClick={() => void handleAnalyze(clipboardUrl)}
                  disabled={analyzing}
                >
                  <ClipboardPaste size={16} />
                  Paste URL
                </button>
              )}
              <button
                className="btn btn-secondary"
                onClick={() => setSettingsOpen(true)}
              >
                <Settings size={16} />
                Settings
              </button>
            </div>
          </div>
        </main>
      ) : (
        <main className="workspace">
          <SourceHeader media={media} />

          <nav className="tabs-bar" aria-label="Configuration tabs">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                className={`tab-btn ${activeTab === tab.id ? "active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="tab-panel">
            {activeTab === "streams" && (
              <StreamsTab
                media={media}
                config={jobConfig}
                commandPreview={commandPreview}
                onChange={setJobConfig}
              />
            )}
            {activeTab === "format" && (
              <FormatTab config={jobConfig} onChange={setJobConfig} />
            )}
            {activeTab === "subtitles" && (
              <SubtitlesTab
                media={media}
                config={jobConfig}
                onChange={setJobConfig}
              />
            )}
            {activeTab === "metadata" && (
              <MetadataTab config={jobConfig} onChange={setJobConfig} />
            )}
            {activeTab === "network" && (
              <NetworkTab config={jobConfig} onChange={setJobConfig} />
            )}
            {activeTab === "advanced" && (
              <AdvancedTab
                config={jobConfig}
                preview={commandPreview}
                previewError={previewError}
                onChange={setJobConfig}
              />
            )}
          </div>

          <DestinationBar config={jobConfig} onChange={setJobConfig} />
        </main>
      )}

      {/* Bottom Status Bar */}
      <footer className="status-bar">
        <div className="status-bar-left">
          {analyzing ? (
            <span>Analyzing URL...</span>
          ) : runningJob ? (
            <>
              <span className="status-job-title" title={runningJob.title}>
                {runningJob.phase ?? "Running"}: {runningJob.title}
              </span>
              <div className="status-progress-wrap">
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${runningJob.progress_percent}%` }}
                  />
                </div>
              </div>
              <span>
                {runningJob.progress_percent.toFixed(1)}%
                {runningJob.speed ? ` • ${runningJob.speed}` : ""}
                {runningJob.eta ? ` • ETA ${runningJob.eta}` : ""}
              </span>
            </>
          ) : (
            <span>Idle</span>
          )}
        </div>
        <span>Binaries ready: {readyCount}/2</span>
      </footer>

      <OpenSourceModal
        isOpen={openSourceOpen}
        analyzing={analyzing}
        error={analyzeError}
        onClose={() => setOpenSourceOpen(false)}
        onAnalyze={handleAnalyze}
      />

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

      {settings && statuses && (
        <SetupModal
          isOpen={setupOpen}
          settings={settings}
          statuses={statuses}
          onClose={() => setSetupOpen(false)}
          onOpenSettings={() => setSettingsOpen(true)}
          onSetupComplete={async (updated) => {
            setSettings(updated);
            await refreshStatuses();
          }}
        />
      )}
    </div>
  );
}

export default App;
