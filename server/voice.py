"""Server-side speech so voice interviews work in any browser.

Two directions:

* **STT** — :func:`transcribe` runs `faster-whisper` locally on CPU (the model
  downloads once on first use). No API key, no per-request cost.
* **TTS** — :func:`synthesize` tries Edge neural voices first (free, no key,
  needs network) and falls back to the local ``espeak-ng`` binary offline.

Both return bytes to the browser, so the client needs no Web Speech API and
behaves identically in Chrome, Safari, Firefox and mobile browsers.
"""

from __future__ import annotations

import asyncio
import hashlib
import importlib.util
import os
import re
import shutil
import subprocess
import tempfile
import threading
from collections import OrderedDict
from pathlib import Path
from typing import Any

WHISPER_MODEL = os.environ.get("SKILLFORCE_WHISPER_MODEL", "tiny.en")
MAX_AUDIO_BYTES = 20 * 1024 * 1024
MAX_SPEECH_CHARS = 700
CACHE_LIMIT = 32

# Public voice ids -> (Edge voice name, human label, espeak locale)
VOICES: dict[str, tuple[str, str, str]] = {
    "aria": ("en-US-AriaNeural", "Aria — US female", "en-us"),
    "jenny": ("en-US-JennyNeural", "Jenny — US female", "en-us"),
    "guy": ("en-US-GuyNeural", "Guy — US male", "en-us"),
    "sonia": ("en-GB-SoniaNeural", "Sonia — UK female", "en-gb"),
    "ryan": ("en-GB-RyanNeural", "Ryan — UK male", "en-gb"),
}
DEFAULT_VOICE = "aria"

_model: Any | None = None
_model_lock = threading.Lock()
_cache: "OrderedDict[str, tuple[bytes, str, str]]" = OrderedDict()

_MARKDOWN_RE = re.compile(r"[*_`#>|]+")


# ---------------------------------------------------------------------------
# Capability probing
# ---------------------------------------------------------------------------


def _has_module(name: str) -> bool:
    try:
        return importlib.util.find_spec(name) is not None
    except (ImportError, ValueError):  # pragma: no cover - defensive
        return False


def stt_ready() -> bool:
    return _has_module("faster_whisper")


def _espeak_binary() -> str | None:
    return shutil.which("espeak-ng") or shutil.which("espeak")


def tts_ready() -> bool:
    return _has_module("edge_tts") or _espeak_binary() is not None


def capabilities() -> dict[str, Any]:
    """Report what this server can do, so the UI can hide dead controls."""

    if _has_module("edge_tts"):
        provider = "edge"
    elif _espeak_binary():
        provider = "espeak"
    else:
        provider = "none"
    return {
        "stt": stt_ready(),
        "tts": tts_ready(),
        "tts_provider": provider,
        "model": WHISPER_MODEL,
        "max_seconds": 90,
        "max_chars": MAX_SPEECH_CHARS,
        "voices": [
            {"id": voice_id, "label": label}
            for voice_id, (_edge, label, _locale) in VOICES.items()
        ],
    }


# ---------------------------------------------------------------------------
# Speech to text
# ---------------------------------------------------------------------------


def _load_model() -> Any:
    global _model
    if _model is None:
        with _model_lock:
            if _model is None:
                from faster_whisper import WhisperModel

                _model = WhisperModel(WHISPER_MODEL, device="cpu", compute_type="int8")
    return _model


def _decode_audio(data: bytes) -> Any:
    """Decode any recorded container to 16 kHz mono float32 via ffmpeg.

    faster-whisper's bundled ``av`` decoder broke with newer PyAV releases, so
    we decode ourselves and hand the model a numpy array. The system ``ffmpeg``
    binary handles webm/opus (Chrome), mp4/aac (Safari) and ogg (Firefox).
    """

    import numpy as np

    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg:
        proc = subprocess.run(
            [
                ffmpeg,
                "-nostdin",
                "-v",
                "error",
                "-i",
                "pipe:0",
                "-f",
                "f32le",
                "-ac",
                "1",
                "-ar",
                "16000",
                "pipe:1",
            ],
            input=data,
            capture_output=True,
            timeout=60,
        )
        if proc.returncode == 0 and proc.stdout:
            return np.frombuffer(proc.stdout, dtype=np.float32).copy()
    raise ValueError("Could not decode that recording — try recording again.")


