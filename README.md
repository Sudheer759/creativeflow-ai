# CreativeFlow AI

> **Turn your imagination into reality.**

**CreativeFlow AI** is an interactive, ChatGPT-style AI image studio built for the **GoStudio.ai Product Engineering Intern Assignment**. Powered by the official **fal Agent SDK (`@fal-ai/client@1.11.0-alpha.4`)**, it lets users generate original images and edit uploaded images using natural language through a curated set of six approved GoStudio.ai models.

---

## Version 1 Features (Image-Only Scope)

- **ChatGPT-Style Conversation Interface**: User & AI message bubbles, conversation history, Markdown formatting, prompt composer, loading/progress indicators, and **Clear conversation** / **New conversation** controls.
- **Multi-Conversation Sidebar**: Create new conversations, switch between active threads in your session, and view Version 2 roadmap items.
- **AI Creative Agent (`@fal-ai/client` Alpha)**: Uses `agent.stream()`, `agent.responses.answer()`, `agent.responses.stream()`, and `agent.responses.cancel()` to handle multi-step creative reasoning, interactive clarification questions, and optional pre-generation approval checkpoints.
- **Approved Model Selection**: Displays only the six GoStudio.ai-approved image generation and image editing models, automatically switching between Generate Mode and Edit Mode when an image is uploaded.
- **Image Generation**: Prompt input, aspect ratio controls (`auto`, `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`), live `fal.operation` progress cards, shimmer loading placeholders, high-res image preview, full-screen lightbox, and one-click download.
- **Image Editing**: Upload PNG/JPEG/WEBP images (button or drag-and-drop), or click **Edit** on any generated image to refine it using natural-language instructions and the approved editing models.
- **Security & Safe Error Handling**: Server-side `FAL_KEY` isolation, Zod input validation, `.env.local`/`.env` support, sanitized error cards (including missing credentials and insufficient credit alerts), and an allowlisted HTTPS download proxy.

---

## Version 2 Future Features

Video models and persistence are intentionally out of scope for Version 1 (the GoStudio.ai key does not include video models). Planned for Version 2:

- **Video generation**
- **Video editing**
- **Advanced creative workflows**
- **User authentication**
- **Saved projects and generation history**
- **Advanced image editing features**

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, `react-markdown`
- **Backend**: Node.js (`>= 22.22`), Express 5, TypeScript, Zod, `dotenv`
- **AI SDK**: Official fal Agent SDK (`@fal-ai/client@1.11.0-alpha.4`)
- **Testing & Quality**: Node Test Runner (`tsx --test`), ESLint 10, TypeScript 6

---

## Approved Model List

CreativeFlow AI enforces these exact six approved GoStudio.ai models on both the frontend selector and backend Zod validator:

### Text-to-Image Generation
- `fal-ai/flux/schnell`
- `fal-ai/flux/dev`
- `google/nano-banana-2.1`
- `openai/gpt-image-2`

### Image Editing
- `google/nano-banana-2.1/edit`
- `openai/gpt-image-2/edit`

---

## Installation Instructions

1. **Prerequisites**:
   - **Node.js** `22.22` or newer (verified with `v24.15.0`)
   - A **fal.ai API key** created with the **`AGENT`** permission preset

2. **Install dependencies**:
   ```bash
   cd creativeflow-ai
   npm install
   ```

---

## Environment Variable Setup

1. Copy `.env.example` to `.env.local` (or `.env`):
   ```bash
   cp .env.example .env.local
   ```
2. Open `.env.local` and set your `FAL_KEY`:
   ```env
   FAL_KEY=your_real_fal_agent_key_here
   PORT=3001
   ```
3. Never commit `.env.local` or `.env` (both are listed in `.gitignore`). The Express backend loads `.env.local` first and falls back to `.env`, keeping `FAL_KEY` strictly on the server.

---

## VS Code Run Instructions (Automatic & Manual)

