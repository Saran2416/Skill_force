"""SkillForce REST API (FastAPI).

Serves the React app in ``frontend/`` and exposes a JSON API backed by the
existing project modules:

- ``storage.db``        — auth + AppState persistence (SQLite)
- ``server.events``     — event dispatch through the mentor orchestrator
- ``server.profile``    — profile form parsing helpers
- ``agents.*``          — quizzing, scoring, mentoring, radar data
- ``ui.dashboard.logic`` — pure dashboard read models

Session model: an opaque token stored in an HttpOnly cookie (``skillforce_``
prefix) and mirrored in an in-memory table. ``SKILLFORCE_AUTH_USER`` keeps
working as a stateless auto-auth bypass for automation.
"""

from __future__ import annotations

import asyncio
import copy
import os
import secrets
from pathlib import Path

from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from agents.assessor import generate_quiz, score_quiz, simulate_score
from agents.career_matcher import radar_data
from contracts.sample import SAMPLE_STATE
from contracts.schemas import (
    AppState,
    InterviewSession,
    Notification,
    Quiz,
    ScoreResult,
    Skill,
)
from data.loader import _company_records, _role_records
from storage.db import authenticate_user, create_user, load_state, save_state, user_exists
from ui.dashboard.logic import (
    advantages,
    disadvantages,
    known_languages,
    progress,
    required_skills_table,
)

from . import catalog, gamification, interview, learning, voice
from .events import dispatch_event
from .profile import (
    KNOWN_CERTS,
    KNOWN_SKILLS,
    parse_list_input,
    parse_skills_input,
    profile_complete,
)

COOKIE_NAME = "skillforce_session"
FIXTURE_MODE = os.environ.get("UI_FIXTURE", "1") == "1"

# Opaque session token -> username for this single-process server.
_sessions: dict[str, str] = {}
# Username -> latest explain_changes() output.
_explanations: dict[str, str] = {}


# ---------------------------------------------------------------------------
# Auth helpers
# ---------------------------------------------------------------------------


def _ensure_demo_user() -> None:
    if not user_exists("demo"):
        try:
            create_user("demo", "demo123")
        except Exception:
            pass


def _current_user(request: Request) -> str | None:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth.removeprefix("Bearer ").strip()
    if token and token in _sessions:
        return _sessions[token]

    # Optional auto-auth for testing/automation (auth UI remains available otherwise).
    auto_user = os.environ.get("SKILLFORCE_AUTH_USER", "").strip()
    if auto_user:
        if FIXTURE_MODE and auto_user == "demo":
            _ensure_demo_user()
        return auto_user
    return None


def _require_user(request: Request) -> str:
    user = _current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not signed in.")
    return user


def _start_session(response: Response, username: str) -> str:
    token = secrets.token_urlsafe(32)
    _sessions[token] = username
    _explanations.pop(username, None)
    response.set_cookie(
        COOKIE_NAME,
        token,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 30,
    )
    return token


def _sample_demo_state() -> AppState:
    """Return a fresh copy of the sample state for the fixture demo user."""
    state = copy.deepcopy(SAMPLE_STATE)
    if not (state.profile.name or "").strip():
        state.profile.name = "Demo User"
    return state


def _load_state(user_id: str) -> AppState:
    """Load persisted state; the fixture demo user starts from the sample state."""
    if FIXTURE_MODE and user_id == "demo":
        try:
            state = load_state(user_id)
        except ValueError:
            state = None
        if state is None or not state.profile.skills:
            state = _sample_demo_state()
            save_state(user_id, state)
        return state
    state = load_state(user_id)
    if not (state.profile.name or "").strip():
        state.profile.name = user_id
    return state


def _agent_error(state: AppState) -> str | None:
    """Surface the orchestrator's failure log entry, if the last action failed."""
    if state.log and state.log[-1].action == "agent_failed":
        return state.log[-1].reason
    return None


