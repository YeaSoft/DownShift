use crate::app_paths::AppPaths;
use crate::command_builder::{
    AudioExtractFormat, MergeOutputFormat, OverwriteMode, SponsorBlockMode,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use uuid::Uuid;

const BUNDLED_SYSTEM_PRESETS: &str = include_str!("../resources/system_presets.json");

/// Controls whether a preset inherits global/per-URL Network & Auth (`default`) or overrides it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum PresetCookiesMode {
    #[default]
    Default,
    None,
    Browser,
    File,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum StreamSelectionMode {
    #[default]
    None,
    BestVideoAndAudio,
    AudioOnly,
    BestCombined,
}

/// Automatic stream pre-selection rules stored inside a `Preset`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct StreamRules {
    pub mode: StreamSelectionMode,
    pub max_height: Option<u64>,
    pub preferred_vcodecs: Vec<String>,
    pub preferred_acodecs: Vec<String>,
    pub preferred_audio_langs: Vec<String>,
    pub select_all_matching_audio: bool,
}

/// Reusable tab configuration stored inside a `Preset` (excludes per-video URL/filename/stream IDs).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct PresetConfig {
    pub merge_output_format: MergeOutputFormat,
    pub extract_audio: bool,
    pub audio_format: AudioExtractFormat,
    pub audio_quality: String,
    pub remux_video: String,
    pub recode_video: String,
    pub overwrite_mode: OverwriteMode,

    pub sub_all: bool,
    pub sub_include_auto: bool,
    pub sub_embed: bool,
    pub sub_format: String,
    pub sub_convert: String,

    pub embed_metadata: bool,
    pub embed_thumbnail: bool,
    pub embed_chapters: bool,
    pub sponsorblock_mode: SponsorBlockMode,
    pub sponsorblock_categories: Vec<String>,

    pub cookies_mode: PresetCookiesMode,
    pub cookies_browser: String,
    pub cookies_file: String,
    pub proxy: String,
    pub limit_rate: String,
    pub concurrent_fragments: Option<u32>,

    pub extra_args: String,
}

