import { FolderOpen, Layers } from "lucide-react";
import { pickDirectory } from "../api";
import type { CommandPreview, JobConfig, MediaInfo, StreamFormat } from "../types";
import { formatBytes } from "../utils/format";

interface StreamsTabProps {
  media: MediaInfo;
  config: JobConfig;
  commandPreview: CommandPreview | null;
  onChange: (updater: (prev: JobConfig) => JobConfig) => void;
}

export function StreamsTab({
  media,
  config,
  commandPreview,
  onChange,
}: StreamsTabProps) {
  const videoStreams = media.formats.filter((f) => f.kind === "video_only");
  const audioStreams = media.formats.filter((f) => f.kind === "audio_only");
  const combinedStreams = media.formats.filter((f) => f.kind === "combined");

  const handleToggleVideo = (formatId: string) => {
    onChange((prev) => ({
      ...prev,
      selected_combined_id: null,
      selected_video_id: prev.selected_video_id === formatId ? null : formatId,
    }));
  };

  const handleToggleAudio = (formatId: string) => {
    onChange((prev) => {
      const exists = prev.selected_audio_ids.includes(formatId);
      const nextAudios = exists
        ? prev.selected_audio_ids.filter((id) => id !== formatId)
        : [...prev.selected_audio_ids, formatId];
      return {
        ...prev,
        selected_combined_id: null,
        selected_audio_ids: nextAudios,
      };
    });
  };

  const handleToggleCombined = (formatId: string) => {
    onChange((prev) => {
      const selecting = prev.selected_combined_id !== formatId;
      return {
        ...prev,
        selected_combined_id: selecting ? formatId : null,
        selected_video_id: selecting ? null : prev.selected_video_id,
        selected_audio_ids: selecting ? [] : prev.selected_audio_ids,
      };
    });
  };

  const handleChooseDir = async () => {
    const selected = await pickDirectory(config.output_dir || undefined);
    if (selected) {
      onChange((prev) => ({ ...prev, output_dir: selected }));
    }
  };

  const formatBitrate = (f: StreamFormat) => {
    const rate = f.tbr ?? f.vbr ?? f.abr;
    return rate ? `${Math.round(rate)} kbps` : "—";
  };

  const renderStreamTable = (
    title: string,
    subtitle: string,
    streams: StreamFormat[],
    isChecked: (id: string) => boolean,
    onToggle: (id: string) => void,
    badge?: string
  ) => (
    <div className="stream-group">
      <div className="stream-group-header">
        <div>
          <h3>{title}</h3>
          <span className="hint-text">{subtitle}</span>
        </div>
        {badge && <span className="badge badge-ok">{badge}</span>}
      </div>

      {streams.length === 0 ? (
        <div className="empty-table">No {title.toLowerCase()} reported.</div>
      ) : (
        <div className="table-wrap">
          <table className="stream-table">
            <thead>
              <tr>
                <th style={{ width: 36 }}></th>
                <th>ID</th>
                <th>Container</th>
                <th>Resolution / FPS</th>
                <th>Codecs</th>
                <th>Lang</th>
                <th>Bitrate</th>
                <th>Size</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {streams.map((f) => {
                const checked = isChecked(f.format_id);
                const size = f.filesize ?? f.filesize_approx;
                const fpsText = f.fps ? ` @ ${Math.round(f.fps)}fps` : "";
                const resText = f.resolution ? `${f.resolution}${fpsText}` : "—";
                const codecs = [f.vcodec, f.acodec].filter(Boolean).join(" / ") || "—";
                return (
                  <tr
                    key={f.format_id}
                    className={checked ? "row-selected" : ""}
                    onClick={() => onToggle(f.format_id)}
                  >
                    <td>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggle(f.format_id)}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </td>
                    <td className="mono">{f.format_id}</td>
                    <td>{f.ext}</td>
                    <td>{resText}</td>
                    <td className="mono">{codecs}</td>
                    <td>{f.language ?? "—"}</td>
                    <td>{formatBitrate(f)}</td>
                    <td>{formatBytes(size)}</td>
                    <td className="hint-text">{f.format_note ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <div className="streams-tab">
      {/* Destination Folder & Filename */}
      <section className="destination-panel">
        <div className="field-group">
          <label className="field-label" htmlFor="dest-filename">
            Destination Filename (extension added automatically)
          </label>
          <input
            id="dest-filename"
            type="text"
            className="text-input"
            value={config.filename}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, filename: e.target.value }))
            }
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="dest-folder">
            Output Folder
          </label>
          <div className="path-row">
            <input
              id="dest-folder"
              type="text"
              className="text-input"
              value={config.output_dir}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, output_dir: e.target.value }))
              }
            />
            <button type="button" className="btn btn-secondary" onClick={handleChooseDir}>
              <FolderOpen size={15} />
              Browse
            </button>
          </div>
        </div>
      </section>

      {/* Stream Tables */}
      {renderStreamTable(
        "Video Streams",
        "Select 1 video stream to pair with one or more audio streams",
        videoStreams,
        (id) => config.selected_video_id === id,
        handleToggleVideo
      )}

      {renderStreamTable(
        "Audio Streams",
        "Select 1 or more audio tracks (e.g., multiple languages)",
        audioStreams,
        (id) => config.selected_audio_ids.includes(id),
        handleToggleAudio,
        config.selected_audio_ids.length > 1
          ? `Multi-audio (${config.selected_audio_ids.length} tracks)`
          : undefined
      )}

      {renderStreamTable(
        "Combined Streams (Video + Audio)",
        "Or select a single pre-muxed stream",
        combinedStreams,
        (id) => config.selected_combined_id === id,
        handleToggleCombined
      )}

      {/* Compact Command Preview */}
      <section className="command-strip">
        <div className="command-strip-label">
          <Layers size={14} />
          <span>yt-dlp args:</span>
        </div>
        <code className="command-strip-code">
          {commandPreview?.formatted ?? "yt-dlp ..."}
        </code>
      </section>
    </div>
  );
}
