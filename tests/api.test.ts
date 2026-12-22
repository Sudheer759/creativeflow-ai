import assert from "node:assert/strict";
import http from "node:http";
import { afterEach, describe, it } from "node:test";
import { AgentRequestError, type AgentClient, type AgentRequest, type AgentResponseView } from "@fal-ai/client";
import { createApp } from "../server/index.js";
import { sanitizeErrorMessage } from "../server/security.js";
import type { AgentSnapshot } from "../src/types/agent.js";

function startTestServer(app: ReturnType<typeof createApp>) {
  return new Promise<{ server: http.Server; baseUrl: string }>((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        throw new Error("Unexpected server address");
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function makeFakeView(overrides: Partial<AgentResponseView> = {}): AgentResponseView {
  return {
    id: "resp_test_1",
    status: "completed",
    output: [
      {
        id: "msg_1",
        type: "message",
        role: "assistant",
        status: "completed",
        content: [
          { type: "output_text", text: "Generated your image.", annotations: [] },
          {
            type: "fal.block",
            id: "plan_1",
            kind: "plan",
            revision: 1,
            fallback_text: "1. Generate product photo",
            data: {
              title: "Studio Plan",
              steps: [{ id: "step_1", label: "Generate studio shot", detail: "Using FLUX.1 Dev" }],
            },
          },
        ],
      },
    ],
    error: null,
    usage: null,
    fal: {
      conversation_id: "conv_test_1",
      phase: "finished",
      sequence_number: 2,
      pending_input_ids: [],
      final_artifact_ids: [],
    },
    output_text: "Generated your image.",
    artifacts: [],
    final_artifacts: [],
    pending_inputs: [],
    ...overrides,
  };
}

function parseSseFrames(text: string): Array<{ event: string; data: unknown }> {
  return text
    .split("\n\n")
    .map((b) => b.trim())
    .filter(Boolean)
    .map((block) => {
      let event = "message";
      let dataLine = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:")) dataLine += line.slice(5).trim();
      }
      return { event, data: dataLine ? JSON.parse(dataLine) : null };
    });
}

describe("CreativeFlow AI V1 Image-Only API & Security Tests", () => {
  const servers: http.Server[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const s = servers.pop()!;
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
    delete process.env.FAL_KEY;
  });

  it("exposes exact 6 approved models on /api/health and reports missing credentials safely", async () => {
    delete process.env.FAL_KEY;
    const app = createApp();
    const { server, baseUrl } = await startTestServer(app);
    servers.push(server);

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as {
      ok: boolean;
      configured: boolean;
      textToImageModels: string[];
      imageEditModels: string[];
    };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.configured, false);
    assert.deepEqual(healthJson.textToImageModels, [
      "fal-ai/flux/schnell",
      "fal-ai/flux/dev",
      "google/nano-banana-2.1",
      "openai/gpt-image-2",
    ]);
    assert.deepEqual(healthJson.imageEditModels, [
      "google/nano-banana-2.1/edit",
      "openai/gpt-image-2/edit",
    ]);

    const runRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Generate a studio mug photo", model: "fal-ai/flux/schnell" }),
    });
    assert.equal(runRes.status, 401);
    const runJson = (await runRes.json()) as { error: { code: string; missingCredentials?: boolean } };
    assert.equal(runJson.error.code, "MISSING_CREDENTIALS");
    assert.equal(runJson.error.missingCredentials, true);
  });

  it("rejects empty prompts, unapproved models, and mismatched edit/generate modes", async () => {
    const app = createApp({ hasCredentials: () => true });
    const { server, baseUrl } = await startTestServer(app);
    servers.push(server);

    const emptyRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "   ", model: "fal-ai/flux/schnell" }),
    });
    assert.equal(emptyRes.status, 400);

    const unapprovedRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Make a video", model: "fal-ai/kling-video" }),
    });
    assert.equal(unapprovedRes.status, 400);

    const editWithoutImgRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Change sky", model: "google/nano-banana-2.1/edit" }),
    });
    assert.equal(editWithoutImgRes.status, 400);

    const genWithImgRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Change sky",
        model: "fal-ai/flux/schnell",
        inputImageUrl: "https://v3.fal.media/files/test/input.png",
      }),
    });
    assert.equal(genWithImgRes.status, 400);
  });

  it("uploads PNG image securely and streams image generation, plans, & editing via fal Agent SDK", async () => {
    const capturedRequests: AgentRequest[] = [];
    const imageView = makeFakeView({
      artifacts: [
        {
          id: "art_img_1",
          type: "fal.artifact",
          kind: "media",
          media_type: "image",
          revision: 1,
          files: [
            {
              role: "primary",
              url: "https://v3.fal.media/files/example/mug.png",
              mime_type: "image/png",
            },
          ],
        },
      ],
    });

    const fakeAgent = {
      async *stream(req: AgentRequest) {
        capturedRequests.push(req);
        yield makeFakeView({ status: "in_progress", artifacts: [] });
        yield imageView;
      },
    } as unknown as AgentClient;

    const app = createApp({
      getAgent: () => fakeAgent,
      uploadImageBlob: async () => "https://v3.fal.media/files/uploaded/source.png",
      hasCredentials: () => true,
    });
    const { server, baseUrl } = await startTestServer(app);
    servers.push(server);

    const genRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Blue ceramic mug",
        model: "fal-ai/flux/dev",
        aspectRatio: "16:9",
      }),
    });
    assert.equal(genRes.status, 200);
    const genEvents = parseSseFrames(await genRes.text());
    const genDone = genEvents.find((e) => e.event === "done");
    assert.ok(genDone);
    const doneSnapshot = genDone.data as AgentSnapshot;
    assert.equal(doneSnapshot.artifacts[0].media_type, "image");
    assert.equal(doneSnapshot.plans[0]?.title, "Studio Plan");
    assert.equal(capturedRequests[0]?.fal?.on_ambiguity, "ask");
    assert.equal(
      capturedRequests[0]?.fal?.generation_settings_overrides?.preferredModels?.["text-to-image"],
      "fal-ai/flux/dev",
    );

    const tinyPngBase64 =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const uploadRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataUrl: tinyPngBase64, filename: "test.png" }),
    });
    assert.equal(uploadRes.status, 200);
    const uploadJson = (await uploadRes.json()) as { imageUrl: string };
    assert.equal(uploadJson.imageUrl, "https://v3.fal.media/files/uploaded/source.png");

    const editRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Make the background sunset orange",
        model: "openai/gpt-image-2/edit",
        inputImageUrl: uploadJson.imageUrl,
      }),
    });
    assert.equal(editRes.status, 200);
    const editEvents = parseSseFrames(await editRes.text());
    assert.ok(editEvents.some((e) => e.event === "done"));
    assert.ok(Array.isArray(capturedRequests[1]?.input));
  });

  it("handles insufficient credits (402), API errors, and network failures without leaking FAL_KEY", async () => {
    process.env.FAL_KEY = "super-secret-key-id:super-secret-value";
    assert.equal(
      sanitizeErrorMessage("Auth failed with key super-secret-key-id:super-secret-value"),
      "Auth failed with key [REDACTED_FAL_KEY]",
    );

    const lowCreditAgent = {
      stream() {
        return {
          async *[Symbol.asyncIterator]() {
            if (Date.now() < 0) yield makeFakeView();
            throw new AgentRequestError({
              status: 402,
              body: { error: { message: "Exhausted balance for super-secret-key-id:super-secret-value" } },
            });
          },
        };
      },
    } as unknown as AgentClient;

    const app = createApp({ getAgent: () => lowCreditAgent, hasCredentials: () => true });
    const { server, baseUrl } = await startTestServer(app);
    servers.push(server);

    const creditRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Trigger low credit", model: "google/nano-banana-2.1" }),
    });
    const creditText = await creditRes.text();
    assert.equal(creditText.includes("super-secret"), false);
    const creditEvents = parseSseFrames(creditText);
    const creditErr = creditEvents.find((e) => e.event === "error");
    assert.ok(creditErr);
    assert.equal((creditErr.data as { code: string }).code, "INSUFFICIENT_CREDITS");

    const networkFailingAgent = {
      stream() {
        return {
          async *[Symbol.asyncIterator]() {
            if (Date.now() < 0) yield makeFakeView();
            throw new AgentRequestError(
              new Error("fetch failed for super-secret-key-id:super-secret-value"),
            );
          },
        };
      },
    } as unknown as AgentClient;

    const netApp = createApp({ getAgent: () => networkFailingAgent, hasCredentials: () => true });
    const { server: netServer, baseUrl: netBaseUrl } = await startTestServer(netApp);
    servers.push(netServer);

    const netRes = await fetch(`${netBaseUrl}/api/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Trigger network failure", model: "openai/gpt-image-2" }),
    });
    const netText = await netRes.text();
    assert.equal(netText.includes("super-secret"), false);
    const netErr = parseSseFrames(netText).find((e) => e.event === "error");
    assert.ok(netErr);
    assert.equal((netErr.data as { code: string }).code, "NETWORK_ERROR");
  });

  it("handles pending_inputs clarification/approval via /api/agent/answer", async () => {
    const waitingView = makeFakeView({
      id: "resp_wait_1",
      status: "in_progress",
      fal: {
        conversation_id: "conv_wait_1",
        phase: "waiting_for_input",
        sequence_number: 2,
        pending_input_ids: ["req_1"],
        final_artifact_ids: [],
      },
      pending_inputs: [
        {
          id: "req_1",
          type: "fal.input_request",
          status: "pending",
          prompt: "Approve image generation?",
          kind: "approval",
          target: { item_id: "plan_1", revision: 1 },
          accepted_answers: ["approve", "reject"],
        },
      ],
    });

    const resumedView = makeFakeView({
      id: "resp_wait_1",
      status: "completed",
      fal: {
        conversation_id: "conv_wait_1",
        phase: "finished",
        sequence_number: 3,
        pending_input_ids: [],
        final_artifact_ids: [],
      },
    });

    const fakeAgent = {
      responses: {
        async answer() {
          return waitingView;
        },
        async *stream() {
          yield resumedView;
        },
      },
    } as unknown as AgentClient;

    const app = createApp({ getAgent: () => fakeAgent, hasCredentials: () => true });
    const { server, baseUrl } = await startTestServer(app);
    servers.push(server);

    const res = await fetch(`${baseUrl}/api/agent/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        responseId: "resp_wait_1",
        inputRequestId: "req_1",
        answer: { kind: "approval", decision: "approve" },
      }),
    });
    assert.equal(res.status, 200);
    const events = parseSseFrames(await res.text());
    const doneEvent = events.find((e) => e.event === "done");
    assert.ok(doneEvent);
    assert.equal((doneEvent.data as AgentResponseView).status, "completed");
  });

  it("blocks untrusted URLs and serves allowed fal media downloads with attachment header", async () => {
    const app = createApp({ hasCredentials: () => true });
    const { server, baseUrl } = await startTestServer(app);
    servers.push(server);

    const badRes = await fetch(
      `${baseUrl}/api/media/download?url=${encodeURIComponent("http://127.0.0.1:3001/secret")}`,
    );
    assert.equal(badRes.status, 400);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const targetUrl = typeof input === "string" ? input : input.toString();
      if (targetUrl.startsWith("https://v3.fal.media/")) {
        return new Response(new Uint8Array([137, 80, 78, 71]), {
          status: 200,
          headers: { "content-type": "image/png" },
        });
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      const okRes = await originalFetch(
        `${baseUrl}/api/media/download?url=${encodeURIComponent("https://v3.fal.media/files/test/mug.png")}&filename=mug.png`,
      );
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get("content-disposition"), 'attachment; filename="mug.png"');
      assert.equal(okRes.headers.get("content-type"), "image/png");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("login", () => {
  const authMode = {
    mode: "enabled" as const,
    config: { username: "demo", password: "correct horse", secret: "0123456789abcdef0123" },
  };
  let srv: http.Server | undefined;
  afterEach(() => srv?.close());

  it("blocks API calls without a session and allows them after login", async () => {
    const started = await startTestServer(createApp({ authMode, hasCredentials: () => true }));
    srv = started.server;
    const base = started.baseUrl;

    assert.equal((await fetch(`${base}/api/health`)).status, 200);
    assert.equal((await fetch(`${base}/api/agent/conversations`, { method: "POST" })).status, 401);
    assert.equal((await fetch(`${base}/api/auth/me`)).status, 401);

    const bad = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "demo", password: "wrong" }),
    });
    assert.equal(bad.status, 401);

    const ok = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "demo", password: "correct horse" }),
    });
    assert.equal(ok.status, 200);
    const cookie = ok.headers.get("set-cookie") ?? "";
    assert.match(cookie, /HttpOnly/);
    const session = cookie.split(";")[0];

    assert.equal((await fetch(`${base}/api/auth/me`, { headers: { cookie: session } })).status, 200);
    // Tampered cookie is rejected.
    assert.equal(
      (await fetch(`${base}/api/auth/me`, { headers: { cookie: session.slice(0, -2) + "xx" } })).status,
      401,
    );
  });

  it("fails closed when production has no credentials", async () => {
    const started = await startTestServer(createApp({ authMode: { mode: "misconfigured" } }));
    srv = started.server;
    assert.equal((await fetch(`${started.baseUrl}/api/agent/conversations`, { method: "POST" })).status, 503);
  });
});
