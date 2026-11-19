import type { JobConfig, SponsorBlockMode } from "../types";

const SPONSORBLOCK_CATEGORIES = [
  { id: "sponsor", label: "Sponsor" },
  { id: "intro", label: "Intro / Intermission" },
  { id: "outro", label: "Outro / Endcards" },
  { id: "selfpromo", label: "Self-Promotion" },
  { id: "preview", label: "Preview / Recap" },
  { id: "filler", label: "Filler / Tangent" },
  { id: "interaction", label: "Interaction Reminder" },
  { id: "music_offtopic", label: "Non-Music Section" },
];

interface MetadataTabProps {
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function MetadataTab({ config, onChange }: MetadataTabProps) {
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
        <h3>Metadata &amp; Chapters</h3>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.embed_metadata}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, embed_metadata: e.target.checked }))
            }
          />
          <span>Embed metadata (title, artist, date) (--embed-metadata)</span>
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
          <span>Embed thumbnail as cover art (--embed-thumbnail)</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={config.embed_chapters}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, embed_chapters: e.target.checked }))
            }
          />
          <span>Embed chapters (--embed-chapters)</span>
        </label>
      </section>

      <section className="panel-card">
        <h3>SponsorBlock</h3>

        <div className="field-group">
          <label className="field-label" htmlFor="sb-mode">
            SponsorBlock Action
          </label>
          <select
            id="sb-mode"
            className="text-input"
            value={config.sponsorblock_mode}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                sponsorblock_mode: e.target.value as SponsorBlockMode,
              }))
            }
          >
            <option value="off">Off</option>
            <option value="mark">Mark segments as chapters (--sponsorblock-mark)</option>
            <option value="remove">Remove segments from video (--sponsorblock-remove)</option>
          </select>
        </div>

        {config.sponsorblock_mode !== "off" && (
          <div className="field-group">
            <label className="field-label">
              Categories (leave all unchecked for &ldquo;all&rdquo;)
            </label>
            <div className="sub-list">
              {SPONSORBLOCK_CATEGORIES.map((cat) => (
                <label key={cat.id} className="sub-item">
                  <input
                    type="checkbox"
                    checked={config.sponsorblock_categories.includes(cat.id)}
                    onChange={() => toggleCategory(cat.id)}
                  />
                  <span>{cat.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
