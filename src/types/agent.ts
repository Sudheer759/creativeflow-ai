export type AgentStatus =
  | "queued"
  | "in_progress"
  | "completed"
  | "incomplete"
  | "failed"
  | "cancelled";

export type AgentPhase =
  | "queued"
  | "running"
  | "waiting_for_input"
  | "cancelling"
  | "finished";

export interface AgentFailure {
  code: string;
  message: string;
}

export interface AgentArtifactFile {
  role: string;
  url: string;
  mime_type: string;
  url_expires_at?: string | null;
}

export interface AgentArtifact {
  id: string;
  type: "fal.artifact";
  kind: "media" | "file" | "data" | "composition";
  media_type?: "image" | "video" | "audio" | "3d";
  revision: 1;
  produced_by?: string;
  files?: AgentArtifactFile[];
  data?: unknown;
  metadata?: Record<string, unknown>;
}

export interface AgentOperation {
  id: string;
  type: "fal.operation";
  kind: string;
  name: string;
  status: "queued" | "in_progress" | "completed" | "failed" | "cancelled";
  parent_id?: string;
  revision?: number;
  artifact_ids: string[];
  error: AgentFailure | null;
  progress?: {
    completed: number;
    total?: number;
    message?: string;
  };
}

export interface AgentQuestionOption {
  id: string;
  label: string;
  description?: string;
}

export interface AgentQuestion {
  id: string;
  text: string;
  multiple: boolean;
  options: AgentQuestionOption[];
  allow_text: boolean;
}

export type AgentInputRequest = {
  id: string;
  type: "fal.input_request";
  status: "pending" | "answered" | "rejected" | "expired" | "cancelled";
  prompt: string;
  expires_at?: string;
} & (
  | {
      kind: "clarification";
      questions: AgentQuestion[];
    }
  | {
      kind: "approval";
      target: {
        item_id: string;
        revision: number;
      };
      accepted_answers: Array<"approve" | "reject">;
    }
);

export type AgentAnswer =
  | {
      kind: "answers";
      answers: Array<{
        question_id: string;
        selected_option_ids: string[];
        text?: string;
      }>;
    }
  | {
      kind: "approval";
      decision: "approve" | "reject";
    };

export interface AgentActivity {
  id: string;
  turn_id: string;
  label: string;
  status: "running" | "completed";
  started_at: number;
  ended_at?: number;
  duration_ms?: number;
  kind: "tool" | "reasoning";
  node?: string;
  name?: string;
  content?: string;
}

export interface AgentPlanStep {
  id: string;
  label: string;
  detail?: string;
}

export interface AgentPlan {
  id: string;
  title?: string;
  steps: AgentPlanStep[];
}

export interface AgentSnapshot {
  id: string;
  status: AgentStatus;
  output_text: string;
  plans: AgentPlan[];
  artifacts: AgentArtifact[];
  final_artifacts: AgentArtifact[];
  pending_inputs: AgentInputRequest[];
  operations: AgentOperation[];
  activities: AgentActivity[];
  error: AgentFailure | null;
  usage: {
    input_tokens?: number;
    output_tokens?: number;
    cost?: {
      currency: "USD";
      estimated?: number | null;
      reserved?: number | null;
      settled?: number | null;
    };
  } | null;
  fal: {
    conversation_id: string;
    phase: AgentPhase;
    sequence_number: number;
    pending_input_ids: string[];
    final_artifact_ids: string[];
  };
}

export interface AgentErrorPayload {
  code: string;
  message: string;
  status?: number;
  missingCredentials?: boolean;
  insufficientCredits?: boolean;
}

export const TEXT_TO_IMAGE_MODELS = [
  {
    id: "fal-ai/flux/schnell",
    label: "FLUX.1 Schnell",
    badge: "Fast",
    description: "Rapid concept generation and quick iterations.",
    mode: "text-to-image",
  },
  {
    id: "fal-ai/flux/dev",
    label: "FLUX.1 Dev",
    badge: "Balanced",
    description: "High-detail photorealistic and studio imagery.",
    mode: "text-to-image",
  },
  {
    id: "google/nano-banana-2.1",
    label: "Nano Banana 2.1",
    badge: "Creative",
    description: "Versatile image generation with strong prompt fidelity.",
    mode: "text-to-image",
  },
  {
    id: "openai/gpt-image-2",
    label: "GPT Image 2",
    badge: "Detailed",
    description: "High-precision composition and text rendering.",
    mode: "text-to-image",
  },
] as const;

export const IMAGE_EDIT_MODELS = [
  {
    id: "google/nano-banana-2.1/edit",
    label: "Nano Banana 2.1 Edit",
    badge: "Edit",
    description: "Natural-language image editing and scene restyling.",
    mode: "image-edit",
  },
  {
    id: "openai/gpt-image-2/edit",
    label: "GPT Image 2 Edit",
    badge: "Precision Edit",
    description: "Instruction-accurate object, color, and layout edits.",
    mode: "image-edit",
  },
] as const;

export const APPROVED_MODELS = [...TEXT_TO_IMAGE_MODELS, ...IMAGE_EDIT_MODELS] as const;

export type TextToImageModelId = (typeof TEXT_TO_IMAGE_MODELS)[number]["id"];
export type ImageEditModelId = (typeof IMAGE_EDIT_MODELS)[number]["id"];
export type ApprovedModelId = TextToImageModelId | ImageEditModelId;

export interface UploadedImageAttachment {
  imageUrl: string;
  previewUrl: string;
  filename: string;
  mimeType: string;
}

export interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  prompt?: string;
  modelId?: ApprovedModelId;
  inputImagePreviewUrl?: string;
  snapshot?: AgentSnapshot;
  error?: AgentErrorPayload;
  isStreaming?: boolean;
  createdAt: number;
}

export interface ConversationThread {
  id: string;
  title: string;
  falConversationId: string | null;
  previousResponseId: string | null;
  turns: ChatTurn[];
  updatedAt: number;
}

export type AspectRatioOption = "auto" | "1:1" | "16:9" | "9:16" | "4:3" | "3:4" | "3:2" | "2:3";

export interface HealthStatus {
  ok: boolean;
  configured: boolean;
  sdk: string;
  sdkVersion: string;
  textToImageModels: readonly string[];
  imageEditModels: readonly string[];
}
