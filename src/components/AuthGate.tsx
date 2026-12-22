import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Loader2, LogOut, Sparkles } from "lucide-react";

type AuthState = "checking" | "signedOut" | "signedIn" | "unavailable";

const originalFetch = typeof window !== "undefined" ? window.fetch.bind(window) : fetch;

/**
 * Wraps the app. Shows a login screen until the server confirms a valid
 * session cookie. Any 401 from a protected /api call sends the user back here.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>("checking");
  const [authRequired, setAuthRequired] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Global 401 handler so streaming/upload calls also fall back to the login screen.
  useEffect(() => {
    window.fetch = async (input, init) => {
      const res = await originalFetch(input, init);
      const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
      if (res.status === 401 && url.includes("/api/") && !url.includes("/api/auth/")) {
        setState("signedOut");
      }
      return res;
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  useEffect(() => {
    let active = true;
    originalFetch("/api/auth/me", { credentials: "same-origin" })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean;
          authRequired?: boolean;
          error?: { message?: string };
        };
        if (!active) return;
        setAuthRequired(data.authRequired !== false);
        if (res.status === 503) {
          setError(data.error?.message ?? "Login is not configured on the server.");
          setState("unavailable");
        } else {
          setState(data.authenticated ? "signedIn" : "signedOut");
        }
      })
      .catch(() => {
        if (active) {
          setError("Unable to reach the server.");
          setState("unavailable");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setError(null);
      try {
        const res = await originalFetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ username, password }),
        });
        if (res.ok) {
          setPassword("");
          setState("signedIn");
        } else {
          const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          setError(data.error?.message ?? "Sign-in failed.");
        }
      } catch {
        setError("Unable to reach the server.");
      } finally {
        setBusy(false);
      }
    },
    [username, password],
  );

  const onLogout = useCallback(async () => {
    await originalFetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    setState("signedOut");
  }, []);

  if (state === "signedIn") {
    return (
      <>
        {children}
        {authRequired && (
          <button
            type="button"
            onClick={onLogout}
            className="fixed right-3 top-3 z-50 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-zinc-300 backdrop-blur transition hover:bg-zinc-800 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        )}
      </>
    );
  }

  return (
    <div className="studio-bg flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl backdrop-blur">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold leading-tight">CreativeFlow AI</h1>
            <p className="text-xs text-zinc-400">Sign in to use the image studio</p>
          </div>
        </div>

        {state === "checking" ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking session…
          </div>
        ) : state === "unavailable" ? (
          <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
            {error}
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3.5">
            <label className="block text-xs font-medium text-zinc-300">
              Login ID
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                required
                className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-violet-400"
              />
            </label>
            <label className="block text-xs font-medium text-zinc-300">
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-violet-400"
              />
            </label>
            {error && (
              <p role="alert" className="text-xs text-rose-300">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Sign in
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
