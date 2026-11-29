import { useCallback, useEffect, useMemo, useState } from "react";
import type { AppState, MutationResponse, StateResponse, Theme } from "../types";
import { Alert, Card, Metric, Pill, ThemeToggle } from "../components/ui";
import DashboardTab from "../tabs/DashboardTab";
import ProfileTab from "../tabs/ProfileTab";
import RequirementsTab from "../tabs/RequirementsTab";
import GapTab from "../tabs/GapTab";
import RoadmapTab from "../tabs/RoadmapTab";
import AssessmentTab from "../tabs/AssessmentTab";
import MentorTab from "../tabs/MentorTab";

const TABS = [
  "Dashboard",
  "Profile",
  "Requirements",
  "Gap",
  "Roadmap",
  "Assessment",
  "Mentor",
] as const;
type Tab = (typeof TABS)[number];

function isProfileComplete(state: AppState): boolean {
  const p = state.profile;
  return Boolean((p.target_role ?? "").trim() && (p.name ?? "").trim());
}

export default function AppShell({
  data,
  theme,
  onThemeChange,
  onLogout,
}: {
  data: StateResponse;
  theme: Theme;
  onThemeChange: (t: Theme) => void;
  onLogout: () => Promise<void>;
}) {
  const [view, setView] = useState<StateResponse>(data);
  const [tab, setTab] = useState<Tab>("Dashboard");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setView(data), [data]);

  const state = view.state;
  const profileReady = view.profile_ready;

  // After any mutation, merge the server's new state into the local view.
  const applyMutation = (resp: MutationResponse) => {
    setView((prev) => ({
      ...prev,
      state: resp.state,
      latest_explanation: resp.latest_explanation,
      profile_ready: isProfileComplete(resp.state),
    }));
    if (resp.error) {
      setError(resp.error);
      setNotice(null);
    } else {
      setError(null);
    }
  };

  const clearFlash = useCallback(() => {
    setNotice(null);
    setError(null);
  }, []);

  const onProfileSaved = (resp: MutationResponse, goToDashboard = false) => {
    applyMutation(resp);
    if (!resp.error) {
      setNotice("Profile saved successfully. Your personalized roadmap is ready.");
      if (goToDashboard && isProfileComplete(resp.state)) setTab("Dashboard");
    }
  };

  const profile = state.profile;
  const targetRole = profile.target_role || "Not set";
  const targetCompany = profile.target_company || "Any company";
  const modeLabel = view.fixture_mode ? "Sample fixture" : "Authenticated account";

  const logEntries = useMemo(() => [...state.log].slice(-30).reverse(), [state.log]);

  return (
    <div className="flex min-h-screen">
      {/* ------------------------------------------------ sidebar */}
      <aside className="sf-scroll sticky top-0 h-screen w-72 shrink-0 overflow-y-auto overscroll-contain border-r border-[var(--sf-border)] bg-[var(--sf-bg-2)] px-4 py-5">
        <div className="shrink-0">
          <h1 className="sf-brand">SkillForce</h1>
          <p className="sf-muted mb-4">Agentic Career Acceleration &amp; Upskilling Platform</p>

          <div className="mt-1">
            <ThemeToggle theme={theme} onChange={onThemeChange} />
          </div>

          <div className="mt-4">
            <Pill>{modeLabel}</Pill>
          </div>

          <Card className="mt-4 p-4">
            <div className="text-sm">
              <div className="font-semibold">Learner</div>
              <div className="mb-2 text-[var(--sf-text)]">{profile.name || view.username}</div>
              <div className="font-semibold">Account</div>
              <div className="mb-2 break-all">{view.username}</div>
              <div className="font-semibold">Target</div>
              <div className="break-words">
                {targetRole} · {targetCompany}
              </div>
            </div>
            {state.gap && (
              <div className="mt-3">
                <Metric
                  label="Readiness"
                  value={`${Number(state.gap.match_percent).toLocaleString()}%`}
                />
              </div>
            )}
          </Card>

          {!view.fixture_mode && (
            <button className="sf-btn mt-4 w-full" onClick={() => void onLogout()}>
              Log out
            </button>
          )}

          <hr className="my-4 border-[var(--sf-border)]" />

          <h2 className="sf-subsection-title">Agent Activity Log</h2>
          <p className="sf-muted mb-2">Real-time audit log of agent operations (newest first).</p>
        </div>

        <div className="sf-scroll mt-2 min-h-[14rem] space-y-2 pr-1">
          {logEntries.length === 0 && (
            <p className="sf-muted">No agent activity logged yet.</p>
          )}
          {logEntries.map((entry, idx) => (
            <Card key={`${entry.timestamp}-${idx}`} className="p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <code className="font-bold text-[var(--sf-accent)]">{entry.agent}</code>
                <span className="text-xs text-[var(--sf-muted)]">
                  {entry.timestamp ? entry.timestamp.slice(0, 19).replace("T", " ") : ""}
                </span>
              </div>
              <div className="mt-1 italic text-[var(--sf-muted)]">{entry.action}</div>
              <div className="mt-0.5 break-words">{entry.reason}</div>
            </Card>
          ))}
          {state.log.length > 30 && (
            <p className="sf-muted">Showing latest 30 of {state.log.length} log entries.</p>
          )}
        </div>
      </aside>

      {/* ------------------------------------------------ main */}
      <main className="min-w-0 flex-1 px-6 py-8 lg:px-10">
        <div className="mx-auto w-full max-w-[1440px]">
          <h1 className="mb-1">SkillForce: Career Accelerator</h1>
          <p className="sf-muted mb-7">
            Analyze your profile, close skill gaps, and adapt your roadmap with confidence.
          </p>

          {notice && (
            <div className="mb-4">
              <Alert kind="success">{notice}</Alert>
            </div>
          )}
          {error && (
            <div className="mb-4">
              <Alert kind="error">{error}</Alert>
            </div>
          )}

          {!profileReady ? (
            <>
              <Alert kind="info">
                Complete your profile first to unlock your personalized dashboard, requirements,
                gap analysis, and roadmap. Add your name and target role (skills are optional), then
                click <strong>Save Profile</strong>.
              </Alert>
              <div className="mt-6">
                <ProfileTab
                  state={state}
                  userId={view.username}
                  onDone={(resp) => onProfileSaved(resp, true)}
                  clearFlash={clearFlash}
                />
              </div>
            </>
          ) : (
            <>
              <nav className="flex flex-wrap gap-2 border-b border-[var(--sf-border)] pb-2">
                {TABS.map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setTab(t);
                      clearFlash();
                    }}
                    className={`rounded-t-lg px-4 py-2.5 text-sm font-semibold transition ${
                      tab === t
                        ? "border-b-2 border-[var(--sf-tab-active)] text-[var(--sf-tab-active)]"
                        : "text-[var(--sf-muted)] hover:text-[var(--sf-text)]"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </nav>

              <div className="mt-6">
                {tab === "Dashboard" && <DashboardTab state={state} />}
                {tab === "Profile" && (
                  <ProfileTab
                    state={state}
                    userId={view.username}
                    onDone={(resp) => onProfileSaved(resp)}
                    clearFlash={clearFlash}
                  />
                )}
                {tab === "Requirements" && <RequirementsTab state={state} />}
                {tab === "Gap" && <GapTab state={state} />}
                {tab === "Roadmap" && <RoadmapTab state={state} />}
                {tab === "Assessment" && (
                  <AssessmentTab
                    state={state}
                    explanation={view.latest_explanation}
                    onDone={(resp) => {
                      applyMutation(resp);
                      setNotice(null);
                    }}
                    clearFlash={clearFlash}
                  />
                )}
                {tab === "Mentor" && (
                  <MentorTab
                    state={state}
                    explanation={view.latest_explanation}
                    onDone={(resp) => {
                      applyMutation(resp);
                      setNotice(null);
                    }}
                    clearFlash={clearFlash}
                  />
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
