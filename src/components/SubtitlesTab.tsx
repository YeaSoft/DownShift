import type { JobConfig, MediaInfo } from "../types";

interface SubtitlesTabProps {
  media: MediaInfo;
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function SubtitlesTab({ media, config, onChange }: SubtitlesTabProps) {
  const visibleSubtitles = media.subtitles.filter(
    (s) => config.sub_include_auto || !s.is_auto
  );

  const handleToggleLang = (lang: string) => {
    onChange((prev) => {
      const exists = prev.sub_langs.includes(lang);
      return {
        ...prev,
        sub_langs: exists
          ? prev.sub_langs.filter((l) => l !== lang)
          : [...prev.sub_langs, lang],
      };
    });
  };

  return (
    <div className="tab-grid">
      <section className="panel-card">
        <h3>Subtitle Options</h3>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.sub_all}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, sub_all: e.target.checked }))
            }
          />
          <span>Select All Subtitles (--all-subs)</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.sub_include_auto}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                sub_include_auto: e.target.checked,
              }))
            }
          />
          <span>Include auto-generated captions (--write-auto-subs)</span>
        </label>

        <div className="field-group">
          <label className="field-label">Delivery Mode</label>
          <div className="radio-row">
            <label className="radio-option">
              <input
                type="radio"
                name="sub-delivery"
                checked={config.sub_embed}
                onChange={() =>
                  onChange((prev) => ({ ...prev, sub_embed: true }))
                }
              />
              <span>Embed in video container (--embed-subs)</span>
            </label>
            <label className="radio-option">
              <input
                type="radio"
                name="sub-delivery"
                checked={!config.sub_embed}
                onChange={() =>
                  onChange((prev) => ({ ...prev, sub_embed: false }))
                }
              />
              <span>Save as external files (--write-subs)</span>
            </label>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="sub-convert">
            Convert Subtitles (--convert-subs)
          </label>
          <select
            id="sub-convert"
            className="text-input"
            value={config.sub_convert}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, sub_convert: e.target.value }))
            }
          >
            <option value="">None (keep original)</option>
            <option value="srt">SRT (.srt)</option>
            <option value="vtt">WebVTT (.vtt)</option>
            <option value="ass">ASS (.ass)</option>
            <option value="lrc">LRC (.lrc)</option>
          </select>
        </div>

        {!config.sub_embed && (
          <div className="field-group">
            <label className="field-label" htmlFor="sub-format">
              External Subtitle Format
            </label>
            <select
              id="sub-format"
              className="text-input"
              value={config.sub_format}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, sub_format: e.target.value }))
              }
            >
              <option value="srt">SRT (.srt)</option>
              <option value="vtt">WebVTT (.vtt)</option>
              <option value="ass">ASS (.ass)</option>
              <option value="best">Best available</option>
            </select>
          </div>
        )}
      </section>

      <section className="panel-card">
        <div className="section-header">
          <h3>Available Subtitle Tracks ({visibleSubtitles.length})</h3>
          {config.sub_all && (
            <span className="badge badge-ok">All selected (--all-subs)</span>
          )}
        </div>

        {visibleSubtitles.length === 0 ? (
          <p className="hint-text">
            No subtitle tracks available for the current filter.
          </p>
        ) : (
          <div className="sub-list">
            {visibleSubtitles.map((sub) => {
              const checked =
                config.sub_all || config.sub_langs.includes(sub.lang);
              return (
                <label
                  key={`${sub.lang}-${sub.is_auto ? "auto" : "manual"}`}
                  className={`sub-item ${config.sub_all ? "disabled" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={config.sub_all}
                    onChange={() => handleToggleLang(sub.lang)}
                  />
                  <span className="mono">{sub.lang}</span>
                  <span>{sub.name ?? sub.lang}</span>
                  {sub.is_auto && (
                    <span className="badge badge-muted">Auto</span>
                  )}
                </label>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
