import { useCallback, useEffect, useMemo, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { CatalogItem, CatalogResponse } from "../types";
import { Alert, Card, Pill, Spinner } from "../components/ui";

interface Props {
  clearFlash: () => void;
  onPracticeSkill: (skill: string) => void;
  onSetGoal: (role: string) => Promise<boolean>;
  currentRole: string;
}

type TypeFilter = "all" | "career" | "skill";

const DIFFICULTY_STYLES: Record<string, string> = {
  Beginner: "text-[var(--sf-success)]",
  Intermediate: "text-[var(--sf-accent)]",
  Advanced: "text-[var(--sf-danger)]",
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
    <div className="sf-animate space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sf-eyebrow">Catalogue</p>
          <h2 className="sf-page-title">Explore paths</h2>
          <p className="sf-muted">Pick a career goal or practise a single skill.</p>
        </div>
        <div className="flex gap-2">
          <Pill>{counts.careers} careers</Pill>
          <Pill>{counts.skills} skills</Pill>
        </div>
      </header>

      {error && <Alert kind="error">{error}</Alert>}

      <Card className="space-y-3 p-4">
        <input
          className="sf-input"
          type="search"
          placeholder="Search careers and skills..."
          value={query}
          aria-label="Search the catalogue"
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-[var(--sf-border-soft)] p-0.5">
            {(["all", "career", "skill"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setType(option)}
                className={`rounded px-2.5 py-1 text-xs font-semibold capitalize transition ${
                  type === option
                    ? "bg-[var(--sf-pill-bg)] text-[var(--sf-heading)]"
                    : "text-[var(--sf-muted)] hover:text-[var(--sf-text)]"
                }`}
              >
                {option === "all" ? "Everything" : `${option}s`}
              </button>
            ))}
          </div>
          <div className="sf-scroll ml-auto flex max-w-full gap-1 overflow-x-auto">
            {categories.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setCategory(name)}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  category === name
                    ? "border-[var(--sf-accent)] bg-[var(--sf-pill-bg)] text-[var(--sf-heading)]"
                    : "border-[var(--sf-border-soft)] text-[var(--sf-muted)] hover:text-[var(--sf-text)]"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {loading && !data ? (
        <Spinner label="Loading catalogue..." />
      ) : items.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm font-semibold">No matches</p>
          <p className="sf-muted mt-1 text-xs">Try a different search or category.</p>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => {
            const isCurrent = item.type === "career" && item.target_role === currentRole;
            return (
              <Card key={item.id} className="flex flex-col p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] text-xl">
                    {item.emoji}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="sf-subsection-title truncate">{item.title}</h3>
                      {isCurrent && <Pill>Current goal</Pill>}
                    </div>
                    <p className="sf-mono text-[10px] uppercase tracking-wider text-[var(--sf-muted)]">
                      {item.category} ·{" "}
                      <span className={DIFFICULTY_STYLES[item.difficulty] ?? ""}>
                        {item.difficulty}
                      </span>
                    </p>
                  </div>
                </div>

                <p className="sf-muted mt-2 text-xs leading-snug">{item.description}</p>

                {item.skills.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.skills.slice(0, 5).map((skill) => (
                      <span
                        key={skill}
                        className="rounded border border-[var(--sf-border-soft)] bg-[var(--sf-pill-bg)] px-1.5 py-0.5 text-[10px] text-[var(--sf-pill-text)]"
                      >
                        {skill}
                      </span>
                    ))}
                    {item.skills.length > 5 && (
                      <span className="sf-mono self-center text-[10px] text-[var(--sf-muted)]">
                        +{item.skills.length - 5}
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--sf-border-soft)] pt-3">
                  <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                    ~{item.estimated_hours}h · +{item.xp_reward} XP
                  </span>
                  <button
                    className={`sf-btn px-3 py-1 text-xs ${item.type === "career" && !isCurrent ? "sf-btn-primary" : ""}`}
                    disabled={busyId === item.id || isCurrent}
                    onClick={() => void handleStart(item)}
                  >
                    {isCurrent
                      ? "Active"
                      : item.type === "career"
                        ? "Set as goal"
                        : "Practise"}
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}


