"""Gamification primitives: XP, levels, leagues, streaks, hearts and badges.

All functions mutate an :class:`~contracts.schemas.AppState` in place. Callers
persist the state with ``storage.db.save_state`` after invoking them. Keeping
these helpers pure-ish (no database access) makes them straightforward to unit
test and reuse from both the API and the mentor orchestrator.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from contracts.schemas import AppState, Gamification, Notification

XP_CORRECT_ANSWER = 10
XP_LESSON_COMPLETE = 50
XP_LOGIN_BONUS = 5
XP_GOAL_SET = 50
HEARTS_MAX = 5
HEART_REGEN_MINUTES = 30
LEVEL_XP = 200
MAX_NOTIFICATIONS = 60

LEAGUE_THRESHOLDS: dict[str, int] = {
    "bronze": 0,
    "silver": 500,
    "gold": 2000,
    "platinum": 5000,
    "diamond": 10000,
}

# Static badge catalogue. Conditions mirror the reference schema:
# xp_threshold, streak_days, assessments_completed, lessons_completed,
# skills_mastered.
BADGES: list[dict[str, Any]] = [
    {
        "id": "first-steps",
        "name": "First Steps",
        "description": "Earn your first 50 XP.",
        "icon": "spark",
        "category": "xp",
        "condition_type": "xp_threshold",
        "condition_value": {"threshold": 50},
    },
    {
        "id": "apprentice",
        "name": "Apprentice",
        "description": "Reach 250 XP on your career quest.",
        "icon": "bolt",
        "category": "xp",
        "condition_type": "xp_threshold",
        "condition_value": {"threshold": 250},
    },
    {
        "id": "scholar",
        "name": "Scholar",
        "description": "Accumulate 1,000 XP.",
        "icon": "book",
        "category": "xp",
        "condition_type": "xp_threshold",
        "condition_value": {"threshold": 1000},
    },
    {
        "id": "streak-starter",
        "name": "Streak Starter",
        "description": "Keep a 3-day learning streak.",
        "icon": "flame",
        "category": "streak",
        "condition_type": "streak_days",
        "condition_value": {"days": 3},
    },
    {
        "id": "streak-master",
        "name": "Streak Master",
        "description": "Keep a 7-day learning streak.",
        "icon": "flame",
        "category": "streak",
        "condition_type": "streak_days",
        "condition_value": {"days": 7},
    },
    {
        "id": "skill-seeker",
        "name": "Skill Seeker",
        "description": "Complete your first assessment.",
        "icon": "target",
        "category": "assessment",
        "condition_type": "assessments_completed",
        "condition_value": {"count": 1},
    },
    {
        "id": "quiz-whiz",
        "name": "Quiz Whiz",
        "description": "Complete five assessments.",
        "icon": "trophy",
        "category": "assessment",
        "condition_type": "assessments_completed",
        "condition_value": {"count": 5},
    },
    {
        "id": "lesson-legend",
        "name": "Lesson Legend",
        "description": "Finish ten learning lessons.",
        "icon": "star",
        "category": "learning",
        "condition_type": "lessons_completed",
        "condition_value": {"count": 10},
    },
    {
        "id": "interview-ready",
        "name": "Interview Ready",
        "description": "Finish a full mock interview.",
        "icon": "mic",
        "category": "interview",
        "condition_type": "interviews_completed",
        "condition_value": {"count": 1},
    },
    {
        "id": "skill-master",
        "name": "Skill Master",
        "description": "Master a skill to level 4 or higher.",
        "icon": "medal",
        "category": "special",
        "condition_type": "skills_mastered",
        "condition_value": {"count": 1},
    },
]


# ---------------------------------------------------------------------------
# Time helpers
# ---------------------------------------------------------------------------


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _today() -> date:
    return _now().date()


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def _parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _ensure(gamification: Gamification) -> Gamification:
    """Return the state's gamification block, creating one when missing."""

    if gamification is None:  # pragma: no cover - defensive for legacy payloads
        gamification = Gamification()
    return gamification


# ---------------------------------------------------------------------------
# Levels and leagues
# ---------------------------------------------------------------------------


def calculate_league(xp: int) -> str:
    league = "bronze"
    for name, threshold in sorted(
        LEAGUE_THRESHOLDS.items(), key=lambda item: item[1], reverse=True
    ):
        if xp >= threshold:
            league = name
            break
    return league


def level_info(xp: int) -> dict[str, int]:
    """Map total XP onto a level and progress within that level."""

    safe_xp = max(0, int(xp))
    level = safe_xp // LEVEL_XP + 1
    current = safe_xp % LEVEL_XP
    return {
        "level": level,
        "level_xp_current": current,
        "level_xp_required": LEVEL_XP,
        "next_level_xp": LEVEL_XP - current,
    }