1. Open the `creativeflow-ai` folder in **VS Code** (`File -> Open Folder... -> creativeflow-ai`).
2. When prompted, allow automatic tasks in VS Code (`Tasks: Allow Automatic Tasks in Folder` — configured in [`.vscode/tasks.json`](.vscode/tasks.json) and [`.vscode/settings.json`](.vscode/settings.json)) so `npm run dev` starts automatically whenever you open the folder in VS Code.
3. You can also press **`F5`** in VS Code (using [`.vscode/launch.json`](.vscode/launch.json)) or run manually in the integrated terminal (`Ctrl + `` `):
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.
4. Or run the production build locally on a single port (`:3001`):
   ```bash
   npm run build
   npm start
   ```
   Open `http://localhost:3001` in your browser.
5. Run verification checks anytime in the VS Code terminal (and automatically on GitHub via [`.github/workflows/ci.yml`](.github/workflows/ci.yml)):
   ```bash
   npm run typecheck
   npm run lint
   npm run build
   npm test
   ```

---

## How to Generate Images

1. On the welcome screen (or in any conversation), confirm no uploaded image is attached so the **Model** bar displays the four text-to-image models (`fal-ai/flux/schnell`, `fal-ai/flux/dev`, `google/nano-banana-2.1`, `openai/gpt-image-2`).
2. Pick a model (or click one of the suggested example cards).
3. Optionally click **Settings** to choose an **Aspect Ratio** (`1:1`, `16:9`, etc.) or toggle **Review before generating**.
4. Enter your prompt and click **Generate** (or press `Enter`).
5. Watch live status updates, answer any agent clarification/approval cards if shown, click the image to open the full-screen preview, or click **Download**.

---

## How to Edit Images

1. Click **Upload image** in the prompt composer (or drag and drop a PNG/JPEG/WEBP image onto the composer), **or** click the **Edit** button on any image already generated in the chat.
2. The app uploads the image securely through the backend (`/api/media/upload` -> fal storage) and switches the model selector to the two approved editing models: `google/nano-banana-2.1/edit` and `openai/gpt-image-2/edit`.
3. Type your natural-language editing instructions (e.g., *"Change the ceramic mug color to forest green and add warm studio shadows"*) and click **Edit Image**.
4. Preview and download the edited image directly from the conversation.

---

## Known Limitations

- **No Video Support in Version 1**: Video generation and video editing are intentionally disabled in Version 1 because the GoStudio.ai key does not include video models.
- **Session-Only History**: Conversations exist in memory during the current browser session; refreshing the page resets threads (database persistence is planned for Version 2).
- **Requires Valid `FAL_KEY`**: Live image generation, image editing, and server-side image storage uploads require a valid `FAL_KEY` with the `AGENT` preset configured in `.env.local` or `.env`.
- **Alpha SDK**: `@fal-ai/client@1.11.0-alpha.4` is an alpha package; upstream Agent API schemas and model availability are subject to fal.ai platform updates.

## Deploy on Vercel

The app is one Vite frontend plus an Express API. On Vercel the frontend is served as static files and the Express app runs as a single serverless function (`api/index.ts`, wired up by `vercel.json`).

1. Push the repo to GitHub and import it at vercel.com → New Project.
2. Leave the framework preset as **Vite** (it is also set in `vercel.json`).
3. Under **Settings → Environment Variables** add `FAL_KEY` (your fal AGENT key, value only) for Production, Preview and Development. Never use a `VITE_` prefix: that would expose the key in the browser.
4. Deploy. **Environment variable changes only apply to a new deployment, so redeploy after adding or changing `FAL_KEY`.**
5. Open `https://<your-app>.vercel.app/api/health` — it should return `"configured": true`.

Vercel notes: generation requests can run up to 300 seconds (`maxDuration` in `vercel.json`); request bodies are limited to 4.5 MB, so uploads are limited to 3 MB; there is no login, so anyone with the link can use your fal credit.


## Login (required for the deployed app)

The deployed app is protected by a login ID and password, so strangers cannot spend the fal credit.
Set these three environment variables in Vercel (Settings, Environment Variables, Production) and redeploy:

| Variable | Purpose |
| --- | --- |
| `APP_USERNAME` | Login ID |
| `APP_PASSWORD` | Password |
| `AUTH_SECRET` | 16+ random characters that sign the session cookie (`openssl rand -hex 32`) |

Without them the production server returns 503 for every API call (fail closed). Locally, leaving them unset skips the login screen.
The session is a signed, HttpOnly cookie that lasts 12 hours; five wrong attempts lock sign-in for a minute.
