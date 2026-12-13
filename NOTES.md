## Agent 1: Data and Storage

Implemented the curated data layer and SQLite persistence. No shared-file changes are requested.

Data contracts for downstream agents:
- `data.get_role(role)` returns `{role, company, summary, skills, requirements, tools, certs, interview_process, confidence, disclaimer}`.
  `skills` and `requirements` are the same list (the alias is for `RoleRequirements.requirements`). Each item is
  `{skill, level_required, priority, prerequisites, note}`.
- `data.get_company_override(company, role)` returns `{company, role, confidence, last_verified, disclaimer}`
  plus any of `raised_skills`, `extra_skills`, `tools`, `certs`, `interview_process`, `typical_projects`.
  `raised_skills` items are `{skill, level_required, reason}`; `extra_skills` items use the same shape as base
  role skills. Unknown company, unknown role, or a missing pair returns `None`.
- `data.get_resources(skill)` returns `list[Resource]`; lookup is case-insensitive and alias-aware. Unknown skills
  return `[]`.
- `storage.load_state(user_id)` / `storage.save_state(user_id, state)` use SQLite and store `AppState.model_dump_json()`.
  New users get `AppState(profile=UserProfile(name=user_id))`. Set `SKILLFORCE_DB_PATH` to override the default
  `storage/skillforce.db` (useful for tests/deployments). One row per `user_id`; saves are upserts.

Curated files: `data/roles.json` (5 roles), `data/companies.json` (6 companies x 5 roles),
`data/resources.json` (2-3 free, verified links per skill). Tests live in `data/test_loader.py` and
`storage/test_db.py`. All 95 resource URLs were checked; the CISA incident-response link was corrected to its
current location.

## Agent 2: Skill Analyst
## Agent 3: Company Intelligence

- Implemented `get_requirements` and `get_recommendations` in `agents/company_intel/agent.py` and prompts/guardrails in `agents/company_intel/prompts.py`.
- `get_requirements`:
  - Curated base requirements loaded via `data.loader.get_role(role)`.
  - When `company` is provided and `get_company_override(company, role)` exists, merges overrides (raised skills, extra skills, tools, certs, interview stages) with `confidence="curated"` and `disclaimer=""`.
  - When `company` is provided without an override, calls `call_llm` to estimate company-specific requirements, merges onto the base, and sets `confidence="ai_estimated"` with the required disclaimer.
  - When `company` is None, returns base role requirements with `confidence="curated"` and `disclaimer=""`.
- `get_recommendations`:
  - Generates 5-8 recommendations tailored to company domain and learner profile across all five categories: portfolio projects, certifications, interview preparation (DSA/aptitude/system design), open source ideas, and networking.
  - Skips certifications and projects the user already has, and excludes skills the user has already mastered from new learning recommendations.
  - Strict guardrails in prompts prevent fabrication of salaries, internal team names, hiring numbers, and deadlines.
  - Provides deterministic offline mocks for all LLM calls.
- Unit and integration tests in `agents/company_intel/test_agent.py` cover monkeypatched unit cases, unknown company resilience, recommendation filters/counts, and real `data.loader` integration. No shared file changes required.

## Agent 4: Career Matcher

- Implemented `compute_gap` and `radar_data` in `agents/career_matcher/agent.py` with case-insensitive
  skill matching, weighted gaps (must=3, good=2, bonus=1), and priority-ordered radar data.
- Duplicate skill entries use the highest level; duplicate requirements produce one gap each but
  strengths are de-duplicated case-insensitively.
- `radar_data` derives labels/current/required from `GapReport.gaps`, because `GapReport` does not
  retain numeric levels for `strengths`; it re-sorts by must > good > bonus while preserving the
  existing gap order within a priority.
- `radar_data` now accepts optional `req` and `skills`; when both are given it charts all required skills (including strengths), otherwise it keeps the gap-only behavior.

## Agent 5: Planner