def _current_level(state: AppState, skill: str) -> int:
    target = skill.strip().casefold()
    for item in state.profile.skills:
        if item.name.strip().casefold() == target:
            return item.level
    return 0


# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------


class Credentials(BaseModel):
    username: str
    password: str


class SessionResponse(BaseModel):
    username: str
    fixture_mode: bool


class StateResponse(BaseModel):
    username: str
    fixture_mode: bool
    state: AppState
    latest_explanation: str
    profile_ready: bool


class SkillInput(BaseModel):
    name: str
    level: int = Field(default=3, ge=0, le=5)


class ProfileSaveRequest(BaseModel):
    name: str = ""
    selected_skills: list[SkillInput] = Field(default_factory=list)
    custom_skills_text: str = ""
    selected_certs: list[str] = Field(default_factory=list)
    custom_certs_text: str = ""
    projects_text: str = ""
    target_role: str = ""
    target_company: str | None = None


class MutationResponse(BaseModel):
    state: AppState
    latest_explanation: str
    error: str | None = None


class QuizGenerateRequest(BaseModel):
    skill: str


class QuizSubmitRequest(BaseModel):
    quiz: Quiz
    answers: list[int]


class QuizResponse(BaseModel):
    quiz: Quiz


class ScoreResponse(MutationResponse):
    result: ScoreResult


class SimulateRequest(BaseModel):
    skill: str
    percent: int = Field(ge=0, le=100)


class ChatRequest(BaseModel):
    message: str


class ChatResponse(MutationResponse):
    reply: str


class MetaResponse(BaseModel):
    roles: list[str]
    companies: list[str]
    known_skills: list[str]
    known_certs: list[str]
    fixture_mode: bool


class GoalRequest(BaseModel):
    target_role: str
    company: str | None = None


class GameResultItem(BaseModel):
    question_id: str
    answer: Any = None


class GameSubmitRequest(BaseModel):
    game_type: str = "lesson"
    skill: str = ""
    lesson_id: str | None = None
    results: list[GameResultItem] = Field(default_factory=list)


class GamificationResponse(BaseModel):
    gamification: dict
    notifications: list[Notification]


class GamificationMutationResponse(MutationResponse):
    bonus: dict = Field(default_factory=dict)


class GameSubmitResponse(MutationResponse):
    result: dict = Field(default_factory=dict)


class HeartsResponse(MutationResponse):
    hearts: int = 0
    regen_seconds: int | None = None


class InterviewStartRequest(BaseModel):
    role: str = ""
    question_count: int = Field(default=5, ge=1, le=10)
    voice: bool = True


class InterviewAnswerRequest(BaseModel):
    session_id: str
    question_index: int = Field(default=0, ge=0)
    answer: str = ""


class SpeakRequest(BaseModel):
    text: str = ""
    voice: str | None = None


class InterviewMutationResponse(MutationResponse):
    session: InterviewSession
    result: dict = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# App factory
# ---------------------------------------------------------------------------


