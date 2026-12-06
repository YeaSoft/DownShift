use crate::app_paths::AppPaths;
use crate::binary_manager::{configure_child_command, managed_yt_dlp_path, resolve_binary_path};
use crate::command_builder::{push_auth_proxy_args, CookiesMode};
use crate::settings;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::process::Stdio;
use std::sync::Mutex;
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use tokio::sync::watch;

#[derive(Default)]
pub struct AnalyzeState {
    cancel_tx: Mutex<Option<watch::Sender<bool>>>,
}

impl AnalyzeState {
    fn begin(&self) -> watch::Receiver<bool> {
        let (tx, rx) = watch::channel(false);
        if let Ok(mut guard) = self.cancel_tx.lock() {
            if let Some(prev) = guard.replace(tx) {
                let _ = prev.send(true);
            }
        }
        rx
    }

    fn clear(&self) {
        if let Ok(mut guard) = self.cancel_tx.lock() {
            *guard = None;
        }
    }

    pub fn cancel(&self) {
        if let Ok(guard) = self.cancel_tx.lock() {
            if let Some(tx) = guard.as_ref() {
                let _ = tx.send(true);
            }
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StreamKind {
    Combined,
    VideoOnly,
    AudioOnly,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StreamFormat {
    pub format_id: String,
    pub ext: String,
    pub kind: StreamKind,
    pub vcodec: Option<String>,
    pub acodec: Option<String>,
    pub resolution: Option<String>,
    pub width: Option<u64>,
    pub height: Option<u64>,
    pub fps: Option<f64>,
    pub tbr: Option<f64>,
    pub vbr: Option<f64>,
    pub abr: Option<f64>,
    pub filesize: Option<u64>,
    pub filesize_approx: Option<u64>,
    pub format_note: Option<String>,
    pub language: Option<String>,
    pub protocol: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SubtitleTrack {
    pub lang: String,
    pub name: Option<String>,
    pub exts: Vec<String>,
    pub is_auto: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MediaInfo {
    pub id: String,
    pub title: String,
    pub suggested_filename: String,
    pub uploader: Option<String>,
    pub channel: Option<String>,
    pub duration: Option<f64>,
    pub upload_date: Option<String>,
    pub thumbnail: Option<String>,
    pub webpage_url: String,
    pub extractor: Option<String>,
    pub formats: Vec<StreamFormat>,
    pub subtitles: Vec<SubtitleTrack>,
    pub has_chapters: bool,
    pub chapter_count: usize,
}

/// Sanitizes a video title into an OS-safe filename base (without extension).
pub fn sanitize_filename(title: &str) -> String {
    let mut cleaned = String::with_capacity(title.len());
    let mut prev_space = false;

    for ch in title.chars() {
        let is_illegal = matches!(ch, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|')
            || ch.is_control();
        if is_illegal {
            if !prev_space && !cleaned.is_empty() {
                cleaned.push(' ');
                prev_space = true;
            }
        } else if ch.is_whitespace() {
            if !prev_space && !cleaned.is_empty() {
                cleaned.push(' ');
                prev_space = true;
            }
        } else {
            cleaned.push(ch);
            prev_space = false;
        }
    }

    let trimmed = cleaned.trim_matches(|c: char| c == ' ' || c == '.');
    if trimmed.is_empty() {
        "video".to_string()
    } else {
        // Keep filenames well within common filesystem limits (255 bytes)
        trimmed.chars().take(180).collect()
    }
}

fn non_none_codec(val: Option<&str>) -> Option<String> {
    match val.map(str::trim) {
        Some(s) if !s.is_empty() && s != "none" => Some(s.to_string()),
        _ => None,
    }
}

fn classify_stream(
    ext: &str,
    vcodec: Option<&str>,
    acodec: Option<&str>,
    raw_vcodec: Option<&str>,
    raw_acodec: Option<&str>,
    resolution: Option<&str>,
    audio_ext: Option<&str>,
    video_ext: Option<&str>,
) -> Option<StreamKind> {
    if ext == "mhtml" {
        return None;
    }

    let has_v = vcodec.is_some();
    let has_a = acodec.is_some();
    match (has_v, has_a) {
        (true, true) => Some(StreamKind::Combined),
        (true, false) => Some(StreamKind::VideoOnly),
        (false, true) => Some(StreamKind::AudioOnly),
        (false, false) => {
            // HLS audio-only renditions often report vcodec="none" and acodec=null
            // with resolution="audio only" or audio_ext!="none".
            let is_audio_only = resolution == Some("audio only")
                || audio_ext.is_some_and(|e| !e.is_empty() && e != "none")
                || (raw_vcodec == Some("none") && raw_acodec.is_none());
            if is_audio_only {
                return Some(StreamKind::AudioOnly);
            }
            let is_video_only = video_ext.is_some_and(|e| !e.is_empty() && e != "none")
                || (raw_acodec == Some("none") && raw_vcodec.is_none());
            if is_video_only {
                return Some(StreamKind::VideoOnly);
            }
            None
        }
    }
}

fn parse_subtitles_map(
    root: &Value,
    key: &str,
    is_auto: bool,
) -> Vec<SubtitleTrack> {
    let Some(map) = root.get(key).and_then(Value::as_object) else {
        return Vec::new();
    };

    let mut ordered = BTreeMap::new();
    for (lang, entries) in map {
        let mut exts = Vec::new();
        let mut name: Option<String> = None;

        if let Some(arr) = entries.as_array() {
            for item in arr {
                if name.is_none() {
                    name = item
                        .get("name")
                        .and_then(Value::as_str)
                        .map(ToString::to_string);
                }
                if let Some(ext) = item.get("ext").and_then(Value::as_str) {
                    if !exts.iter().any(|e| e == ext) {
                        exts.push(ext.to_string());
                    }
                }
            }
        }

        ordered.insert(
            lang.clone(),
            SubtitleTrack {
                lang: lang.clone(),
                name,
                exts,
                is_auto,
            },
        );
    }

    ordered.into_values().collect()
}

/// Parses raw `yt-dlp -j` JSON output into a structured `MediaInfo`.
pub fn parse_yt_dlp_json(raw_json: &str, fallback_url: &str) -> Result<MediaInfo, String> {
    let root: Value = serde_json::from_str(raw_json)
        .map_err(|e| format!("Failed to parse yt-dlp JSON output: {e}"))?;

    let id = root
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or("unknown")
        .to_string();
    let title = root
        .get("title")
        .and_then(Value::as_str)
        .unwrap_or("Untitled Video")
        .to_string();
    let suggested_filename = sanitize_filename(&title);

    let uploader = root
        .get("uploader")
        .and_then(Value::as_str)
        .map(ToString::to_string);
    let channel = root
        .get("channel")
        .and_then(Value::as_str)
        .map(ToString::to_string);
    let duration = root.get("duration").and_then(Value::as_f64);
    let upload_date = root
        .get("upload_date")
        .and_then(Value::as_str)
        .map(ToString::to_string);
    let thumbnail = root
        .get("thumbnail")
        .and_then(Value::as_str)
        .map(ToString::to_string);
    let webpage_url = root
        .get("webpage_url")
        .and_then(Value::as_str)
        .unwrap_or(fallback_url)
        .to_string();
    let extractor = root
        .get("extractor_key")
        .or_else(|| root.get("extractor"))
        .and_then(Value::as_str)
        .map(ToString::to_string);

    let mut formats = Vec::new();
    if let Some(raw_formats) = root.get("formats").and_then(Value::as_array) {
        for item in raw_formats {
            let Some(format_id) = item.get("format_id").and_then(Value::as_str) else {
                continue;
            };
            let ext = item
                .get("ext")
                .and_then(Value::as_str)
                .unwrap_or("unknown")
                .to_string();

            let raw_vcodec = item.get("vcodec").and_then(Value::as_str);
            let raw_acodec = item.get("acodec").and_then(Value::as_str);
            let vcodec = non_none_codec(raw_vcodec);
            let acodec = non_none_codec(raw_acodec);
            let resolution_str = item.get("resolution").and_then(Value::as_str);
            let audio_ext = item.get("audio_ext").and_then(Value::as_str);
            let video_ext = item.get("video_ext").and_then(Value::as_str);

            let Some(kind) = classify_stream(
                &ext,
                vcodec.as_deref(),
                acodec.as_deref(),
                raw_vcodec,
                raw_acodec,
                resolution_str,
                audio_ext,
                video_ext,
            ) else {
                // Skip storyboard / non-media formats (e.g., mhtml)
                continue;
            };

            let width = item.get("width").and_then(Value::as_u64);
            let height = item.get("height").and_then(Value::as_u64);
            let resolution = item
                .get("resolution")
                .and_then(Value::as_str)
                .map(ToString::to_string)
                .or_else(|| match (width, height) {
                    (Some(w), Some(h)) => Some(format!("{w}x{h}")),
                    _ => None,
                });

            formats.push(StreamFormat {
                format_id: format_id.to_string(),
                ext,
                kind,
                vcodec,
                acodec,
                resolution,
                width,
                height,
                fps: item.get("fps").and_then(Value::as_f64),
                tbr: item.get("tbr").and_then(Value::as_f64),
                vbr: item.get("vbr").and_then(Value::as_f64),
                abr: item.get("abr").and_then(Value::as_f64),
                filesize: item.get("filesize").and_then(Value::as_u64),
                filesize_approx: item.get("filesize_approx").and_then(Value::as_u64),
                format_note: item
                    .get("format_note")
                    .and_then(Value::as_str)
                    .map(ToString::to_string),
                language: item
                    .get("language")
                    .and_then(Value::as_str)
                    .map(ToString::to_string),
                protocol: item
                    .get("protocol")
                    .and_then(Value::as_str)
                    .map(ToString::to_string),
            });
        }
    }

    let mut subtitles = parse_subtitles_map(&root, "subtitles", false);
    subtitles.extend(parse_subtitles_map(&root, "automatic_captions", true));

    let chapter_count = root
        .get("chapters")
        .and_then(Value::as_array)
        .map(Vec::len)
        .unwrap_or(0);

    Ok(MediaInfo {
        id,
        title,
        suggested_filename,
        uploader,
        channel,
        duration,
        upload_date,
        thumbnail,
        webpage_url,
        extractor,
        formats,
        subtitles,
        has_chapters: chapter_count > 0,
        chapter_count,
    })
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct AnalyzeOptions {
    pub cookies_mode: Option<CookiesMode>,
    pub cookies_browser: Option<String>,
    pub cookies_file: Option<String>,
    pub proxy: Option<String>,
}

/// Builds `yt-dlp -j` arguments, falling back to global `AppSettings` defaults when omitted.
pub fn build_analyze_args(
    url: &str,
    options: Option<&AnalyzeOptions>,
    app_settings: &settings::AppSettings,
) -> Vec<String> {
    let mut args = vec![
        "-j".to_string(),
        "--no-playlist".to_string(),
        "--no-warnings".to_string(),
    ];
    let cookies_mode = options
        .and_then(|o| o.cookies_mode)
        .unwrap_or(app_settings.default_cookies_mode);
    let cookies_browser = options
        .and_then(|o| o.cookies_browser.as_deref())
        .unwrap_or(&app_settings.default_cookies_browser);
    let cookies_file = options
        .and_then(|o| o.cookies_file.as_deref())
        .unwrap_or(&app_settings.default_cookies_file);
    let proxy = options
        .and_then(|o| o.proxy.as_deref())
        .unwrap_or(&app_settings.default_proxy);
    push_auth_proxy_args(&mut args, cookies_mode, cookies_browser, cookies_file, proxy);
    args.push(url.to_string());
    args
}

/// Validates that `url` is an http(s) URL and runs `yt-dlp -j --no-playlist`.
pub async fn analyze_url(paths: &AppPaths, url: &str) -> Result<MediaInfo, String> {
    analyze_url_cancelable(paths, url, None, None).await
}

/// Validates that `url` is an http(s) URL and runs `yt-dlp -j --no-playlist` with optional auth/proxy overrides and cancellation support.
pub async fn analyze_url_cancelable(
    paths: &AppPaths,
    url: &str,
    options: Option<AnalyzeOptions>,
    state: Option<&AnalyzeState>,
) -> Result<MediaInfo, String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
        return Err("Please enter a valid http:// or https:// URL.".to_string());
    }

    let current_settings = settings::load_settings(&paths.settings_file)?;
    let yt_dlp_path = resolve_binary_path(
        current_settings.yt_dlp_mode,
        &current_settings.yt_dlp_external_path,
        &managed_yt_dlp_path(paths),
        "yt-dlp",
    );

    let args = build_analyze_args(trimmed, options.as_ref(), &current_settings);
    let mut cmd = Command::new(&yt_dlp_path);
    cmd.args(&args);
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    configure_child_command(&mut cmd);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to run yt-dlp ({}): {e}", yt_dlp_path.display()))?;

    let mut stdout_pipe = child.stdout.take();
    let mut stderr_pipe = child.stderr.take();

    let stdout_task = tokio::spawn(async move {
        let mut buf = Vec::new();
        if let Some(ref mut pipe) = stdout_pipe {
            let _ = pipe.read_to_end(&mut buf).await;
        }
        buf
    });
    let stderr_task = tokio::spawn(async move {
        let mut buf = Vec::new();
        if let Some(ref mut pipe) = stderr_pipe {
            let _ = pipe.read_to_end(&mut buf).await;
        }
        buf
    });

    let mut cancel_rx = state.map(AnalyzeState::begin);

    let status = if let Some(ref mut rx) = cancel_rx {
        tokio::select! {
            res = child.wait() => {
                res.map_err(|e| format!("Failed waiting for yt-dlp: {e}"))?
            }
            _ = async {
                while !*rx.borrow() {
                    if rx.changed().await.is_err() {
                        std::future::pending::<()>().await;
                    }
                }
            } => {
                let _ = child.kill().await;
                let _ = child.wait().await;
                if let Some(s) = state {
                    s.clear();
                }
                return Err("Analysis cancelled.".to_string());
            }
        }
    } else {
        child
            .wait()
            .await
            .map_err(|e| format!("Failed waiting for yt-dlp: {e}"))?
    };

    if let Some(s) = state {
        s.clear();
    }

    let stdout_bytes = stdout_task.await.unwrap_or_default();
    let stderr_bytes = stderr_task.await.unwrap_or_default();

    if !status.success() {
        let stderr = String::from_utf8_lossy(&stderr_bytes).trim().to_string();
        return Err(if stderr.is_empty() {
            format!("yt-dlp exited with status {status}")
        } else {
            stderr
        });
    }

    let stdout = String::from_utf8_lossy(&stdout_bytes);
    let first_json_line = stdout
        .lines()
        .find(|line| !line.trim().is_empty())
        .ok_or_else(|| "yt-dlp returned empty output.".to_string())?;

    parse_yt_dlp_json(first_json_line, trimmed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_filenames_for_cross_platform_safety() {
        assert_eq!(
            sanitize_filename("KI: Die letzte Erfindung? / Teil 1*"),
            "KI Die letzte Erfindung Teil 1"
        );
        assert_eq!(sanitize_filename("...   "), "video");
        assert_eq!(sanitize_filename("Normal Title (2026)"), "Normal Title (2026)");
    }

    #[test]
    fn parses_multi_audio_yt_dlp_json() {
        let sample = r#"{
            "id": "128061-000-A",
            "title": "KI: Die letzte Erfindung?",
            "uploader": "ARTE",
            "duration": 3120.5,
            "upload_date": "20261110",
            "thumbnail": "https://example.com/thumb.jpg",
            "webpage_url": "https://www.arte.tv/de/videos/128061-000-A/",
            "extractor_key": "ArteTV",
            "formats": [
                {
                    "format_id": "sb0",
                    "ext": "mhtml",
                    "vcodec": "none",
                    "acodec": "none"
                },
                {
                    "format_id": "hls-audio-de",
                    "ext": "mp4",
                    "vcodec": "none",
                    "acodec": "mp4a.40.2",
                    "abr": 128.0,
                    "language": "de"
                },
                {
                    "format_id": "hls-audio-fr",
                    "ext": "mp4",
                    "vcodec": "none",
                    "acodec": "mp4a.40.2",
                    "abr": 128.0,
                    "language": "fr"
                },
                {
                    "format_id": "hls-1080p",
                    "ext": "mp4",
                    "vcodec": "avc1.640028",
                    "acodec": "none",
                    "width": 1920,
                    "height": 1080,
                    "fps": 25.0,
                    "vbr": 3500.0
                },
                {
                    "format_id": "http-720p",
                    "ext": "mp4",
                    "vcodec": "avc1.4d401f",
                    "acodec": "mp4a.40.2",
                    "resolution": "1280x720"
                }
            ],
            "subtitles": {
                "de": [{"ext": "vtt", "name": "Deutsch"}],
                "fr": [{"ext": "vtt", "name": "Français"}]
            },
            "automatic_captions": {
                "en": [{"ext": "vtt"}]
            },
            "chapters": [{"title": "Intro", "start_time": 0.0, "end_time": 60.0}]
        }"#;

        let info = parse_yt_dlp_json(sample, "https://fallback.example").unwrap();
        assert_eq!(info.id, "128061-000-A");
        assert_eq!(info.suggested_filename, "KI Die letzte Erfindung");
        assert_eq!(info.formats.len(), 4); // storyboard skipped
        assert_eq!(info.formats[0].kind, StreamKind::AudioOnly);
        assert_eq!(info.formats[2].kind, StreamKind::VideoOnly);
        assert_eq!(info.formats[2].resolution.as_deref(), Some("1920x1080"));
        assert_eq!(info.formats[3].kind, StreamKind::Combined);
        assert_eq!(info.subtitles.len(), 3);
        assert!(info.has_chapters);
        assert_eq!(info.chapter_count, 1);
    }

    #[test]
    fn classifies_hls_audio_with_null_acodec_as_audio_only() {
        let sample = r#"{
            "id": "119444-000-A",
            "title": "Rameau: Samson",
            "formats": [
                {
                    "format_id": "VO-STA-audio_0-Französisch__Original_",
                    "ext": "mp4",
                    "vcodec": "none",
                    "acodec": null,
                    "language": "fr",
                    "resolution": "audio only"
                },
                {
                    "format_id": "VO-STA-2446",
                    "ext": "mp4",
                    "vcodec": "hev1.2.4.L123.B0",
                    "acodec": "none",
                    "resolution": "1920x1080"
                }
            ]
        }"#;

        let info = parse_yt_dlp_json(sample, "https://www.arte.tv/de/videos/119444-000-A/").unwrap();
        assert_eq!(info.formats.len(), 2);
        assert_eq!(info.formats[0].format_id, "VO-STA-audio_0-Französisch__Original_");
        assert_eq!(info.formats[0].kind, StreamKind::AudioOnly);
        assert_eq!(info.formats[1].kind, StreamKind::VideoOnly);
    }

    #[test]
    fn builds_analyze_args_with_settings_fallback_and_overrides() {
        let mut app_settings = settings::AppSettings::default();
        app_settings.default_cookies_mode = CookiesMode::Browser;
        app_settings.default_cookies_browser = "firefox".to_string();
        app_settings.default_proxy = "socks5://127.0.0.1:9050".to_string();

        let from_defaults = build_analyze_args("https://example.com/v", None, &app_settings);
        assert_eq!(
            from_defaults,
            vec![
                "-j",
                "--no-playlist",
                "--no-warnings",
                "--cookies-from-browser",
                "firefox",
                "--proxy",
                "socks5://127.0.0.1:9050",
                "https://example.com/v"
            ]
        );

        let override_opts = AnalyzeOptions {
            cookies_mode: Some(CookiesMode::None),
            cookies_browser: None,
            cookies_file: None,
            proxy: Some(String::new()),
        };
        let overridden =
            build_analyze_args("https://example.com/v", Some(&override_opts), &app_settings);
        assert_eq!(
            overridden,
            vec!["-j", "--no-playlist", "--no-warnings", "https://example.com/v"]
        );
    }
}
