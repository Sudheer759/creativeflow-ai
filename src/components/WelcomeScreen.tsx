import { Image as ImageIcon, Paintbrush, Plus, Sparkles, Wand2 } from "lucide-react";
import type {
  ApprovedModelId,
  AspectRatioOption,
  UploadedImageAttachment,
} from "@/types/agent";
import { PromptComposer } from "./PromptComposer";

interface WelcomeScreenProps {
  promptValue: string;
  onPromptChange: (value: string) => void;
  onSubmitPrompt: (prompt: string) => void;
  onStartNewConversation: () => void;
  isLoading: boolean;
  selectedModel: ApprovedModelId;
  onModelChange: (model: ApprovedModelId) => void;
  attachment: UploadedImageAttachment | null;
  isUploadingImage: boolean;
  uploadError: string | null;
  onSelectImageFile: (file: File) => void;
  onRemoveAttachment: () => void;
  aspectRatio: AspectRatioOption;
  onAspectRatioChange: (ratio: AspectRatioOption) => void;
  reviewBeforeGenerating: boolean;
  onReviewChange: (value: boolean) => void;
  isConfigured: boolean | null;
}

const EXAMPLE_PROMPTS: Array<{
  badge: string;
  icon: typeof ImageIcon;
  accent: string;
  title: string;
  model: ApprovedModelId;
  prompt: string;
}> = [
  {
    badge: "FLUX.1 Dev · Product",
    icon: ImageIcon,
    accent: "text-cyan-300 bg-cyan-500/10 border-cyan-500/20",
    title: "Studio ceramic mug hero shot",
    model: "fal-ai/flux/dev",
    prompt:
      "Generate a sleek studio product photograph of a matte cobalt ceramic mug on warm travertine stone with soft morning window light.",
  },
  {
    badge: "FLUX.1 Schnell · Fast Concept",
    icon: Sparkles,
    accent: "text-violet-300 bg-violet-500/10 border-violet-500/20",
    title: "Sunlit orbital botanical dome",
    model: "fal-ai/flux/schnell",
    prompt:
      "Generate an architectural concept illustration of a sunlit glass botanical conservatory overlooking a misty mountain valley.",
  },
  {
    badge: "Nano Banana 2.1 · Editorial",
    icon: Wand2,
    accent: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
    title: "Minimalist fragrance campaign",
    model: "google/nano-banana-2.1",
    prompt:
      "Create a luxury minimalist glass perfume bottle resting on rippled dark water with dramatic rim lighting and gentle mist.",
  },
  {
    badge: "GPT Image 2 · Typography",
    icon: Paintbrush,
    accent: "text-amber-300 bg-amber-500/10 border-amber-500/20",
    title: "Modern coffee roastery poster",
    model: "openai/gpt-image-2",
    prompt:
      "Design a warm mid-century modern poster for an artisan coffee roastery titled 'AURORA ROASTERS' with clean geometric sunbeams.",
  },
];

export function WelcomeScreen({
  promptValue,
  onPromptChange,
  onSubmitPrompt,
  onStartNewConversation,
  isLoading,
  selectedModel,
  onModelChange,
  attachment,
  isUploadingImage,
  uploadError,
  onSelectImageFile,
  onRemoveAttachment,
  aspectRatio,
  onAspectRatioChange,
  reviewBeforeGenerating,
  onReviewChange,
  isConfigured,
}: WelcomeScreenProps) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-300">
        <span className="h-2 w-2 rounded-full bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.8)]" />
        CreativeFlow AI · Image Generation & Editing Studio
      </div>

      <h1 className="bg-gradient-to-b from-white via-zinc-100 to-zinc-400 bg-clip-text text-center text-3xl font-extrabold tracking-tight text-transparent sm:text-5xl">
        Turn your imagination into reality.
      </h1>

      <p className="mt-3.5 max-w-xl text-center text-sm leading-relaxed text-zinc-400 sm:text-base">
        Create original images or upload a photo to edit with natural language. Powered by the
        official fal Agent SDK and GoStudio.ai&apos;s curated image models.
      </p>

      {isConfigured === false && (
        <div className="mt-5 w-full rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <strong className="font-semibold">Server API key required:</strong> Add{" "}
          <code className="rounded bg-black/30 px-1.5 py-0.5">FAL_KEY</code> to{" "}
          <code className="rounded bg-black/30 px-1.5 py-0.5">creativeflow-ai/.env.local</code> (or{" "}
          <code className="rounded bg-black/30 px-1.5 py-0.5">.env</code>) and restart the server to
          run live image generations and edits.
        </div>
      )}

      <div className="mt-7 w-full">
        <PromptComposer
          value={promptValue}
          onChange={onPromptChange}
          onSubmit={onSubmitPrompt}
          isLoading={isLoading}
          selectedModel={selectedModel}
          onModelChange={onModelChange}
          attachment={attachment}
          isUploadingImage={isUploadingImage}
          uploadError={uploadError}
          onSelectImageFile={onSelectImageFile}
          onRemoveAttachment={onRemoveAttachment}
          aspectRatio={aspectRatio}
          onAspectRatioChange={onAspectRatioChange}
          reviewBeforeGenerating={reviewBeforeGenerating}
          onReviewChange={onReviewChange}
        />
      </div>

      <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span>Try an image prompt below or upload an image above to edit</span>
        <button
          type="button"
          onClick={onStartNewConversation}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          New conversation
        </button>
      </div>

      <div className="mt-4 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {EXAMPLE_PROMPTS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => {
                onModelChange(item.model);
                onSubmitPrompt(item.prompt);
              }}
              className="group flex flex-col items-start rounded-2xl border border-white/8 bg-zinc-900/60 p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-violet-500/35 hover:bg-zinc-900/90"
            >
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${item.accent}`}
              >
                <Icon className="h-3 w-3" />
                {item.badge}
              </span>
              <span className="mt-2.5 text-sm font-semibold text-zinc-100 group-hover:text-white">
                {item.title}
              </span>
              <span className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                {item.prompt}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