- Implemented `build_roadmap(gap, req, weak_skills, completed)` in `agents/planner/agent.py`.
- Created `agents/planner/prereqs.py` providing `PREREQUISITES` mapping for core skills across all 5 target roles (Full Stack, Data Analyst, Cybersecurity Analyst, ML Engineer, DevOps Engineer) and cycle-safe topological sorting using Kahn's algorithm.
- Transitive missing prerequisites are automatically scheduled with `target_level=2` before dependent skills.
- Skills listed in `completed` (or satisfied in strengths) are skipped.
- Skills listed in `weak_skills` receive a `status="revision"` step inserted directly before the main step, tailored to foundational sub-topics and tricky edge cases.
- Resources are retrieved strictly from `data.loader.get_resources(skill)` (never invented).
- Each roadmap step calls `call_llm` with `StepPlan` schema and `SYSTEM_PROMPT` to generate a one-line `mini_project` and 3 `practice_tasks`, backed by deterministic offline mocks for `USE_MOCK_LLM=1`.
- Steps are numbered continuously `1..n`, with `est_hours` computed as ~8 hours per level of gap plus 3 hours per revision step.
- Added comprehensive unit and integration tests in `agents/planner/test_agent.py`, including verification with both mock resources and the real `data.loader`.
- No shared files were modified; no dependencies were added.

## Agent 6: Assessor

## Agent 7: Mentor

## Agent 8: UI (historical Streamlit implementation)

The notes in this section describe the original Streamlit frontend, which was later
replaced by the React frontend described in the migration section below. The file
references are retained for history only and no longer exist in the repository.

- Implemented Streamlit frontend application in `app.py` and modular tabs in `ui/tab_*.py`, with Dashboard placed first:
  0. **Dashboard** (`ui/tab_dashboard.py`): renders `render_dashboard(state)` from `ui.dashboard`.
  1. **Profile** (`ui/tab_profile.py`): candidate name, free-text skills parser, certs, projects, target role selectbox, and target company selectbox (loaded from `data.loader._role_records` / `_company_records` with "Other..." custom text entry). Dispatches `PROFILE_SAVED` and `TARGET_CHANGED` events.
  2. **Requirements** (`ui/tab_requirements.py`): role requirements breakdown, "Curated" (green) / "AI-estimated" (amber) confidence pill, disclaimer callout, interview stages, required tools, certs, and additional recommendations.
  3. **Gap** (`ui/tab_gap.py`): match percentage metric and Plotly radar chart via `radar_data(state.gap, state.requirements, state.profile.skills)`, plus key gap items and core strengths.
  4. **Roadmap** (`ui/tab_roadmap.py`): ordered steps with target levels, clickable markdown resource links, mini-projects, practice task checklists, and status badges with warning callouts highlighting revision steps.
  5. **Assessment** (`ui/tab_assessment.py`): interactive 5-question quiz with option radio buttons scored via `generate_quiz` and `score_quiz`, score simulation slider (0-100%) via `simulate_score`, `QUIZ_SUBMITTED` event dispatch, score history, and `explain_changes` feedback.
  6. **Mentor** (`ui/tab_mentor.py`): chat UI supporting interactive conversation (`CHAT` events) and display of latest `explain_changes` progress summary.
- Persistent sidebar: displays live Agent Activity Log ordered newest first with timestamps, agent badges, actions, and rationale.
- State & events (`ui/events.py`): state persisted to SQLite with `storage.db.save_state` on every event; supports `UI_FIXTURE=1` fixture execution for unmerged agents (company_intel, planner, mentor).
- Automated tests in `ui/test_smoke.py`: 11 tests using `streamlit.testing.v1.AppTest` verifying clean startup, all 7 tabs, sidebar logs, profile save, score simulation, and mentor chat.

## Agent 9: Dashboard (historical Streamlit view)

The original view layer was removed during the migration; only the pure read models
in `ui/dashboard/logic.py` and `ui/dashboard/languages.py` remain in use.

