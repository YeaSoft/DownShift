use std::fs;
use std::path::PathBuf;

/// Canonical directory and file layout inside the application's data directory.
#[derive(Debug, Clone)]
pub struct AppPaths {
    pub base_dir: PathBuf,
    pub bin_dir: PathBuf,
    pub settings_file: PathBuf,
    pub system_presets_file: PathBuf,
    pub presets_file: PathBuf,
    pub queue_file: PathBuf,
}

impl AppPaths {
    /// Constructs `AppPaths` rooted at `base_dir`.
    pub fn from_base(base_dir: PathBuf) -> Self {
        let bin_dir = base_dir.join("bin");
        let settings_file = base_dir.join("settings.json");
        let system_presets_file = base_dir.join("system_presets.json");
        let presets_file = base_dir.join("presets.json");
        let queue_file = base_dir.join("queue.json");

        Self {
            base_dir,
            bin_dir,
            settings_file,
            system_presets_file,
            presets_file,
            queue_file,
        }
    }

    /// Ensures the base and binary directories exist on disk.
    pub fn ensure_dirs(&self) -> std::io::Result<()> {
        fs::create_dir_all(&self.base_dir)?;
        fs::create_dir_all(&self.bin_dir)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn creates_expected_layout_and_directories() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let temp_root = std::env::temp_dir().join(format!("project-y-paths-test-{nonce}"));

        let paths = AppPaths::from_base(temp_root.clone());
        assert_eq!(paths.bin_dir, temp_root.join("bin"));
        assert_eq!(paths.settings_file, temp_root.join("settings.json"));
        assert_eq!(paths.presets_file, temp_root.join("presets.json"));
        assert_eq!(paths.queue_file, temp_root.join("queue.json"));

        paths.ensure_dirs().expect("directories should be created");
        assert!(paths.base_dir.is_dir());
        assert!(paths.bin_dir.is_dir());

        let _ = fs::remove_dir_all(&temp_root);
    }
}