impl Default for PresetConfig {
    fn default() -> Self {
        Self {
            merge_output_format: MergeOutputFormat::Auto,
            extract_audio: false,
            audio_format: AudioExtractFormat::Mp3,
            audio_quality: String::new(),
            remux_video: String::new(),
            recode_video: String::new(),
            overwrite_mode: OverwriteMode::Default,
            sub_all: false,
            sub_include_auto: false,
            sub_embed: true,
            sub_format: "srt".to_string(),
            sub_convert: String::new(),
            embed_metadata: true,
            embed_thumbnail: false,
            embed_chapters: true,
            sponsorblock_mode: SponsorBlockMode::Off,
            sponsorblock_categories: Vec::new(),
            cookies_mode: PresetCookiesMode::Default,
            cookies_browser: "chrome".to_string(),
            cookies_file: String::new(),
            proxy: String::new(),
            limit_rate: String::new(),
            concurrent_fragments: None,
            extra_args: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Preset {
    pub id: String,
    pub name: String,
    #[serde(default = "default_category")]
    pub category: String,
    #[serde(default)]
    pub built_in: bool,
    pub config: PresetConfig,
    #[serde(default)]
    pub stream_rules: Option<StreamRules>,
}

fn default_category() -> String {
    "Custom".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemPresetsFile {
    pub version: u32,
    pub presets: Vec<Preset>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct UserPresetsEnvelope {
    pub version: u32,
    pub presets: Vec<Preset>,
}

fn write_atomic(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create preset dir: {e}"))?;
    }
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, content).map_err(|e| format!("Failed to write temp preset file: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("Failed to finalize preset file: {e}"))?;
    Ok(())
}

/// Ensures `app_data_dir/system_presets.json` exists and is at least as new as the bundled copy.
pub fn ensure_system_presets(paths: &AppPaths) -> Result<(), String> {
    let bundled: SystemPresetsFile = serde_json::from_str(BUNDLED_SYSTEM_PRESETS)
        .map_err(|e| format!("Invalid bundled system_presets.json: {e}"))?;

    let should_write = if !paths.system_presets_file.exists() {
        true
    } else {
        match fs::read_to_string(&paths.system_presets_file)
            .ok()
            .and_then(|s| serde_json::from_str::<SystemPresetsFile>(&s).ok())
        {
            Some(existing) => bundled.version > existing.version,
            None => true,
        }
    };

    if should_write {
        write_atomic(&paths.system_presets_file, BUNDLED_SYSTEM_PRESETS)?;
    }
    Ok(())
}

fn load_system_presets(paths: &AppPaths) -> Result<Vec<Preset>, String> {
    ensure_system_presets(paths)?;
    let content = fs::read_to_string(&paths.system_presets_file)
        .map_err(|e| format!("Failed to read system_presets.json: {e}"))?;
    let mut parsed: SystemPresetsFile = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse system_presets.json: {e}"))?;
    for preset in &mut parsed.presets {
        preset.built_in = true;
    }
    Ok(parsed.presets)
}

fn load_user_presets(paths: &AppPaths) -> Result<Vec<Preset>, String> {
    if !paths.presets_file.exists() {
        return Ok(Vec::new());
    }
    let content = fs::read_to_string(&paths.presets_file)
        .map_err(|e| format!("Failed to read presets.json: {e}"))?;
    let mut presets: Vec<Preset> = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse presets.json: {e}"))?;
    for preset in &mut presets {
        preset.built_in = false;
    }
    Ok(presets)
}

fn save_user_presets(paths: &AppPaths, presets: &[Preset]) -> Result<(), String> {
    let json = serde_json::to_string_pretty(presets)
        .map_err(|e| format!("Failed to serialize presets: {e}"))?;
    write_atomic(&paths.presets_file, &json)
}

/// Returns all presets (system presets followed by user presets).
pub fn list_presets(paths: &AppPaths) -> Result<Vec<Preset>, String> {
    let mut all = load_system_presets(paths)?;
    all.extend(load_user_presets(paths)?);
    Ok(all)
}

/// Creates or updates a user preset in `presets.json`.
pub fn save_user_preset(
    paths: &AppPaths,
    name: String,
    category: Option<String>,
    config: PresetConfig,
    stream_rules: Option<StreamRules>,
    existing_id: Option<String>,
) -> Result<Preset, String> {
    let trimmed_name = name.trim();
    if trimmed_name.is_empty() {
        return Err("Preset name cannot be empty.".to_string());
    }

    let system = load_system_presets(paths)?;
    if let Some(ref id) = existing_id {
        if system.iter().any(|p| &p.id == id) {
            return Err("System presets cannot be overwritten. Save as a new preset instead.".to_string());
        }
    }

    let mut user_presets = load_user_presets(paths)?;
    let cat = category
        .map(|c| c.trim().to_string())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| "Custom".to_string());

    let saved = if let Some(id) = existing_id {
        if let Some(existing) = user_presets.iter_mut().find(|p| p.id == id) {
            existing.name = trimmed_name.to_string();
            existing.category = cat;
            existing.config = config;
            existing.stream_rules = stream_rules;
            existing.clone()
        } else {
            let created = Preset {
                id,
                name: trimmed_name.to_string(),
                category: cat,
                built_in: false,
                config,
                stream_rules,
            };
            user_presets.push(created.clone());
            created
        }
    } else {
        let created = Preset {
            id: Uuid::new_v4().to_string(),
            name: trimmed_name.to_string(),
            category: cat,
            built_in: false,
            config,
            stream_rules,
        };
        user_presets.push(created.clone());
        created
    };

    save_user_presets(paths, &user_presets)?;
    Ok(saved)
}

/// Deletes a user preset by `id`.
pub fn delete_user_preset(paths: &AppPaths, id: &str) -> Result<(), String> {
    let system = load_system_presets(paths)?;
    if system.iter().any(|p| p.id == id) {
        return Err("System presets cannot be deleted.".to_string());
    }

    let mut user_presets = load_user_presets(paths)?;
    let before = user_presets.len();
    user_presets.retain(|p| p.id != id);
    if user_presets.len() == before {
        return Err("User preset not found.".to_string());
    }
    save_user_presets(paths, &user_presets)
}

/// Exports all user presets to `export_path`.
pub fn export_user_presets(paths: &AppPaths, export_path: &Path) -> Result<usize, String> {
    let user_presets = load_user_presets(paths)?;
    let count = user_presets.len();
    let envelope = UserPresetsEnvelope {
        version: 1,
        presets: user_presets,
    };
    let json = serde_json::to_string_pretty(&envelope)
        .map_err(|e| format!("Failed to serialize export presets: {e}"))?;
    write_atomic(export_path, &json)?;
    Ok(count)
}

/// Imports presets from `import_path` into `presets.json`, assigning fresh IDs.
pub fn import_user_presets(paths: &AppPaths, import_path: &Path) -> Result<Vec<Preset>, String> {
    let content = fs::read_to_string(import_path)
        .map_err(|e| format!("Failed to read import file: {e}"))?;

    let raw_presets: Vec<Preset> = if let Ok(env) =
        serde_json::from_str::<UserPresetsEnvelope>(&content)
    {
        env.presets
    } else if let Ok(list) = serde_json::from_str::<Vec<Preset>>(&content) {
        list
    } else if let Ok(single) = serde_json::from_str::<Preset>(&content) {
        vec![single]
    } else {
        return Err("Invalid preset JSON format.".to_string());
    };

    let mut existing = load_user_presets(paths)?;
    let mut imported = Vec::with_capacity(raw_presets.len());

    for mut preset in raw_presets {
        preset.id = Uuid::new_v4().to_string();
        preset.built_in = false;
        if preset.category.trim().is_empty() {
            preset.category = "Custom".to_string();
        }
        // Resolve duplicate names cleanly
        if existing.iter().any(|p| p.name == preset.name) {
            let base = preset.name.clone();
            let mut candidate = format!("{base} (Imported)");
            let mut idx = 2;
            while existing.iter().any(|p| p.name == candidate) {
                candidate = format!("{base} (Imported {idx})");
                idx += 1;
            }
            preset.name = candidate;
        }
        existing.push(preset.clone());
        imported.push(preset);
    }

    save_user_presets(paths, &existing)?;
    Ok(imported)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_paths(tag: &str) -> AppPaths {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        AppPaths::from_base(std::env::temp_dir().join(format!("downshift-{tag}-{nonce}")))
    }

    #[test]
    fn seeds_and_upgrades_system_presets_by_version() {
        let paths = temp_paths("sys-presets");
        ensure_system_presets(&paths).expect("should seed system_presets.json");
        assert!(paths.system_presets_file.is_file());

        // Simulate older version 0 on disk -> should upgrade to bundled version 1
        write_atomic(&paths.system_presets_file, r#"{"version":0,"presets":[]}"#).unwrap();
        ensure_system_presets(&paths).unwrap();
        let loaded = load_system_presets(&paths).unwrap();
        assert_eq!(loaded.len(), 4);
        assert!(loaded.iter().all(|p| p.built_in));

        // Simulate newer version 999 on disk -> should NOT overwrite
        write_atomic(&paths.system_presets_file, r#"{"version":999,"presets":[]}"#).unwrap();
        ensure_system_presets(&paths).unwrap();
        let kept = load_system_presets(&paths).unwrap();
        assert!(kept.is_empty());

        let _ = fs::remove_dir_all(&paths.base_dir);
    }

    #[test]
    fn saves_deletes_exports_and_imports_user_presets() {
        let paths = temp_paths("user-presets");
        let cfg = PresetConfig {
            merge_output_format: MergeOutputFormat::Mkv,
            sub_all: true,
            sub_convert: "srt".to_string(),
            ..Default::default()
        };

        let created = save_user_preset(
            &paths,
            "My ARTE Preset".to_string(),
            Some("Custom".to_string()),
            cfg.clone(),
            Some(StreamRules {
                mode: StreamSelectionMode::BestVideoAndAudio,
                max_height: Some(1080),
                preferred_vcodecs: vec!["hev".to_string(), "avc".to_string()],
                preferred_acodecs: vec!["aac".to_string(), "opus".to_string()],
                preferred_audio_langs: vec!["de".to_string(), "fr".to_string()],
                select_all_matching_audio: true,
            }),
            None,
        )
        .unwrap();
        assert!(!created.built_in);

        // Export
        let export_file = paths.base_dir.join("exported.json");
        let exported_count = export_user_presets(&paths, &export_file).unwrap();
        assert_eq!(exported_count, 1);

        // Import into same store -> should assign new ID and deduplicate name
        let imported = import_user_presets(&paths, &export_file).unwrap();
        assert_eq!(imported.len(), 1);
        assert_ne!(imported[0].id, created.id);
        assert_eq!(imported[0].name, "My ARTE Preset (Imported)");

        // Cannot delete built-in
        assert!(delete_user_preset(&paths, "sys-best-quality").is_err());

        // Delete user preset
        delete_user_preset(&paths, &created.id).unwrap();
        let remaining = load_user_presets(&paths).unwrap();
        assert_eq!(remaining.len(), 1);

        let _ = fs::remove_dir_all(&paths.base_dir);
    }

    #[test]
    fn system_presets_use_default_cookies_mode_and_legacy_none_parses() {
        let paths = temp_paths("default-cookies-mode");
        ensure_system_presets(&paths).unwrap();
        let system = load_system_presets(&paths).unwrap();
        assert!(!system.is_empty());
        assert!(system
            .iter()
            .all(|p| p.config.cookies_mode == PresetCookiesMode::Default));

        let legacy: PresetConfig = serde_json::from_str(r#"{"cookies_mode":"none"}"#).unwrap();
        assert_eq!(legacy.cookies_mode, PresetCookiesMode::None);

        let _ = fs::remove_dir_all(&paths.base_dir);
    }
}
