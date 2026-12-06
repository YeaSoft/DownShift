# Changelog

All notable changes to `DownShift` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0] - 2026-12-06

### Added
* **Tabbed Settings & Global Network & Auth Defaults:**
  * Reorganized `SettingsModal` into **General**, **Binaries**, and **Network & Auth** tabs.
  * Added global `default_cookies_mode`, `default_cookies_browser`, `default_cookies_file`, and `default_proxy` to `AppSettings` and extracted a shared `AuthProxyFields` component (hiding the macOS-only **Safari** option on Windows and Linux).
* **Authenticated `yt-dlp -J` Analysis & `Open URL` Overrides:**
  * Added `AnalyzeOptions` to `analyze_url` with `AppSettings` fallback so **Open URL**, **Paste URL**, and **Drag & Drop** can inspect login-gated or proxied URLs.
  * Added a collapsible **Network & Auth Options** section to `OpenSourceModal` that pre-fills from Settings and carries resolved auth/proxy settings into `JobConfig`.
* **Preset Network & Auth Inheritance (`"default"` Mode):**
  * Added `PresetCookiesMode::Default` and bumped `system_presets.json` to `version: 5` so built-in presets preserve global/per-URL Network & Auth settings unless explicitly overridden.

### Changed
* **Audio Stream Sorting:**
  * Updated `sortAudioFormats` to sort audio streams by bitrate descending first (with `format_note` length and `format_id` length as tie-breakers), making the Audio Streams table and general audio pre-selection deterministic.

## [0.4.1] - 2026-12-04

### Fixed
* **Startup Theme Flash:**
  * Applied cached/system theme synchronously in `index.html` and `src/main.tsx` before first paint, loaded `getSettings()` and applied the configured theme before showing the Main Window (`"visible": false` until ready), and added live OS `prefers-color-scheme` change tracking when set to `system`.
* **Destination Path Validation:**
  * Re-validated `output_dir` before enqueuing in `handleAddToQueue`, triggered immediate validation on `#dest-folder` blur, used a red focus ring when invalid, and logged `validate_output_dir` IPC errors instead of ignoring them silently.

## [0.4.0] - 2026-12-03

### Added
* **Startup Binary Check & Cancelable `yt-dlp -J` Busy Overlay:**
  * Replaced the initial startup error flash with a neutral gray/unknown binary status (`Checking...`) until initial detection finishes.
  * Parallelized `yt-dlp` and `ffmpeg` binary probes (`std::thread::scope`) and emitted live `binaries:check-progress` step updates.
  * Added a reusable translucent `BusyOverlay` component with spinner, indeterminate progress bar, and live status message for startup checks and `yt-dlp -J` analysis, while guarding shortcuts and drag-and-drop when busy.
  * Added `cancel_analyze` support with a **Cancel** button on the analysis overlay to abort running `yt-dlp -J` processes cleanly.
* **Destination Path Validation & Guardrails:**
  * Added `validate_output_dir` and `create_output_dir` Tauri commands and enforced output directory validity in `QueueManager::enqueue_job` with unit tests.
  * Added debounced validation in `DestinationBar` with red border/tint styling, an inline warning icon with descriptive tooltip, and a one-click **Create Folder** button when a path does not exist yet.
  * Guarded **Add to Queue** (`Cmd/Ctrl+K`/`B`) and **Start** (`Cmd/Ctrl+Enter` when queuing active media) while the destination folder is invalid, keeping **Start** enabled when resuming/starting existing valid pending queue jobs.

### Fixed
* **Linux Secondary Window Icon:**
  * Explicitly applied `app.default_window_icon()` when creating the Queue Window so X11 `_NET_WM_ICON` is set on all windows, and documented Linux Wayland AppImage `.desktop` integration in `README.md`.

## [0.3.0] - 2026-12-01

### Added
* **Main Window Productivity & i18n-Ready UI:**
  * Keyboard shortcuts: `Cmd/Ctrl+O` (Open URL), `Cmd/Ctrl+V` (Paste URL when not typing in an input), `Cmd/Ctrl+K` / `Cmd/Ctrl+B` (Add to Queue), `Cmd/Ctrl+Enter` (Start), and `Cmd/Ctrl+,` (Settings).
  * Persist the last active Preset across restarts (`last_preset_id`) and added a **Reset to Default** (`↺`) button in `DestinationBar`.
  * File overwrite mode (`--no-overwrites` / `--force-overwrites`) on the Format tab.
  * Extracted all UI strings and added option tooltips into `src/i18n/en.ts`.
* **Queue Window & Post-Download Experience:**
  * **Open / Play File** action for completed jobs in `QueueWindow`.
  * Persist and restore Queue Window size/position across sessions.
  * Optional desktop notification (`notify_on_queue_complete`) when a queue batch finishes.
  * Actionable error summaries for common `yt-dlp` failures (auth/cookies, geo-restriction, missing FFmpeg, network/SSL, unavailable media).
* **Preset Stream Pre-Selection & Cleaner Streams Table:**
  * Expanded `stream_rules` (`mode`, `max_height`, ordered `preferred_vcodecs` and `preferred_acodecs` precedence lists, `preferred_audio_langs`, `select_all_matching_audio`) with `system_presets.json` v4 defaults and Save/Edit Preset UI.
  * Automatically pre-selects matching streams on URL analysis and preset switch, sorts video/audio streams by resolution/bitrate, and displays friendly codec labels (`H.264`, `HEVC`, `AV1`, `VP9`, `AAC`, `Opus`).

