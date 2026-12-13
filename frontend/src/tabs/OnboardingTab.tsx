import { useEffect, useMemo, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type {
  AppState,
  CatalogItem,
  CatalogResponse,
  MetaResponse,
  MutationResponse,
} from "../types";
import { Alert, Card, Metric, Pill, Spinner } from "../components/ui";
import { Select } from "../components/inputs";
import { XPCounter } from "../components/gamification";

interface Props {
  state: AppState;
  userId: string;
  onDone: (resp: MutationResponse) => void;
  clearFlash: () => void;
}

interface ProfilePayload {
  name: string;
  selected_skills: { name: string; level: number }[];
  custom_skills_text: string;
  selected_certs: string[];
  custom_certs_text: string;
  projects_text: string;
  target_role: string;
  target_company: string | null;
}

const STEPS = ["Welcome", "Goal", "Review"] as const;

export default function OnboardingTab({ state, userId, onDone, clearFlash }: Props) {
  const [step, setStep] = useState(0);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState(
    (state.profile.name ?? "") && state.profile.name !== userId ? state.profile.name : "",
  );
  const [role, setRole] = useState(state.profile.target_role ?? "");
  const [company, setCompany] = useState(state.profile.target_company ?? "");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get<CatalogResponse>("/catalog?type=career"),
      api.get<MetaResponse>("/meta"),
    ])
      .then(([catalogResponse, metaResponse]) => {
        if (cancelled) return;
        setCatalog(catalogResponse.items);
        setMeta(metaResponse);
        if (!role && metaResponse.roles.length > 0) {
          setRole(metaResponse.roles[0]);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(apiErrorMessage(e, "Failed to load onboarding options."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = useMemo(
    () => catalog.find((item) => (item.target_role || item.title) === role) ?? null,
    [catalog, role],
  );

  const canContinue = step === 0 ? name.trim().length > 0 : Boolean(role.trim());

  const submit = async () => {
    clearFlash();
    setError(null);
    if (!name.trim()) {
      setStep(0);
      setError("Please tell us your name.");
      return;
    }
    if (!role.trim()) {
      setStep(1);
      setError("Please pick a career goal.");
      return;
    }

    const payload: ProfilePayload = {
      name: name.trim(),
      selected_skills: state.profile.skills.map((skill) => ({
        name: skill.name,
        level: skill.level,
      })),
      custom_skills_text: "",
      selected_certs: state.profile.certs,
      custom_certs_text: "",
      projects_text: (state.profile.projects ?? []).join("\n"),
      target_role: role.trim(),
      target_company: company.trim() || null,
    };

    setSaving(true);
    try {
      const resp = await api.post<MutationResponse>("/profile/save", payload);
      onDone(resp);
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to build your plan."));
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Preparing your career path..." />;

  return (
    <div className="sf-animate mx-auto max-w-3xl space-y-5">
      <header className="text-center">
        <p className="sf-eyebrow">Onboarding</p>
        <h2 className="sf-page-title">Let's build your path</h2>
        <p className="sf-muted">Three quick steps to a personalised learning plan.</p>
      </header>

      <div className="flex items-center justify-center gap-2">
        {STEPS.map((label, index) => (
          <div key={label} className="flex items-center gap-2">
            <span
              className={`grid h-7 w-7 place-items-center rounded-full border font-mono text-[11px] font-semibold ${
                index <= step
                  ? "border-[var(--sf-accent)] bg-[var(--sf-pill-bg)] text-[var(--sf-accent)]"
                  : "border-[var(--sf-border-soft)] text-[var(--sf-muted)]"
              }`}
            >
              {index + 1}
            </span>
            <span
              className={`hidden text-xs font-medium sm:inline ${
                index <= step ? "text-[var(--sf-heading)]" : "text-[var(--sf-muted)]"
              }`}
            >
              {label}
            </span>
            {index < STEPS.length - 1 && (
              <span className="h-px w-6 bg-[var(--sf-border-soft)]" aria-hidden="true" />
            )}
          </div>
        ))}
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      {step === 0 && (
        <Card className="space-y-4 p-6">
          <div>
            <p className="sf-eyebrow">Step 1 of 3</p>
            <h3 className="sf-section-title">What should we call you?</h3>
            <p className="sf-muted mt-1 text-sm">
              Your name personalises the workspace and mentor replies.
            </p>
          </div>
          <div>
            <label className="sf-label" htmlFor="onboarding-name">
              Full name
            </label>
            <input
              id="onboarding-name"
              className="sf-input"
              placeholder="e.g. Aarav Sharma"
              value={name}
              autoFocus
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && canContinue) setStep(1);
              }}
            />
          </div>
          <div className="flex justify-end">
            <button
              className="sf-btn sf-btn-primary"
              disabled={!canContinue}
              onClick={() => setStep(1)}
            >
              Continue
            </button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card className="space-y-4 p-6">
          <div>
            <p className="sf-eyebrow">Step 2 of 3</p>
            <h3 className="sf-section-title">Pick a career goal</h3>
            <p className="sf-muted mt-1 text-sm">
              We use this to compare requirements, map your gaps, and plan lessons.
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {catalog.map((item) => {
              const itemRole = item.target_role || item.title;
              const active = itemRole === role;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRole(itemRole)}
                  className={`rounded-lg border p-3 text-left transition ${
                    active
                      ? "border-[var(--sf-accent)] bg-[var(--sf-pill-bg)]"
                      : "border-[var(--sf-border-soft)] hover:border-[var(--sf-border)]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg" aria-hidden="true">
                      {item.emoji}
                    </span>
                    <span className="text-sm font-semibold">{item.title}</span>
                    {active && <Pill>Selected</Pill>}
                  </div>
                  <p className="sf-muted mt-1 text-[11px] leading-snug">{item.description}</p>
                  <p className="sf-mono mt-1.5 text-[10px] text-[var(--sf-muted)]">
                    {item.skills.length} skills · ~{item.estimated_hours}h
                  </p>
                </button>
              );
            })}
          </div>

          {meta && meta.roles.length > 0 && (
            <div>
              <label className="sf-label">Or choose another role</label>
              <Select
                value={role}
                onChange={setRole}
                options={meta.roles}
                placeholder="Select a target role"
                ariaLabel="Target role"
              />
            </div>
          )}

          <div className="flex justify-between">
            <button className="sf-btn" onClick={() => setStep(0)}>
              Back
            </button>
            <button
              className="sf-btn sf-btn-primary"
              disabled={!canContinue}
              onClick={() => setStep(2)}
            >
              Continue
            </button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-4 p-6">
          <div>
            <p className="sf-eyebrow">Step 3 of 3</p>
            <h3 className="sf-section-title">Review your starter plan</h3>
            <p className="sf-muted mt-1 text-sm">
              You can refine skills and projects later in your profile.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Metric label="Name" value={name.trim() || "—"} />
            <Metric label="Goal" value={role || "—"} />
            <Metric label="Skills tracked" value={`${state.profile.skills.length}`} />
          </div>

          {selected && (
            <div className="rounded-lg border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] p-3">
              <p className="sf-eyebrow mb-1">Required skills</p>
              <div className="flex flex-wrap gap-1">
                {selected.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded border border-[var(--sf-border-soft)] bg-[var(--sf-pill-bg)] px-1.5 py-0.5 text-[10px] text-[var(--sf-pill-text)]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {meta && meta.companies.length > 0 && (
            <div>
              <label className="sf-label">Target company (optional)</label>
              <Select
                value={company}
                onChange={setCompany}
                options={meta.companies}
                placeholder="Any company"
                ariaLabel="Target company"
              />
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] px-3 py-2">
            <span className="sf-muted text-xs">Starting bonus for setting a goal</span>
            <XPCounter value={50} label="XP" />
          </div>

          <div className="flex justify-between">
            <button className="sf-btn" onClick={() => setStep(1)}>
              Back
            </button>
            <button className="sf-btn sf-btn-primary" disabled={saving || !canContinue} onClick={() => void submit()}>
              {saving ? "Building plan..." : "Build my plan"}
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}
