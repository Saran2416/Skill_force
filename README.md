# SkillForce

SkillForce is a React + FastAPI learning and career-planning application. It compares a learner profile with a target role, recommends next steps, and adjusts the roadmap after assessments.

## Project Overview & Problem Solved

Career planning usually means juggling job descriptions, scattered learning resources, and manual progress tracking. SkillForce turns a learner profile into a concrete plan: it derives role requirements, measures skill gaps, builds an ordered roadmap, and updates that plan when assessments change the learner's level.

The frontend is a Vite + React + Tailwind app in `frontend/`; the backend is a FastAPI REST API in `server/` that reuses the agent, data, and storage modules.

## Key Features

- Account-based profiles with optional skills; an empty skill list still produces a from-scratch roadmap.
- Curated and AI-estimated role requirements with confidence labelling.
- Skill-gap analysis with priority-weighted readiness scoring and interactive current-vs-required comparisons.
- Readiness dashboard, requirement matrix, current-vs-required gap ladder, checkpoint ledger, and focused quiz/simulation UI in a warm editorial "career ledger" theme with hand-built, labelled chart primitives.
- Assessments that update skill levels, flag revision steps, and log agent activity.
- Gamified learning loop: XP and levels, daily streaks, hearts, leagues, badges, notifications, and a daily goal.
- Guided lessons that mix multiple-choice, fill-in-the-blank, pair matching, and step-ordering mini-games.
- Career and skill catalogue with search plus one-click goal switching.
- Voice mock interviews: record answers in any browser (server-side Whisper speech-to-text), hear questions and feedback spoken back (Edge neural voices with an offline `espeak-ng` fallback), then get deterministic scoring, XP and a saved session history.
- Three-step onboarding wizard for new learners.
- Mentor chat with contextual explanations of system changes.
- SQLite persistence, offline mock mode by default, and optional live LLM providers.

## Tech Stack Used

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, custom SVG chart primitives.
- **Backend:** Python, FastAPI, Pydantic, Uvicorn.
- **Data:** SQLite via `storage/db.py`, curated role/company data in `data/`.
- **AI:** `contracts/llm.py` adapter for Anthropic Claude or OpenAI, with a deterministic offline mock.
- **Speech:** `faster-whisper` for on-device transcription and Edge TTS (with `espeak-ng`) for narration, both behind `/api/interview/*` so voice works in every browser.
- **Testing:** pytest and `npm run build` (TypeScript + Vite).

## How to Run the Project

```bash
python3 -m venv .venv && source .venv/bin/activate
python -m pip install -r requirements.txt
cd frontend && npm install && cd ..

# terminal 1 — API server (offline mock mode, demo mode)
USE_MOCK_LLM=1 UI_FIXTURE=1 python -m uvicorn server.app:app --port 8000

# terminal 2 — frontend dev server
cd frontend && npm run dev
```

Open <http://localhost:5173> and click **Continue with demo account**. Windows setup, production mode, and API details are documented below.

### Voice interview prerequisites

Voice works after `pip install -r requirements.txt`, with no API key:

- `faster-whisper` downloads a small English model (`tiny.en`, about 75 MB) on the first transcription and caches it under `~/.cache/huggingface`.
- `ffmpeg` must be on the server's `PATH`; it decodes the browser's WebM (Chrome/Firefox) and MP4 (Safari) recordings.
- Narration uses Edge neural voices when the network allows and falls back to the local `espeak-ng` binary offline.
- Set `SKILLFORCE_WHISPER_MODEL` (for example `base.en` or `small.en`) for more accurate transcription.
- If speech is unavailable, the interview still works with the editable text box.

## AI Tools Used & Their Contribution

SkillForce uses one LLM adapter (`contracts/llm.py`). It defaults to a deterministic offline mock, so no API key is needed; setting `USE_MOCK_LLM=0` enables Anthropic Claude or OpenAI. Agents use it to:

