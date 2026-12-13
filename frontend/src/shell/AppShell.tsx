import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AppState,
  GamificationMutationResponse,
  MutationResponse,
  StateResponse,
} from "../types";
import { Alert } from "../components/ui";
import { HeartsBar, LeagueBadge, StreakFlame, XPCounter } from "../components/gamification";
import { Brand, BrandMark } from "../components/Brand";
import { Icon, type IconName } from "../components/icons";
import { api, apiErrorMessage } from "../api";
import DashboardTab from "../tabs/DashboardTab";
import ProfileTab from "../tabs/ProfileTab";
import RequirementsTab from "../tabs/RequirementsTab";
import GapTab from "../tabs/GapTab";
import RoadmapTab from "../tabs/RoadmapTab";
import AssessmentTab from "../tabs/AssessmentTab";
import MentorTab from "../tabs/MentorTab";
import InterviewTab from "../tabs/InterviewTab";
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
  "Interview",
  "Mentor",
] as const;
type Tab = (typeof TABS)[number];

const TAB_ICONS: Record<Tab, IconName> = {
  Dashboard: "dashboard",
  Learn: "learn",
  Catalogue: "catalogue",
  Profile: "profile",
  Requirements: "requirements",
  Gap: "gap",
  Roadmap: "roadmap",
  Assessment: "assessment",
  Interview: "mic",
  Mentor: "mentor",
};

const PRIMARY_MOBILE: Tab[] = ["Dashboard", "Learn", "Roadmap", "Profile"];

