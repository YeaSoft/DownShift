import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FolderPlus,
  Link2,
  ListOrdered,
  Loader2,
  Play,
  Plus,
  Settings,
  Square,
} from "lucide-react";
import {
  analyzeUrl,
  autoDetectBinaries,
  cancelAnalyze,
  checkYtDlpLatest,
  enqueueJob,
  getBinaryStatuses,
  getQueueSnapshot,
  getSettings,
  listPresets,
  openQueueWindow,
  previewCommand,
  readClipboardText,
  setLastPresetId,
  startQueue,
  stopCurrentJob,
  validateOutputDir,
} from "./api";
import { strings, t } from "./i18n";
import { AdvancedTab } from "./components/AdvancedTab";
import { BusyOverlay } from "./components/BusyOverlay";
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
  type AnalyzeOptions,
  type AppSettings,
  type CombinedBinaryStatuses,
  type CommandPreview,
  type JobConfig,
  type JobProgressEvent,
  type MediaInfo,
  type OutputDirValidation,
  type Preset,
  type QueueJob,
  type QueueSnapshot,
} from "./types";
import { extractDroppedUrl, isValidHttpUrl } from "./utils/format";
import { selectStreamsByRules } from "./utils/streamSelector";
import { applyTheme } from "./utils/theme";

type TabId =
  | "streams"
  | "format"
  | "subtitles"
  | "metadata"
  | "network"
  | "advanced";

const TABS: { id: TabId; label: string }[] = [
  { id: "streams", label: strings.app.tabs.streams },
  { id: "format", label: strings.app.tabs.format },
  { id: "subtitles", label: strings.app.tabs.subtitles },
  { id: "metadata", label: strings.app.tabs.metadata },
  { id: "network", label: strings.app.tabs.network },
  { id: "advanced", label: strings.app.tabs.advanced },
];