- infer and normalise learner skills and proficiency signals (`agents/skill_analyst/`);
- generate company-specific role requirements, tools, and certifications (`agents/company_intel/`);
- create mini-projects and practice tasks for each roadmap checkpoint (`agents/planner/`);
- generate and validate multiple-choice quizzes (`agents/assessor/`);
- produce contextual mentor replies and roadmap explanations (`agents/mentor/`).

## Demo Link

No public demo URL is published. Use **Continue with demo account** after starting the app locally, or deploy your own instance with the Vercel instructions below.

## Requirements

- Python 3.10 or later
- Node.js 18 or later
- An LLM API key is optional — mock mode works offline

## Set up the environment

### Windows PowerShell

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cd frontend
npm install
cd ..
```

### macOS or Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cd frontend && npm install && cd ..
```

## Run the application

### Development (two processes)

Terminal 1 — API server:

```bash
export USE_MOCK_LLM=1
export UI_FIXTURE=0
python -m uvicorn server.app:app --reload --port 8000
```

Windows PowerShell:

```powershell
$env:USE_MOCK_LLM = "1"
$env:UI_FIXTURE = "0"
python -m uvicorn server.app:app --reload --port 8000
```

Terminal 2 — frontend dev server (proxies `/api` to port 8000):

```bash
cd frontend
npm run dev
```

Open <http://localhost:5173>.

### Production (single process)

```bash
cd frontend && npm run build && cd ..
python -m uvicorn server.app:app --port 8000
```

Open <http://localhost:8000>. FastAPI serves `frontend/dist` with SPA fallback, so no second process is needed. Offline mock mode is the default; no API keys are required unless you explicitly set `USE_MOCK_LLM=0`.

### Application workflow

1. **Sign in or create an account** on the authentication screen.
2. **Complete onboarding** (name and career goal). Skills, certifications, and projects are optional and can be added later in the Profile tab; leaving skills empty builds the roadmap from scratch.
3. **Build the plan** to generate a personalized roadmap, including role requirements, skill-gap analysis, recommendations, and next learning steps.
4. **Learn and practise** in the Learn tab, where daily check-ins, lessons, mini-games, XP, hearts, streaks, leagues, and badges track progress.
5. Continue using the app to track progress, take assessments, and adapt the roadmap.

### Modes

- **Authenticated mode (`UI_FIXTURE=0`, recommended):** account-based access with persisted user profiles and progress in SQLite.
- **Demo mode (`UI_FIXTURE=1`):** authentication is still required, but the sign-in screen includes **"Continue with demo account"** for quick access to a preloaded sample profile.

### API

The React app talks to a JSON API under `/api` (interactive docs at `/docs` when the server runs):

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Service health check |
| GET | `/api/auth/session` | Current session (username or null) |
| POST | `/api/auth/login` `/signup` `/demo` | Authentication (session cookie) |
| POST | `/api/auth/logout` | Clear the session |
| GET | `/api/state` | Full `AppState` + latest explanation |
| GET | `/api/meta` | Role/company/skill/cert dictionaries for the Profile form |
| POST | `/api/profile/save` | Save the profile and (re)generate requirements, gap, and roadmap |
| POST | `/api/profile/goal` | Set just the career goal and rebuild the plan |
| POST | `/api/assessment/quiz/generate` | Generate a 5-question quiz for a skill |
| POST | `/api/assessment/quiz/submit` | Score a quiz and record the result |
| POST | `/api/assessment/simulate` | Record a simulated score |
| GET | `/api/gamification` | XP, level, league, streak, hearts, badges, and notifications |
| POST | `/api/gamification/daily-login` | Record the daily check-in and extend the streak |
| POST | `/api/gamification/regen-hearts` | Sync heart regeneration (`?refill=true` for a full refill) |
| GET | `/api/notifications` | List notifications |
| POST | `/api/notifications/{id}/read` `/read-all` | Mark one or all notifications as read |
| GET | `/api/catalog` | Search careers and skills (`q`, `category`, `type` filters) |
| GET | `/api/lessons` `/api/lessons/next` `/api/lessons/{id}` | Lesson catalogue, recommendation, and detail |
| POST | `/api/games/submit` | Grade a lesson attempt and award XP/hearts |
| GET | `/api/interview/voice` | Speech capabilities (STT/TTS availability, voices, limits) |
| GET | `/api/interview/sessions` | Saved mock-interview sessions with scores and XP |
| POST | `/api/interview/start` | Start a role-seeded mock interview |
| POST | `/api/interview/answer` | Grade one answer, award XP, and return feedback |
| POST | `/api/interview/speak` | Text-to-speech: returns an audio clip for narration |
| POST | `/api/interview/transcribe` | Speech-to-text: accepts a recorded clip as the raw request body |
| POST | `/api/mentor/chat` | Mentor chat turn (returns the reply) |
| GET | `/api/dashboard` | Dashboard read model (pure logic) |
| GET | `/api/gap/radar` | Radar chart data (current vs. required) |

