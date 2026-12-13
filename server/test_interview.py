"""Tests for the voice-capable mock interview: grading, sessions and API."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from server import interview, voice
from server.app import create_app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SKILLFORCE_DB_PATH", str(tmp_path / "interview.db"))
    monkeypatch.setenv("UI_FIXTURE", "1")
    monkeypatch.setenv("USE_MOCK_LLM", "1")
    monkeypatch.delenv("SKILLFORCE_AUTH_USER", raising=False)
    with TestClient(create_app()) as test_client:
        yield test_client


def _demo(client: TestClient) -> None:
    assert client.post("/api/auth/demo").status_code == 200


# ---------------------------------------------------------------------------
# Question bank & grading
# ---------------------------------------------------------------------------


def test_questions_are_deterministic_per_role() -> None:
    first = interview.build_questions("Backend Engineer", 3)
    second = interview.build_questions("Backend Engineer", 3)
    assert [q.question for q in first] == [q.question for q in second]

    other = interview.build_questions("Product Designer", 3)
    assert [q.question for q in first] != [q.question for q in other]

    assert len(first) == 3
    assert [q.id for q in first] == [0, 1, 2]
    assert all(q.hint and q.keywords for q in first)


def test_grading_rewards_detail_and_terminology() -> None:
    from contracts.schemas import InterviewQuestion

    template = next(
        item for item in interview.QUESTION_BANK if "idempotent" in item["question"]
    )
    question = InterviewQuestion(
        id=0,
        question=template["question"].format(role="Backend Engineer"),
        focus=template["focus"],
        category=template["category"],
        hint=template["hint"],
        keywords=list(template["keywords"]),
    )
    weak = interview.grade_answer("Use a key.", question)
    strong = interview.grade_answer(
        "I would generate an idempotency key on the client, store it in the database "
        "with a unique constraint, and wrap the write in a transaction. On a retry we "
        "look the key up and return the original result, which keeps 100% of retries "
        "safe and cuts duplicate orders to zero.",
        question,
    )

    assert strong["score"] > weak["score"]
    assert strong["word_count"] > weak["word_count"]
    assert strong["keywords"]
    assert 0 <= weak["score"] <= 100
    assert 0 <= strong["score"] <= 100


def test_grading_handles_empty_answer() -> None:
    graded = interview.grade_answer("   ", None)
    assert graded["score"] == 0
    assert graded["word_count"] == 0
    assert graded["improvements"]


def test_grading_is_deterministic() -> None:
    question = interview.build_questions("Data Analyst", 1)[0]
    text = "At my last job I built a dashboard that cut reporting time by 40%."
    assert interview.grade_answer(text, question) == interview.grade_answer(text, question)


# ---------------------------------------------------------------------------
# API: session lifecycle
# ---------------------------------------------------------------------------


def test_start_session_returns_questions(client: TestClient) -> None:
    _demo(client)
    res = client.post(
        "/api/interview/start",
        json={"role": "Backend Engineer", "question_count": 3, "voice": True},
    )
    assert res.status_code == 200
    body = res.json()
    session = body["session"]
    assert session["role"] == "Backend Engineer"
    assert len(session["questions"]) == 3
    assert session["completed"] is False
    assert session["voice"] is True
    assert body["state"]["interview_sessions"][0]["id"] == session["id"]

    history = client.get("/api/interview/sessions")
    assert history.status_code == 200
    assert history.json()[0]["id"] == session["id"]


def test_answer_scores_but_replay_does_not_farm_xp(client: TestClient) -> None:
    _demo(client)
    body = client.post(
        "/api/interview/start",
        json={"role": "Backend Engineer", "question_count": 2, "voice": False},
    ).json()
    session = body["session"]
    question = session["questions"][0]

    payload = {
        "session_id": session["id"],
        "question_index": 0,
        "answer": (
            "I would use an idempotency key stored with a unique constraint in a "
            "transaction, so retries return the original result instead of duplicates."
        ),
    }
    first = client.post("/api/interview/answer", json=payload)
    assert first.status_code == 200
    result = first.json()["result"]
    assert result["score"] > 0
    assert result["xp_gained"] > 0
    xp_after_first = first.json()["state"]["gamification"]["xp"]

    second = client.post("/api/interview/answer", json=payload)
    assert second.status_code == 200
    replay = second.json()["result"]
    assert replay["xp_gained"] == 0
    assert second.json()["state"]["gamification"]["xp"] == xp_after_first
    assert len(second.json()["session"]["answers"]) == 1

    # The graded answer is attached to the right question.
    stored = second.json()["session"]["answers"][0]
    assert stored["question_id"] == question["id"]
    assert stored["score"] == result["score"]


def test_completing_a_session_adds_bonus_and_badge(client: TestClient) -> None:
    _demo(client)
    body = client.post(
        "/api/interview/start",
        json={"role": "Backend Engineer", "question_count": 2, "voice": False},
    ).json()
    session = body["session"]

    answers = [
        (
            "I would measure the system with logs, metrics and traces, then mitigate "
            "the incident, roll back the bad deploy and monitor latency until it is stable."
        ),
        (
            "I would model the access patterns first, compare consistency and query "
            "needs, then choose SQL for transactions or NoSQL for scale and schema "
            "flexibility."
        ),
    ]
    last = None
    for index, text in enumerate(answers):
        last = client.post(
            "/api/interview/answer",
            json={"session_id": session["id"], "question_index": index, "answer": text},
        )
        assert last.status_code == 200

    assert last is not None
    result = last.json()["result"]
    assert result["completed"] is True
    assert result["completion_bonus"] == interview.XP_SESSION_COMPLETE
    assert result["next_index"] is None
    assert 0 <= result["overall_score"] <= 100
    assert "Interview Ready" in result["new_badges"]

    saved = last.json()["session"]
    assert saved["completed"] is True
    assert len(saved["answers"]) == 2


def test_unknown_session_and_bad_index(client: TestClient) -> None:
    _demo(client)
    missing = client.post(
        "/api/interview/answer",
        json={"session_id": "does-not-exist", "question_index": 0, "answer": "hello"},
    )
    assert missing.status_code == 404

    session = client.post(
        "/api/interview/start",
        json={"role": "Backend Engineer", "question_count": 1},
    ).json()["session"]
    bad = client.post(
        "/api/interview/answer",
        json={"session_id": session["id"], "question_index": 99, "answer": "hello"},
    )
    assert bad.status_code == 400


def test_interview_requires_auth(client: TestClient) -> None:
    assert client.post("/api/interview/start", json={}).status_code == 401


# ---------------------------------------------------------------------------
# Voice endpoints
# ---------------------------------------------------------------------------


def test_voice_capabilities_shape(client: TestClient) -> None:
    _demo(client)
    caps = client.get("/api/interview/voice").json()
    assert set(caps) >= {"stt", "tts", "tts_provider", "voices", "max_seconds"}
    assert isinstance(caps["stt"], bool)
    assert isinstance(caps["tts"], bool)
    ids = [item["id"] for item in caps["voices"]]
    assert "aria" in ids


def test_speak_returns_audio_bytes(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    _demo(client)

    async def fake_synthesize(text: str, voice_id: str | None = None) -> tuple[bytes, str, str]:
        assert text
        return b"RIFFfake-wave", "audio/wav", "fake"

    monkeypatch.setattr("server.app.voice.synthesize", fake_synthesize)
    res = client.post("/api/interview/speak", json={"text": "Hello there", "voice": "aria"})
    assert res.status_code == 200
    assert res.content == b"RIFFfake-wave"
    assert res.headers["content-type"].startswith("audio/wav")
    assert res.headers["x-voice-provider"] == "fake"

    empty = client.post("/api/interview/speak", json={"text": "   "})
    assert empty.status_code == 400


def test_speak_falls_back_to_local_engine(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Edge TTS is online; when it fails the offline engine must still answer."""

    _demo(client)

    async def boom(text: str, voice: str) -> bytes:
        raise RuntimeError("offline")

    monkeypatch.setattr("server.voice._edge_synthesize", boom)
    if shutil.which("espeak-ng") is None and shutil.which("espeak") is None:
        pytest.skip("no local text-to-speech binary")
    res = client.post("/api/interview/speak", json={"text": "Local voice test"})
    assert res.status_code == 200
    assert res.content[:4] == b"RIFF"
    assert res.headers["x-voice-provider"] == "espeak"


