import { useState } from "react";
import { AlertCircle, Check, Copy } from "lucide-react";
import type { CommandPreview, JobConfig } from "../types";

interface AdvancedTabProps {
  config: JobConfig;
  preview: CommandPreview | null;
  previewError: string | null;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function AdvancedTab({
  config,
  preview,
  previewError,
  onChange,
}: AdvancedTabProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!preview?.formatted) return;
    try {
      await navigator.clipboard.writeText(preview.formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="tab-grid">
      <section className="panel-card">
        <h3>Custom Extra CLI Arguments</h3>
        <div className="field-group">
          <label className="field-label" htmlFor="extra-args">
            Extra yt-dlp flags (supports quotes)
          </label>
          <input
            id="extra-args"
            type="text"
            className="text-input mono"
            value={config.extra_args}
            placeholder='e.g. --geo-bypass --add-header "X-Custom:1"'
            onChange={(e) =>
              onChange((prev) => ({ ...prev, extra_args: e.target.value }))
            }
          />
        </div>
      </section>

      <section className="panel-card">
        <div className="section-header">
          <h3>Live Command Preview</h3>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleCopy}
            disabled={!preview?.formatted || Boolean(previewError)}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copied" : "Copy Command"}
          </button>
        </div>

        {previewError ? (
          <div className="alert-error">
            <AlertCircle size={16} />
            <span>{previewError}</span>
          </div>
        ) : (
          <pre className="command-preview-box">{preview?.formatted ?? "yt-dlp ..."}</pre>
        )}
      </section>
    </div>
  );
}
