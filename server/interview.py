"""Voice-capable mock interviews: question bank, offline grading, XP accounting.

Everything here is deterministic and offline so the flow works under
``USE_MOCK_LLM=1`` and in tests. Speech itself lives in :mod:`server.voice`;
this module only deals with text.
"""

from __future__ import annotations

import random
import re
from typing import Any

from contracts.schemas import (
    AppState,
    InterviewAnswer,
    InterviewQuestion,
    InterviewSession,
)

# XP is quality-scaled: a perfect answer is worth more than a one-liner.
XP_ANSWER_MAX = 25
XP_SESSION_COMPLETE = 40
MAX_SESSIONS = 20
MAX_ANSWER_CHARS = 4000


# ---------------------------------------------------------------------------
# Question bank
# ---------------------------------------------------------------------------

# ``keywords`` are lowercase stems; short ones are matched with word boundaries
# so "key" does not fire on "monkey".
QUESTION_BANK: list[dict[str, Any]] = [
    {
        "question": (
            "Walk me through how you would design an idempotent order-creation "
            "endpoint for a {role} role so network retries never create duplicate records."
        ),
        "focus": "API design & reliability",
        "category": "technical",
        "hint": "Mention the idempotency key, a uniqueness constraint, and what happens on retry.",
        "keywords": ["idempoten", "retry", "unique", "transaction", "database", "key"],
    },
    {
        "question": (
            "A SQL query on a 50M-row table slowed from 12ms to 4 seconds. "
            "How do you diagnose and fix it?"
        ),
        "focus": "Database performance",
        "category": "technical",
        "hint": "Start with EXPLAIN ANALYZE, then talk about indexes, scans and caching.",
        "keywords": ["explain", "index", "scan", "selectiv", "cache", "partition"],
    },
    {
        "question": (
            "Tell me about a time you debugged a tricky bug or bottleneck. "
            "What signals did you look at first?"
        ),
        "focus": "Behavioral & debugging",
        "category": "behavioral",
        "hint": "Use STAR: situation, task, action, result — and name the signals.",
        "keywords": ["log", "metric", "trace", "reproduc", "hypothes", "root"],
    },
    {
        "question": (
            "How would you make a background job pipeline safe to retry at scale?"
        ),
        "focus": "Distributed systems",
        "category": "technical",
        "hint": "Cover queues, backoff, dead-letter handling and deduplication.",
        "keywords": ["queue", "idempoten", "retry", "backoff", "dead", "dedup"],
    },
    {
        "question": (
            "Your team must ship a feature in two weeks but scope keeps growing. "
            "How do you handle it?"
        ),
        "focus": "Delivery & prioritisation",
        "category": "situational",
        "hint": "Show how you cut scope, name trade-offs and keep stakeholders aligned.",
        "keywords": ["scope", "priorit", "stakeholder", "risk", "trade", "milestone"],
    },
    {
        "question": (
            "Describe a disagreement with a teammate and how you resolved it."
        ),
        "focus": "Collaboration",
        "category": "behavioral",
        "hint": "Focus on listening, evidence and the decision you reached together.",
        "keywords": ["listen", "data", "compromise", "escalat", "decision", "team"],
    },
    {
        "question": "How do you keep a web API fast as traffic grows 10x?",
        "focus": "Scalability",
        "category": "technical",
        "hint": "Think caching, indexes, load balancing, replicas and latency budgets.",
        "keywords": ["cache", "cdn", "index", "shard", "replicat", "latency"],
    },
    {
        "question": "How would you test a critical payment flow before release?",
        "focus": "Testing strategy",
        "category": "technical",
        "hint": "Cover unit, integration and contract tests plus failure injection.",
        "keywords": ["unit", "integration", "contract", "idempoten", "failure", "test"],
    },
    {
        "question": (
            "A production incident is reported but you cannot reproduce it. "
            "What do you do?"
        ),
        "focus": "Incident response",
        "category": "situational",
        "hint": "Mitigate first, then instrument: logs, traces, rollback and monitoring.",
        "keywords": ["log", "metric", "trace", "rollback", "mitigat", "monitor"],
    },
    {
        "question": "How do you approach learning a new technology quickly?",
        "focus": "Learning agility",
        "category": "general",
        "hint": "Docs, a tiny prototype, a real project, then feedback from others.",
        "keywords": ["doc", "prototyp", "project", "feedback", "practice", "small"],
    },
    {
        "question": (
            "Tell me about a project you are proud of and your specific contribution."
        ),
        "focus": "Ownership & impact",
        "category": "behavioral",
        "hint": "Be concrete about your role, the design decisions and the measured result.",
        "keywords": ["impact", "metric", "owner", "design", "result", "led"],
    },
    {
        "question": (
            "What trade-offs do you consider when choosing between SQL and NoSQL?"
        ),
        "focus": "Data modelling",
        "category": "technical",
        "hint": "Talk about access patterns, consistency, scale and transactions.",
        "keywords": ["schema", "consisten", "scale", "query", "transaction", "access"],
    },
    {
        "question": "You inherit an undocumented codebase. What are your first steps?",
        "focus": "Code comprehension",
        "category": "situational",
        "hint": "Read tests, draw the data flow, make a tiny safe change and document it.",
        "keywords": ["test", "diagram", "doc", "trace", "small", "read"],
    },
    {
        "question": "Why are you a strong fit for this {role} role?",
        "focus": "Motivation & fit",
        "category": "general",
        "hint": "Connect your experience to the role, with one concrete proof point.",
        "keywords": ["experience", "skill", "impact", "team", "learn", "deliver"],
    },
]

