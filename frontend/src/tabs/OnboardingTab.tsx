import { useEffect, useMemo, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type {
  AppState,
  CatalogItem,
  CatalogResponse,
  MetaResponse,
  MutationResponse,
} from "../types";
import { Alert, Card, SectionHead, Spinner, Stat } from "../components/ui";
import { Select } from "../components/inputs";
import { StepProgress } from "../components/charts";
import { XPCounter } from "../components/gamification";
import { Icon } from "../components/icons";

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

const STEPS = ["Name", "Goal", "Review"] as const;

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
  const [companyChoice, setCompanyChoice] = useState("");
  const [customCompany, setCustomCompany] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get<CatalogResponse>("/catalog?type=career"), api.get<MetaResponse>("/meta")])
      .then(([catalogResponse, metaResponse]) => {
        if (cancelled) return;
        setCatalog(catalogResponse.items);
        setMeta(metaResponse);
        if (!role && metaResponse.roles.length > 0) {
          setRole(metaResponse.roles[0]);
        }
        const storedCompany = state.profile.target_company ?? "";
        if (storedCompany) {
          if (metaResponse.companies.includes(storedCompany)) {
            setCompanyChoice(storedCompany);
          } else {
            setCompanyChoice("Other");
            setCustomCompany(storedCompany);
          }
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

  const finalCompany =
    companyChoice === "Other"
      ? customCompany.trim() || null
      : companyChoice.trim() || null;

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
      target_company: finalCompany,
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

  if (loading) return <Spinner label="Preparing your career path…" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="border-b border-[var(--sf-border)] pb-5">
        <p className="sf-kicker mb-2">Onboarding · 3 steps</p>
        <h2 className="sf-page-title">Let's build your path.</h2>
        <p className="sf-page-lede mt-2">
          Name, goal, review. The ledger does the rest: requirements, gaps, a checkpointed roadmap,
          and the first lessons.
        </p>
      </header>

      <div className="mb-1">
        <StepProgress
          ariaLabel="Onboarding"
          steps={STEPS.map((label, index) => ({
            label,
            state: index < step ? "done" : index === step ? "current" : "todo",
          }))}
          onStepSelect={(index) => {
            if (index < step) setStep(index);
          }}
        />
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      {step === 0 && (
        <Card className="p-6">
          <SectionHead kicker="Step 01" title="What should we call you?" />
          <p className="mb-4 text-[0.84rem] leading-relaxed text-[var(--sf-muted)]">
            Your name personalises the workspace and the mentor's replies. Nothing else is public.
          </p>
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
          <div className="mt-5 flex justify-end">
            <button className="sf-btn sf-btn-primary" disabled={!canContinue} onClick={() => setStep(1)}>
              Continue
              <Icon name="arrowRight" size={13} />
            </button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card className="p-6">
          <SectionHead kicker="Step 02" title="Pick a career goal" />
          <p className="mb-4 text-[0.84rem] leading-relaxed text-[var(--sf-muted)]">
            The goal decides which requirement sheet, gap report, and roadmap get generated.
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            {catalog.map((item, index) => {
              const itemRole = item.target_role || item.title;
              const active = itemRole === role;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRole(itemRole)}
                  aria-pressed={active}
                  className={`border p-3 text-left transition ${
                    active
                      ? "border-[var(--sf-accent)] bg-[var(--sf-accent-soft)]"
                      : "border-[var(--sf-border-soft)] hover:border-[var(--sf-border)] hover:bg-[var(--sf-surface-strong)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[0.84rem] font-medium text-[var(--sf-heading)]">
                      {item.title}
                    </span>
                    <span className="sf-mono shrink-0 text-[0.56rem] uppercase tracking-[0.1em] text-[var(--sf-faint)]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <p className="mt-1 text-[0.72rem] leading-snug text-[var(--sf-muted)]">
                    {item.description}
                  </p>
                  <p className="sf-mono mt-2 text-[0.6rem] uppercase tracking-[0.08em] text-[var(--sf-faint)]">
                    {item.skills.length} skills · ~{item.estimated_hours} h
                  </p>
                  {active && <span className="sf-status sf-status-gap mt-2">Selected</span>}
                </button>
              );
            })}
          </div>

          {meta && meta.roles.length > 0 && (
            <div className="mt-4 border-t border-[var(--sf-border-soft)] pt-4">
              <label className="sf-label" htmlFor="onboarding-role-select">
                Or choose another role
              </label>
              <Select
                id="onboarding-role-select"
                value={role}
                onChange={setRole}
                options={meta.roles}
                placeholder="Select a target role"
                ariaLabel="Target role"
              />
            </div>
          )}

          <div className="mt-5 flex justify-between">
            <button className="sf-btn" onClick={() => setStep(0)}>
              <Icon name="chevronLeft" size={13} />
              Back
            </button>
            <button className="sf-btn sf-btn-primary" disabled={!canContinue} onClick={() => setStep(2)}>
              Continue
              <Icon name="arrowRight" size={13} />
            </button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card className="p-6">
          <SectionHead kicker="Step 03" title="Review the starting sheet" />
          <p className="mb-4 text-[0.84rem] leading-relaxed text-[var(--sf-muted)]">
            Skills and projects can be refined later in Profile. This sets the first target.
          </p>

          <div className="sf-stat-strip grid-cols-3">
            <Stat label="Name" value={name.trim() || "—"} />
            <Stat label="Goal" value={role || "—"} />
            <Stat
              label="Skills tracked"
              value={String(state.profile.skills.length)}
              note="add more in Profile"
            />
          </div>

          {selected && selected.skills.length > 0 && (
            <div className="mt-4 border-t border-[var(--sf-border)] pt-3">
              <p className="sf-eyebrow mb-2">The role expects</p>
              <div className="flex flex-wrap gap-1">
                {selected.skills.map((skill) => (
                  <span key={skill} className="sf-tag">
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {meta && meta.companies.length > 0 && (
            <div className="mt-4">
              <label className="sf-label" htmlFor="onboarding-company">
                Target company (optional)
              </label>
              <Select
                id="onboarding-company"
                value={companyChoice}
                onChange={(value) => setCompanyChoice(value)}
                options={[...meta.companies, "Other"]}
                placeholder="Any company"
                ariaLabel="Target company"
              />
              {companyChoice === "Other" && (
                <input
                  id="onboarding-company-custom"
                  className="sf-input mt-2"
                  placeholder="Company name, e.g. Acme Corp"
                  aria-label="Custom target company"
                  value={customCompany}
                  onChange={(event) => setCustomCompany(event.target.value)}
                />
              )}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-y border-[var(--sf-border-soft)] py-2.5">
            <span className="text-[0.76rem] text-[var(--sf-muted)]">Starting bonus for setting a goal</span>
            <span className="flex items-center gap-2">
              <Icon name="bolt" size={13} style={{ color: "var(--sf-accent)" }} />
              <XPCounter value={50} label="XP" />
            </span>
          </div>

          <div className="mt-5 flex justify-between">
            <button className="sf-btn" onClick={() => setStep(1)}>
              <Icon name="chevronLeft" size={13} />
              Back
            </button>
            <button
              className="sf-btn sf-btn-primary"
              disabled={saving || !canContinue}
              onClick={() => void submit()}
            >
              {saving ? "Building plan…" : "Build my plan"}
              <Icon name="arrowRight" size={13} />
            </button>
          </div>
        </Card>
      )}

      <p className="text-center sf-mono text-[0.58rem] uppercase tracking-[0.14em] text-[var(--sf-faint)]">
        SkillForce · the career ledger
      </p>
    </div>
  );
}
