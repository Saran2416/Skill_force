"""Profile parsing helpers and dictionaries for the Profile form."""

from __future__ import annotations

import json
import re
from pathlib import Path

from contracts.schemas import AppState, Skill

_DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def _load_skill_dictionary() -> list[str]:
    skills: set[str] = set()
    try:
        resources = json.loads((_DATA_DIR / "resources.json").read_text(encoding="utf-8"))
        skills.update((resources.get("skills") or {}).keys())
    except Exception:
        pass
    try:
        roles = json.loads((_DATA_DIR / "roles.json").read_text(encoding="utf-8"))
        for role in roles.get("roles", []):
            for item in role.get("skills", role.get("requirements", [])):
                name = item.get("skill") or item.get("name")
                if name:
                    skills.add(str(name))
    except Exception:
        pass
    if not skills:
        skills.update(
            [
                "Python",
                "SQL",
                "JavaScript",
                "HTML",
                "CSS",
                "React",
                "Node.js",
                "Git",
                "REST APIs",
                "Pandas",
                "Spreadsheets",
                "Data Visualization",
                "Statistics",
                "Machine Learning",
                "Docker",
                "Linux",
            ]
        )
    return sorted(skills, key=lambda s: s.lower())


def _load_cert_dictionary() -> list[str]:
    certs: set[str] = set()
    try:
        roles = json.loads((_DATA_DIR / "roles.json").read_text(encoding="utf-8"))
        for role in roles.get("roles", []):
            for cert in role.get("certs", []):
                if cert:
                    certs.add(str(cert))
    except Exception:
        pass
    certs.update(
        [
            "AWS Certified Cloud Practitioner",
            "Microsoft Certified: Azure Fundamentals",
            "Google Data Analytics Professional Certificate",
            "CompTIA Security+",
            "CompTIA Network+",
            "Certified Kubernetes Administrator (CKA)",
        ]
    )
    return sorted(certs, key=lambda s: s.lower())


KNOWN_SKILLS = _load_skill_dictionary()
KNOWN_CERTS = _load_cert_dictionary()


def parse_skills_input(text: str, existing_skills: list[Skill] | None = None) -> list[Skill]:
    """Parse free-text skill input into a list of Skill objects.

    Accepts newline- or comma-separated entries such as:
      Python: 3
      SQL: 4
      HTML
      React (3)
    """
    existing_map = {
        s.name.strip().casefold(): s.level for s in (existing_skills or [])
    }
    skills: list[Skill] = []
    seen: set[str] = set()

    # Split by newlines or commas
    tokens = re.split(r"[\n,]+", text)
    for raw in tokens:
        token = raw.strip()
        if not token:
            continue

        # Look for "Name: Level" or "Name (Level)" or bare "Name"
        match = re.match(r"^([^:()]+?)(?:[:(]\s*(\d+)\s*\)?)?$", token)
        if not match:
            continue

        name = match.group(1).strip()
        level_str = match.group(2)
        norm_key = name.casefold()

        if not name or norm_key in seen:
            continue
        seen.add(norm_key)

        if level_str is not None:
            level = max(0, min(5, int(level_str)))
        elif norm_key in existing_map:
            level = existing_map[norm_key]
        else:
            level = 3

        skills.append(Skill(name=name, level=level, source="user"))

    return skills


def parse_list_input(text: str) -> list[str]:
    """Parse newline- or comma-separated text into a clean list of strings."""
    items: list[str] = []
    seen: set[str] = set()
    for token in re.split(r"[\n,]+", text):
        clean = token.strip()
        if clean and clean.casefold() not in seen:
            seen.add(clean.casefold())
            items.append(clean)
    return items


def profile_complete(state: AppState) -> bool:
    """A profile is complete once name and target role are set.

    Skills are optional; with none, the roadmap is personalized from scratch.
    """
    profile = state.profile
    has_target = bool((profile.target_role or "").strip())
    has_name = bool((profile.name or "").strip())
    return has_target and has_name
