import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Paintbrush,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  AgentAnswer,
  AgentArtifact,
  AgentErrorPayload,
  AgentFailure,
  AgentInputRequest,
  AgentOperation,
} from "@/types/agent";

export function buildDownloadUrl(url: string, filename: string): string {
  const params = new URLSearchParams({ url, filename });
  return `/api/media/download?${params.toString()}`;
}

export function GenerationStatusCards({ operations }: { operations: AgentOperation[] }) {
  if (operations.length === 0) return null;

  return (
    <div className="space-y-2">
      {operations.map((op) => {
        const isRunning = op.status === "queued" || op.status === "in_progress";
        const isDone = op.status === "completed";
        const isFailed = op.status === "failed" || op.status === "cancelled";

        const pct =
          op.progress && op.progress.total && op.progress.total > 0
            ? Math.min(100, Math.round((op.progress.completed / op.progress.total) * 100))
            : null;

        return (
          <div
            key={op.id}
            className="rounded-xl border border-white/10 bg-zinc-950/70 px-3.5 py-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                {isRunning && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-violet-400" />}
                {isDone && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                {isFailed && <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />}
                <span className="truncate font-medium text-zinc-200">{op.name || op.kind}</span>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  isRunning
                    ? "bg-violet-500/15 text-violet-300"
                    : isDone
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-rose-500/15 text-rose-300"
                }`}
              >
                {op.status.replace("_", " ")}
              </span>
            </div>

            {op.progress?.message && (
              <p className="mt-1.5 text-[11px] text-zinc-400">{op.progress.message}</p>
            )}

            {isRunning && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                {pct !== null ? (
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                ) : (
                  <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-violet-500/60 via-cyan-400/80 to-violet-500/60" />
                )}
              </div>
            )}

            {op.error && (
              <p className="mt-1.5 text-[11px] text-rose-300">
                {op.error.code}: {op.error.message}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function MediaLoadingPlaceholder({ label }: { label?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/70">
      <div className="skeleton-shimmer flex aspect-video w-full flex-col items-center justify-center gap-2.5 p-6 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30">
          <Sparkles className="h-5 w-5 animate-pulse" />
        </div>
        <p className="text-xs font-medium text-zinc-300">
          {label || "Generating image with fal Agent..."}
        </p>
        <p className="text-[11px] text-zinc-500">
          Live progress updates will appear automatically
        </p>
      </div>
    </div>
  );
}

export function MediaGallery({
  artifacts,
  onPreviewImage,
  onUseImageForEdit,
}: {
  artifacts: AgentArtifact[];
  onPreviewImage: (url: string, title: string) => void;
  onUseImageForEdit?: (url: string, filename: string) => void;
}) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const mediaEntries = artifacts.flatMap((artifact) =>
    (artifact.files ?? []).map((file, idx) => ({
      key: `${artifact.id}-${idx}`,
      artifact,
      file,
    })),
  );

  if (mediaEntries.length === 0) return null;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {mediaEntries.map(({ key, artifact, file }, index) => {
        const mime = file.mime_type?.toLowerCase() ?? "";
        const isImage = artifact.media_type === "image" || mime.startsWith("image/");
        const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
        const filename = `creativeflow-${artifact.id.slice(-8)}-${index + 1}.${ext}`;
        const downloadHref = buildDownloadUrl(file.url, filename);
        const isBroken = Boolean(failedImages[key]);

        if (isImage) {
          return (
            <div
              key={key}
              className="group overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/80 shadow-lg"
            >
              <div className="relative overflow-hidden bg-zinc-900">
                {isBroken ? (
                  <div className="flex aspect-video items-center justify-center px-4 text-center text-xs text-zinc-400">
                    Image preview unavailable (link may have expired). Try Download or regenerate.
                  </div>
                ) : (
                  <>
                    <img
                      src={file.url}
                      alt={`Generated visual ${index + 1}`}
                      loading="lazy"
                      onError={() => setFailedImages((prev) => ({ ...prev, [key]: true }))}
                      className="max-h-96 w-full object-cover transition duration-300 group-hover:scale-[1.01]"
                    />
                    <button
                      type="button"
                      onClick={() => onPreviewImage(file.url, filename)}
                      className="absolute right-2.5 top-2.5 rounded-lg bg-black/60 p-1.5 text-zinc-200 opacity-0 backdrop-blur-md transition hover:bg-black/80 group-hover:opacity-100"
                      title="Expand preview"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <ImageIcon className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Image Result</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {onUseImageForEdit && (
                    <button
                      type="button"
                      onClick={() => onUseImageForEdit(file.url, filename)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20"
                      title="Edit this image with an approved edit model"
                    >
                      <Paintbrush className="h-3 w-3" />
                      Edit
                    </button>
                  )}
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-xs text-zinc-300 transition hover:bg-white/5 hover:text-white"
                    title="Open image in new tab"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={downloadHref}
                    download={filename}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600/90 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-violet-500"
                  >
                    <Download className="h-3 w-3" />
                    Download
                  </a>
                </div>
              </div>
              {file.url_expires_at && (
                <div className="border-t border-white/5 px-3.5 py-1.5 text-[10px] text-zinc-500">
                  Link expires {new Date(file.url_expires_at).toLocaleString()} — download to keep it.
                </div>
              )}
            </div>
          );
        }

        return (
          <div
            key={key}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-zinc-950/80 px-4 py-3 text-xs"
          >
            <div className="truncate text-zinc-300">
              {artifact.kind}: {file.role} ({file.mime_type})
            </div>
            <a
              href={downloadHref}
              download={filename}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600/90 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-violet-500"
            >
              <Download className="h-3 w-3" />
              Download
            </a>
          </div>
        );
      })}
    </div>
  );
}

export function PendingInputCards({
  responseId,
  pendingInputs,
  onSubmitAnswer,
  disabled,
}: {
  responseId: string;
  pendingInputs: AgentInputRequest[];
  onSubmitAnswer: (responseId: string, inputRequestId: string, answer: AgentAnswer) => void;
  disabled: boolean;
}) {
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});

  if (pendingInputs.length === 0) return null;

  return (
    <div className="space-y-3">
      {pendingInputs.map((req) => {
        if (req.kind === "approval") {
          const canApprove = req.accepted_answers.includes("approve");
          const canReject = req.accepted_answers.includes("reject");

          return (
            <div
              key={req.id}
              className="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-4 text-sm"
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                <div className="flex-1">
                  <p className="font-semibold text-cyan-100">Approval Required</p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    {req.prompt || "The agent is ready to run image generation. Approve to continue."}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canApprove && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          onSubmitAnswer(responseId, req.id, {
                            kind: "approval",
                            decision: "approve",
                          })
                        }
                        className="rounded-xl bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-50"
                      >
                        Approve & Generate
                      </button>
                    )}
                    {canReject && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          onSubmitAnswer(responseId, req.id, {
                            kind: "approval",
                            decision: "reject",
                          })
                        }
                        className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        }

        const handleToggleOption = (questionId: string, optionId: string, multiple: boolean) => {
          setSelectedOptions((prev) => {
            const current = prev[questionId] ?? [];
            if (!multiple) {
              return { ...prev, [questionId]: [optionId] };
            }
            const exists = current.includes(optionId);
            return {
              ...prev,
              [questionId]: exists
                ? current.filter((id) => id !== optionId)
                : [...current, optionId],
            };
          });
        };

        const handleSendClarification = () => {
          const answers = req.questions.map((q) => ({
            question_id: q.id,
            selected_option_ids: selectedOptions[q.id] ?? [],
            ...(textAnswers[q.id]?.trim() ? { text: textAnswers[q.id].trim() } : {}),
          }));
          onSubmitAnswer(responseId, req.id, { kind: "answers", answers });
        };

        return (
          <div
            key={req.id}
            className="rounded-2xl border border-violet-500/30 bg-violet-950/20 p-4 text-sm"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
              Agent Question
            </p>
            {req.prompt && <p className="mt-1 text-xs text-zinc-300">{req.prompt}</p>}

            <div className="mt-3 space-y-4">
              {req.questions.map((q) => {
                const currentSelected = selectedOptions[q.id] ?? [];
                return (
                  <div key={q.id} className="space-y-2">
                    <p className="text-xs font-medium text-zinc-100">{q.text}</p>
                    {q.options.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt) => {
                          const active = currentSelected.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => handleToggleOption(q.id, opt.id, q.multiple)}
                              className={`rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                                active
                                  ? "border-violet-400 bg-violet-500/25 text-white"
                                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/20 hover:bg-white/[0.08]"
                              }`}
                            >
                              <div className="font-medium">{opt.label}</div>
                              {opt.description && (
                                <div className="text-[11px] text-zinc-400">{opt.description}</div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {q.allow_text && (
                      <input
                        type="text"
                        disabled={disabled}
                        value={textAnswers[q.id] ?? ""}
                        onChange={(e) =>
                          setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Or type your preference..."
                        className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4">
              <button
                type="button"
                disabled={disabled}
                onClick={handleSendClarification}
                className="rounded-xl bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                Continue with selection
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ErrorCard({
  error,
  onRetry,
}: {
  error: AgentErrorPayload | AgentFailure;
  onRetry?: () => void;
}) {
  const missingCreds = "missingCredentials" in error && error.missingCredentials;
  const lowCredits = "insufficientCredits" in error && error.insufficientCredits;

  return (
    <div className="rounded-2xl border border-rose-500/30 bg-rose-950/25 p-4 text-xs text-rose-100">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
        <div className="flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-rose-200">
              {lowCredits ? "Insufficient Credits" : "Generation Error"}
            </span>
            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
              {error.code}
            </span>
          </div>
          <p className="leading-relaxed text-rose-100/90">{error.message}</p>
          {missingCreds && (
            <p className="rounded-lg bg-black/30 px-2.5 py-2 font-mono text-[11px] text-amber-200">
              Add FAL_KEY=your_agent_key to creativeflow-ai/.env.local and restart the server.
            </p>
          )}
          {onRetry && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 font-medium text-rose-100 transition hover:bg-rose-500/25"
              >
                <RefreshCw className="h-3 w-3" />
                Retry request
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
