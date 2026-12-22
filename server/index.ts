import dotenv from "dotenv";
import cors from "cors";
import express, { type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AgentClient } from "@fal-ai/client";
import { createAuth, resolveAuthMode, type AuthMode } from "./auth.js";
import {
  IMAGE_EDIT_MODELS,
  TEXT_TO_IMAGE_MODELS,
  type ApprovedModelId,
} from "../src/types/agent.js";
import {
  buildAgentRequestPayload,
  createConfiguredAgentClient,
  createConfiguredFalClient,
  FAL_AGENT_SDK_VERSION,
  normalizeAgentError,
  serializeSnapshot,
} from "./falAgent.js";
import {
  AnswerInputSchema,
  CancelRunSchema,
  decodeImageDataUrl,
  getFalKey,
  isAllowedMediaUrl,
  RunPromptSchema,
  sanitizeDownloadFilename,
  sanitizeErrorMessage,
  UploadImageSchema,
} from "./security.js";

// Load .env.local first (local secret file), then fall back to .env
dotenv.config({ path: ".env.local" });
dotenv.config();

export interface AppDependencies {
  getAgent?: () => AgentClient;
  uploadImageBlob?: (blob: Blob) => Promise<string>;
  hasCredentials?: () => boolean;
  /** Override login mode (tests). Defaults to env-based APP_USERNAME/APP_PASSWORD/AUTH_SECRET. */
  authMode?: AuthMode;
}

