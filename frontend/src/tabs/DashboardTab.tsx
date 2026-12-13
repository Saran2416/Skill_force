import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type {
  AppState,
  DashboardResponse,
  GamificationResponse,
  MutationResponse,
  Priority,
  RequiredSkillRow,
} from "../types";
import {
  Alert,
  Card,
  ConfidenceBadge,
  EmptyState,
  PageHeader,
  Pill,
  SectionHead,
  Spinner,
  Stat,
} from "../components/ui";
import {
  BadgeGrid,
  DailyGoal,
  HeartsBar,
  LeagueBadge,
  LevelBar,
  NotificationList,
  StreakFlame,
  XPCounter,
} from "../components/gamification";
import { LevelScale, RingGauge, ScoreBars } from "../components/charts";
import { Icon } from "../components/icons";

const STATUS_STYLE: Record<RequiredSkillRow["status"], string> = {
  met: "sf-status-met",
  gap: "sf-status-gap",
  missing: "sf-status-missing",
};

const STATUS_LABEL: Record<RequiredSkillRow["status"], string> = {
  met: "Met",
  gap: "Gap",
  missing: "Missing",
};

const PRIORITY_ORDER: Record<Priority, number> = { must: 0, good: 1, bonus: 2 };
const STATUS_ORDER: Record<RequiredSkillRow["status"], number> = {
  missing: 0,
  gap: 1,
  met: 2,
};

const AGENT_LABEL: Record<string, string> = {
  system: "Setup",
  company_intel: "Requirements",
  planner: "Roadmap",
  assessor: "Assessment",
  mentor: "Mentor",
  gamification: "Progress",
  learning: "Learning",
};

