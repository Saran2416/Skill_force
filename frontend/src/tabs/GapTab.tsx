import { useMemo, useState } from "react";
import type { AppState, GapItem, Priority } from "../types";
import {
  Alert,
  Card,
  EmptyState,
  PageHeader,
  Pill,
  SectionHead,
  Stat,
} from "../components/ui";
import { DumbbellChart, LevelScale } from "../components/charts";
import { Icon } from "../components/icons";

const PRIORITY_LABEL: Record<Priority, string> = {
  must: "Must have",
  good: "Good to have",
  bonus: "Bonus",
};

const PRIORITY_ORDER: Record<Priority, number> = { must: 0, good: 1, bonus: 2 };

interface GapRow {
  skill: string;
  current: number;
  required: number;
  gap: number;
  priority: Priority;
  note: string;
}

/** The distance between the profile and the role, read as a ladder. */
export default function GapTab({
  state,
  onPracticeSkill,
}: {
  state: AppState;
  onPracticeSkill?: (skill: string) => void;
}) {
  const gap = state.gap;
  const requirements = state.requirements;
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);

  const rows = useMemo<GapRow[]>(() => {
    if (!requirements) return [];
    const gapIndex = new Map<string, GapItem>();
    (gap?.gaps ?? []).forEach((item) => gapIndex.set(item.skill.trim().toLowerCase(), item));
    const profileIndex = new Map(
      state.profile.skills.map((item) => [item.name.trim().toLowerCase(), item.level]),
    );

    return requirements.requirements
      .map((requirement) => {
        const key = requirement.skill.trim().toLowerCase();
        const recorded = gapIndex.get(key);
        const current = recorded?.current ?? profileIndex.get(key) ?? 0;
        return {
          skill: requirement.skill,
          current,
          required: requirement.level_required,
          gap: recorded?.gap ?? Math.max(0, requirement.level_required - current),
          priority: (recorded?.priority ?? requirement.priority) as Priority,
          note: requirement.note,
        };
      })
      .sort((a, b) => {
        const priority = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
        if (priority !== 0) return priority;
        return b.gap - a.gap || a.skill.localeCompare(b.skill);
      });
  }, [gap, requirements, state.profile.skills]);

  if (!gap || !requirements) {
    return (
      <div className="space-y-5">
        <PageHeader
          kicker="Gap analysis"
          title="Distance to the role."
          description="The ledger compares your recorded levels with the role's requirements, weighted by how much the role depends on each skill."
        />
        <EmptyState title="No gap readout yet">
          Save a target role in Profile to generate the requirement ladder.
        </EmptyState>
      </div>
    );
  }

  const openGaps = rows.filter((row) => row.gap > 0);
  const active =
    rows.find((row) => row.skill === selectedSkill) ??
    openGaps[0] ??
    rows[0] ??
    null;

  const mustGaps = openGaps.filter((row) => row.priority === "must");
  const remainingLevels = openGaps.reduce((sum, row) => sum + row.gap, 0);
  const maxGap = Math.max(1, ...openGaps.map((row) => row.gap));
  const magnitude = [...openGaps].sort((a, b) => b.gap - a.gap || a.skill.localeCompare(b.skill));

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Gap analysis"
        title="Distance to the role."
        description={`Every requirement for ${requirements.role}${
          requirements.company ? ` at ${requirements.company}` : ""
        }, ordered by how far your profile sits from the bar.`}
        meta={<Pill>{openGaps.length} open</Pill>}
      />

      <div className="sf-stat-strip grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Role match"
          value={`${Number(gap.match_percent).toLocaleString()}%`}
          note="priority-weighted"
          large
        />
        <Stat
          label="Requirements met"
          value={`${rows.length - openGaps.length}/${rows.length}`}
          note={`${mustGaps.length} must-have gap${mustGaps.length === 1 ? "" : "s"} open`}
        />
        <Stat label="Open gaps" value={String(openGaps.length)} note="below the required level" />
        <Stat
          label="Levels to close"
          value={String(remainingLevels)}
          note="sum of missing levels"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="Requirement ladder"
            title="Current versus required"
            meta={
              <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                ordered by severity
              </span>
            }
          />
          {rows.length === 0 ? (
            <EmptyState title="No requirements to compare" />
          ) : (
            <div className="sf-scroll overflow-x-auto">
              <div className="min-w-[18rem]">
                <DumbbellChart
                  items={rows.map((row) => ({
                    label: row.skill,
                    current: row.current,
                    required: row.required,
                    meta: PRIORITY_LABEL[row.priority],
                  }))}
                  selected={active?.skill ?? null}
                  onSelect={setSelectedSkill}
                  label="Current and required level by skill"
                />
              </div>
            </div>
          )}
        </Card>

        <Card className="min-w-0 p-5">
          <SectionHead kicker="Selected requirement" title={active ? active.skill : "No selection"} />
          {active ? (
            <div>
              <div className="flex items-end justify-between gap-3 border-b border-[var(--sf-border-soft)] pb-4">
                <div>
                  <p className="sf-eyebrow">Current level</p>
                  <p className="sf-num text-3xl font-semibold leading-none text-[var(--sf-data)]">
                    {active.current}
                    <span className="text-base font-normal text-[var(--sf-faint)]">/5</span>
                  </p>
                </div>
                <Icon name="arrowRight" size={18} className="mb-1 text-[var(--sf-faint)]" />
                <div className="text-right">
                  <p className="sf-eyebrow">Required</p>
                  <p className="sf-num text-3xl font-semibold leading-none text-[var(--sf-accent)]">
                    {active.required}
                    <span className="text-base font-normal text-[var(--sf-faint)]">/5</span>
                  </p>
                </div>
              </div>

              <div className="mt-3">
                <LevelScale current={active.current} required={active.required} />
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
                <div>
                  <dt className="sf-eyebrow">Priority</dt>
                  <dd className="mt-1">
                    <span
                      className={`sf-status ${
                        active.priority === "must"
                          ? "sf-status-missing"
                          : active.priority === "good"
                            ? "sf-status-gap"
                            : "sf-status-neutral"
                      }`}
                    >
                      {PRIORITY_LABEL[active.priority]}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="sf-eyebrow">Distance</dt>
                  <dd className="sf-mono mt-1 text-sm font-medium text-[var(--sf-heading)]">
                    {active.gap > 0 ? `${active.gap} level${active.gap === 1 ? "" : "s"} short` : "Met"}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-[var(--sf-border-soft)] pt-3">
                <p className="sf-eyebrow">Why the role asks for it</p>
                <p className="mt-1 text-[0.82rem] leading-relaxed text-[var(--sf-ink-2)]">
                  {active.note || "No note was supplied for this requirement."}
                </p>
              </div>

              {onPracticeSkill && (
                <button
                  className="sf-btn sf-btn-primary mt-4 w-full"
                  onClick={() => onPracticeSkill(active.skill)}
                >
                  Practise {active.skill}
                  <Icon name="arrowRight" size={13} />
                </button>
              )}
            </div>
          ) : (
            <p className="sf-muted text-sm">Select a requirement to inspect it.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="Gap magnitude"
            title="Where the distance is largest"
            meta={
              <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                {Math.min(8, magnitude.length)} of {magnitude.length} · full list below
              </span>
            }
          />
          {magnitude.length === 0 ? (
            <p className="text-[0.84rem] font-medium text-[var(--sf-success)]">
              No open gaps. Every requirement is at or above the bar.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-[minmax(90px,1fr)_minmax(90px,2fr)_40px] items-end gap-3 border-b border-[var(--sf-border)] pb-1">
                <span className="sf-eyebrow">Skill</span>
                <span className="sf-mono flex justify-between text-[9px] leading-none text-[var(--sf-faint)]">
                  <span>0</span>
                  <span>{maxGap} levels short</span>
                </span>
                <span className="sf-eyebrow text-right">Gap</span>
              </div>
              <div className="divide-y divide-[var(--sf-border-soft)] border-b border-[var(--sf-border-soft)]">
                {magnitude.slice(0, 8).map((row) => (
                  <button
                    key={row.skill}
                    type="button"
                    onClick={() => setSelectedSkill(row.skill)}
                    className={`grid w-full grid-cols-[minmax(90px,1fr)_minmax(90px,2fr)_40px] items-center gap-3 py-2.5 text-left transition hover:bg-[var(--sf-surface-strong)] ${
                      active?.skill === row.skill ? "bg-[var(--sf-surface-strong)]" : ""
                    }`}
                    aria-label={`${row.skill}, ${row.gap} level${row.gap === 1 ? "" : "s"} short`}
                  >
                    <span className="min-w-0 truncate pl-1 text-[0.8rem] font-medium text-[var(--sf-heading)]">
                      {row.skill}
                    </span>
                    <span className="sf-bar-track" aria-hidden="true">
                      <span
                        className="sf-bar-fill"
                        style={{ width: `${(row.gap / maxGap) * 100}%`, background: "var(--sf-accent)" }}
                      />
                    </span>
                    <span className="sf-mono text-right text-[0.72rem] font-medium text-[var(--sf-accent-ink)]">
                      −{row.gap}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="sf-mono mt-3 text-[9px] uppercase tracking-[0.12em] text-[var(--sf-faint)]">
            A level is one step on the 1–5 scale
          </p>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <SectionHead kicker="Strengths" title="Already at the bar" />
            {gap.strengths.length > 0 ? (
              <ul className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
                {gap.strengths.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 py-2 text-[0.82rem] text-[var(--sf-ink-2)]">
                    <Icon name="check" size={13} className="mt-1 shrink-0 text-[var(--sf-success)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sf-muted text-sm">No strengths recorded yet.</p>
            )}
          </Card>

          <Alert kind="info" title="How match is weighted">
            Must-have requirements count three times, good-to-have twice, and bonus once. A single
            missing must-have therefore moves readiness more than a bonus skill at the same level.
          </Alert>
        </div>
      </div>

      <Card className="min-w-0 p-5">
        <SectionHead
          kicker="Open gaps"
          title="The work queue"
          meta={<Pill>{openGaps.length} skills</Pill>}
        />
        {openGaps.length === 0 ? (
          <p className="text-[0.84rem] font-medium text-[var(--sf-success)]">
            No skill gaps. You meet or exceed all role requirements.
          </p>
        ) : (
          <div className="sf-scroll overflow-x-auto">
            <table className="sf-table">
              <thead>
                <tr>
                  <th scope="col">Skill</th>
                  <th scope="col">Priority</th>
                  <th scope="col">Now → need</th>
                  <th scope="col" className="hidden text-right sm:table-cell">
                    <span className="hidden sm:inline">Levels </span>short
                  </th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {openGaps.map((row) => (
                  <tr key={row.skill}>
                    <td className="sf-cell-lead">{row.skill}</td>
                    <td>
                      <span
                        className={`sf-status ${
                          row.priority === "must"
                            ? "sf-status-missing"
                            : row.priority === "good"
                              ? "sf-status-gap"
                              : "sf-status-neutral"
                        }`}
                      >
                        {PRIORITY_LABEL[row.priority]}
                      </span>
                    </td>
                    <td className="sf-mono text-[0.74rem]">
                      <span className="text-[var(--sf-data)]">{row.current}</span>
                      <span className="px-1 text-[var(--sf-faint)]">→</span>
                      <span className="font-medium text-[var(--sf-accent-ink)]">{row.required}</span>
                      <span className="ml-1.5 text-[0.68rem] text-[var(--sf-accent-ink)] sm:hidden">
                        (−{row.gap})
                      </span>
                    </td>
                    <td className="sf-mono hidden text-right text-[0.74rem] font-medium text-[var(--sf-accent-ink)] sm:table-cell">
                      −{row.gap}
                    </td>
                    <td className="text-right">
                      {onPracticeSkill && (
                        <button
                          className="sf-btn sf-btn-ghost sf-btn-sm"
                          onClick={() => onPracticeSkill(row.skill)}
                          aria-label={`Practise ${row.skill}`}
                        >
                          <span className="hidden sm:inline">Practise</span>
                          <Icon name="arrowUpRight" size={11} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