function sendSseEvent(res: Response, event: string, data: unknown): void {
  if (res.writableEnded) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function initSse(res: Response): void {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const getAgent = deps.getAgent ?? createConfiguredAgentClient;
  const uploadImageBlob =
    deps.uploadImageBlob ??
    (async (blob: Blob) => {
      const client = createConfiguredFalClient();
      return client.storage.upload(blob);
    });
  const hasCredentials = deps.hasCredentials ?? (() => Boolean(getFalKey()));

  app.use(cors());
  app.use(express.json({ limit: "12mb" }));

  const auth = createAuth(deps.authMode ?? resolveAuthMode());
  app.set("trust proxy", 1);
  app.post("/api/auth/login", auth.login);
  app.post("/api/auth/logout", auth.logout);
  app.get("/api/auth/me", auth.me);
  app.use(auth.requireAuth);

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: hasCredentials(),
      sdk: "@fal-ai/client",
      sdkVersion: FAL_AGENT_SDK_VERSION,
      textToImageModels: TEXT_TO_IMAGE_MODELS.map((m) => m.id),
      imageEditModels: IMAGE_EDIT_MODELS.map((m) => m.id),
    });
  });

  app.post("/api/media/upload", async (req: Request, res: Response) => {
    const parsed = UploadImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid image upload payload.",
          status: 400,
        },
      });
      return;
    }

    try {
      const { buffer, mimeType } = decodeImageDataUrl(parsed.data.dataUrl);
      const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
      const imageUrl = await uploadImageBlob(blob);
      res.json({ imageUrl, mimeType });
    } catch (err) {
      const normalized = normalizeAgentError(err);
      res.status(normalized.status ?? 400).json({ error: normalized });
    }
  });

  app.post("/api/agent/conversations", async (req: Request, res: Response) => {
    try {
      const agent = getAgent();
      const rawTitle =
        typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 120) : undefined;
      const conversation = await agent.conversations.create(
        rawTitle ? { title: rawTitle } : undefined,
      );
      res.json({ conversation });
    } catch (err) {
      const normalized = normalizeAgentError(err);
      res.status(normalized.status ?? 500).json({ error: normalized });
    }
  });

  app.post("/api/agent/run", async (req: Request, res: Response) => {
    const parsed = RunPromptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid request payload.",
          status: 400,
        },
      });
      return;
    }

    let agent: AgentClient;
    try {
      agent = getAgent();
    } catch (err) {
      const normalized = normalizeAgentError(err);
      res.status(normalized.status ?? 401).json({ error: normalized });
      return;
    }

    initSse(res);
    const abortController = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const requestPayload = buildAgentRequestPayload({
        ...parsed.data,
        model: parsed.data.model as ApprovedModelId,
      });
      let latestSnapshot = null;

      for await (const view of agent.stream(requestPayload, {
        signal: abortController.signal,
        timeoutMs: 1000 * 60 * 5,
      })) {
        latestSnapshot = serializeSnapshot(view);
        sendSseEvent(res, "snapshot", latestSnapshot);
      }

      if (latestSnapshot) {
        sendSseEvent(res, "done", latestSnapshot);
      }
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const normalized = normalizeAgentError(err);
      console.error("[/api/agent/run] error:", normalized.code, sanitizeErrorMessage(normalized.message));
      sendSseEvent(res, "error", normalized);
      res.end();
    }
  });

  app.post("/api/agent/answer", async (req: Request, res: Response) => {
    const parsed = AnswerInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid answer payload.",
          status: 400,
        },
      });
      return;
    }

    let agent: AgentClient;
    try {
      agent = getAgent();
    } catch (err) {
      const normalized = normalizeAgentError(err);
      res.status(normalized.status ?? 401).json({ error: normalized });
      return;
    }

    initSse(res);
    const abortController = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const { responseId, inputRequestId, answer } = parsed.data;
      const answeredView = await agent.responses.answer(
        responseId,
        { input_request_id: inputRequestId, answer },
        { signal: abortController.signal },
      );

      let latestSnapshot = serializeSnapshot(answeredView);
      sendSseEvent(res, "snapshot", latestSnapshot);

      for await (const view of agent.responses.stream(responseId, {
        signal: abortController.signal,
        timeoutMs: 1000 * 60 * 5,
      })) {
        latestSnapshot = serializeSnapshot(view);
        sendSseEvent(res, "snapshot", latestSnapshot);
      }

      sendSseEvent(res, "done", latestSnapshot);
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const normalized = normalizeAgentError(err);
      console.error("[/api/agent/answer] error:", normalized.code, sanitizeErrorMessage(normalized.message));
      sendSseEvent(res, "error", normalized);
      res.end();
    }
  });

  app.post("/api/agent/cancel", async (req: Request, res: Response) => {
    const parsed = CancelRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid cancel payload.",
          status: 400,
        },
      });
      return;
    }

    try {
      const agent = getAgent();
      const view = await agent.responses.cancel(parsed.data.responseId);
      res.json({ snapshot: serializeSnapshot(view) });
    } catch (err) {
      const normalized = normalizeAgentError(err);
      res.status(normalized.status ?? 500).json({ error: normalized });
    }
  });

  app.get("/api/media/download", async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url : "";
    const rawFilename = typeof req.query.filename === "string" ? req.query.filename : undefined;

    if (!rawUrl || !isAllowedMediaUrl(rawUrl)) {
      res.status(400).json({
        error: {
          code: "INVALID_MEDIA_URL",
          message: "Only verified HTTPS fal media URLs can be downloaded through this proxy.",
        },
      });
      return;
    }

    try {
      const upstream = await fetch(rawUrl, { redirect: "manual" });
      if (!upstream.ok || !upstream.body) {
        res.status(502).json({
          error: {
            code: "MEDIA_FETCH_FAILED",
            message: `Could not fetch generated asset (HTTP ${upstream.status}).`,
          },
        });
        return;
      }

      const contentType = upstream.headers.get("content-type") || "application/octet-stream";
      const fallbackExt = contentType.includes("png")
        ? "png"
        : contentType.includes("webp")
          ? "webp"
          : contentType.includes("jpeg") || contentType.includes("jpg")
            ? "jpg"
            : "png";

      const filename = sanitizeDownloadFilename(rawFilename, fallbackExt);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

      const arrayBuffer = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
    } catch (err) {
      const normalized = normalizeAgentError(err);
      res.status(502).json({ error: normalized });
    }
  });

  // Serve built Vite frontend in production if dist/ exists
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const distDir = [
    path.resolve(currentDir, "../dist"),
    path.resolve(currentDir, "../../dist"),
  ].find((candidate) => fs.existsSync(path.join(candidate, "index.html")));
  if (distDir) {
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  return app;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const port = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(port, () => {
    const status = getFalKey() ? "configured" : "missing FAL_KEY";
    console.log(`CreativeFlow AI server listening on http://localhost:${port} (${status})`);
  });
}
