import { FolderOpen } from "lucide-react";
import { pickDirectory } from "../api";
import type { JobConfig } from "../types";
import { resolveOutputExtensionHint } from "../utils/format";

interface DestinationBarProps {
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function DestinationBar({ config, onChange }: DestinationBarProps) {
  const extHint = resolveOutputExtensionHint(config);

  const handleChooseDir = async () => {
    const selected = await pickDirectory(config.output_dir || undefined);
    if (selected) {
      onChange((prev) => ({ ...prev, output_dir: selected }));
    }
  };

  return (
    <section className="destination-bar" aria-label="Destination">
      <div className="destination-field">
        <label className="destination-label" htmlFor="dest-filename">
          Save As:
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
          <span className="badge badge-muted mono" title="Expected output extension">
            {extHint}
          </span>
        </div>
      </div>

      <div className="destination-field">
        <label className="destination-label" htmlFor="dest-folder">
          To:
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
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleChooseDir()}
          >
            <FolderOpen size={14} />
            Browse
          </button>
        </div>
      </div>
    </section>
  );
}
