import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  FolderOpen,
  GripVertical,
  Pause,
  Pencil,
  Play,
  PlayCircle,
  RotateCcw,
  Square,
  Trash2,
} from "lucide-react";
import {
  clearAllJobs,
  clearCompletedJobs,
  editQueueJob,
  getQueueSnapshot,
  getSettings,
  moveQueueJob,
  openFileWithDefaultApp,
  pauseQueue,
  removeQueueJob,
  reorderQueueJob,
  retryQueueJob,
  revealInFileManager,
  startQueue,
  stopCurrentJob,
} from "../api";
import { strings, t } from "../i18n";
import type {
  JobLogEvent,
  JobProgressEvent,
  QueueJob,
  QueueSnapshot,
} from "../types";
import { summarizeYtDlpError } from "../utils/errorSummary";
import { applyTheme } from "../utils/theme";

type DetailTab = "command" | "logs";

export function QueueWindow() {
  const [snapshot, setSnapshot] = useState<QueueSnapshot>({
    jobs: [],
    paused: false,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("command");
  const [copied, setCopied] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const draggedIdRef = useRef<string | null>(null);
  const dragOverIdRef = useRef<string | null>(null);
  const logEndRef = useRef<HTMLDivElement>(null);
  const s = strings.queueWindow;

  useEffect(() => {
    if (!draggedId) return;

    const handlePointerMove = (e: PointerEvent) => {
      setDragPos({ x: e.clientX, y: e.clientY });
      const el = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>("[data-queue-job-id]");
      const targetId = el?.dataset.queueJobId ?? null;
      const targetPending = el?.dataset.queuePending === "true";

      if (targetId && targetPending) {
        dragOverIdRef.current = targetId;
        setDragOverId(targetId);
      } else {
        dragOverIdRef.current = null;
        setDragOverId(null);
      }
    };

    const handlePointerUp = () => {
      const source = draggedIdRef.current;
      const target = dragOverIdRef.current;
      draggedIdRef.current = null;
      dragOverIdRef.current = null;
      setDraggedId(null);
      setDragOverId(null);
      setDragPos(null);

      if (source && target && source !== target) {
        void reorderQueueJob(source, target);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [draggedId]);

  useEffect(() => {
    getSettings()
      .then((s) => applyTheme(s.theme))
      .catch(() => {});

    getQueueSnapshot()
      .then((snap) => {
        setSnapshot(snap);
        if (snap.jobs.length > 0) {
          setSelectedId((prev) => prev ?? snap.jobs[0].id);
        }
      })
      .catch(() => {});

    const unlistenUpdated = listen<QueueSnapshot>("queue:updated", (ev) => {
      setSnapshot(ev.payload);
      setSelectedId((prev) => {
        if (prev && ev.payload.jobs.some((j) => j.id === prev)) return prev;
        return ev.payload.jobs[0]?.id ?? null;
      });
    });

    const unlistenProgress = listen<JobProgressEvent>(
      "queue:job-progress",
      (ev) => {
        setSnapshot((prev) => ({
          ...prev,
          jobs: prev.jobs.map((j) =>
            j.id === ev.payload.id
              ? {
                  ...j,
                  progress_percent: ev.payload.progress_percent,
                  speed: ev.payload.speed,
                  eta: ev.payload.eta,
                  phase: ev.payload.phase,
                }
              : j
          ),
        }));
      }
    );

    const unlistenLog = listen<JobLogEvent>("queue:job-log", (ev) => {
      setSnapshot((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) =>
          j.id === ev.payload.id
            ? { ...j, logs: [...j.logs.slice(-1999), ev.payload.line] }
            : j
        ),
      }));
    });

    return () => {
      void unlistenUpdated.then((u) => u());
      void unlistenProgress.then((u) => u());
      void unlistenLog.then((u) => u());
    };
  }, []);

  const selectedJob: QueueJob | null =
    snapshot.jobs.find((j) => j.id === selectedId) ?? snapshot.jobs[0] ?? null;
  const draggedJob: QueueJob | null = draggedId
    ? snapshot.jobs.find((j) => j.id === draggedId) ?? null
    : null;

  useEffect(() => {
    if (detailTab === "logs") {
      logEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [detailTab, selectedJob?.logs.length]);

  const hasRunning = snapshot.jobs.some((j) => j.status === "running");

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="app-shell">
      <header className="toolbar">
        <div className="toolbar-group">
          {snapshot.paused ? (
            <button
              className="toolbar-btn toolbar-btn-primary"
              disabled={!snapshot.jobs.some((j) => j.status === "pending")}
              onClick={() => void startQueue()}
            >
              <Play size={16} />
              <span>{s.startQueue}</span>
            </button>
          ) : (
            <button className="toolbar-btn" onClick={() => void pauseQueue()}>
              <Pause size={16} />
              <span>{s.pauseQueue}</span>
            </button>
          )}

          <button
            className="toolbar-btn"
            disabled={!hasRunning}
            onClick={() => void stopCurrentJob()}
          >
            <Square size={16} />
            <span>{s.stop}</span>
          </button>

          <span className={`badge ${snapshot.paused ? "badge-muted" : "badge-ok"}`}>
            {snapshot.paused ? s.notRunning : s.running}
          </span>
        </div>

        <div className="toolbar-group">
          <button
            className="toolbar-btn"
            onClick={() => void clearCompletedJobs()}
            disabled={
              !snapshot.jobs.some((j) =>
                ["completed", "failed", "cancelled"].includes(j.status)
              )
            }
          >
            <Trash2 size={16} />
            <span>{s.clearFinished}</span>
          </button>

          <button
            className="toolbar-btn"
            onClick={() => void clearAllJobs()}
            disabled={!snapshot.jobs.some((j) => j.status !== "running")}
          >
            <Trash2 size={16} />
            <span>{s.clearAll}</span>
          </button>
        </div>
      </header>

      <div className="queue-layout">
        <div className="queue-list-pane">
          {snapshot.jobs.length === 0 ? (
            <div className="empty-table">{s.empty}</div>
          ) : (
            snapshot.jobs.map((job) => {
              const isSelected = selectedJob?.id === job.id;
              const isPending = job.status === "pending";
              const isRunning = job.status === "running";
              const isDragging = draggedId === job.id;
              const isDragTarget = dragOverId === job.id && draggedId !== job.id;

              const actionButtons = (
                <div
                  className="queue-item-actions"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isPending && (
                    <>
                      <button
                        className="icon-btn"
                        title={s.moveUp}
                        onClick={() => void moveQueueJob(job.id, -1)}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        className="icon-btn"
                        title={s.moveDown}
                        onClick={() => void moveQueueJob(job.id, 1)}
                      >
                        <ArrowDown size={14} />
                      </button>
                    </>
                  )}

                  {(job.status === "failed" || job.status === "cancelled") && (
                    <button
                      className="icon-btn"
                      title={s.retry}
                      onClick={() => void retryQueueJob(job.id)}
                    >
                      <RotateCcw size={14} />
                    </button>
                  )}

                  {job.status === "completed" && (
                    <>
                      <button
                        className="icon-btn"
                        title={s.openFile}
                        onClick={() =>
                          void openFileWithDefaultApp(
                            job.final_file_path ?? job.output_path
                          )
                        }
                      >
                        <PlayCircle size={14} />
                      </button>
                      <button
                        className="icon-btn"
                        title={s.reveal}
                        onClick={() =>
                          void revealInFileManager(
                            job.final_file_path ?? job.output_path
                          )
                        }
                      >
                        <FolderOpen size={14} />
                      </button>
                    </>
                  )}

                  {!isRunning && (
                    <>
                      <button
                        className="icon-btn"
                        title={s.editInMain}
                        onClick={() => void editQueueJob(job.id)}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        className="icon-btn"
                        title={s.remove}
                        onClick={() => void removeQueueJob(job.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              );

              return (
                <div
                  key={job.id}
                  data-queue-job-id={job.id}
                  data-queue-pending={isPending ? "true" : "false"}
                  className={`queue-item queue-item-row ${
                    isRunning ? "queue-item-active" : "queue-item-compact"
                  } ${isSelected ? "selected" : ""} ${
                    isDragging ? "dragging" : ""
                  } ${isDragTarget ? "drag-target" : ""}`}
                  onClick={() => setSelectedId(job.id)}
                >
                  <div
                    className={`queue-grip ${isPending ? "draggable" : "disabled"}`}
                    title={isPending ? s.dragToReorder : s.onlyPendingReorder}
                    onPointerDown={(e) => {
                      if (!isPending || e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      draggedIdRef.current = job.id;
                      dragOverIdRef.current = job.id;
                      setDraggedId(job.id);
                      setDragOverId(job.id);
                      setDragPos({ x: e.clientX, y: e.clientY });
                    }}
                  >
                    <GripVertical size={15} />
                  </div>

                  {isRunning ? (
                    <div className="queue-item-body">
                      <div className="queue-item-top">
                        <strong className="queue-item-title" title={job.title}>
                          {job.title}
                        </strong>
                        <span className={`badge status-badge-${job.status}`}>
                          {job.status}
                        </span>
                      </div>

                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: `${job.progress_percent}%` }}
                        />
                      </div>

                      <div className="queue-item-meta">
                        <span>
                          {job.phase ?? "Running"} • {job.progress_percent.toFixed(1)}%
                          {job.speed ? ` • ${job.speed}` : ""}
                          {job.eta ? ` • ETA ${job.eta}` : ""}
                        </span>
                        {actionButtons}
                      </div>
                    </div>
                  ) : (
                    <div className="queue-item-compact-row">
                      <span className="queue-item-title" title={job.title}>
                        {job.title}
                      </span>
                      <span
                        className={`badge status-badge-${job.status}`}
                        title={job.error_message ?? undefined}
                      >
                        {job.status}
                      </span>
                      {actionButtons}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="queue-detail-pane">
          <div className="tabs-bar">
            <button
              className={`tab-btn ${detailTab === "command" ? "active" : ""}`}
              onClick={() => setDetailTab("command")}
            >
              {s.tabCommand}
            </button>
            <button
              className={`tab-btn ${detailTab === "logs" ? "active" : ""}`}
              onClick={() => setDetailTab("logs")}
            >
              {t(s.tabLogs, { count: selectedJob?.logs.length ?? 0 })}
            </button>
          </div>

          <div className="queue-detail-body">
            {selectedJob?.error_message && (() => {
              const summary = summarizeYtDlpError(
                selectedJob.error_message,
                selectedJob.logs
              );
              return (
                <div className="alert-error" style={{ marginBottom: 10, flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
                  {summary ? (
                    <>
                      <strong>{summary.title}</strong>
                      <span>{summary.hint}</span>
                      <span className="hint-text">({selectedJob.error_message})</span>
                    </>
                  ) : (
                    <span>{selectedJob.error_message}</span>
                  )}
                </div>
              );
            })()}
            {!selectedJob ? (
              <p className="hint-text">{s.selectJobPrompt}</p>
            ) : detailTab === "command" ? (
              <div className="tab-grid">
                <div className="section-header">
                  <strong>{s.resolvedCommandHeading}</strong>
                  <button
                    className="btn btn-secondary"
                    onClick={() => void handleCopyCommand(selectedJob.resolved_command)}
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? s.copied : s.copy}
                  </button>
                </div>
                <pre className="command-preview-box">
                  {selectedJob.resolved_command}
                </pre>
              </div>
            ) : (
              <pre className="activity-log-box">
                {selectedJob.logs.length === 0
                  ? s.noLogsYet
                  : selectedJob.logs.join("\n")}
                <div ref={logEndRef} />
              </pre>
            )}
          </div>
        </div>
      </div>

      {draggedJob && dragPos && (
        <div
          className="queue-drag-ghost"
          style={{
            left: dragPos.x + 14,
            top: dragPos.y - 18,
          }}
        >
          <GripVertical size={15} />
          <strong className="queue-drag-ghost-title">{draggedJob.title}</strong>
          <span className={`badge status-badge-${draggedJob.status}`}>
            {draggedJob.status}
          </span>
        </div>
      )}
    </div>
  );
}
