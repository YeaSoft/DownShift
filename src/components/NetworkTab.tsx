import { FolderOpen } from "lucide-react";
import { pickExecutable } from "../api";
import type { CookiesMode, JobConfig } from "../types";

interface NetworkTabProps {
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function NetworkTab({ config, onChange }: NetworkTabProps) {
  const handleBrowseCookies = async () => {
    const selected = await pickExecutable(config.cookies_file || undefined);
    if (selected) {
      onChange((prev) => ({ ...prev, cookies_file: selected }));
    }
  };

  return (
    <div className="tab-grid">
      <section className="panel-card">
        <h3>Authentication &amp; Cookies</h3>

        <div className="radio-row">
          <label className="radio-option">
            <input
              type="radio"
              name="cookies-mode"
              checked={config.cookies_mode === "none"}
              onChange={() =>
                onChange((prev) => ({ ...prev, cookies_mode: "none" as CookiesMode }))
              }
            />
            <span>None</span>
          </label>
          <label className="radio-option">
            <input
              type="radio"
              name="cookies-mode"
              checked={config.cookies_mode === "browser"}
              onChange={() =>
                onChange((prev) => ({ ...prev, cookies_mode: "browser" as CookiesMode }))
              }
            />
            <span>From Browser</span>
          </label>
          <label className="radio-option">
            <input
              type="radio"
              name="cookies-mode"
              checked={config.cookies_mode === "file"}
              onChange={() =>
                onChange((prev) => ({ ...prev, cookies_mode: "file" as CookiesMode }))
              }
            />
            <span>From File</span>
          </label>
        </div>

        {config.cookies_mode === "browser" && (
          <div className="field-group">
            <label className="field-label" htmlFor="cookies-browser">
              Browser (--cookies-from-browser)
            </label>
            <select
              id="cookies-browser"
              className="text-input"
              value={config.cookies_browser}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, cookies_browser: e.target.value }))
              }
            >
              <option value="chrome">Chrome</option>
              <option value="firefox">Firefox</option>
              <option value="safari">Safari</option>
              <option value="edge">Edge</option>
              <option value="brave">Brave</option>
            </select>
          </div>
        )}

        {config.cookies_mode === "file" && (
          <div className="field-group">
            <label className="field-label" htmlFor="cookies-file">
              Netscape Cookies File (--cookies)
            </label>
            <div className="path-row">
              <input
                id="cookies-file"
                type="text"
                className="text-input"
                value={config.cookies_file}
                placeholder="/path/to/cookies.txt"
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, cookies_file: e.target.value }))
                }
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleBrowseCookies}
              >
                <FolderOpen size={15} />
                Browse
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="panel-card">
        <h3>Network &amp; Speed</h3>

        <div className="field-group">
          <label className="field-label" htmlFor="proxy-url">
            Proxy URL (--proxy)
          </label>
          <input
            id="proxy-url"
            type="text"
            className="text-input"
            value={config.proxy}
            placeholder="e.g. socks5://127.0.0.1:9050 or http://localhost:8080"
            onChange={(e) =>
              onChange((prev) => ({ ...prev, proxy: e.target.value }))
            }
          />
        </div>

        <div className="two-col">
          <div className="field-group">
            <label className="field-label" htmlFor="limit-rate">
              Rate Limit (--limit-rate)
            </label>
            <input
              id="limit-rate"
              type="text"
              className="text-input"
              value={config.limit_rate}
              placeholder="e.g. 5M or 500K"
              onChange={(e) =>
                onChange((prev) => ({ ...prev, limit_rate: e.target.value }))
              }
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="concurrent-fragments">
              Concurrent Fragments (-N)
            </label>
            <input
              id="concurrent-fragments"
              type="number"
              min={1}
              max={32}
              className="text-input"
              value={config.concurrent_fragments ?? ""}
              placeholder="Default (1)"
              onChange={(e) => {
                const raw = e.target.value.trim();
                const parsed = raw ? Number.parseInt(raw, 10) : null;
                onChange((prev) => ({
                  ...prev,
                  concurrent_fragments:
                    parsed && Number.isFinite(parsed) && parsed > 0 ? parsed : null,
                }));
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
