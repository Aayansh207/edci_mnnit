"""Data models and schema validation for Job Description (JD) parsing output."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Optional


@dataclass
class LocationInfo:
    """Normalized job location and work mode."""

    city: Optional[str] = None
    work_mode: Optional[str] = None


@dataclass
class ExperienceRequirement:
    """Normalized years of experience and seniority level."""

    minimum_years: Optional[float | int] = None
    maximum_years: Optional[float | int] = None
    experience_level: Optional[str] = None


@dataclass
class SkillsRequirement:
    """Skills split into mandatory (required) vs preferred (nice-to-have)."""

    required: list[str] = field(default_factory=list)
    preferred: list[str] = field(default_factory=list)


@dataclass
class JobDescriptionProfile:
    """Structured, normalized representation of a parsed Job Description."""

    job_title: Optional[str] = None
    company: Optional[str] = None
    location: LocationInfo = field(default_factory=LocationInfo)
    employment_type: Optional[str] = None
    experience: ExperienceRequirement = field(default_factory=ExperienceRequirement)
    education: list[str] = field(default_factory=list)
    education_level: int = 0
    education_level_label: str = "Unspecified"
    skills: SkillsRequirement = field(default_factory=SkillsRequirement)
    certifications: list[str] = field(default_factory=list)
    responsibilities: list[str] = field(default_factory=list)
    salary: Optional[str] = None

    def validate(self) -> None:
        """Enforce schema invariants and deduplicate skills across required/preferred."""
        if (
            self.experience.minimum_years is not None
            and self.experience.maximum_years is not None
            and self.experience.minimum_years > self.experience.maximum_years
        ):
            self.experience.minimum_years, self.experience.maximum_years = (
                self.experience.maximum_years,
                self.experience.minimum_years,
            )

        req_seen: set[str] = set()
        clean_req: list[str] = []
        for s in self.skills.required:
            val = s.strip()
            if val and val.casefold() not in req_seen:
                req_seen.add(val.casefold())
                clean_req.append(val)
        self.skills.required = clean_req

        pref_seen: set[str] = set()
        clean_pref: list[str] = []
        for s in self.skills.preferred:
            val = s.strip()
            if val and val.casefold() not in req_seen and val.casefold() not in pref_seen:
                pref_seen.add(val.casefold())
                clean_pref.append(val)
        self.skills.preferred = clean_pref

    def to_dict(self) -> dict[str, Any]:
        """Validate and serialize the parsed JD profile into a JSON-ready dictionary."""
        self.validate()
        return asdict(self)
