import { useState } from "react";
import type { AppState, StepStatus } from "../types";
import { Alert, Card, Metric, Pill } from "../components/ui";
import { ProgressBar } from "../components/inputs";

const STATUS_BADGES: Record<StepStatus, string> = {
  todo: "To Do",
  doing: "In Progress",
  done: "Completed",
  revision: "Needs Revision",
};

const STATUS_COLOR: Record<StepStatus, string> = {
  todo: "var(--sf-muted)",
  doing: "var(--sf-accent)",
  done: "var(--sf-success)",
  revision: "var(--sf-danger)",
};

const STATUS_BACKGROUND: Record<StepStatus, string> = {
  todo: "var(--sf-surface-strong)",
  doing: "var(--sf-pill-bg)",
  done: "var(--sf-success-bg)",
  revision: "var(--sf-danger-bg)",
};

export default function RoadmapTab({ state }: { state: AppState }) {
  const roadmap = state.roadmap;

  // Task checkboxes are a local scratchpad and are not saved to the server.
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [selectedOrder, setSelectedOrder] = useState<number | null>(null);

  if (!roadmap || roadmap.steps.length === 0) {
    return (
      <Alert kind="info">
        No learning roadmap generated yet. Complete your profile to build your plan.
      </Alert>
    );
  }

  const steps = [...roadmap.steps].sort((a, b) => a.order - b.order);
  const doneSteps = steps.filter((s) => s.status === "done").length;
  const active = steps.find((s) => s.order === selectedOrder) ?? steps[0];

  return (
    <div className="sf-animate space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sf-eyebrow">Roadmap</p>
          <h2 className="sf-page-title">Learning Roadmap</h2>
          <p className="sf-muted">
            {roadmap.est_hours > 0
              ? `${roadmap.est_hours} hours estimated`
              : "Your personalized sequence of learning steps."}
          </p>
        </div>
        <Pill>{steps.length} checkpoints</Pill>
      </header>

      {/* readouts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Steps" value={String(steps.length)} />
        <Metric label="Completed" value={`${doneSteps}/${steps.length}`} />
        <Metric label="In Progress" value={String(steps.filter((s) => s.status === "doing").length)} />
        <div className="flex flex-col justify-center">
          <p className="sf-eyebrow mb-2">Progress</p>
          <ProgressBar value={(doneSteps / steps.length) * 100} />
        </div>
      </div>

      {/* checkpoint timeline */}
      <Card className="relative overflow-hidden p-4">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 0%, rgba(111,155,234,0.10), transparent 45%)",
          }}
        />
        <div className="relative">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="sf-eyebrow">Roadmap</p>
              <h3 className="sf-section-title">Checkpoints</h3>
            </div>
            <span className="sf-muted text-xs">Select a step to open its tasks.</span>
          </div>

          <div className="sf-scroll overflow-x-auto pb-2">
            <div className="relative flex min-w-max gap-2 py-2">
              <div className="absolute left-8 right-8 top-[30px] h-px bg-[var(--sf-border)]" />
              {steps.map((step) => {
                const isActive = step.order === active.order;
                const color = STATUS_COLOR[step.status];
                return (
                  <button
                    key={step.order}
                    onClick={() => setSelectedOrder(step.order)}
                    className={`relative z-10 flex w-36 shrink-0 flex-col items-center gap-2 rounded-lg border p-3 text-center transition ${
                      isActive
                        ? "border-[var(--sf-accent)] bg-[var(--sf-surface-strong)]"
                        : "border-[var(--sf-border-soft)] hover:border-[var(--sf-border)]"
                    }`}
                    aria-label={`Checkpoint ${step.order}: ${step.skill}, ${STATUS_BADGES[step.status]}`}
                  >
                    <span
                      className="grid h-9 w-9 place-items-center rounded-full border-2 font-mono text-xs font-semibold"
                      style={{ color, borderColor: color, background: "var(--sf-surface)" }}
                    >
                      {String(step.order).padStart(2, "0")}
                    </span>
                    <span
                      className="sf-mono text-[9px] font-semibold uppercase tracking-wider"
                      style={{ color }}
                    >
                      {STATUS_BADGES[step.status] ?? step.status}
                    </span>
                    <span className="w-full truncate text-xs font-semibold">{step.skill}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        {/* selected checkpoint */}
        <Card className="min-w-0 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="sf-eyebrow">Checkpoint {String(active.order).padStart(2, "0")}</p>
              <h3 className="sf-page-title">{active.skill}</h3>
              <p className="sf-muted text-xs">Target level {active.target_level}/5</p>
            </div>
            <span
              className="rounded px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider"
              style={{
                background: STATUS_BACKGROUND[active.status],
                color: STATUS_COLOR[active.status],
              }}
            >
              {STATUS_BADGES[active.status] ?? active.status}
            </span>
          </div>

          {active.status === "revision" && (
            <div className="mt-3">
              <Alert kind="error">
                <strong>Revision Required:</strong> Assessment results flagged this skill for
                review. Revisit the fundamentals and finish the to-do list before retaking.
              </Alert>
            </div>
          )}

          {active.mini_project && (
            <div className="mt-4 border-l-2 border-[var(--sf-accent)] pl-3">
              <p className="sf-eyebrow">Mini-project</p>
              <p className="mt-1 text-sm">{active.mini_project}</p>
            </div>
          )}

          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="sf-eyebrow">To-do list</p>
              <span className="text-[10px] text-[var(--sf-muted)]">Local scratchpad</span>
            </div>
            {active.practice_tasks.length > 0 ? (
              <div className="space-y-1.5">
                {active.practice_tasks.map((task) => {
                  const key = `${active.skill}:${task}`;
                  return (
                    <label
                      key={key}
                      className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] px-3 py-2 text-sm transition hover:border-[var(--sf-border)]"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        style={{ accentColor: "var(--sf-accent)" }}
                        checked={checks[key] ?? false}
                        onChange={(e) =>
                          setChecks((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                      />
                      <span className={checks[key] ? "text-[var(--sf-muted)] line-through" : ""}>
                        {task}
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="sf-muted text-sm">No practice tasks for this checkpoint.</p>
            )}
          </div>

          {active.resources.length > 0 && (
            <div className="mt-4">
              <p className="sf-eyebrow mb-2">Resources</p>
              <div className="flex flex-wrap gap-1.5">
                {active.resources.map((res) => (
                  <a
                    key={res.url}
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded border border-[var(--sf-border-soft)] bg-[var(--sf-pill-bg)] px-2 py-1 text-xs text-[var(--sf-accent)] hover:border-[var(--sf-accent)]"
                  >
                    {res.title}
                  </a>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* progress */}
        <div className="space-y-4">
          <Card className="p-4">
            <p className="sf-eyebrow">Progress</p>
            <h3 className="sf-section-title mb-3">Completion</h3>
            <div className="grid grid-cols-2 gap-3">
              <Metric label="Done" value={String(doneSteps)} />
              <Metric label="Remaining" value={String(steps.length - doneSteps)} />
            </div>
            <div className="mt-3">
              <ProgressBar value={(doneSteps / steps.length) * 100} />
            </div>
          </Card>

          <Card className="p-4">
            <p className="sf-eyebrow">Steps</p>
            <h3 className="sf-section-title mb-3">All Steps</h3>
            <div className="max-h-72 space-y-1 overflow-y-auto pr-1 sf-scroll">
              {steps.map((step) => {
                const isActive = step.order === active.order;
                return (
                  <button
                    key={step.order}
                    onClick={() => setSelectedOrder(step.order)}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition ${
                      isActive
                        ? "bg-[var(--sf-surface-strong)] text-[var(--sf-heading)]"
                        : "text-[var(--sf-muted)] hover:text-[var(--sf-text)]"
                    }`}
                  >
                    <span className="sf-mono w-6 shrink-0 text-[10px]">
                      {String(step.order).padStart(2, "0")}
                    </span>
                    <span className="truncate">{step.skill}</span>
                    <span
                      className="ml-auto shrink-0 font-mono text-[9px] uppercase"
                      style={{ color: STATUS_COLOR[step.status] }}
                    >
                      {step.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
