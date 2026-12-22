"""Zero-shot Job Description (JD) Parser package powered by GLiNER 2.5."""

from src.jd.models import (
    ExperienceRequirement,
    JobDescriptionProfile,
    LocationInfo,
    SkillsRequirement,
)
from src.jd.parser import (
    JobDescriptionParser,
    parse_job_description,
    parse_job_description_file,
)

__all__ = [
    "ExperienceRequirement",
    "JobDescriptionParser",
    "JobDescriptionProfile",
    "LocationInfo",
    "SkillsRequirement",
    "parse_job_description",
    "parse_job_description_file",
]
