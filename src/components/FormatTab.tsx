import { strings } from "../i18n";
import type {
  AudioExtractFormat,
  JobConfig,
  MergeOutputFormat,
  OverwriteMode,
} from "../types";

interface FormatTabProps {
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function FormatTab({ config, onChange }: FormatTabProps) {
  const s = strings.formatTab;

  return (
    <div className="tab-grid">
      <section className="panel-card">
        <h3>{s.containerHeading}</h3>
        <p className="hint-text">{s.containerHint}</p>

        <div className="field-group">
          <label
            className="field-label"
            htmlFor="merge-format"
            title={s.mergeFormatTooltip}
          >
            {s.mergeFormatLabel}
          </label>
          <select
            id="merge-format"
            className="text-input"
            title={s.mergeFormatTooltip}
            value={config.merge_output_format}
            disabled={config.extract_audio}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                merge_output_format: e.target.value as MergeOutputFormat,
              }))
            }
          >
            <option value="auto">{s.mergeAuto}</option>
            <option value="mp4">{s.mergeMp4}</option>
            <option value="mkv">{s.mergeMkv}</option>
            <option value="webm">{s.mergeWebm}</option>
          </select>
        </div>

        <div className="two-col">
          <div className="field-group">
            <label
              className="field-label"
              htmlFor="remux-video"
              title={s.remuxTooltip}
            >
              {s.remuxLabel}
            </label>
            <select
              id="remux-video"
              className="text-input"
              title={s.remuxTooltip}
              value={config.remux_video}
              disabled={config.extract_audio}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, remux_video: e.target.value }))
              }
            >
              <option value="">{s.noneOption}</option>
              <option value="mp4">mp4</option>
              <option value="mkv">mkv</option>
              <option value="webm">webm</option>
            </select>
          </div>

          <div className="field-group">
            <label
              className="field-label"
              htmlFor="recode-video"
              title={s.recodeTooltip}
            >
              {s.recodeLabel}
            </label>
            <select
              id="recode-video"
              className="text-input"
              title={s.recodeTooltip}
              value={config.recode_video}
              disabled={config.extract_audio}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, recode_video: e.target.value }))
              }
            >
              <option value="">{s.noneOption}</option>
              <option value="mp4">mp4</option>
              <option value="mkv">mkv</option>
              <option value="webm">webm</option>
            </select>
          </div>
        </div>

        <div className="field-group">
          <label
            className="field-label"
            htmlFor="overwrite-mode"
            title={s.overwriteTooltip}
          >
            {s.overwriteLabel}
          </label>
          <select
            id="overwrite-mode"
            className="text-input"
            title={s.overwriteTooltip}
            value={config.overwrite_mode}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                overwrite_mode: e.target.value as OverwriteMode,
              }))
            }
          >
            <option value="default">{s.overwriteDefault}</option>
            <option value="skip">{s.overwriteSkip}</option>
            <option value="overwrite">{s.overwriteForce}</option>
          </select>
        </div>
      </section>

      <section className="panel-card">
        <h3>{s.audioHeading}</h3>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.extract_audio}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, extract_audio: e.target.checked }))
            }
          />
          <span>{s.extractAudioLabel}</span>
        </label>

        {config.extract_audio && (
          <div className="two-col">
            <div className="field-group">
              <label className="field-label" htmlFor="audio-format">
                {s.audioFormatLabel}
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
                {s.audioQualityLabel}
              </label>
              <input
                id="audio-quality"
                type="text"
                className="text-input"
                value={config.audio_quality}
                placeholder={s.audioQualityPlaceholder}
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
