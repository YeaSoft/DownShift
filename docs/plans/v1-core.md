# DownShift — Implementation Plan & Milestones (v1 Core)

> **Application Name:** `DownShift` (`com.yeasoft.downshift`)  
> **Stack:** Tauri v2 (Rust backend + TypeScript/React frontend)  
> **Reference Spec:** [technical-specification.md](../technical-specification.md)

## Status Summary

| Milestone | Status | Completed | Notes |
| :--- | :--- | :--- | :--- |
| **Milestone 1:** Project Scaffolding & Binary Management | ✅ Done | 2026-11-19 | Local macOS build & tests passed; CI workflow added (runs on push). |
| **Milestone 2:** URL Analysis & Streams / Summary Tab | ✅ Done | 2026-11-19 | `Analyzer`, `CommandBuilder`, Open Source modal, URL drag-and-drop, and multi-audio Streams tab verified. |
| **Milestone 3:** Configuration Tabs & Live Command Preview | ✅ Done | 2026-11-19 | All 6 tabs, expanded `JobConfig` & `CommandBuilder`, shell-safe extra args, and Live Command Preview verified. |
| **Milestone 4:** Queue Engine, Persistence & Queue Window | ✅ Done | 2026-11-19 | Sequential `QueueManager`, `queue.json` persistence, HandBrake-style idle/edit/clear-all, and multi-window Queue UI. |
| **Milestone 5:** Presets & Polish | ✅ Done | 2026-11-19 | Versioned `system_presets.json`, `PresetStore`, Save/Update/Delete/Export/Import UI, and Tauri bundler config. |

---

## Milestone 1: Project Scaffolding & Binary Management
**Goal:** Bootable cross-platform Tauri v2 app with working Settings and `yt-dlp` / `ffmpeg` binary resolution.

### Tasks
- [x] Initialize Tauri v2 project (`src-tauri/` Rust backend + React/TypeScript frontend).
- [x] Set up app data directory layout (`bin/`, `presets.json`, `queue` persistence).
- [x] Implement `BinaryManager` in Rust:
  - [x] Resolve managed vs. external paths for `yt-dlp` and `ffmpeg`.
  - [x] Run `--version` / `-version` checks.
  - [x] Implement managed `yt-dlp` downloader & in-app updater (GitHub Releases API) + `ffmpeg` setup/detection.
- [x] Build **Settings Window / Modal** UI:
  - [x] Binary mode toggles (Managed vs. External path picker + Verify button).
  - [x] `yt-dlp` Update button with version display.
  - [x] Default output directory picker & Theme selector (System/Light/Dark).
- [x] Set up GitHub Actions CI matrix (`macos-latest`, `windows-latest`, `ubuntu-latest`) to run `cargo test`, frontend type-checks/tests, and verify Tauri compilation across all three OSes.

### Verification
- [x] **Local (macOS):** `npm run build`, `npm test`, `cargo test`, and `cargo check` pass; unit tests for cross-platform binary/path resolution and settings persistence pass.
- [x] **CI (macOS / Windows / Linux):** GitHub Actions matrix compiles and passes all backend/frontend tests on all three platforms (verified on push).

---

## Milestone 2: URL Analysis & Streams / Summary Tab
**Goal:** Open a URL, inspect it via `yt-dlp -j`, and select video + multi-audio streams.

### Tasks
- [x] Implement `Analyzer` in Rust:
  - [x] Spawn `yt-dlp -j --no-playlist <url>` (applying configured cookies/proxy if set).
  - [x] Parse JSON into structured `MediaInfo` (metadata, categorized formats, subtitles, chapters).
  - [x] Implement OS-safe filename sanitization from video title.
- [x] Build **Main Window** shell:
  - [x] Top toolbar with **Open URL** button (always opens the URL entry modal on first click, with native clipboard Paste button + loading/error state), **Paste URL** button (enabled only when a valid `http(s)://` URL is in the clipboard), and empty-state welcome/drop panel.
  - [x] Drag-and-drop handler for `http(s)://` URLs (`text/uri-list` / `text/plain`) on the Main Window.
  - [x] State reset on new URL analysis (resetting source metadata, streams, subtitles, and filename while preserving general settings).
  - [x] **Source Header** (thumbnail, title, duration, uploader).
  - [x] **Streams / Summary** tab:
    - [x] Destination folder & filename inputs.
    - [x] Stream table with checkboxes supporting combined streams OR video + **multiple audio tracks** (`--audio-multistreams`).
- [x] Implement `CommandBuilder` (initial version for formats & output path).

### Verification
- [x] Analyzing a single video URL (e.g. YouTube or `arte.de` multi-audio documentary) populates the Source Header and stream table accurately.
- [x] Selecting 1 video + 2 audio streams generates the expected `-f <v>+<a1>+<a2> --audio-multistreams` arguments.

### Representative Test URLs
* **ARD Mediathek (TV series episode):** `https://www.ardmediathek.de/video/tatort/narrentanz-2026/wdr/Y3JpZDovL3dkci5kZS9CZWl0cmFnLXNvcGhvcmEtOTA3NDhhYTctY2ViMi00YjM4LWJkYzQtNTM3YmQ5OTljMjlk`
* **ARTE (opera):** `https://www.arte.tv/de/videos/132127-000-A/georg-friedrich-haendel-agrippina/`
* **ARTE (multi-audio documentary):** `https://www.arte.tv/de/videos/128061-000-A/ki-die-letzte-erfindung-der-menschheit/`
* **YouTube:** `https://youtu.be/HciQuGyjL9I?si=97iHJOcQAhyNY_Tl`

