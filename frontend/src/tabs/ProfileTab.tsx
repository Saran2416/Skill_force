import { useEffect, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { AppState, MetaResponse, MutationResponse } from "../types";
import { Alert, Card, Metric } from "../components/ui";
import { MultiSelect, ProgressBar, Select } from "../components/inputs";

interface Props {
  state: AppState;
  userId: string;
  onDone: (resp: MutationResponse) => void;
  clearFlash: () => void;
}

function isFreshProfile(state: AppState, userId: string): boolean {
  const p = state.profile;
  const name = (p.name ?? "").trim();
  const hasData = Boolean(
    p.skills.length ||
      p.certs.length ||
      p.projects.length ||
      (p.target_role ?? "").trim() ||
      p.target_company ||
      state.requirements ||
      state.gap ||
      state.roadmap ||
      state.scores.length,
  );
  return !hasData && (!name || name === userId);
}

/**
 * Learner profile form. The dictionaries (skills/certs/roles/companies) come
 * from /api/meta; the form is hydrated from AppState once, then edits are
 * local until Save Profile posts everything back to /api/profile/save.
 */
export default function ProfileTab({ state, userId, onDone, clearFlash }: Props) {
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [skillLevels, setSkillLevels] = useState<Record<string, number>>({});
  const [customSkills, setCustomSkills] = useState("");
  const [selectedCerts, setSelectedCerts] = useState<string[]>([]);
  const [customCerts, setCustomCerts] = useState("");
  const [projects, setProjects] = useState("");
  const [role, setRole] = useState("");
  const [companyChoice, setCompanyChoice] = useState("");
  const [customCompany, setCustomCompany] = useState("");
  const [customCompanyActive, setCustomCompanyActive] = useState(false);

  // Load dropdown dictionaries once, then hydrate the form from AppState.
  useEffect(() => {
    let cancelled = false;
    api
      .get<MetaResponse>("/meta")
      .then((m) => {
        if (cancelled) return;
        setMeta(m);
        if (!isFreshProfile(state, userId)) {
          const knownSkills = new Set(m.known_skills.map((s) => s.trim().toLowerCase()));
          const knownCerts = new Set(m.known_certs);
          const existing = state.profile.skills;

          setSelectedSkills(
            existing
              .filter((s) => knownSkills.has(s.name.trim().toLowerCase()))
              .map((s) => s.name),
          );
          setSkillLevels(
            Object.fromEntries(existing.map((s) => [s.name.trim().toLowerCase(), s.level])),
          );
          setCustomSkills(
            existing
              .filter((s) => !knownSkills.has(s.name.trim().toLowerCase()))
              .map((s) => `${s.name}: ${s.level}`)
              .join("\n"),
          );
          setSelectedCerts(state.profile.certs.filter((c) => knownCerts.has(c)));
          setCustomCerts(state.profile.certs.filter((c) => !knownCerts.has(c)).join("\n"));
          setProjects((state.profile.projects ?? []).join("\n"));
          setName(state.profile.name ?? "");
          setRole(state.profile.target_role ?? "");

          const stored = state.profile.target_company;
          if (stored) {
            if (m.companies.includes(stored)) {
              setCompanyChoice(stored);
            } else {
              setCompanyChoice("Other");
              setCustomCompanyActive(true);
              setCustomCompany(stored);
            }
          }
        }
        setHydrated(true);
      })
      .catch((e) => {
        if (!cancelled) {
          setLocalError(apiErrorMessage(e, "Failed to load options."));
          setHydrated(true);
        }
      });
    return () => {
      cancelled = true;
    };
    // Hydrate once; subsequent edits are local until the user saves the form.
  }, []);

  if (!meta || !hydrated) {
    return localError ? (
      <Alert kind="error">{localError}</Alert>
    ) : (
      <p className="sf-muted">Loading profile options...</p>
    );
  }

  const companyOptions = [...meta.companies, "Other"];
  const finalCompany =
    companyChoice === "Other" ? customCompany.trim() || null : companyChoice || null;

  const submit = async () => {
    clearFlash();
    setLocalError(null);
    if (!name.trim()) {
      setLocalError("Please enter your full name.");
      return;
    }
    if (!role.trim()) {
      setLocalError("Please select a target role to generate your personalized roadmap.");
      return;
    }
    const payloadSkills = selectedSkills.map((skillName) => ({
      name: skillName,
      level: skillLevels[skillName.trim().toLowerCase()] ?? 3,
    }));

    setSaving(true);
    try {
      const resp = await api.post<MutationResponse>("/profile/save", {
        name,
        selected_skills: payloadSkills,
        custom_skills_text: customSkills,
        selected_certs: selectedCerts,
        custom_certs_text: customCerts,
        projects_text: projects,
        target_role: role,
        target_company: finalCompany,
      });
      onDone(resp);
    } catch (e) {
      setLocalError(apiErrorMessage(e, "Failed to save profile."));
    } finally {
      setSaving(false);
    }
  };

  const readiness = state.gap ? `${Number(state.gap.match_percent).toLocaleString()}%` : "None";

  return (
    <div className="sf-animate space-y-4">
      <header>
        <p className="sf-eyebrow">Profile</p>
        <h2 className="sf-page-title">Your Profile</h2>
        <p className="sf-muted">Set your target and record what you already know.</p>
      </header>

      {localError && <Alert kind="error">{localError}</Alert>}

      {/* status readouts */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Name" value={name || userId} />
        <Metric label="Target Role" value={role || "Not set"} />
        <Metric label="Target Company" value={finalCompany || "Any"} />
        <Metric label="Role Match" value={readiness} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* identity and objective */}
        <div className="space-y-4">
          <Card className="p-4">
            <p className="sf-eyebrow">01 / Identity</p>
            <h3 className="sf-section-title mb-3">Your Details</h3>
            <label className="sf-label" htmlFor="profile-name">
              Full Name
            </label>
            <input
              id="profile-name"
              className="sf-input"
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <p className="sf-muted mt-2 text-xs">Required.</p>
          </Card>

          <Card className="p-4">
            <p className="sf-eyebrow">02 / Objective</p>
            <h3 className="sf-section-title mb-3">Career Target</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="sf-label">Target Role</label>
                <Select
                  value={role}
                  onChange={setRole}
                  options={meta.roles}
                  placeholder="Select a target role"
                  ariaLabel="Target Role"
                />
              </div>
              <div>
                <label className="sf-label">Target Company</label>
                <Select
                  value={companyChoice}
                  onChange={(v) => {
                    setCompanyChoice(v);
                    setCustomCompanyActive(v === "Other");
                  }}
                  options={companyOptions}
                  placeholder="Select a target company"
                  ariaLabel="Target Company"
                />
                {customCompanyActive && (
                  <div className="mt-3">
                    <label className="sf-label" htmlFor="profile-custom-company">
                      Specify Company Name
                    </label>
                    <input
                      id="profile-custom-company"
                      className="sf-input"
                      placeholder="e.g. Acme Corp"
                      value={customCompany}
                      onChange={(e) => setCustomCompany(e.target.value)}
                    />
                  </div>
                )}
              </div>
            </div>
            {!role && (
              <p className="mt-3 text-sm text-[var(--sf-danger)]">
                Select a target role to generate your roadmap.
              </p>
            )}
          </Card>

          <Card className="p-4">
            <p className="sf-eyebrow">Save</p>
            <h3 className="sf-section-title mb-2">Generate Plan</h3>
            <p className="sf-muted mb-3 text-xs">
              Saving refreshes your requirements, gaps, and roadmap.
            </p>
            <button
              className="sf-btn sf-btn-primary w-full font-mono text-xs uppercase tracking-wider"
              disabled={saving}
              onClick={() => void submit()}
            >
              {saving ? "Saving and generating..." : "Save Profile"}
            </button>
          </Card>
        </div>

        {/* capability inventory and evidence */}
        <div className="space-y-4">
          <Card className="p-4">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <p className="sf-eyebrow">03 / Skills</p>
                <h3 className="sf-section-title">Your Skills</h3>
              </div>
              <span className="sf-pill">{selectedSkills.length} selected</span>
            </div>
            <p className="sf-muted mb-3 text-xs">
              Choose from the dictionary or add your own. Leave empty to build from scratch.
            </p>

            <span className="sf-label">Select skills</span>
            <MultiSelect
              values={selectedSkills}
              onChange={setSelectedSkills}
              options={meta.known_skills}
              placeholder="Choose skills"
              ariaLabel="Select skills"
              searchable
            />

            {selectedSkills.length > 0 && (
              <div className="mt-4">
                <p className="sf-eyebrow mb-2">Proficiency levels</p>
                <div className="space-y-2">
                  {selectedSkills.map((skillName) => {
                    const key = skillName.trim().toLowerCase();
                    const level = skillLevels[key] ?? 3;
                    return (
                      <div key={skillName} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2">
                        <span className="truncate text-sm">{skillName}</span>
                        <select
                          className="sf-select"
                          value={String(level)}
                          aria-label={`${skillName} level`}
                          onChange={(e) =>
                            setSkillLevels((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                          }
                        >
                          {[0, 1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n}
                              {n === 0 ? " none" : n === 5 ? " expert" : ""}
                            </option>
                          ))}
                        </select>
                        <div className="col-span-2">
                          <ProgressBar value={(level / 5) * 100} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-4">
              <label className="sf-label" htmlFor="profile-custom-skills">
                Additional Skills
              </label>
              <textarea
                id="profile-custom-skills"
                className="sf-textarea"
                rows={3}
                placeholder={"Figma: 2\nPublic Speaking: 4"}
                value={customSkills}
                onChange={(e) => setCustomSkills(e.target.value)}
              />
            </div>
          </Card>

          <Card className="p-4">
            <p className="sf-eyebrow">04 / Evidence</p>
            <h3 className="sf-section-title mb-3">Credentials &amp; Projects</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className="sf-label">Certifications</span>
                <MultiSelect
                  values={selectedCerts}
                  onChange={setSelectedCerts}
                  options={meta.known_certs}
                  placeholder="Choose certifications"
                  ariaLabel="Certifications"
                  searchable
                />
                <label className="sf-label mt-3" htmlFor="profile-custom-certs">
                  Additional Certifications
                </label>
                <textarea
                  id="profile-custom-certs"
                  className="sf-textarea"
                  rows={3}
                  placeholder={"Scrum Master (CSM)\nCompany-specific certification"}
                  value={customCerts}
                  onChange={(e) => setCustomCerts(e.target.value)}
                />
              </div>
              <div>
                <label className="sf-label" htmlFor="profile-projects">
                  Key Projects
                </label>
                <textarea
                  id="profile-projects"
                  className="sf-textarea"
                  rows={5}
                  placeholder={"Personal portfolio website\nSales dashboard in Excel"}
                  value={projects}
                  onChange={(e) => setProjects(e.target.value)}
                />
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
