import type { ReactNode } from "react";
import { Icon } from "./icons";

/* ---------------------------------------------------------------------------
   Small, honest chart primitives.

   House rules, taken from Carbon's chart guidance, FT Visual Vocabulary and
   the NN/g progress-indicator research:
   - Bars and levels always start at zero and show their scale.
   - Label marks directly; a legend is a fallback, never the only cue.
   - Shape + position + text carry meaning, so colour is never load-bearing.
   - Every figure has an accessible name and a machine-readable value.
   - One accent for "what the role asks for", one blue for "what you hold".
   --------------------------------------------------------------------------- */

const LEVEL_MAX = 5;

/** Tiny invisible table so screen readers get the numbers, not just an image. */
function DataTable({ caption, rows }: { caption: string; rows: string[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>
        {rows.map((row) => (
          <tr key={row.join("|")}>
            {row.map((cell, index) => (
              <td key={index}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* --------------------------------------------------------------------------- */

export interface RingPart {
  label: string;
  value: number;
  color: string;
  /** Optional label shown in the legend when the arc value is a weight, not a count. */
  display?: string;
}

export function RingGauge({
  parts,
  centerValue,
  centerLabel,
  size = 172,
  thickness = 13,
  showLegend = true,
  target,
  children,
}: {
  parts: RingPart[];
  centerValue: ReactNode;
  centerLabel: string;
  size?: number;
  thickness?: number;
  /** Hide the built-in key when the caller renders its own breakdown. */
  showLegend?: boolean;
  /** Optional goal marker, 0–100. */
  target?: number;
  children?: ReactNode;
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const summary = parts
    .map((part) => `${part.display ?? part.value} ${part.label}`)
    .join(", ");
  const centerText =
    typeof centerValue === "string" || typeof centerValue === "number"
      ? String(centerValue)
      : null;

  // The ring is rotated -90deg so 0 sits at twelve o'clock. The target marker
  // is drawn unrotated, hence the extra -90.
  const targetRad = target === undefined ? 0 : ((target * 3.6 - 90) * Math.PI) / 180;
  const markerInner = radius + thickness / 2 + 3;
  const markerOuter = radius + thickness / 2 + 9;

  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          role="img"
          aria-label={`${centerLabel}${centerText ? ` ${centerText}` : ""}. Breakdown: ${summary}`}
          className="sf-chart"
        >
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="var(--sf-surface-muted)"
              strokeWidth={thickness}
            />
            {total > 0 &&
              parts.map((part) => {
                if (part.value <= 0) return null;
                const length = (part.value / total) * circumference;
                const dash = Math.max(length - 3, 0.5);
                const dashOffset = -offset;
                offset += length;
                return (
                  <circle
                    key={part.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={part.color}
                    strokeWidth={thickness}
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={dashOffset}
                  >
                    <title>{`${part.label}: ${part.display ?? part.value}`}</title>
                  </circle>
                );
              })}
          </g>
          {target !== undefined && (
            <line
              x1={size / 2 + Math.cos(targetRad) * markerInner}
              y1={size / 2 + Math.sin(targetRad) * markerInner}
              x2={size / 2 + Math.cos(targetRad) * markerOuter}
              y2={size / 2 + Math.sin(targetRad) * markerOuter}
              stroke="var(--sf-accent)"
              strokeWidth={2}
              strokeLinecap="round"
            >
              <title>{`Goal: ${target}%`}</title>
            </line>
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="sf-num text-[2.1rem] font-semibold leading-none text-[var(--sf-heading)]">
              {centerValue}
            </div>
            <div className="sf-eyebrow mt-1.5">{centerLabel}</div>
          </div>
        </div>
      </div>

      {showLegend && (
        <div className="min-w-0 flex-1">
          <ul className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
            {parts.map((part) => (
              <li key={part.label} className="flex items-center gap-2 py-1.5">
                <span className="sf-legend-dot" style={{ background: part.color }} />
                <span className="min-w-0 flex-1 truncate text-xs text-[var(--sf-muted)]">
                  {part.label}
                </span>
                <span className="sf-mono text-xs font-medium tabular-nums text-[var(--sf-heading)]">
                  {part.display ?? part.value}
                  {total > 0 && !String(part.display ?? "").includes("%") && (
                    <span className="ml-1.5 font-normal text-[var(--sf-faint)]">
                      {Math.round((part.value / total) * 100)}%
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {target !== undefined && (
            <p className="mt-2 flex items-center gap-1.5 text-[0.62rem] text-[var(--sf-muted)]">
              <span className="sf-legend-tick" style={{ background: "var(--sf-accent)" }} />
              Goal {target}%
            </p>
          )}
          {children}
          <DataTable
            caption={`${centerLabel} breakdown`}
            rows={parts.map((part) => [part.label, String(part.display ?? part.value)])}
          />
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------- */

/**
 * A segmented proficiency ruler. Filled cells are what the learner holds; the
 * persimmon cap marks the cell the role asks for. Numbers are optional so the
 * scale can sit inline in a table.
 */
export function LevelScale({
  current,
  required,
  max = LEVEL_MAX,
  label,
  showTicks = false,
  size = "sm",
  mode = "gap",
  className = "",
}: {
  current: number;
  required: number;
  max?: number;
  label?: string;
  showTicks?: boolean;
  size?: "sm" | "md";
  /** "value" drops the requirement cap for read-only proficiency previews. */
  mode?: "gap" | "value";
  className?: string;
}) {
  const cells = Array.from({ length: max }, (_, index) => index + 1);
  const height = size === "md" ? "h-2.5" : "h-[7px]";
  const showGap = mode === "gap";

  return (
    <div className={className}>
      <div
        className={`sf-level-track ${showTicks ? "mb-1" : ""}`}
        role="img"
        aria-label={
          label ??
          (showGap
            ? `Current level ${current} of ${max}; the role asks for ${required}`
            : `Level ${current} of ${max}`)
        }
      >
        {cells.map((step) => {
          const isCurrent = step <= current;
          const isRequired = showGap && step === required;
          return (
            <span key={step} className="relative flex flex-1 flex-col items-stretch">
              <span
                aria-hidden="true"
                className={`mx-auto mb-[2px] block h-[4px] w-full max-w-[9px] rounded-[1px] ${
                  isRequired ? "bg-[var(--sf-accent)]" : "bg-transparent"
                }`}
              />
              <span
                className={`sf-level-cell ${height} ${
                  isCurrent ? "is-current" : ""
                } ${isRequired ? "is-required" : ""}`}
              />
            </span>
          );
        })}
      </div>
      {showTicks && (
        <div className="flex" aria-hidden="true">
          {cells.map((step) => (
            <span
              key={step}
              className={`sf-mono flex-1 text-center text-[8px] leading-none ${
                showGap && step === required
                  ? "font-semibold text-[var(--sf-accent-ink)]"
                  : step <= current
                    ? "text-[var(--sf-data)]"
                    : "text-[var(--sf-faint)]"
              }`}
            >
              {step}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------- */

export interface DumbbellItem {
  label: string;
  current: number;
  required: number;
  meta?: string;
}

/**
 * Current-vs-required gap ladder. Vertical gridlines run through every row so
 * the reader can compare across skills, not just within a row. The connecting
 * bar is the gap; it is tinted by whether the gap is open or closed.
 */
export function DumbbellChart({
  items,
  max = LEVEL_MAX,
  selected,
  onSelect,
  label = "Current and required levels",
}: {
  items: DumbbellItem[];
  max?: number;
  selected?: string | null;
  onSelect?: (label: string) => void;
  label?: string;
}) {
  const ticks = Array.from({ length: max + 1 }, (_, index) => index);
  const interactive = Boolean(onSelect);

  return (
    <div role="group" aria-label={label}>
      <div className="grid grid-cols-[minmax(88px,0.9fr)_minmax(118px,2.6fr)_66px] items-end gap-3 pb-1.5">
        <span className="sf-eyebrow">Skill</span>
        <div className="relative flex justify-between px-[2px]" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} className="sf-mono text-[9px] leading-none text-[var(--sf-faint)]">
              {tick}
            </span>
          ))}
        </div>
        <span className="sf-eyebrow text-right">
          <span className="text-[var(--sf-data)]">Cur</span>
          <span className="px-0.5">/</span>
          <span className="text-[var(--sf-accent-ink)]">Req</span>
        </span>
      </div>

      <div className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
        {items.map((item) => {
          const currentPct = (Math.min(item.current, max) / max) * 100;
          const requiredPct = (Math.min(item.required, max) / max) * 100;
          const gap = item.required - item.current;
          const active = selected === item.label;
          const open = gap > 0;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onSelect?.(item.label)}
              aria-pressed={interactive ? active : undefined}
              className={`grid w-full grid-cols-[minmax(88px,0.9fr)_minmax(118px,2.6fr)_66px] items-stretch gap-3 px-0 py-2.5 text-left transition ${
                interactive ? "hover:bg-[var(--sf-surface-strong)]" : "cursor-default"
              } ${active ? "bg-[var(--sf-surface-strong)]" : ""}`}
              aria-label={`${item.label}: current ${item.current} of ${max}, required ${item.required} of ${max}${
                open ? `, gap ${gap}` : ", gap closed"
              }`}
            >
              <span className="min-w-0 self-center pl-1">
                <span
                  className={`block truncate text-[0.8rem] ${
                    active
                      ? "font-semibold text-[var(--sf-heading)]"
                      : "font-medium text-[var(--sf-text)]"
                  }`}
                >
                  {item.label}
                </span>
                {item.meta && (
                  <span className="sf-mono mt-0.5 block text-[9px] uppercase tracking-wider text-[var(--sf-faint)]">
                    {item.meta}
                  </span>
                )}
              </span>

              <span className="relative block self-stretch" aria-hidden="true">
                {ticks.map((tick) => (
                  <span
                    key={tick}
                    className="absolute inset-y-0 w-px bg-[var(--sf-line-faint)]"
                    style={{ left: `${(tick / max) * 100}%` }}
                  />
                ))}
                <span className="absolute inset-x-0 top-1/2 h-px bg-[var(--sf-border-soft)]" />
                {open && (
                  <span
                    className="absolute top-1/2 h-[5px] -translate-y-1/2 rounded-[1px]"
                    style={{
                      left: `${currentPct}%`,
                      width: `${requiredPct - currentPct}%`,
                      background: "var(--sf-accent)",
                      opacity: 0.45,
                    }}
                  />
                )}
                <span
                  className="absolute top-1/2 h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--sf-data)] bg-[var(--sf-surface)]"
                  style={{ left: `${currentPct}%` }}
                />
                <span
                  className="absolute top-1/2 h-[14px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-[1px] bg-[var(--sf-accent)]"
                  style={{ left: `${requiredPct}%` }}
                />
              </span>

              <span className="flex items-center justify-end gap-1 self-center font-mono text-[0.7rem] tabular-nums">
                <span className="text-[var(--sf-data)]">{item.current}</span>
                <span className="text-[var(--sf-faint)]">/</span>
                <span className="font-medium text-[var(--sf-accent-ink)]">{item.required}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="sf-chart-legend mt-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-[9px] w-[9px] rounded-full border-2 border-[var(--sf-data)]" />
          Your level
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="sf-legend-tick bg-[var(--sf-accent)]" />
          Required
        </span>
        <span className="text-[var(--sf-faint)]">Scale 1–{max}, role expectation</span>
      </div>

      <DataTable
        caption="Current and required skill levels"
        rows={items.map((item) => [item.label, String(item.current), String(item.required)])}
      />
    </div>
  );
}

/* --------------------------------------------------------------------------- */

export interface ScoreItem {
  label: string;
  value: number;
  detail?: string;
}

/**
 * Assessment scores against a pass line. Each row states the outcome in words,
 * so the red/blue distinction is redundant rather than essential.
 */
export function ScoreBars({
  items,
  target = 70,
  max = 100,
}: {
  items: ScoreItem[];
  target?: number;
  max?: number;
}) {
  return (
    <div role="group" aria-label={`Assessment scores, pass line ${target}%`}>
      <div className="mb-2 flex items-center justify-between">
        <span className="sf-eyebrow">Score</span>
        <span className="sf-mono text-[9px] text-[var(--sf-faint)]">Pass line {target}%</span>
      </div>
      <div className="space-y-3">
        {items.map((item) => {
          const value = Math.max(0, Math.min(max, item.value));
          const pass = value >= target;
          return (
            <div
              key={item.label}
              className="grid grid-cols-[minmax(76px,0.8fr)_minmax(104px,2.4fr)_58px] items-center gap-3"
            >
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium text-[var(--sf-text)]">
                  {item.label}
                </span>
                {item.detail && (
                  <span className="sf-mono block text-[9px] uppercase tracking-wider text-[var(--sf-faint)]">
                    {item.detail}
                  </span>
                )}
              </span>
              <span className="relative block">
                <span className="sf-bar-track block">
                  <span
                    className="sf-bar-fill block"
                    style={{
                      width: `${value}%`,
                      background: pass ? "var(--sf-data)" : "var(--sf-accent)",
                    }}
                  />
                </span>
                <span
                  className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-[var(--sf-heading)] opacity-60"
                  style={{ left: `${(target / max) * 100}%` }}
                  title={`Pass line ${target}%`}
                />
                <span className="sf-mono mt-1 flex justify-between text-[8px] leading-none text-[var(--sf-faint)]">
                  <span>0</span>
                  <span>{max}</span>
                </span>
              </span>
              <span className="self-start text-right">
                <span className="sf-mono block text-[0.76rem] font-medium tabular-nums text-[var(--sf-heading)]">
                  {Math.round(value)}%
                </span>
                <span
                  className={`sf-mono block text-[8px] uppercase tracking-[0.1em] ${
                    pass ? "text-[var(--sf-success)]" : "text-[var(--sf-danger)]"
                  }`}
                >
                  {pass ? "Pass" : "Retry"}
                </span>
              </span>
            </div>
          );
        })}
      </div>
      <div className="sf-chart-legend mt-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="sf-legend-dot bg-[var(--sf-data)]" /> At or above pass line
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="sf-legend-dot bg-[var(--sf-accent)]" /> Below pass line
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="sf-legend-tick bg-[var(--sf-heading)]" /> {target}% target
        </span>
      </div>
      <DataTable
        caption="Assessment scores"
        rows={items.map((item) => [item.label, `${Math.round(item.value)}%`])}
      />
    </div>
  );
}

/* --------------------------------------------------------------------------- */

export interface StackedSegment {
  label: string;
  value: number;
  color: string;
}

/**
 * Part-to-whole bar. Segments wide enough to hold a label get one; the key
 * below repeats count and share so the bar is never the only reading.
 */
export function StackedBar({
  segments,
  height = 10,
  showLegend = true,
}: {
  segments: StackedSegment[];
  height?: number;
  showLegend?: boolean;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  return (
    <div>
      <div
        className="flex w-full overflow-hidden rounded-[1px] bg-[var(--sf-surface-muted)]"
        style={{ height }}
        role="img"
        aria-label={segments
          .map((segment) => `${segment.label}: ${segment.value} of ${total}`)
          .join(", ")}
      >
        {segments.map((segment) => {
          const share = total > 0 ? segment.value / total : 0;
          if (segment.value <= 0) return null;
          return (
            <span
              key={segment.label}
              title={`${segment.label}: ${segment.value} of ${total}`}
              className="grid place-items-center overflow-hidden"
              style={{ width: `${share * 100}%`, background: segment.color }}
            >
              {share >= 0.16 && (
                <span className="sf-mono text-[8px] font-medium leading-none text-white/95">
                  {Math.round(share * 100)}%
                </span>
              )}
            </span>
          );
        })}
      </div>
      {showLegend && (
        <div className="mt-2.5 grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
          {segments.map((segment) => (
            <span key={segment.label} className="inline-flex items-center gap-1.5">
              <span className="sf-legend-dot" style={{ background: segment.color }} />
              <span className="text-[var(--sf-muted)]">{segment.label}</span>
              <span className="sf-mono ml-auto tabular-nums text-[var(--sf-heading)]">
                {segment.value}
                <span className="ml-1 text-[var(--sf-faint)]">
                  {total > 0 ? `${Math.round((segment.value / total) * 100)}%` : "0%"}
                </span>
              </span>
            </span>
          ))}
        </div>
      )}
      <DataTable
        caption="Distribution"
        rows={segments.map((segment) => [segment.label, String(segment.value)])}
      />
    </div>
  );
}

/* --------------------------------------------------------------------------- */

/**
 * A determinate rail for roadmap and goal progress. Keeps the value visible and
 * exposes it as a real progressbar; the tick marks give the eye a mid-point.
 */
export function ProgressRail({
  value,
  label,
  tone = "data",
  size = "sm",
  showValue = false,
  valueText,
  ticks = false,
}: {
  value: number;
  label?: string;
  tone?: "data" | "accent" | "success" | "muted" | "danger";
  size?: "sm" | "md" | "lg";
  showValue?: boolean;
  valueText?: ReactNode;
  ticks?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, value));
  const color =
    tone === "accent"
      ? "var(--sf-accent)"
      : tone === "success"
        ? "var(--sf-success)"
        : tone === "danger"
          ? "var(--sf-danger)"
          : tone === "muted"
            ? "var(--sf-olive)"
            : "var(--sf-data)";
  const height = size === "lg" ? "h-2.5" : size === "md" ? "h-2" : "h-1.5";

  return (
    <div>
      {showValue && (
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <span className="sf-eyebrow">{label ?? "Progress"}</span>
          <span className="sf-mono text-[0.66rem] font-medium tabular-nums text-[var(--sf-heading)]">
            {valueText ?? `${Math.round(pct)}%`}
          </span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label ?? "Progress"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-valuetext={valueText ? undefined : `${Math.round(pct)}%`}
        className={`sf-bar-track relative ${height}`}
      >
        {ticks && (
          <span aria-hidden="true" className="absolute inset-0 flex justify-between px-[25%]">
            <span className="h-full w-px bg-[var(--sf-border)] opacity-60" />
            <span className="h-full w-px bg-[var(--sf-border)] opacity-60" />
          </span>
        )}
        <div className="sf-bar-fill relative" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------- */

/**
 * Discrete step rail — one cell per question or checkpoint. Mirrors Carbon's
 * stepped progress bar: the current step is marked, finished steps are filled,
 * and nothing implies more precision than the flow actually has.
 */
export function SegmentRail({
  states,
  label,
  size = "md",
}: {
  states: StepState[];
  label: string;
  size?: "sm" | "md";
}) {
  const done = states.filter((state) => state === "done").length;
  const current = states.findIndex((state) => state === "current");
  const height = size === "sm" ? "h-2" : "h-2.5";

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={states.length}
      aria-valuenow={done + (current >= 0 ? 1 : 0)}
      aria-valuetext={`${done} of ${states.length} complete${
        current >= 0 ? `, step ${current + 1} current` : ""
      }`}
      className="flex gap-1"
    >
      {states.map((state, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={`${height} flex-1 rounded-[1px] transition-colors ${
            state === "done"
              ? "bg-[var(--sf-data)]"
              : state === "current"
                ? "bg-[var(--sf-accent)]"
                : state === "error"
                  ? "bg-[var(--sf-danger)]"
                  : "bg-[var(--sf-surface-muted)]"
          }`}
        />
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------------- */

export type StepState = "done" | "current" | "todo" | "error";

export interface StepItem {
  label: string;
  state: StepState;
  hint?: string;
}

/**
 * Multi-step indicator for linear flows (onboarding, assessment, roadmap).
 * Carbon's guidance: number the steps, name what each one achieves, mark
 * completed/current/upcoming, and stack vertically when space is tight.
 */
export function StepProgress({
  steps,
  orientation = "horizontal",
  dense = false,
  responsive = false,
  ariaLabel = "Progress",
  onStepSelect,
}: {
  steps: StepItem[];
  orientation?: "horizontal" | "vertical";
  dense?: boolean;
  /** Stack vertically below the md breakpoint when horizontal labels would be crushed. */
  responsive?: boolean;
  ariaLabel?: string;
  /** Lets the caller reopen completed steps (wizards that allow going back). */
  onStepSelect?: (index: number) => void;
}) {
  const done = steps.filter((step) => step.state === "done").length;

  return (
    <ol
      className={`sf-steps ${orientation === "vertical" ? "is-vertical" : ""} ${
        dense ? "is-dense" : ""
      } ${responsive ? "is-fluid" : ""}`}
      aria-label={`${ariaLabel}: ${done} of ${steps.length} complete`}
    >
      {steps.map((step, index) => {
        const state = step.state;
        const copy = (
          <>
            <span className="sf-step-label">{step.label}</span>
            {step.hint && <span className="sf-step-hint">{step.hint}</span>}
          </>
        );
        return (
          <li
            key={`${step.label}-${index}`}
            className={`sf-step is-${state}`}
            aria-current={state === "current" ? "step" : undefined}
          >
            <span className="sf-step-marker" aria-hidden="true">
              {state === "done" ? (
                <Icon name="check" size={11} strokeWidth={2.2} />
              ) : state === "error" ? (
                "!"
              ) : (
                index + 1
              )}
            </span>
            {onStepSelect && state === "done" ? (
              <button
                type="button"
                className="sf-step-copy sf-step-action"
                onClick={() => onStepSelect(index)}
              >
                {copy}
              </button>
            ) : (
              <span className="sf-step-copy">{copy}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
