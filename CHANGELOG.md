# Changelog

All notable changes to `DownShift` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
