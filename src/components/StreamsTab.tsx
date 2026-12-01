import { Layers } from "lucide-react";
import { strings, t } from "../i18n";
import type { CommandPreview, JobConfig, MediaInfo, StreamFormat } from "../types";
import { formatBytes } from "../utils/format";
import {
  friendlyCodecLabel,
  sortAudioFormats,
  sortVideoFormats,
} from "../utils/streamSelector";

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
  const s = strings.streamsTab;

  const videoStreams = sortVideoFormats(
    media.formats.filter((f) => f.kind === "video_only")
  );
  const audioStreams = sortAudioFormats(
    media.formats.filter((f) => f.kind === "audio_only")
  );
  const combinedStreams = sortVideoFormats(
    media.formats.filter((f) => f.kind === "combined")
  );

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
        <div className="empty-table">{t(s.emptyTable, { title: title.toLowerCase() })}</div>
      ) : (
        <div className="table-wrap">
          <table className="stream-table">
            <thead>
              <tr>
                <th style={{ width: 36 }}></th>
                <th>{s.colId}</th>
                <th>{s.colContainer}</th>
                <th>{s.colResolution}</th>
                <th>{s.colCodecs}</th>
                <th>{s.colLang}</th>
                <th>{s.colBitrate}</th>
                <th>{s.colSize}</th>
                <th>{s.colNote}</th>
              </tr>
            </thead>
            <tbody>
              {streams.map((f) => {
                const checked = isChecked(f.format_id);
                const size = f.filesize ?? f.filesize_approx;
                const fpsText = f.fps ? ` @ ${Math.round(f.fps)}fps` : "";
                const resText = f.resolution ? `${f.resolution}${fpsText}` : "—";
                const rawCodecs = [f.vcodec, f.acodec].filter(Boolean).join(" / ");
                const codecs =
                  [f.vcodec, f.acodec]
                    .filter(Boolean)
                    .map((c) => friendlyCodecLabel(c))
                    .join(" / ") || "—";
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
                    <td className="mono" title={rawCodecs || undefined}>
                      {codecs}
                    </td>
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
      {/* Stream Tables */}
      {renderStreamTable(
        s.videoTitle,
        s.videoSubtitle,
        videoStreams,
        (id) => config.selected_video_id === id,
        handleToggleVideo
      )}

      {renderStreamTable(
        s.audioTitle,
        s.audioSubtitle,
        audioStreams,
        (id) => config.selected_audio_ids.includes(id),
        handleToggleAudio,
        config.selected_audio_ids.length > 1
          ? t(s.multiAudioBadge, { count: config.selected_audio_ids.length })
          : undefined
      )}

      {renderStreamTable(
        s.combinedTitle,
        s.combinedSubtitle,
        combinedStreams,
        (id) => config.selected_combined_id === id,
        handleToggleCombined
      )}

      {/* Compact Command Preview */}
      <section className="command-strip">
        <div className="command-strip-label">
          <Layers size={14} />
          <span>{s.argsLabel}</span>
        </div>
        <code className="command-strip-code">
          {commandPreview?.formatted ?? "yt-dlp ..."}
        </code>
      </section>
    </div>
  );
}
