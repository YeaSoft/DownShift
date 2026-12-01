import { FolderOpen, RotateCcw } from "lucide-react";
import { pickDirectory } from "../api";
import { strings } from "../i18n";
import type { JobConfig } from "../types";
import { resolveOutputExtensionHint } from "../utils/format";

interface DestinationBarProps {
  config: JobConfig;
  defaultOutputDir: string;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function DestinationBar({
  config,
  defaultOutputDir,
  onChange,
}: DestinationBarProps) {
  const extHint = resolveOutputExtensionHint(config);
  const s = strings.destinationBar;
  const canReset =
    Boolean(defaultOutputDir.trim()) &&
    config.output_dir.trim() !== defaultOutputDir.trim();

  const handleChooseDir = async () => {
    const selected = await pickDirectory(config.output_dir || undefined);
    if (selected) {
      onChange((prev) => ({ ...prev, output_dir: selected }));
    }
  };

  return (
    <section className="destination-bar" aria-label={s.ariaLabel}>
      <div className="destination-field">
        <label className="destination-label" htmlFor="dest-filename">
          {s.saveAs}
        </label>
        <div className="destination-input-wrap">
          <input
            id="dest-filename"
            type="text"
            className="text-input"
            value={config.filename}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, filename: e.target.value }))
            }
          />
          <span className="badge badge-muted mono" title={s.extHintTooltip}>
            {extHint}
          </span>
        </div>
      </div>

      <div className="destination-field">
        <label className="destination-label" htmlFor="dest-folder">
          {s.to}
        </label>
        <div className="path-row" style={{ flex: 1 }}>
          <input
            id="dest-folder"
            type="text"
            className="text-input"
            value={config.output_dir}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, output_dir: e.target.value }))
            }
          />
          {canReset && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title={s.resetTooltip}
              onClick={() =>
                onChange((prev) => ({ ...prev, output_dir: defaultOutputDir }))
              }
            >
              <RotateCcw size={14} />
              {s.resetToDefault}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleChooseDir()}
          >
            <FolderOpen size={14} />
            {s.browse}
          </button>
        </div>
      </div>
    </section>
  );
}