# ---------------------------------------------------------------------------
# Notifications and badges
# ---------------------------------------------------------------------------


def add_notification(
    state: AppState,
    ntype: str,
    title: str,
    message: str,
    action_url: str | None = None,
) -> Notification:
    notification = Notification(
        type=ntype,  # type: ignore[arg-type]
        title=title,
        message=message,
        action_url=action_url,
    )
    state.notifications.insert(0, notification)
    if len(state.notifications) > MAX_NOTIFICATIONS:
        del state.notifications[MAX_NOTIFICATIONS:]
    return notification


def _badge_earned(state: AppState, badge: dict[str, Any]) -> bool:
    gamification = _ensure(state.gamification)
    condition_type = badge["condition_type"]
    value = badge["condition_value"]

    if condition_type == "xp_threshold":
        return gamification.xp >= int(value.get("threshold", 0))
    if condition_type == "streak_days":
        return gamification.streak >= int(value.get("days", 0))
    if condition_type == "assessments_completed":
        return len(state.scores) >= int(value.get("count", 0))
    if condition_type == "lessons_completed":
        return len(gamification.completed_lessons) >= int(value.get("count", 0))
    if condition_type == "interviews_completed":
        completed = sum(1 for session in state.interview_sessions if session.completed)
        return completed >= int(value.get("count", 0))
    if condition_type == "skills_mastered":
        mastered = sum(1 for skill in state.profile.skills if skill.level >= 4)
        return mastered >= int(value.get("count", 0))
    return False


def check_and_award_badges(state: AppState) -> list[dict[str, Any]]:
    """Award any newly satisfied badges and notify the learner."""

    gamification = _ensure(state.gamification)
    earned_ids = set(gamification.badges)
    newly_earned: list[dict[str, Any]] = []
    for badge in BADGES:
        if badge["id"] in earned_ids:
            continue
        if _badge_earned(state, badge):
            gamification.badges.append(badge["id"])
            earned_ids.add(badge["id"])
            newly_earned.append(badge)
            add_notification(
                state,
                "badge_earned",
                f"Badge earned: {badge['name']}",
                badge["description"],
                action_url=None,
            )

    if newly_earned:
        names = ", ".join(badge["name"] for badge in newly_earned)
        state.add_log("gamification", "badges_awarded", names)
    return newly_earned


def badge_catalogue(state: AppState) -> list[dict[str, Any]]:
    earned = set(_ensure(state.gamification).badges)
    return [{**badge, "earned": badge["id"] in earned} for badge in BADGES]


# ---------------------------------------------------------------------------
# Activity, XP and streaks
# ---------------------------------------------------------------------------


def _reset_daily_goal_if_needed(gamification: Gamification) -> None:
    today = _today().isoformat()
    if gamification.daily_goal_date != today:
        gamification.daily_goal_date = today
        gamification.daily_goal_progress = 0


def record_activity(state: AppState, amount: int = 1) -> None:
    """Advance the learner's daily goal for the day."""

    gamification = _ensure(state.gamification)
    _reset_daily_goal_if_needed(gamification)
    gamification.daily_goal_progress += max(0, int(amount))


def add_xp(state: AppState, amount: int, reason: str = "activity") -> dict[str, Any]:
    """Add XP, update league/level, record activity and award badges."""

    gamification = _ensure(state.gamification)
    amount = max(0, int(amount))
    if amount == 0:
        return {
            "xp_gained": 0,
            "total_xp": gamification.xp,
            "level": level_info(gamification.xp)["level"],
            "league": gamification.league,
            "level_up": False,
            "new_badges": [],
        }

    previous_level = level_info(gamification.xp)["level"]
    gamification.xp += amount
    gamification.league = calculate_league(gamification.xp)  # type: ignore[assignment]
    info = level_info(gamification.xp)
    level_up = info["level"] > previous_level

    state.add_log("gamification", "xp_gain", f"+{amount} XP - {reason}")
    record_activity(state, 1)

    new_badges = check_and_award_badges(state)

    if level_up:
        add_notification(
            state,
            "achievement",
            f"Level {info['level']} reached!",
            f"You earned {amount} XP for {reason} and levelled up.",
            action_url="learn",
        )

    return {
        "xp_gained": amount,
        "total_xp": gamification.xp,
        "level": info["level"],
        "league": gamification.league,
        "level_up": level_up,
        "new_badges": [badge["name"] for badge in new_badges],
    }


