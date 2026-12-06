import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { readClipboardText } from "../api";
import { strings } from "../i18n";
import type { AnalyzeOptions } from "../types";
import { isValidHttpUrl } from "../utils/format";
import { AuthProxyFields, type AuthProxyValue } from "./AuthProxyFields";

interface OpenSourceModalProps {
  isOpen: boolean;
  analyzing: boolean;
  error: string | null;
  defaultAuth: AuthProxyValue;
  onClose: () => void;
  onAnalyze: (url: string, options?: AnalyzeOptions) => Promise<void>;
}

export function OpenSourceModal({
  isOpen,
  analyzing,
  error,
  defaultAuth,
  onClose,
  onAnalyze,
}: OpenSourceModalProps) {
  const [url, setUrl] = useState("");
  const [authExpanded, setAuthExpanded] = useState(false);
  const [authOptions, setAuthOptions] = useState<AuthProxyValue>(defaultAuth);
  const inputRef = useRef<HTMLInputElement>(null);
  const s = strings.openUrlModal;

  useEffect(() => {
    if (!isOpen) return;
    setUrl("");
    setAuthExpanded(false);
    setAuthOptions(defaultAuth);
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [isOpen, defaultAuth]);

  if (!isOpen) return null;

  const hasCustomAuth =
    authOptions.cookies_mode !== defaultAuth.cookies_mode ||
    authOptions.cookies_browser !== defaultAuth.cookies_browser ||
    authOptions.cookies_file !== defaultAuth.cookies_file ||
    authOptions.proxy !== defaultAuth.proxy;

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
    await onAnalyze(url.trim(), {
      cookies_mode: authOptions.cookies_mode,
      cookies_browser: authOptions.cookies_browser,
      cookies_file: authOptions.cookies_file,
      proxy: authOptions.proxy,
    });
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

            <div className="field-group">
              <button
                type="button"
                className="collapsible-toggle"
                onClick={() => setAuthExpanded((prev) => !prev)}
                aria-expanded={authExpanded}
              >
                {authExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <span>{s.networkAuthToggle}</span>
                {hasCustomAuth && (
                  <span className="badge badge-muted">{s.customAuthBadge}</span>
                )}
              </button>

              {authExpanded && (
                <div className="collapsible-body">
                  <AuthProxyFields
                    idPrefix="open-url-"
                    value={authOptions}
                    disabled={analyzing}
                    onChange={(patch) =>
                      setAuthOptions((prev) => ({ ...prev, ...patch }))
                    }
                  />
                </div>
              )}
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
