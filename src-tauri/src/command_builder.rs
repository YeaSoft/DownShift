use crate::analyzer::sanitize_filename;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum MergeOutputFormat {
    #[default]
    Auto,
    Mp4,
    Mkv,
    Webm,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum AudioExtractFormat {
    #[default]
    Mp3,
    M4a,
    Flac,
    Opus,
    Wav,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum SponsorBlockMode {
    #[default]
    Off,
    Mark,
    Remove,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum CookiesMode {
    #[default]
    None,
    Browser,
    File,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum OverwriteMode {
    #[default]
    Default,
    Skip,
    Overwrite,
}

/// Complete job configuration state shared between the UI and Rust command builder.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct JobConfig {
    // Streams / Summary
    pub url: String,
    pub output_dir: String,
    pub filename: String,
    pub selected_combined_id: Option<String>,
    pub selected_video_id: Option<String>,
    pub selected_audio_ids: Vec<String>,

    // Format / Post-Processing
    pub merge_output_format: MergeOutputFormat,
    pub extract_audio: bool,
    pub audio_format: AudioExtractFormat,
    pub audio_quality: String,
    pub remux_video: String,
    pub recode_video: String,
    pub overwrite_mode: OverwriteMode,

    // Subtitles
    pub sub_all: bool,
    pub sub_include_auto: bool,
    pub sub_langs: Vec<String>,
    pub sub_embed: bool,
    pub sub_format: String,
    pub sub_convert: String,

    // Metadata & Extras
    pub embed_metadata: bool,
    pub embed_thumbnail: bool,
    pub embed_chapters: bool,
    pub sponsorblock_mode: SponsorBlockMode,
    pub sponsorblock_categories: Vec<String>,

    // Network & Auth
    pub cookies_mode: CookiesMode,
    pub cookies_browser: String,
    pub cookies_file: String,
    pub proxy: String,
    pub limit_rate: String,
    pub concurrent_fragments: Option<u32>,

    // Advanced
    pub extra_args: String,
}

impl Default for JobConfig {
    fn default() -> Self {
        Self {
            url: String::new(),
            output_dir: String::new(),
            filename: String::new(),
            selected_combined_id: None,
            selected_video_id: None,
            selected_audio_ids: Vec::new(),
            merge_output_format: MergeOutputFormat::Auto,
            extract_audio: false,
            audio_format: AudioExtractFormat::Mp3,
            audio_quality: String::new(),
            remux_video: String::new(),
            recode_video: String::new(),
            overwrite_mode: OverwriteMode::Default,
            sub_all: false,
            sub_include_auto: false,
            sub_langs: Vec::new(),
            sub_embed: true,
            sub_format: "srt".to_string(),
            sub_convert: String::new(),
            embed_metadata: true,
            embed_thumbnail: false,
            embed_chapters: true,
            sponsorblock_mode: SponsorBlockMode::Off,
            sponsorblock_categories: Vec::new(),
            cookies_mode: CookiesMode::None,
            cookies_browser: "chrome".to_string(),
            cookies_file: String::new(),
            proxy: String::new(),
            limit_rate: String::new(),
            concurrent_fragments: None,
            extra_args: String::new(),
        }
    }
}

/// Splits a shell-style argument string into individual arguments, supporting
/// single quotes, double quotes, and backslash escapes.
pub fn split_shell_args(input: &str) -> Result<Vec<String>, String> {
    let mut args = Vec::new();
    let mut current = String::new();
    let mut in_token = false;
    let mut quote: Option<char> = None;
    let mut chars = input.chars().peekable();

    while let Some(ch) = chars.next() {
        match quote {
            Some('\'') => {
                if ch == '\'' {
                    quote = None;
                } else {
                    current.push(ch);
                }
            }
            Some('"') => {
                if ch == '"' {
                    quote = None;
                } else if ch == '\\' {
                    if let Some(&next) = chars.peek() {
                        if matches!(next, '"' | '\\' | '$' | '`') {
                            current.push(chars.next().unwrap());
                        } else {
                            current.push('\\');
                        }
                    } else {
                        return Err("Trailing backslash inside double-quoted argument.".to_string());
                    }
                } else {
                    current.push(ch);
                }
            }
            None => {
                if ch.is_whitespace() {
                    if in_token {
                        args.push(std::mem::take(&mut current));
                        in_token = false;
                    }
                } else if ch == '\'' || ch == '"' {
                    quote = Some(ch);
                    in_token = true;
                } else if ch == '\\' {
                    if let Some(next) = chars.next() {
                        current.push(next);
                        in_token = true;
                    } else {
                        return Err("Trailing backslash in extra arguments.".to_string());
                    }
                } else {
                    current.push(ch);
                    in_token = true;
                }
            }
            _ => unreachable!(),
        }
    }

    if quote.is_some() {
        return Err("Unclosed quote in extra arguments.".to_string());
    }
    if in_token {
        args.push(current);
    }

    Ok(args)
}

/// Formats an argument vector into a copyable shell-friendly command string.
pub fn format_shell_command(args: &[String]) -> String {
    let mut parts = Vec::with_capacity(args.len() + 1);
    parts.push("yt-dlp".to_string());
    for arg in args {
        if arg.is_empty()
            || arg.chars().any(|c| {
                c.is_whitespace()
                    || matches!(c, '"' | '\'' | '\\' | '$' | '`' | '&' | '|' | ';' | '<' | '>' | '(' | ')' | '*')
            })
        {
            let escaped = arg.replace('\'', "'\\''");
            parts.push(format!("'{escaped}'"));
        } else {
            parts.push(arg.clone());
        }
    }
    parts.join(" ")
}

/// Deterministically builds the `yt-dlp` CLI argument list from a `JobConfig`,
/// validating custom `extra_args` syntax.
pub fn build_yt_dlp_args_checked(config: &JobConfig) -> Result<Vec<String>, String> {
    let mut args = vec!["--no-playlist".to_string()];

    // 1. Format selection (-f)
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

    // 2. Format / Post-Processing
    if config.extract_audio {
        args.push("-x".to_string());
        args.push("--audio-format".to_string());
        args.push(match config.audio_format {
            AudioExtractFormat::Mp3 => "mp3".to_string(),
            AudioExtractFormat::M4a => "m4a".to_string(),
            AudioExtractFormat::Flac => "flac".to_string(),
            AudioExtractFormat::Opus => "opus".to_string(),
            AudioExtractFormat::Wav => "wav".to_string(),
        });
        if !config.audio_quality.trim().is_empty() {
            args.push("--audio-quality".to_string());
            args.push(config.audio_quality.trim().to_string());
        }
    } else {
        match config.merge_output_format {
            MergeOutputFormat::Auto => {}
            MergeOutputFormat::Mp4 => {
                args.push("--merge-output-format".to_string());
                args.push("mp4".to_string());
            }
            MergeOutputFormat::Mkv => {
                args.push("--merge-output-format".to_string());
                args.push("mkv".to_string());
            }
            MergeOutputFormat::Webm => {
                args.push("--merge-output-format".to_string());
                args.push("webm".to_string());
            }
        }
        if !config.remux_video.trim().is_empty() {
            args.push("--remux-video".to_string());
            args.push(config.remux_video.trim().to_string());
        }
        if !config.recode_video.trim().is_empty() {
            args.push("--recode-video".to_string());
            args.push(config.recode_video.trim().to_string());
        }
    }

    match config.overwrite_mode {
        OverwriteMode::Default => {}
        OverwriteMode::Skip => args.push("--no-overwrites".to_string()),
        OverwriteMode::Overwrite => args.push("--force-overwrites".to_string()),
    }

    // 3. Subtitles
    let has_subs = config.sub_all || !config.sub_langs.is_empty();
    if has_subs {
        if config.sub_all {
            args.push("--all-subs".to_string());
        } else {
            args.push("--sub-langs".to_string());
            args.push(config.sub_langs.join(","));
        }

        if config.sub_include_auto {
            args.push("--write-auto-subs".to_string());
        }

        if !config.sub_convert.trim().is_empty() {
            args.push("--convert-subs".to_string());
            args.push(config.sub_convert.trim().to_string());
        }

        if config.sub_embed {
            args.push("--embed-subs".to_string());
        } else {
            args.push("--write-subs".to_string());
            if !config.sub_format.trim().is_empty() {
                args.push("--sub-format".to_string());
                args.push(config.sub_format.trim().to_string());
            }
        }
    }

    // 4. Metadata & Extras
    if config.embed_metadata {
        args.push("--embed-metadata".to_string());
    }
    if config.embed_thumbnail {
        args.push("--embed-thumbnail".to_string());
    }
    if config.embed_chapters {
        args.push("--embed-chapters".to_string());
    }
    match config.sponsorblock_mode {
        SponsorBlockMode::Off => {}
        SponsorBlockMode::Mark => {
            args.push("--sponsorblock-mark".to_string());
            let cats = if config.sponsorblock_categories.is_empty() {
                "all".to_string()
            } else {
                config.sponsorblock_categories.join(",")
            };
            args.push(cats);
        }
        SponsorBlockMode::Remove => {
            args.push("--sponsorblock-remove".to_string());
            let cats = if config.sponsorblock_categories.is_empty() {
                "all".to_string()
            } else {
                config.sponsorblock_categories.join(",")
            };
            args.push(cats);
        }
    }

    // 5. Network & Auth
    push_auth_proxy_args(
        &mut args,
        config.cookies_mode,
        &config.cookies_browser,
        &config.cookies_file,
        &config.proxy,
    );
    if !config.limit_rate.trim().is_empty() {
        args.push("--limit-rate".to_string());
        args.push(config.limit_rate.trim().to_string());
    }
    if let Some(fragments) = config.concurrent_fragments {
        if fragments > 0 {
            args.push("-N".to_string());
            args.push(fragments.to_string());
        }
    }

    // 6. Advanced extra CLI args
    if !config.extra_args.trim().is_empty() {
        let extra = split_shell_args(&config.extra_args)?;
        args.extend(extra);
    }

    // 7. Output path (-o) & target URL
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

    Ok(args)
}

/// Appends `--cookies-from-browser`, `--cookies`, and `--proxy` flags to `args`.
pub fn push_auth_proxy_args(
    args: &mut Vec<String>,
    cookies_mode: CookiesMode,
    cookies_browser: &str,
    cookies_file: &str,
    proxy: &str,
) {
    match cookies_mode {
        CookiesMode::None => {}
        CookiesMode::Browser => {
            if !cookies_browser.trim().is_empty() {
                args.push("--cookies-from-browser".to_string());
                args.push(cookies_browser.trim().to_string());
            }
        }
        CookiesMode::File => {
            if !cookies_file.trim().is_empty() {
                args.push("--cookies".to_string());
                args.push(cookies_file.trim().to_string());
            }
        }
    }
    if !proxy.trim().is_empty() {
        args.push("--proxy".to_string());
        args.push(proxy.trim().to_string());
    }
}

/// Convenience wrapper for callers that expect a best-effort argument list.
pub fn build_yt_dlp_args(config: &JobConfig) -> Vec<String> {
    build_yt_dlp_args_checked(config).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base_config() -> JobConfig {
        JobConfig {
            url: "https://youtu.be/HciQuGyjL9I".to_string(),
            output_dir: "/tmp/out".to_string(),
            filename: "My Video".to_string(),
            embed_metadata: false,
            embed_chapters: false,
            ..Default::default()
        }
    }

    #[test]
    fn builds_combined_stream_command() {
        let mut cfg = base_config();
        cfg.selected_combined_id = Some("22".to_string());

        let args = build_yt_dlp_args_checked(&cfg).unwrap();
        let expected_output = PathBuf::from(&cfg.output_dir)
            .join("My Video.%(ext)s")
            .to_string_lossy()
            .into_owned();
        assert_eq!(
            args,
            vec![
                "--no-playlist",
                "-f",
                "22",
                "-o",
                expected_output.as_str(),
                "https://youtu.be/HciQuGyjL9I"
            ]
        );
    }

    #[test]
    fn builds_multi_audio_and_merge_format() {
        let mut cfg = base_config();
        cfg.url = "https://www.arte.tv/de/videos/128061-000-A/".to_string();
        cfg.filename = "KI: Doku".to_string();
        cfg.selected_video_id = Some("hls-1080p".to_string());
        cfg.selected_audio_ids = vec!["hls-audio-de".to_string(), "hls-audio-fr".to_string()];
        cfg.merge_output_format = MergeOutputFormat::Mkv;

        let args = build_yt_dlp_args_checked(&cfg).unwrap();
        let expected_output = PathBuf::from(&cfg.output_dir)
            .join("KI Doku.%(ext)s")
            .to_string_lossy()
            .into_owned();
        assert_eq!(
            args,
            vec![
                "--no-playlist",
                "-f",
                "hls-1080p+hls-audio-de+hls-audio-fr",
                "--audio-multistreams",
                "--merge-output-format",
                "mkv",
                "-o",
                expected_output.as_str(),
                "https://www.arte.tv/de/videos/128061-000-A/"
            ]
        );
    }

    #[test]
    fn builds_audio_only_extraction() {
        let mut cfg = base_config();
        cfg.selected_audio_ids = vec!["251".to_string()];
        cfg.extract_audio = true;
        cfg.audio_format = AudioExtractFormat::Mp3;
        cfg.audio_quality = "0".to_string();

        let args = build_yt_dlp_args_checked(&cfg).unwrap();
        assert!(args.windows(2).any(|w| w == ["-x", "--audio-format"]));
        assert!(args.windows(2).any(|w| w == ["--audio-format", "mp3"]));
        assert!(args.windows(2).any(|w| w == ["--audio-quality", "0"]));
    }

    #[test]
    fn builds_all_subtitles_and_external_subs() {
        let mut cfg = base_config();
        cfg.sub_all = true;
        cfg.sub_include_auto = true;
        cfg.sub_embed = false;
        cfg.sub_format = "srt".to_string();
        cfg.sub_convert = "srt".to_string();

        let args = build_yt_dlp_args_checked(&cfg).unwrap();
        assert!(args.contains(&"--all-subs".to_string()));
        assert!(args.contains(&"--write-auto-subs".to_string()));
        assert!(args.contains(&"--write-subs".to_string()));
        assert!(args.windows(2).any(|w| w == ["--convert-subs", "srt"]));
        assert!(args.windows(2).any(|w| w == ["--sub-format", "srt"]));
        assert!(!args.contains(&"--embed-subs".to_string()));
    }

    #[test]
    fn builds_metadata_sponsorblock_and_network_options() {
        let mut cfg = base_config();
        cfg.embed_metadata = true;
        cfg.embed_thumbnail = true;
        cfg.embed_chapters = true;
        cfg.sponsorblock_mode = SponsorBlockMode::Remove;
        cfg.sponsorblock_categories = vec!["sponsor".to_string(), "intro".to_string()];
        cfg.cookies_mode = CookiesMode::Browser;
        cfg.cookies_browser = "firefox".to_string();
        cfg.proxy = "socks5://127.0.0.1:9050".to_string();
        cfg.limit_rate = "5M".to_string();
        cfg.concurrent_fragments = Some(4);

        let args = build_yt_dlp_args_checked(&cfg).unwrap();
        assert!(args.contains(&"--embed-metadata".to_string()));
        assert!(args.contains(&"--embed-thumbnail".to_string()));
        assert!(args.contains(&"--embed-chapters".to_string()));
        assert!(args.windows(2).any(|w| w == ["--sponsorblock-remove", "sponsor,intro"]));
        assert!(args.windows(2).any(|w| w == ["--cookies-from-browser", "firefox"]));
        assert!(args.windows(2).any(|w| w == ["--proxy", "socks5://127.0.0.1:9050"]));
        assert!(args.windows(2).any(|w| w == ["--limit-rate", "5M"]));
        assert!(args.windows(2).any(|w| w == ["-N", "4"]));
    }

    #[test]
    fn parses_custom_extra_args_and_rejects_unclosed_quotes() {
        let mut cfg = base_config();
        cfg.extra_args = r#"--geo-bypass --add-header "X-Test:hello world""#.to_string();
        let args = build_yt_dlp_args_checked(&cfg).unwrap();
        assert!(args.contains(&"--geo-bypass".to_string()));
        assert!(args.contains(&"X-Test:hello world".to_string()));

        cfg.extra_args = r#"--add-header "unclosed"#.to_string();
        let err = build_yt_dlp_args_checked(&cfg).unwrap_err();
        assert!(err.contains("Unclosed quote"));
    }

    #[test]
    fn builds_overwrite_flags() {
        let mut cfg = base_config();
        cfg.overwrite_mode = OverwriteMode::Skip;
        assert!(build_yt_dlp_args_checked(&cfg)
            .unwrap()
            .contains(&"--no-overwrites".to_string()));

        cfg.overwrite_mode = OverwriteMode::Overwrite;
        assert!(build_yt_dlp_args_checked(&cfg)
            .unwrap()
            .contains(&"--force-overwrites".to_string()));
    }
}