Implemented `render_dashboard(state)` in `ui/dashboard/view.py` with pure logic split into
`ui/dashboard/logic.py` and the language set in `ui/dashboard/languages.py`. Imports are limited to
`contracts.schemas` / `contracts.sample` plus the dashboard's own modules; the view is read-only and
makes no LLM/network/disk calls and writes no `st.session_state`. No shared-file changes are required,
so there are no requests for the Lead.

## Lead

No ambiguities were encountered; the simplest scaffold implementation was selected.

## Lead: Streamlit → React migration

The frontend was fully migrated from Streamlit to React; `app.py`, `ui/tab_*.py`,
`ui/test_smoke.py`, `ui/events.py`, `ui/dashboard/view.py` (and `.streamlit/`) were deleted.

- **`server/`** (new): FastAPI REST API. `server/app.py` exposes auth (`/api/auth/*`),
  state/meta reads, `/api/profile/save`, assessment (`quiz/generate`, `quiz/submit`,
  `simulate`), `/api/mentor/chat`, `/api/dashboard`, and `/api/gap/radar`. Sessions are
  opaque cookie tokens backed by an in-memory table; `SKILLFORCE_AUTH_USER` still works as
  a stateless auto-auth bypass for automation. It also serves `frontend/dist` with SPA
  fallback in production.
- **Moved (behaviour unchanged):** `ui/events.py` → `server/events.py`;
  profile parsing helpers (`parse_skills_input`, `parse_list_input`, dictionaries) →
  `server/profile.py`. The `ui/dashboard/` pure read models (`logic.py`, `languages.py`)
  are kept and consumed by `/api/dashboard`.
- **`frontend/`** (new): Vite + React 19 + TypeScript + Tailwind v4. All seven tabs
  (Dashboard, Profile, Requirements, Gap, Roadmap, Assessment, Mentor), the auth screen,
  sidebar activity log, and the dark/light theme were ported 1:1; the Plotly radar/bar
  charts became Recharts.
- **Tests:** `ui/test_smoke.py` was replaced by `server/test_api.py` (18 API tests).
  `requirements.txt` now lists `fastapi`/`uvicorn` instead of `streamlit`/`plotly`;
  `Dockerfile.vercel` is a multi-stage Node build + uvicorn runtime.
- **Ownership:** `frontend/` and `server/` are assigned to Agent 8 (`CODEOWNERS`,
  `scripts/check_ownership.py`); Agent 9 keeps `ui/dashboard/`.


## Learning loop and gamification

Ported the core learning loop from the PathUp reference without adding Supabase or
other new dependencies.

- **`server/gamification.py`**: XP, level math (200 XP per level), league thresholds,
  daily streaks, heart regeneration (30 min per heart, max 5), daily goal tracking,
  the badge catalogue, and in-app notifications. All helpers mutate `AppState` and
  avoid database access so they are reused by both the API and lesson grading.
- **`server/learning.py`**: loads `data/lessons.json`, recommends the next lesson from
  the gap report, then roadmap, then weakest profile skills, and grades the four game
  types (`multiple_choice`, `fill_blank`, `match_pairs`, `order_steps`) deterministically.
  Replays earn per-answer XP only; the lesson completion reward is first-time only.
- **`server/catalog.py`**: builds careers from `data/roles.json` and skills from
  `data/resources.json`, with search, category, and type filters.
- **`contracts/schemas.py`**: `Gamification` and `Notification` models plus
  `gamification`/`notifications` fields on `AppState`, so existing SQLite rows keep
  working (defaults fill in the new blocks).
- **New API**: `/api/gamification*`, `/api/notifications*`, `/api/catalog`,
  `/api/profile/goal`, `/api/lessons*`, and `/api/games/submit`. Assessment submissions,
  goal changes, and lesson attempts now award XP and badges and create notifications.
- **Frontend**: added the `Learn` and `Catalogue` tabs, a three-step onboarding wizard,
  reusable gamification widgets, four game components plus a speed-round variant, and a
  confetti/completion flow. The dashboard shows XP, level, league, streak, hearts, daily
  goal, badges, and notifications.
