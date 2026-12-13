import type { ReactNode } from "react";
import { Icon } from "./icons";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`sf-card ${className}`}>{children}</div>;
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="sf-pill">{children}</span>;
}

export function Stat({
  label,
  value,
  note,
  large = false,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  large?: boolean;
}) {
  return (
    <div className="sf-stat">
      <div className="sf-stat-label">{label}</div>
      <div className={`sf-stat-value ${large ? "sf-stat-value-lg" : ""}`}>{value}</div>
      {note && <div className="sf-stat-note">{note}</div>}
    </div>
  );
}

export function Alert({
  kind = "info",
  title,
  children,
  onClose,
}: {
  kind?: "info" | "success" | "error";
  title?: string;
  children: ReactNode;
  onClose?: () => void;
}) {
  const styles: Record<"info" | "success" | "error", string> = {
    info: "border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text)]",
    success: "border-[#cfe0d5] bg-[var(--sf-success-bg)] text-[var(--sf-success)]",
    error: "border-[#eed1ca] bg-[var(--sf-danger-bg)] text-[var(--sf-danger)]",
  };
  const icon = kind === "error" ? "alert" : kind === "success" ? "check" : "info";
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      aria-live={kind === "error" ? "assertive" : "polite"}
      className={`flex items-start gap-3 rounded-[2px] border px-3.5 py-2.5 text-[0.82rem] font-medium ${styles[kind]}`}
    >
      <Icon name={icon} size={15} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="mb-0.5 font-semibold">{title}</p>}
        <div className="[&_a]:underline [&_strong]:font-semibold">{children}</div>
      </div>
      {onClose && (
        <button type="button" className="sf-icon-btn -mr-1 -mt-1 h-6 w-6" onClick={onClose} aria-label="Dismiss">
          <Icon name="close" size={13} />
        </button>
      )}
    </div>
  );
}

/** Shared badge for verified and estimated role requirements. */
export function ConfidenceBadge({ confidence }: { confidence: "curated" | "ai_estimated" }) {
  return (
    <span className={`sf-status ${confidence === "curated" ? "sf-status-met" : "sf-status-gap"}`}>
      <Icon name={confidence === "curated" ? "shield" : "spark"} size={11} />
      {confidence === "curated" ? "Verified" : "Estimated"}
    </span>
  );
}

export function Spinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2.5 py-2 text-sm text-[var(--sf-muted)]">
      <span className="relative inline-block h-3.5 w-3.5">
        <span className="absolute inset-0 rounded-full border border-[var(--sf-border)]" />
        <span className="absolute inset-0 animate-spin rounded-full border border-transparent border-t-[var(--sf-accent)]" />
      </span>
      {label}
    </div>
  );
}

export function PageHeader({
  kicker,
  title,
  description,
  meta,
}: {
  kicker?: string;
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <header className="sf-page-head">
      <div>
        {kicker && <p className="sf-kicker mb-1.5">{kicker}</p>}
        <h2 className="sf-page-title">{title}</h2>
        {description && <p className="sf-page-lede mt-2">{description}</p>}
      </div>
      {meta && <div className="sf-page-meta">{meta}</div>}
    </header>
  );
}

export function SectionHead({
  kicker,
  title,
  meta,
  action,
}: {
  kicker?: string;
  title: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0">
        {kicker && <p className="sf-kicker mb-1">{kicker}</p>}
        <h3 className="sf-section-title">{title}</h3>
      </div>
      {(meta || action) && (
        <div className="flex flex-wrap items-center gap-2">
          {meta}
          {action}
        </div>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="sf-empty">
      <p className="font-medium text-[var(--sf-heading)]">{title}</p>
      {children && <p className="mt-1 text-[0.8rem]">{children}</p>}
    </div>
  );
}
