import { useEffect, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import type { AppState, DashboardResponse, RequiredSkillRow } from "../types";
import { Alert, Card, ConfidenceBadge, Metric, Spinner } from "../components/ui";
import { ProgressBar } from "../components/inputs";

const STATUS_STYLES: Record<RequiredSkillRow["status"], string> = {
  met: "bg-[var(--sf-success-bg)] text-[var(--sf-success)]",
  gap: "bg-[var(--sf-pill-bg)] text-[var(--sf-accent)]",
  missing: "bg-[var(--sf-danger-bg)] text-[var(--sf-danger)]",
};

export default function DashboardTab({ state }: { state: AppState }) {
  const [model, setModel] = useState<DashboardResponse | null>(null);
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

  const requirements = state.requirements;
  if (!requirements) {
    return (
      <Card className="p-5 text-sm">
        Your dashboard is empty. Complete the <strong>Profile</strong> tab to generate a
        personalised match analysis.
      </Card>
    );
  }

  const profile = state.profile;
  const gap = state.gap;
  const targetRole = (profile.target_role ?? "").trim() || "Not set";
  const company = requirements.company || "Any company";
  const match = gap ? `${Number(gap.match_percent).toLocaleString()}%` : "—";

  if (loadError) return <Alert kind="error">{loadError}</Alert>;
  if (!model) return <Spinner label="Loading dashboard…" />;

  const prog = model.progress;

  return (
    <div className="sf-animate space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="sf-page-title">Dashboard Overview</h2>
          <p className="sf-muted">A snapshot of your target, readiness, and next actions.</p>
        </div>
        <ConfidenceBadge confidence={requirements.confidence} />
      </div>

      <Card className="p-5">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Metric label="Target Role" value={targetRole} />
          <Metric label="Target Company" value={company} />
          <Metric label="Match" value={match} />
          <div className="space-y-1">
            <Metric label="Roadmap Progress" value={`${Number(prog.percent).toLocaleString()}%`} />
            {prog.total > 0 && (
              <p className="sf-muted text-xs">
                {prog.done}/{prog.total} steps completed
              </p>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="sf-section-title">Languages You Know</h3>
          {model.known_languages.length > 0 ? (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                {model.known_languages.map((s) => (
                  <span
                    key={s.name}
                    className="rounded-lg bg-[var(--sf-pill-bg)] px-2.5 py-1 text-sm text-[var(--sf-pill-text)]"
                  >
                    {s.name}
                  </span>
                ))}
              </div>
              {model.known_languages.map((s) => (
                <div key={s.name}>
                  <p className="sf-muted text-xs">
                    {s.name} — level {s.level}/5
                  </p>
                  <ProgressBar value={(s.level / 5) * 100} />
                </div>
              ))}
            </div>
          ) : (
            <p className="sf-muted mt-3 text-sm">
              No programming languages yet. Add skills in the Profile tab.
            </p>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="sf-section-title">Required Skills</h3>
          {model.required_skills.length > 0 ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--sf-border)] text-left">
                    <th className="py-1.5 pr-2">Skill</th>
                    <th className="py-1.5 px-2 text-center">Required</th>
                    <th className="py-1.5 px-2 text-center">Current</th>
                    <th className="py-1.5 px-2">Priority</th>
                    <th className="py-1.5 pl-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {model.required_skills.map((row) => (
                    <tr key={row.skill} className="border-b border-[var(--sf-border)]/50">
                      <td className="py-1.5 pr-2 font-medium">{row.skill}</td>
                      <td className="py-1.5 px-2 text-center">{row.required}</td>
                      <td className="py-1.5 px-2 text-center">{row.current}</td>
                      <td className="py-1.5 px-2">{row.priority}</td>
                      <td className="py-1.5 pl-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase ${STATUS_STYLES[row.status]}`}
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
            <p className="sf-muted mt-3 text-sm">No requirements available yet.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="border-t-2 border-t-[var(--sf-success)] p-5">
          <h3 className="sf-section-title">Strengths &amp; Advantages</h3>
          {model.advantages.length > 0 ? (
            <ul className="mt-3 space-y-1 text-sm text-[var(--sf-success)]">
              {model.advantages.map((item, i) => (
                <li key={i}>• {item}</li>
              ))}
            </ul>
          ) : (
            <p className="sf-muted mt-3 text-sm">Save your profile to see personalized strengths.</p>
          )}
        </Card>
        <Card className="border-t-2 border-t-[var(--sf-danger)] p-5">
          <h3 className="sf-section-title">Gaps &amp; Risks</h3>
          {model.disadvantages.length > 0 ? (
            <ul className="mt-3 space-y-1 text-sm text-[var(--sf-danger)]">
              {model.disadvantages.map((item, i) => (
                <li key={i}>• {item}</li>
              ))}
            </ul>
          ) : (
            <p className="sf-muted mt-3 text-sm">Save your profile to see personalized gaps.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
        <Card className="p-5">
          <p className="font-semibold">Recommended Next Step</p>
          {prog.next_step ? (
            <p className="mt-2 text-sm">
              Focus on <strong>{prog.next_step}</strong> to move your roadmap forward.
            </p>
          ) : prog.total === 0 ? (
            <p className="sf-muted mt-2 text-sm">
              No roadmap steps yet. Save your profile to generate a plan.
            </p>
          ) : (
            <p className="mt-2 text-sm font-medium text-[var(--sf-success)]">
              Roadmap complete. Keep validating skills with assessments.
            </p>
          )}
        </Card>

        <Card className="p-5">
          <p className="font-semibold">Assessment Scores</p>
          {state.scores.length > 0 ? (
            <div className="mt-3 h-[240px] w-full">
              <ResponsiveContainer>
                <BarChart data={state.scores} margin={{ left: -20, right: 10, top: 10, bottom: 0 }}>
                  <XAxis
                    dataKey="skill"
                    tick={{ fill: "var(--sf-muted)", fontSize: 12 }}
                    angle={-20}
                    textAnchor="end"
                    height={50}
                    stroke="var(--sf-border)"
                  />
                  <YAxis
                    domain={[0, 110]}
                    tick={{ fill: "var(--sf-muted)", fontSize: 12 }}
                    stroke="var(--sf-border)"
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--sf-darkblue)",
                      border: "1px solid var(--sf-accent)",
                      borderRadius: 8,
                      color: "var(--sf-white)",
                    }}
                    formatter={(value) => [`${value}%`, "Score"]}
                  />
                  <Bar
                    dataKey="score_percent"
                    radius={[4, 4, 0, 0]}
                    fill="var(--sf-accent)"
                    stroke="var(--sf-accent-strong)"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="sf-muted mt-2 text-sm">
              No assessment scores yet. Complete a quiz or simulation to track progress.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
