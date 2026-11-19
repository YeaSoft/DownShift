# AGENTS.md — project-y

This file provides guidance for AI coding agents working in the `project-y` repository.

## Project Overview

`project-y` (working name) is a cross-platform desktop GUI wrapper for [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) inspired by [HandBrake](https://handbrake.fr).
- **Stack:** Tauri v2 (Rust backend + TypeScript/React frontend).
- **Key Docs:**
  - [docs/technical-specification.md](docs/technical-specification.md) — Living specification of architecture, data models, UI tabs, and `yt-dlp` integration.
  - [docs/plans/v1-core.md](docs/plans/v1-core.md) — Active v1 implementation plan, milestones, and status tracking.
  - `docs/plans/` — Directory for future feature plans (e.g., `001-playlist-support.md`).

## Core Design Principles

1. **Machine-Readable Inspection:** Always use `yt-dlp -j --no-playlist` (`--dump-json`) for URL analysis—never scrape human-readable `-F` output.
2. **Single-Video Focus (v1):** Pass `--no-playlist` by default. Playlist support is deferred to a future version.
3. **Multi-Audio Support:** Stream selection must allow 1 combined stream OR 1 video stream + 1 or more audio streams (`--audio-multistreams`, merged via `ffmpeg`).
4. **Deterministic Command Building:** Keep all `yt-dlp` CLI argument construction in a pure, unit-tested Rust module (`CommandBuilder`) so the UI's **Live Command Preview** and each queued job's **resolved command line** match 1:1 with what is executed.
5. **Sequential Persistent Queue:** Process 1 job at a time; persist queue state to disk on every mutation; reset any previously `Running` job to `Pending` on startup.
6. **Binary Flexibility:** Support both app-managed (`yt-dlp` with in-app updater, `ffmpeg`) and user-configured external binary paths.

## Coding Guidelines

- **Rust Backend (`src-tauri/`):**
  - Keep Tauri IPC commands thin; place business logic in dedicated modules (`analyzer`, `command_builder`, `queue_manager`, `binary_manager`, `preset_store`).
  - Avoid blocking the async runtime; spawn `yt-dlp` / `ffmpeg` with `tokio::process` and stream stdout/stderr lines via Tauri events.
  - Ensure process cleanup on job cancellation (`Stop`) or app exit so orphaned `yt-dlp`/`ffmpeg` processes are not left behind.
- **Frontend (`src/`):**
  - Keep `JobConfig` state cleanly typed in TypeScript matching the Rust structs.
  - Support both Main Window and dedicated Queue Window via Tauri v2 multi-window APIs.
- **Testing:**
  - Write unit tests for `CommandBuilder`, filename sanitization, progress line parsing, and queue persistence.
- **Documentation & Plan Tracking:**
  - Update the active plan in `docs/plans/` (status summary table and `- [x]` checkboxes) whenever a milestone or task is completed and verified, before asking the user to commit.
  - For new features after v1, create a dedicated plan in `docs/plans/NNN-<feature-name>.md` (Status table + Goal + Spec Changes + Milestones with checkboxes + Verification) and keep `docs/technical-specification.md` updated as the living spec.
- **Git & Commits:**
  - **Do not run `git commit` or `git push`.** The user signs all commits locally. Leave verified changes in the working tree, ask the user to commit, and suggest a commit message including a `Co-authored-by:` trailer.
