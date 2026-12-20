import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowUp,
  Cpu,
  ImagePlus,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  X,
} from "lucide-react";
import {
  IMAGE_EDIT_MODELS,
  TEXT_TO_IMAGE_MODELS,
  type ApprovedModelId,
  type AspectRatioOption,
  type UploadedImageAttachment,
} from "@/types/agent";

interface PromptComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (prompt: string) => void;
  onStop?: () => void;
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
  placeholder?: string;
  compact?: boolean;
}

const ASPECT_RATIOS: AspectRatioOption[] = ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"];

export function PromptComposer({
  value,
  onChange,
  onSubmit,
  onStop,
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
  placeholder,
  compact = false,
}: PromptComposerProps) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isEditMode = Boolean(attachment);
  const availableModels = isEditMode ? IMAGE_EDIT_MODELS : TEXT_TO_IMAGE_MODELS;

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (isLoading || isUploadingImage) return;

    const trimmed = value.trim();
    if (!trimmed) {
      setValidationError(
        isEditMode
          ? "Describe how you want to edit the uploaded image."
          : "Please enter an image prompt before sending.",
      );
      textareaRef.current?.focus();
      return;
    }

    setValidationError(null);
    onSubmit(trimmed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectImageFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onSelectImageFile(file);
    }
  };

  const resolvedPlaceholder =
    placeholder ??
    (isEditMode
      ? "Describe the edit (e.g., Replace the background with a sunlit minimalist studio)..."
      : "Describe the image you want to create...");

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl border bg-zinc-900/90 backdrop-blur-xl transition-all duration-200 ${
          isDragging
            ? "border-cyan-400/70 ring-2 ring-cyan-500/30"
            : validationError || uploadError
              ? "border-rose-500/60 ring-1 ring-rose-500/30"
              : "border-white/10 focus-within:border-violet-500/50 focus-within:ring-1 focus-within:ring-violet-500/30"
        } shadow-2xl shadow-black/40`}
      >
        {/* Uploaded Image Attachment Chip */}
        {(attachment || isUploadingImage) && (
          <div className="flex items-center gap-3 border-b border-white/8 px-4 py-2.5">
            {isUploadingImage ? (
              <div className="flex items-center gap-2 text-xs text-cyan-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Uploading image securely for editing...</span>
              </div>
            ) : (
              attachment && (
                <div className="flex w-full items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={attachment.previewUrl}
                      alt={attachment.filename}
                      className="h-10 w-10 shrink-0 rounded-lg border border-white/15 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-zinc-100">
                        {attachment.filename}
                      </div>
                      <div className="text-[11px] text-cyan-300">
                        Image Edit Mode · Select an approved edit model below
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRemoveAttachment}
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                    title="Remove uploaded image"
                    aria-label="Remove uploaded image"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )
            )}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={compact ? 2 : 3}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (validationError && e.target.value.trim()) {
              setValidationError(null);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={resolvedPlaceholder}
          aria-label="Image prompt input"
          disabled={isLoading}
          className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none disabled:opacity-60 sm:text-[15px]"
        />

        {/* Approved Model Selection Strip */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/5 px-3.5 py-2 text-xs">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400">
            <Cpu className="h-3.5 w-3.5 text-violet-400" />
            {isEditMode ? "Edit Model:" : "Model:"}
          </span>
          {availableModels.map((model) => {
            const active = selectedModel === model.id;
            return (
              <button
                key={model.id}
                type="button"
                disabled={isLoading}
                onClick={() => onModelChange(model.id)}
                title={`${model.id} — ${model.description}`}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? isEditMode
                      ? "bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50"
                      : "bg-violet-500/25 text-violet-100 ring-1 ring-violet-400/50"
                    : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                }`}
              >
                <span>{model.label}</span>
                <span className="rounded bg-black/30 px-1 py-0.2 text-[9px] uppercase tracking-wide opacity-80">
                  {model.badge}
                </span>
              </button>
            );
          })}
        </div>

        {showOptions && (
          <div className="flex flex-wrap items-center gap-3 border-t border-white/5 px-4 py-2.5 text-xs text-zinc-300">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-zinc-500">Aspect:</span>
              <div className="flex flex-wrap gap-1">
                {ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => onAspectRatioChange(ratio)}
                    className={`rounded-md px-2 py-0.5 font-medium transition ${
                      aspectRatio === ratio
                        ? "bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/40"
                        : "bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
                    }`}
                  >
                    {ratio === "auto" ? "Auto" : ratio}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onReviewChange(!reviewBeforeGenerating)}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                reviewBeforeGenerating
                  ? "bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40"
                  : "bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
              }`}
              title="Ask for approval before running generation"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Review before generating: {reviewBeforeGenerating ? "On" : "Off"}
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-white/5 px-3 pb-3 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isLoading || isUploadingImage}
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                isEditMode
                  ? "bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-500/30"
                  : "text-zinc-300 hover:bg-white/5 hover:text-white"
              } disabled:opacity-50`}
              title="Upload an image to edit with Nano Banana 2.1 Edit or GPT Image 2 Edit"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{isEditMode ? "Replace image" : "Upload image"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOptions((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                showOptions || aspectRatio !== "auto" || reviewBeforeGenerating
                  ? "bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30"
                  : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Settings</span>
              {(aspectRatio !== "auto" || reviewBeforeGenerating) && (
                <span className="rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] text-violet-200">
                  {aspectRatio !== "auto" ? aspectRatio : ""}
                  {aspectRatio !== "auto" && reviewBeforeGenerating ? " · " : ""}
                  {reviewBeforeGenerating ? "Approval" : ""}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isLoading && onStop ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-200 ring-1 ring-rose-500/40 transition hover:bg-rose-500/30"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={isLoading || isUploadingImage}
                aria-label="Send prompt"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>{isEditMode ? "Edit Image" : "Generate"}</span>
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {(validationError || uploadError) && (
        <p role="alert" className="mt-2 px-1 text-xs font-medium text-rose-400">
          {validationError ?? uploadError}
        </p>
      )}
    </form>
  );
}
