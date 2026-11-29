import { useEffect, useState } from "react";
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";
import { api } from "../api";
import type { AppState, Priority, RadarData } from "../types";
import { Alert, Card, Metric, Pill } from "../components/ui";

type Comparison = {
  skill: string;
  current: number;
  required: number;
  gap: number;
  priority: Priority | null;
};

function TowerBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="relative h-44 w-3.5 rounded-sm border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)]">
      <div
        className="absolute inset-x-0 bottom-0 rounded-sm transition-all duration-300"
        style={{ height: `${Math.max(3, (value / 5) * 100)}%`, background: color, opacity: 0.85 }}
      />
    </div>
  );
}

export default function GapTab({ state }: { state: AppState }) {
  const gap = state.gap;
  const [radar, setRadar] = useState<RadarData | null>(null);
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<RadarData>("/gap/radar")
      .then((d) => {
        if (!cancelled) setRadar(d);
      })
      .catch(() => {
        if (!cancelled) setRadar(null);
      });
    return () => {
      cancelled = true;
    };
  }, [state]);

  if (!gap) {
    return (
      <Card className="p-5 text-sm">
        No skill gap analysis available yet. Save your profile to compute gaps.
      </Card>
    );
  }

  const radarRows = (radar?.labels ?? []).map((label, i) => ({
    skill: label,
    current: radar?.current[i] ?? 0,
    required: radar?.required[i] ?? 0,
  }));
  const source = radarRows.length > 0 ? radarRows : gap.gaps;
  const comparison: Comparison[] = source.map((row) => {
    const item = gap.gaps.find((g) => g.skill === row.skill);
    return {
      skill: row.skill,
      current: row.current,
      required: row.required,
      gap: item?.gap ?? row.required - row.current,
      priority: item?.priority ?? null,
    };
  });
  const active =
    comparison.find((c) => c.skill === selectedSkill) ??
    comparison.find((c) => c.gap > 0) ??
    comparison[0] ??
    null;

  const priorityStyle: Record<Priority, { color: string; background: string }> = {
    must: { color: "var(--sf-danger)", background: "var(--sf-danger-bg)" },
    good: { color: "var(--sf-accent)", background: "var(--sf-pill-bg)" },
    bonus: { color: "var(--sf-muted)", background: "var(--sf-surface-strong)" },
  };

  return (
    <div className="sf-animate space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sf-eyebrow">Workspace / Gap Analysis</p>
          <h2 className="sf-page-title">Skill Gap &amp; Readiness</h2>
          <p className="sf-muted">Inspect each skill tower to compare current and required levels.</p>
        </div>
        <Pill>
          <span className="sf-status-dot text-[var(--sf-danger)]" />
          {comparison.filter((c) => c.gap > 0).length} gaps
        </Pill>
      </header>

      {/* readouts */}
      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        <Card className="p-4">
          <Metric label="Role Match" value={`${Number(gap.match_percent).toLocaleString()}%`} />
        </Card>
        <Alert kind="info">
          Readiness is weighted by priority: <strong>must-have</strong> skills carry 3× weight,{" "}
          <strong>good-to-have</strong> 2×, and <strong>bonus</strong> 1×.
        </Alert>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        {/* interactive towers */}
        <Card className="min-w-0 p-4">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="sf-eyebrow">Comparison towers</p>
              <h3 className="sf-section-title">Current vs. Required</h3>
            </div>
            <div className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-[var(--sf-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="sf-status-dot text-[var(--sf-accent)]" /> Current
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="sf-status-dot text-[var(--sf-danger)]" /> Required
              </span>
            </div>
          </div>

          {comparison.length === 0 ? (
            <p className="sf-muted text-sm">No comparison data available.</p>
          ) : (
            <div className="sf-scroll overflow-x-auto pb-2">
              <div className="flex min-w-max gap-1">
                {comparison.map((c) => {
                  const isActive = active?.skill === c.skill;
                  return (
                    <button
                      key={c.skill}
                      onClick={() => setSelectedSkill(c.skill)}
                      className={`flex w-16 shrink-0 flex-col items-center gap-1.5 rounded-md border p-2 transition ${
                        isActive
                          ? "border-[var(--sf-accent)] bg-[var(--sf-surface-strong)]"
                          : "border-transparent hover:border-[var(--sf-border-soft)]"
                      }`}
                      aria-label={`Compare ${c.skill}: current ${c.current}, required ${c.required}`}
                    >
                      <div className="flex items-end gap-1.5">
                        <div className="flex flex-col items-center gap-1">
                          <span className="sf-mono text-[9px] text-[var(--sf-accent)]">{c.current}</span>
                          <TowerBar value={c.current} color="var(--sf-accent)" />
                        </div>
                        <div className="flex flex-col items-center gap-1">
                          <span className="sf-mono text-[9px] text-[var(--sf-danger)]">{c.required}</span>
                          <TowerBar value={c.required} color="var(--sf-danger)" />
                        </div>
                      </div>
                      <span className="sf-mono h-8 w-full overflow-hidden text-[9px] leading-tight text-[var(--sf-muted)]">
                        {c.skill}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        {/* selected comparison */}
        <Card className="p-4">
          <p className="sf-eyebrow">Node detail</p>
          <h3 className="sf-section-title">{active ? active.skill : "No skill selected"}</h3>
          {active ? (
            <>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Metric label="Current" value={`${active.current}/5`} />
                <Metric label="Required" value={`${active.required}/5`} />
              </div>
              <div className="mt-4 space-y-3">
                {[
                  { label: "Current", value: active.current, color: "var(--sf-accent)" },
                  { label: "Required", value: active.required, color: "var(--sf-danger)" },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="flex justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--sf-muted)]">
                      <span>{row.label}</span>
                      <span>{row.value}/5</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)]">
                      <div
                        className="h-full rounded transition-all duration-300"
                        style={{ width: `${(row.value / 5) * 100}%`, background: row.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <p className="sf-eyebrow">Delta</p>
                  <p
                    className="sf-mono text-lg font-semibold"
                    style={{ color: active.gap > 0 ? "var(--sf-danger)" : "var(--sf-success)" }}
                  >
                    {active.gap > 0 ? `-${active.gap}` : active.gap < 0 ? `+${-active.gap}` : "Met"}
                  </p>
                </div>
                <div>
                  <p className="sf-eyebrow">Priority</p>
                  {active.priority ? (
                    <span
                      className="mt-1 inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                      style={{
                        background: priorityStyle[active.priority].background,
                        color: priorityStyle[active.priority].color,
                      }}
                    >
                      {active.priority}
                    </span>
                  ) : (
                    <span className="sf-mono mt-1 inline-block text-xs text-[var(--sf-success)]">
                      Satisfied
                    </span>
                  )}
                </div>
              </div>
            </>
          ) : (
            <p className="sf-muted mt-2 text-sm">Select a tower to inspect the comparison.</p>
          )}
        </Card>
      </div>

      {/* radar and strengths */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0 p-4">
          <p className="sf-eyebrow">Competency radar</p>
          <h3 className="sf-section-title mb-2">Coverage Overview</h3>
          {radar && radarRows.length > 0 ? (
            <div className="sf-scroll h-72 w-full overflow-x-auto">
              <div className="h-full min-w-[320px]">
                <ResponsiveContainer>
                  <RadarChart data={radarRows} outerRadius="72%">
                    <PolarGrid stroke="var(--sf-border)" />
                    <PolarAngleAxis dataKey="skill" tick={{ fill: "var(--sf-muted)", fontSize: 10 }} />
                    <PolarRadiusAxis
                      domain={[0, 5]}
                      ticks={[0, 1, 2, 3, 4, 5]}
                      tick={{ fill: "var(--sf-muted)", fontSize: 10 }}
                      axisLine={false}
                    />
                    <Radar
                      name="Current"
                      dataKey="current"
                      stroke="var(--sf-accent)"
                      strokeWidth={2}
                      fill="var(--sf-accent)"
                      fillOpacity={0.2}
                    />
                    <Radar
                      name="Required"
                      dataKey="required"
                      stroke="var(--sf-danger)"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      fill="var(--sf-danger)"
                      fillOpacity={0.12}
                    />
                    <Legend />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            <p className="sf-muted text-sm">No radar data available to chart.</p>
          )}
        </Card>

        <Card className="p-4">
          <p className="sf-eyebrow">Positive signals</p>
          <h3 className="sf-section-title mb-3">Core Strengths</h3>
          {gap.strengths.length > 0 ? (
            <ul className="space-y-2 text-sm">
              {gap.strengths.map((s) => (
                <li key={s} className="flex gap-2">
                  <span className="sf-status-dot mt-2 shrink-0 text-[var(--sf-success)]" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="sf-muted text-sm">No specific strengths detected yet.</p>
          )}
        </Card>
      </div>

      {/* gap list */}
      <Card className="p-4">
        <p className="sf-eyebrow">Deficit register</p>
        <h3 className="sf-section-title mb-3">Identified Gaps</h3>
        {gap.gaps.length > 0 ? (
          <div className="space-y-2">
            {gap.gaps.map((item) => (
              <button
                key={item.skill}
                onClick={() => setSelectedSkill(item.skill)}
                className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm transition ${
                  active?.skill === item.skill
                    ? "border-[var(--sf-accent)] bg-[var(--sf-surface-strong)]"
                    : "border-[var(--sf-border-soft)] hover:border-[var(--sf-border)]"
                }`}
              >
                <span className="font-medium">{item.skill}</span>
                <span className="sf-mono text-xs text-[var(--sf-muted)]">
                  {item.current}/5 → {item.required}/5
                </span>
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                  style={{
                    background: priorityStyle[item.priority].background,
                    color: priorityStyle[item.priority].color,
                  }}
                >
                  {item.priority}
                </span>
                <span className="sf-mono text-xs text-[var(--sf-danger)]">-{item.gap}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm font-medium text-[var(--sf-success)]">
            No skill gaps. You meet or exceed all role requirements.
          </p>
        )}
      </Card>
    </div>
  );
}