- **Tests**: `server/test_learning.py` covers leagues/levels, grading for every game
  type, daily login idempotency, hearts, notifications, catalogue filters, goal setting,
  and perfect/incorrect lesson submissions. Full suite: 171 tests.


## Editorial redesign ("Career Ledger")

Replaced the dark control-plane theme with a warm editorial data-desk UI, keeping every
API contract and interaction intact.

- **Design direction:** paper background (`#f2efe7`), ink text, one persimmon accent
  (`#bc4a2f`), Instrument Serif display type over IBM Plex Sans/Mono, hairline rules,
  2–3px radii, no shadows or decorative gradients.
- **Charts:** removed Recharts (bundle dropped from ~817 kB to ~367 kB) in favour of
  labelled SVG/CSS primitives in `components/charts.tsx` — `RingGauge`, `LevelScale`,
  `DumbbellChart`, `ScoreBars`, `StackedBar`, and `ProgressRail`. Charts carry direct
  labels and legends so colour is never the only carrier of meaning. The old radial
  dependency map is superseded by the current-vs-required gap ladder; the lesson-complete
  confetti is replaced by an editorial award/stat panel.
- **Navigation:** masthead with primary nav at desktop, a fixed mobile bar for the four
  most-used tabs, and a full-screen modal sheet for the rest (scroll lock, focus trap,
  Escape to close).
- **Accessibility:** text tokens were re-tuned for ≥4.5:1 contrast on paper surfaces;
  focus-visible outlines, `aria-current`, `aria-pressed`, chart `aria-label`s, and
  reduced-motion-aware scrolling are used throughout.

## Chart and progress pass

A second pass rebuilt the measurement surfaces against published guidance from the
Carbon Design System (progress indicators, progress bars, legend and axis rules,
dashboard layout, Gantt guidance), Nielsen Norman Group (progress indicators,
dashboard hierarchy, progressive disclosure) and GitHub Primer (progress bar).

**Rules the primitives now enforce**

- Bars and level scales start at zero and name their scale; no interpolated or invented
  values. The roadmap is drawn as an ordered route, never as a dated Gantt, because
  `RoadmapStep` has no dates or per-step hours.
- Every figure is labelled directly. Legends repeat value **and** share of the whole, so
  colour is redundant, never load-bearing. One colour per semantic: current/held = data
  blue, required = persimmon, met = green, missing/revision = red, not-started = olive.
- Determinate progress (values are real) is exposed as `role="progressbar"` with
  `aria-valuenow/min/max/text`; multi-step flows use numbered markers with
  completed/current/upcoming/error states and `aria-current="step"`.
- Circular charts state the whole in the centre and show each arc's percentage; the SVG
  alt text reads as "role match 72%. Breakdown: …".
- A hidden data table accompanies every SVG chart so assistive tech gets numbers rather
  than shapes.

**Component changes** (`components/charts.tsx`)

- `RingGauge`: optional goal marker, built-in legend with share, unambiguous aria text.
- `LevelScale`: numbered ruler, persimmon requirement cap, `mode="value"` for plain
  proficiency previews.
- `DumbbellChart`: vertical gridlines, direct Cur/Req header and value column, gap bar
  tinted by state, buttons with full `aria-label`s.
- `ScoreBars`: pass line marker plus a literal "Pass/Retry" word per row.
- `StackedBar`: in-segment percentages once a segment is wide enough, legend with counts
  and shares.
- `ProgressRail`: sm/md/lg sizes, tones including danger, optional ticks and visible
  value.
- New `SegmentRail` (per-question lesson progress) and `StepProgress` (3+ linear steps,
  horizontal or vertical, completed steps reopenable in wizards).

**Tab changes**

- **Dashboard:** role match now lives once, in the ring centre; the stat strip shows
  Requirements met and Open gaps instead of repeating it. Coverage reads as a table of
  weighted share vs skill count. The skill map has a real legend and the ring has an
  accessible breakdown.
