import type { AppState, Priority } from "../types";
import { Alert, Card, ConfidenceBadge, Metric, Pill } from "../components/ui";

const PRIORITY: Record<Priority, { label: string; color: string; background: string }> = {
  must: { label: "Must", color: "var(--sf-danger)", background: "var(--sf-danger-bg)" },
  good: { label: "Good", color: "var(--sf-accent)", background: "var(--sf-pill-bg)" },
  bonus: { label: "Bonus", color: "var(--sf-muted)", background: "var(--sf-surface-strong)" },
};

function LevelMeter({ level, color }: { level: number; color: string }) {
  return (
    <div className="flex gap-1" aria-label={`Level ${level} of 5`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className="h-2.5 w-3 rounded-[2px] border border-[var(--sf-border-soft)]"
          style={{ background: i < level ? color : "transparent", opacity: i < level ? 0.85 : 1 }}
        />
      ))}
    </div>
  );
}

export default function RequirementsTab({ state }: { state: AppState }) {
  const req = state.requirements;
  if (!req) {
    return (
      <Card className="p-5 text-sm">
        No requirements available yet. Complete your profile to load role requirements.
      </Card>
    );
  }

  const recommendations = state.recommendations ?? [];
  const mustCount = req.requirements.filter((r) => r.priority === "must").length;
  const total = Math.max(req.requirements.length, 1);
  const groups: { key: Priority; label: string; count: number }[] = [
    { key: "must", label: "Must have", count: mustCount },
    {
      key: "good",
      label: "Good to have",
      count: req.requirements.filter((r) => r.priority === "good").length,
    },
    {
      key: "bonus",
      label: "Bonus",
      count: req.requirements.filter((r) => r.priority === "bonus").length,
    },
  ];

  return (
    <div className="sf-animate space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sf-eyebrow">Workspace / Requirements</p>
          <h2 className="sf-page-title">Role Requirements</h2>
          <p className="sf-muted">
            {req.role} · {req.company || "Any Company"}
          </p>
        </div>
        <ConfidenceBadge confidence={req.confidence} />
      </header>

      {req.disclaimer && (
        <Alert kind="info">
          <strong>Disclaimer:</strong> {req.disclaimer}
        </Alert>
      )}

      {/* readouts */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Target Role" value={req.role} />
        <Metric label="Company" value={req.company || "Any"} />
        <Metric label="Requirements" value={String(req.requirements.length)} />
        <Metric label="Must Have" value={String(mustCount)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        {/* requirement matrix */}
        <Card className="min-w-0 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="sf-eyebrow">Dependency map</p>
              <h3 className="sf-section-title">Skill Requirements</h3>
            </div>
            <Pill>{req.requirements.length} nodes</Pill>
          </div>
          {req.requirements.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--sf-border)] text-left">
                    <th className="py-2 pr-3 sf-eyebrow">Skill</th>
                    <th className="px-3 py-2 sf-eyebrow">Priority</th>
                    <th className="px-3 py-2 sf-eyebrow">Required Level</th>
                    <th className="pl-3 py-2 sf-eyebrow">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {req.requirements.map((r) => {
                    const priority = PRIORITY[r.priority];
                    return (
                      <tr key={r.skill} className="border-b border-[var(--sf-border-soft)]">
                        <td className="py-2 pr-3 font-medium">{r.skill}</td>
                        <td className="px-3 py-2">
                          <span
                            className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                            style={{ background: priority.background, color: priority.color }}
                          >
                            {priority.label}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <LevelMeter level={r.level_required} color={priority.color} />
                        </td>
                        <td className="pl-3 py-2 text-[var(--sf-muted)]">{r.note}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="sf-muted text-sm">No specific skills listed for this role.</p>
          )}
        </Card>

        {/* signals and tags */}
        <div className="space-y-4">
          <Card className="p-4">
            <p className="sf-eyebrow">Priority distribution</p>
            <h3 className="sf-section-title mb-3">Signal Mix</h3>
            <div className="space-y-3">
              {groups.map((group) => {
                const color = PRIORITY[group.key].color;
                return (
                  <div key={group.key}>
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--sf-muted)]">
                      <span className="flex items-center gap-1.5">
                        <span className="sf-status-dot" style={{ color }} /> {group.label}
                      </span>
                      <span>{group.count}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)]">
                      <div
                        className="h-full rounded"
                        style={{ width: `${(group.count / total) * 100}%`, background: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-4">
            <p className="sf-eyebrow">Tooling</p>
            <h3 className="sf-section-title mb-3">Tools &amp; Technologies</h3>
            {req.tools.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {req.tools.map((tool) => (
                  <span
                    key={tool}
                    className="rounded border border-[var(--sf-border-soft)] bg-[var(--sf-pill-bg)] px-2 py-1 text-xs text-[var(--sf-pill-text)]"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            ) : (
              <p className="sf-muted text-sm">No specific tools specified.</p>
            )}
          </Card>

          <Card className="p-4">
            <p className="sf-eyebrow">Credentials</p>
            <h3 className="sf-section-title mb-3">Recommended Certifications</h3>
            {req.certs.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {req.certs.map((cert) => (
                  <span
                    key={cert}
                    className="rounded border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] px-2 py-1 text-xs"
                  >
                    {cert}
                  </span>
                ))}
              </div>
            ) : (
              <p className="sf-muted text-sm">No specific certifications required.</p>
            )}
          </Card>
        </div>
      </div>

      {/* process and actions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <p className="sf-eyebrow">Sequence</p>
          <h3 className="sf-section-title mb-3">Interview Process</h3>
          {req.interview_process.length > 0 ? (
            <ol className="space-y-3">
              {req.interview_process.map((stage, i) => (
                <li key={i} className="flex gap-3">
                  <span className="sf-mono grid h-6 w-6 shrink-0 place-items-center rounded border border-[var(--sf-border)] bg-[var(--sf-surface-strong)] text-[10px] text-[var(--sf-accent)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="pt-0.5 text-sm">{stage}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="sf-muted text-sm">Standard technical and behavioral process.</p>
          )}
        </Card>

        <Card className="p-4">
          <p className="sf-eyebrow">Actions</p>
          <h3 className="sf-section-title mb-3">Additional Recommendations</h3>
          {recommendations.length > 0 ? (
            <div className="space-y-2">
              {recommendations.map((rec, i) => (
                <div
                  key={i}
                  className="rounded-md border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{rec.title}</p>
                      <p className="sf-mono mt-0.5 text-[10px] uppercase tracking-wider text-[var(--sf-muted)]">
                        {rec.type.replaceAll("_", " ")}
                      </p>
                    </div>
                    <span className="sf-mono shrink-0 text-[10px] text-[var(--sf-accent)]">
                      ~{rec.effort_hours}h
                    </span>
                  </div>
                  <p className="sf-muted mt-1.5 text-xs">{rec.why}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="sf-muted text-sm">No additional recommendations generated yet.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
