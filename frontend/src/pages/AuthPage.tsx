import { useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { SessionResponse } from "../types";
import { Alert, Card } from "../components/ui";
import { Brand } from "../components/Brand";
import { Icon } from "../components/icons";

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
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-[var(--sf-faint)] transition hover:text-[var(--sf-heading)]"
          onClick={onToggle}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={visible}
        >
          <Icon name={visible ? "eyeOff" : "eye"} size={15} />
        </button>
      </div>
    </div>
  );
}

const STEPS = [
  {
    title: "Set the target",
    body: "Name a role and a company. The ledger pulls the requirement sheet it expects.",
  },
  {
    title: "Read the distance",
    body: "See every skill as current versus required, ordered by how much the role depends on it.",
  },
  {
    title: "Work the route",
    body: "Follow checkpoints, practise with scored lessons, and keep the record current.",
  },
];

const SPECIMEN = [
  { skill: "Python", current: 3, required: 4 },
  { skill: "SQL", current: 3, required: 4 },
  { skill: "HTML", current: 2, required: 3 },
  { skill: "JavaScript", current: 2, required: 4 },
];

/** Authentication screen for sign in, account creation, and local demo access. */
export default function AuthPage({
  onAuthed,
  fixtureMode,
}: {
  onAuthed: (session: SessionResponse) => void;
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
    <div className="min-h-screen">
      <div className="mx-auto flex min-h-screen w-full max-w-[1280px] flex-col px-5 py-6 sm:px-8 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sf-border)] pb-4">
          <Brand />
          <p className="sf-mono text-[0.6rem] uppercase tracking-[0.16em] text-[var(--sf-faint)]">
            Career ledger · {fixtureMode ? "sample fixture" : "private workspace"}
          </p>
        </header>

        <div className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16 lg:py-14">
          <section className="max-w-2xl">
            <p className="sf-kicker mb-3">Read the role. Close the distance.</p>
            <h1 className="sf-display">
              A target role,
              <br />
              turned into a route
              <br />
              you can follow.
            </h1>
            <p className="mt-5 max-w-xl text-[0.95rem] leading-relaxed text-[var(--sf-muted)]">
              SkillForce turns a job title into a requirement sheet, an honest gap report, and an
              ordered learning plan — then keeps score as you close it.
            </p>

            <figure className="mt-8 border-y border-[var(--sf-border)] py-4">
              <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <span className="sf-eyebrow">Specimen · Full Stack Developer</span>
                <span className="sf-mono text-[0.58rem] uppercase tracking-[0.12em] text-[var(--sf-faint)]">
                  current → required
                </span>
              </figcaption>
              <div className="space-y-2.5">
                {SPECIMEN.map((row) => (
                  <div
                    key={row.skill}
                    className="grid grid-cols-[4.6rem_minmax(0,1fr)_3rem] items-center gap-3"
                  >
                    <span className="truncate text-[0.78rem] font-medium text-[var(--sf-heading)]">
                      {row.skill}
                    </span>
                    <span className="relative block h-3" aria-hidden="true">
                      <span className="absolute inset-x-0 top-1/2 h-px bg-[var(--sf-border-soft)]" />
                      <span
                        className="absolute top-1/2 h-[3px] -translate-y-1/2 bg-[var(--sf-accent)] opacity-50"
                        style={{
                          left: `${(row.current / 5) * 100}%`,
                          width: `${((row.required - row.current) / 5) * 100}%`,
                        }}
                      />
                      <span
                        className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--sf-data)]"
                        style={{ left: `${(row.current / 5) * 100}%` }}
                      />
                      <span
                        className="absolute top-1/2 h-3.5 w-[3px] -translate-x-1/2 -translate-y-1/2 bg-[var(--sf-accent)]"
                        style={{ left: `${(row.required / 5) * 100}%` }}
                      />
                    </span>
                    <span className="sf-mono text-right text-[0.64rem] text-[var(--sf-muted)]">
                      {row.current} → {row.required}
                    </span>
                  </div>
                ))}
              </div>
            </figure>

            <ol className="mt-7 space-y-0">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-4 border-b border-[var(--sf-border-soft)] py-3">
                  <span className="sf-mono w-6 shrink-0 pt-0.5 text-[0.62rem] font-medium text-[var(--sf-accent-ink)]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <p className="text-[0.84rem] font-medium text-[var(--sf-heading)]">{step.title}</p>
                    <p className="mt-0.5 text-[0.8rem] leading-relaxed text-[var(--sf-muted)]">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="w-full lg:max-w-md lg:justify-self-end">
            <Card className="p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="sf-eyebrow">Access</p>
                  <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[var(--sf-heading)]">
                    {tab === "login" ? "Sign in" : "Create account"}
                  </h2>
                </div>
                <span className="sf-mono text-[0.58rem] uppercase tracking-[0.12em] text-[var(--sf-faint)]">
                  {tab === "login" ? "Returning" : "New"}
                </span>
              </div>

              <div className="mt-4 flex gap-4 border-b border-[var(--sf-border-soft)]">
                {(["login", "signup"] as const).map((option) => (
                  <button
                    key={option}
                    onClick={() => {
                      setTab(option);
                      setError(null);
                    }}
                    aria-pressed={tab === option}
                    className={`-mb-px border-b-2 pb-2 text-[0.74rem] font-medium transition ${
                      tab === option
                        ? "border-[var(--sf-accent)] text-[var(--sf-heading)]"
                        : "border-transparent text-[var(--sf-muted)] hover:text-[var(--sf-text)]"
                    }`}
                  >
                    {option === "login" ? "Sign in" : "Create account"}
                  </button>
                ))}
              </div>

              <div className="mt-5">
                {error && (
                  <div className="mb-4">
                    <Alert kind="error">{error}</Alert>
                  </div>
                )}

                {tab === "login" ? (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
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
                        onChange={(event) => setLoginUser(event.target.value)}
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
                      onToggle={() => setShowLoginPass((value) => !value)}
                    />
                    <button className="sf-btn sf-btn-primary w-full" disabled={busy} type="submit">
                      {busy ? "Signing in…" : "Sign in"}
                      <Icon name="arrowRight" size={13} />
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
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
                        onChange={(event) => setSignUser(event.target.value)}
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
                      onToggle={() => setShowSignPass((value) => !value)}
                    />
                    <PasswordField
                      id="signup-confirm"
                      label="Confirm password"
                      value={signConfirm}
                      onChange={setSignConfirm}
                      autoComplete="new-password"
                      visible={showConfirmPass}
                      onToggle={() => setShowConfirmPass((value) => !value)}
                    />
                    <button className="sf-btn sf-btn-primary w-full" disabled={busy} type="submit">
                      {busy ? "Creating account…" : "Create account"}
                      <Icon name="arrowRight" size={13} />
                    </button>
                  </form>
                )}
              </div>

              {fixtureMode && (
                <div className="mt-5 border-t border-[var(--sf-border-soft)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="sf-eyebrow">Sample profile</p>
                      <p className="mt-0.5 text-[0.76rem] text-[var(--sf-muted)]">
                        Open a fully populated ledger, no setup.
                      </p>
                    </div>
                    <button className="sf-btn sf-btn-sm shrink-0" onClick={() => void demo()} disabled={busy}>
                      Use demo
                      <Icon name="arrowUpRight" size={11} />
                    </button>
                  </div>
                </div>
              )}
            </Card>

            <p className="mt-3 text-center sf-mono text-[0.56rem] uppercase tracking-[0.14em] text-[var(--sf-faint)]">
              Sessions are private · stored locally
            </p>
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sf-border-soft)] pt-3">
          <p className="sf-mono text-[0.56rem] uppercase tracking-[0.14em] text-[var(--sf-faint)]">
            SkillForce · career ledger
          </p>
          <p className="sf-mono text-[0.56rem] uppercase tracking-[0.14em] text-[var(--sf-faint)]">
            Requirements · gaps · roadmap · evidence
          </p>
        </footer>
      </div>
    </div>
  );
}
