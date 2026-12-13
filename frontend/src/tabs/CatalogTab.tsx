import { useCallback, useEffect, useMemo, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { CatalogItem, CatalogResponse } from "../types";
import { Alert, Card, EmptyState, PageHeader, Pill, Spinner } from "../components/ui";
import { Icon } from "../components/icons";

interface Props {
  clearFlash: () => void;
  onPracticeSkill: (skill: string) => void;
  onSetGoal: (role: string) => Promise<boolean>;
  currentRole: string;
}

type TypeFilter = "all" | "career" | "skill";

const TYPE_LABEL: Record<TypeFilter, string> = {
  all: "Everything",
  career: "Careers",
  skill: "Skills",
};

export default function CatalogTab({
  clearFlash,
  onPracticeSkill,
  onSetGoal,
  currentRole,
}: Props) {
  const [data, setData] = useState<CatalogResponse | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [type, setType] = useState<TypeFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (category !== "All") params.set("category", category);
      if (type !== "all") params.set("type", type);
      const suffix = params.toString() ? `?${params.toString()}` : "";
      setData(await api.get<CatalogResponse>(`/catalog${suffix}`));
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to load the catalogue."));
    } finally {
      setLoading(false);
    }
  }, [query, category, type]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  const items = data?.items ?? [];
  const categories = data?.categories ?? ["All"];

  const counts = useMemo(() => {
    const careers = items.filter((item) => item.type === "career").length;
    return { careers, skills: items.length - careers };
  }, [items]);

  const handleStart = async (item: CatalogItem) => {
    clearFlash();
    setBusyId(item.id);
    try {
      if (item.type === "career") {
        const role = item.target_role || item.title;
        const ok = await onSetGoal(role);
        if (!ok) setError("Could not set this career goal. Please try again.");
      } else {
        onPracticeSkill(item.title);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Catalogue"
        title="Paths on file."
        description="Career goals with their requirement sheets, or single skills you can practise straight away."
        meta={
          <>
            <Pill>{counts.careers} careers in view</Pill>
            <Pill>{counts.skills} skills in view</Pill>
          </>
        }
      />

      {error && <Alert kind="error">{error}</Alert>}

      <Card className="p-4">
        <div className="relative">
          <Icon
            name="search"
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--sf-faint)]"
          />
          <input
            className="sf-input pl-9"
            type="search"
            placeholder="Search careers and skills"
            value={query}
            aria-label="Search the catalogue"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1" role="group" aria-label="Result type">
            {(["all", "career", "skill"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setType(option)}
                aria-pressed={type === option}
                className="sf-chip"
              >
                {TYPE_LABEL[option]}
              </button>
            ))}
          </div>
          <span className="hidden h-4 w-px bg-[var(--sf-border-soft)] sm:block" />
          <div className="flex max-w-full flex-wrap items-center gap-1">
            <span className="sf-eyebrow mr-1 shrink-0">Category</span>
            {categories.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setCategory(name)}
                aria-pressed={category === name}
                className="sf-chip shrink-0"
              >
                {name}
              </button>
            ))}
          </div>
          <span className="ml-auto sf-mono text-[0.62rem] uppercase tracking-[0.1em] text-[var(--sf-faint)]">
            {loading ? "reading…" : `${items.length} results`}
          </span>
        </div>
      </Card>

      {loading && !data ? (
        <Spinner label="Loading the catalogue…" />
      ) : items.length === 0 ? (
        <EmptyState title="No matches">
          Try a broader search, a different category, or clear the filters.
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item, index) => {
            const isCurrent =
              item.type === "career" &&
              (item.target_role ?? item.title).trim().toLowerCase() ===
                currentRole.trim().toLowerCase() &&
              currentRole.trim().length > 0;
            return (
              <Card key={item.id} className="flex min-w-0 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="sf-mono text-[0.58rem] uppercase tracking-[0.12em] text-[var(--sf-faint)]">
                      {String(index + 1).padStart(2, "0")} · {item.category}
                    </p>
                    <h3 className="sf-section-title mt-1">{item.title}</h3>
                  </div>
                  <span className="sf-mono shrink-0 text-[0.58rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
                    {item.difficulty}
                  </span>
                </div>

                <p className="mt-2 text-[0.8rem] leading-relaxed text-[var(--sf-muted)]">
                  {item.description}
                </p>

                {item.skills.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {item.skills.slice(0, 5).map((skill) => (
                      <span key={skill} className="sf-tag">
                        {skill}
                      </span>
                    ))}
                    {item.skills.length > 5 && (
                      <span className="sf-mono self-center text-[0.6rem] text-[var(--sf-faint)]">
                        +{item.skills.length - 5}
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-auto flex items-end justify-between gap-2 border-t border-[var(--sf-border-soft)] pt-3">
                  <span className="sf-mono text-[0.6rem] uppercase tracking-[0.08em] text-[var(--sf-muted)]">
                    ~{item.estimated_hours} h · +{item.xp_reward} XP
                  </span>
                  {isCurrent ? (
                    <span className="sf-status sf-status-met">Active goal</span>
                  ) : (
                    <button
                      className={`sf-btn sf-btn-sm ${item.type === "career" ? "sf-btn-primary" : ""}`}
                      disabled={busyId === item.id}
                      onClick={() => void handleStart(item)}
                    >
                      {busyId === item.id
                        ? "Working…"
                        : item.type === "career"
                          ? "Set as goal"
                          : "Practise"}
                      <Icon name={item.type === "career" ? "target" : "arrowRight"} size={11} />
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
