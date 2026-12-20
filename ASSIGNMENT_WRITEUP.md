# Assignment Writeup — CreativeFlow AI

> **Tagline:** *Turn your imagination into reality.*

---

## 1. Problem Statement

Everyday creators, marketers, and product designers want to go from a plain-English visual idea—or an existing product photo—to polished visual assets without wrestling with complex model parameters, endpoint schemas, or manual multi-step pipelines. At the same time, raw client-side AI integrations risk leaking API keys, exposing users to unapproved or expensive models, and failing silently when generation takes time or needs user clarification.

**CreativeFlow AI** solves this by wrapping the official **fal Agent SDK** inside a responsive, ChatGPT-style dark studio interface focused exclusively on **image generation** and **image editing** across six GoStudio.ai-approved models.

---

## 2. Product Approach

Rather than building a generic text chatbot or hardcoding a single inference endpoint, I built a true **agentic creative studio**:

- **Natural-language creative routing**: The fal Agent interprets intent, asks clarifying questions or pauses for approval when `reviewBeforeGenerating` is enabled, streams intermediate tool/operation status, and returns structured image artifacts.
- **Strict model governance**: Only the six approved GoStudio.ai models (`fal-ai/flux/schnell`, `fal-ai/flux/dev`, `google/nano-banana-2.1`, `openai/gpt-image-2`, `google/nano-banana-2.1/edit`, and `openai/gpt-image-2/edit`) are selectable in the UI and accepted by the backend.
- **Seamless Generate -> Edit loop**: Users can upload an image directly or click **Edit** on any generated image to iterate on it with an approved editing model inside the same conversation.

---

## 3. User Experience Decisions

- **Mode-Aware Model Selector**: Instead of overwhelming users with all six models at once or letting them accidentally pick a text-to-image model for an uploaded photo, attaching an image automatically filters the selector to the two approved edit models (`google/nano-banana-2.1/edit`, `openai/gpt-image-2/edit`). Removing the attachment switches back to the four text-to-image models.
- **Welcome Screen with Guided Examples**: The landing state presents the CreativeFlow AI tagline, clear setup status (`FAL_KEY` configured vs. required), and four clickable image prompts mapped to different approved models.
- **Transparent Progress & Recovery**: Shimmer placeholders, live `fal.operation` progress bars, interactive clarification/approval cards (`pending_inputs`), and clear error cards (including dedicated `INSUFFICIENT_CREDITS` and `MISSING_CREDENTIALS` messaging) keep the user informed at every step.
- **One-Click Iteration & Reliable Downloads**: Every image card offers full-screen lightbox inspection, an **Edit** shortcut to send that image back into Edit Mode, and a **Download** button backed by an allowlisted download proxy so browsers download cleanly instead of opening tabs.

---

## 4. Version 1 vs. Version 2 Prioritisation

### Version 1 (Shipped Scope — Image Only)
1. ChatGPT-style conversation UI + multi-conversation sidebar
2. Official `@fal-ai/client@1.11.0-alpha.4` Agent SDK server integration
3. Text-to-image generation restricted to the 4 approved models
4. Uploaded image editing restricted to the 2 approved edit models
5. Interactive clarification/approval handling (`agent.responses.answer`)
6. Image preview, lightbox, and reliable download proxy
7. Input validation, secret redaction, and safe error handling

### Version 2 (Intentionally Deferred)
- **Video generation** and **video editing** (excluded from V1 because the GoStudio.ai key does not include video models)
- **Advanced creative workflows** (multi-asset storyboards, batch variations)
- **User authentication** and **saved projects / generation history** (database persistence)
- **Advanced image editing features** (inpainting masks, outpainting, region brushes)

---

## 5. Technical Architecture

```
React 19 + Vite + Tailwind UI
   │  - Multi-conversation state & mode-aware model selector
   │  - SSE consumer (src/lib/sse.ts)
   ▼
Express 5 TypeScript Server (server/)
   │  - Loads .env.local / .env (FAL_KEY never leaves server)
   │  - Zod schemas enforce prompt & 6-model allowlist (server/security.ts)
   │  - POST /api/media/upload -> falClient.storage.upload()
   │  - POST /api/agent/run -> agent.stream() over SSE
   │  - POST /api/agent/answer -> agent.responses.answer() + stream()
   │  - GET  /api/media/download -> HTTPS CDN download proxy
   ▼
Official fal Agent SDK (@fal-ai/client@1.11.0-alpha.4)
```

- **Preserving Existing Workspace Architecture**: After inspecting the existing workspace (`creativeflow-ai/`, built on Express 5 + Vite + React + TypeScript with `@fal-ai/client@1.11.0-alpha.4` already installed), I extended that existing architecture cleanly rather than rewriting the app in a separate framework.

---

## 6. Implementation Challenges

1. **Verifying Alpha Agent SDK Contracts**: Checking `node_modules/@fal-ai/client/src/agent/types.d.ts` and `client.js` directly revealed that `AgentGenerationTask` defines `"text-to-image"` for `preferredModels`, whereas image editing uses structured multimodal `AgentInputContent` (`input_image` + `input_text`). Combining strict server validation with multimodal `input_image` payloads and explicit model guidance handles both generation and editing cleanly without inventing SDK APIs.
2. **Secure Server-Side Image Uploads**: Sending raw user images directly from browser JavaScript to fal storage would require exposing credentials. Adding `POST /api/media/upload` lets the browser send validated PNG/JPEG/WEBP data URLs (up to 8 MB) to the Express server, which uploads via `falClient.storage.upload(blob)` using the server-side `FAL_KEY`.
3. **Node.js SSE Disconnect Handling**: Automated testing caught that `req.on("close")` fires when Express finishes reading the JSON request body rather than when the SSE client disconnects. Switching to `res.on("close")` fixed premature stream aborts.

---

## 7. Trade-Offs

- **Express + Vite vs. Next.js**: Keeping the existing Express 5 + Vite + React TypeScript setup avoided an unnecessary rewrite and kept SSE streaming, file uploads, and single-port production serving (`npm run build && npm start`) lightweight and transparent.
- **In-Memory Threads vs. Database**: Storing conversations in React state keeps setup zero-config for evaluators while still supporting multi-thread switching during a session; adding a database in Version 2 only requires persisting `ConversationThread[]` and `falConversationId`.
- **Base64 JSON Upload vs. Multipart**: Accepting validated PNG/JPEG/WEBP base64 payloads up to 8 MB avoided extra multipart middleware dependencies while keeping validation strict with Zod.

---

## 8. Future Improvements

- Add database persistence (PostgreSQL/SQLite) + user authentication for saved projects and generation history.
- Add canvas masking/inpainting tools for targeted image edits.
- Enable video generation and video editing workflows once video-enabled credentials are provisioned.
- Add automated cost/credit usage meters per conversation using `response.usage.cost`.
