import type { AppState, Priority } from "../types";
import {
  Alert,
  Card,
  ConfidenceBadge,
  EmptyState,
  PageHeader,
  Pill,
  SectionHead,
  Stat,
} from "../components/ui";
import { StackedBar } from "../components/charts";
import { Icon } from "../components/icons";

const PRIORITY_LABEL: Record<Priority, string> = {
  must: "Must have",
  good: "Good to have",
  bonus: "Bonus",
};

const PRIORITY_COLOR: Record<Priority, string> = {
  must: "var(--sf-accent)",
  good: "var(--sf-data)",
  bonus: "var(--sf-olive)",
};

function RequiredLevel({ level }: { level: number }) {
  return (
    <span
      className="inline-flex items-center gap-1"
      role="img"
      aria-label={`Required level ${level} of 5`}
      title={`Required level ${level} of 5`}
    >
      {[1, 2, 3, 4, 5].map((step) => (
        <span
          key={step}
          className="h-2.5 w-2.5 rounded-[1px]"
          style={{
            background: step <= level ? "var(--sf-accent)" : "var(--sf-surface-muted)",
            border:
              step <= level
                ? "1px solid var(--sf-accent)"
                : "1px solid var(--sf-border-soft)",
          }}
        />
      ))}
      <span className="sf-mono ml-1.5 text-[0.68rem] text-[var(--sf-muted)]">{level}/5</span>
    </span>
  );
}

