use crate::analyzer::sanitize_filename;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Job configuration state shared between the UI and the Rust command builder.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct JobConfig {
    pub url: String,
    pub output_dir: String,
    pub filename: String,
    pub selected_combined_id: Option<String>,
    pub selected_video_id: Option<String>,
    pub selected_audio_ids: Vec<String>,
}

/// Deterministically builds the `yt-dlp` CLI argument list from a `JobConfig`.
pub fn build_yt_dlp_args(config: &JobConfig) -> Vec<String> {
    let mut args = vec!["--no-playlist".to_string()];

    // Format selection (-f)
    if let Some(combined) = config
        .selected_combined_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        args.push("-f".to_string());
        args.push(combined.to_string());
    } else {
        let video = config
            .selected_video_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty());
        let audios: Vec<&str> = config
            .selected_audio_ids
            .iter()
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .collect();

        match (video, audios.is_empty()) {
            (Some(v), false) => {
                args.push("-f".to_string());
                args.push(format!("{v}+{}", audios.join("+")));
                if audios.len() > 1 {
                    args.push("--audio-multistreams".to_string());
                }
            }
            (Some(v), true) => {
                args.push("-f".to_string());
                args.push(v.to_string());
            }
            (None, false) => {
                args.push("-f".to_string());
                args.push(audios.join("+"));
                if audios.len() > 1 {
                    args.push("--audio-multistreams".to_string());
                }
            }
            (None, true) => {}
        }
    }

    // Output path (-o)
    let safe_name = sanitize_filename(&config.filename);
    let output_template = if config.output_dir.trim().is_empty() {
        format!("{safe_name}.%(ext)s")
    } else {
        PathBuf::from(config.output_dir.trim())
            .join(format!("{safe_name}.%(ext)s"))
            .to_string_lossy()
            .into_owned()
    };
    args.push("-o".to_string());
    args.push(output_template);

    if !config.url.trim().is_empty() {
        args.push(config.url.trim().to_string());
    }

    args
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_combined_stream_command() {
        let cfg = JobConfig {
            url: "https://youtu.be/HciQuGyjL9I".to_string(),
            output_dir: "/tmp/out".to_string(),
            filename: "My Video".to_string(),
            selected_combined_id: Some("22".to_string()),
            selected_video_id: None,
            selected_audio_ids: vec![],
        };

        let args = build_yt_dlp_args(&cfg);
        assert_eq!(
            args,
            vec![
                "--no-playlist",
                "-f",
                "22",
                "-o",
                "/tmp/out/My Video.%(ext)s",
                "https://youtu.be/HciQuGyjL9I"
            ]
        );
    }

    #[test]
    fn builds_multi_audio_command_with_multistreams_flag() {
        let cfg = JobConfig {
            url: "https://www.arte.tv/de/videos/128061-000-A/".to_string(),
            output_dir: "/tmp/out".to_string(),
            filename: "KI: Doku".to_string(),
            selected_combined_id: None,
            selected_video_id: Some("hls-1080p".to_string()),
            selected_audio_ids: vec!["hls-audio-de".to_string(), "hls-audio-fr".to_string()],
        };

        let args = build_yt_dlp_args(&cfg);
        assert_eq!(
            args,
            vec![
                "--no-playlist",
                "-f",
                "hls-1080p+hls-audio-de+hls-audio-fr",
                "--audio-multistreams",
                "-o",
                "/tmp/out/KI Doku.%(ext)s",
                "https://www.arte.tv/de/videos/128061-000-A/"
            ]
        );
    }

    #[test]
    fn builds_single_video_plus_single_audio_without_multistreams() {
        let cfg = JobConfig {
            url: "https://youtu.be/HciQuGyjL9I".to_string(),
            output_dir: "/tmp/out".to_string(),
            filename: "Test".to_string(),
            selected_combined_id: None,
            selected_video_id: Some("137".to_string()),
            selected_audio_ids: vec!["251".to_string()],
        };

        let args = build_yt_dlp_args(&cfg);
        assert!(!args.contains(&"--audio-multistreams".to_string()));
        assert!(args.contains(&"137+251".to_string()));
    }
}
