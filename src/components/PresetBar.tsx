import { useState } from "react";
import { Bookmark, Download, Plus, Trash2, Upload, X } from "lucide-react";
import {
  deleteUserPreset,
  exportUserPresets,
  importUserPresets,
  pickOpenJsonFile,
  pickSaveJsonFile,
  saveUserPreset,
} from "../api";
import { strings, t } from "../i18n";
import {
  jobConfigToPresetConfig,
  type JobConfig,
  type Preset,
} from "../types";

interface PresetBarProps {
  presets: Preset[];
  activePresetId: string;
  jobConfig: JobConfig;
  onSelectPreset: (preset: Preset) => void;
  onPresetsChanged: (selectId?: string) => Promise<void>;
}

export function PresetBar({
  presets,
  activePresetId,
  jobConfig,
  onSelectPreset,
  onPresetsChanged,
}: PresetBarProps) {
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [presetCategory, setPresetCategory] = useState("Custom");
  const [updateExisting, setUpdateExisting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const s = strings.presetBar;

  const systemPresets = presets.filter((p) => p.built_in);
  const userPresets = presets.filter((p) => !p.built_in);
  const activePreset = presets.find((p) => p.id === activePresetId) ?? null;

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const openSaveDialog = () => {
    if (activePreset && !activePreset.built_in) {
      setPresetName(activePreset.name);
      setPresetCategory(activePreset.category || "Custom");
      setUpdateExisting(true);
    } else {
      setPresetName("");
      setPresetCategory("Custom");
      setUpdateExisting(false);
    }
    setSaveModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    try {
      const saved = await saveUserPreset(
        presetName.trim(),
        presetCategory.trim() || "Custom",
        jobConfigToPresetConfig(jobConfig),
        updateExisting && activePreset && !activePreset.built_in
          ? activePreset.id
          : null
      );
      setSaveModalOpen(false);
      await onPresetsChanged(saved.id);
      showNotice(t(s.savedNotice, { name: saved.name }));
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = async () => {
    if (!activePreset || activePreset.built_in) return;
    try {
      await deleteUserPreset(activePreset.id);
      await onPresetsChanged(systemPresets[0]?.id);
      showNotice(t(s.deletedNotice, { name: activePreset.name }));
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExport = async () => {
    if (userPresets.length === 0) {
      showNotice(s.noUserPresetsToExport);
      return;
    }
    const path = await pickSaveJsonFile();
    if (!path) return;
    try {
      const count = await exportUserPresets(path);
      showNotice(t(s.exportedNotice, { count }));
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImport = async () => {
    const path = await pickOpenJsonFile();
    if (!path) return;
    try {
      const imported = await importUserPresets(path);
      await onPresetsChanged(imported[0]?.id);
      showNotice(t(s.importedNotice, { count: imported.length }));
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <div className="preset-bar">
        <div className="preset-bar-left">
          <span className="preset-label">
            <Bookmark size={14} />
            {s.label}
          </span>

          <select
            className="preset-select"
            value={activePresetId}
            onChange={(e) => {
              const found = presets.find((p) => p.id === e.target.value);
              if (found) onSelectPreset(found);
            }}
          >
            {systemPresets.length > 0 && (
              <optgroup label={s.systemGroup}>
                {systemPresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            )}
            {userPresets.length > 0 && (
              <optgroup label={s.userGroup}>
                {userPresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <button
            className="btn btn-secondary btn-sm"
            onClick={openSaveDialog}
            title={s.savePresetTooltip}
          >
            <Plus size={14} />
            {s.savePreset}
          </button>

          {activePreset && !activePreset.built_in && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => void handleDelete()}
              title={s.deleteTooltip}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>

        <div className="preset-bar-right">
          {notice && <span className="hint-text">{notice}</span>}
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => void handleImport()}
            title={s.importTooltip}
          >
            <Upload size={14} />
            {s.importLabel}
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => void handleExport()}
            disabled={userPresets.length === 0}
            title={s.exportTooltip}
          >
            <Download size={14} />
            {s.exportLabel}
          </button>
        </div>
      </div>

      {saveModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={s.modalTitle}>
          <div className="modal-card modal-card-sm">
            <div className="modal-header">
              <h2>{s.modalTitle}</h2>
              <button
                className="icon-btn"
                onClick={() => setSaveModalOpen(false)}
                aria-label={s.closeLabel}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                {activePreset && !activePreset.built_in && (
                  <div className="radio-row">
                    <label className="radio-option">
                      <input
                        type="radio"
                        checked={updateExisting}
                        onChange={() => setUpdateExisting(true)}
                      />
                      <span>{t(s.updateExisting, { name: activePreset.name })}</span>
                    </label>
                    <label className="radio-option">
                      <input
                        type="radio"
                        checked={!updateExisting}
                        onChange={() => setUpdateExisting(false)}
                      />
                      <span>{s.saveAsNew}</span>
                    </label>
                  </div>
                )}

                <div className="field-group">
                  <label className="field-label" htmlFor="preset-name-input">
                    {s.nameLabel}
                  </label>
                  <input
                    id="preset-name-input"
                    type="text"
                    className="text-input"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder={s.namePlaceholder}
                    required
                    autoFocus
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="preset-cat-input">
                    {s.categoryLabel}
                  </label>
                  <input
                    id="preset-cat-input"
                    type="text"
                    className="text-input"
                    value={presetCategory}
                    onChange={(e) => setPresetCategory(e.target.value)}
                    placeholder={s.categoryPlaceholder}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSaveModalOpen(false)}
                >
                  {s.cancel}
                </button>
                <button type="submit" className="btn btn-primary">
                  {s.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
