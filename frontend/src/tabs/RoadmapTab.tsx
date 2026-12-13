import { useState } from "react";
import type { AppState, RoadmapStep, StepStatus } from "../types";
import {
  Alert,
  Card,
  EmptyState,
  PageHeader,
  Pill,
  SectionHead,
  Stat,
} from "../components/ui";
import { LevelScale, ProgressRail, StepProgress, type StepState } from "../components/charts";
import { Icon } from "../components/icons";

const STATUS_LABEL: Record<StepStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Complete",
  revision: "Revise",
};

const STATUS_CLASS: Record<StepStatus, string> = {
  todo: "sf-status-neutral",
  doing: "sf-status-gap",
  done: "sf-status-met",
  revision: "sf-status-missing",
};

const STATUS_COLOR: Record<StepStatus, string> = {
  todo: "var(--sf-olive)",
  doing: "var(--sf-accent)",
  done: "var(--sf-success)",
  revision: "var(--sf-danger)",
};

/** The roadmap is a sequence, not a schedule, so its route indicator encodes
 *  order and state only — never invented dates or durations. */
const STEP_STATE: Record<StepStatus, StepState> = {
  done: "done",
  doing: "current",
  revision: "error",
  todo: "todo",
};

export default function RoadmapTab({ state }: { state: AppState }) {
  const roadmap = state.roadmap;

  // Task checkboxes are a local scratchpad and are not saved to the server.
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [selectedOrder, setSelectedOrder] = useState<number | null>(null);

  if (!roadmap || roadmap.steps.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader
          kicker="Roadmap"
          title="The route, in order."
          description="A checkpointed sequence from your current profile to the target role."
        />
        <EmptyState title="No roadmap yet">
          Save a target role in Profile to generate an ordered learning plan.
        </EmptyState>
      </div>
    );
  }

  const steps = [...roadmap.steps].sort((a, b) => a.order - b.order);
  const doneSteps = steps.filter((step) => step.status === "done").length;
  const doingSteps = steps.filter((step) => step.status === "doing").length;
  const revisionSteps = steps.filter((step) => step.status === "revision").length;
  const percent = Math.round((doneSteps / steps.length) * 100);
  const active: RoadmapStep = steps.find((step) => step.order === selectedOrder) ?? steps[0];
  const activeDone = active.practice_tasks.filter(
    (task) => checks[`${active.skill}:${task}`],
  ).length;
  const checklistPct =
    active.practice_tasks.length > 0
      ? Math.round((activeDone / active.practice_tasks.length) * 100)
      : 0;
  const activeIndex = steps.findIndex((step) => step.order === active.order);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Learning roadmap"
        title="The route, in order."
        description={
          roadmap.est_hours > 0
            ? `${steps.length} checkpoints · roughly ${roadmap.est_hours} focused hours from here.`
            : "Your personalised sequence of learning checkpoints."
        }
        meta={<Pill>{percent}% complete</Pill>}
      />

      <div className="sf-stat-strip grid-cols-2 lg:grid-cols-4">
        <Stat label="Checkpoints" value={String(steps.length)} note={`${doneSteps} complete`} />
        <Stat
          label="Completion"
          value={`${percent}%`}
          note={<ProgressRail value={percent} label="Roadmap completion" ticks />}
          large
        />
        <Stat label="In progress" value={String(doingSteps)} note="currently open" />
        <Stat
          label="Needs revision"
          value={String(revisionSteps)}
          note={revisionSteps > 0 ? "flagged by assessment" : "nothing flagged"}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="Route"
            title="The sequence at a glance"
            meta={
              <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                {doneSteps}/{steps.length} checkpoints
              </span>
            }
          />
          <div className="mb-5 mt-1">
            <StepProgress
              ariaLabel="Roadmap route"
              dense
              responsive
              steps={steps.map((step) => ({
                label: step.skill,
                state: STEP_STATE[step.status],
                hint: `Level ${step.target_level}`,
              }))}
            />
          </div>

          <SectionHead
            kicker="Checkpoint ledger"
            title="Every step on one page"
            meta={<span className="sf-mono text-[10px] text-[var(--sf-muted)]">select to open</span>}
          />

          <div className="grid grid-cols-[26px_minmax(0,1fr)_auto] items-end gap-3 border-b border-[var(--sf-border)] px-1 pb-1.5">
            <span className="sf-eyebrow">#</span>
            <span className="sf-eyebrow">Checkpoint</span>
            <span className="sf-eyebrow text-right">Status</span>
          </div>

          <ul className="divide-y divide-[var(--sf-border-soft)] border-b border-[var(--sf-border-soft)]">
            {steps.map((step, index) => {
              const isActive = step.order === active.order;
              const doneTasks = step.practice_tasks.filter(
                (task) => checks[`${step.skill}:${task}`],
              ).length;
              return (
                <li key={step.order}>
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(step.order)}
                    aria-pressed={isActive}
                    aria-label={`Checkpoint ${index + 1}: ${step.skill}, ${
                      STATUS_LABEL[step.status] ?? step.status
                    }, target level ${step.target_level} of 5, ${doneTasks} of ${
                      step.practice_tasks.length
                    } tasks ticked`}
                    className={`group grid w-full grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-3 px-1 py-2.5 text-left transition ${
                      isActive
                        ? "bg-[var(--sf-surface-strong)]"
                        : "hover:bg-[var(--sf-surface-strong)]"
                    }`}
                  >
                    <span
                      className={`sf-mono text-[0.62rem] tabular-nums ${
                        step.status === "done"
                          ? "text-[var(--sf-success)]"
                          : isActive
                            ? "text-[var(--sf-accent-ink)]"
                            : "text-[var(--sf-faint)]"
                      }`}
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block truncate text-[0.84rem] ${
                          isActive
                            ? "font-semibold text-[var(--sf-heading)]"
                            : "font-medium text-[var(--sf-text)]"
                        }`}
                      >
                        {step.skill}
                      </span>
                      <span className="sf-mono mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] uppercase tracking-wider text-[var(--sf-faint)]">
                        <span>level {step.target_level}/5</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {doneTasks}/{step.practice_tasks.length} tasks
                        </span>
                        {step.resources.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{step.resources.length} resources</span>
                          </>
                        )}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={`sf-status ${STATUS_CLASS[step.status]}`}>
                        {STATUS_LABEL[step.status] ?? step.status}
                      </span>
                      <Icon
                        name="chevronRight"
                        size={12}
                        className={
                          isActive ? "text-[var(--sf-accent)]" : "text-[var(--sf-faint)]"
                        }
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="min-w-0 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="sf-kicker mb-1">
                Checkpoint {String(activeIndex + 1).padStart(2, "0")} of{" "}
                {String(steps.length).padStart(2, "0")}
              </p>
              <h3 className="sf-page-title">{active.skill}</h3>
              <p className="sf-mono mt-1 text-[0.66rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
                target level {active.target_level}/5
              </p>
            </div>
            <span className={`sf-status ${STATUS_CLASS[active.status]}`}>
              {STATUS_LABEL[active.status] ?? active.status}
            </span>
          </div>

          <div className="mt-4">
            <LevelScale
              current={active.target_level}
              required={active.target_level}
              mode="value"
              showTicks
              size="md"
              label={`This checkpoint targets level ${active.target_level} of 5`}
            />
          </div>

          {active.status === "revision" && (
            <div className="mt-4">
              <Alert kind="error" title="Revision required">
                Assessment results flagged this skill for review. Revisit the fundamentals, finish
                the tasks, then retake the assessment.
              </Alert>
            </div>
          )}

          {active.mini_project && (
            <div className="mt-4 border-l-2 border-[var(--sf-accent)] pl-3">
              <p className="sf-eyebrow">Mini-project</p>
              <p className="mt-1 text-[0.84rem] leading-relaxed text-[var(--sf-ink-2)]">
                {active.mini_project}
              </p>
            </div>
          )}

          <div className="mt-5">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="sf-eyebrow">Practice tasks</p>
              <span className="sf-mono text-[0.6rem] text-[var(--sf-faint)]">
                {activeDone}/{active.practice_tasks.length} · session only
              </span>
            </div>
            {active.practice_tasks.length > 0 ? (
              <>
                <ProgressRail
                  value={checklistPct}
                  label="Practice tasks ticked this session"
                  tone={checklistPct === 100 ? "success" : "accent"}
                  size="md"
                  ticks
                />
                <p className="mt-1.5 text-[0.66rem] text-[var(--sf-faint)]">
                  Ticks are a scratchpad for this visit; assessments update the checkpoint itself.
                </p>
                <div className="mt-3 divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
                  {active.practice_tasks.map((task) => {
                    const key = `${active.skill}:${task}`;
                    const checked = checks[key] ?? false;
                    return (
                      <label
                        key={key}
                        className="flex cursor-pointer items-start gap-2.5 py-2.5 text-[0.82rem] transition hover:bg-[var(--sf-surface-strong)]"
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 shrink-0"
                          style={{ accentColor: "var(--sf-accent)" }}
                          checked={checked}
                          onChange={(event) =>
                            setChecks((prev) => ({ ...prev, [key]: event.target.checked }))
                          }
                        />
                        <span
                          className={
                            checked
                              ? "text-[var(--sf-faint)] line-through"
                              : "text-[var(--sf-ink-2)]"
                          }
                        >
                          {task}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="sf-muted text-sm">No practice tasks for this checkpoint.</p>
            )}
          </div>

          {active.resources.length > 0 && (
            <div className="mt-5 border-t border-[var(--sf-border-soft)] pt-3">
              <p className="sf-eyebrow mb-2">Resources</p>
              <div className="flex flex-wrap gap-1.5">
                {active.resources.map((resource) => (
                  <a
                    key={resource.url}
                    href={resource.url}
                    target="_blank"
                    rel="noreferrer"
                    className="sf-chip"
                  >
                    {resource.title}
                    <Icon name="external" size={10} />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <SectionHead
          kicker="Distribution"
          title="Checkpoint status"
          meta={
            <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
              {doneSteps} of {steps.length} done
            </span>
          }
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(["done", "doing", "revision", "todo"] as const).map((status) => {
            const count = steps.filter((step) => step.status === status).length;
            return (
              <div key={status} className="border-t border-[var(--sf-border-soft)] pt-2">
                <div className="flex items-center gap-2">
                  <span className="sf-legend-dot" style={{ background: STATUS_COLOR[status] }} />
                  <span className="text-[0.78rem] font-medium text-[var(--sf-heading)]">
                    {STATUS_LABEL[status]}
                  </span>
                  <span className="sf-mono ml-auto text-[0.72rem] tabular-nums text-[var(--sf-muted)]">
                    {count}/{steps.length}
                  </span>
                </div>
                <div className="mt-2">
                  <ProgressRail
                    value={(count / steps.length) * 100}
                    tone={
                      status === "done"
                        ? "success"
                        : status === "revision"
                          ? "danger"
                          : status === "doing"
                            ? "accent"
                            : "muted"
                    }
                    label={`${STATUS_LABEL[status]} checkpoints`}
                    size="md"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