function isProfileComplete(state: AppState): boolean {
  const p = state.profile;
  return Boolean((p.target_role ?? "").trim() && (p.name ?? "").trim());
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SF";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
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
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);
  const mobileCloseRef = useRef<HTMLButtonElement | null>(null);
  const accountRef = useRef<HTMLDetailsElement | null>(null);

  useEffect(() => setView(data), [data]);

  const state = view.state;
  const profileReady = view.profile_ready;

  // The mobile sheet is a modal surface: lock the page, move focus inside,
  // keep Tab cycling within it, and restore both on close.
  useEffect(() => {
    if (!mobileNavOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mobileCloseRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const root = mobileSheetRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, [mobileNavOpen]);

  // Close the account menu when clicking anywhere outside it.
  useEffect(() => {
    const el = accountRef.current;
    if (!el) return;
    const onPointerDown = (event: PointerEvent) => {
      if (el.open && !el.contains(event.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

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
            `Daily check-in logged: +${resp.bonus.awarded} XP · ${resp.bonus.streak}-day streak`,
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
      setNotice(`Goal set to ${role}. Requirements, gaps, and roadmap refreshed.`);
      return true;
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to set the career goal."));
      return false;
    }
  };

  const onProfileSaved = (resp: MutationResponse, goToDashboard = false) => {
    applyMutation(resp);
    if (!resp.error) {
      setNotice("Profile saved. Your ledger and roadmap are up to date.");
      if (goToDashboard && isProfileComplete(resp.state)) setTab("Dashboard");
    }
  };

  const profile = state.profile;
  const targetRole = profile.target_role || "No target role";
  const targetCompany = profile.target_company || "Any company";
  const modeLabel = view.fixture_mode ? "Sample fixture" : "Authenticated";
  const accountName = profile.name || view.username;
  const accountInitials = initials(accountName);

  const accountPanel = (
    <div className="sf-account-panel">
      <p className="sf-label">Signed in</p>
      <p className="truncate text-sm font-medium text-[var(--sf-heading)]">{accountName}</p>
      <p className="sf-mono truncate text-[10px] text-[var(--sf-muted)]">{view.username}</p>
      <div className="my-3 h-px bg-[var(--sf-border-soft)]" />
      <p className="sf-label">Target</p>
      <p className="text-sm font-medium text-[var(--sf-heading)]">{targetRole}</p>
      <p className="text-xs text-[var(--sf-muted)]">{targetCompany}</p>
      {state.gap && (
        <div className="mt-3 flex items-baseline justify-between border-t border-[var(--sf-border-soft)] pt-2">
          <span className="sf-eyebrow">Readiness</span>
          <span className="sf-num text-sm font-semibold text-[var(--sf-heading)]">
            {Number(state.gap.match_percent).toLocaleString()}%
          </span>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <LeagueBadge league={state.gamification.league} />
        <HeartsBar hearts={state.gamification.hearts} compact />
      </div>
      <p className="sf-mono mt-3 text-[9px] uppercase tracking-[0.12em] text-[var(--sf-faint)]">
        {modeLabel}
      </p>
      <button
        className="sf-btn mt-3 w-full justify-start gap-2"
        onClick={() => void onLogout()}
      >
        <Icon name="logout" size={14} />
        Log out
      </button>
    </div>
  );

  return (
    <div className="min-h-screen">
      <header className="sf-masthead">
        <div className="sf-masthead-inner">
          <button
            type="button"
            className="flex min-w-0 shrink-0 items-center gap-2.5 text-left"
            onClick={() => (profileReady ? selectTab("Dashboard") : undefined)}
            aria-label="SkillForce home"
          >
            <BrandMark />
            <span className="hidden min-w-0 sm:block">
              <span className="sf-brand block leading-none">SkillForce</span>
              <span className="sf-eyebrow mt-1 block leading-none">Career ledger</span>
            </span>
          </button>

          {profileReady && (
            <div className="hidden min-w-0 items-center gap-3 border-l border-[var(--sf-border-soft)] pl-4 xl:flex">
              <span className="min-w-0">
                <span className="sf-eyebrow block">Target</span>
                <span className="block max-w-[16rem] truncate text-xs font-medium text-[var(--sf-heading)]">
                  {targetRole}
                </span>
              </span>
              <span className="hidden text-[10px] text-[var(--sf-faint)] 2xl:block">{targetCompany}</span>
            </div>
          )}

          {profileReady && (
            <nav className="sf-nav hidden flex-1 lg:flex" aria-label="Workspace sections">
              {TABS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => handleNav(item)}
                  aria-current={tab === item ? "page" : undefined}
                  className={`sf-nav-link ${tab === item ? "is-active" : ""}`}
                >
                  {item}
                </button>
              ))}
            </nav>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {profileReady && (
              <>
                <span className="hidden items-center gap-1.5 sm:inline-flex">
                  <StreakFlame streak={state.gamification.streak} />
                </span>
                <span className="hidden h-4 w-px bg-[var(--sf-border-soft)] sm:block" />
                <span className="hidden items-center gap-1.5 md:inline-flex">
                  <Icon name="bolt" size={13} style={{ color: "var(--sf-accent)" }} />
                  <span className="sf-mono text-[0.68rem] font-medium text-[var(--sf-ink-2)]">
                    {Number(state.gamification.xp).toLocaleString()} XP
                  </span>
                </span>
                <details className="sf-account hidden sm:block" ref={accountRef}>
                  <summary className="sf-avatar" aria-label="Account and workspace details">
                    {accountInitials}
                  </summary>
                  {accountPanel}
                </details>
              </>
            )}
            <button
              type="button"
              className="sf-icon-btn lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <Icon name="menu" size={18} />
            </button>
            {!profileReady && (
              <button className="sf-btn sf-btn-sm" onClick={() => void onLogout()}>
                Log out
              </button>
            )}
          </div>
        </div>
      </header>

      {mobileNavOpen && (
        <div className="sf-mobile-sheet" role="dialog" aria-modal="true" aria-label="Navigation" ref={mobileSheetRef}>
          <div className="flex items-center justify-between border-b border-[var(--sf-border)] px-5 py-4">
            <Brand />
            <button
              type="button"
              className="sf-icon-btn"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              ref={mobileCloseRef}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className="px-5 py-5">
            {profileReady && (
              <nav className="space-y-0.5" aria-label="All sections">
                {TABS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handleNav(item)}
                    className={`sf-nav-item ${tab === item ? "is-active" : ""}`}
                  >
                    <Icon name={TAB_ICONS[item]} size={16} className="text-[var(--sf-muted)]" />
                    <span className="flex-1 text-left">{item}</span>
                    {tab === item && <span className="h-1.5 w-1.5 rounded-full bg-[var(--sf-accent)]" />}
                  </button>
                ))}
              </nav>
            )}
            <div className="my-5 h-px bg-[var(--sf-border-soft)]" />
            <div className="space-y-3">
              <div>
                <p className="sf-label">Signed in</p>
                <p className="text-sm font-medium">{accountName}</p>
                <p className="sf-mono text-[10px] text-[var(--sf-muted)]">{view.username}</p>
              </div>
              <div>
                <p className="sf-label">Target</p>
                <p className="text-sm font-medium">{targetRole}</p>
                <p className="text-xs text-[var(--sf-muted)]">{targetCompany}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <XPCounter value={state.gamification.xp} />
                <StreakFlame streak={state.gamification.streak} />
                <HeartsBar hearts={state.gamification.hearts} compact />
              </div>
              <button className="sf-btn w-full" onClick={() => void onLogout()}>
                <Icon name="logout" size={14} />
                Log out
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="pb-24 pt-5 lg:pb-10 lg:pt-7">
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10">
          {notice && (
            <div className="mb-4">
              <Alert kind="success" onClose={() => setNotice(null)}>
                {notice}
              </Alert>
            </div>
          )}
          {error && (
            <div className="mb-4">
              <Alert kind="error" onClose={() => setError(null)}>
                {error}
              </Alert>
            </div>
          )}

          {!profileReady ? (
            <OnboardingTab
              state={state}
              userId={view.username}
              onDone={(resp) => onProfileSaved(resp, true)}
              clearFlash={clearFlash}
            />
          ) : (
            <div key={tab} className="sf-animate">
              {tab === "Dashboard" && (
                <DashboardTab
                  state={state}
                  onNavigate={navigate}
                  onPracticeSkill={(skill) => openLearn(skill)}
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
              {tab === "Gap" && (
                <GapTab state={state} onPracticeSkill={(skill) => openLearn(skill)} />
              )}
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
              {tab === "Interview" && (
                <InterviewTab
                  state={state}
                  onDone={(resp) => {
                    applyMutation(resp);
                    setNotice(null);
                  }}
                  onNavigate={navigate}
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

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sf-border-soft)] pt-3">
            <p className="sf-mono text-[9px] uppercase tracking-[0.14em] text-[var(--sf-faint)]">
              SkillForce · Career ledger
            </p>
            <p className="sf-mono text-[9px] uppercase tracking-[0.14em] text-[var(--sf-faint)]">
              {modeLabel} · built for legibility
            </p>
          </footer>
        </div>
      </main>

      {profileReady && (
        <nav className="sf-mobile-bar lg:hidden" aria-label="Primary navigation">
          {PRIMARY_MOBILE.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => handleNav(item)}
              className={tab === item ? "is-active" : ""}
              aria-current={tab === item ? "page" : undefined}
            >
              <Icon name={TAB_ICONS[item]} size={17} />
              {item === "Requirements" ? "Reqs" : item === "Catalogue" ? "Catalog" : item}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className={!PRIMARY_MOBILE.includes(tab) ? "is-active" : ""}
          >
            <Icon name="menu" size={17} />
            More
          </button>
        </nav>
      )}
    </div>
  );
}