- **Roadmap:** rewritten as an ordered route indicator plus an accessible checkpoint
  ledger (buttons, not clickable rows), a detail panel with target-level ruler, and a
  status distribution whose rails use the same colours as the status chips.
- **Learn:** per-question segment rail replaces the off-by-one percentage bar; the
  completion screen adds a correct/missed ring; hints and lesson descriptions are shown;
  the out-of-hearts panel is a real dialog; feedback is announced; a timed-out speed
  round records a deliberate miss instead of soft-locking.
- **Gap:** gap-magnitude chart gains an explicit 0–N axis and a top-8 cue, the ladder
  scrolls safely, and the queue table collapses columns on mobile instead of overflowing.
- **Requirements / Assessment / Profile / Mentor / Onboarding:** scoped table headers,
  wired `<label for>` targets, level rulers for target levels, and the onboarding wizard
  now uses the shared step indicator.

**Final tab pass**

- **Profile:** the sheet now distinguishes the draft from the saved plan. A header pill
  reads "Unsaved changes" / "Sheet up to date" from a normalised fingerprint of every
  field, the save card says whether edits are pending, counts include custom skills and
  certifications, and role match is labelled "from last saved plan" while the draft is
  dirty.
- **Assessment:** the simulator's pass line now sits at its true 70% position (it
  previously looked centred), is paired with a Pass/Below-line word, and explains the
  consequence of the current value before it is recorded. The latest result draws its
  assigned level as a ruler, and the history table carries a slim score rail beside the
  percentage while the verdict stays in words.
- **Catalogue:** view counts are labelled "in view", and active-goal detection ignores
  case and whitespace instead of requiring an exact string match.
- **Mentor:** the transcript is a proper live log (`role="log"`, additions only), so new
  replies are announced without re-reading the whole conversation.
- **Onboarding:** target company gains an "Other" path with a custom name (matching the
  profile form), and the review step notes that skills are refined later.
- **Roadmap:** the route indicator collapses to the vertical pattern below `md`, so six
  checkpoint labels are no longer crushed into a few pixels on phones.

**Verified:** `tsc` clean for these files (the in-progress Interview feature is
excluded), `vite build` succeeds, 184 backend tests pass (1 skipped), desktop 9-tab and
simulated 390px audits report zero page overflow, and the style probe finds no gradients
or shadows with 2–3px radii intact.

## Voice mock interviews

Added a voice-first interview tab that works in every browser because all speech
processing is server-side:

- **Speech to text:** `server/voice.py` decodes the uploaded clip with `ffmpeg` to
  16 kHz mono and runs `faster-whisper` locally (default `tiny.en`, override with
  `SKILLFORCE_WHISPER_MODEL`). Passing numpy avoids the PyAV/faster-whisper decoder
  incompatibility on newer `av` releases.
- **Text to speech:** Edge neural voices first (no key), with an `espeak-ng` fallback
  when offline, plus a small in-process cache keyed by voice and text.
- **Interview loop:** `server/interview.py` seeds questions deterministically from the
  role, grades answers on length, domain vocabulary, STAR structure, quantified evidence
  and filler words, and scales XP by score. Replays overwrite feedback but never pay XP
  twice; completing a session adds a bonus, a notification, and the "Interview Ready"
  badge. Sessions are stored in `AppState.interview_sessions` (capped at 20).
- **Frontend:** `components/voice.tsx` wraps `MediaRecorder` (with mime negotiation for
  WebM/MP4) and audio playback, and `tabs/InterviewTab.tsx` runs setup, record/transcribe,
  feedback, and completion phases with history and resume.

**Verified:** 184 backend tests pass (1 skipped Whisper round-trip, opt-in via
`SKILLFORCE_TEST_VOICE=1`), `tsc`/`vite build` clean, and the live API checked end to
end: start → answer (score + XP) → speak (Edge MP3) → transcribe (`tiny.en`) → sessions.
