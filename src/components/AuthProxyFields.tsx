import { FolderOpen } from "lucide-react";
import { pickExecutable } from "../api";
import { strings } from "../i18n";
import type { CookiesMode } from "../types";

export interface AuthProxyValue {
  cookies_mode: CookiesMode;
  cookies_browser: string;
  cookies_file: string;
  proxy: string;
}

interface AuthProxyFieldsProps {
  value: AuthProxyValue;
  onChange: (patch: Partial<AuthProxyValue>) => void;
  idPrefix?: string;
  disabled?: boolean;
  showProxy?: boolean;
}

export function AuthProxyFields({
  value,
  onChange,
  idPrefix = "auth-",
  disabled = false,
  showProxy = true,
}: AuthProxyFieldsProps) {
  const s = strings.networkTab;
  const isMacOS =
    typeof navigator !== "undefined" &&
    /Mac/i.test(navigator.platform || navigator.userAgent);
  const showSafari = isMacOS || value.cookies_browser === "safari";

  const handleBrowseCookies = async () => {
    const selected = await pickExecutable(value.cookies_file || undefined);
    if (selected) {
      onChange({ cookies_file: selected });
    }
  };

  return (
    <>
      <div className="radio-row">
        <label className="radio-option">
          <input
            type="radio"
            name={`${idPrefix}cookies-mode`}
            checked={value.cookies_mode === "none"}
            disabled={disabled}
            onChange={() => onChange({ cookies_mode: "none" })}
          />
          <span>{s.cookiesNone}</span>
        </label>
        <label className="radio-option">
          <input
            type="radio"
            name={`${idPrefix}cookies-mode`}
            checked={value.cookies_mode === "browser"}
            disabled={disabled}
            onChange={() => onChange({ cookies_mode: "browser" })}
          />
          <span>{s.cookiesBrowser}</span>
        </label>
        <label className="radio-option">
          <input
            type="radio"
            name={`${idPrefix}cookies-mode`}
            checked={value.cookies_mode === "file"}
            disabled={disabled}
            onChange={() => onChange({ cookies_mode: "file" })}
          />
          <span>{s.cookiesFile}</span>
        </label>
      </div>

      {value.cookies_mode === "browser" && (
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}cookies-browser`}>
            {s.browserLabel}
          </label>
          <select
            id={`${idPrefix}cookies-browser`}
            className="text-input"
            value={value.cookies_browser}
            disabled={disabled}
            onChange={(e) => onChange({ cookies_browser: e.target.value })}
          >
            <option value="chrome">Chrome</option>
            <option value="firefox">Firefox</option>
            {showSafari && <option value="safari">Safari</option>}
            <option value="edge">Edge</option>
            <option value="brave">Brave</option>
          </select>
        </div>
      )}

      {value.cookies_mode === "file" && (
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}cookies-file`}>
            {s.cookiesFileLabel}
          </label>
          <div className="path-row">
            <input
              id={`${idPrefix}cookies-file`}
              type="text"
              className="text-input"
              value={value.cookies_file}
              placeholder={s.cookiesFilePlaceholder}
              disabled={disabled}
              onChange={(e) => onChange({ cookies_file: e.target.value })}
            />
            <button
              type="button"
              className="btn btn-secondary"
              disabled={disabled}
              onClick={() => void handleBrowseCookies()}
            >
              <FolderOpen size={15} />
              {s.browse}
            </button>
          </div>
        </div>
      )}

      {showProxy && (
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}proxy-url`}>
            {s.proxyLabel}
          </label>
          <input
            id={`${idPrefix}proxy-url`}
            type="text"
            className="text-input"
            value={value.proxy}
            placeholder={s.proxyPlaceholder}
            disabled={disabled}
            onChange={(e) => onChange({ proxy: e.target.value })}
          />
        </div>
      )}
    </>
  );
}
