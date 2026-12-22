import {
  AlertCircle,
  CheckCircle2,
  Layers,
  MessageSquare,
  MessageSquarePlus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { ConversationThread } from "@/types/agent";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  threads: ConversationThread[];
  activeThreadId: string;
  onSelectThread: (threadId: string) => void;
  onNewConversation: () => void;
  onClearConversation: () => void;
  isConfigured: boolean | null;
}

const V2_ROADMAP = [
  "Video generation",
  "Video editing",
  "Advanced creative workflows",
  "Multi-user accounts & OAuth",
  "Saved projects & history",
  "Advanced image editing",
];

export function Sidebar({
  isOpen,
  onClose,
  threads,
  activeThreadId,
  onSelectThread,
  onNewConversation,
  onClearConversation,
  isConfigured,
}: SidebarProps) {
  const activeThread = threads.find((t) => t.id === activeThreadId);
  const activeMessageCount = activeThread?.turns.length ?? 0;

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-white/8 bg-[#0c0c10]/95 backdrop-blur-xl transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white shadow-lg shadow-violet-600/25">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">CreativeFlow AI</div>
              <div className="text-[11px] text-zinc-400">Image Studio · V1</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 p-3">
          <button
            type="button"
            onClick={() => {
              onNewConversation();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-md shadow-violet-600/20 transition hover:from-violet-500 hover:to-indigo-500"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New conversation
          </button>

          <button
            type="button"
            onClick={() => {
              onClearConversation();
              onClose();
            }}
            disabled={activeMessageCount === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.07] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear conversation
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
          <div>
            <div className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Conversations
            </div>
            <div className="space-y-1">
              {threads.map((thread) => {
                const isActive = thread.id === activeThreadId;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => {
                      onSelectThread(thread.id);
                      onClose();
                    }}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                      isActive
                        ? "bg-violet-500/15 text-white ring-1 ring-violet-500/30"
                        : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <span className="truncate font-medium">{thread.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-zinc-300">
              <Layers className="h-3.5 w-3.5 text-violet-400" />
              Version 2 Roadmap
            </div>
            <ul className="mt-2 space-y-1.5 text-[11px] text-zinc-400">
              {V2_ROADMAP.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="h-1 w-1 rounded-full bg-zinc-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/8 p-3">
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
              isConfigured === true
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                : isConfigured === false
                  ? "border-amber-500/25 bg-amber-500/10 text-amber-200"
                  : "border-white/10 bg-white/[0.03] text-zinc-400"
            }`}
          >
            {isConfigured === true ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
            )}
            <div className="min-w-0">
              <div className="truncate font-medium">
                {isConfigured === true
                  ? "fal Agent SDK Ready"
                  : isConfigured === false
                    ? "FAL_KEY Missing"
                    : "Checking SDK..."}
              </div>
              <div className="truncate text-[10px] opacity-80">@fal-ai/client α · 6 Models</div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
