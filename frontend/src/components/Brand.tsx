/** The SkillForce mark: three ascending bars, the tallest in persimmon. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <span className="sf-brandmark" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size - 12} height={size - 12} viewBox="0 0 20 20" fill="none">
        <rect x="1" y="12" width="4" height="7" fill="currentColor" />
        <rect x="7.5" y="7" width="4" height="12" fill="currentColor" />
        <rect x="14" y="1" width="4" height="18" fill="var(--sf-accent)" />
      </svg>
    </span>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <BrandMark />
      {!compact && (
        <span className="min-w-0">
          <span className="sf-brand block leading-none">SkillForce</span>
          <span className="sf-eyebrow mt-1 block leading-none">Career ledger</span>
        </span>
      )}
    </span>
  );
}
