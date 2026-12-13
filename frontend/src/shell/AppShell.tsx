import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AppState,
  GamificationMutationResponse,
  MutationResponse,
  StateResponse,
} from "../types";
import { Alert, Card, Metric, Pill } from "../components/ui";
import { HeartsBar, LeagueBadge, StreakFlame, XPCounter } from "../components/gamification";
import { api, apiErrorMessage } from "../api";
import DashboardTab from "../tabs/DashboardTab";
import ProfileTab from "../tabs/ProfileTab";
import RequirementsTab from "../tabs/RequirementsTab";
import GapTab from "../tabs/GapTab";
import RoadmapTab from "../tabs/RoadmapTab";
import AssessmentTab from "../tabs/AssessmentTab";
import MentorTab from "../tabs/MentorTab";
import LearnTab from "../tabs/LearnTab";
import CatalogTab from "../tabs/CatalogTab";
import OnboardingTab from "../tabs/OnboardingTab";

const TABS = [
  "Dashboard",
  "Learn",
  "Catalogue",
  "Profile",
  "Requirements",
  "Gap",
  "Roadmap",
  "Assessment",
  "Mentor",
] as const;
type Tab = (typeof TABS)[number];

const LOG_LABELS: Record<string, string> = {
  system: "Setup",
  company_intel: "Requirements",
  planner: "Roadmap",
  assessor: "Assessment",
  mentor: "Mentor",
  gamification: "Progress",
  learning: "Learning",
};

function isProfileComplete(state: AppState): boolean {
  const p = state.profile;
  return Boolean((p.target_role ?? "").trim() && (p.name ?? "").trim());
}

