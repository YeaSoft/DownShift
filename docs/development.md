# DownShift — Development Guide

This guide explains how to set up a local development environment and build `DownShift` from source on **macOS**, **Windows**, and **Linux**.

---

## Common Requirements

All platforms require:
* **[Node.js](https://nodejs.org/)** (v22 or newer) and `npm`
* **[Rust](https://www.rust-lang.org/tools/install)** (`stable` toolchain via `rustup`)
* Platform-specific **Tauri v2** native build dependencies (see sections below)
* *(Optional for testing)* `yt-dlp` and `ffmpeg` installed on `PATH`, or let DownShift download its managed binaries on first launch

---

## macOS (Homebrew)

1. **Install Xcode Command Line Tools:**
   ```zsh
   xcode-select --install
   ```

2. **Install Node.js and Rust via [Homebrew](https://brew.sh/):**
   ```zsh
   brew install node rustup
   rustup-init -y
   ```
   Restart your shell (or run `source "$HOME/.cargo/env"`) so `cargo` and `rustc` are on your `PATH`, then ensure the stable toolchain is active:
   ```zsh
   rustup default stable
   ```

3. *(Optional)* Install `yt-dlp` and `ffmpeg` for local testing:
   ```zsh
   brew install yt-dlp ffmpeg
   ```

---

## Windows (WinGet or Scoop)

Tauri v2 on Windows requires the **Microsoft C++ Build Tools** (MSVC) and **Microsoft Edge WebView2** (pre-installed on Windows 10/11).

### Option A: Using WinGet

```powershell
# Node.js LTS (v22+)
winget install OpenJS.NodeJS.LTS

# Rustup (MSVC toolchain)
winget install Rustlang.Rustup

# Visual Studio 2022 Build Tools (Desktop development with C++)
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"

# WebView2 Runtime (only needed if not already present)
winget install Microsoft.EdgeWebView2Runtime
```

### Option B: Using Scoop

```powershell
# Node.js LTS & Rustup
scoop install nodejs-lts rustup

# Optional: yt-dlp & ffmpeg for local testing
scoop install yt-dlp ffmpeg
```

> **Note:** Scoop does not install MSVC. If you don't already have Visual Studio / C++ Build Tools installed, install `Microsoft.VisualStudio.2022.BuildTools` with the **Desktop development with C++** workload (via WinGet above or the Visual Studio Installer).

After installing `rustup`, open a new terminal and verify:
```powershell
rustup default stable
```

---

## Linux

### Debian / Ubuntu (and derivatives like Pop!_OS, Linux Mint)

1. **Install system build & Tauri v2 dependencies:**
   ```bash
   sudo apt update
   sudo apt install -y \
     build-essential \
     curl \
     wget \
     file \
     libxdo-dev \
     libssl-dev \
     libwebkit2gtk-4.1-dev \
     libayatana-appindicator3-dev \
     librsvg2-dev \
     patchelf
   ```
   > **Note:** On older Ubuntu/Debian releases where `libayatana-appindicator3-dev` is unavailable, use `libappindicator3-dev` instead (see [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)).

2. **Install Node.js (v22+) and Rust:**
   ```bash
   # Node.js 22 via NodeSource (or use nvm)
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs

   # Rust via rustup
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
   source "$HOME/.cargo/env"
   rustup default stable
   ```

---

### Arch Linux

1. **Install system dependencies, Node.js, and Rustup:**
   ```bash
   sudo pacman -Syu
   sudo pacman -S --needed \
     base-devel \
     curl \
     wget \
     file \
     openssl \
     appmenu-gtk-module \
     libappindicator-gtk3 \
     librsvg \
     webkit2gtk-4.1 \
     patchelf \
     nodejs \
     npm \
     rustup
   ```

2. **Initialize the Rust toolchain:**
   ```bash
   rustup default stable
   ```

3. *(Optional)* Install `yt-dlp` and `ffmpeg` for local testing:
   ```bash
   sudo pacman -S --needed yt-dlp ffmpeg
   ```

---

### Omarchy

[Omarchy](https://omarchy.org/) is Arch-based, so packages are managed with `pacman` (and `yay` if using AUR helpers):

1. **Install system dependencies, Node.js, and Rustup:**
   ```bash
   sudo pacman -Syu
   sudo pacman -S --needed \
     base-devel \
     curl \
     wget \
     file \
     openssl \
     appmenu-gtk-module \
     libappindicator-gtk3 \
     librsvg \
     webkit2gtk-4.1 \
     patchelf \
     nodejs \
     npm \
     rustup
   ```

2. **Initialize the Rust toolchain:**
   ```bash
   rustup default stable
   ```

3. *(Optional)* Install `yt-dlp` and `ffmpeg`:
   ```bash
   sudo pacman -S --needed yt-dlp ffmpeg
   ```

---

### RHEL & Derivatives (Rocky Linux, AlmaLinux, CentOS Stream, Fedora)

1. **Enable CRB / EPEL (RHEL, Rocky Linux, AlmaLinux, CentOS Stream only):**
   ```bash
   sudo dnf config-manager --set-enabled crb
   sudo dnf install -y epel-release
   ```
   *(Skip this step on Fedora.)*

2. **Install C development tools and Tauri v2 dependencies:**
   ```bash
   sudo dnf groupinstall -y "Development Tools"
   sudo dnf install -y \
     webkit2gtk4.1-devel \
     openssl-devel \
     curl \
     wget \
     file \
     libappindicator-gtk3-devel \
     librsvg2-devel \
     patchelf
   ```

3. **Install Node.js (v22+) and Rust:**
   ```bash
   # Node.js 22 (on RHEL 9+ / Rocky 9+ / Alma 9+, or use nvm)
   sudo dnf module enable -y nodejs:22 2>/dev/null || true
   sudo dnf install -y nodejs npm

   # Rust via rustup
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
   source "$HOME/.cargo/env"
   rustup default stable
   ```

---

## Building, Running, and Testing

From the repository root:

```bash
# Install frontend dependencies
npm install

# Run in development mode (hot-reload frontend + Rust backend)
npm run tauri dev

# Build release bundle (.dmg/.app, .msi/.exe, .AppImage/.deb)
npm run tauri build

# Type-check and build frontend assets
npm run build

# Run frontend unit tests (Vitest)
npm test

# Run Rust unit tests and compile check
cargo test --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
```

---

## Repository Layout

* `src/` — TypeScript + React frontend (Main Window, Queue Window, tabs, i18n strings in `src/i18n/en.ts`)
* `src-tauri/src/` — Rust Tauri v2 backend (`analyzer`, `command_builder`, `queue_manager`, `binary_manager`, `preset_store`, `commands`)
* `docs/technical-specification.md` — Living architecture & feature specification
* `docs/plans/` — Milestone implementation plans