---

## Milestone 3: Configuration Tabs & Live Command Preview
**Goal:** Complete all HandBrake-style configuration tabs and deterministic CLI command generation.

### Tasks
- [x] Expand `JobConfig` data model and `CommandBuilder` in Rust to cover:
  - [x] **Format / Post-Processing:** Merge container (`mp4`/`mkv`/`webm`), audio-only extraction (`-x`), remux/recode.
  - [x] **Subtitles:** "Select All Subtitles" (`--all-subs`), include auto-generated (`--write-auto-subs`), per-language checkboxes (`--sub-langs`), embed vs. external files.
  - [x] **Metadata & Extras:** Embed metadata, thumbnail, chapters, SponsorBlock mark/remove categories.
  - [x] **Network & Auth:** Cookies from browser/file, proxy, rate limit, concurrent fragments (`-N`).
  - [x] **Advanced:** Custom extra CLI flags (safe arg splitting) + **Live Command Preview** with Copy button.
- [x] Build the corresponding 5 frontend tabs and bind them to `JobConfig` state.
- [x] Add unit tests for `CommandBuilder` covering multi-audio, all-subs, audio-only, SponsorBlock, and custom flags.

### Verification
- [x] Changing options in any tab immediately updates the **Live Command Preview** in the Advanced tab.
- [x] All `CommandBuilder` unit tests pass.

---

## Milestone 4: Queue Engine, Persistence & Queue Window
**Goal:** Sequential, persistent job queue with live progress, command-line inspection, and activity logs.

### Tasks
- [x] Implement `QueueManager` in Rust:
  - [x] Persistent storage (`queue.json` or SQLite) loaded on startup (resetting interrupted `Running` jobs to `Pending`).
  - [x] Sequential execution loop (1 job at a time) using `tokio::process`.
  - [x] Structured progress parsing via `--newline --progress-template` emitting Tauri events (`progress`, `phase`, `log_line`, `job_status`).
  - [x] Clean job cancellation (`Stop`) and queue pause/resume.
- [x] Wire Main Window toolbar buttons (**Start**, **Stop**, **Add to Queue**, **Queue**) and bottom status bar.
- [x] Build dedicated **Queue Window** (Tauri multi-window):
  - [x] Job list with status, progress %, speed, ETA, phase.
  - [x] Controls: Reorder (Up/Down), Remove, Retry failed, Clear completed, Pause/Resume, Reveal in Finder/Explorer.
  - [x] **Command Line Inspector** panel/modal for each queued job (`resolved_args`).
  - [x] **Activity Log** viewer streaming raw `yt-dlp` output per job.
- [x] **HandBrake-style Queue Refinements:**
  - [x] Queue defaults to **NOT RUNNING** (`paused: true`) on startup and automatically returns to **NOT RUNNING** once all pending jobs finish.
  - [x] **Edit** button on non-running queue items: restores the job's `JobConfig` into the Main Window (focusing Main Window) and removes the item from the queue.
  - [x] **Clear All** button in Queue Window to remove all non-running jobs.

### Verification
- [x] Queue persistence (`queue.json` roundtrip & `Running` → `Pending` startup reset), progress template parsing, and phase/filepath detection pass unit tests.
- [x] Queue stays idle when adding jobs until **Start** is clicked, returns to idle when all jobs finish, and **Edit** / **Clear All** work as specified.
- [x] Interactive GUI smoke test (`npm run tauri dev`): verify multi-audio + subtitle download, live progress/ETA/phase, restart persistence, and `Stop` cancellation.

---

## Milestone 5: Presets & Polish
**Goal:** HandBrake-style Presets system, UX polish, and cross-platform packaging.

### Tasks
- [x] Create bundled `src-tauri/resources/system_presets.json` (with top-level `version` and initial system presets: *Best Quality*, *MP4 Compatible*, *Audio Only MP3*, *Multi-Audio MKV*).
- [x] Implement `PresetStore` in Rust:
  - [x] Seed/upgrade `app_data_dir/system_presets.json` on startup when missing or when bundled `version` is newer.
  - [x] Persist custom user presets separately in `app_data_dir/presets.json` with future-ready `stream_rules` schema placeholder.
  - [x] Support exporting user presets to a `.json` file and importing presets from a `.json` file.
- [x] Build Preset selector + Save/Update/Delete + Export/Import Preset UI in the Main Window top bar.
- [x] End-to-end testing across macOS, Windows, and Linux (paths, process termination, binary updates, dark/light themes).
- [x] Configure Tauri bundler for release artifacts (`.dmg`/`.app`, `.msi`/`.exe`, `.AppImage`/`.deb`).

### Verification
- [x] `PresetStore` unit tests pass (versioned `system_presets.json` seeding/upgrading, user preset CRUD, export/import roundtrip).
- [x] **Local (macOS):** Release `.dmg`/`.app` build launches and completes an end-to-end download.
- [x] **CI & Manual (Windows / Linux):** CI produces `.msi`/`.exe` and `.AppImage`/`.deb` artifacts cleanly, with manual smoke-testing on target OSes/VMs.
