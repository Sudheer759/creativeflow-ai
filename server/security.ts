import { z } from "zod";
import { IMAGE_EDIT_MODELS, TEXT_TO_IMAGE_MODELS } from "../src/types/agent.js";

const TEXT_TO_IMAGE_IDS = TEXT_TO_IMAGE_MODELS.map((m) => m.id) as [string, ...string[]];
const IMAGE_EDIT_IDS = IMAGE_EDIT_MODELS.map((m) => m.id) as [string, ...string[]];
const ALL_APPROVED_IDS = [...TEXT_TO_IMAGE_IDS, ...IMAGE_EDIT_IDS] as [string, ...string[]];

const ALLOWED_MEDIA_HOST_SUFFIXES = [
  ".fal.media",
  ".fal.ai",
  ".fal.run",
  ".googleapis.com",
  ".cloudfront.net",
  ".r2.dev",
  ".amazonaws.com",
];

export const RunPromptSchema = z
  .object({
    prompt: z
      .string()
      .transform((v) => v.trim())
      .pipe(
        z
          .string()
          .min(1, "Please enter a prompt before sending.")
          .max(4000, "Prompt is too long (maximum 4,000 characters)."),
      ),
    model: z.enum(ALL_APPROVED_IDS, {
      error: "Selected model is not in the approved GoStudio.ai model list.",
    }),
    inputImageUrl: z
      .string()
      .trim()
      .url("Invalid uploaded image URL.")
      .refine((u) => u.startsWith("https://"), "Uploaded image URL must use HTTPS.")
      .optional(),
    conversationId: z.string().trim().min(1).max(200).optional(),
    previousResponseId: z.string().trim().min(1).max(200).optional(),
    aspectRatio: z
      .enum(["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"])
      .optional()
      .default("auto"),
    reviewBeforeGenerating: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const isEditMode = Boolean(data.inputImageUrl);
    if (isEditMode && !IMAGE_EDIT_IDS.includes(data.model)) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message:
          "Image editing requires an approved edit model (google/nano-banana-2.1/edit or openai/gpt-image-2/edit).",
      });
    }
    if (!isEditMode && !TEXT_TO_IMAGE_IDS.includes(data.model)) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message:
          "Image generation requires an approved text-to-image model (fal-ai/flux/schnell, fal-ai/flux/dev, google/nano-banana-2.1, or openai/gpt-image-2).",
      });
    }
  });

export const UploadImageSchema = z.object({
  dataUrl: z
    .string()
    .trim()
    .refine(
      (val) => /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val),
      "Only PNG, JPEG, or WebP images are supported.",
    ),
  filename: z.string().trim().max(120).optional(),
});

export const AnswerInputSchema = z.object({
  responseId: z.string().trim().min(1, "Missing responseId.").max(200),
  inputRequestId: z.string().trim().min(1, "Missing inputRequestId.").max(200),
  answer: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("answers"),
      answers: z
        .array(
          z.object({
            question_id: z.string().min(1),
            selected_option_ids: z.array(z.string()),
            text: z.string().max(2000).optional(),
          }),
        )
        .min(1),
    }),
    z.object({
      kind: z.literal("approval"),
      decision: z.enum(["approve", "reject"]),
    }),
  ]),
});

export const CancelRunSchema = z.object({
  responseId: z.string().trim().min(1, "Missing responseId.").max(200),
});

export function getFalKey(): string | null {
  const key = process.env.FAL_KEY?.trim();
  if (!key || key === "your_fal_agent_api_key_here") {
    return null;
  }
  return key;
}

export function sanitizeErrorMessage(raw: string): string {
  let clean = raw;
  const currentKey = process.env.FAL_KEY?.trim();
  if (currentKey && currentKey.length > 4) {
    clean = clean.split(currentKey).join("[REDACTED_FAL_KEY]");
    const [keyId, keySecret] = currentKey.split(":");
    if (keyId && keyId.length > 4) clean = clean.split(keyId).join("[REDACTED]");
    if (keySecret && keySecret.length > 4) clean = clean.split(keySecret).join("[REDACTED]");
  }
  clean = clean.replace(/(Key|Bearer)\s+[A-Za-z0-9_\-:.]+/gi, "$1 [REDACTED]");
  return clean;
}

export function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    const extraHosts = (process.env.FAL_MEDIA_EXTRA_HOSTS ?? "")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    const allowedExtra = extraHosts.some((h) => host === h || host.endsWith(`.${h}`));
    return (
      allowedExtra ||
      ALLOWED_MEDIA_HOST_SUFFIXES.some(
        (suffix) => host === suffix.slice(1) || host.endsWith(suffix),
      )
    );
  } catch {
    return false;
  }
}

export function sanitizeDownloadFilename(name: string | undefined, fallbackExt: string): string {
  const base = (name ?? "creativeflow-image")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
  if (!base) return `creativeflow-image.${fallbackExt}`;
  return base.includes(".") ? base : `${base}.${fallbackExt}`;
}

export function decodeImageDataUrl(dataUrl: string): { buffer: Buffer; mimeType: string } {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) {
    throw new Error("Invalid image data URL.");
  }
  const mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  const maxBytes = 8 * 1024 * 1024;
  if (buffer.byteLength === 0 || buffer.byteLength > maxBytes) {
    throw new Error("Uploaded image must be between 1 byte and 8 MB.");
  }
  return { buffer, mimeType };
}