### Data storage

- Default database path: `storage/skillforce.db`
- Override with `SKILLFORCE_DB_PATH`
- Accounts, profile data, and app state are stored in SQLite.

## Configure a live LLM (optional)

Mock mode is used by default. To call a live provider instead, set `USE_MOCK_LLM=0` and configure:

- `LLM_PROVIDER`: `anthropic` or `openai`
- `LLM_MODEL`: a model name supported by the selected provider
- `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`: the API key for that provider

```bash
export USE_MOCK_LLM=0
export LLM_PROVIDER=anthropic
export LLM_MODEL="<model-name>"
export ANTHROPIC_API_KEY="<your-api-key>"
python -m uvicorn server.app:app --port 8000
```

Do not commit API keys. `.env.example` lists the supported variables; the application reads them from the process environment. Tests use offline mock/fixture mode by default.

## Deploy on Vercel

`Dockerfile.vercel` builds the React frontend with Node, then runs the FastAPI server with uvicorn on the port provided by Vercel. The container uses mock LLM responses and sample learner data, so no API keys are needed for the demo.

```bash
npx vercel@65.14.0 login
npx vercel@65.14.0 link
npx vercel@65.14.0 --prod
```

The SQLite database is placed under `/tmp` and is ephemeral; use an external database if learner data must persist across container restarts or instances.

## Run the tests

```bash
USE_MOCK_LLM=1 python -m pytest -q
```

Frontend type-check and build:

```bash
cd frontend && npm run build
```

## Project layout

| Path | Purpose |
| --- | --- |
| `frontend/` | React + Vite + Tailwind application |
| `server/` | FastAPI REST API, session handling, and profile form helpers |
| `agents/` | Skill analysis, company intelligence, career matching, planning, assessment, and mentoring |
| `contracts/` | Shared schemas, sample state, and LLM adapter |
| `data/` | Curated roles, companies, learning resources, and lesson content |
| `storage/` | SQLite persistence |
| `ui/dashboard/` | Pure dashboard read models |
| `tests/` | Shared contract tests |

## Agent ownership

| Path | Owner |
| --- | --- |
| `data/`, `storage/` | Agent 1 |
| `agents/skill_analyst/` | Agent 2 |
| `agents/company_intel/` | Agent 3 |
| `agents/career_matcher/` | Agent 4 |
| `agents/planner/` | Agent 5 |
| `agents/assessor/` | Agent 6 |
| `agents/mentor/` | Agent 7 |
| `frontend/` and `server/` | Agent 8 |
| `ui/dashboard/` | Agent 9 |
| `NOTES.md` | All agents |
| Shared paths (`contracts/`, `requirements.txt`, `scripts/`) | Lead (fallback owner) |

When contributing, stay within your owned paths, add tests alongside your component, and do not rename public functions. Coordinate shared-file changes with the project lead and document them in `NOTES.md`. Push only your own branch; do not push `main` or force-push.