STAR_SIGNALS = (
    "situation",
    "task",
    "action",
    "result",
    "because",
    "trade-off",
    "tradeoff",
    "for example",
    "i led",
    "i built",
    "i decided",
    "i would",
)

FILLERS = ("um", "uh", "erm", "you know", "kind of", "sort of", "basically")

_NUMBER_RE = re.compile(r"\b\d+(?:[.,]\d+)?\s*(?:%|ms|s|sec|seconds|minutes|users|qps|x)?\b")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _normalise_role(role: str | None, fallback: str = "Backend Engineer") -> str:
    cleaned = (role or "").strip()
    if not cleaned:
        cleaned = (fallback or "").strip()
    return cleaned[:80] or "Backend Engineer"


def _matches(keyword: str, text: str) -> bool:
    if len(keyword) <= 4:
        return re.search(rf"\b{re.escape(keyword)}\b", text) is not None
    return keyword in text


def build_questions(role: str, count: int) -> list[InterviewQuestion]:
    """Pick a deterministic, role-seeded set of prompts."""

    count = max(1, min(int(count), 10))
    rng = random.Random(role.strip().lower() or "general")
    picked = rng.sample(QUESTION_BANK, k=min(count, len(QUESTION_BANK)))
    questions: list[InterviewQuestion] = []
    for position, template in enumerate(picked):
        questions.append(
            InterviewQuestion(
                id=position,
                question=template["question"].format(role=role),
                focus=template["focus"],
                category=template["category"],
                hint=template["hint"],
                keywords=list(template["keywords"]),
            )
        )
    return questions


def grade_answer(answer: str, question: InterviewQuestion | None = None) -> dict[str, Any]:
    """Score an answer 0-100 with the reasons spelled out.

    The rubric rewards length, domain vocabulary, structure and evidence, and
    penalises filler. It is deterministic, so the same text always scores the
    same — useful for tests and for replaying sessions.
    """

    text = (answer or "").strip()[:MAX_ANSWER_CHARS]
    words = text.split()
    word_count = len(words)
    if word_count == 0:
        return {
            "score": 0,
            "word_count": 0,
            "feedback": "No answer was recorded.",
            "strengths": [],
            "improvements": ["Record or type an answer — aim for 60-100 words."],
            "keywords": [],
        }

    lower = text.lower()
    keywords = list(getattr(question, "keywords", []) or [])
    hits = [kw for kw in keywords if _matches(kw, lower)]

    length_score = min(42, round(word_count * 0.6))
    keyword_score = min(28, len(hits) * 9)
    star_hits = [signal for signal in STAR_SIGNALS if signal in lower]
    structure_score = min(18, len(star_hits) * 4)
    numbers = _NUMBER_RE.findall(lower)
    evidence_score = min(12, len(numbers) * 6)
    filler_hits = sum(1 for filler in FILLERS if re.search(rf"\b{re.escape(filler)}\b", lower))
    filler_penalty = min(10, filler_hits * 2)

    raw = 10 + length_score + keyword_score + structure_score + evidence_score - filler_penalty
    score = max(8, min(98, raw))
    if word_count < 8:
        score = min(score, 30)

    strengths: list[str] = []
    if len(hits) >= 2:
        strengths.append("Used concrete domain terminology: " + ", ".join(hits[:4]))
    if numbers:
        strengths.append("Backed the answer with numbers or measurable outcomes")
    if star_hits:
        strengths.append("Structured the answer around situation, action and result")
    if word_count >= 60:
        strengths.append("Gave enough detail to evaluate")
    if not strengths:
        strengths.append("Direct, honest answer")

    improvements: list[str] = []
    if word_count < 40:
        improvements.append("Expand to 60-100 words: context, mechanism, trade-off, result")
    if len(hits) < 2:
        improvements.append("Name the specific tools or techniques you would use")
    if not numbers:
        improvements.append("Quantify the impact (latency, %, users, time saved)")
    if score < 80:
        improvements.append("Close with the result and what you would monitor or roll back")
    if filler_hits:
        improvements.append("Trim filler words so the answer sounds confident")

    if score >= 85:
        feedback = "Strong answer — specific, structured and backed by evidence."
    elif score >= 65:
        feedback = "Solid answer. Sharpen it with metrics and a clearer trade-off."
    elif score >= 45:
        feedback = "Promising. Add concrete mechanisms and finish with the result."
    else:
        feedback = "Needs more substance. Use context, mechanism, trade-off, then result."

    return {
        "score": int(score),
        "word_count": word_count,
        "feedback": feedback,
        "strengths": strengths[:4],
        "improvements": improvements[:4],
        "keywords": hits,
    }


