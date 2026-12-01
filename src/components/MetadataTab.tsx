import { strings } from "../i18n";
import type { JobConfig, SponsorBlockMode } from "../types";

const SPONSORBLOCK_IDS = [
  "sponsor",
  "intro",
  "outro",
  "selfpromo",
  "preview",
  "filler",
  "interaction",
  "music_offtopic",
] as const;

interface MetadataTabProps {
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function MetadataTab({ config, onChange }: MetadataTabProps) {
  const s = strings.metadataTab;

  const toggleCategory = (cat: string) => {
    onChange((prev) => {
      const exists = prev.sponsorblock_categories.includes(cat);
      return {
        ...prev,
        sponsorblock_categories: exists
          ? prev.sponsorblock_categories.filter((c) => c !== cat)
          : [...prev.sponsorblock_categories, cat],
      };
    });
  };

  return (
    <div className="tab-grid">
      <section className="panel-card">
        <h3>{s.heading}</h3>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.embed_metadata}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, embed_metadata: e.target.checked }))
            }
          />
          <span>{s.embedMetadata}</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.embed_thumbnail}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                embed_thumbnail: e.target.checked,
              }))
            }
          />
          <span>{s.embedThumbnail}</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.embed_chapters}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, embed_chapters: e.target.checked }))
            }
          />
          <span>{s.embedChapters}</span>
        </label>
      </section>

      <section className="panel-card">
        <h3>{s.sponsorBlockHeading}</h3>

        <div className="field-group">
          <label
            className="field-label"
            htmlFor="sb-mode"
            title={s.sponsorBlockTooltip}
          >
            {s.sponsorBlockAction}
          </label>
          <select
            id="sb-mode"
            className="text-input"
            title={s.sponsorBlockTooltip}
            value={config.sponsorblock_mode}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                sponsorblock_mode: e.target.value as SponsorBlockMode,
              }))
            }
          >
            <option value="off">{s.sbOff}</option>
            <option value="mark">{s.sbMark}</option>
            <option value="remove">{s.sbRemove}</option>
          </select>
        </div>

        {config.sponsorblock_mode !== "off" && (
          <div className="field-group">
            <label className="field-label">{s.sbCategoriesLabel}</label>
            <div className="sub-list">
              {SPONSORBLOCK_IDS.map((id) => (
                <label key={id} className="sub-item">
                  <input
                    type="checkbox"
                    checked={config.sponsorblock_categories.includes(id)}
                    onChange={() => toggleCategory(id)}
                  />
                  <span>{s.sbCategories[id]}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
