import type { ReactNode } from "react";
import type { Theme } from "../types";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`sf-card ${className}`}>{children}</div>;
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="sf-pill">{children}</span>;
}

/** Compact accessible light/dark switch. */
export function ThemeToggle({
  theme,
  onChange,
}: {
  theme: Theme;
  onChange: (theme: Theme) => void;
}) {
  const isDark = theme === "Dark";
  return (
    <button
      type="button"
      className="sf-theme-switch"
      role="switch"
      aria-checked={isDark}
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      onClick={() => onChange(isDark ? "Light" : "Dark")}
    >
      <span className="sf-theme-switch-track" aria-hidden="true">
        <span className="sf-theme-switch-knob" />
      </span>
      <span className="sf-theme-switch-label">{theme}</span>
    </button>
  );
}

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="sf-metric">
      <div className="sf-metric-label">{label}</div>
      <div className="sf-metric-value">{value}</div>
    </div>
  );
}

export function Alert({
  kind = "info",
  children,
}: {
  kind?: "info" | "success" | "error";
  children: ReactNode;
}) {
  const styles: Record<"info" | "success" | "error", string> = {
    info: "border-[var(--sf-accent)]/40 bg-[var(--sf-pill-bg)] text-[var(--sf-pill-text)]",
    success: "border-[var(--sf-success)]/40 bg-[var(--sf-success-bg)] text-[var(--sf-success)]",
    error: "border-[var(--sf-danger)]/40 bg-[var(--sf-danger-bg)] text-[var(--sf-danger)]",
  };
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm font-medium ${styles[kind]}`}>
      {children}
    </div>
  );
}

/** Shared confidence pill for curated and AI-estimated role requirements. */
export function ConfidenceBadge({ confidence }: { confidence: "curated" | "ai_estimated" }) {
  const curated = confidence === "curated";
  return (
    <span
      className="inline-block rounded-lg px-2.5 py-0.5 text-xs font-semibold text-white"
      style={{ background: curated ? "var(--sf-success)" : "var(--sf-accent)" }}
    >
      {curated ? "Curated" : "AI-estimated"}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-[var(--sf-muted)]">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--sf-accent)] border-t-transparent" />
      {label ?? "Loading…"}
    </div>
  );
}
