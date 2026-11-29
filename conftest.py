"""Pytest configuration: keep the suite offline and deterministic.

These values must be set before test modules import ``server.app`` because
``FIXTURE_MODE`` is read once at import time.
"""

from __future__ import annotations

import os

os.environ["UI_FIXTURE"] = "1"
os.environ["USE_MOCK_LLM"] = "1"
os.environ.pop("SKILLFORCE_AUTH_USER", None)
