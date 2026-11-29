import { useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { SessionResponse } from "../types";
import { Alert, Card } from "../components/ui";

function EyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {visible ? (
        <>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      ) : (
        <>
          <path d="M3 3l18 18" />
          <path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.7" />
          <path d="M6.2 6.2A17 17 0 0 0 2 12s3.5 6 10 6a10.7 10.7 0 0 0 4-.8" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </>
      )}
    </svg>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  visible,
  onToggle,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  placeholder?: string;
  visible: boolean;
  onToggle: () => void;
}) {
  return (
    <div>
      <label className="sf-label" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className="sf-input sf-input-password"
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[var(--sf-muted)] transition hover:text-[var(--sf-accent)]"
          onClick={onToggle}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={visible}
        >
          <EyeIcon visible={visible} />
        </button>
      </div>
    </div>
  );
}

const STEPS = [
  "Set your target role and record what you already know.",
  "See the skills your target role expects and where you stand.",
  "Follow a step-by-step roadmap and track your progress.",
];

/** Authentication screen for sign in, account creation, and local demo access. */
export default function AuthPage({
  onAuthed,
  fixtureMode,
}: {
  onAuthed: (s: SessionResponse) => void;
  fixtureMode: boolean;
}) {
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [signUser, setSignUser] = useState("");
  const [signPass, setSignPass] = useState("");
  const [signConfirm, setSignConfirm] = useState("");

  const [showLoginPass, setShowLoginPass] = useState(false);
  const [showSignPass, setShowSignPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  async function finish(fn: () => Promise<SessionResponse>) {
    setBusy(true);
    setError(null);
    try {
      const session = await fn();
      onAuthed(session);
    } catch (e) {
      setError(apiErrorMessage(e, "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  const signIn = () => {
    if (!loginUser.trim() || !loginPass) {
      setError("Please enter both username and password.");
      return;
    }
    return finish(() =>
      api.post<SessionResponse>("/auth/login", {
        username: loginUser.trim(),
        password: loginPass,
      }),
    );
  };

  const signUp = () => {
    if (!signUser.trim()) {
      setError("Please choose a username.");
      return;
    }
    if (signPass.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (signPass !== signConfirm) {
      setError("Passwords do not match.");
      return;
    }
    return finish(() =>
      api.post<SessionResponse>("/auth/signup", {
        username: signUser.trim(),
        password: signPass,
      }),
    );
  };

  const demo = () => void finish(() => api.post<SessionResponse>("/auth/demo"));

  return (
    <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-5 sm:py-14 lg:px-8">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-96"
        style={{
          backgroundImage:
            "radial-gradient(circle at 68% 0%, rgba(111,155,234,0.14), transparent 58%)",
        }}
      />

      <div className="relative grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <section className="order-2 space-y-4 lg:order-1">
          <div>
            <p className="sf-eyebrow">SkillForce</p>
            <h1>A career plan built around your target role.</h1>
            <p className="sf-muted mt-1 max-w-xl">
              See the skills you need, find the gaps, and work through a clear plan.
            </p>
          </div>

          <Card className="p-4">
            <p className="sf-eyebrow">How it works</p>
            <h2 className="sf-section-title mb-3">From profile to plan</h2>
            <ol className="space-y-3">
              {STEPS.map((step, i) => (
                <li key={step} className="flex gap-3 text-sm">
                  <span className="sf-mono grid h-6 w-6 shrink-0 place-items-center rounded border border-[var(--sf-border)] bg-[var(--sf-surface-strong)] text-[10px] text-[var(--sf-accent)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </Card>

          {fixtureMode && (
            <Card className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="sf-eyebrow">Demo account</p>
                  <h2 className="sf-section-title">Open the sample profile</h2>
                  <p className="sf-muted mt-1 text-xs">No setup needed.</p>
                </div>
                <button
                  className="sf-btn shrink-0"
                  onClick={() => void demo()}
                  disabled={busy}
                >
                  Use demo account
                </button>
              </div>
            </Card>
          )}
        </section>

        <Card className="order-1 p-5 sm:p-6 lg:order-2">
          <div className="mb-4">
            <h2 className="sf-page-title">Welcome to SkillForce</h2>
            <p className="sf-muted text-xs">Sign in or create an account to continue.</p>
          </div>

          <div className="flex gap-2 border-b border-[var(--sf-border-soft)] pb-3">
            {(["login", "signup"] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTab(t);
                  setError(null);
                }}
                className={`rounded px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition ${
                  tab === t
                    ? "bg-[var(--sf-pill-bg)] text-[var(--sf-tab-active)]"
                    : "text-[var(--sf-muted)] hover:text-[var(--sf-text)]"
                }`}
              >
                {t === "login" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <div className="mt-5 space-y-4">
            {error && <Alert kind="error">{error}</Alert>}

            {tab === "login" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void signIn();
                }}
                className="space-y-4"
              >
                <div>
                  <label className="sf-label" htmlFor="login-username">
                    Username
                  </label>
                  <input
                    id="login-username"
                    className="sf-input"
                    placeholder="e.g. aarav"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    autoComplete="username"
                  />
                </div>
                <PasswordField
                  id="login-password"
                  label="Password"
                  value={loginPass}
                  onChange={setLoginPass}
                  autoComplete="current-password"
                  visible={showLoginPass}
                  onToggle={() => setShowLoginPass((v) => !v)}
                />
                <button className="sf-btn sf-btn-primary w-full" disabled={busy} type="submit">
                  {busy ? "Signing in..." : "Sign in"}
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void signUp();
                }}
                className="space-y-4"
              >
                <div>
                  <label className="sf-label" htmlFor="signup-username">
                    Username
                  </label>
                  <input
                    id="signup-username"
                    className="sf-input"
                    placeholder="Choose a username"
                    value={signUser}
                    onChange={(e) => setSignUser(e.target.value)}
                    autoComplete="username"
                  />
                </div>
                <PasswordField
                  id="signup-password"
                  label="Password"
                  value={signPass}
                  onChange={setSignPass}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                  visible={showSignPass}
                  onToggle={() => setShowSignPass((v) => !v)}
                />
                <PasswordField
                  id="signup-confirm"
                  label="Confirm password"
                  value={signConfirm}
                  onChange={setSignConfirm}
                  autoComplete="new-password"
                  visible={showConfirmPass}
                  onToggle={() => setShowConfirmPass((v) => !v)}
                />
                <button className="sf-btn sf-btn-primary w-full" disabled={busy} type="submit">
                  {busy ? "Creating account..." : "Create account"}
                </button>
              </form>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