export default function AppShell({
  data,
  onLogout,
}: {
  data: StateResponse;
  onLogout: () => Promise<void>;
}) {
  const [view, setView] = useState<StateResponse>(data);
  const [tab, setTab] = useState<Tab>("Dashboard");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [learnSkill, setLearnSkill] = useState<string | null>(null);
  const dailyLoginRef = useRef<string | null>(null);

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

  const selectTab = (next: Tab) => {
    setTab(next);
    clearFlash();
    setMobileNavOpen(false);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  const openLearn = (skill?: string) => {
    setLearnSkill(skill?.trim() ? skill : null);
    selectTab("Learn");
  };

  const handleNav = (next: Tab) => {
    if (next === "Learn") setLearnSkill(null);
    selectTab(next);
  };

  const navigate = (next: string) => {
    if ((TABS as readonly string[]).includes(next)) {
      selectTab(next as Tab);
    }
  };

  // Award the daily check-in once per browser day. The server is idempotent,
  // so this is a convenience guard that avoids an extra round-trip.
  useEffect(() => {
    if (!profileReady) return;
    const day = new Date().toISOString().slice(0, 10);
    const key = `sf-daily-login:${view.username}:${day}`;
    if (window.localStorage.getItem(key)) return;
    if (dailyLoginRef.current === key) return;
    dailyLoginRef.current = key;
    let cancelled = false;
    api
      .post<GamificationMutationResponse>("/gamification/daily-login")
      .then((resp) => {
        if (cancelled) return;
        applyMutation(resp);
        window.localStorage.setItem(key, "1");
        if (resp.bonus.is_new_day && resp.bonus.awarded > 0) {
          setNotice(
            `Daily check-in: +${resp.bonus.awarded} XP · ${resp.bonus.streak}-day streak`,
          );
        }
      })
      .catch(() => {
        /* Offline or signed out: the next load will retry. */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileReady, view.username]);

  const setGoal = async (role: string): Promise<boolean> => {
    clearFlash();
    try {
      const resp = await api.post<MutationResponse>("/profile/goal", { target_role: role });
      applyMutation(resp);
      if (resp.error) {
        setError(resp.error);
        return false;
      }
      setNotice(`Goal updated to ${role}. Your roadmap has been refreshed.`);
      return true;
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to set the career goal."));
      return false;
    }
  };

  const onProfileSaved = (resp: MutationResponse, goToDashboard = false) => {
    applyMutation(resp);
    if (!resp.error) {
      setNotice("Profile saved. Your personalized roadmap is ready.");
      if (goToDashboard && isProfileComplete(resp.state)) setTab("Dashboard");
    }
  };

  const profile = state.profile;
  const targetRole = profile.target_role || "Not set";
  const targetCompany = profile.target_company || "Any company";
  const modeLabel = view.fixture_mode ? "Sample fixture" : "Authenticated";

  const logEntries = useMemo(() => [...state.log].slice(-30).reverse(), [state.log]);

  return (
    <div className="min-h-screen lg:flex">
      {/* ------------------------------------------------ mobile top bar */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[var(--sf-border-soft)] bg-[var(--sf-bg-2)] px-4 py-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded border border-[var(--sf-accent)] bg-[var(--sf-pill-bg)] font-mono text-[10px] font-bold text-[var(--sf-accent)]">
            SF
          </span>
          <div className="min-w-0">
            <h1 className="sf-brand truncate">SkillForce</h1>
            <p className="sf-eyebrow truncate">{tab}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            className="sf-btn px-3 py-1.5 text-xs"
            onClick={() => void onLogout()}
            aria-label="Log out of SkillForce"
          >
            Log out
          </button>
          <button
            className="sf-btn px-3 py-1.5 text-xs"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation and activity log"
          >
            Menu
          </button>
        </div>
      </div>

      {mobileNavOpen && (
        <button
          className="fixed inset-0 z-30 bg-black/70 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
        />
      )}

      {/* ------------------------------------------------ control rail */}
      <aside
        className={`sf-scroll fixed inset-y-0 left-0 z-40 flex h-screen w-[min(18rem,85vw)] shrink-0 flex-col overflow-y-auto overscroll-contain border-r border-[var(--sf-border-soft)] bg-[var(--sf-bg-2)] px-3 py-4 transition-transform duration-200 lg:static lg:z-auto lg:w-64 lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded border border-[var(--sf-accent)] bg-[var(--sf-pill-bg)] font-mono text-[10px] font-bold tracking-wide text-[var(--sf-accent)]">
              SF
            </span>
            <div className="min-w-0">
              <h1 className="sf-brand">SkillForce</h1>
              <p className="sf-eyebrow">Career workspace</p>
            </div>
            <button
              className="sf-btn ml-auto px-2 py-1 text-xs lg:hidden"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
            >
              Close
            </button>
          </div>

          <div className="mt-4">
            <Pill>{modeLabel}</Pill>
          </div>

          {profileReady && (
            <div className="mt-5">
              <p className="sf-eyebrow mb-2">Navigation</p>
              <nav className="space-y-0.5">
                {TABS.map((item, index) => (
                  <button
                    key={item}
                    onClick={() => handleNav(item)}
                    className={`sf-nav-item ${tab === item ? "is-active" : ""}`}
                  >
                    <span className="sf-nav-index">{String(index + 1).padStart(2, "0")}</span>
                    {item}
                  </button>
                ))}
              </nav>
            </div>
          )}

          <hr className="my-4 border-[var(--sf-border-soft)]" />

          <p className="sf-eyebrow mb-2">Account</p>
          <Card className="p-3">
            <div className="space-y-2 text-xs">
              <div>
                <p className="sf-eyebrow">Name</p>
                <p className="truncate font-medium">{profile.name || view.username}</p>
              </div>
              <div>
                <p className="sf-eyebrow">Account</p>
                <p className="sf-mono break-all text-[11px]">{view.username}</p>
              </div>
              <div>
                <p className="sf-eyebrow">Target</p>
                <p className="break-words font-medium">{targetRole}</p>
                <p className="sf-muted text-[11px]">{targetCompany}</p>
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
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--sf-border-soft)] pt-3">
              <XPCounter value={state.gamification.xp} />
              <StreakFlame streak={state.gamification.streak} />
              <HeartsBar hearts={state.gamification.hearts} compact />
            </div>
            <div className="mt-2">
              <LeagueBadge league={state.gamification.league} />
            </div>
          </Card>

          <button className="sf-btn mt-3 w-full" onClick={() => void onLogout()}>
            Log out
          </button>

          <hr className="my-4 border-[var(--sf-border-soft)]" />

          <p className="sf-eyebrow">Recent activity</p>
          <p className="sf-muted mt-1 text-[11px]">Latest updates from your plan.</p>
        </div>

        <div className="sf-scroll mt-2 min-h-[12rem] flex-1 space-y-1.5 pr-1">
          {logEntries.length === 0 && (
            <p className="sf-muted text-xs">No activity logged yet.</p>
          )}
          {logEntries.map((entry, idx) => (
            <Card
              key={
                entry.timestamp
                  ? `${entry.timestamp}-${entry.agent}-${entry.action}`
                  : `${entry.agent}-${entry.action}-${idx}`
              }
              className="p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--sf-accent)]">
                  {LOG_LABELS[entry.agent] ?? entry.agent.replaceAll("_", " ")}
                </span>
                <span className="sf-mono text-[9px] text-[var(--sf-muted)]">
                  {entry.timestamp ? entry.timestamp.slice(0, 19).replace("T", " ") : ""}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium">{entry.action}</p>
              <p className="sf-muted mt-0.5 break-words text-[11px] leading-snug">{entry.reason}</p>
            </Card>
          ))}
          {state.log.length > 30 && (
            <p className="sf-muted text-[11px]">
              Showing latest 30 of {state.log.length} entries.
            </p>
          )}
        </div>
      </aside>

      {/* ------------------------------------------------ workspace */}
      <main className="min-w-0 flex-1 px-4 pb-24 pt-4 lg:px-8 lg:pb-6 lg:pt-6">
        <div className="mx-auto w-full max-w-[1500px]">
          <header className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--sf-border-soft)] pb-4">
            <div>
              <p className="sf-eyebrow">SkillForce</p>
              <h1>Your career workspace</h1>
              <p className="sf-muted">Review your profile, gaps, and plan.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="hidden items-center gap-2 sm:flex">
                <XPCounter value={state.gamification.xp} />
                <StreakFlame streak={state.gamification.streak} />
                <HeartsBar hearts={state.gamification.hearts} compact />
                <LeagueBadge league={state.gamification.league} />
              </span>
              <span className="sf-mono text-[11px] text-[var(--sf-muted)]">{targetRole}</span>
              <button
                className="sf-btn px-3 py-1.5 text-xs"
                onClick={() => void onLogout()}
                aria-label="Log out of SkillForce"
              >
                Log out
              </button>
            </div>
          </header>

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
              <OnboardingTab
                state={state}
                userId={view.username}
                onDone={(resp) => onProfileSaved(resp, true)}
                clearFlash={clearFlash}
              />
            </>
          ) : (
            <div className="mt-1">
              {tab === "Dashboard" && (
                <DashboardTab
                  state={state}
                  onDone={(resp) => {
                    applyMutation(resp);
                    setNotice(null);
                  }}
                />
              )}
              {tab === "Learn" && (
                <LearnTab
                  key={learnSkill ?? "auto"}
                  state={state}
                  initialSkill={learnSkill}
                  onDone={(resp) => {
                    applyMutation(resp);
                    setNotice(null);
                  }}
                  onNavigate={navigate}
                />
              )}
              {tab === "Catalogue" && (
                <CatalogTab
                  currentRole={profile.target_role ?? ""}
                  onSetGoal={setGoal}
                  onPracticeSkill={(skill) => openLearn(skill)}
                  clearFlash={clearFlash}
                />
              )}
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
          )}
        </div>
      </main>

      {/* ------------------------------------------------ mobile tab bar */}
      {profileReady && (
        <nav className="sf-scroll fixed inset-x-0 bottom-0 z-20 flex gap-1 overflow-x-auto border-t border-[var(--sf-border-soft)] bg-[var(--sf-bg-2)] px-2 py-2 lg:hidden">
          {TABS.map((item) => (
            <button
              key={item}
              onClick={() => handleNav(item)}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === item
                  ? "bg-[var(--sf-pill-bg)] text-[var(--sf-heading)]"
                  : "text-[var(--sf-muted)] hover:text-[var(--sf-text)]"
              }`}
            >
              {item}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
