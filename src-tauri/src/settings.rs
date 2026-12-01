use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

/// Controls whether a binary is managed by DownShift or supplied externally.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum BinaryMode {
    #[default]
    Managed,
    External,
}

/// UI color theme preference.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ThemeMode {
    #[default]
    System,
    Light,
    Dark,
}

/// Persisted logical window bounds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct WindowGeometry {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

/// Minimal application settings for v1.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct AppSettings {
    pub yt_dlp_mode: BinaryMode,
    pub yt_dlp_external_path: String,
    pub ffmpeg_mode: BinaryMode,
    pub ffmpeg_external_path: String,
    pub default_output_dir: String,
    pub check_updates_on_launch: bool,
    pub notify_on_queue_complete: bool,
    pub theme: ThemeMode,
    pub last_preset_id: Option<String>,
    pub queue_window_geometry: Option<WindowGeometry>,
}

impl Default for AppSettings {
    fn default() -> Self {
        let default_output_dir = dirs::download_dir()
            .or_else(dirs::home_dir)
            .unwrap_or_else(|| PathBuf::from("."))
            .to_string_lossy()
            .into_owned();

        Self {
            yt_dlp_mode: BinaryMode::Managed,
            yt_dlp_external_path: String::new(),
            ffmpeg_mode: BinaryMode::Managed,
            ffmpeg_external_path: String::new(),
            default_output_dir,
            check_updates_on_launch: true,
            notify_on_queue_complete: true,
            theme: ThemeMode::System,
            last_preset_id: None,
            queue_window_geometry: None,
        }
    }
}

/// Loads `AppSettings` from `path`, returning defaults if the file does not exist yet.
pub fn load_settings(path: &Path) -> Result<AppSettings, String> {
    if !path.exists() {
        return Ok(AppSettings::default());
    }
    let content = fs::read_to_string(path).map_err(|e| format!("Failed to read settings: {e}"))?;
    serde_json::from_str(&content).map_err(|e| format!("Failed to parse settings: {e}"))
}

/// Atomically persists `AppSettings` to `path` via a temporary file rename.
pub fn save_settings(path: &Path, settings: &AppSettings) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create settings dir: {e}"))?;
    }
    let serialized = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, serialized).map_err(|e| format!("Failed to write temp settings: {e}"))?;
    fs::rename(&tmp_path, path).map_err(|e| format!("Failed to finalize settings file: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn load_returns_defaults_when_missing() {
        let missing = std::env::temp_dir().join("project-y-nonexistent-settings.json");
        let loaded = load_settings(&missing).expect("missing file should return defaults");
        assert_eq!(loaded, AppSettings::default());
    }

    #[test]
    fn save_and_load_roundtrip() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("project-y-settings-test-{nonce}"));
        let file = dir.join("settings.json");

        let custom = AppSettings {
            yt_dlp_mode: BinaryMode::External,
            yt_dlp_external_path: "/opt/homebrew/bin/yt-dlp".to_string(),
            ffmpeg_mode: BinaryMode::Managed,
            ffmpeg_external_path: String::new(),
            default_output_dir: "/tmp/downloads".to_string(),
            check_updates_on_launch: false,
            notify_on_queue_complete: false,
            theme: ThemeMode::Dark,
            last_preset_id: Some("sys-multi-audio-mkv".to_string()),
            queue_window_geometry: Some(WindowGeometry {
                x: 100,
                y: 120,
                width: 960,
                height: 640,
            }),
        };

        save_settings(&file, &custom).expect("save should succeed");
        let loaded = load_settings(&file).expect("load should succeed");
        assert_eq!(loaded, custom);

        let _ = fs::remove_dir_all(&dir);
    }
}
