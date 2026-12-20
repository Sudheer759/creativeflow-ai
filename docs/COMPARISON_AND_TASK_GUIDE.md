# CreativeFlow AI — Detailed Task & Comparison Guide

## 1. Side-by-Side Comparison: Your `ai-creative-agent` vs. `creativeflow-ai`

| Area | Your Project (`ai-creative-agent.zip`) | Our Workspace Project (`creativeflow-ai/`) |
| --- | --- | --- |
| **Framework** | Next.js 16 (App Router) + React 19 | Express 5 + Vite 8 + React 19 (single-port production build) |
| **Styling** | Plain CSS (`app/globals.css`) with light/dark theme toggle | Tailwind CSS v4 dark studio theme + Lucide icons + Markdown rendering |
| **fal Agent SDK** | `@fal-ai/client@1.11.0-alpha.4` (`createFalClient().agent`) | `@fal-ai/client@1.11.0-alpha.4` (`createFalClient().agent`) |
| **Streaming Protocol** | NDJSON (`application/x-ndjson`) over `POST /api/chat` | Server-Sent Events (SSE) over `POST /api/agent/run` & `POST /api/agent/answer` |
| **Approved Models** | 4 text-to-image models selectable; 2 edit models mapped automatically in `lib/models.ts` | All 6 approved models explicitly selectable: switches cleanly between 4 generation models & 2 edit models |
| **Image Editing Flow** | Shrinks image on canvas in browser, sends base64 to `/api/chat` which uploads via `client.storage.upload` | Validates & uploads via `/api/media/upload` -> `client.storage.upload`, plus 1-click **Edit** button on generated images |
| **Interactive Agent UX** | `on_ambiguity: "ask"`, `plan` blocks, `pendingInputs` question/approval forms, `Stop` / `Retry` | `on_ambiguity: "ask"`, `plan` blocks, `pendingInputs` question/approval forms, `Stop` / `Retry`, lightbox modal |
| **Download Security** | `/api/download` with `redirect: "manual"`, host allow-list, `FAL_MEDIA_EXTRA_HOSTS` | `/api/media/download` with `redirect: "manual"`, host allow-list, `FAL_MEDIA_EXTRA_HOSTS` |
| **Automated Tests** | External test scripts mentioned in README (not inside zip) | Built-in `npm test` (`tests/api.test.ts` — 6 automated API, SSE, model-allowlist, credit-error & security tests) |
| **VS Code & GitHub Ready** | Manual `npm run dev` | `.vscode/tasks.json` (auto-run on folder open), `.vscode/launch.json`, `.github/workflows/ci.yml` |

### Key Takeaway
Both projects use the **exact same official `@fal-ai/client@1.11.0-alpha.4` Agent SDK** and keep `FAL_KEY` strictly on the server.
- Your `ai-creative-agent` had a clean Next.js single-framework setup, browser canvas shrinking, `on_ambiguity: "ask"`, `plan` block rendering, and `redirect: "manual"` on downloads.
- `creativeflow-ai/` now incorporates those strengths (`on_ambiguity: "ask"`, `plan` blocks, `redirect: "manual"`, `FAL_MEDIA_EXTRA_HOSTS`, expiration notices, and fallback preview handling) **plus** explicit selection for all 6 approved models, an **Edit** button directly on generated images, automated `npm test` coverage, VS Code auto-run configuration, and GitHub Actions CI.

---

## 2. Why `AUTH_ERROR` Happened & How to Fix It

When we inspected `.env.local` (without printing your secret), we found:
- `FAL_KEY` is 32 characters long and **does not contain a colon (`:`)**.
- Testing `https://fal.ai/api/agent-v2/sdk/conversations?limit=1` returned HTTP `401`:
  `"Provide a fal API key using Authorization: Key <key_id>:<key_secret>"`

**Fix:**
1. Copy the **full** fal.ai API key (which has two parts separated by a colon: `<key_id>:<key_secret>`).
2. Paste it into `creativeflow-ai/.env.local` with no quotes or spaces:
   ```env
   FAL_KEY=your_key_id:your_key_secret
   PORT=3001
   ```
3. Restart the dev server (`Ctrl + C`, then `npm run dev`).
