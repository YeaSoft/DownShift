import { Clock, Film, Subtitles, User } from "lucide-react";
import { strings, t } from "../i18n";
import type { MediaInfo } from "../types";
import { formatDuration } from "../utils/format";

interface SourceHeaderProps {
  media: MediaInfo;
}

export function SourceHeader({ media }: SourceHeaderProps) {
  const s = strings.sourceHeader;
  const author = media.uploader || media.channel || s.unknownUploader;

  return (
    <section className="source-header">
      <div className="source-thumb-wrap">
        {media.thumbnail ? (
          <img
            src={media.thumbnail}
            alt={media.title}
            className="source-thumb"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="source-thumb-placeholder">
            <Film size={24} />
          </div>
        )}
      </div>

      <div className="source-meta">
        <div className="source-title-row">
          <h2 className="source-title" title={media.title}>
            {media.title}
          </h2>
          {media.extractor && <span className="badge badge-muted">{media.extractor}</span>}
        </div>

        <div className="source-details">
          <span className="source-detail-item">
            <User size={14} />
            {author}
          </span>
          <span className="source-detail-item">
            <Clock size={14} />
            {formatDuration(media.duration)}
          </span>
          <span className="source-detail-item">
            <Subtitles size={14} />
            {t(s.subtitleCount, { count: media.subtitles.length })}
          </span>
          {media.has_chapters && (
            <span className="source-detail-item">
              {t(s.chapterCount, { count: media.chapter_count })}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
