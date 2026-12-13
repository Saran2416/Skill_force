import { useEffect, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import type {
  AppState,
  DashboardResponse,
  GamificationResponse,
  MutationResponse,
  RequiredSkillRow,
} from "../types";
import { Alert, Card, ConfidenceBadge, Metric, Spinner } from "../components/ui";
import { ProgressBar } from "../components/inputs";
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
import SkillGraph from "../components/SkillGraph";

const STATUS_STYLES: Record<RequiredSkillRow["status"], string> = {
  met: "bg-[var(--sf-success-bg)] text-[var(--sf-success)]",
  gap: "bg-[var(--sf-pill-bg)] text-[var(--sf-accent)]",
  missing: "bg-[var(--sf-danger-bg)] text-[var(--sf-danger)]",
};

export default function DashboardTab({
  state,
  onDone,
}: {
  state: AppState;
  onDone: (resp: MutationResponse) => void;
}) {
  const [model, setModel] = useState<DashboardResponse | null>(null);
  const [gami, setGami] = useState<GamificationResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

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
  if (!requirements) {
    return (
      <Card className="p-5 text-sm">
        Complete your profile to generate your dashboard.
      </Card>
    );
  }

  const profile = state.profile;
  const gap = state.gap;
  const targetRole = (profile.target_role ?? "").trim() || "Not set";
  const company = requirements.company || "Any company";
  const match = gap ? `${Number(gap.match_percent).toLocaleString()}%` : "None";

  if (loadError) return <Alert kind="error">{loadError}</Alert>;
  if (!model) return <Spinner label="Loading dashboard..." />;

  const prog = model.progress;
  const criticalCount = model.required_skills.filter((s) => s.status === "missing").length;

  return (
    <div className="sf-animate space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sf-eyebrow">Dashboard</p>
          <h2 className="sf-page-title">Overview</h2>
          <p className="sf-muted">Your role, progress, and next steps.</p>
        </div>
        <ConfidenceBadge confidence={requirements.confidence} />
      </header>

      {/* readouts */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Target Role" value={targetRole} />
        <Metric label="Target Company" value={company} />
        <Metric label="Role Match" value={match} />
        <div className="space-y-1">
          <Metric label="Roadmap Progress" value={`${Number(prog.percent).toLocaleString()}%`} />
          {prog.total > 0 && (
            <p className="sf-mono text-[10px] text-[var(--sf-muted)]">
              {prog.done}/{prog.total} steps
            </p>
          )}
        </div>
      </div>

      {/* gamification strip */}
      {gami && (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-[14rem] flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="sf-eyebrow">Progression</p>
                <LeagueBadge league={gami.gamification.league} />
              </div>
              <div className="mt-1">
                <XPCounter value={gami.gamification.xp} />
              </div>
              <div className="mt-2 max-w-md">
                <LevelBar
                  level={gami.gamification.level}
                  current={gami.gamification.level_xp_current}
                  required={gami.gamification.level_xp_required}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <StreakFlame streak={gami.gamification.streak} />
              <div>
                <p className="sf-eyebrow mb-1">Hearts</p>
                <HeartsBar hearts={gami.gamification.hearts} max={gami.gamification.hearts_max} />
                {gami.gamification.seconds_to_next_heart != null && (
                  <p className="sf-mono mt-0.5 text-[10px] text-[var(--sf-muted)]">
                    Next ♥ in {Math.ceil(gami.gamification.seconds_to_next_heart / 60)}m
                  </p>
                )}
              </div>
              <div className="min-w-[10rem]">
                <DailyGoal
                  progress={gami.gamification.daily_goal_progress}
                  target={gami.gamification.daily_goal_target}
                />
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        {/* required skills map */}
        <Card className="min-w-0 p-4">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="sf-eyebrow">Role requirements</p>
              <h3 className="sf-section-title">Skill Map</h3>
            </div>
            <div className="flex items-center gap-2">
              {criticalCount > 0 && (
                <span className="sf-pill" style={{ color: "var(--sf-danger)" }}>
                  {criticalCount} critical
                </span>
              )}
              <span className="sf-pill">{model.required_skills.length} skills</span>
            </div>
          </div>
          <div className="sf-scroll overflow-x-auto">
            <div className="min-w-[640px]">
              <SkillGraph role={targetRole} skills={model.required_skills} />
            </div>
          </div>
        </Card>

        {/* strengths, gaps, and next step */}
        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="sf-section-title">Strengths</h3>
            {model.advantages.length > 0 ? (
              <ul className="mt-3 space-y-2 text-sm text-[var(--sf-text)]">
                {model.advantages.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="sf-muted mt-2 text-sm">No strengths recorded yet.</p>
            )}
          </Card>

          <Card className="p-4">
            <h3 className="sf-section-title">Gaps</h3>
            {model.disadvantages.length > 0 ? (
              <ul className="mt-3 space-y-2 text-sm text-[var(--sf-text)]">
                {model.disadvantages.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="sf-muted mt-2 text-sm">No gaps flagged for this role.</p>
            )}
          </Card>

          <Card className="p-4">
            <h3 className="sf-section-title">Next Step</h3>
            {prog.next_step ? (
              <p className="mt-2 text-sm">
                Focus on <strong>{prog.next_step}</strong> to move your roadmap forward.
              </p>
            ) : prog.total === 0 ? (
              <p className="sf-muted mt-2 text-sm">Save your profile to generate a plan.</p>
            ) : (
              <p className="mt-2 text-sm font-medium text-[var(--sf-success)]">
                Roadmap complete. Keep validating skills with assessments.
              </p>
            )}
          </Card>
        </div>
      </div>

      {/* achievements and notifications */}
      {gami && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <Card className="min-w-0 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="sf-eyebrow">Achievements</p>
                <h3 className="sf-section-title">Badges</h3>
              </div>
              <span className="sf-pill">
                {gami.gamification.badges.filter((badge) => badge.earned).length}/
                {gami.gamification.badges.length}
              </span>
            </div>
            <BadgeGrid badges={gami.gamification.badges} />
          </Card>
          <Card className="min-w-0 p-4">
            <NotificationList
              notifications={gami.notifications}
              onRead={(id) => void markRead(id)}
              onReadAll={() => void markAllRead()}
              compact
            />
          </Card>
        </div>
      )}

      {/* requirement and language detail */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <Card className="min-w-0 p-4">
          <p className="sf-eyebrow">Requirements</p>
          <h3 className="sf-section-title mb-3">Required Skills</h3>
          {model.required_skills.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--sf-border)] text-left">
                    <th className="py-1.5 pr-2">Skill</th>
                    <th className="px-2 text-center">Required</th>
                    <th className="px-2 text-center">Current</th>
                    <th className="px-2">Priority</th>
                    <th className="pl-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {model.required_skills.map((row) => (
                    <tr key={row.skill} className="border-b border-[var(--sf-border-soft)]">
                      <td className="py-1.5 pr-2 font-medium">{row.skill}</td>
                      <td className="sf-mono px-2 text-center">{row.required}</td>
                      <td className="sf-mono px-2 text-center">{row.current}</td>
                      <td className="capitalize">{row.priority}</td>
                      <td className="pl-2">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${STATUS_STYLES[row.status]}`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="sf-muted text-sm">No requirements available yet.</p>
          )}
        </Card>

        <Card className="p-4">
          <p className="sf-eyebrow">Languages</p>
          <h3 className="sf-section-title mb-3">Your Skills</h3>
          {model.known_languages.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {model.known_languages.map((s) => (
                  <span
                    key={s.name}
                    className="rounded border border-[var(--sf-border-soft)] bg-[var(--sf-pill-bg)] px-2 py-0.5 text-xs text-[var(--sf-pill-text)]"
                  >
                    {s.name}
                  </span>
                ))}
              </div>
              {model.known_languages.map((s) => (
                <div key={s.name}>
                  <p className="sf-mono mb-1 text-[10px] text-[var(--sf-muted)]">
                    {s.name} - {s.level}/5
                  </p>
                  <ProgressBar value={(s.level / 5) * 100} />
                </div>
              ))}
            </div>
          ) : (
            <p className="sf-muted text-sm">Add skills in the Profile tab.</p>
          )}
        </Card>
      </div>

      {/* assessment history */}
      <Card className="p-4">
        <p className="sf-eyebrow">Assessments</p>
        <h3 className="sf-section-title mb-2">Assessment Scores</h3>
        {state.scores.length > 0 ? (
          <div className="h-56 w-full">
            <ResponsiveContainer>
              <BarChart data={state.scores} margin={{ left: -20, right: 10, top: 10, bottom: 0 }}>
                <XAxis
                  dataKey="skill"
                  tick={{ fill: "var(--sf-muted)", fontSize: 11 }}
                  angle={-20}
                  textAnchor="end"
                  height={48}
                  stroke="var(--sf-border)"
                />
                <YAxis
                  domain={[0, 110]}
                  tick={{ fill: "var(--sf-muted)", fontSize: 11 }}
                  stroke="var(--sf-border)"
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--sf-surface-strong)",
                    border: "1px solid var(--sf-border)",
                    borderRadius: 8,
                    color: "var(--sf-text)",
                    fontFamily: "ui-monospace, monospace",
                    fontSize: 11,
                  }}
                  formatter={(value) => [`${value}%`, "Score"]}
                />
                <Bar dataKey="score_percent" radius={[3, 3, 0, 0]} fill="var(--sf-accent)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="sf-muted text-sm">
            No assessment scores yet. Complete a quiz or simulation to track progress.
          </p>
        )}
      </Card>
    </div>
  );
}
