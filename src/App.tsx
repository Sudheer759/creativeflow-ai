import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Download, Menu, MessageSquarePlus, Sparkles, Trash2, X } from "lucide-react";
import { ChatMessage } from "@/components/ChatMessage";
import { buildDownloadUrl } from "@/components/MediaCards";
import { PromptComposer } from "@/components/PromptComposer";
import { Sidebar } from "@/components/Sidebar";
import { WelcomeScreen } from "@/components/WelcomeScreen";
import { streamAgentEndpoint } from "@/lib/sse";
import {
  IMAGE_EDIT_MODELS,
  TEXT_TO_IMAGE_MODELS,
  type AgentAnswer,
  type AgentErrorPayload,
  type AgentSnapshot,
  type ApprovedModelId,
  type AspectRatioOption,
  type ChatTurn,
  type ConversationThread,
  type HealthStatus,
  type UploadedImageAttachment,
} from "@/types/agent";

function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createEmptyThread(): ConversationThread {
  return {
    id: createId("thread"),
    title: "New conversation",
    falConversationId: null,
    previousResponseId: null,
    turns: [],
    updatedAt: Date.now(),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

const DEFAULT_GEN_MODEL: ApprovedModelId = TEXT_TO_IMAGE_MODELS[0].id;
const DEFAULT_EDIT_MODEL: ApprovedModelId = IMAGE_EDIT_MODELS[0].id;

export function App() {
  const [{ threads, activeThreadId }, setThreadState] = useState<{
    threads: ConversationThread[];
    activeThreadId: string;
  }>(() => {
    const first = createEmptyThread();
    return { threads: [first], activeThreadId: first.id };
  });
  const [promptInput, setPromptInput] = useState("");
  const [selectedModel, setSelectedModel] = useState<ApprovedModelId>(DEFAULT_GEN_MODEL);
  const [attachment, setAttachment] = useState<UploadedImageAttachment | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>("auto");
  const [reviewBeforeGenerating, setReviewBeforeGenerating] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeResponseIdRef = useRef<string | null>(null);

  const resolvedThreadId = activeThreadId || threads[0]?.id || "";
  const activeThread = useMemo(
    () => threads.find((t) => t.id === resolvedThreadId) ?? threads[0],
    [threads, resolvedThreadId],
  );
  const turns = useMemo(() => activeThread?.turns ?? [], [activeThread]);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: HealthStatus) => {
        if (active) setIsConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (active) setIsConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    if (!showScrollButton) {
      scrollToBottom("smooth");
    }
  }, [turns, showScrollButton, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollButton(distanceFromBottom > 140);
  };

  const updateThreadById = useCallback(
    (threadId: string, updater: (thread: ConversationThread) => ConversationThread) => {
      setThreadState((prev) => ({
        ...prev,
        threads: prev.threads.map((t) => (t.id === threadId ? updater(t) : t)),
      }));
    },
    [],
  );

  const handleNewConversation = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    activeResponseIdRef.current = null;
    setIsLoading(false);
    setPromptInput("");
    setAttachment(null);
    setUploadError(null);
    setSelectedModel(DEFAULT_GEN_MODEL);
    setShowScrollButton(false);

    if (activeThread && activeThread.turns.length === 0) {
      return;
    }

    const next = createEmptyThread();
    setThreadState((prev) => ({
      threads: [next, ...prev.threads],
      activeThreadId: next.id,
    }));
  }, [activeThread]);

  const handleClearConversation = useCallback(() => {
    if (!activeThread) return;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    activeResponseIdRef.current = null;
    setIsLoading(false);
    setPromptInput("");
    setAttachment(null);
    setUploadError(null);
    setSelectedModel(DEFAULT_GEN_MODEL);
    setShowScrollButton(false);

    updateThreadById(activeThread.id, (t) => ({
      ...t,
      title: "New conversation",
      falConversationId: null,
      previousResponseId: null,
      turns: [],
      updatedAt: Date.now(),
    }));
  }, [activeThread, updateThreadById]);

  const handleSelectThread = useCallback((threadId: string) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    activeResponseIdRef.current = null;
    setIsLoading(false);
    setThreadState((prev) => ({ ...prev, activeThreadId: threadId }));
    setShowScrollButton(false);
  }, []);

  const handleStop = useCallback(async () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsLoading(false);

    const activeRespId = activeResponseIdRef.current;
    if (activeRespId) {
      try {
        await fetch("/api/agent/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ responseId: activeRespId }),
        });
      } catch {
        // Best-effort cancellation
      }
    }

    if (activeThread) {
      updateThreadById(activeThread.id, (thread) => ({
        ...thread,
        turns: thread.turns.map((t) => (t.isStreaming ? { ...t, isStreaming: false } : t)),
      }));
    }
  }, [activeThread, updateThreadById]);

  const handleSelectImageFile = useCallback(
    async (file: File) => {
      setUploadError(null);
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        setUploadError("Please upload a PNG, JPEG, or WebP image.");
        return;
      }
      // Vercel rejects request bodies over 4.5 MB, and the image is sent as
      // base64 (about 33% larger), so keep uploads at 3 MB or smaller.
      if (file.size > 3 * 1024 * 1024) {
        setUploadError("Uploaded image must be 3 MB or smaller.");
        return;
      }

      setIsUploadingImage(true);
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const res = await fetch("/api/media/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dataUrl, filename: file.name }),
        });

        const payload = (await res.json()) as {
          imageUrl?: string;
          mimeType?: string;
          error?: AgentErrorPayload;
        };

        if (!res.ok || !payload.imageUrl) {
          setUploadError(payload.error?.message ?? "Failed to upload image.");
          return;
        }

        setAttachment({
          imageUrl: payload.imageUrl,
          previewUrl: dataUrl,
          filename: file.name,
          mimeType: payload.mimeType ?? file.type,
        });

        if (!IMAGE_EDIT_MODELS.some((m) => m.id === selectedModel)) {
          setSelectedModel(DEFAULT_EDIT_MODEL);
        }
      } catch {
        setUploadError("Network error while uploading image.");
      } finally {
        setIsUploadingImage(false);
      }
    },
    [selectedModel],
  );

  const handleRemoveAttachment = useCallback(() => {
    setAttachment(null);
    setUploadError(null);
    if (!TEXT_TO_IMAGE_MODELS.some((m) => m.id === selectedModel)) {
      setSelectedModel(DEFAULT_GEN_MODEL);
    }
  }, [selectedModel]);

  const handleUseImageForEdit = useCallback((url: string, filename: string) => {
    setAttachment({
      imageUrl: url,
      previewUrl: url,
      filename,
      mimeType: "image/png",
    });
    setUploadError(null);
    setSelectedModel(DEFAULT_EDIT_MODEL);
  }, []);

  const runPrompt = useCallback(
    async (rawPrompt: string) => {
      const trimmed = rawPrompt.trim();
      if (!trimmed || isLoading || !activeThread) return;

      const currentAttachment = attachment;
      const modelToUse: ApprovedModelId = currentAttachment
        ? IMAGE_EDIT_MODELS.some((m) => m.id === selectedModel)
          ? selectedModel
          : DEFAULT_EDIT_MODEL
        : TEXT_TO_IMAGE_MODELS.some((m) => m.id === selectedModel)
          ? selectedModel
          : DEFAULT_GEN_MODEL;

      const threadId = activeThread.id;
      const userTurn: ChatTurn = {
        id: createId("user"),
        role: "user",
        prompt: trimmed,
        modelId: modelToUse,
        inputImagePreviewUrl: currentAttachment?.previewUrl,
        createdAt: Date.now(),
      };

      const assistantTurnId = createId("assistant");
      const assistantTurn: ChatTurn = {
        id: assistantTurnId,
        role: "assistant",
        isStreaming: true,
        createdAt: Date.now(),
      };

      const nextTitle =
        activeThread.turns.length === 0
          ? trimmed.slice(0, 36) + (trimmed.length > 36 ? "…" : "")
          : activeThread.title;

      updateThreadById(threadId, (t) => ({
        ...t,
        title: nextTitle,
        turns: [...t.turns, userTurn, assistantTurn],
        updatedAt: Date.now(),
      }));

      setPromptInput("");
      setAttachment(null);
      setUploadError(null);
      if (currentAttachment) {
        setSelectedModel(DEFAULT_GEN_MODEL);
      }
      setIsLoading(true);
      setShowScrollButton(false);

      const controller = new AbortController();
      abortControllerRef.current = controller;
      activeResponseIdRef.current = null;

      const updateAssistant = (updater: (turn: ChatTurn) => ChatTurn) => {
        updateThreadById(threadId, (t) => ({
          ...t,
          turns: t.turns.map((turn) => (turn.id === assistantTurnId ? updater(turn) : turn)),
          updatedAt: Date.now(),
        }));
      };

      await streamAgentEndpoint(
        "/api/agent/run",
        {
          prompt: trimmed,
          model: modelToUse,
          ...(currentAttachment ? { inputImageUrl: currentAttachment.imageUrl } : {}),
          ...(activeThread.falConversationId
            ? { conversationId: activeThread.falConversationId }
            : activeThread.previousResponseId
              ? { previousResponseId: activeThread.previousResponseId }
              : {}),
          aspectRatio,
          reviewBeforeGenerating,
        },
        {
          onSnapshot: (snapshot: AgentSnapshot) => {
            activeResponseIdRef.current = snapshot.id;
            updateThreadById(threadId, (t) => ({
              ...t,
              falConversationId: snapshot.fal.conversation_id || t.falConversationId,
              previousResponseId: snapshot.id,
            }));
            updateAssistant((t) => ({
              ...t,
              snapshot,
              error: undefined,
              isStreaming: true,
            }));
          },
          onDone: (snapshot: AgentSnapshot) => {
            activeResponseIdRef.current = null;
            updateThreadById(threadId, (t) => ({
              ...t,
              falConversationId: snapshot.fal.conversation_id || t.falConversationId,
              previousResponseId: snapshot.id,
            }));
            updateAssistant((t) => ({
              ...t,
              snapshot,
              isStreaming: false,
            }));
            setIsLoading(false);
          },
          onError: (error: AgentErrorPayload) => {
            activeResponseIdRef.current = null;
            updateAssistant((t) => ({
              ...t,
              error,
              isStreaming: false,
            }));
            setIsLoading(false);
          },
        },
        controller.signal,
      );

      setIsLoading(false);
    },
    [
      activeThread,
      aspectRatio,
      attachment,
      isLoading,
      reviewBeforeGenerating,
      selectedModel,
      updateThreadById,
    ],
  );

  const handleSubmitAnswer = useCallback(
    async (responseId: string, inputRequestId: string, answer: AgentAnswer) => {
      if (isLoading || !activeThread) return;
      setIsLoading(true);

      const threadId = activeThread.id;
      const targetTurn = [...activeThread.turns]
        .reverse()
        .find((t) => t.role === "assistant" && t.snapshot?.id === responseId);
      const targetTurnId = targetTurn?.id;

      const controller = new AbortController();
      abortControllerRef.current = controller;
      activeResponseIdRef.current = responseId;

      const updateTurn = (updater: (turn: ChatTurn) => ChatTurn) => {
        if (!targetTurnId) return;
        updateThreadById(threadId, (t) => ({
          ...t,
          turns: t.turns.map((turn) => (turn.id === targetTurnId ? updater(turn) : turn)),
          updatedAt: Date.now(),
        }));
      };

      updateTurn((t) => ({ ...t, isStreaming: true, error: undefined }));

      await streamAgentEndpoint(
        "/api/agent/answer",
        { responseId, inputRequestId, answer },
        {
          onSnapshot: (snapshot: AgentSnapshot) => {
            updateThreadById(threadId, (t) => ({
              ...t,
              previousResponseId: snapshot.id,
            }));
            updateTurn((t) => ({
              ...t,
              snapshot,
              error: undefined,
              isStreaming: true,
            }));
          },
          onDone: (snapshot: AgentSnapshot) => {
            activeResponseIdRef.current = null;
            updateThreadById(threadId, (t) => ({
              ...t,
              previousResponseId: snapshot.id,
            }));
            updateTurn((t) => ({
              ...t,
              snapshot,
              isStreaming: false,
            }));
            setIsLoading(false);
          },
          onError: (error: AgentErrorPayload) => {
            activeResponseIdRef.current = null;
            updateTurn((t) => ({
              ...t,
              error,
              isStreaming: false,
            }));
            setIsLoading(false);
          },
        },
        controller.signal,
      );

      setIsLoading(false);
    },
    [activeThread, isLoading, updateThreadById],
  );

  const handleRetryForTurn = useCallback(
    (assistantIndex: number) => {
      const prevUserTurn = [...turns.slice(0, assistantIndex)]
        .reverse()
        .find((t) => t.role === "user" && t.prompt);
      if (prevUserTurn?.prompt) {
        void runPrompt(prevUserTurn.prompt);
      }
    },
    [runPrompt, turns],
  );

  const hasConversation = turns.length > 0;

  return (
    <div className="studio-bg flex h-dvh w-full overflow-hidden text-zinc-100">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        threads={threads}
        activeThreadId={resolvedThreadId}
        onSelectThread={handleSelectThread}
        onNewConversation={handleNewConversation}
        onClearConversation={handleClearConversation}
        isConfigured={isConfigured}
      />

      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/8 bg-[#09090b]/75 px-4 backdrop-blur-xl">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <span className="text-sm font-bold text-white">CreativeFlow AI</span>
            </div>
            <span className="hidden text-xs font-medium text-zinc-400 lg:inline">
              {hasConversation ? activeThread.title : "CreativeFlow AI · Turn your imagination into reality."}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {hasConversation && (
              <>
                <button
                  type="button"
                  onClick={handleClearConversation}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Clear conversation</span>
                </button>
                <button
                  type="button"
                  onClick={handleNewConversation}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600/90 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">New chat</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative flex flex-1 flex-col overflow-y-auto"
        >
          {!hasConversation ? (
            <WelcomeScreen
              promptValue={promptInput}
              onPromptChange={setPromptInput}
              onSubmitPrompt={(p) => void runPrompt(p)}
              onStartNewConversation={handleNewConversation}
              isLoading={isLoading}
              selectedModel={selectedModel}
              onModelChange={setSelectedModel}
              attachment={attachment}
              isUploadingImage={isUploadingImage}
              uploadError={uploadError}
              onSelectImageFile={(f) => void handleSelectImageFile(f)}
              onRemoveAttachment={handleRemoveAttachment}
              aspectRatio={aspectRatio}
              onAspectRatioChange={setAspectRatio}
              reviewBeforeGenerating={reviewBeforeGenerating}
              onReviewChange={setReviewBeforeGenerating}
              isConfigured={isConfigured}
            />
          ) : (
            <div className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-6 sm:py-8">
              {turns.map((turn, idx) => (
                <ChatMessage
                  key={turn.id}
                  turn={turn}
                  onSubmitAnswer={(respId, reqId, ans) =>
                    void handleSubmitAnswer(respId, reqId, ans)
                  }
                  onRetry={() => handleRetryForTurn(idx)}
                  onPreviewImage={(url, title) => setPreviewImage({ url, title })}
                  onUseImageForEdit={handleUseImageForEdit}
                  isGlobalBusy={isLoading}
                />
              ))}
            </div>
          )}
        </main>

        {/* Jump to latest floating pill */}
        {hasConversation && showScrollButton && (
          <button
            type="button"
            onClick={() => {
              setShowScrollButton(false);
              scrollToBottom("smooth");
            }}
            className="absolute bottom-40 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-zinc-900/95 px-3.5 py-1.5 text-xs font-medium text-zinc-200 shadow-xl backdrop-blur-md transition hover:bg-zinc-800"
          >
            <ArrowDown className="h-3.5 w-3.5 text-violet-400" />
            Scroll to latest
          </button>
        )}

        {/* Bottom Composer when in chat */}
        {hasConversation && (
          <div className="shrink-0 border-t border-white/8 bg-[#09090b]/85 px-4 py-3 backdrop-blur-xl">
            <div className="mx-auto max-w-3xl">
              <PromptComposer
                value={promptInput}
                onChange={setPromptInput}
                onSubmit={(p) => void runPrompt(p)}
                onStop={() => void handleStop()}
                isLoading={isLoading}
                selectedModel={selectedModel}
                onModelChange={setSelectedModel}
                attachment={attachment}
                isUploadingImage={isUploadingImage}
                uploadError={uploadError}
                onSelectImageFile={(f) => void handleSelectImageFile(f)}
                onRemoveAttachment={handleRemoveAttachment}
                aspectRatio={aspectRatio}
                onAspectRatioChange={setAspectRatio}
                reviewBeforeGenerating={reviewBeforeGenerating}
                onReviewChange={setReviewBeforeGenerating}
                compact
              />
            </div>
          </div>
        )}
      </div>

      {/* Image Lightbox Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-zinc-950 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
              <span className="truncate text-xs font-medium text-zinc-300">
                {previewImage.title}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={buildDownloadUrl(previewImage.url, previewImage.title)}
                  download={previewImage.title}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                  aria-label="Close preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.title}
              className="max-h-[80vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
