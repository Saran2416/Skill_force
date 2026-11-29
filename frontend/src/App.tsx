import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { SessionResponse, StateResponse } from "./types";
import AuthPage from "./pages/AuthPage";
import AppShell from "./shell/AppShell";
import { Spinner } from "./components/ui";

export default function App() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [data, setData] = useState<StateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatal, setFatal] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await api.get<StateResponse>("/state");
      setData(next);
      setFatal(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setSession(null);
        setData(null);
        setFatal(null);
      } else {
        setFatal(e instanceof Error ? e.message : "Failed to load your session.");
      }
    }
  }, []);

  // Bootstrap: is there an existing session (cookie or auto-auth)?
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await api.get<SessionResponse>("/auth/session");
        if (cancelled) return;
        setSession(s);
        if (s.username) await refresh();
      } catch (e) {
        if (!cancelled) setFatal(e instanceof Error ? e.message : "Cannot reach the API.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const onAuthed = useCallback(
    async (s: SessionResponse) => {
      setSession(s);
      await refresh();
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      /* clearing locally is enough */
    }
    setSession(null);
    setData(null);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Loading SkillForce..." />
      </div>
    );
  }

  if (fatal) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="sf-card max-w-lg p-6 text-center">
          <h2 className="sf-section-title">SkillForce is unavailable</h2>
          <p className="sf-muted mt-2">{fatal}</p>
          <button className="sf-btn sf-btn-primary mt-4" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!session?.username || !data) {
    return <AuthPage onAuthed={onAuthed} fixtureMode={session?.fixture_mode ?? false} />;
  }

  return <AppShell data={data} onLogout={logout} />;
}