### Fixed
* **Linux AppImage Host Binary Detection (#1):**
  * Stripped AppImage-injected `$APPDIR` entries from `LD_LIBRARY_PATH` and removed `PYTHONHOME` / `PYTHONPATH` / `LD_PRELOAD` when spawning child processes so host Python `yt-dlp` (`/usr/bin/yt-dlp`) runs cleanly on Arch/Omarchy Linux.

## [0.2.0] - 2026-11-30

### Added
* **Smart Binary Onboarding & Auto-Discovery:**
  * Automatically searches `PATH` and OS-specific package manager locations (Homebrew/MacPorts on macOS, Linux system/Snap/Linuxbrew paths, WinGet/Scoop/Chocolatey on Windows) for `yt-dlp` and `ffmpeg` on startup without overwriting working user configs.
  * Guided **Setup Modal** when either tool is missing, offering 1-click **Download Missing Tools** (switches missing tools to `Managed` and downloads them), plus an **Auto-Detect** button in Settings.
* **Persistent Destination Bar:**
  * Moved **Save As** (filename + resolved output extension hint badge) and **To** (output folder + **Browse**) out of `StreamsTab` into a persistent bar pinned below the configuration tabs across all tabs.

### Changed
* **Compact Queue Window Layout:**
  * Non-running queue items (`pending`, `completed`, `failed`, `cancelled`) now render as compact single-line rows without a progress bar or `0.0% / speed / ETA` row; only the active `running` job expands to show the progress bar and live metrics.
  * Error messages for `failed` jobs are shown in the bottom detail pane and status badge tooltip.
* **macOS Managed FFmpeg:**
  * Switched managed macOS `ffmpeg` downloads from retired `evermeet.cx` to native `arm64`/`amd64` static builds from `ffmpeg.martin-riedl.de`.

### Fixed
* **Windows Queue Window Deadlock:**
  * Made `open_queue_window` async and removed the URL hash from `WebviewUrl::App` (detecting the Queue Window via `getCurrentWebviewWindow().label`) to prevent WebView2 from hanging on Windows, and ensured closing the Main Window exits cleanly.
* **Windows `yt-dlp` Subprocess Encoding (`Errno 22`):**
  * Set `PYTHONUTF8=1`, `PYTHONIOENCODING=utf-8`, `Stdio::null()` for `stdin`, and `CREATE_NO_WINDOW` when spawning `yt-dlp` / `ffmpeg` on Windows so non-ASCII filenames and piped output work reliably.

## [0.1.0] - 2026-11-20

### Added
* **Project Scaffolding & Binary Management (Milestone 1):**
  * Tauri v2 desktop application (Rust backend + TypeScript/React frontend) with macOS, Windows, and Linux GitHub Actions CI matrix.
  * `BinaryManager` supporting app-managed `yt-dlp` (with in-app GitHub Releases updater) and `ffmpeg`, plus external binary path configuration and verification.
  * Settings modal with binary mode selection, default output directory picker, launch update check toggle, and System/Light/Dark theme support.
* **URL Analysis & Streams Tab (Milestone 2):**
  * `Analyzer` using `yt-dlp -j --no-playlist` with OS-safe filename sanitization and HLS audio-only stream classification.
  * HandBrake-inspired **Open URL** modal, **Paste URL** toolbar button (via native clipboard), and window-wide URL drag-and-drop.
  * `SourceHeader` and `StreamsTab` supporting combined streams or 1 video + multiple audio tracks (`--audio-multistreams`).
* **Configuration Tabs & Live Command Preview (Milestone 3):**
  * Pure, unit-tested `CommandBuilder` supporting all 6 tabs: Streams, Format/Post-Processing, Subtitles (including `--all-subs` and `--convert-subs`), Metadata & SponsorBlock, Network & Auth, and Advanced custom CLI args with Live Command Preview.
* **Sequential Persistent Queue & Queue Window (Milestone 4):**
  * `QueueManager` with atomic `queue.json` persistence, startup `Running -> Pending` reset, HandBrake-style **Not Running** default/auto-idle state, throttled ETA/speed updates, and process-tree cancellation on Stop or app exit.
  * Dedicated `QueueWindow` with Start/Pause/Stop, pointer drag-and-drop grip reordering, Edit (restore job to Main Window), Retry, Clear Finished/All, Reveal in Finder/Explorer, Command Line inspector, and live Activity Log viewer.
* **Versioned Presets & Export/Import (Milestone 5):**
  * Bundled versioned `system_presets.json` (v2, including `--remux-video mkv` for single-stream MKV output) with automatic version-based upgrades and separate user `presets.json` storage.
  * `PresetBar` UI for selecting, saving, updating, deleting, exporting, and importing `.json` presets.
* **Branding, Packaging & CI/Release:**
  * Official **DownShift** branding (`com.yeasoft.downshift`), custom gear-shift application icon set, and macOS About box copyright metadata.
  * Ad-hoc macOS code signing (`signingIdentity: "-"`) and cross-platform GitHub Actions release workflow (`.github/workflows/release.yml`) for Universal macOS, Windows, and Linux bundles.