export function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [statuses, setStatuses] = useState<CombinedBinaryStatuses | null>(null);
  const [checkingBinaries, setCheckingBinaries] = useState(true);
  const [checkProgressMessage, setCheckProgressMessage] = useState<string>(
    strings.app.busy.checkingDefault
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [openSourceOpen, setOpenSourceOpen] = useState(false);
  const [updateBanner, setUpdateBanner] = useState<string | null>(null);

  const [media, setMedia] = useState<MediaInfo | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const analyzeCancelledRef = useRef(false);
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
  const [outputDirValidation, setOutputDirValidation] =
    useState<OutputDirValidation | null>(null);
  const validateDirSeqRef = useRef(0);

  const validateOutputDirNow = useCallback(async (dir: string) => {
    const seq = ++validateDirSeqRef.current;
    try {
      const result = await validateOutputDir(dir);
      if (seq === validateDirSeqRef.current) {
        setOutputDirValidation(result);
      }
      return result;
    } catch (err) {
      console.error("Failed to validate output directory:", err);
      return null;
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void validateOutputDirNow(jobConfig.output_dir);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [jobConfig.output_dir, validateOutputDirNow]);

  const refreshStatuses = useCallback(async () => {
    const next = await getBinaryStatuses();
    setStatuses(next);
  }, []);

  const refreshPresets = useCallback(async (selectId?: string) => {
    try {
      const loaded = await listPresets();
      setPresets(loaded);
      const desiredId = selectId ?? settings?.last_preset_id ?? undefined;
      if (desiredId && loaded.some((p) => p.id === desiredId)) {
        setActivePresetId(desiredId);
        const target = loaded.find((p) => p.id === desiredId);
        if (target) {
          setJobConfig((prev) => applyPresetToJobConfig(target, prev));
        }
        if (selectId) {
          void setLastPresetId(selectId);
        }
      } else if (loaded.length > 0) {
        setActivePresetId((prev) =>
          loaded.some((p) => p.id === prev) ? prev : loaded[0].id
        );
      }
    } catch (err) {
      console.error("Failed to load presets:", err);
    }
  }, [settings?.last_preset_id]);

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
    const unlistenProgress = listen<{ step: string; message: string }>(
      "binaries:check-progress",
      (ev) => {
        if (!cancelled) {
          setCheckProgressMessage(ev.payload.message);
        }
      }
    );

    (async () => {
      try {
        try {
          const initial = await getSettings();
          if (cancelled) return;
          setSettings(initial);
          setJobConfig((prev) => ({
            ...prev,
            output_dir: prev.output_dir || initial.default_output_dir,
            cookies_mode: initial.default_cookies_mode,
            cookies_browser: initial.default_cookies_browser,
            cookies_file: initial.default_cookies_file,
            proxy: initial.default_proxy,
          }));
          void validateOutputDirNow(initial.default_output_dir);
          applyTheme(initial.theme);
        } catch (err) {
          console.error("Failed to load initial settings:", err);
        } finally {
          void getCurrentWebviewWindow()
            .show()
            .catch((err) => console.error("Failed to show main window:", err));
        }

        const { settings: loaded, statuses: binStatuses } = await autoDetectBinaries(false);
        if (cancelled) return;
        setSettings(loaded);
        setStatuses(binStatuses);
        setJobConfig((prev) => ({
          ...prev,
          output_dir: prev.output_dir || loaded.default_output_dir,
        }));
        void validateOutputDirNow(loaded.default_output_dir);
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
                t(strings.app.updateBanner, { tag: latest.tag_name })
              );
            }
          } catch {
            // Silently ignore offline/rate-limit update checks on launch
          }
        }
      } catch (err) {
        console.error("Failed to initialize settings:", err);
      } finally {
        if (!cancelled) {
          setCheckingBinaries(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      void unlistenProgress.then((u) => u());
    };
  }, []);

  useEffect(() => {
    const theme = settings?.theme ?? "system";
    if (theme !== "system" || typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [settings?.theme]);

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

  const defaultAuth = useMemo(
    () => ({
      cookies_mode: settings?.default_cookies_mode ?? "none",
      cookies_browser: settings?.default_cookies_browser ?? "chrome",
      cookies_file: settings?.default_cookies_file ?? "",
      proxy: settings?.default_proxy ?? "",
    }),
    [
      settings?.default_cookies_mode,
      settings?.default_cookies_browser,
      settings?.default_cookies_file,
      settings?.default_proxy,
    ]
  );

  const handleAnalyze = useCallback(
    async (url: string, options?: AnalyzeOptions) => {
      analyzeCancelledRef.current = false;
      setAnalyzing(true);
      setAnalyzeError(null);
      setOpenSourceOpen(false);
      try {
        const info = await analyzeUrl(url, options);
        if (analyzeCancelledRef.current) return;
        setMedia(info);
        const activePreset = presets.find((p) => p.id === activePresetId);
        const preselected = selectStreamsByRules(
          info.formats,
          activePreset?.stream_rules
        );
        const presetOverridesAuth =
          !options &&
          activePreset &&
          activePreset.config.cookies_mode !== "default";
        // Reset source-specific state while preserving general/preset settings
        setJobConfig((prev) => ({
          ...prev,
          url: info.webpage_url || url,
          output_dir: prev.output_dir || settings?.default_output_dir || "",
          filename: info.suggested_filename,
          ...preselected,
          sub_langs: [],
          cookies_mode: options
            ? options.cookies_mode ?? defaultAuth.cookies_mode
            : presetOverridesAuth && activePreset.config.cookies_mode !== "default"
              ? activePreset.config.cookies_mode
              : defaultAuth.cookies_mode,
          cookies_browser: options
            ? options.cookies_browser ?? defaultAuth.cookies_browser
            : presetOverridesAuth
              ? activePreset.config.cookies_browser
              : defaultAuth.cookies_browser,
          cookies_file: options
            ? options.cookies_file ?? defaultAuth.cookies_file
            : presetOverridesAuth
              ? activePreset.config.cookies_file
              : defaultAuth.cookies_file,
          proxy: options
            ? options.proxy ?? defaultAuth.proxy
            : presetOverridesAuth && activePreset.config.proxy
              ? activePreset.config.proxy
              : defaultAuth.proxy,
        }));
        setActiveTab("streams");
      } catch (err) {
        if (!analyzeCancelledRef.current) {
          setAnalyzeError(err instanceof Error ? err.message : String(err));
          setOpenSourceOpen(true);
        }
      } finally {
        setAnalyzing(false);
      }
    },
    [settings, presets, activePresetId, defaultAuth]
  );

  const handleCancelAnalyze = useCallback(() => {
    analyzeCancelledRef.current = true;
    void cancelAnalyze();
  }, []);

  const isBusy = checkingBinaries || analyzing;

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isBusy) return;
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (isBusy) return;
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
  const outputDirValid = outputDirValidation?.valid ?? true;
  const outputDirReason =
    outputDirValidation?.reason ?? strings.destinationBar.invalidFolderDefault;
  const willStartExistingQueue =
    activeQueueCount > 0 && (!media || queueSnapshot.paused);
  const startBlockedByOutputDir =
    Boolean(media) && !outputDirValid && !willStartExistingQueue;

  const handleAddToQueue = async (startImmediately: boolean) => {
    if (!media) return;
    const dirCheck = await validateOutputDirNow(jobConfig.output_dir);
    if (dirCheck && !dirCheck.valid) {
      return;
    }
    const displayTitle = jobConfig.filename.trim() || media.title;
    try {
      await enqueueJob(
        displayTitle,
        media.thumbnail,
        jobConfig,
        startImmediately
      );
    } catch (err) {
      void validateOutputDirNow(jobConfig.output_dir);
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
  const s = strings.app;

  useEffect(() => {
    const anyModalOpen = settingsOpen || setupOpen || openSourceOpen;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isEditingField =
        target != null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      const key = e.key.toLowerCase();
      if (key === "o" && !anyModalOpen && !isBusy) {
        e.preventDefault();
        setAnalyzeError(null);
        setOpenSourceOpen(true);
      } else if (key === "," && !anyModalOpen && !isBusy) {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (key === "v" && !anyModalOpen && !isEditingField && !isBusy && clipboardUrl) {
        e.preventDefault();
        void handleAnalyze(clipboardUrl);
      } else if ((key === "k" || key === "b") && !anyModalOpen && !isBusy && media && outputDirValid) {
        e.preventDefault();
        void handleAddToQueue(false);
      } else if (
        e.key === "Enter" &&
        !anyModalOpen &&
        !isBusy &&
        !runningJob &&
        (media || activeQueueCount > 0) &&
        !startBlockedByOutputDir
      ) {
        e.preventDefault();
        void handleStartButton();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    settingsOpen,
    setupOpen,
    openSourceOpen,
    isBusy,
    clipboardUrl,
    media,
    runningJob,
    activeQueueCount,
    outputDirValid,
    startBlockedByOutputDir,
    handleAnalyze,
  ]);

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
            disabled={isBusy}
            title={s.toolbar.openUrlTooltip}
          >
            <FolderPlus size={17} />
            <span>{analyzing ? s.toolbar.analyzing : s.toolbar.openUrl}</span>
          </button>

          <button
            className="toolbar-btn"
            onClick={() => clipboardUrl && void handleAnalyze(clipboardUrl)}
            disabled={isBusy || !clipboardUrl}
            title={
              clipboardUrl
                ? t(s.toolbar.pasteUrlReadyTooltip, { url: clipboardUrl })
                : s.toolbar.pasteUrlEmptyTooltip
            }
          >
            <ClipboardPaste size={17} />
            <span>{s.toolbar.pasteUrl}</span>
          </button>

          <button
            className="toolbar-btn"
            disabled={
              isBusy ||
              Boolean(runningJob) ||
              (!media && activeQueueCount === 0) ||
              startBlockedByOutputDir
            }
            onClick={() => void handleStartButton()}
            title={
              startBlockedByOutputDir
                ? t(s.toolbar.startInvalidOutputDirTooltip, {
                    reason: outputDirReason,
                  })
                : s.toolbar.startTooltip
            }
          >
            <Play size={17} />
            <span>{s.toolbar.start}</span>
          </button>

          <button
            className="toolbar-btn"
            disabled={!runningJob}
            onClick={() => void stopCurrentJob()}
            title={s.toolbar.stopTooltip}
          >
            <Square size={17} />
            <span>{s.toolbar.stop}</span>
          </button>

          <button
            className="toolbar-btn"
            disabled={isBusy || !media || !outputDirValid}
            onClick={() => void handleAddToQueue(false)}
            title={
              media && !outputDirValid
                ? t(s.toolbar.addToQueueInvalidOutputDirTooltip, {
                    reason: outputDirReason,
                  })
                : s.toolbar.addToQueueTooltip
            }
          >
            <Plus size={17} />
            <span>{s.toolbar.addToQueue}</span>
          </button>
        </div>

        <div className="toolbar-group">
          <button
            className="toolbar-btn"
            disabled={isBusy}
            onClick={() => void openQueueWindow()}
            title={s.toolbar.queueTooltip}
          >
            <ListOrdered size={17} />
            <span>{t(s.toolbar.queueCount, { count: activeQueueCount })}</span>
          </button>

          <button
            className="toolbar-btn"
            disabled={isBusy}
            onClick={() => setSettingsOpen(true)}
            title={s.toolbar.settingsTooltip}
          >
            <Settings size={17} />
            <span>{s.toolbar.settings}</span>
          </button>
        </div>
      </header>

      {updateBanner && (
        <div className="banner-info">
          <span>{updateBanner}</span>
          <button className="link-btn" onClick={() => setSettingsOpen(true)}>
            {s.openSettings}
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
            setJobConfig((prev) => {
              const next = applyPresetToJobConfig(preset, prev);
              if (media && preset.stream_rules && preset.stream_rules.mode !== "none") {
                return {
                  ...next,
                  ...selectStreamsByRules(media.formats, preset.stream_rules),
                };
              }
              return next;
            });
            void setLastPresetId(preset.id);
          }}
          onPresetsChanged={refreshPresets}
        />
      )}

      {dragOver && (
        <div className="drop-overlay">
          <div className="drop-overlay-card">
            <Link2 size={28} />
            <strong>{s.dropOverlay}</strong>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      {!media ? (
        <main className="main-content">
          <div className="welcome-card">
            <h1>{s.name}</h1>
            <p className="subtitle">
              {s.welcomeSubtitlePrefix} <strong>{s.toolbar.openUrl}</strong>{" "}
              {s.welcomeSubtitleSuffix}
            </p>

            <div className="status-grid">
              <div className="status-item">
                <div className="status-item-title">
                  {checkingBinaries || !statuses ? (
                    <Loader2 size={18} className="text-muted spin" />
                  ) : statuses.yt_dlp.available ? (
                    <CheckCircle2 size={18} className="text-ok" />
                  ) : (
                    <AlertCircle size={18} className="text-err" />
                  )}
                  <strong>{s.ytDlpLabel}</strong>
                </div>
                <span className="status-detail">
                  {checkingBinaries || !statuses
                    ? s.checkingStatus
                    : statuses.yt_dlp.available
                    ? t(s.readyWithVersion, { version: statuses.yt_dlp.version ?? "" })
                    : s.notConfiguredHint}
                </span>
              </div>

              <div className="status-item">
                <div className="status-item-title">
                  {checkingBinaries || !statuses ? (
                    <Loader2 size={18} className="text-muted spin" />
                  ) : statuses.ffmpeg.available ? (
                    <CheckCircle2 size={18} className="text-ok" />
                  ) : (
                    <AlertCircle size={18} className="text-err" />
                  )}
                  <strong>{s.ffmpegLabel}</strong>
                </div>
                <span className="status-detail">
                  {checkingBinaries || !statuses
                    ? s.checkingStatus
                    : statuses.ffmpeg.available
                    ? t(s.readyWithVersion, { version: statuses.ffmpeg.version ?? "" })
                    : s.notConfiguredHint}
                </span>
              </div>
            </div>

            <div className="welcome-actions">
              <button
                className="btn btn-primary"
                disabled={isBusy}
                onClick={() => {
                  setAnalyzeError(null);
                  setOpenSourceOpen(true);
                }}
              >
                <FolderPlus size={16} />
                {s.toolbar.openUrl}
              </button>
              {clipboardUrl && (
                <button
                  className="btn btn-secondary"
                  onClick={() => void handleAnalyze(clipboardUrl)}
                  disabled={isBusy}
                >
                  <ClipboardPaste size={16} />
                  {s.toolbar.pasteUrl}
                </button>
              )}
              <button
                className="btn btn-secondary"
                disabled={isBusy}
                onClick={() => setSettingsOpen(true)}
              >
                <Settings size={16} />
                {s.toolbar.settings}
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

          <DestinationBar
            config={jobConfig}
            defaultOutputDir={settings?.default_output_dir ?? ""}
            outputDirValidation={outputDirValidation}
            onValidateNow={(dir) => void validateOutputDirNow(dir)}
            onValidationUpdate={setOutputDirValidation}
            onChange={setJobConfig}
          />
        </main>
      )}

      {/* Bottom Status Bar */}
      <footer className="status-bar">
        <div className="status-bar-left">
          {analyzing ? (
            <span>{s.status.analyzing}</span>
          ) : runningJob ? (
            <>
              <span className="status-job-title" title={runningJob.title}>
                {runningJob.phase ?? s.status.runningFallback}: {runningJob.title}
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
                {runningJob.eta ? ` • ${s.status.etaPrefix} ${runningJob.eta}` : ""}
              </span>
            </>
          ) : (
            <span>{s.status.idle}</span>
          )}
        </div>
        <span>{t(s.status.binariesReady, { ready: readyCount })}</span>
      </footer>

      <OpenSourceModal
        isOpen={openSourceOpen}
        analyzing={analyzing}
        error={analyzeError}
        defaultAuth={defaultAuth}
        onClose={() => setOpenSourceOpen(false)}
        onAnalyze={handleAnalyze}
      />

      {settings && (
        <SettingsModal
          isOpen={settingsOpen}
          initialSettings={settings}
          statuses={statuses}
          onClose={() => setSettingsOpen(false)}
          onSettingsSaved={(updated) => {
            setSettings(updated);
            if (!media) {
              setJobConfig((prev) => ({
                ...prev,
                cookies_mode: updated.default_cookies_mode,
                cookies_browser: updated.default_cookies_browser,
                cookies_file: updated.default_cookies_file,
                proxy: updated.default_proxy,
              }));
            }
          }}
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

      <BusyOverlay
        isOpen={isBusy}
        title={checkingBinaries ? s.busy.checkingTitle : s.busy.analyzingTitle}
        message={checkingBinaries ? checkProgressMessage : s.busy.analyzingDetail}
        cancelLabel={analyzing ? s.busy.cancel : undefined}
        onCancel={analyzing ? handleCancelAnalyze : undefined}
      />
    </div>
  );
}

export default App;
