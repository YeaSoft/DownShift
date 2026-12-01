import { useEffect, useRef, useState } from "react";
import { AlertCircle, ClipboardPaste, Loader2, Search, X } from "lucide-react";
import { readClipboardText } from "../api";
import { strings } from "../i18n";
import { isValidHttpUrl } from "../utils/format";

interface OpenSourceModalProps {
  isOpen: boolean;
  analyzing: boolean;
  error: string | null;
  onClose: () => void;
  onAnalyze: (url: string) => Promise<void>;
}

export function OpenSourceModal({
  isOpen,
  analyzing,
  error,
  onClose,
  onAnalyze,
}: OpenSourceModalProps) {
  const [url, setUrl] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const s = strings.openUrlModal;

  useEffect(() => {
    if (!isOpen) return;
    setUrl("");
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePaste = async () => {
    try {
      const clip = await readClipboardText();
      if (clip.trim()) {
        setUrl(clip.trim());
      }
    } catch {
      // Ignore if clipboard is empty or non-text
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || analyzing) return;
    await onAnalyze(url.trim());
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={s.title}>
      <div className="modal-card modal-card-sm">
        <div className="modal-header">
          <h2>{s.title}</h2>
          <button
            className="icon-btn"
            onClick={onClose}
            disabled={analyzing}
            aria-label={s.closeLabel}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && (
              <div className="alert-error">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="field-group">
              <label className="field-label" htmlFor="source-url-input">
                {s.urlLabel}
              </label>
              <div className="path-row">
                <input
                  id="source-url-input"
                  ref={inputRef}
                  type="url"
                  className="text-input"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={s.urlPlaceholder}
                  disabled={analyzing}
                  required
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handlePaste}
                  disabled={analyzing}
                  title={s.pasteTooltip}
                >
                  <ClipboardPaste size={15} />
                  {s.paste}
                </button>
              </div>
              <span className="hint-text">{s.dropTip}</span>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={analyzing}
            >
              {s.cancel}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={analyzing || !isValidHttpUrl(url)}
            >
              {analyzing ? (
                <>
                  <Loader2 size={15} className="spin" />
                  {s.analyzing}
                </>
              ) : (
                <>
                  <Search size={15} />
                  {s.analyze}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