function formatLogTime(timestamp: string): string {
  if (!timestamp) return "—";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp.slice(0, 10);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
    " · " +
    date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export default function DashboardTab({
  state,
  onDone,
  onNavigate,
  onPracticeSkill,
}: {
  state: AppState;
  onDone: (resp: MutationResponse) => void;
  onNavigate?: (tab: string) => void;
  onPracticeSkill?: (skill: string) => void;
}) {
  const [model, setModel] = useState<DashboardResponse | null>(null);
  const [gami, setGami] = useState<GamificationResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<DashboardResponse>("/dashboard")
      .then((m) => {
        if (!cancelled) {
          setModel(m);
          setLoadError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setModel(null);
          setLoadError("Could not load the dashboard read model. Please try again.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [state]);

  useEffect(() => {
    let cancelled = false;
    api
      .get<GamificationResponse>("/gamification")
      .then((g) => {
        if (!cancelled) setGami(g);
      })
      .catch(() => {
        /* The dashboard still works without the gamification strip. */
      });
    return () => {
      cancelled = true;
    };
  }, [state]);

  const markRead = async (id: string) => {
    try {
      const resp = await api.post<MutationResponse>(`/notifications/${id}/read`);
      onDone(resp);
      setGami((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((item) =>
                item.id === id ? { ...item, read: true } : item,
              ),
            }
          : prev,
      );
    } catch {
      /* Keep the notification visible; the next refresh will retry. */
    }
  };

  const markAllRead = async () => {
    try {
      const resp = await api.post<MutationResponse>("/notifications/read-all");
      onDone(resp);
      setGami((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((item) => ({ ...item, read: true })),
              gamification: { ...prev.gamification, unread_notifications: 0 },
            }
          : prev,
      );
    } catch {
      /* Keep the notifications visible; the next refresh will retry. */
    }
  };

  const requirements = state.requirements;
  const targetRole = (state.profile.target_role ?? "").trim() || "No target role";
  const company = requirements?.company || state.profile.target_company || "Any company";
  const match = state.gap ? Number(state.gap.match_percent) : null;

  const sortedSkills = useMemo(() => {
    if (!model) return [];
    return [...model.required_skills].sort((a, b) => {
      const status = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      if (status !== 0) return status;
      const priority = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (priority !== 0) return priority;
      return b.required - b.current - (a.required - a.current) || a.skill.localeCompare(b.skill);
    });
  }, [model]);

  const activeSkill =
    sortedSkills.find((row) => row.skill === selectedSkill) ??
    sortedSkills.find((row) => row.status !== "met") ??
    sortedSkills[0] ??
    null;

  if (!requirements) {
    return (
      <div className="space-y-5">
        <PageHeader
          kicker="Dashboard"
          title="The role, read plainly."
          description="Set a target role and the ledger will compare your profile with the requirements, then build the route."
        />
        <EmptyState title="No role requirements yet">
          Add a target role in Profile or complete onboarding to generate the first readout.
        </EmptyState>
      </div>
    );
  }

  if (loadError) return <Alert kind="error">{loadError}</Alert>;
  if (!model) return <Spinner label="Reading your dashboard..." />;

  const progress = model.progress;
  const counts = {
    met: model.required_skills.filter((row) => row.status === "met").length,
    gap: model.required_skills.filter((row) => row.status === "gap").length,
    missing: model.required_skills.filter((row) => row.status === "missing").length,
  };
  const totalSkills = model.required_skills.length;
  const mustGaps = model.required_skills.filter(
    (row) => row.priority === "must" && row.status !== "met",
  ).length;

  // The ring encodes priority-weighted coverage, so its arcs and the centre
  // figure describe the same quantity (rather than mixing counts with a score).
  const PRIORITY_WEIGHT: Record<Priority, number> = { must: 3, good: 2, bonus: 1 };
  const coverage = model.required_skills.reduce(
    (acc, row) => {
      const weight = PRIORITY_WEIGHT[row.priority] ?? 1;
      const ratio = row.required > 0 ? Math.min(1, row.current / row.required) : 1;
      acc.total += weight;
      if (ratio >= 1) {
        acc.met += weight;
      } else if (ratio <= 0) {
        acc.missing += weight;
      } else {
        acc.partial += weight * ratio;
        acc.missing += weight * (1 - ratio);
      }
      return acc;
    },
    { total: 0, met: 0, partial: 0, missing: 0 },
  );
  const coveragePct = (value: number) =>
    `${Math.round((value / Math.max(coverage.total, 1)) * 100)}%`;

  const requiredNames = new Set(model.required_skills.map((row) => row.skill.trim().toLowerCase()));
  const extraSkills = model.known_languages.filter(
    (skill) => !requiredNames.has(skill.name.trim().toLowerCase()),
  );

  const latestScores = (() => {
    const map = new Map<string, { score: number; level: number; attempts: number }>();
    for (const score of state.scores) {
      const key = score.skill;
      const existing = map.get(key);
      map.set(key, {
        score: score.score_percent,
        level: score.new_level,
        attempts: (existing?.attempts ?? 0) + 1,
      });
    }
    return [...map.entries()]
      .map(([label, value]) => ({ label, value: value.score, detail: `${value.attempts} attempt${value.attempts === 1 ? "" : "s"}` }))
      .sort((a, b) => b.value - a.value);
  })();

  const averageScore =
    latestScores.length > 0
      ? Math.round(latestScores.reduce((sum, item) => sum + item.value, 0) / latestScores.length)
      : null;

  const activeRequirement = activeSkill
    ? requirements.requirements.find(
        (item) => item.skill.trim().toLowerCase() === activeSkill.skill.trim().toLowerCase(),
      )
    : null;

  const logEntries = [...state.log].slice(-6).reverse();

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Dashboard"
        title="The role, read plainly."
        description={`A working read on ${targetRole}${company !== "Any company" ? ` at ${company}` : ""}: what the role asks for, what you already hold, and the next move.`}
        meta={
          <>
            <ConfidenceBadge confidence={requirements.confidence} />
            <Pill>{totalSkills} requirements</Pill>
          </>
        }
      />

      <div className="sf-stat-strip grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Target role"
          value={targetRole}
          note={company}
        />
        <Stat
          label="Requirements met"
          value={`${counts.met}/${totalSkills}`}
          note={`${counts.gap} partial · ${counts.missing} missing`}
        />
        <Stat
          label="Open gaps"
          value={String(counts.gap + counts.missing)}
          note={
            mustGaps > 0
              ? `${mustGaps} must-have gap${mustGaps === 1 ? "" : "s"}`
              : "no must-have gaps"
          }
        />
        <Stat
          label="Roadmap"
          value={`${Number(progress.percent).toLocaleString()}%`}
          note={`${progress.done} of ${progress.total} checkpoints done`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Card className="p-5">
          <SectionHead
            kicker="Readiness"
            title="Where you stand"
            meta={<span className="sf-mono text-[10px] text-[var(--sf-muted)]">priority-weighted</span>}
          />
          <div className="mt-4 grid items-start gap-6 md:grid-cols-[auto_1fr]">
            <RingGauge
              parts={[
                { label: "Met", value: coverage.met, color: "var(--sf-success)", display: coveragePct(coverage.met) },
                { label: "Partly met", value: coverage.partial, color: "var(--sf-accent)", display: coveragePct(coverage.partial) },
                { label: "Unmet", value: coverage.missing, color: "var(--sf-danger)", display: coveragePct(coverage.missing) },
              ]}
              centerValue={match === null ? "—" : `${Math.round(match)}%`}
              centerLabel="role match"
              size={164}
              showLegend={false}
            />
            <div className="min-w-0">
              <p className="max-w-prose text-[0.84rem] leading-relaxed text-[var(--sf-ink-2)]">
                You meet <strong className="font-semibold text-[var(--sf-heading)]">{counts.met}</strong> of{" "}
                {totalSkills} requirements today.{" "}
                {counts.gap + counts.missing > 0 ? (
                  <>
                    Close <strong className="font-semibold text-[var(--sf-heading)]">{counts.gap + counts.missing}</strong>{" "}
                    gap{counts.gap + counts.missing === 1 ? "" : "s"} to reach full coverage — starting with the
                    must-haves.
                  </>
                ) : (
                  <>The requirement set is fully covered; keep it current with assessments.</>
                )}
              </p>

              <div className="mt-4 border-y border-[var(--sf-border-soft)]">
                <div className="flex items-center gap-2.5 pb-1 pt-1.5">
                  <span className="sf-eyebrow flex-1">Weighted coverage</span>
                  <span className="sf-eyebrow w-10 text-right">Share</span>
                  <span className="sf-eyebrow w-10 text-right">Skills</span>
                </div>
                <div className="divide-y divide-[var(--sf-border-soft)] border-t border-[var(--sf-border-soft)]">
                  {(
                    [
                      { key: "met", label: "Met", note: "At or above the required level", color: "var(--sf-success)", weight: coverage.met },
                      { key: "gap", label: "Partly met", note: "On the board, below the bar", color: "var(--sf-accent)", weight: coverage.partial },
                      { key: "missing", label: "Unmet", note: "Not recorded, or below the bar", color: "var(--sf-danger)", weight: coverage.missing },
                    ] as const
                  ).map((row) => (
                    <div key={row.key} className="flex items-center gap-2.5 py-2">
                      <span className="sf-legend-dot" style={{ background: row.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.78rem] font-medium text-[var(--sf-heading)]">{row.label}</span>
                        <span className="block truncate text-[0.7rem] text-[var(--sf-muted)]">{row.note}</span>
                      </span>
                      <span className="sf-mono w-10 text-right text-[0.72rem] tabular-nums text-[var(--sf-muted)]">
                        {coveragePct(row.weight)}
                      </span>
                      <span className="sf-mono w-10 text-right text-[0.72rem] font-medium tabular-nums text-[var(--sf-heading)]">
                        {counts[row.key]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {progress.next_step ? (
                  <>
                    <span className="sf-eyebrow">Next</span>
                    <span className="text-[0.8rem] font-medium text-[var(--sf-heading)]">
                      {progress.next_step}
                    </span>
                    {onPracticeSkill && (
                      <button
                        className="sf-btn sf-btn-sm ml-auto"
                        onClick={() => onPracticeSkill(progress.next_step ?? "")}
                      >
                        Practise
                        <Icon name="arrowRight" size={12} />
                      </button>
                    )}
                  </>
                ) : (
                  <span className="text-[0.8rem] text-[var(--sf-success)]">
                    Roadmap complete. Keep validating with assessments.
                  </span>
                )}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <SectionHead
            kicker="Progression"
            title="The weekly ledger"
            meta={<LeagueBadge league={state.gamification.league} />}
          />
          {gami ? (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <XPCounter value={gami.gamification.xp} />
                <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                  Level {gami.gamification.level}
                </span>
              </div>
              <div className="mt-3">
                <LevelBar
                  level={gami.gamification.level}
                  current={gami.gamification.level_xp_current}
                  required={gami.gamification.level_xp_required}
                />
              </div>

              <div className="mt-4 grid grid-cols-3 divide-x divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
                <div className="py-3 pr-3">
                  <p className="sf-eyebrow mb-1">Streak</p>
                  <StreakFlame streak={gami.gamification.streak} />
                </div>
                <div className="px-3 py-3">
                  <p className="sf-eyebrow mb-1">Hearts</p>
                  <HeartsBar hearts={gami.gamification.hearts} max={gami.gamification.hearts_max} />
                  <p className="sf-mono mt-1 text-[9px] text-[var(--sf-faint)]">
                    {gami.gamification.hearts}/{gami.gamification.hearts_max}
                    {gami.gamification.seconds_to_next_heart != null
                      ? ` · next in ${Math.ceil(gami.gamification.seconds_to_next_heart / 60)}m`
                      : ""}
                  </p>
                </div>
                <div className="py-3 pl-3">
                  <DailyGoal
                    progress={gami.gamification.daily_goal_progress}
                    target={gami.gamification.daily_goal_target}
                  />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[0.72rem] text-[var(--sf-muted)]">
                  {gami.gamification.unread_notifications > 0
                    ? `${gami.gamification.unread_notifications} unread update${gami.gamification.unread_notifications === 1 ? "" : "s"}`
                    : "Inbox clear"}
                </span>
                {onNavigate && (
                  <button className="sf-btn sf-btn-ghost sf-btn-sm" onClick={() => onNavigate("Learn")}>
                    Open learning
                    <Icon name="arrowUpRight" size={12} />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <Spinner label="Loading progress..." />
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="Skill map"
            title="Requirement by requirement"
            meta={
              <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                {totalSkills} rows · level 1–5
              </span>
            }
          />
          <div className="sf-chart-legend mb-2 mt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-[9px] w-[9px] rounded-[1px] bg-[var(--sf-data)]" />
              Your level
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="sf-legend-tick bg-[var(--sf-accent)]" />
              Role requirement
            </span>
          </div>
          {sortedSkills.length === 0 ? (
            <EmptyState title="No requirements to map">Save a target role to populate the matrix.</EmptyState>
          ) : (
            <>
              <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(80px,1fr)_64px] items-center gap-3 border-b border-[var(--sf-border)] pb-2">
                <span className="sf-eyebrow">Skill</span>
                <span className="sf-eyebrow">Level 1–5</span>
                <span className="sf-eyebrow text-right">Now / Need</span>
              </div>
              <div className="divide-y divide-[var(--sf-border-soft)]">
                {sortedSkills.map((row) => {
                  const active = activeSkill?.skill === row.skill;
                  return (
                    <button
                      key={row.skill}
                      type="button"
                      onClick={() => setSelectedSkill(row.skill)}
                      className={`grid w-full grid-cols-[minmax(0,1.5fr)_minmax(80px,1fr)_64px] items-center gap-3 border-l-2 py-2.5 pr-1 text-left transition ${
                        active
                          ? "border-l-[var(--sf-accent)] bg-[var(--sf-surface-strong)] pl-2.5"
                          : "border-l-transparent pl-2.5 hover:bg-[var(--sf-surface-strong)]"
                      }`}
                      aria-pressed={active}
                      aria-label={`${row.skill}: current ${row.current} of ${row.required} required, ${STATUS_LABEL[row.status]}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[0.8rem] font-medium text-[var(--sf-heading)]">
                          {row.skill}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1">
                          <span className={`sf-status ${STATUS_STYLE[row.status]}`}>
                            {STATUS_LABEL[row.status]}
                          </span>
                          <span className="sf-mono text-[9px] uppercase tracking-[0.08em] text-[var(--sf-faint)]">
                            {row.priority === "must" ? "Must" : row.priority === "good" ? "Good" : "Bonus"}
                          </span>
                        </span>
                      </span>
                      <LevelScale current={row.current} required={row.required} />
                      <span className="sf-mono text-right text-[0.7rem]">
                        <span className="text-[var(--sf-data)]">{row.current}</span>
                        <span className="px-0.5 text-[var(--sf-faint)]">/</span>
                        <span className="font-medium text-[var(--sf-accent-ink)]">{row.required}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeSkill && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--sf-border-soft)] pt-3">
                  <span className="min-w-0">
                    <span className="sf-eyebrow block">Selected</span>
                    <span className="text-[0.8rem] font-medium text-[var(--sf-heading)]">
                      {activeSkill.skill}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="sf-eyebrow block">Requirement note</span>
                    <span className="block text-[0.75rem] text-[var(--sf-muted)]">
                      {activeRequirement?.note || "No extra note for this requirement."}
                    </span>
                  </span>
                  {onPracticeSkill && (
                    <button className="sf-btn sf-btn-sm" onClick={() => onPracticeSkill(activeSkill.skill)}>
                      Practise this skill
                      <Icon name="arrowRight" size={12} />
                    </button>
                  )}
                </div>
              )}

              {extraSkills.length > 0 && (
                <div className="mt-3 border-t border-[var(--sf-border-soft)] pt-3">
                  <span className="sf-eyebrow">Also on file</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {extraSkills.map((skill) => (
                      <span key={skill.name} className="sf-tag">
                        {skill.name}
                        <span className="sf-mono text-[0.58rem] text-[var(--sf-muted)]">{skill.level}/5</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </Card>

        <Card className="p-5">
          <SectionHead kicker="Signals" title="What the matrix is saying" />
          <div className="space-y-4">
            <div>
              <p className="sf-eyebrow mb-1.5">Strengths</p>
              {model.advantages.length > 0 ? (
                <ul className="space-y-1.5">
                  {model.advantages.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[0.8rem] text-[var(--sf-ink-2)]">
                      <Icon name="check" size={12} className="mt-1 shrink-0 text-[var(--sf-success)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[0.78rem] text-[var(--sf-muted)]">No strengths recorded yet.</p>
              )}
            </div>

            <div className="border-t border-[var(--sf-border-soft)] pt-3">
              <p className="sf-eyebrow mb-1.5">Gaps</p>
              {model.disadvantages.length > 0 ? (
                <ul className="space-y-1.5">
                  {model.disadvantages.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[0.8rem] text-[var(--sf-ink-2)]">
                      <Icon name="alert" size={12} className="mt-1 shrink-0 text-[var(--sf-accent)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[0.78rem] text-[var(--sf-muted)]">No gaps flagged for this role.</p>
              )}
            </div>

            <div className="border-t border-[var(--sf-border-soft)] pt-3">
              <p className="sf-eyebrow mb-1.5">Next move</p>
              {progress.next_step ? (
                <div className="flex items-start gap-2">
                  <Icon name="arrowRight" size={13} className="mt-0.5 shrink-0 text-[var(--sf-accent)]" />
                  <p className="text-[0.8rem] leading-snug text-[var(--sf-ink-2)]">
                    Work through <strong className="font-semibold text-[var(--sf-heading)]">{progress.next_step}</strong>{" "}
                    next. It is the first open checkpoint on your route.
                  </p>
                </div>
              ) : (
                <p className="text-[0.8rem] text-[var(--sf-success)]">Roadmap complete.</p>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="Assessments"
            title="Evidence, not guesswork"
            meta={
              averageScore !== null ? (
                <span className="sf-mono text-[10px] text-[var(--sf-muted)]">avg {averageScore}%</span>
              ) : undefined
            }
          />
          {latestScores.length > 0 ? (
            <>
              <p className="mb-4 text-[0.8rem] leading-relaxed text-[var(--sf-muted)]">
                Latest score per skill. The pass line is 70%; anything below it flags a revision step.
              </p>
              <ScoreBars items={latestScores} target={70} />
              {onNavigate && (
                <button className="sf-btn sf-btn-sm mt-4" onClick={() => onNavigate("Assessment")}>
                  Open assessments
                  <Icon name="arrowRight" size={12} />
                </button>
              )}
            </>
          ) : (
            <EmptyState title="No assessment evidence yet">
              Take a quiz or record a simulation to put a real score against a skill.
            </EmptyState>
          )}
        </Card>

        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="Activity"
            title="What changed recently"
            meta={<span className="sf-mono text-[10px] text-[var(--sf-muted)]">last {logEntries.length}</span>}
          />
          {logEntries.length > 0 ? (
            <div className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
              {logEntries.map((entry, index) => (
                <div key={`${entry.timestamp}-${entry.agent}-${entry.action}-${index}`} className="py-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="sf-mono text-[9px] font-medium uppercase tracking-[0.12em] text-[var(--sf-accent-ink)]">
                      {AGENT_LABEL[entry.agent] ?? entry.agent.replaceAll("_", " ")}
                    </span>
                    <span className="sf-mono text-[9px] text-[var(--sf-faint)]">
                      {formatLogTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[0.78rem] font-medium text-[var(--sf-heading)]">{entry.action}</p>
                  <p className="mt-0.5 text-[0.72rem] leading-snug text-[var(--sf-muted)]">{entry.reason}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[0.8rem] text-[var(--sf-muted)]">No activity logged yet.</p>
          )}
        </Card>
      </div>

      {gami && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="min-w-0 p-5">
            <SectionHead
              kicker="Achievements"
              title="Badges"
              meta={
                <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                  {gami.gamification.badges.filter((badge) => badge.earned).length}/
                  {gami.gamification.badges.length}
                </span>
              }
            />
            <BadgeGrid badges={gami.gamification.badges} />
          </Card>
          <Card className="min-w-0 p-5">
            <SectionHead kicker="Inbox" title="Notifications" />
            <NotificationList
              notifications={gami.notifications}
              onRead={(id) => void markRead(id)}
              onReadAll={() => void markAllRead()}
              compact
            />
          </Card>
        </div>
      )}
    </div>
  );
}