def _answer_xp(score: int) -> int:
    return max(5, min(XP_ANSWER_MAX, round(score / 4)))


def _recalculate_overall(session: InterviewSession) -> None:
    if not session.answers:
        session.overall_score = 0
        return
    total = sum(item.score for item in session.answers)
    session.overall_score = round(total / len(session.answers))
    session.completed = len(session.answers) >= len(session.questions)


# ---------------------------------------------------------------------------
# Session lifecycle
# ---------------------------------------------------------------------------


def start_session(
    state: AppState,
    role: str | None = None,
    question_count: int = 5,
    voice: bool = True,
) -> InterviewSession:
    resolved_role = _normalise_role(role, state.profile.target_role)
    session = InterviewSession(
        role=resolved_role,
        questions=build_questions(resolved_role, question_count),
        voice=bool(voice),
    )
    state.interview_sessions.insert(0, session)
    if len(state.interview_sessions) > MAX_SESSIONS:
        del state.interview_sessions[MAX_SESSIONS:]
    state.add_log("interview", "session_started", f"{len(session.questions)} questions · {resolved_role}")
    return session


def find_session(state: AppState, session_id: str) -> InterviewSession:
    for session in state.interview_sessions:
        if session.id == session_id:
            return session
    raise KeyError(session_id)


def submit_answer(
    state: AppState,
    session_id: str,
    question_index: int,
    answer: str,
) -> tuple[InterviewSession, dict[str, Any]]:
    from . import gamification

    session = find_session(state, session_id)
    if question_index < 0 or question_index >= len(session.questions):
        raise IndexError(question_index)

    question = session.questions[question_index]
    graded = grade_answer(answer, question)
    existing = next(
        (item for item in session.answers if item.question_id == question.id), None
    )
    record = InterviewAnswer(
        question_id=question.id,
        answer=(answer or "").strip()[:MAX_ANSWER_CHARS],
        score=graded["score"],
        word_count=graded["word_count"],
        strengths=graded["strengths"],
        improvements=graded["improvements"],
        feedback=graded["feedback"],
    )

    xp_gained = 0
    if existing is None:
        session.answers.append(record)
        xp_gained = _answer_xp(record.score)
    else:
        # Replays overwrite the answer but never pay twice.
        existing.answer = record.answer
        existing.score = record.score
        existing.word_count = record.word_count
        existing.strengths = record.strengths
        existing.improvements = record.improvements
        existing.feedback = record.feedback
        existing.answered_at = record.answered_at

    was_complete = session.completed
    _recalculate_overall(session)
    bonus = 0
    if session.completed and not was_complete:
        bonus = XP_SESSION_COMPLETE
        xp_gained += bonus

    xp_result: dict[str, Any] = {"xp_gained": 0, "total_xp": state.gamification.xp}
    if xp_gained:
        xp_result = gamification.add_xp(
            state, xp_gained, f"mock interview ({graded['score']}/100)"
        )
        session.xp_earned += xp_gained

    if session.completed and not was_complete:
        gamification.add_notification(
            state,
            "achievement",
            f"Interview complete: {session.overall_score}/100",
            f"{len(session.questions)} questions answered for {session.role}.",
            action_url="interview",
        )
        state.add_log(
            "interview",
            "session_completed",
            f"{session.overall_score}/100 · {session.xp_earned} XP",
        )

    next_index = None
    for position in range(question_index + 1, len(session.questions)):
        if not any(item.question_id == session.questions[position].id for item in session.answers):
            next_index = position
            break
    if next_index is None and not session.completed:
        for position, item in enumerate(session.questions):
            if not any(ans.question_id == item.id for ans in session.answers):
                next_index = position
                break

    result = {
        "question_index": question_index,
        "question_id": question.id,
        "score": graded["score"],
        "word_count": graded["word_count"],
        "feedback": graded["feedback"],
        "strengths": graded["strengths"],
        "improvements": graded["improvements"],
        "keywords": graded["keywords"],
        "xp_gained": xp_gained,
        "completion_bonus": bonus,
        "overall_score": session.overall_score,
        "completed": session.completed,
        "next_index": next_index,
        "streak": state.gamification.streak,
        "level": xp_result.get("level", 1),
        "league": xp_result.get("league", state.gamification.league),
        "level_up": xp_result.get("level_up", False),
        "new_badges": xp_result.get("new_badges", []),
    }
    return session, result


def list_sessions(state: AppState) -> list[InterviewSession]:
    return list(state.interview_sessions)
