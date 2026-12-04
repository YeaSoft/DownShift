import { AlertTriangle, FolderOpen, FolderPlus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { createOutputDir, pickDirectory } from "../api";
import { strings } from "../i18n";
import type { JobConfig, OutputDirValidation } from "../types";
import { resolveOutputExtensionHint } from "../utils/format";

interface DestinationBarProps {
  config: JobConfig;
  defaultOutputDir: string;
  outputDirValidation: OutputDirValidation | null;
  onValidateNow: (dir: string) => void;
  onValidationUpdate: (validation: OutputDirValidation) => void;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function DestinationBar({
  config,
  defaultOutputDir,
  outputDirValidation,
  onValidateNow,
  onValidationUpdate,
  onChange,
}: DestinationBarProps) {
  const [creatingDir, setCreatingDir] = useState(false);
  const extHint = resolveOutputExtensionHint(config);
  const s = strings.destinationBar;
  const canReset =
    Boolean(defaultOutputDir.trim()) &&
    config.output_dir.trim() !== defaultOutputDir.trim();
  const isInvalid = outputDirValidation !== null && !outputDirValidation.valid;
  const invalidReason =
    outputDirValidation?.reason ?? s.invalidFolderDefault;
  const canCreateFolder =
    isInvalid &&
    !outputDirValidation.exists &&
    config.output_dir.trim().length > 0;

  const handleChooseDir = async () => {
    const selected = await pickDirectory(config.output_dir || undefined);
    if (selected) {
      onChange((prev) => ({ ...prev, output_dir: selected }));
      onValidateNow(selected);
    }
  };

  const handleCreateDir = async () => {
    if (!config.output_dir.trim() || creatingDir) return;
    setCreatingDir(true);
    try {
      const result = await createOutputDir(config.output_dir);
      onValidationUpdate(result);
    } catch (err) {
      onValidationUpdate({
        valid: false,
        exists: false,
        is_dir: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setCreatingDir(false);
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
          <div
            className={`dest-folder-input-wrap${
              isInvalid ? " dest-folder-input-wrap-invalid" : ""
            }`}
          >
            <input
              id="dest-folder"
              type="text"
              className="dest-folder-input"
              aria-invalid={isInvalid}
              title={isInvalid ? invalidReason : undefined}
              value={config.output_dir}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, output_dir: e.target.value }))
              }
              onBlur={() => onValidateNow(config.output_dir)}
            />
            {isInvalid && (
              <span
                className="dest-folder-warning-icon"
                title={invalidReason}
                aria-label={invalidReason}
              >
                <AlertTriangle size={15} />
              </span>
            )}
          </div>
          {canCreateFolder && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title={s.createFolderTooltip}
              disabled={creatingDir}
              onClick={() => void handleCreateDir()}
            >
              <FolderPlus size={14} />
              {creatingDir ? s.creatingFolder : s.createFolder}
            </button>
          )}
          {canReset && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title={s.resetTooltip}
              onClick={() => {
                onChange((prev) => ({ ...prev, output_dir: defaultOutputDir }));
                onValidateNow(defaultOutputDir);
              }}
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
