import {
  AgentProtocolError,
  AgentRequestError,
  createFalClient,
  type AgentClient,
  type AgentOperation,
  type AgentRequest,
  type AgentResponseView,
  type FalClient,
} from "@fal-ai/client";
import {
  IMAGE_EDIT_MODELS,
  type AgentErrorPayload,
  type AgentPlan,
  type AgentSnapshot,
  type ApprovedModelId,
  type AspectRatioOption,
} from "../src/types/agent.js";
import { getFalKey, sanitizeErrorMessage } from "./security.js";

export const FAL_AGENT_SDK_VERSION = "1.11.0-alpha.4";

const EDIT_MODEL_ID_SET = new Set<string>(IMAGE_EDIT_MODELS.map((m) => m.id));

export class MissingCredentialsError extends Error {
  readonly code = "MISSING_CREDENTIALS";
  readonly status = 401;

  constructor(message: string) {
    super(message);
    this.name = "MissingCredentialsError";
  }
}

export function createConfiguredFalClient(): FalClient {
  const key = getFalKey();
  if (!key) {
    throw new MissingCredentialsError(
      "FAL_KEY is not configured. Add your fal.ai API key with the AGENT permission preset to .env.local (or .env) on the server.",
    );
  }

  return createFalClient({
    credentials: key,
    retry: { maxRetries: 2 },
  });
}

export function createConfiguredAgentClient(): AgentClient {
  return createConfiguredFalClient().agent;
}

export function serializeSnapshot(view: AgentResponseView): AgentSnapshot {
  const operations = view.output.filter(
    (item): item is AgentOperation => item.type === "fal.operation",
  );

  const plans: AgentPlan[] = [];
  for (const item of view.output) {
    if (item.type !== "message") continue;
    for (const part of item.content) {
      if (part.type === "fal.block" && part.kind === "plan" && part.data && typeof part.data === "object") {
        const data = part.data as {
          title?: string;
          steps?: Array<{ id?: string; label?: string; detail?: string }>;
        };
        if (Array.isArray(data.steps)) {
          plans.push({
            id: part.id,
            title: data.title,
            steps: data.steps
              .filter((s): s is { id: string; label: string; detail?: string } => Boolean(s?.id && s?.label))
              .map((s) => ({ id: s.id, label: s.label, detail: s.detail })),
          });
        }
      }
    }
  }

  return {
    id: view.id,
    status: view.status,
    output_text: view.output_text,
    plans,
    artifacts: view.artifacts,
    final_artifacts: view.final_artifacts,
    pending_inputs: view.pending_inputs,
    operations,
    activities: view.fal.activities ?? [],
    error: view.error
      ? {
          code: view.error.code,
          message: sanitizeErrorMessage(view.error.message),
        }
      : null,
    usage: view.usage ?? null,
    fal: {
      conversation_id: view.fal.conversation_id,
      phase: view.fal.phase,
      sequence_number: view.fal.sequence_number,
      pending_input_ids: view.fal.pending_input_ids,
      final_artifact_ids: view.fal.final_artifact_ids,
    },
  };
}

export function buildAgentRequestPayload(params: {
  prompt: string;
  model: ApprovedModelId;
  inputImageUrl?: string;
  conversationId?: string;
  previousResponseId?: string;
  aspectRatio?: AspectRatioOption;
  reviewBeforeGenerating?: boolean;
}): AgentRequest {
  const isEdit = Boolean(params.inputImageUrl) || EDIT_MODEL_ID_SET.has(params.model);

  const overrides: NonNullable<NonNullable<AgentRequest["fal"]>["generation_settings_overrides"]> =
    {};

  if (!isEdit) {
    overrides.preferredModels = { "text-to-image": params.model };
    overrides.groups = { "text-to-image": { model: params.model } };
  }

  if (params.aspectRatio && params.aspectRatio !== "auto") {
    overrides.preferences = { aspect_ratio: params.aspectRatio };
  }

  if (params.reviewBeforeGenerating) {
    overrides.reviewBeforeGenerating = true;
  }

  const input: AgentRequest["input"] = params.inputImageUrl
    ? [
        {
          role: "user",
          content: [
            { type: "input_image", image_url: params.inputImageUrl },
            {
              type: "input_text",
              text: `Using the approved image editing model "${params.model}", apply this edit to the uploaded image (image-only output, no video): ${params.prompt}`,
            },
          ],
        },
      ]
    : `Using the approved text-to-image model "${params.model}" (image-only output, no video): ${params.prompt}`;

  const hasOverrides = Object.keys(overrides).length > 0;

  const base = {
    input,
    fal: {
      on_ambiguity: "ask" as const,
      ...(hasOverrides ? { generation_settings_overrides: overrides } : {}),
    },
  };

  if (params.conversationId) {
    return { ...base, conversation: params.conversationId };
  }
  if (params.previousResponseId) {
    return { ...base, previous_response_id: params.previousResponseId };
  }
  return base;
}

