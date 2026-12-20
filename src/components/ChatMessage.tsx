import { Bot, ChevronDown, ChevronRight, Loader2, User } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import type { AgentAnswer, ChatTurn } from "@/types/agent";
import {
  ErrorCard,
  GenerationStatusCards,
  MediaGallery,
  MediaLoadingPlaceholder,
  PendingInputCards,
} from "./MediaCards";

interface ChatMessageProps {
  turn: ChatTurn;
  onSubmitAnswer: (responseId: string, inputRequestId: string, answer: AgentAnswer) => void;
  onRetry?: () => void;
  onPreviewImage: (url: string, title: string) => void;
  onUseImageForEdit?: (url: string, filename: string) => void;
  isGlobalBusy: boolean;
}

export function ChatMessage({
  turn,
  onSubmitAnswer,
  onRetry,
  onPreviewImage,
  onUseImageForEdit,
  isGlobalBusy,
}: ChatMessageProps) {
  const [showActivities, setShowActivities] = useState(false);

  if (turn.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="flex max-w-[85%] items-start gap-3 sm:max-w-[75%]">
          <div className="space-y-2 rounded-2xl rounded-tr-sm border border-violet-500/25 bg-gradient-to-br from-violet-600/25 to-indigo-600/20 px-4 py-3 text-sm leading-relaxed text-zinc-100 shadow-md">
            {turn.inputImagePreviewUrl && (
              <div className="overflow-hidden rounded-xl border border-white/15 bg-black/30">
                <img
                  src={turn.inputImagePreviewUrl}
                  alt="Uploaded reference for editing"
                  className="max-h-44 w-auto object-cover"
                />
              </div>
            )}
            <p className="whitespace-pre-wrap">{turn.prompt}</p>
            {turn.modelId && (
              <div className="text-[10px] font-mono text-violet-200/80">Model: {turn.modelId}</div>
            )}
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-zinc-800 text-zinc-300">
            <User className="h-4 w-4" />
          </div>
        </div>
      </div>
    );
  }

  const snap = turn.snapshot;
  const operations = snap?.operations ?? [];
  const plans = snap?.plans ?? [];
  const artifacts = snap?.artifacts ?? [];
  const pendingInputs = snap?.pending_inputs ?? [];
  const activities = snap?.activities ?? [];

  const hasRunningMediaOp = operations.some(
    (op) => op.status === "queued" || op.status === "in_progress",
  );
  const hasAnyFiles = artifacts.some((a) => (a.files?.length ?? 0) > 0);
  const isWaitingForInput = snap?.fal.phase === "waiting_for_input";

  return (
    <div className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/15 text-violet-300">
        {turn.isStreaming ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Bot className="h-4 w-4" />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-zinc-200">CreativeFlow Agent</span>
          {turn.isStreaming && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-300">
              <span className="h-1.5 w-1.5 animate-ping rounded-full bg-violet-400" />
              {snap?.fal.phase === "queued"
                ? "Queued"
                : hasRunningMediaOp
                  ? "Generating image"
                  : "Thinking"}
            </span>
          )}
          {!turn.isStreaming && isWaitingForInput && (
            <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300">
              Waiting for your input
            </span>
          )}
          {!turn.isStreaming && snap?.status === "completed" && (
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              Completed
            </span>
          )}
        </div>

        {activities.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowActivities((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 transition hover:text-zinc-200"
            >
              {showActivities ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Agent steps ({activities.length})
            </button>
            {showActivities && (
              <div className="mt-2 space-y-1.5 rounded-xl border border-white/8 bg-zinc-950/60 p-3 text-xs text-zinc-400">
                {activities.map((act) => (
                  <div key={act.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      <span className="mr-1.5 text-[10px] uppercase text-zinc-500">
                        {act.kind}
                      </span>
                      {act.label}
                    </span>
                    <span className="shrink-0 text-[10px] text-zinc-500">
                      {act.duration_ms ? `${(act.duration_ms / 1000).toFixed(1)}s` : act.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {turn.isStreaming && !snap?.output_text && operations.length === 0 && !turn.error && (
          <div className="inline-flex items-center gap-2 rounded-2xl border border-white/8 bg-zinc-900/70 px-4 py-3 text-xs text-zinc-400">
            <span className="flex gap-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400" />
            </span>
            <span>Planning image workflow via fal Agent SDK...</span>
          </div>
        )}

        {snap?.output_text && (
          <div className="prose-chat rounded-2xl border border-white/8 bg-zinc-900/70 px-4 py-3.5 text-sm text-zinc-200">
            <ReactMarkdown>{snap.output_text}</ReactMarkdown>
          </div>
        )}

        {plans.map((plan) => (
          <div
            key={plan.id}
            className="rounded-2xl border border-white/10 bg-zinc-950/75 px-4 py-3 text-xs"
          >
            <div className="font-semibold text-zinc-200">{plan.title ?? "Creative Plan"}</div>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-zinc-300">
              {plan.steps.map((step) => (
                <li key={step.id}>
                  <span className="font-medium text-zinc-200">{step.label}</span>
                  {step.detail && <span className="block text-[11px] text-zinc-400">{step.detail}</span>}
                </li>
              ))}
            </ol>
          </div>
        ))}

        <GenerationStatusCards operations={operations} />

        {hasRunningMediaOp && !hasAnyFiles && (
          <MediaLoadingPlaceholder
            label={
              operations.find((op) => op.status === "in_progress")?.name ??
              "Generating image asset..."
            }
          />
        )}

        <MediaGallery
          artifacts={artifacts}
          onPreviewImage={onPreviewImage}
          onUseImageForEdit={onUseImageForEdit}
        />

        {snap && pendingInputs.length > 0 && (
          <PendingInputCards
            responseId={snap.id}
            pendingInputs={pendingInputs}
            onSubmitAnswer={onSubmitAnswer}
            disabled={isGlobalBusy}
          />
        )}

        {(turn.error || snap?.error) && (
          <ErrorCard error={(turn.error ?? snap?.error)!} onRetry={onRetry} />
        )}
      </div>
    </div>
  );
}
