import { strings, t } from "../i18n";
import type { JobConfig, MediaInfo } from "../types";

interface SubtitlesTabProps {
  media: MediaInfo;
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function SubtitlesTab({ media, config, onChange }: SubtitlesTabProps) {
  const s = strings.subtitlesTab;
  const visibleSubtitles = media.subtitles.filter(
    (sub) => config.sub_include_auto || !sub.is_auto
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
        <h3>{s.optionsHeading}</h3>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.sub_all}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, sub_all: e.target.checked }))
            }
          />
          <span>{s.selectAllLabel}</span>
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
          <span>{s.includeAutoLabel}</span>
        </label>

        <div className="field-group">
          <label className="field-label">{s.deliveryLabel}</label>
          <div className="radio-row">
            <label className="radio-option" title={s.embedTooltip}>
              <input
                type="radio"
                name="sub-delivery"
                checked={config.sub_embed}
                onChange={() =>
                  onChange((prev) => ({ ...prev, sub_embed: true }))
                }
              />
              <span>{s.embedMode}</span>
            </label>
            <label className="radio-option" title={s.externalTooltip}>
              <input
                type="radio"
                name="sub-delivery"
                checked={!config.sub_embed}
                onChange={() =>
                  onChange((prev) => ({ ...prev, sub_embed: false }))
                }
              />
              <span>{s.externalMode}</span>
            </label>
          </div>
        </div>

        <div className="field-group">
          <label
            className="field-label"
            htmlFor="sub-convert"
            title={s.convertTooltip}
          >
            {s.convertLabel}
          </label>
          <select
            id="sub-convert"
            className="text-input"
            title={s.convertTooltip}
            value={config.sub_convert}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, sub_convert: e.target.value }))
            }
          >
            <option value="">{s.convertNone}</option>
            <option value="srt">SRT (.srt)</option>
            <option value="vtt">WebVTT (.vtt)</option>
            <option value="ass">ASS (.ass)</option>
            <option value="lrc">LRC (.lrc)</option>
          </select>
        </div>

        {!config.sub_embed && (
          <div className="field-group">
            <label className="field-label" htmlFor="sub-format">
              {s.externalFormatLabel}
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
          <h3>{t(s.availableHeading, { count: visibleSubtitles.length })}</h3>
          {config.sub_all && (
            <span className="badge badge-ok">{s.allSelectedBadge}</span>
          )}
        </div>

        {visibleSubtitles.length === 0 ? (
          <p className="hint-text">{s.noSubtitles}</p>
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
                    <span className="badge badge-muted">{s.autoBadge}</span>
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