export default function RequirementsTab({ state }: { state: AppState }) {
  const req = state.requirements;
  if (!req) {
    return (
      <div className="space-y-5">
        <PageHeader
          kicker="Requirements"
          title="What the role asks for."
          description="A verified or estimated reading of the skills, tools, and process attached to your target role."
        />
        <EmptyState title="No requirements loaded">
          Save a target role in Profile to load its requirement sheet.
        </EmptyState>
      </div>
    );
  }

  const recommendations = state.recommendations ?? [];
  const groups = (["must", "good", "bonus"] as const).map((key) => ({
    key,
    label: PRIORITY_LABEL[key],
    count: req.requirements.filter((item) => item.priority === key).length,
  }));
  const total = req.requirements.length;
  const mustCount = groups[0].count;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Requirement sheet"
        title={req.role}
        description={`${req.company || "Any company"} · ${total} skill${total === 1 ? "" : "s"}, ${req.tools.length} tool${req.tools.length === 1 ? "" : "s"}, and ${req.certs.length} credential${req.certs.length === 1 ? "" : "s"} on file.`}
        meta={<ConfidenceBadge confidence={req.confidence} />}
      />

      <div className="sf-stat-strip grid-cols-2 lg:grid-cols-4">
        <Stat label="Target role" value={req.role} note={req.company || "Any company"} />
        <Stat
          label="Requirements"
          value={String(total)}
          note={`${req.tools.length} tool${req.tools.length === 1 ? "" : "s"} · ${req.certs.length} cert${req.certs.length === 1 ? "" : "s"}`}
        />
        <Stat label="Must-have" value={String(mustCount)} note={`${Math.round((mustCount / Math.max(total, 1)) * 100)}% of the sheet`} />
        <Stat
          label="Interview stages"
          value={String(req.interview_process.length)}
          note={req.interview_process[0] || "Not listed"}
        />
      </div>

      {req.disclaimer && (
        <Alert kind="info" title="About this sheet">
          {req.disclaimer}
        </Alert>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="Skill requirements"
            title="The matrix"
            meta={<Pill>{total} skills</Pill>}
          />
          {total > 0 ? (
            <div className="sf-scroll overflow-x-auto">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th scope="col" className="w-8">#</th>
                    <th scope="col">Skill</th>
                    <th scope="col">Priority</th>
                    <th scope="col">Required level</th>
                    <th scope="col" className="hidden md:table-cell">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {req.requirements.map((item, index) => (
                    <tr key={item.skill}>
                      <td className="sf-mono text-[0.62rem] text-[var(--sf-faint)]">
                        {String(index + 1).padStart(2, "0")}
                      </td>
                      <td className="sf-cell-lead">
                        {item.skill}
                        <span className="mt-0.5 block text-[0.7rem] leading-snug text-[var(--sf-muted)] md:hidden">
                          {item.note || "—"}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`sf-status ${
                            item.priority === "must"
                              ? "sf-status-missing"
                              : item.priority === "good"
                                ? "sf-status-gap"
                                : "sf-status-neutral"
                          }`}
                        >
                          {PRIORITY_LABEL[item.priority]}
                        </span>
                      </td>
                      <td>
                        <RequiredLevel level={item.level_required} />
                      </td>
                      <td className="hidden max-w-[22rem] text-[0.78rem] leading-snug text-[var(--sf-muted)] md:table-cell">
                        {item.note || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="sf-muted text-sm">No specific skills listed for this role.</p>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <SectionHead
              kicker="Priority"
              title="How the sheet is weighted"
              meta={
                <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                  {total} skills
                </span>
              }
            />
            <StackedBar
              segments={groups.map((group) => ({
                label: group.label,
                value: group.count,
                color: PRIORITY_COLOR[group.key],
              }))}
              height={10}
              showLegend={false}
            />
            <div className="mt-3 divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
              {groups.map((group) => (
                <div key={group.key} className="flex items-center gap-2.5 py-2">
                  <span className="sf-legend-dot" style={{ background: PRIORITY_COLOR[group.key] }} />
                  <span className="text-[0.78rem] font-medium text-[var(--sf-heading)]">{group.label}</span>
                  <span className="ml-auto sf-mono text-[0.72rem] text-[var(--sf-muted)]">
                    {group.count} · {Math.round((group.count / Math.max(total, 1)) * 100)}%
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[0.72rem] leading-relaxed text-[var(--sf-muted)]">
              Must-have skills count three times toward role match; good-to-have twice; bonus once.
            </p>
          </Card>

          <Card className="p-5">
            <SectionHead kicker="Tooling" title="Tools & technologies" />
            {req.tools.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {req.tools.map((tool) => (
                  <span key={tool} className="sf-tag">
                    {tool}
                  </span>
                ))}
              </div>
            ) : (
              <p className="sf-muted text-sm">No specific tools specified.</p>
            )}
          </Card>

          <Card className="p-5">
            <SectionHead kicker="Credentials" title="Recommended certifications" />
            {req.certs.length > 0 ? (
              <ul className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
                {req.certs.map((cert) => (
                  <li key={cert} className="flex items-start gap-2.5 py-2 text-[0.8rem] text-[var(--sf-ink-2)]">
                    <Icon name="award" size={13} className="mt-0.5 shrink-0 text-[var(--sf-accent)]" />
                    <span>{cert}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sf-muted text-sm">No specific certifications required.</p>
            )}
          </Card>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="min-w-0 p-5">
          <SectionHead kicker="Sequence" title="Interview process" />
          {req.interview_process.length > 0 ? (
            <ol className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
              {req.interview_process.map((stage, index) => (
                <li key={`${stage}-${index}`} className="flex items-start gap-3 py-2.5">
                  <span className="sf-mono w-7 shrink-0 pt-0.5 text-[0.66rem] font-medium text-[var(--sf-accent-ink)]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[0.82rem] text-[var(--sf-ink-2)]">{stage}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="sf-muted text-sm">No interview stages listed.</p>
          )}
        </Card>

        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="Actions"
            title="Worth doing next"
            meta={
              recommendations.length > 0 ? (
                <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                  {recommendations.reduce((sum, item) => sum + item.effort_hours, 0)} h total
                </span>
              ) : undefined
            }
          />
          {recommendations.length > 0 ? (
            <div className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
              {recommendations.map((rec, index) => (
                <div key={`${rec.title}-${rec.type}-${index}`} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[0.84rem] font-medium text-[var(--sf-heading)]">{rec.title}</p>
                    <span className="sf-mono text-[0.62rem] uppercase tracking-[0.1em] text-[var(--sf-accent-ink)]">
                      {rec.type.replaceAll("_", " ")} · {rec.effort_hours} h
                    </span>
                  </div>
                  <p className="mt-1 text-[0.78rem] leading-relaxed text-[var(--sf-muted)]">{rec.why}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="sf-muted text-sm">No extra recommendations.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
