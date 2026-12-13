import { useEffect, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { AppState, MetaResponse, MutationResponse } from "../types";
import {
  Alert,
  Card,
  PageHeader,
  Pill,
  SectionHead,
  Spinner,
  Stat,
} from "../components/ui";
import { LevelScale } from "../components/charts";
import { MultiSelect, Select } from "../components/inputs";
import { Icon } from "../components/icons";

interface Props {
  state: AppState;
  userId: string;
  onDone: (resp: MutationResponse) => void;
  clearFlash: () => void;
}

function isFreshProfile(state: AppState, userId: string): boolean {
  const profile = state.profile;
  const name = (profile.name ?? "").trim();
  const hasData = Boolean(
    profile.skills.length ||
      profile.certs.length ||
      profile.projects.length ||
      (profile.target_role ?? "").trim() ||
      profile.target_company ||
      state.requirements ||
      state.gap ||
      state.roadmap ||
      state.scores.length,
  );
  return !hasData && (!name || name === userId);
}

interface ProfileDraft {
  name: string;
  target_role: string;
  target_company: string | null;
  skills: { name: string; level: number }[];
  certs: string[];
  projects: string[];
}

/** Parses the free-text "Name: level" lines the same way the form describes them. */
function parseCustomSkills(text: string): { name: string; level: number }[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [rawName, rawLevel] = line.split(":");
      const level = Number((rawLevel ?? "").trim());
      return {
        name: (rawName ?? "").trim(),
        level: Number.isFinite(level) && level >= 0 && level <= 5 ? level : 3,
      };
    })
    .filter((skill) => skill.name.length > 0);
}

function splitLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Conservative fingerprint: order, spacing and casing differences are ignored. */
function draftSignature(draft: ProfileDraft): string {
  return JSON.stringify({
    name: draft.name.trim(),
    role: draft.target_role.trim().toLowerCase(),
    company: (draft.target_company ?? "").trim().toLowerCase(),
    skills: draft.skills
      .map((skill) => `${skill.name.trim().toLowerCase()}:${skill.level}`)
      .sort(),
    certs: draft.certs.map((cert) => cert.trim().toLowerCase()).sort(),
    projects: draft.projects.map((project) => project.trim().toLowerCase()).sort(),
  });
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
      .then((response) => {
        if (cancelled) return;
        setMeta(response);
        if (!isFreshProfile(state, userId)) {
          const knownSkills = new Set(
            response.known_skills.map((skill) => skill.trim().toLowerCase()),
          );
          const knownCerts = new Set(response.known_certs);
          const existing = state.profile.skills;

          setSelectedSkills(
            existing
              .filter((skill) => knownSkills.has(skill.name.trim().toLowerCase()))
              .map((skill) => skill.name),
          );
          setSkillLevels(
            Object.fromEntries(
              existing.map((skill) => [skill.name.trim().toLowerCase(), skill.level]),
            ),
          );
          setCustomSkills(
            existing
              .filter((skill) => !knownSkills.has(skill.name.trim().toLowerCase()))
              .map((skill) => `${skill.name}: ${skill.level}`)
              .join("\n"),
          );
          setSelectedCerts(state.profile.certs.filter((cert) => knownCerts.has(cert)));
          setCustomCerts(
            state.profile.certs.filter((cert) => !knownCerts.has(cert)).join("\n"),
          );
          setProjects((state.profile.projects ?? []).join("\n"));
          setName(state.profile.name ?? "");
          setRole(state.profile.target_role ?? "");

          const stored = state.profile.target_company;
          if (stored) {
            if (response.companies.includes(stored)) {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!meta || !hydrated) {
    return localError ? <Alert kind="error">{localError}</Alert> : <Spinner label="Loading profile options…" />;
  }

  const companyOptions = [...meta.companies, "Other"];
  const finalCompany =
    companyChoice === "Other" ? customCompany.trim() || null : companyChoice || null;

  const customSkillList = parseCustomSkills(customSkills);
  const customCertList = splitLines(customCerts);
  const totalSkills = selectedSkills.length + customSkillList.length;
  const totalCerts = selectedCerts.length + customCertList.length;
  const savedName =
    (state.profile.name ?? "").trim() === userId ? "" : (state.profile.name ?? "");
  const dirty =
    draftSignature({
      name,
      target_role: role,
      target_company: finalCompany,
      skills: [
        ...selectedSkills.map((skillName) => ({
          name: skillName,
          level: skillLevels[skillName.trim().toLowerCase()] ?? 3,
        })),
        ...customSkillList,
      ],
      certs: [...selectedCerts, ...customCertList],
      projects: splitLines(projects),
    }) !==
    draftSignature({
      name: savedName,
      target_role: state.profile.target_role ?? "",
      target_company: state.profile.target_company ?? null,
      skills: state.profile.skills,
      certs: state.profile.certs,
      projects: state.profile.projects ?? [],
    });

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

  const readiness = state.gap ? `${Number(state.gap.match_percent).toLocaleString()}%` : "—";

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Profile"
        title="The record behind the plan."
        description="Every requirement, gap, and lesson is derived from this sheet. Keep it current."
        meta={
          <Pill>{dirty ? "Unsaved changes" : "Sheet up to date"}</Pill>
        }
      />

      {localError && <Alert kind="error">{localError}</Alert>}

      <div className="sf-stat-strip grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Name"
          value={name.trim() || userId}
          note={name.trim() ? "as it will be saved" : "account name"}
        />
        <Stat label="Target role" value={role || "Not set"} note={finalCompany || "Any company"} />
        <Stat
          label="Skills"
          value={String(totalSkills)}
          note={`${totalCerts} certification${totalCerts === 1 ? "" : "s"}`}
        />
        <Stat
          label="Role match"
          value={readiness}
          note={dirty ? "from last saved plan" : "last computed"}
          large
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card className="p-5">
            <SectionHead kicker="01 / Identity" title="Your details" />
            <label className="sf-label" htmlFor="profile-name">
              Full name
            </label>
            <input
              id="profile-name"
              className="sf-input"
              placeholder="Enter your full name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <p className="mt-2 text-[0.72rem] text-[var(--sf-muted)]">
              Used in the workspace header and mentor replies.
            </p>
          </Card>

          <Card className="p-5">
            <SectionHead kicker="02 / Objective" title="Career target" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="sf-label" htmlFor="profile-role">
                  Target role
                </label>
                <Select
                  id="profile-role"
                  value={role}
                  onChange={setRole}
                  options={meta.roles}
                  placeholder="Select a target role"
                  ariaLabel="Target role"
                />
              </div>
              <div>
                <label className="sf-label" htmlFor="profile-company">
                  Target company
                </label>
                <Select
                  id="profile-company"
                  value={companyChoice}
                  onChange={(value) => {
                    setCompanyChoice(value);
                    setCustomCompanyActive(value === "Other");
                  }}
                  options={companyOptions}
                  placeholder="Select a target company"
                  ariaLabel="Target company"
                />
              </div>
            </div>
            {customCompanyActive && (
              <div className="mt-4">
                <label className="sf-label" htmlFor="profile-custom-company">
                  Company name
                </label>
                <input
                  id="profile-custom-company"
                  className="sf-input"
                  placeholder="e.g. Acme Corp"
                  value={customCompany}
                  onChange={(event) => setCustomCompany(event.target.value)}
                />
              </div>
            )}
            {!role && (
              <p className="mt-3 flex items-center gap-1.5 text-[0.78rem] text-[var(--sf-danger)]">
                <Icon name="alert" size={12} />
                Select a target role to generate your roadmap.
              </p>
            )}
          </Card>

          <Card className="p-5">
            <SectionHead kicker="Save" title="Generate the plan" />
            <p className="text-[0.8rem] leading-relaxed text-[var(--sf-muted)]">
              Saving recomputes requirements, gaps, the roadmap, and the gamified learning queue.
            </p>
            <button
              className="sf-btn sf-btn-primary mt-4 w-full"
              disabled={saving}
              onClick={() => void submit()}
            >
              {saving ? "Saving and generating…" : "Save profile"}
              <Icon name="check" size={13} />
            </button>
            <p className="mt-2 flex items-center gap-1.5 text-[0.68rem] text-[var(--sf-faint)]">
              <Icon name={dirty ? "alert" : "check"} size={11} />
              {dirty ? "Edits apply only after saving." : "No pending edits."}
            </p>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <SectionHead
              kicker="03 / Skills"
              title="Capability inventory"
              meta={<span className="sf-mono text-[10px] text-[var(--sf-muted)]">{selectedSkills.length} selected</span>}
            />
            <p className="mb-3 text-[0.78rem] leading-relaxed text-[var(--sf-muted)]">
              Choose from the dictionary or add your own. Levels run from 1 (novice) to 5 (expert).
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
                <p className="sf-eyebrow mb-2">Proficiency</p>
                <div className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
                  {selectedSkills.map((skillName) => {
                    const key = skillName.trim().toLowerCase();
                    const level = skillLevels[key] ?? 3;
                    return (
                      <div
                        key={skillName}
                        className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-3 py-2"
                      >
                        <div className="min-w-0">
                          <span className="block truncate text-[0.8rem] font-medium text-[var(--sf-heading)]">
                            {skillName}
                          </span>
                          <LevelScale
                            current={level}
                            required={level}
                            mode="value"
                            label={`Proficiency ${level} of 5`}
                            className="mt-1.5"
                          />
                        </div>
                        <select
                          className="sf-select"
                          value={String(level)}
                          aria-label={`${skillName} level`}
                          onChange={(event) =>
                            setSkillLevels((prev) => ({ ...prev, [key]: Number(event.target.value) }))
                          }
                        >
                          {[0, 1, 2, 3, 4, 5].map((value) => (
                            <option key={value} value={value}>
                              {value}
                              {value === 0 ? " · none" : value === 5 ? " · expert" : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-4">
              <label className="sf-label" htmlFor="profile-custom-skills">
                Additional skills
              </label>
              <textarea
                id="profile-custom-skills"
                className="sf-textarea"
                rows={3}
                placeholder={"Figma: 2\nPublic Speaking: 4"}
                value={customSkills}
                onChange={(event) => setCustomSkills(event.target.value)}
              />
              <p className="mt-1.5 text-[0.68rem] text-[var(--sf-muted)]">
                One per line, as <span className="sf-mono">Name: level</span>.
              </p>
            </div>
          </Card>

          <Card className="p-5">
            <SectionHead kicker="04 / Evidence" title="Credentials & projects" />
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
                  Additional certifications
                </label>
                <textarea
                  id="profile-custom-certs"
                  className="sf-textarea"
                  rows={3}
                  placeholder={"Scrum Master (CSM)\nCompany-specific certification"}
                  value={customCerts}
                  onChange={(event) => setCustomCerts(event.target.value)}
                />
              </div>
              <div>
                <label className="sf-label" htmlFor="profile-projects">
                  Key projects
                </label>
                <textarea
                  id="profile-projects"
                  className="sf-textarea"
                  rows={7}
                  placeholder={"Personal portfolio website\nSales dashboard in Excel"}
                  value={projects}
                  onChange={(event) => setProjects(event.target.value)}
                />
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
