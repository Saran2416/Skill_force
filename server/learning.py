"""Lesson catalogue, grading, and next-lesson recommendation.

Lessons live in ``data/lessons.json`` and cover the core skills used by the
curated roles. Grading is deterministic and offline; XP and hearts are applied
through :mod:`server.gamification`.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, Field

from server import gamification

_DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "lessons.json"

_PRIORITY_ORDER = {"must": 0, "good": 1, "bonus": 2}


class MatchPair(BaseModel):
    left: str
    right: str


class LessonQuestion(BaseModel):
    id: str
    type: Literal[
        "multiple_choice",
        "fill_blank",
        "match_pairs",
        "order_steps",
        "speed_round",
    ]
    prompt: str
    options: list[str] = Field(default_factory=list)
    correct_answer: str | list[str] | dict[str, str] | None = None
    explanation: str = ""
    hint: str = ""
    pairs: list[MatchPair] = Field(default_factory=list)
    steps: list[str] = Field(default_factory=list)
    before: str = ""
    after: str = ""


class Lesson(BaseModel):
    id: str
    skill: str
    title: str
    description: str = ""
    difficulty: int = Field(default=1, ge=1, le=5)
    estimated_minutes: int = 15
    xp_reward: int = 60
    content: str = ""
    questions: list[LessonQuestion] = Field(default_factory=list)


class LessonSummary(BaseModel):
    id: str
    skill: str
    title: str
    description: str = ""
    difficulty: int
    estimated_minutes: int
    xp_reward: int
    question_count: int


class Recommendation(BaseModel):
    lesson: Lesson | None = None
    recommended_skills: list[str] = Field(default_factory=list)
    reasoning: str = ""


# ---------------------------------------------------------------------------
# Catalogue loading
# ---------------------------------------------------------------------------


@lru_cache(maxsize=1)
def _load_lessons() -> tuple[Lesson, ...]:
    try:
        payload = json.loads(_DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:  # pragma: no cover - data guard
        raise RuntimeError(f"Unable to load lessons from {_DATA_FILE}: {exc}") from exc

    lessons: list[Lesson] = []
    for record in payload.get("lessons", []):
        if not isinstance(record, dict):
            continue
        try:
            lesson = Lesson.model_validate(record)
        except Exception:  # pragma: no cover - skip malformed rows
            continue
        if lesson.questions:
            lessons.append(lesson)
    return tuple(lessons)


def all_lessons() -> list[Lesson]:
    return list(_load_lessons())


def lesson_summaries() -> list[LessonSummary]:
    return [
        LessonSummary(
            id=lesson.id,
            skill=lesson.skill,
            title=lesson.title,
            description=lesson.description,
            difficulty=lesson.difficulty,
            estimated_minutes=lesson.estimated_minutes,
            xp_reward=lesson.xp_reward,
            question_count=len(lesson.questions),
        )
        for lesson in _load_lessons()
    ]


def get_lesson(lesson_id: str) -> Lesson | None:
    target = str(lesson_id or "").strip().casefold()
    for lesson in _load_lessons():
        if lesson.id.casefold() == target:
            return lesson
    return None


def lesson_for_skill(skill: str, level: int | None = None) -> Lesson | None:
    """Return the best lesson for a skill, preferring one near the learner level."""

    target = str(skill or "").strip().casefold()
    if not target:
        return None
    matches = [lesson for lesson in _load_lessons() if lesson.skill.casefold() == target]
    if not matches:
        # Allow prefix matches such as "node" -> "Node.js".
        matches = [
            lesson
            for lesson in _load_lessons()
            if target in lesson.skill.casefold() or lesson.skill.casefold() in target
        ]
    if not matches:
        return None
    if level is not None:
        safe_level = max(1, min(5, int(level)))
        matches.sort(key=lambda item: (abs(item.difficulty - safe_level), item.difficulty))
    else:
        matches.sort(key=lambda item: item.difficulty)
    return matches[0]


def _skill_level(state: Any, skill: str) -> int:
    target = str(skill or "").strip().casefold()
    levels = [
        item.level
        for item in getattr(getattr(state, "profile", None), "skills", []) or []
        if item.name.strip().casefold() == target
    ]
    return max(levels) if levels else 0


# ---------------------------------------------------------------------------
# Recommendation
# ---------------------------------------------------------------------------


def _candidate_skills(state: Any) -> list[str]:
    """Rank skills worth learning next: gaps, then roadmap, then weak skills."""

    ranked: list[str] = []
    seen: set[str] = set()

    def push(name: str) -> None:
        key = str(name or "").strip().casefold()
        if key and key not in seen:
            seen.add(key)
            ranked.append(str(name).strip())

    gap = getattr(state, "gap", None)
    if gap is not None:
        for item in sorted(
            gap.gaps,
            key=lambda g: (_PRIORITY_ORDER.get(g.priority, 3), -g.gap),
        ):
            if item.gap > 0:
                push(item.skill)

    roadmap = getattr(state, "roadmap", None)
    if roadmap is not None:
        for step in sorted(roadmap.steps, key=lambda s: s.order):
            if step.status != "done":
                push(step.skill)

    profile = getattr(state, "profile", None)
    skills = list(getattr(profile, "skills", []) or [])
    for skill in sorted(skills, key=lambda s: s.level):
        push(skill.name)

    if not ranked:
        push("Python")
    return ranked


def recommend_next(state: Any, skill_hint: str | None = None) -> Recommendation:
    hint = (skill_hint or "").strip()
    if hint:
        lesson = lesson_for_skill(hint, _skill_level(state, hint))
        if lesson is not None:
            return Recommendation(
                lesson=lesson,
                recommended_skills=_alternatives(exclude=lesson.skill),
                reasoning=f"Requested lesson for {lesson.skill}.",
            )

    candidates = _candidate_skills(state)
    for skill in candidates:
        lesson = lesson_for_skill(skill, _skill_level(state, skill))
        if lesson is not None:
            if hint:
                reasoning = f"No lesson for {hint} yet, so here is {lesson.skill} instead."
            else:
                reasoning = f"Recommended next: {lesson.skill}."
            return Recommendation(
                lesson=lesson,
                recommended_skills=_alternatives(exclude=lesson.skill),
                reasoning=reasoning,
            )

    lessons = _load_lessons()
    if lessons:
        first = lessons[0]
        return Recommendation(
            lesson=first,
            recommended_skills=_alternatives(exclude=first.skill),
            reasoning="Start with the fundamentals.",
        )
    return Recommendation(
        lesson=None,
        recommended_skills=[],
        reasoning="No lessons are available yet.",
    )


def _alternatives(exclude: str) -> list[str]:
    target = exclude.casefold()
    skills: list[str] = []
    for lesson in _load_lessons():
        if lesson.skill.casefold() != target and lesson.skill not in skills:
            skills.append(lesson.skill)
    return skills


# ---------------------------------------------------------------------------
# Grading
# ---------------------------------------------------------------------------


def _normalize_text(value: Any) -> str:
    text = str(value if value is not None else "").strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in {"'", '"'}:
        text = text[1:-1]
    return " ".join(text.split()).casefold()


def _expected_pairs(question: LessonQuestion) -> dict[str, str]:
    if isinstance(question.correct_answer, dict):
        return {str(k): str(v) for k, v in question.correct_answer.items()}
    return {pair.left: pair.right for pair in question.pairs}


def _expected_order(question: LessonQuestion) -> list[str]:
    if isinstance(question.correct_answer, list):
        return [str(item) for item in question.correct_answer]
    return list(question.steps)


def answer_is_correct(question: LessonQuestion, answer: Any) -> bool:
    if question.type in {"multiple_choice", "fill_blank", "speed_round"}:
        return _normalize_text(answer) == _normalize_text(question.correct_answer)

    if question.type == "match_pairs":
        if not isinstance(answer, dict):
            return False
        expected = _expected_pairs(question)
        if len(answer) != len(expected):
            return False
        normalized = {
            _normalize_text(key): _normalize_text(value) for key, value in answer.items()
        }
        return all(
            normalized.get(_normalize_text(left)) == _normalize_text(right)
            for left, right in expected.items()
        )

    if question.type == "order_steps":
        if not isinstance(answer, list):
            return False
        expected = _expected_order(question)
        if len(answer) != len(expected):
            return False
        return all(
            _normalize_text(given) == _normalize_text(want)
            for given, want in zip(answer, expected)
        )

    return False


def grade_lesson(lesson: Lesson, results: list[dict[str, Any]]) -> dict[str, Any]:
    """Grade submitted answers for a lesson.

    ``results`` is a list of ``{"question_id": str, "answer": Any}`` records.
    Unanswered questions count as incorrect. Returns per-question detail plus
    aggregate counts and an XP breakdown.
    """

    submitted: dict[str, Any] = {}
    for result in results or []:
        if not isinstance(result, dict):
            continue
        qid = str(result.get("question_id", "")).strip()
        if qid:
            submitted[qid] = result.get("answer")

    details: list[dict[str, Any]] = []
    correct_count = 0
    wrong_count = 0
    streak = 0
    max_streak = 0
    base_xp = 0

    for question in lesson.questions:
        answer = submitted.get(question.id)
        is_correct = answer_is_correct(question, answer)
        if is_correct:
            correct_count += 1
            streak += 1
            max_streak = max(max_streak, streak)
            base_xp += gamification.XP_CORRECT_ANSWER + min(streak - 1, 5) * 2
        else:
            wrong_count += 1
            streak = 0

        details.append(
            {
                "question_id": question.id,
                "is_correct": is_correct,
                "correct_answer": question.correct_answer
                if question.correct_answer is not None
                else question.steps,
                "explanation": question.explanation,
            }
        )

    total = len(lesson.questions)
    completed = total > 0 and len(submitted) >= total
    return {
        "details": details,
        "correct_count": correct_count,
        "wrong_count": wrong_count,
        "total": total,
        "max_streak": max_streak,
        "base_xp": base_xp,
        "completed": completed,
    }


def submit_lesson_result(
    state: Any,
    lesson: Lesson,
    results: list[dict[str, Any]],
) -> dict[str, Any]:
    """Grade a lesson, apply XP/hearts, persist completion, and return a summary."""

    gamification_block = state.gamification
    first_time = lesson.id not in gamification_block.completed_lessons

    grade = grade_lesson(lesson, results)

    if grade["completed"] and lesson.id not in gamification_block.completed_lessons:
        gamification_block.completed_lessons.append(lesson.id)

    xp_gained = grade["base_xp"]
    if grade["completed"] and first_time:
        xp_gained += lesson.xp_reward
    if first_time and grade["correct_count"] > 0 and grade["completed"]:
        xp_gained += 20  # first-time completion bonus

    hearts_remaining = gamification_block.hearts
    if grade["wrong_count"] > 0:
        gamification.spend_hearts(state, grade["wrong_count"])
        hearts_remaining = gamification_block.hearts

    award = gamification.add_xp(state, xp_gained, f"lesson:{lesson.id}")

    if grade["completed"]:
        gamification.add_notification(
            state,
            "achievement",
            f"Lesson complete: {lesson.title}",
            f"{grade['correct_count']}/{grade['total']} correct. +{xp_gained} XP.",
            action_url="learn",
        )

    if hearts_remaining <= 0:
        gamification.add_notification(
            state,
            "heart_regen",
            "Out of hearts",
            "You have no hearts left. Refill them to keep practising.",
            action_url="learn",
        )

    return {
        "lesson_id": lesson.id,
        "skill": lesson.skill,
        "xp_gained": xp_gained,
        "correct_count": grade["correct_count"],
        "total": grade["total"],
        "max_streak": grade["max_streak"],
        "completed": grade["completed"],
        "first_time": first_time,
        "hearts_remaining": hearts_remaining,
        "streak": gamification_block.streak,
        "level": award["level"],
        "league": award["league"],
        "level_up": award["level_up"],
        "new_badges": award["new_badges"],
        "details": grade["details"],
    }
