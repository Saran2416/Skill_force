from __future__ import annotations

import secrets
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field


class Skill(BaseModel):
    """A user skill with a proficiency level and origin."""

    name: str
    level: int = Field(ge=0, le=5)
    source: Literal["user", "assessment", "inferred"]


class UserProfile(BaseModel):
    """Basic profile data for a learner and their target role."""

    name: str
    skills: list[Skill] = Field(default_factory=list)
    certs: list[str] = Field(default_factory=list)
    projects: list[str] = Field(default_factory=list)
    target_role: str = ""
    target_company: str | None = None


class RoleRequirement(BaseModel):
    """A role requirement describing a target skill and its priority."""

    skill: str
    level_required: int = Field(ge=1, le=5)
    priority: Literal["must", "good", "bonus"]
    note: str = ""


class RoleRequirements(BaseModel):
    """A curated or AI-estimated job requirement summary."""

    role: str
    company: str | None
    requirements: list[RoleRequirement]
    tools: list[str] = Field(default_factory=list)
    certs: list[str] = Field(default_factory=list)
    interview_process: list[str] = Field(default_factory=list)
    confidence: Literal["curated", "ai_estimated"]
    disclaimer: str = ""


class Recommendation(BaseModel):
    """A recommended action to close a gap or improve readiness."""

    title: str
    type: Literal["project", "cert", "interview_prep", "open_source", "networking"]
    why: str
    effort_hours: int


class GapItem(BaseModel):
    """A mismatch between current and required skill level."""

    skill: str
    current: int
    required: int
    gap: int
    priority: Literal["must", "good", "bonus"]


class GapReport(BaseModel):
    """A summary of a learner's readiness against a target role."""

    match_percent: float
    gaps: list[GapItem] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)


class Resource(BaseModel):
    """An educational resource for a skill or roadmap step."""

    title: str
    url: str


class RoadmapStep(BaseModel):
    """A concrete step toward a target skill level."""

    order: int
    skill: str
    target_level: int = Field(ge=0, le=5)
    resources: list[Resource] = Field(default_factory=list)
    mini_project: str = ""
    practice_tasks: list[str] = Field(default_factory=list)
    status: Literal["todo", "doing", "done", "revision"] = "todo"


class Roadmap(BaseModel):
    """The planned training roadmap for the learner."""

    steps: list[RoadmapStep] = Field(default_factory=list)
    est_hours: int = 0


class QuizQuestion(BaseModel):
    """A single multiple-choice question for a skill assessment."""

    id: str
    q: str
    options: list[str] = Field(min_length=4, max_length=4)
    answer_index: int = Field(ge=0, le=3)
    explanation: str


class Quiz(BaseModel):
    """A skill quiz with multiple questions and answers."""

    skill: str
    questions: list[QuizQuestion]


class ScoreResult(BaseModel):
    """The outcome of a skill score or simulated assessment."""

    skill: str
    score_percent: float = Field(ge=0, le=100)
    new_level: int = Field(ge=0, le=5)
    weak: bool


League = Literal["bronze", "silver", "gold", "platinum", "diamond"]
NotificationType = Literal[
    "achievement",
    "streak_warning",
    "heart_regen",
    "badge_earned",
    "goal_update",
    "system",
    "reminder",
    "xp_gain",
]


class LogEntry(BaseModel):
    """An audit log entry tracking agent actions."""

    agent: str
    action: str
    reason: str
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class Notification(BaseModel):
    """An in-app notification for the learner."""

    id: str = Field(default_factory=lambda: secrets.token_hex(8))
    type: NotificationType = "system"
    title: str
    message: str
    read: bool = False
    action_url: str | None = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class Gamification(BaseModel):
    """Learner progression state: XP, streaks, hearts, leagues and badges."""

    xp: int = Field(default=0, ge=0)
    streak: int = Field(default=0, ge=0)
    hearts: int = Field(default=5, ge=0, le=5)
    league: League = "bronze"
    last_login_date: str | None = None
    daily_goal_target: int = Field(default=5, ge=1)
    daily_goal_progress: int = Field(default=0, ge=0)
    daily_goal_date: str | None = None
    badges: list[str] = Field(default_factory=list)
    completed_lessons: list[str] = Field(default_factory=list)
    hearts_updated_at: str | None = None


class InterviewQuestion(BaseModel):
    """A single mock-interview prompt."""

    id: int
    question: str
    focus: str = "General"
    category: Literal["behavioral", "technical", "situational", "general"] = "general"
    hint: str = ""
    keywords: list[str] = Field(default_factory=list)


class InterviewAnswer(BaseModel):
    """A learner's answer plus deterministic feedback."""

    question_id: int
    answer: str = ""
    score: int = Field(default=0, ge=0, le=100)
    word_count: int = Field(default=0, ge=0)
    strengths: list[str] = Field(default_factory=list)
    improvements: list[str] = Field(default_factory=list)
    feedback: str = ""
    answered_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class InterviewSession(BaseModel):
    """One mock-interview run, kept for history and XP accounting."""

    id: str = Field(default_factory=lambda: secrets.token_hex(8))
    role: str = ""
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    questions: list[InterviewQuestion] = Field(default_factory=list)
    answers: list[InterviewAnswer] = Field(default_factory=list)
    overall_score: int = Field(default=0, ge=0, le=100)
    xp_earned: int = Field(default=0, ge=0)
    voice: bool = True
    completed: bool = False


class AppState(BaseModel):
    """Global app state for the learner experience."""

    profile: UserProfile
    requirements: RoleRequirements | None = None
    gap: GapReport | None = None
    roadmap: Roadmap | None = None
    recommendations: list[Recommendation] = Field(default_factory=list)
    scores: list[ScoreResult] = Field(default_factory=list)
    log: list[LogEntry] = Field(default_factory=list)
    gamification: Gamification = Field(default_factory=Gamification)
    notifications: list[Notification] = Field(default_factory=list)
    interview_sessions: list[InterviewSession] = Field(default_factory=list)

    def add_log(self, agent: str, action: str, reason: str) -> None:
        self.log.append(LogEntry(agent=agent, action=action, reason=reason))