def transcribe(data: bytes, language: str = "en") -> dict[str, Any]:
    """Transcribe a recorded clip (webm/ogg/wav/mp4) to text."""

    if not data:
        raise ValueError("No audio received.")
    if len(data) > MAX_AUDIO_BYTES:
        raise ValueError("Recording is too large — keep it under 20 MB.")
    if not stt_ready():  # pragma: no cover - exercised only without the extra
        raise RuntimeError("Speech recognition is not installed on the server.")

    model = _load_model()
    audio = _decode_audio(data)
    segments, info = model.transcribe(
        audio,
        language=language or None,
        beam_size=1,
        vad_filter=True,
        condition_on_previous_text=False,
    )
    text = " ".join(segment.text.strip() for segment in segments).strip()

    return {
        "text": text,
        "duration": round(float(getattr(info, "duration", 0.0)), 2),
        "language": getattr(info, "language", language or "en"),
        "provider": f"faster-whisper:{WHISPER_MODEL}",
    }


# ---------------------------------------------------------------------------
# Text to speech
# ---------------------------------------------------------------------------


def _clean_text(text: str) -> str:
    cleaned = _MARKDOWN_RE.sub(" ", text or "")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) > MAX_SPEECH_CHARS:
        clipped = cleaned[:MAX_SPEECH_CHARS]
        if " " in clipped:
            clipped = clipped.rsplit(" ", 1)[0]
        cleaned = clipped.rstrip(" ,;:") + "."
    return cleaned


async def _edge_synthesize(text: str, voice: str) -> bytes:
    import edge_tts

    communicate = edge_tts.Communicate(text, voice)
    buffer = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            buffer.extend(chunk["data"])
    if not buffer:
        raise RuntimeError("Edge TTS returned no audio.")
    return bytes(buffer)


def _espeak_synthesize(text: str, locale: str) -> bytes:
    binary = _espeak_binary()
    if binary is None:
        raise RuntimeError("No text-to-speech engine available.")
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "speech.wav"
        subprocess.run(
            [binary, "-v", locale, "-s", "165", "-w", str(out), text],
            check=True,
            timeout=25,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return out.read_bytes()


def _cache_store(key: str, value: tuple[bytes, str, str]) -> None:
    _cache[key] = value
    _cache.move_to_end(key)
    while len(_cache) > CACHE_LIMIT:
        _cache.popitem(last=False)


async def synthesize(text: str, voice: str | None = None) -> tuple[bytes, str, str]:
    """Return ``(audio_bytes, mime_type, provider)`` for the given text."""

    cleaned = _clean_text(text)
    if not cleaned:
        raise ValueError("Nothing to speak.")

    voice_id = (voice or DEFAULT_VOICE).lower()
    if voice_id not in VOICES:
        voice_id = DEFAULT_VOICE
    edge_voice, _label, locale = VOICES[voice_id]

    key = hashlib.sha256(f"{voice_id}\x00{cleaned}".encode()).hexdigest()
    cached = _cache.get(key)
    if cached is not None:
        _cache.move_to_end(key)
        return cached

    result: tuple[bytes, str, str] | None = None
    if _has_module("edge_tts"):
        try:
            audio = await asyncio.wait_for(_edge_synthesize(cleaned, edge_voice), timeout=10)
            result = (audio, "audio/mpeg", "edge")
        except Exception:  # noqa: BLE001 - fall back to the offline engine
            result = None

    if result is None:
        audio = await asyncio.to_thread(_espeak_synthesize, cleaned, locale)
        result = (audio, "audio/wav", "espeak")

    _cache_store(key, result)
    return result
