"""Tests for the learning loop, gamification, and career catalogue."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from server import gamification, learning
from server.app import create_app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SKILLFORCE_DB_PATH", str(tmp_path / "learning.db"))
    monkeypatch.setenv("UI_FIXTURE", "1")
    monkeypatch.setenv("USE_MOCK_LLM", "1")
    monkeypatch.delenv("SKILLFORCE_AUTH_USER", raising=False)
    with TestClient(create_app()) as test_client:
        yield test_client


def _demo(client: TestClient) -> None:
    assert client.post("/api/auth/demo").status_code == 200


# ---------------------------------------------------------------------------
# Gamification primitives
# ---------------------------------------------------------------------------


def test_league_thresholds_and_levels() -> None:
    assert gamification.calculate_league(0) == "bronze"
    assert gamification.calculate_league(500) == "silver"
    assert gamification.calculate_league(2000) == "gold"
    assert gamification.calculate_league(10000) == "diamond"

    first = gamification.level_info(0)
    assert first["level"] == 1
    assert first["level_xp_current"] == 0

    second = gamification.level_info(gamification.LEVEL_XP)
    assert second["level"] == 2
    assert second["level_xp_current"] == 0


def test_answer_checking_handles_all_game_types() -> None:
    lesson = learning.get_lesson("python-variables")
    assert lesson is not None

    by_type = {question.type: question for question in lesson.questions}
    mc = by_type["multiple_choice"]
    fill = by_type["fill_blank"]
    match = by_type["match_pairs"]
    order = by_type["order_steps"]

    assert learning.answer_is_correct(mc, mc.correct_answer)
    assert not learning.answer_is_correct(mc, "definitely wrong")
    assert learning.answer_is_correct(fill, "Alice")  # quotes optional
    assert learning.answer_is_correct(
        match, {pair.left: pair.right for pair in match.pairs}
    )
    assert learning.answer_is_correct(order, order.steps)
    assert not learning.answer_is_correct(order, list(reversed(order.steps)))


# ---------------------------------------------------------------------------
# API: gamification
# ---------------------------------------------------------------------------


def test_daily_login_awards_bonus_for_new_user(client: TestClient) -> None:
    client.post("/api/auth/signup", json={"username": "learner", "password": "secret12"})
    res = client.post("/api/gamification/daily-login")
    assert res.status_code == 200
    body = res.json()
    assert body["bonus"]["streak"] == 1
    assert body["bonus"]["awarded"] == gamification.XP_LOGIN_BONUS
    assert body["state"]["gamification"]["xp"] == gamification.XP_LOGIN_BONUS

    # A second call on the same day is a no-op.
    again = client.post("/api/gamification/daily-login").json()
    assert again["bonus"]["awarded"] == 0
    assert again["state"]["gamification"]["xp"] == gamification.XP_LOGIN_BONUS


def test_gamification_summary(client: TestClient) -> None:
    _demo(client)
    body = client.get("/api/gamification").json()
    summary = body["gamification"]
    assert summary["xp"] == 180
    assert summary["level"] >= 1
    assert summary["league"] == "bronze"
    assert summary["hearts"] == 4
    assert any(badge["id"] == "first-steps" and badge["earned"] for badge in summary["badges"])
    assert "notifications" in body


def test_regen_hearts(client: TestClient) -> None:
    _demo(client)
    res = client.post("/api/gamification/regen-hearts?refill=true")
    assert res.status_code == 200
    assert res.json()["hearts"] == gamification.HEARTS_MAX


def test_notifications_can_be_marked_read(client: TestClient) -> None:
    _demo(client)
    client.post("/api/profile/goal", json={"target_role": "Data Analyst"})
    notifications = client.get("/api/notifications").json()
    assert notifications
    unread = [item for item in notifications if not item["read"]]
    assert unread

    res = client.post(f"/api/notifications/{unread[0]['id']}/read")
    assert res.status_code == 200
    refreshed = client.get("/api/notifications").json()
    assert next(item for item in refreshed if item["id"] == unread[0]["id"])["read"] is True

    assert client.post("/api/notifications/read-all").status_code == 200
    assert all(item["read"] for item in client.get("/api/notifications").json())


# ---------------------------------------------------------------------------
# API: catalog and goal
# ---------------------------------------------------------------------------


def test_catalog_search_and_filters(client: TestClient) -> None:
    _demo(client)
    body = client.get("/api/catalog").json()
    assert body["total"] > 0
    assert "All" in body["categories"]

    careers = client.get("/api/catalog?type=career").json()
    assert careers["total"] > 0
    assert all(item["type"] == "career" for item in careers["items"])

    python = client.get("/api/catalog?q=python").json()
    assert any(item["title"] == "Python" for item in python["items"])

    security = client.get("/api/catalog?category=Security").json()
    assert all(item["category"] == "Security" for item in security["items"])


def test_set_goal_awards_xp_and_builds_plan(client: TestClient) -> None:
    client.post("/api/auth/signup", json={"username": "goalsetter", "password": "secret12"})
    res = client.post("/api/profile/goal", json={"target_role": "Data Analyst"})
    assert res.status_code == 200
    body = res.json()
    assert body["state"]["profile"]["target_role"] == "Data Analyst"
    assert body["state"]["requirements"]["role"] == "Data Analyst"
    assert body["state"]["roadmap"]["steps"]
    assert body["state"]["gamification"]["xp"] >= gamification.XP_GOAL_SET


def test_set_goal_requires_role(client: TestClient) -> None:
    _demo(client)
    assert client.post("/api/profile/goal", json={"target_role": "  "}).status_code == 400


# ---------------------------------------------------------------------------
# API: lessons and games
# ---------------------------------------------------------------------------


def test_next_lesson_recommends_for_skill(client: TestClient) -> None:
    _demo(client)
    body = client.get("/api/lessons/next?skill=Python").json()
    assert body["lesson"]["skill"] == "Python"
    assert body["lesson"]["questions"]
    assert body["recommended_skills"]


def test_lesson_detail_and_unknown(client: TestClient) -> None:
    _demo(client)
    res = client.get("/api/lessons/python-variables")
    assert res.status_code == 200
    assert res.json()["id"] == "python-variables"
    assert client.get("/api/lessons/does-not-exist").status_code == 404


def _correct_answers(lesson: dict) -> list[dict]:
    answers: list[dict] = []
    for question in lesson["questions"]:
        qtype = question["type"]
        if qtype in {"multiple_choice", "fill_blank", "speed_round"}:
            answer = question.get("correct_answer")
        elif qtype == "match_pairs":
            answer = {pair["left"]: pair["right"] for pair in question["pairs"]}
        elif qtype == "order_steps":
            answer = question["steps"]
        else:  # pragma: no cover - defensive
            answer = None
        answers.append({"question_id": question["id"], "answer": answer})
    return answers


def test_submit_perfect_lesson_awards_xp_and_hearts(client: TestClient) -> None:
    _demo(client)
    lesson = client.get("/api/lessons/python-variables").json()
    before = client.get("/api/gamification").json()["gamification"]

    res = client.post(
        "/api/games/submit",
        json={
            "game_type": "lesson",
            "skill": "Python",
            "lesson_id": lesson["id"],
            "results": _correct_answers(lesson),
        },
    )
    assert res.status_code == 200
    result = res.json()["result"]
    assert result["correct_count"] == result["total"]
    assert result["completed"] is True
    assert result["xp_gained"] > 0
    assert result["hearts_remaining"] == before["hearts"]

    state = res.json()["state"]
    assert lesson["id"] in state["gamification"]["completed_lessons"]
    assert state["gamification"]["xp"] == before["xp"] + result["xp_gained"]


def test_submit_wrong_answers_loses_hearts(client: TestClient) -> None:
    _demo(client)
    lesson = client.get("/api/lessons/html-semantics").json()
    wrong = [
        {"question_id": question["id"], "answer": "definitely wrong"}
        for question in lesson["questions"]
    ]
    before = client.get("/api/gamification").json()["gamification"]["hearts"]

    res = client.post(
        "/api/games/submit",
        json={"game_type": "lesson", "lesson_id": lesson["id"], "results": wrong},
    )
    assert res.status_code == 200
    result = res.json()["result"]
    assert result["correct_count"] == 0
    assert result["hearts_remaining"] == max(0, before - result["total"])
    assert result["xp_gained"] > 0  # completion reward is still granted


def test_submit_unknown_lesson_returns_404(client: TestClient) -> None:
    _demo(client)
    res = client.post(
        "/api/games/submit",
        json={"game_type": "lesson", "lesson_id": "missing", "results": []},
    )
    assert res.status_code == 404


def test_replaying_a_lesson_does_not_repeat_the_completion_bonus(client: TestClient) -> None:
    _demo(client)
    lesson = client.get("/api/lessons/python-variables").json()
    payload = {
        "game_type": "lesson",
        "lesson_id": lesson["id"],
        "results": _correct_answers(lesson),
    }

    first = client.post("/api/games/submit", json=payload).json()["result"]
    second = client.post("/api/games/submit", json=payload).json()["result"]

    assert first["first_time"] is True
    assert second["first_time"] is False
    assert second["completed"] is True
    # Replays still earn per-answer XP but not the lesson completion reward
    # or the first-time bonus.
    assert first["xp_gained"] - second["xp_gained"] == lesson["xp_reward"] + 20


def test_lesson_catalogue_lists_all(client: TestClient) -> None:
    _demo(client)
    body = client.get("/api/lessons").json()
    assert len(body) >= 5
    assert all("question_count" in item for item in body)