def test_transcribe_rejects_tiny_clip(client: TestClient) -> None:
    _demo(client)
    res = client.post(
        "/api/interview/transcribe",
        content=b"x" * 200,
        headers={"Content-Type": "audio/webm"},
    )
    assert res.status_code == 400


@pytest.mark.skipif(
    not voice.stt_ready(), reason="faster-whisper is not installed"
)
def test_transcribe_round_trip_optional(client: TestClient) -> None:
    """Slow opt-in test: synth a clip with espeak and transcribe it.

    Run with ``SKILLFORCE_TEST_VOICE=1`` once the Whisper model is cached.
    """

    import os
    import subprocess
    import tempfile

    if os.environ.get("SKILLFORCE_TEST_VOICE") != "1":
        pytest.skip("set SKILLFORCE_TEST_VOICE=1 to run the Whisper round trip")
    binary = shutil.which("espeak-ng") or shutil.which("espeak")
    if binary is None:
        pytest.skip("no local text-to-speech binary")

    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "clip.wav"
        subprocess.run(
            [binary, "-v", "en-us", "-s", "150", "-w", str(wav), "The quick brown fox jumps over the lazy dog."],
            check=True,
            timeout=30,
        )
        audio = wav.read_bytes()

    _demo(client)
    res = client.post(
        "/api/interview/transcribe",
        content=audio,
        headers={"Content-Type": "audio/wav"},
    )
    assert res.status_code == 200
    text = res.json()["text"].lower()
    assert "brown" in text or "fox" in text