def create_app() -> FastAPI:
    app = FastAPI(title="SkillForce API", version="1.0.0")

    # -- auth ---------------------------------------------------------------

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    @app.get("/api/auth/session")
    def session(request: Request) -> JSONResponse:
        user = _current_user(request)
        if not user:
            return JSONResponse({"username": None, "fixture_mode": FIXTURE_MODE})
        return JSONResponse({"username": user, "fixture_mode": FIXTURE_MODE})

    @app.post("/api/auth/login", response_model=SessionResponse)
    def login(body: Credentials, response: Response) -> SessionResponse:
        username = body.username.strip()
        if not username or not body.password:
            raise HTTPException(status_code=400, detail="Please enter both username and password.")
        if not authenticate_user(username, body.password):
            raise HTTPException(status_code=401, detail="Invalid username or password.")
        _start_session(response, username)
        return SessionResponse(username=username, fixture_mode=FIXTURE_MODE)

    @app.post("/api/auth/signup", response_model=SessionResponse)
    def signup(body: Credentials, response: Response) -> SessionResponse:
        username = body.username.strip()
        if not username:
            raise HTTPException(status_code=400, detail="Please choose a username.")
        if len(body.password) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters long.")
        try:
            create_user(username, body.password)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        _start_session(response, username)
        return SessionResponse(username=username, fixture_mode=FIXTURE_MODE)

    @app.post("/api/auth/demo", response_model=SessionResponse)
    def demo_login(response: Response) -> SessionResponse:
        if not FIXTURE_MODE:
            raise HTTPException(status_code=404, detail="Demo access is disabled.")
        _ensure_demo_user()
        # A fresh demo session always starts from the sample fixture state.
        save_state("demo", _sample_demo_state())
        _start_session(response, "demo")
        return SessionResponse(username="demo", fixture_mode=FIXTURE_MODE)

    @app.post("/api/auth/logout")
    def logout(request: Request, response: Response) -> None:
        token = request.cookies.get(COOKIE_NAME)
        if token:
            _sessions.pop(token, None)
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            _sessions.pop(auth.removeprefix("Bearer ").strip(), None)
        user = _current_user(request)
        if user:
            _explanations.pop(user, None)
        response.delete_cookie(COOKIE_NAME)

    # -- state & meta -------------------------------------------------------

    @app.get("/api/state", response_model=StateResponse)
    def get_state(user: str = Depends(_require_user)) -> StateResponse:
        state = _load_state(user)
        return StateResponse(
            username=user,
            fixture_mode=FIXTURE_MODE,
            state=state,
            latest_explanation=_explanations.get(user, ""),
            profile_ready=profile_complete(state),
        )

    @app.get("/api/meta", response_model=MetaResponse)
    def meta(user: str = Depends(_require_user)) -> MetaResponse:
        return MetaResponse(
            roles=[record["role"] for record in _role_records()],
            companies=[record["company"] for record in _company_records()],
            known_skills=KNOWN_SKILLS,
            known_certs=KNOWN_CERTS,
            fixture_mode=FIXTURE_MODE,
        )

    # -- profile ------------------------------------------------------------

    @app.post("/api/profile/save", response_model=MutationResponse)
    def save_profile(
        body: ProfileSaveRequest,
        user: str = Depends(_require_user),
    ) -> MutationResponse:
        state = _load_state(user)

        cleaned_name = body.name.strip()
        cleaned_target_role = (body.target_role or "").strip()
        final_company = (body.target_company or "").strip() or None

        selected_skill_objects = [
            Skill(name=skill.name, level=int(skill.level), source="user")
            for skill in body.selected_skills
        ]
        parsed_custom = parse_skills_input(
            body.custom_skills_text, existing_skills=state.profile.skills
        )
        merged_skills: list[Skill] = []
        seen_skills: set[str] = set()
        for skill in [*selected_skill_objects, *parsed_custom]:
            key = skill.name.strip().casefold()
            if not key or key in seen_skills:
                continue
            seen_skills.add(key)
            merged_skills.append(skill)

        merged_certs: list[str] = []
        seen_certs: set[str] = set()
        for cert in [*body.selected_certs, *parse_list_input(body.custom_certs_text)]:
            clean = str(cert).strip()
            key = clean.casefold()
            if not clean or key in seen_certs:
                continue
            seen_certs.add(key)
            merged_certs.append(clean)

        if not cleaned_name:
            raise HTTPException(status_code=400, detail="Please enter your full name.")
        if not cleaned_target_role:
            raise HTTPException(
                status_code=400,
                detail="Please select a target role to generate your personalized roadmap.",
            )
        # An empty skill list is valid: the agents build a roadmap from scratch
        # using all target-role requirements and their prerequisites.

        old_role = state.profile.target_role
        old_company = state.profile.target_company
        target_changed = cleaned_target_role != old_role or final_company != old_company

        updated = state.model_copy(deep=True)
        updated.profile.name = cleaned_name
        updated.profile.skills = merged_skills
        updated.profile.certs = merged_certs
        updated.profile.projects = parse_list_input(body.projects_text)
        updated.profile.target_role = cleaned_target_role
        updated.profile.target_company = final_company

        event = (
            {"type": "TARGET_CHANGED", "role": cleaned_target_role, "company": final_company}
            if target_changed
            else {"type": "PROFILE_SAVED"}
        )

        try:
            updated_state, explanation = dispatch_event(
                updated, event, user, previous_state=state
            )
        except Exception as exc:  # pragma: no cover - defensive
            raise HTTPException(status_code=500, detail=f"Failed to save profile: {exc}") from exc

        if target_changed and not (old_role or "").strip() and cleaned_target_role:
            gamification.add_xp(
                updated_state,
                gamification.XP_GOAL_SET,
                f"goal:{cleaned_target_role}",
            )
            gamification.add_notification(
                updated_state,
                "goal_update",
                "Career goal set",
                f"Your roadmap now targets {cleaned_target_role}.",
                action_url="roadmap",
            )
            save_state(user, updated_state)

        _explanations[user] = explanation
        return MutationResponse(
            state=updated_state,
            latest_explanation=explanation,
            error=_agent_error(updated_state),
        )

    # -- assessment ---------------------------------------------------------

    @app.post("/api/assessment/quiz/generate", response_model=QuizResponse)
    def quiz_generate(
        body: QuizGenerateRequest,
        user: str = Depends(_require_user),
    ) -> QuizResponse:
        state = _load_state(user)
        level = max(1, _current_level(state, body.skill))
        try:
            quiz = generate_quiz(body.skill, level)
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Failed to generate quiz: {exc}") from exc
        return QuizResponse(quiz=quiz)

    @app.post("/api/assessment/simulate", response_model=ScoreResponse)
    def simulate(
        body: SimulateRequest,
        user: str = Depends(_require_user),
    ) -> ScoreResponse:
        state = _load_state(user)
        level = _current_level(state, body.skill)
        try:
            result = simulate_score(body.skill, body.percent, level)
            updated_state, explanation = dispatch_event(
                state, {"type": "QUIZ_SUBMITTED", "result": result}, user
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Failed to simulate score: {exc}") from exc
        _explanations[user] = explanation
        return ScoreResponse(
            state=updated_state,
            latest_explanation=explanation,
            error=_agent_error(updated_state),
            result=result,
        )

    @app.post("/api/assessment/quiz/submit", response_model=ScoreResponse)
    def quiz_submit(
        body: QuizSubmitRequest,
        user: str = Depends(_require_user),
    ) -> ScoreResponse:
        state = _load_state(user)
        level = _current_level(state, body.quiz.skill)
        if len(body.answers) != len(body.quiz.questions):
            raise HTTPException(status_code=400, detail="Answer count does not match the quiz.")
        try:
            result = score_quiz(body.quiz, body.answers, level)
            updated_state, explanation = dispatch_event(
                state, {"type": "QUIZ_SUBMITTED", "result": result}, user
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Failed to submit quiz: {exc}") from exc

        correct = round(result.score_percent / 100 * len(body.quiz.questions))
        if correct > 0:
            gamification.add_xp(
                updated_state,
                correct * gamification.XP_CORRECT_ANSWER,
                f"assessment:{body.quiz.skill}",
            )
        gamification.add_notification(
            updated_state,
            "achievement",
            f"Assessment complete: {body.quiz.skill}",
            f"You scored {result.score_percent:.0f}% and reached level {result.new_level}.",
            action_url="assessment",
        )
        save_state(user, updated_state)
        _explanations[user] = explanation
        return ScoreResponse(
            state=updated_state,
            latest_explanation=explanation,
            error=_agent_error(updated_state),
            result=result,
        )

    # -- mentor -------------------------------------------------------------

    @app.post("/api/mentor/chat", response_model=ChatResponse)
    def chat(
        body: ChatRequest,
        user: str = Depends(_require_user),
    ) -> ChatResponse:
        state = _load_state(user)
        message = body.message.strip()
        if not message:
            raise HTTPException(status_code=400, detail="Please enter a message.")

        try:
            updated_state, explanation = dispatch_event(
                state, {"type": "CHAT", "message": message}, user
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Failed to communicate with mentor: {exc}") from exc

        if explanation != "No target, skill, readiness, or roadmap changes.":
            _explanations[user] = explanation

        latest = updated_state.log[-1] if updated_state.log else None
        if latest is not None and latest.action in {"chat_response", "chat_unavailable"}:
            reply = latest.reason
        else:
            reply = "The mentor could not provide a response. Check the activity log for details."

        error = None
        if latest is not None and latest.action == "chat_unavailable":
            error = latest.reason

        return ChatResponse(
            state=updated_state,
            latest_explanation=_explanations.get(user, ""),
            error=error,
            reply=reply,
        )

    # -- gamification -------------------------------------------------------

    @app.get("/api/gamification", response_model=GamificationResponse)
    def get_gamification(user: str = Depends(_require_user)) -> GamificationResponse:
        state = _load_state(user)
        summary = gamification.gamification_summary(state)
        save_state(user, state)
        notifications = sorted(
            state.notifications, key=lambda item: item.created_at, reverse=True
        )
        return GamificationResponse(gamification=summary, notifications=notifications)

    @app.post("/api/gamification/daily-login", response_model=GamificationMutationResponse)
    def daily_login(user: str = Depends(_require_user)) -> GamificationMutationResponse:
        state = _load_state(user)
        bonus = gamification.touch_streak(state)
        save_state(user, state)
        return GamificationMutationResponse(
            state=state,
            latest_explanation="",
            error=None,
            bonus=bonus,
        )

    @app.post("/api/gamification/regen-hearts", response_model=HeartsResponse)
    def regen_hearts(
        refill: bool = Query(default=False),
        user: str = Depends(_require_user),
    ) -> HeartsResponse:
        state = _load_state(user)
        gamification.regen_hearts(state, refill=refill)
        save_state(user, state)
        return HeartsResponse(
            state=state,
            latest_explanation="",
            error=None,
            hearts=state.gamification.hearts,
            regen_seconds=gamification.seconds_to_next_heart(state),
        )

    @app.get("/api/notifications", response_model=list[Notification])
    def list_notifications(user: str = Depends(_require_user)) -> list[Notification]:
        state = _load_state(user)
        return sorted(state.notifications, key=lambda item: item.created_at, reverse=True)

    @app.post(
        "/api/notifications/{notification_id}/read",
        response_model=MutationResponse,
    )
    def mark_notification_read(
        notification_id: str,
        user: str = Depends(_require_user),
    ) -> MutationResponse:
        state = _load_state(user)
        found = False
        for item in state.notifications:
            if item.id == notification_id:
                item.read = True
                found = True
                break
        if not found:
            raise HTTPException(status_code=404, detail="Notification not found.")
        save_state(user, state)
        return MutationResponse(state=state, latest_explanation="", error=None)

    @app.post("/api/notifications/read-all", response_model=MutationResponse)
    def mark_all_notifications_read(
        user: str = Depends(_require_user),
    ) -> MutationResponse:
        state = _load_state(user)
        for item in state.notifications:
            item.read = True
        save_state(user, state)
        return MutationResponse(state=state, latest_explanation="", error=None)

    # -- catalog ------------------------------------------------------------

    @app.get("/api/catalog", response_model=catalog.CatalogResponse)
    def get_catalog(
        q: str | None = Query(default=None),
        category: str | None = Query(default=None),
        type: str | None = Query(default=None),
        user: str = Depends(_require_user),
    ) -> catalog.CatalogResponse:
        return catalog.search_catalog(q=q, category=category, type=type)

    @app.post("/api/profile/goal", response_model=MutationResponse)
    def set_goal(
        body: GoalRequest,
        user: str = Depends(_require_user),
    ) -> MutationResponse:
        state = _load_state(user)
        role = (body.target_role or "").strip()
        if not role:
            raise HTTPException(status_code=400, detail="Please choose a target role.")
        company = (body.company or "").strip() or None

        updated = state.model_copy(deep=True)
        if not (updated.profile.name or "").strip():
            updated.profile.name = user
        old_role = (state.profile.target_role or "").strip()
        updated.profile.target_role = role
        updated.profile.target_company = company

        try:
            updated_state, explanation = dispatch_event(
                updated,
                {"type": "TARGET_CHANGED", "role": role, "company": company},
                user,
                previous_state=state,
            )
        except Exception as exc:  # pragma: no cover - defensive
            raise HTTPException(status_code=500, detail=f"Failed to set goal: {exc}") from exc

        if not old_role:
            gamification.add_xp(
                updated_state,
                gamification.XP_GOAL_SET,
                f"goal:{role}",
            )
        gamification.add_notification(
            updated_state,
            "goal_update",
            "Goal updated",
            f"Your target is now {role}{f' at {company}' if company else ''}.",
            action_url="roadmap",
        )
        save_state(user, updated_state)
        _explanations[user] = explanation
        return MutationResponse(
            state=updated_state,
            latest_explanation=explanation,
            error=_agent_error(updated_state),
        )

    # -- learning -----------------------------------------------------------

    @app.get("/api/lessons", response_model=list[learning.LessonSummary])
    def list_lessons(user: str = Depends(_require_user)) -> list[learning.LessonSummary]:
        return learning.lesson_summaries()

    @app.get("/api/lessons/next", response_model=learning.Recommendation)
    def next_lesson(
        skill: str | None = Query(default=None),
        user: str = Depends(_require_user),
    ) -> learning.Recommendation:
        state = _load_state(user)
        return learning.recommend_next(state, skill)

    @app.get("/api/lessons/{lesson_id}", response_model=learning.Lesson)
    def lesson_detail(
        lesson_id: str,
        user: str = Depends(_require_user),
    ) -> learning.Lesson:
        lesson = learning.get_lesson(lesson_id)
        if lesson is None:
            raise HTTPException(status_code=404, detail="Lesson not found.")
        return lesson

    @app.post("/api/games/submit", response_model=GameSubmitResponse)
    def submit_game(
        body: GameSubmitRequest,
        user: str = Depends(_require_user),
    ) -> GameSubmitResponse:
        state = _load_state(user)
        lesson = learning.get_lesson(body.lesson_id) if body.lesson_id else None
        if lesson is None and body.skill:
            lesson = learning.lesson_for_skill(body.skill, _current_level(state, body.skill))
        if lesson is None:
            raise HTTPException(status_code=404, detail="No matching lesson found.")

        results = [
            {"question_id": item.question_id, "answer": item.answer}
            for item in body.results
        ]
        try:
            result = learning.submit_lesson_result(state, lesson, results)
        except Exception as exc:  # pragma: no cover - defensive
            raise HTTPException(status_code=500, detail=f"Failed to grade lesson: {exc}") from exc
        save_state(user, state)
        return GameSubmitResponse(
            state=state,
            latest_explanation="",
            error=None,
            result=result,
        )

    # -- mock interviews (voice + text) -------------------------------------

    @app.get("/api/interview/voice")
    def interview_voice(user: str = Depends(_require_user)) -> dict:
        return voice.capabilities()

    @app.get("/api/interview/sessions", response_model=list[InterviewSession])
    def interview_sessions(user: str = Depends(_require_user)) -> list[InterviewSession]:
        return interview.list_sessions(_load_state(user))

    @app.post("/api/interview/start", response_model=InterviewMutationResponse)
    def interview_start(
        body: InterviewStartRequest,
        user: str = Depends(_require_user),
    ) -> InterviewMutationResponse:
        state = _load_state(user)
        session = interview.start_session(
            state,
            role=body.role or state.profile.target_role,
            question_count=body.question_count,
            voice=body.voice,
        )
        save_state(user, state)
        return InterviewMutationResponse(
            state=state,
            latest_explanation="",
            error=None,
            session=session,
            result={},
        )

    @app.post("/api/interview/answer", response_model=InterviewMutationResponse)
    def interview_answer(
        body: InterviewAnswerRequest,
        user: str = Depends(_require_user),
    ) -> InterviewMutationResponse:
        state = _load_state(user)
        try:
            session, result = interview.submit_answer(
                state, body.session_id, body.question_index, body.answer
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail="Interview session not found.") from exc
        except IndexError as exc:
            raise HTTPException(status_code=400, detail="Question is not part of this session.") from exc
        save_state(user, state)
        return InterviewMutationResponse(
            state=state,
            latest_explanation="",
            error=None,
            session=session,
            result=result,
        )

    @app.post("/api/interview/transcribe")
    async def interview_transcribe(
        request: Request,
        language: str = Query(default="en"),
        user: str = Depends(_require_user),
    ) -> dict:
        audio = await request.body()
        if len(audio) < 1200:
            raise HTTPException(
                status_code=400,
                detail="That recording was too short — hold the mic a little longer.",
            )
        try:
            return await asyncio.to_thread(voice.transcribe, audio, language)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:  # pragma: no cover - model/dependency failure
            raise HTTPException(
                status_code=503,
                detail="Speech recognition is unavailable on this server. You can still type your answer.",
            ) from exc

    @app.post("/api/interview/speak")
    async def interview_speak(
        body: SpeakRequest,
        user: str = Depends(_require_user),
    ) -> Response:
        if not body.text.strip():
            raise HTTPException(status_code=400, detail="Nothing to speak.")
        try:
            audio, mime, provider = await voice.synthesize(body.text, body.voice)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:  # pragma: no cover - engine failure
            raise HTTPException(
                status_code=503,
                detail="Voice playback is unavailable on this server.",
            ) from exc
        return Response(
            content=audio,
            media_type=mime,
            headers={
                "Cache-Control": "private, max-age=3600",
                "X-Voice-Provider": provider,
            },
        )

    # -- read models --------------------------------------------------------

    @app.get("/api/dashboard")
    def get_dashboard(user: str = Depends(_require_user)) -> dict:
        state = _load_state(user)
        return {
            "known_languages": [
                {"name": s.name, "level": s.level} for s in known_languages(state.profile)
            ],
            "required_skills": required_skills_table(state),
            "advantages": advantages(state),
            "disadvantages": disadvantages(state),
            "progress": progress(state),
        }

    @app.get("/api/gap/radar")
    def get_gap_radar(user: str = Depends(_require_user)) -> dict:
        state = _load_state(user)
        if state.gap is None:
            return {"labels": [], "current": [], "required": []}
        return radar_data(state.gap, state.requirements, state.profile.skills)

    # -- static frontend ----------------------------------------------------

    dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"
    if dist.is_dir():
        assets = dist / "assets"
        if assets.is_dir():
            app.mount("/assets", StaticFiles(directory=assets), name="assets")

        index_file = dist / "index.html"

        @app.get("/{full_path:path}", include_in_schema=False)
        def spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not found.")
            candidate = dist / full_path
            if full_path and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(index_file)

    return app


app = create_app()


def main() -> None:  # pragma: no cover - CLI entrypoint
    import uvicorn

    uvicorn.run("server.app:app", host="0.0.0.0", port=int(os.environ.get("PORT", "8000")))


if __name__ == "__main__":  # pragma: no cover
    main()
