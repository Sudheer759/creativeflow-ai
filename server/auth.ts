import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Minimal login for the deployed app.
 *
 * The session is a stateless, HMAC-signed, HttpOnly cookie, so it works on
 * serverless hosts such as Vercel where no memory is shared between requests.
 * Credentials and the signing secret come from environment variables only.
 */

export interface AuthConfig {
  username: string;
  password: string;
  secret: string;
}

export type AuthMode =
  | { mode: "disabled" } // local development with no credentials set
  | { mode: "misconfigured" } // production without credentials: fail closed
  | { mode: "enabled"; config: AuthConfig };

const COOKIE_NAME = "cf_session";
const SESSION_SECONDS = 60 * 60 * 12; // 12 hours
const MAX_FAILS = 5;
const LOCK_MS = 60_000;

export function resolveAuthMode(env: NodeJS.ProcessEnv = process.env): AuthMode {
  const username = env.APP_USERNAME?.trim();
  const password = env.APP_PASSWORD;
  const secret = env.AUTH_SECRET;
  if (username && password && secret && secret.length >= 16) {
    return { mode: "enabled", config: { username, password, secret } };
  }
  const isProduction = Boolean(env.VERCEL) || env.NODE_ENV === "production";
  return isProduction ? { mode: "misconfigured" } : { mode: "disabled" };
}

function sign(value: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  // Hash first so both buffers have equal length and timingSafeEqual is valid.
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

export function createSessionToken(username: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Math.floor(now / 1000) + SESSION_SECONDS }),
  ).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySessionToken(
  token: string | undefined,
  config: AuthConfig,
  now = Date.now(),
): boolean {
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  if (!safeEqual(signature, sign(payload, config.secret))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      u?: string;
      exp?: number;
    };
    return data.u === config.username && typeof data.exp === "number" && data.exp * 1000 > now;
  } catch {
    return false;
  }
}

function cookieHeader(value: string, maxAge: number, secure: boolean): string {
  return [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

function isSecureRequest(req: Request): boolean {
  return req.secure || req.headers["x-forwarded-proto"] === "https";
}

export function createAuth(authMode: AuthMode) {
  // Per-instance brute-force limiter. Best effort on serverless, strict locally.
  const fails = new Map<string, { count: number; until: number }>();

  function isAuthenticated(req: Request): boolean {
    if (authMode.mode === "disabled") return true;
    if (authMode.mode === "misconfigured") return false;
    const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
    return verifySessionToken(token, authMode.config);
  }

  /** Blocks every /api route except the auth routes and the health check. */
  function requireAuth(req: Request, res: Response, next: NextFunction): void {
    if (req.path === "/api/health" || req.path.startsWith("/api/auth/")) {
      next();
      return;
    }
    if (!req.path.startsWith("/api/")) {
      next();
      return;
    }
    if (authMode.mode === "misconfigured") {
      res.status(503).json({
        error: {
          code: "AUTH_NOT_CONFIGURED",
          message: "Login is not configured on the server. Set APP_USERNAME, APP_PASSWORD and AUTH_SECRET.",
        },
      });
      return;
    }
    if (!isAuthenticated(req)) {
      res.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "Please sign in to continue." },
      });
      return;
    }
    next();
  }

  function login(req: Request, res: Response): void {
    if (authMode.mode === "disabled") {
      res.json({ ok: true, authRequired: false });
      return;
    }
    if (authMode.mode === "misconfigured") {
      res.status(503).json({
        error: {
          code: "AUTH_NOT_CONFIGURED",
          message: "Login is not configured on the server.",
        },
      });
      return;
    }
    const key = req.ip ?? "unknown";
    const record = fails.get(key);
    if (record && record.count >= MAX_FAILS && record.until > Date.now()) {
      res.status(429).json({
        error: { code: "TOO_MANY_ATTEMPTS", message: "Too many attempts. Wait a minute and try again." },
      });
      return;
    }

    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const userOk = safeEqual(username, authMode.config.username);
    const passOk = safeEqual(password, authMode.config.password);

    if (!(userOk && passOk)) {
      const count = (record && record.until > Date.now() ? record.count : 0) + 1;
      fails.set(key, { count, until: Date.now() + LOCK_MS });
      res.status(401).json({
        error: { code: "INVALID_CREDENTIALS", message: "Incorrect login ID or password." },
      });
      return;
    }

    fails.delete(key);
    res.setHeader(
      "Set-Cookie",
      cookieHeader(
        createSessionToken(authMode.config.username, authMode.config.secret),
        SESSION_SECONDS,
        isSecureRequest(req),
      ),
    );
    res.json({ ok: true, authRequired: true, username: authMode.config.username });
  }

  function logout(req: Request, res: Response): void {
    res.setHeader("Set-Cookie", cookieHeader("", 0, isSecureRequest(req)));
    res.json({ ok: true });
  }

  function me(req: Request, res: Response): void {
    if (authMode.mode === "disabled") {
      res.json({ authenticated: true, authRequired: false });
      return;
    }
    if (authMode.mode === "misconfigured") {
      res.status(503).json({
        authenticated: false,
        authRequired: true,
        error: { code: "AUTH_NOT_CONFIGURED", message: "Login is not configured on the server." },
      });
      return;
    }
    const ok = isAuthenticated(req);
    res.status(ok ? 200 : 401).json({ authenticated: ok, authRequired: true });
  }

  return { requireAuth, login, logout, me, isAuthenticated };
}
