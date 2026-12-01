<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="DownShift logo" width="112" height="112" />
</p>

<h1 align="center">DownShift</h1>

<p align="center">
  A cross-platform desktop GUI wrapper for <a href="https://github.com/yt-dlp/yt-dlp">yt-dlp</a> inspired by <a href="https://handbrake.fr">HandBrake</a>.<br />
  Built with <strong>Tauri v2</strong> (Rust backend + TypeScript/React frontend).
</p>

> **Current Version (`v0.3.0`):** Core single-video inspection, multi-audio/subtitle downloading, intelligent stream pre-selection presets, persistent sequential queuing, and macOS/Windows/Linux builds are functional. Playlist support is planned for a future release.

---

## Features

* **HandBrake-Style Workflow & Shortcuts:** **Open URL** (`Cmd/Ctrl+O`), **Paste URL** (`Cmd/Ctrl+V`), **Add to Queue** (`Cmd/Ctrl+K` / `Cmd/Ctrl+B`), **Start** (`Cmd/Ctrl+Enter`), **Settings** (`Cmd/Ctrl+,`), or drag and drop any `http(s)://` link onto the main window.
* **Light, Dark & System Themes:** Adaptive UI theme with manual override in Settings.
* **Machine-Readable Inspection:** Analyzes single-video URLs via `yt-dlp -j --no-playlist` and displays a Source Header (thumbnail, title, duration, uploader, subtitle & chapter counts).
* **Multi-Audio & Intelligent Stream Selection:** Select a single combined stream, or 1 video stream + 1 or more audio tracks (`--audio-multistreams`, merged via `ffmpeg`), with sorted stream tables, friendly codec labels (`H.264`, `HEVC`, `AV1`, `VP9`, `AAC`, `Opus`), and rule-based preset pre-selection.
* **Full Configuration Tabs:**
  * **Streams / Summary:** Destination folder, sanitized filename with **Reset to Default**, and categorized stream tables.
  * **Format / Post-Processing:** Merge output container (`mp4`, `mkv`, `webm`), remux/recode video, audio-only extraction (`mp3`, `m4a`, `flac`, `opus`, `wav`), and file overwrite mode (`--no-overwrites` / `--force-overwrites`).
  * **Subtitles:** Select All Subtitles (`--all-subs`), auto-generated captions, per-language selection, `--convert-subs`, and embed vs. external files.
  * **Metadata & Extras:** Embed metadata, thumbnail, chapters, and SponsorBlock mark/remove categories.
  * **Network & Auth:** Browser/file cookies, proxy URL, rate limit, and concurrent fragments (`-N`).
  * **Advanced:** Custom extra CLI flags and a shell-safe **Live Command Preview** with Copy button.
* **Persistent Sequential Queue:** HandBrake-style queue (starts **Not Running**, processes 1 job at a time, returns to **Not Running** when finished) with a dedicated **Queue Window** (size/position persisted across sessions), pointer drag-and-drop reordering, **Open / Play File**, **Edit** (restore job to Main Window), **Retry**, **Clear Finished / Clear All**, **Reveal in Finder / Explorer**, **Command Line** inspector, actionable error summaries, optional completion notifications, and live **Activity Log**.
* **Versioned Presets with Stream Rules:** Bundled `system_presets.json` (auto-upgraded by version) plus separate user presets (`presets.json`) with `last_preset_id` persistence, Save/Update/Delete, `.json` **Export / Import**, and configurable **Stream Pre-Selection Rules** (selection mode, max resolution, ordered video & audio codec precedence, preferred audio languages, and multi-audio matching).
* **Flexible Binary Management:** Use app-managed `yt-dlp` (with in-app GitHub Releases updater) and `ffmpeg`, or point to external binaries in Settings.

## Installation & First Run

1. Download the installer for your platform from **GitHub Releases**:
   * **macOS:** `.dmg` (Apple Silicon `aarch64` or Intel `x64`)
   * **Windows:** `.msi` or `.exe`
   * **Linux:** `.AppImage` or `.deb`
2. **macOS Gatekeeper Note:** Alpha builds are ad-hoc signed (not notarized with an Apple Developer ID). On first launch, macOS may block the app—open **System Settings → Privacy & Security** and click **Open Anyway** (or run `xattr -cr /Applications/DownShift.app` in Terminal).
3. **First-Run Setup:** Open **Settings** in DownShift to download the managed `yt-dlp` and `ffmpeg` binaries, or point to your existing system installations.

## Development

### Prerequisites
* [Node.js](https://nodejs.org/) (v22+) & `npm`
* [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
* Platform Tauri v2 prerequisites (Xcode Command Line Tools on macOS; WebView2/MSVC on Windows; `libwebkit2gtk-4.1-dev` etc. on Linux — see [`.github/workflows/ci.yml`](.github/workflows/ci.yml))

### Commands
```zsh
# Install frontend dependencies
npm install

# Run in development mode
npm run tauri dev

# Build release bundle
npm run tauri build

# Run tests
npm test
cargo test --manifest-path src-tauri/Cargo.toml
```

## Documentation

* [Technical Specification](docs/technical-specification.md)
* [v1 Implementation Plan](docs/plans/v1-core.md)
* [v0.3 Usability & Presets Plan](docs/plans/002-v0.3-usability-and-presets.md)
* [Changelog](CHANGELOG.md)

## License

[MIT](LICENSE) — Copyright (c) 2026 YeaSoft Intl. - Leo Moll
