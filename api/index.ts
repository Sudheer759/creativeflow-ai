/**
 * Vercel entry point.
 *
 * Vercel does not run `server/index.ts` as a long-lived server. Instead, this
 * file exports the same Express app as a serverless function. `vercel.json`
 * rewrites every /api/* request to this function, and Express then handles the
 * original path (/api/health, /api/agent/run, ...).
 *
 * FAL_KEY is read from the Vercel project's Environment Variables (server side).
 * The built frontend (dist/) is served by Vercel's CDN, not by this function.
 */
import { createApp } from "../server/index.js";

export default createApp();
