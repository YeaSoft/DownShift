# Changelog

All notable changes to `DownShift` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
