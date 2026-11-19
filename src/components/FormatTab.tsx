import type {
  AudioExtractFormat,
  JobConfig,
  MergeOutputFormat,
} from "../types";

interface FormatTabProps {
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function FormatTab({ config, onChange }: FormatTabProps) {
  return (
    <div className="tab-grid">
      <section className="panel-card">
        <h3>Container &amp; Merging</h3>
        <p className="hint-text">
          Applies when downloading video or video + audio streams.
        </p>

        <div className="field-group">
          <label className="field-label" htmlFor="merge-format">
            Merge Output Format
          </label>
          <select
            id="merge-format"
            className="text-input"
            value={config.merge_output_format}
            disabled={config.extract_audio}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                merge_output_format: e.target.value as MergeOutputFormat,
              }))
            }
          >
            <option value="auto">Auto (yt-dlp default)</option>
            <option value="mp4">MP4</option>
            <option value="mkv">MKV (recommended for multi-audio/subs)</option>
            <option value="webm">WebM</option>
          </select>
        </div>

        <div className="two-col">
          <div className="field-group">
            <label className="field-label" htmlFor="remux-video">
              Remux Video (stream copy)
            </label>
            <select
              id="remux-video"
              className="text-input"
              value={config.remux_video}
              disabled={config.extract_audio}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, remux_video: e.target.value }))
              }
            >
              <option value="">None</option>
              <option value="mp4">mp4</option>
              <option value="mkv">mkv</option>
              <option value="webm">webm</option>
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="recode-video">
              Recode Video (re-encode via FFmpeg)
            </label>
            <select
              id="recode-video"
              className="text-input"
              value={config.recode_video}
              disabled={config.extract_audio}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, recode_video: e.target.value }))
              }
            >
              <option value="">None</option>
              <option value="mp4">mp4</option>
              <option value="mkv">mkv</option>
              <option value="webm">webm</option>
            </select>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <h3>Audio-Only Extraction</h3>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.extract_audio}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, extract_audio: e.target.checked }))
            }
          />
          <span>Extract audio only (-x / --extract-audio)</span>
        </label>

        {config.extract_audio && (
          <div className="two-col">
            <div className="field-group">
              <label className="field-label" htmlFor="audio-format">
                Audio Format
              </label>
              <select
                id="audio-format"
                className="text-input"
                value={config.audio_format}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    audio_format: e.target.value as AudioExtractFormat,
                  }))
                }
              >
                <option value="mp3">MP3</option>
                <option value="m4a">M4A (AAC)</option>
                <option value="opus">Opus</option>
                <option value="flac">FLAC (Lossless)</option>
                <option value="wav">WAV</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="audio-quality">
                Audio Quality (0 = best, 10 = worst, or e.g. 192K)
              </label>
              <input
                id="audio-quality"
                type="text"
                className="text-input"
                value={config.audio_quality}
                placeholder="Default (5) or e.g. 0 / 192K"
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    audio_quality: e.target.value,
                  }))
                }
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
