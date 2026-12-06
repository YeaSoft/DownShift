# DownShift — Technical Specification (v1)

> **Status:** Draft v1.0  
> **Application Name:** `DownShift` (`com.yeasoft.downshift`)  
> **Target Platforms:** Cross-platform (macOS, Windows, Linux)

---

## 1. Overview

`DownShift` is a cross-platform desktop GUI wrapper for [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) inspired by [HandBrake](https://handbrake.fr). It provides an inspect → configure → queue/execute workflow for downloading single-video media URLs with full control over stream selection (including multiple audio tracks), subtitles, post-processing, and job queuing.

### 1.1 Core Workflow
1. User clicks **Open URL** in the top toolbar (opening the **Open URL** dialog), clicks **Paste URL** (when a valid `http(s)://` URL is in the clipboard), or **drags and drops** a URL onto the Main Window.
2. `DownShift` invokes `yt-dlp -j --no-playlist <url>` to extract structured JSON metadata.
3. On analysis completion, source-specific UI state (Source Header, streams, subtitles, destination filename) is reset to the new URL's values, while the active **Preset** and general/network settings remain applied.
4. The UI displays the **Source Header** (title, thumbnail, duration, uploader, upload date) and populates the **Streams / Summary** tab and **Subtitles** tab.
5. User selects desired streams (combined, or video + one or more audio tracks), destination folder/filename, and options across the configuration tabs (or switches **Presets**).
6. User clicks **Add to Queue** or **Start** (starts immediately if the queue is idle/empty), or **Stop** to cancel the active job, or opens the **Queue** window.

### 1.2 Scope & Non-Goals for v1
* **In Scope (v1):** Single-video URLs (`--no-playlist`), multi-audio track selection, subtitle selection (including "Select All"), HandBrake-style tabs, Presets, persistent sequential queue, command-line inspection, raw activity logs, managed & external `yt-dlp`/`ffmpeg` binaries.
* **Out of Scope / Deferred:** Playlist & channel batch-picking UI (planned for a future version).

---

## 2. Architecture & Tech Stack

* **Framework:** **Tauri v2**
  * **Backend:** Rust (tokio async runtime, `serde` / `serde_json`, process management, SQLite or JSON file persistence, HTTP binary updater).
  * **Frontend:** TypeScript + React (with a component library / Tailwind CSS for responsive desktop UI, dark/light/system theme support).
* **Multi-Window Architecture:**
  * **Main Window:** URL bar, Source Header, Preset bar, Action toolbar (`Start`, `Stop`, `Add to Queue`, `Queue`), 6 configuration tabs, and bottom status/progress bar.
  * **Queue Window:** Dedicated window listing pending, running, completed, failed, and cancelled jobs with controls, command-line viewer, and per-job/global activity log.
  * **Settings Window / Modal:** Binary configuration (`yt-dlp`, `ffmpeg`), default output directory, and minimal app preferences.

```
┌──────────────────────────────────────────────────────────┐
│                  Frontend (TypeScript/React)             │
│  Main Window  │  Queue Window  │  Settings / Log Viewer  │
└───────┬──────────────────┬───────────────────────┬───────┘
        │  Tauri IPC (Commands & Event Streams)    │
┌───────▼──────────────────▼───────────────────────▼───────┐
│                    Backend (Rust / Tauri)                │
│  • Analyzer (yt-dlp -j)                                  │
│  • Command Builder (DownloadConfig -> CLI args)          │
│  • Queue Manager (Sequential 1-job runner + persistence) │
│  • Binary Manager (Bundled/managed + external paths)     │
│  • Preset Store (JSON persistence)                       │
└──────────────────────────┬───────────────────────────────┘
                           │ std::process / tokio::process
              ┌────────────▼────────────┐
              │  yt-dlp   &   ffmpeg    │
              └─────────────────────────┘
```

---

## 3. Binary & Dependency Management

`DownShift` depends on `yt-dlp` and `ffmpeg` (and optionally a JS runtime if required by specific `yt-dlp` extractors).

### 3.1 Modes
Configurable per binary (`yt-dlp` and `ffmpeg`) in **Settings**:
1. **Managed (Default):**
   * Stored in the OS-standard app data directory (e.g., `app_data_dir/bin/`).
   * On first launch (or if missing), `DownShift` downloads or extracts the platform-appropriate release binary.
   * **Update Button:** Checks the latest `yt-dlp` release (e.g., GitHub Releases API) and updates the managed binary in-place when no job is running, displaying current vs. latest version.
2. **External (Custom Path):**
   * User specifies a path to an existing `yt-dlp` or `ffmpeg` executable (or resolves from `PATH`).
   * **Verify / Test** button runs `<binary> --version` and displays the detected version.

### 3.2 Auto-Discovery & Onboarding
* On startup, if either `yt-dlp` or `ffmpeg` is not yet configured/available, `DownShift` checks `PATH` and OS-specific well-known package manager locations (e.g., `/opt/homebrew/bin`, `/usr/local/bin`, `/opt/local/bin` on macOS; `/usr/local/bin`, `/usr/bin`, `~/.local/bin`, `/snap/bin` on Linux; WinGet/Scoop/Chocolatey/standard `ffmpeg` folders on Windows) and verifies candidates with `--version` / `-version`.
* Valid discovered binaries are automatically saved as `External` in `settings.json` without overwriting any existing working user configuration.
* If either binary is still missing after auto-discovery, a **Setup Modal** appears immediately offering 1-click **"Download Missing Tools"** (switching missing tools to `Managed` and downloading them), **"Choose Manually..."** (Settings), or **"Skip for Now"**.

---

## 4. Source Analysis (`yt-dlp -j`)

* **Command:** `yt-dlp -j --no-playlist --no-warnings [auth/proxy flags] <url>`
  * `AnalyzeOptions` (`--cookies-from-browser`, `--cookies`, `--proxy`) may be supplied per-URL from the **Open URL** dialog; when omitted (e.g., **Paste URL** or **Drag & Drop**), `Analyzer` falls back to the global Network & Auth defaults in `AppSettings`. On analysis completion, the resolved auth/proxy settings populate `JobConfig` so they carry over to the download.
* **Parsed Fields:**
  * **Metadata:** `id`, `title`, `uploader`, `channel`, `duration`, `upload_date`, `thumbnail`, `webpage_url`, `extractor`.
  * **Formats (`formats[]`):** `format_id`, `ext`, `vcodec`, `acodec`, `resolution` / `width` x `height`, `fps`, `tbr`, `vbr`, `abr`, `filesize` / `filesize_approx`, `format_note`, `language`, `protocol`.
    * Categorized in UI as **Video-only** (`vcodec != "none" && acodec == "none"`), **Audio-only** (`acodec != "none" && vcodec == "none"`), or **Combined** (`vcodec != "none" && acodec != "none"`).
  * **Subtitles:** `subtitles` (manual) and `automatic_captions` (auto-generated), keyed by language code.
  * **Chapters:** `chapters[]` (if present, indicated in Metadata & Extras).
* **Filename Suggestion:** Sanitize `title` for the host OS filesystem (strip/replace illegal characters like `/ \ : * ? " < > |`) and pre-fill the destination filename field.

---

## 5. User Interface & Configuration Tabs

### 5.1 Main Window Layout
* **Top Toolbar (HandBrake-style):**
  * **Open URL** (always opens the **Open URL** modal dialog with a URL input, native clipboard Paste button, a collapsible **Network & Auth Options** override section pre-filled from Settings defaults, and **Analyze** trigger)
  * **Paste URL** (enabled only when a valid `http(s)://` URL is detected in the clipboard; immediately analyzes it)
  * **Presets** dropdown + Save/Manage preset button
  * **Start** (adds current config & starts immediately if queue is idle; or resumes paused queue)
  * **Stop** (terminates the currently running job cleanly, then kills process group if needed)
  * **Add to Queue** (enqueues current config without interrupting/starting)
  * **Queue (N)** (opens/focuses the Queue window, showing badge count of pending/active jobs)
  * **Settings** (opens Settings)
* **Empty State & Drag-and-Drop:**
  * Before a URL is loaded, the main area displays a HandBrake-style welcome panel with an **Open Source** button and drop target hint.
  * Dropping an `http://` or `https://` URL (via HTML5 `dragover`/`drop` `text/uri-list` or `text/plain`) anywhere on the Main Window triggers analysis and resets source-specific state to the new URL.
* **Source Header:** Thumbnail preview, video title, duration (`HH:MM:SS`), uploader, and source extractor badge.
* **Tabs:**
  1. **Streams / Summary**
     * Stream table(s) with checkboxes:
       * Supports selecting **one combined stream**, OR **one video stream + one or more audio streams** (for multi-language tracks such as `arte.de` documentaries).
       * Displays: Format ID, Type (Video/Audio/Combined), Container (`ext`), Resolution/FPS, Video Codec, Audio Codec, Language, Bitrate, Approx. Size.
  2. **Format / Post-Processing**
     * **Container / Merge Format** (`--merge-output-format`: Auto, `mp4`, `mkv`, `webm`).
     * **Audio-Only Extraction** toggle (`-x` / `--extract-audio`) with target format (`mp3`, `m4a`, `flac`, `opus`, `wav`) and quality.
     * **Remux Video** (`--remux-video`) / **Recode Video** (`--recode-video`) options.
  3. **Subtitles**
     * **"Select All Subtitles"** checkbox (`--all-subs`).
     * Toggle: **Include Auto-Generated Captions** (`--write-auto-subs`).
     * Checkable list of available subtitle languages (`--sub-langs`).
     * Convert subtitles (`--convert-subs`: None, `srt`, `vtt`, `ass`, `lrc`).
     * Delivery mode: **Embed in container** (`--embed-subs`) vs. **Save as external files** (`--write-subs` + `--sub-format` e.g., `srt`, `vtt`, `ass`).
  4. **Metadata & Extras**
     * Embed Metadata (`--embed-metadata`)
     * Embed Thumbnail (`--embed-thumbnail`)
     * Embed Chapters (`--embed-chapters`)
     * **SponsorBlock:** Off / Mark chapters (`--sponsorblock-mark`) / Remove segments (`--sponsorblock-remove`), with category checkboxes (sponsor, intro, outro, selfpromo, etc.).
  5. **Network & Auth**
     * **Cookies:** None / From Browser (`--cookies-from-browser`: Chrome, Firefox, Safari, Edge, Brave) / From File (`--cookies <path>`).
     * **Proxy URL** (`--proxy`).
     * **Rate Limit** (`--limit-rate`, e.g. `5M`).
     * **Concurrent Fragments** (`-N`).
  6. **Advanced**
     * **Extra CLI Arguments** text field (parsed safely via shell-words splitting).
     * **Live Command Preview:** Read-only monospace view of the exact `yt-dlp` command and arguments generated from all current tab settings, with a **Copy** button.

* **Persistent Destination Bar (Below Tabs):**
  * Positioned directly underneath the tabbed panes (above the bottom status bar) so it remains visible across all tabs:
    * **Save As** (destination filename edit field + resolved extension hint badge).
    * **To** (output folder input + **Browse** button).
* **Bottom Status Bar:** Displays active job name, progress bar (%), download speed, ETA, and current phase (`Idle`, `Downloading`, `Merging`, `Post-processing`).

---

## 6. Command Builder

A pure, deterministic Rust module (`command_builder.rs`) translates a `JobConfig` into an exact `Vec<String>` of arguments for `yt-dlp`:

* **Format Selection (`-f`):**
  * Combined stream: `-f <id>`
  * Video + 1 Audio: `-f <video_id>+<audio_id>`
  * Video + Multiple Audio: `-f <video_id>+<audio_1>+<audio_2> --audio-multistreams`
  * Audio-only extraction: `-f <audio_id>` (or best audio) + `-x --audio-format <fmt>`
* **Output Path (`-o`):**
  * Built from `output_dir` + sanitized `filename` + `.%(ext)s` (so `yt-dlp` appends the final merged/extracted extension cleanly).
* **Progress Parsing:**
  * Always pass `--newline` and `--progress-template` (structured prefix like `download:[downshift] %(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress.status)s`) so the Rust runner can reliably parse `%`, speed, ETA, and phase without fragile regexes, while still forwarding raw stdout/stderr lines to the Activity Log.

---

## 7. Presets

* **System Presets (`system_presets.json`):**
  * Bundled in `src-tauri/resources/system_presets.json` with a top-level integer `version` field and `presets` array (each with `id`, `name`, `category`, `config`, and `stream_rules`).
  * On startup, if `app_data_dir/system_presets.json` is missing—or has a lower `version` than the bundled copy—`PresetStore` installs/updates `app_data_dir/system_presets.json`. Keeping the runtime copy in `app_data_dir` allows future in-app preset updates without updating the signed application binary.
  * Initial system presets: *Best Quality (Auto)*, *MP4 Compatible (H.264/AAC)*, *Audio Only (MP3)*, *Multi-Audio MKV (Subs + Metadata)*.
* **Custom User Presets (`presets.json`):**
  * Stored separately in `app_data_dir/presets.json` so updating `system_presets.json` never touches user presets.
  * Users can save current tab configurations (Format/Post-Processing, Subtitles, Metadata & Extras, Network & Auth, Advanced) as a named preset, update, delete, **export** to a `.json` file, or **import** from a `.json` file (assigning fresh IDs / resolving name conflicts cleanly).
  * **Network & Auth Inheritance (`cookies_mode: "default"`):** Presets support `cookies_mode: "default"` (used by all built-in system presets in `system_presets.json` v5) to preserve the active global Settings / **Open URL** auth & proxy values, or explicit `"none"` / `"browser"` / `"file"` values to override them.
* **Future-Ready & `stream_rules` Schema (v0.3.0):**
  * Each `Preset` supports a `stream_rules` object for automatic stream pre-selection on URL analysis or preset switch (users can still override checkboxes manually):
    * `mode`: `none` (manual) | `best_video_and_audio` | `audio_only` | `best_combined`
    * `max_height`: optional height cap (e.g., `2160`, `1080`, `720`, `480`)
    * `preferred_vcodecs`: ordered video codec precedence list (e.g., `["hev", "avc"]` or `["av01", "vp9", "avc"]`), falling back to best available if none match
    * `preferred_acodecs`: ordered audio codec precedence list (e.g., `["opus", "aac", "flac"]`), falling back to highest bitrate available if none match
    * `preferred_audio_langs`: ordered language codes (e.g., `["de", "fr", "en"]`)
    * `select_all_matching_audio`: boolean (select all matching languages for multi-audio, or best single match)

---

## 8. Queue & Execution Engine

### 8.1 Persistence
* Queue state is persisted to disk (`app_data_dir/queue.json` or SQLite `queue.db`) on every state change (add, reorder, status transition, remove, clear).
* On app startup:
  * Any job previously in `Running` state (e.g. from a crash/force-quit) is reset to `Pending` (or `Interrupted`) rather than left stuck.

### 8.2 Job Data Model
```typescript
type JobStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

interface QueueJob {
  id: string;              // UUID
  created_at: string;      // ISO-8601
  url: string;
  title: string;
  thumbnail_url?: string;
  output_path: string;     // Target directory + filename base
  final_file_path?: string;// Resolved after completion
  config: JobConfig;       // Full tab configuration snapshot
  resolved_args: string[]; // Exact CLI args passed to yt-dlp
  status: JobStatus;
  progress_percent: number;
  speed?: string;
  eta?: string;
  phase?: string;          // Downloading / Merging / Post-processing
  error_message?: string;
  logs: string[];          // Bounded/streamed raw output lines
}
```

### 8.3 Execution Rules
* **Sequential Execution & HandBrake State Model:**
  * Only **1 job runs at a time**.
  * The queue is **NOT RUNNING (paused) by default** on startup.
  * Adding a job via **Add to Queue** does not start the queue if it is not running.
  * Clicking **Start** (or **Resume Queue**) starts sequential processing; once all pending jobs finish, the queue automatically returns to **NOT RUNNING** so subsequent **Add to Queue** actions wait for the user to start the queue again.
* **Queue Window Features:**
  * **Compact vs. Active Row Layout:** Non-running jobs (`pending`, `completed`, `failed`, `cancelled`) render as a single compact line (grip handle, title, status badge, inline actions—no progress bar or `0.0% / speed / ETA` line). Only the currently `running` job expands to show the progress bar and `Phase • % • Speed • ETA`. Error details for `failed` jobs are shown in the bottom detail pane and badge tooltip.
  * **Actions:** Move Up / Move Down (for pending jobs), pointer drag-and-drop grip reordering, **Edit** (for non-running jobs: loads the job's `JobConfig` back into the Main Window and removes it from the queue), Remove, Retry (for failed/cancelled jobs), Clear Completed, **Clear All** (removes all non-running jobs), Pause/Resume Queue, **Reveal in Finder / Explorer** (for completed jobs).
  * **Inspect Command Line:** Selecting any job displays its exact `yt-dlp ...` command line with a Copy button.
  * **Activity Log:** Live-updating raw stdout/stderr log viewer per job (and global runner events).

---

## 9. Settings (Tabbed)

* **General Tab:**
  * **Default Output Folder:** Path picker (defaults to OS Downloads folder).
  * **Completion Notification:** Toggle desktop notification when a queue finishes (`notify_on_queue_complete`).
  * **Appearance:** System / Light / Dark theme.
* **Binaries Tab:**
  * **yt-dlp Binary:** Managed (with version + Update button) vs. External path.
  * **ffmpeg Binary:** Managed (with version) vs. External path.
  * **Auto-Detect:** Re-run `PATH` + OS package manager discovery.
  * **Check for `yt-dlp` updates on launch:** Toggle (default: on).
* **Network & Auth Tab:**
  * **Default Authentication & Cookies:** None / From Browser (`--cookies-from-browser`) / From File (`--cookies`), plus **Default Proxy URL** (`--proxy`), used for `yt-dlp -j` analysis and new jobs unless overridden.