export function normalizeAgentError(err: unknown): AgentErrorPayload {
  if (err instanceof MissingCredentialsError) {
    return {
      code: err.code,
      message: err.message,
      status: err.status,
      missingCredentials: true,
    };
  }

  if (err instanceof AgentRequestError) {
    const status = err.status;
    const rawCauseMessage =
      err.cause &&
      typeof err.cause === "object" &&
      "message" in err.cause &&
      typeof (err.cause as { message?: unknown }).message === "string"
        ? (err.cause as { message: string }).message
        : "";
    const candidate =
      err.message && err.message !== "[object Object]"
        ? err.message
        : rawCauseMessage || "fal.ai Agent API request failed.";
    const rawMsg = sanitizeErrorMessage(candidate);

    if (status === 401 || status === 403) {
      return {
        code: "AUTH_ERROR",
        message:
          "Authentication failed with fal.ai. Verify your FAL_KEY uses the full <key_id>:<key_secret> format, has the AGENT permission preset, and has not expired.",
        status,
      };
    }

    if (
      status === 402 ||
      rawMsg.toLowerCase().includes("exhausted balance") ||
      rawMsg.toLowerCase().includes("insufficient") ||
      rawMsg.toLowerCase().includes("credit")
    ) {
      return {
        code: "INSUFFICIENT_CREDITS",
        message:
          "Insufficient fal.ai credits for this request. Top up your fal.ai balance or try a lightweight model like fal-ai/flux/schnell.",
        status: status ?? 402,
        insufficientCredits: true,
      };
    }

    if (status === 429) {
      return {
        code: "RATE_LIMITED",
        message: "Rate limit reached on fal.ai. Wait a moment and try again.",
        status,
      };
    }

    const causeMsg =
      err.cause instanceof Error ? sanitizeErrorMessage(err.cause.message) : "";
    const isNetwork =
      !status &&
      (causeMsg.includes("fetch") ||
        causeMsg.includes("ENOTFOUND") ||
        causeMsg.includes("ECONNREFUSED") ||
        causeMsg.includes("network") ||
        rawMsg.toLowerCase().includes("fetch failed"));

    if (isNetwork) {
      return {
        code: "NETWORK_ERROR",
        message:
          "Network error while contacting fal.ai Agent API. Check your internet connection and retry.",
        status: 503,
      };
    }

    return {
      code: "AGENT_REQUEST_ERROR",
      message: rawMsg,
      status: status ?? 502,
    };
  }

  if (err instanceof AgentProtocolError) {
    return {
      code: "AGENT_PROTOCOL_ERROR",
      message: sanitizeErrorMessage(err.message),
      status: 502,
    };
  }

  const message =
    err instanceof Error ? sanitizeErrorMessage(err.message) : "Unexpected server error.";

  const isNetwork =
    message.toLowerCase().includes("fetch failed") ||
    message.includes("ENOTFOUND") ||
    message.includes("ECONNREFUSED");

  return {
    code: isNetwork ? "NETWORK_ERROR" : "INTERNAL_ERROR",
    message: isNetwork
      ? "Network error while contacting fal.ai Agent API. Check your internet connection and retry."
      : message,
    status: isNetwork ? 503 : 500,
  };
}