def touch_streak(state: AppState) -> dict[str, Any]:
    """Register a daily login and extend (or reset) the streak.

    Returns a small summary so the API can report the bonus to the client.
    """

    gamification = _ensure(state.gamification)
    today = _today()
    last = _parse_date(gamification.last_login_date)

    if last == today:
        return {
            "streak": gamification.streak,
            "awarded": 0,
            "is_new_day": False,
        }

    if last is not None and (today - last).days == 1:
        gamification.streak += 1
    else:
        gamification.streak = 1

    gamification.last_login_date = today.isoformat()
    result = add_xp(state, XP_LOGIN_BONUS, "Daily login")
    if gamification.streak > 0 and gamification.streak % 3 == 0:
        add_notification(
            state,
            "achievement",
            f"{gamification.streak}-day streak!",
            "Consistency is compounding. Keep the momentum going.",
            action_url="learn",
        )
    return {
        "streak": gamification.streak,
        "awarded": result["xp_gained"],
        "is_new_day": True,
        "new_badges": result["new_badges"],
    }


# ---------------------------------------------------------------------------
# Hearts
# ---------------------------------------------------------------------------


def _sync_hearts(gamification: Gamification) -> int:
    """Regenerate hearts based on elapsed time. Returns hearts gained."""

    if gamification.hearts >= HEARTS_MAX:
        gamification.hearts_updated_at = _now().isoformat()
        return 0

    updated = _parse_datetime(gamification.hearts_updated_at)
    if updated is None:
        gamification.hearts_updated_at = _now().isoformat()
        return 0

    elapsed = _now() - updated
    minutes = int(elapsed.total_seconds() // 60)
    gained = minutes // HEART_REGEN_MINUTES
    if gained <= 0:
        return 0

    before = gamification.hearts
    gamification.hearts = min(HEARTS_MAX, gamification.hearts + gained)
    remainder = timedelta(minutes=minutes % HEART_REGEN_MINUTES)
    gamification.hearts_updated_at = (_now() - remainder).isoformat()
    if gamification.hearts >= HEARTS_MAX:
        gamification.hearts_updated_at = _now().isoformat()
    return gamification.hearts - before


def regen_hearts(state: AppState, refill: bool = False) -> int:
    gamification = _ensure(state.gamification)
    if refill:
        gained = HEARTS_MAX - gamification.hearts
        gamification.hearts = HEARTS_MAX
        gamification.hearts_updated_at = _now().isoformat()
        if gained > 0:
            add_notification(
                state,
                "heart_regen",
                "Hearts refilled",
                "You are back to five hearts. Ready for another lesson?",
                action_url="learn",
            )
        return gained
    return _sync_hearts(gamification)


def spend_hearts(state: AppState, amount: int = 1) -> int:
    gamification = _ensure(state.gamification)
    _sync_hearts(gamification)
    amount = max(0, int(amount))
    if amount and gamification.hearts_updated_at is None:
        gamification.hearts_updated_at = _now().isoformat()
    before = gamification.hearts
    gamification.hearts = max(0, gamification.hearts - amount)
    return before - gamification.hearts


def seconds_to_next_heart(state: AppState) -> int | None:
    gamification = _ensure(state.gamification)
    if gamification.hearts >= HEARTS_MAX:
        return None
    updated = _parse_datetime(gamification.hearts_updated_at)
    if updated is None:
        return 0
    elapsed = int((_now() - updated).total_seconds())
    remaining = HEART_REGEN_MINUTES * 60 - (elapsed % (HEART_REGEN_MINUTES * 60))
    return max(0, remaining)


# ---------------------------------------------------------------------------
# Read model
# ---------------------------------------------------------------------------


def gamification_summary(state: AppState) -> dict[str, Any]:
    """Build the payload consumed by ``GET /api/gamification``."""

    gamification = _ensure(state.gamification)
    regen_hearts(state)
    _reset_daily_goal_if_needed(gamification)
    info = level_info(gamification.xp)
    unread = sum(1 for item in state.notifications if not item.read)
    return {
        "xp": gamification.xp,
        "level": info["level"],
        "level_xp_current": info["level_xp_current"],
        "level_xp_required": info["level_xp_required"],
        "next_level_xp": info["next_level_xp"],
        "league": gamification.league,
        "streak": gamification.streak,
        "hearts": gamification.hearts,
        "hearts_max": HEARTS_MAX,
        "seconds_to_next_heart": seconds_to_next_heart(state),
        "daily_goal_target": gamification.daily_goal_target,
        "daily_goal_progress": gamification.daily_goal_progress,
        "completed_lessons": list(gamification.completed_lessons),
        "badges": badge_catalogue(state),
        "unread_notifications": unread,
    }
