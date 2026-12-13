"""Career and skill catalogue built from the curated data files.

Career paths come from ``data/roles.json`` and skill entries from
``data/resources.json``. The catalogue is read-only and deterministic, so it
can be cached for the lifetime of the process.
"""

from __future__ import annotations

import re
from functools import lru_cache
from typing import Literal

from pydantic import BaseModel, Field

from data.loader import _resources_payload, _role_records

_SLUG_RE = re.compile(r"[^a-z0-9]+")

_ROLE_CATEGORY = {
    "full-stack-developer": "Engineering",
    "data-analyst": "Data & AI",
    "ml-engineer": "Data & AI",
    "cybersecurity-analyst": "Security",
    "devops-engineer": "Infrastructure",
}

_ROLE_EMOJI = {
    "full-stack-developer": "🚀",
    "data-analyst": "📊",
    "ml-engineer": "🤖",
    "cybersecurity-analyst": "🛡️",
    "devops-engineer": "⚙️",
}

_SKILL_CATEGORY = {
    "HTML": "Web",
    "CSS": "Web",
    "JavaScript": "Web",
    "React": "Web",
    "Node.js": "Web",
    "REST APIs": "Web",
    "Git": "Engineering",
    "Java": "Engineering",
    "Python": "Programming",
    "SQL": "Data & AI",
    "Pandas": "Data & AI",
    "NumPy": "Data & AI",
    "Data Visualization": "Data & AI",
    "Statistics": "Data & AI",
    "Data Cleaning": "Data & AI",
    "Spreadsheets": "Data & AI",
    "Power BI": "Data & AI",
    "Machine Learning": "Data & AI",
    "Deep Learning": "Data & AI",
    "Linear Algebra": "Data & AI",
    "MLOps": "Data & AI",
    "Docker": "Infrastructure",
    "Kubernetes": "Infrastructure",
    "CI/CD": "Infrastructure",
    "Terraform": "Infrastructure",
    "Cloud Platforms": "Infrastructure",
    "Monitoring": "Infrastructure",
    "Linux": "Infrastructure",
    "Networking": "Security",
    "Security Fundamentals": "Security",
    "SIEM": "Security",
    "Incident Response": "Security",
    "Cryptography": "Security",
    "Web Security": "Security",
}

_SKILL_EMOJI = {
    "Web": "🌐",
    "Programming": "🐍",
    "Data & AI": "📈",
    "Infrastructure": "🧱",
    "Security": "🔐",
    "Engineering": "🛠️",
    "Skills": "🔧",
}


class CatalogItem(BaseModel):
    id: str
    type: Literal["career", "skill"]
    title: str
    description: str = ""
    category: str = "Skills"
    difficulty: str = "Beginner"
    estimated_hours: int = 0
    xp_reward: int = 100
    emoji: str = "💼"
    skills: list[str] = Field(default_factory=list)
    target_role: str | None = None


class CatalogResponse(BaseModel):
    items: list[CatalogItem]
    total: int
    categories: list[str]


def _slug(value: str) -> str:
    return _SLUG_RE.sub("-", value.strip().lower()).strip("-") or "item"


def _difficulty(levels: list[int]) -> str:
    peak = max(levels) if levels else 1
    if peak >= 5:
        return "Advanced"
    if peak >= 4:
        return "Intermediate"
    return "Beginner"


@lru_cache(maxsize=1)
def build_catalog() -> tuple[CatalogItem, ...]:
    items: list[CatalogItem] = []
    role_skill_categories: dict[str, str] = {}

    for record in _role_records():
        skills = [
            str(skill.get("skill", "")).strip()
            for skill in record.get("skills", [])
            if isinstance(skill, dict) and str(skill.get("skill", "")).strip()
        ]
        levels = [
            int(skill.get("level_required", 3))
            for skill in record.get("skills", [])
            if isinstance(skill, dict)
        ]
        role_id = str(record.get("id") or _slug(record.get("role", "")))
        category = _ROLE_CATEGORY.get(role_id, "Engineering")
        for skill in skills:
            role_skill_categories.setdefault(skill, category)

        items.append(
            CatalogItem(
                id=role_id,
                type="career",
                title=str(record.get("role", "Career")),
                description=str(record.get("summary", "")),
                category=category,
                difficulty=_difficulty(levels),
                estimated_hours=max(8, len(skills) * 6),
                xp_reward=200 + len(skills) * 40,
                emoji=_ROLE_EMOJI.get(role_id, "💼"),
                skills=skills,
                target_role=str(record.get("role", "")),
            )
        )

    skill_names = sorted((_resources_payload().get("skills") or {}).keys(), key=str.casefold)
    for name in skill_names:
        category = _SKILL_CATEGORY.get(name, role_skill_categories.get(name, "Skills"))
        items.append(
            CatalogItem(
                id=f"skill-{_slug(name)}",
                type="skill",
                title=name,
                description=f"Build practical, job-ready {name} skills with guided lessons.",
                category=category,
                difficulty="Beginner",
                estimated_hours=6,
                xp_reward=80,
                emoji=_SKILL_EMOJI.get(category, "🔧"),
                skills=[name],
                target_role=None,
            )
        )

    return tuple(items)


def catalog_categories() -> list[str]:
    categories = sorted({item.category for item in build_catalog()}, key=str.casefold)
    return ["All", *categories]


def search_catalog(
    q: str | None = None,
    category: str | None = None,
    type: str | None = None,
) -> CatalogResponse:
    items = list(build_catalog())
    query = (q or "").strip().casefold()
    if query:
        items = [
            item
            for item in items
            if query in item.title.casefold()
            or query in item.description.casefold()
            or any(query in skill.casefold() for skill in item.skills)
        ]
    if category and category != "All":
        target = category.casefold()
        items = [item for item in items if item.category.casefold() == target]
    if type and type != "all":
        target = "career" if type in {"career", "career_path"} else "skill"
        items = [item for item in items if item.type == target]

    return CatalogResponse(
        items=items,
        total=len(items),
        categories=catalog_categories(),
    )
