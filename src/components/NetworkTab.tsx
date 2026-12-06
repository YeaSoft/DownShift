import { strings } from "../i18n";
import type { JobConfig } from "../types";
import { AuthProxyFields } from "./AuthProxyFields";

interface NetworkTabProps {
  config: JobConfig;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function NetworkTab({ config, onChange }: NetworkTabProps) {
  const s = strings.networkTab;

  return (
    <div className="tab-grid">
      <section className="panel-card">
        <h3>{s.authHeading}</h3>

        <AuthProxyFields
          idPrefix="network-tab-"
          showProxy={false}
          value={{
            cookies_mode: config.cookies_mode,
            cookies_browser: config.cookies_browser,
            cookies_file: config.cookies_file,
            proxy: config.proxy,
          }}
          onChange={(patch) => onChange((prev) => ({ ...prev, ...patch }))}
        />
      </section>

      <section className="panel-card">
        <h3>{s.networkHeading}</h3>

        <div className="field-group">
          <label className="field-label" htmlFor="proxy-url">
            {s.proxyLabel}
          </label>
          <input
            id="proxy-url"
            type="text"
            className="text-input"
            value={config.proxy}
            placeholder={s.proxyPlaceholder}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, proxy: e.target.value }))
            }
          />
        </div>

        <div className="two-col">
          <div className="field-group">
            <label className="field-label" htmlFor="limit-rate">
              {s.rateLimitLabel}
            </label>
            <input
              id="limit-rate"
              type="text"
              className="text-input"
              value={config.limit_rate}
              placeholder={s.rateLimitPlaceholder}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, limit_rate: e.target.value }))
              }
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="concurrent-fragments">
              {s.fragmentsLabel}
            </label>
            <input
              id="concurrent-fragments"
              type="number"
              min={1}
              max={32}
              className="text-input"
              value={config.concurrent_fragments ?? ""}
              placeholder={s.fragmentsPlaceholder}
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
