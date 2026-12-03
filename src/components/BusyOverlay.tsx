import { Loader2 } from "lucide-react";

interface BusyOverlayProps {
  isOpen: boolean;
  title: string;
  message: string;
  cancelLabel?: string;
  onCancel?: () => void;
}

export function BusyOverlay({
  isOpen,
  title,
  message,
  cancelLabel,
  onCancel,
}: BusyOverlayProps) {
  if (!isOpen) return null;

  return (
    <div
      className="busy-overlay"
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={title}
    >
      <div className="busy-card">
        <div className="busy-header">
          <Loader2 size={20} className="spin text-accent" />
          <strong>{title}</strong>
        </div>
        <p className="busy-message">{message}</p>
        <div className="busy-progress-track" aria-hidden="true">
          <div className="busy-progress-bar" />
        </div>
        {onCancel && cancelLabel && (
          <div className="busy-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onCancel}
            >
              {cancelLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
