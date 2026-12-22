"""Step 18a: Multi-domain JD-Candidate dataset builder with zero-leakage JD-group splits."""

from __future__ import annotations

import json
import random
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from src.jd.models import ExperienceRequirement, JobDescriptionProfile, LocationInfo, SkillsRequirement
from src.matching.embedder import SEMANTIC_SKILL_THRESHOLD, SemanticEmbedder
from src.matching.features import FEATURE_NAMES, extract_pair_features
from src.profile.normalizer import degree_level_name

# Ten realistic occupational domains with synonym variants so semantic transfer matters.
DOMAIN_TEMPLATES: List[Dict[str, Any]] = [
    {
        "domain": "ml_genai",
        "titles": ["Machine Learning Engineer", "ML & GenAI Engineer", "Applied AI Scientist"],
        "core_skills": ["Python", "PyTorch", "Transformers", "SQL", "FastAPI", "Docker", "RAG", "Qdrant"],
        "alt_skills": ["TensorFlow", "Scikit-learn", "Hugging Face Transformers", "LangChain", "PostgreSQL", "REST APIs", "MLflow", "XGBoost"],
        "pref_skills": ["Kubernetes", "LightGBM", "React", "TypeScript", "AWS"],
        "certs": ["AWS Certified Machine Learning Specialty", "TensorFlow Developer Certificate"],
        "specs": ["Computer Science", "Artificial Intelligence", "Data Science", "Machine Learning"],
        "projects": ["RAG Document Assistant", "Real-Time Computer Vision Pipeline", "LLM Fine-Tuning Service"],
    },
    {
        "domain": "python_backend",
        "titles": ["Python Backend Developer", "Backend Software Engineer", "API Platform Engineer"],
        "core_skills": ["Python", "FastAPI", "Django", "PostgreSQL", "REST APIs", "Docker", "Redis", "Git"],
        "alt_skills": ["Flask", "SQL", "MySQL", "Microservices", "Celery", "Linux", "Unit Testing"],
        "pref_skills": ["Kubernetes", "AWS", "Terraform", "GraphQL", "CI/CD"],
        "certs": ["AWS Certified Developer Associate"],
        "specs": ["Computer Science", "Information Technology", "Software Engineering"],
        "projects": ["Distributed Task Queue Service", "High-Throughput Payment API", "Auth Microservice"],
    },
    {
        "domain": "frontend_web",
        "titles": ["Frontend Web Developer", "UI Engineer", "Frontend Web Designer & Developer"],
        "core_skills": ["HTML", "CSS", "JavaScript", "TypeScript", "React", "SASS", "Responsive Design"],
        "alt_skills": ["HTML5", "React.js", "Next.js", "Tailwind CSS", "Redux", "jQuery", "Figma", "UX"],
        "pref_skills": ["REST APIs", "Agile Scrum", "GraphQL", "Jest", "Accessibility"],
        "certs": ["Meta Front-End Developer Certificate"],
        "specs": ["Computer Science", "Web Design", "Human-Computer Interaction"],
        "projects": ["Design System Component Library", "Interactive Analytics Dashboard", "Accessible E-Commerce UI"],
    },
    {
        "domain": "fullstack_js",
        "titles": ["Full-Stack Developer", "Full-Stack JavaScript Engineer", "MERN Stack Developer"],
        "core_skills": ["JavaScript", "TypeScript", "React", "Node.js", "Express.js", "MongoDB", "SQL"],
        "alt_skills": ["React.js", "Next.js", "PostgreSQL", "REST APIs", "Docker", "HTML5", "CSS"],
        "pref_skills": ["Redis", "AWS", "CI/CD", "GraphQL", "Tailwind CSS"],
        "certs": ["AWS Certified Cloud Practitioner"],
        "specs": ["Computer Science", "Information Technology", "Computer Applications"],
        "projects": ["SaaS Collaboration Workspace", "Real-Time Chat & Kanban Platform"],
    },
    {
        "domain": "data_engineering",
        "titles": ["Data Engineer", "Analytics & ETL Engineer", "Big Data Platform Engineer"],
        "core_skills": ["Python", "SQL", "Apache Spark", "Airflow", "Snowflake", "PostgreSQL", "Docker"],
        "alt_skills": ["PySpark", "Kafka", "AWS", "Pandas", "BigQuery", "ETL Pipelines", "dbt"],
        "pref_skills": ["Kubernetes", "Terraform", "Scala", "Power BI", "CI/CD"],
        "certs": ["Google Professional Data Engineer", "Databricks Certified Data Engineer"],
        "specs": ["Data Engineering", "Computer Science", "Statistics"],
        "projects": ["Streaming Clickstream Lakehouse", "Automated Warehouse Ingestion DAGs"],
    },
    {
        "domain": "cloud_devops",
        "titles": ["DevOps Engineer", "Site Reliability Engineer", "Cloud Infrastructure Engineer"],
        "core_skills": ["Docker", "Kubernetes", "AWS", "Terraform", "Linux", "CI/CD", "Python"],
        "alt_skills": ["Containerization", "GitHub Actions", "Jenkins", "Ansible", "Bash", "Prometheus", "GCP"],
        "pref_skills": ["Helm", "Grafana", "Go", "PostgreSQL", "Security Compliance"],
        "certs": ["CKA Certified Kubernetes Administrator", "AWS Solutions Architect Associate"],
        "specs": ["Cloud Computing", "Computer Science", "Systems Engineering"],
        "projects": ["Multi-Region EKS GitOps Platform", "Zero-Downtime Blue-Green Pipeline"],
    },
    {
        "domain": "data_analytics",
        "titles": ["Data Analyst", "Business Intelligence Analyst", "Product Analyst"],
        "core_skills": ["SQL", "Python", "Pandas", "Power BI", "Excel", "Data Visualization", "Statistics"],
        "alt_skills": ["Tableau", "NumPy", "A/B Testing", "PostgreSQL", "Data Cleaning", "Dashboards"],
        "pref_skills": ["Snowflake", "Scikit-learn", "Looker", "Git", "dbt"],
        "certs": ["Microsoft Power BI Data Analyst Associate"],
        "specs": ["Statistics", "Mathematics", "Economics", "Data Analytics"],
        "projects": ["Customer Churn Cohort Dashboard", "Pricing Experimentation Funnel Analysis"],
    },
    {
        "domain": "java_enterprise",
        "titles": ["Java Backend Developer", "Senior Java Engineer", "Spring Boot Microservices Engineer"],
        "core_skills": ["Java", "Spring Boot", "SQL", "PostgreSQL", "REST APIs", "Microservices", "Docker"],
        "alt_skills": ["Hibernate", "Maven", "Kafka", "Redis", "JUnit", "Git", "MySQL"],
        "pref_skills": ["Kubernetes", "AWS", "React", "CI/CD", "Oracle"],
        "certs": ["Oracle Certified Professional Java SE"],
        "specs": ["Computer Science", "Software Engineering", "Information Technology"],
        "projects": ["Core Banking Ledger Service", "Order Management Microservice"],
    },
    {
        "domain": "cybersecurity",
        "titles": ["Security Engineer", "Application Security Analyst", "SOC & Cloud Security Engineer"],
        "core_skills": ["Network Security", "Linux", "Python", "SIEM", "Vulnerability Assessment", "IAM"],
        "alt_skills": ["OWASP", "Penetration Testing", "AWS Security", "Firewalls", "Incident Response", "Bash"],
        "pref_skills": ["Docker", "Kubernetes", "Terraform", "Cloud Computing"],
        "certs": ["CompTIA Security+", "Certified Ethical Hacker"],
        "specs": ["Cybersecurity", "Information Security", "Computer Science"],
        "projects": ["Automated SAST/DAST CI Gate", "Cloud IAM Drift Auditor"],
    },
    {
        "domain": "mechanical_cad",
        "titles": ["Mechanical Design Engineer", "CAD & Product Engineer", "CAE Simulation Engineer"],
        "core_skills": ["SolidWorks", "AutoCAD", "ANSYS", "CAD", "GD&T", "Thermodynamics"],
        "alt_skills": ["CATIA", "Finite Element Analysis", "MATLAB", "3D Modeling", "Manufacturing Processes"],
        "pref_skills": ["Python", "Robotics", "CNC Machining", "Six Sigma"],
        "certs": ["CSWP Certified SolidWorks Professional"],
        "specs": ["Mechanical Engineering", "Mechatronics", "Aerospace Engineering"],
        "projects": ["Thermal Heat Sink FEA Optimization", "Autonomous Rover Chassis Design"],
    },
]

DEFAULT_RANKING_DATA_DIR = Path("data/ranking")

_CITIES = [
    ("Bengaluru, India", "Hybrid"),
    ("Hyderabad, India", "On-site"),
    ("Pune, India", "Remote"),
    ("Delhi NCR, India", "Hybrid"),
    ("Mumbai, India", "On-site"),
]
_EDU_REQS = [
    (2, ["Bachelor's degree in relevant field"]),
    (2, ["Bachelor's or Master's degree"]),
    (3, ["Master's degree preferred or required"]),
    (1, ["Diploma or Bachelor's degree"]),
]


@dataclass
class RankingDatasetSplit:
    X_train: np.ndarray
    y_score_train: np.ndarray
    y_rel_train: np.ndarray
    groups_train: List[int]
    jd_ids_train: List[str]

    X_test: np.ndarray
    y_score_test: np.ndarray
    y_rel_test: np.ndarray
    groups_test: List[int]
    jd_ids_test: List[str]


def _oracle_fit_score(vec: np.ndarray, rng: random.Random) -> float:
    """Realistic non-linear ATS rubric mapping the 15 features to a [0, 100] reference score."""
    (
        req_exact,
        req_cov,
        req_mean_sim,
        pref_exact,
        pref_cov,
        skill_prec,
        exp_ratio,
        meets_exp,
        exp_gap,
        edu_ratio,
        edu_field,
        desig_sim,
        prof_sim,
        cert_ratio,
        loc_compat,
    ) = [float(x) for x in vec]

    # Core technical alignment (0..54): coverage + exactness bonus + soft semantic density
    skill_block = 36.0 * req_cov + 10.0 * req_exact + 8.0 * req_mean_sim

    # Preferred + precision focus (0..13)
    pref_focus_block = 6.0 * pref_cov + 3.0 * pref_exact + 4.0 * skill_prec

    # Experience adequacy (0..16), gated if candidate has almost zero domain overlap
    domain_gate = 0.25 if req_cov < 0.25 else (0.65 if req_cov < 0.50 else 1.0)
    exp_score = (9.0 * min(exp_ratio, 1.25) / 1.25 + 5.0 * meets_exp + 2.0 * ((exp_gap + 1.0) / 2.0)) * domain_gate

    # Education + role/profile + certs + location (0..17)
    edu_block = 4.5 * min(edu_ratio, 1.0) + 2.5 * edu_field
    role_block = 4.0 * desig_sim + 3.5 * prof_sim
    misc_block = 1.5 * cert_ratio + 1.0 * loc_compat

    raw = skill_block + pref_focus_block + exp_score + edu_block + role_block + misc_block
    # Interaction penalty for severe required-skill deficit (<30% coverage)
    if req_cov < 0.30:
        raw *= 0.65
    elif meets_exp < 0.5 and req_cov >= 0.70:
        # Slight penalty for junior with strong skills but short tenure
        raw -= 3.0

    noisy = raw + rng.gauss(0.0, 1.4)
    return float(np.clip(noisy, 0.0, 100.0))


def _score_to_relevance(score: float) -> int:
    if score >= 80.0:
        return 4
    if score >= 65.0:
        return 3
    if score >= 48.0:
        return 2
    if score >= 30.0:
        return 1
    return 0


def _sample_jd(dom_idx: int, jd_num: int, rng: random.Random) -> Tuple[str, JobDescriptionProfile]:
    dom = DOMAIN_TEMPLATES[dom_idx]
    title = rng.choice(dom["titles"])
    n_req = rng.randint(5, len(dom["core_skills"]))
    req = rng.sample(dom["core_skills"], n_req)
    n_pref = rng.randint(2, min(4, len(dom["pref_skills"])))
    pref = rng.sample(dom["pref_skills"], n_pref)
    min_yoe = rng.choice([0, 1, 2, 3, 5])
    city, mode = rng.choice(_CITIES)
    edu_lvl, edu_txt = rng.choice(_EDU_REQS)
    certs = rng.sample(dom["certs"], rng.randint(0, 1))
    jd = JobDescriptionProfile(
        job_title=title,
        company=f"Company_{jd_num}",
        location=LocationInfo(city=city, work_mode=mode),
        employment_type="Full-time",
        experience=ExperienceRequirement(
            minimum_years=min_yoe,
            maximum_years=min_yoe + 3 if min_yoe > 0 else 2,
            experience_level="Entry-level" if min_yoe <= 1 else ("Mid-level" if min_yoe <= 3 else "Senior"),
        ),
        education=edu_txt,
        education_level=edu_lvl,
        education_level_label=degree_level_name(edu_lvl),
        skills=SkillsRequirement(required=req, preferred=pref),
        certifications=certs,
        responsibilities=[f"Design and build production {title} solutions using {', '.join(req[:3])}."],
    )
    jd.validate()
    return f"jd_{jd_num:03d}_{dom['domain']}", jd


def _sample_candidate(
    target_dom_idx: int,
    jd: JobDescriptionProfile,
    tier: str,
    cand_idx: int,
    rng: random.Random,
) -> Dict[str, Any]:
    dom = DOMAIN_TEMPLATES[target_dom_idx]
    other_idx = (target_dom_idx + rng.randint(1, len(DOMAIN_TEMPLATES) - 1)) % len(DOMAIN_TEMPLATES)
    other_dom = DOMAIN_TEMPLATES[other_idx]
    req = list(jd.skills.required)
    pref = list(jd.skills.preferred)
    min_yoe = float(jd.experience.minimum_years or 0)
    req_edu = int(jd.education_level or 2)

    if tier == "strong":
        skills = rng.sample(req, max(1, int(len(req) * rng.uniform(0.75, 1.0))))
        skills += rng.sample(dom["alt_skills"], rng.randint(1, 3))
        skills += rng.sample(pref, rng.randint(1, len(pref)))
        yoe = round(max(0.5, min_yoe + rng.uniform(0.0, 3.0)), 1)
        edu_lvl = min(4, max(req_edu, req_edu + rng.choice([0, 0, 1])))
        desig = [rng.choice(dom["titles"])]
        specs = [rng.choice(dom["specs"])]
        certs = list(jd.certifications) if (jd.certifications and rng.random() < 0.7) else []
        loc = [jd.location.city] if (jd.location.city and rng.random() < 0.65) else [rng.choice(_CITIES)[0]]
        projects = rng.sample(dom["projects"], 1)
    elif tier == "semantic_adjacent":
        # Fewer exact overlaps, strong synonym/alt-skill transfer
        skills = rng.sample(req, max(1, int(len(req) * rng.uniform(0.25, 0.55))))
        skills += rng.sample(dom["alt_skills"], rng.randint(3, min(6, len(dom["alt_skills"]))))
        skills += rng.sample(pref, rng.randint(0, 2))
        yoe = round(max(0.0, min_yoe + rng.uniform(-0.5, 2.0)), 1)
        edu_lvl = req_edu
        desig = [rng.choice(dom["titles"])]
        specs = [rng.choice(dom["specs"])]
        certs = []
        loc = [rng.choice(_CITIES)[0]]
        projects = rng.sample(dom["projects"], 1)
    elif tier == "junior_fresher":
        skills = rng.sample(req, max(1, int(len(req) * rng.uniform(0.45, 0.80))))
        skills += rng.sample(dom["alt_skills"], rng.randint(1, 2))
        yoe = None if rng.random() < 0.55 else 0.5
        edu_lvl = max(2, req_edu)
        desig = []
        specs = [rng.choice(dom["specs"])]
        certs = []
        loc = [rng.choice(_CITIES)[0]]
        projects = rng.sample(dom["projects"], min(2, len(dom["projects"])))
    elif tier == "keyword_stuffer":
        skills = rng.sample(req, max(1, int(len(req) * rng.uniform(0.20, 0.45))))
        # Stuffed with unrelated domains to test anti-stuffing precision
        skills += rng.sample(other_dom["core_skills"], min(5, len(other_dom["core_skills"])))
        skills += rng.sample(other_dom["alt_skills"], min(4, len(other_dom["alt_skills"])))
        yoe = round(max(0.0, min_yoe + rng.uniform(-1.0, 1.0)), 1)
        edu_lvl = max(1, req_edu - rng.choice([0, 1]))
        desig = [rng.choice(other_dom["titles"])]
        specs = [rng.choice(other_dom["specs"])]
        certs = []
        loc = [rng.choice(_CITIES)[0]]
        projects = []
    else:  # mismatch
        skills = rng.sample(other_dom["core_skills"], min(4, len(other_dom["core_skills"])))
        skills += rng.sample(other_dom["alt_skills"], min(3, len(other_dom["alt_skills"])))
        yoe = round(rng.uniform(1.0, 8.0), 1)
        edu_lvl = rng.choice([1, 2, 3])
        desig = [rng.choice(other_dom["titles"])]
        specs = [rng.choice(other_dom["specs"])]
        certs = rng.sample(other_dom["certs"], 1) if rng.random() < 0.3 else []
        loc = [rng.choice(_CITIES)[0]]
        projects = rng.sample(other_dom["projects"], 1)

    dedup_skills = list(dict.fromkeys(skills))
    return {
        "candidate_id": f"cand_{cand_idx:04d}_{tier}",
        "name": f"Candidate {cand_idx}",
        "skills": dedup_skills,
        "years_of_experience": yoe,
        "education_level": edu_lvl,
        "education_level_label": degree_level_name(edu_lvl),
        "degrees": [degree_level_name(edu_lvl)],
        "specializations": specs,
        "designations": desig,
        "projects": projects,
        "certifications": certs,
        "locations": loc,
    }


def build_training_dataset(
    num_jds: int = 120,
    candidates_per_jd: int = 20,
    test_fraction: float = 0.20,
    seed: int = 42,
    embedder: Optional[SemanticEmbedder] = None,
    semantic_threshold: float = SEMANTIC_SKILL_THRESHOLD,
    save_dir: Optional[str | Path] = DEFAULT_RANKING_DATA_DIR,
) -> RankingDatasetSplit:
    """Build grouped JD-candidate 15-D feature dataset with strict JD-level train/test isolation."""
    rng = random.Random(seed)
    emb = embedder or SemanticEmbedder()

    tiers = (
        ["strong"] * 4
        + ["semantic_adjacent"] * 5
        + ["junior_fresher"] * 4
        + ["keyword_stuffer"] * 3
        + ["mismatch"] * 4
    )

    n_test_jds = max(4, int(round(num_jds * test_fraction)))
    jd_indices = list(range(num_jds))
    rng.shuffle(jd_indices)
    test_jd_set = set(jd_indices[:n_test_jds])

    X_tr, ys_tr, yr_tr, grp_tr, ids_tr = [], [], [], [], []
    X_te, ys_te, yr_te, grp_te, ids_te = [], [], [], [], []
    jd_records: List[Dict[str, Any]] = []
    train_rows: List[Dict[str, Any]] = []
    test_rows: List[Dict[str, Any]] = []

    cand_global_id = 0
    for j_idx in range(num_jds):
        dom_idx = j_idx % len(DOMAIN_TEMPLATES)
        jd_id, jd = _sample_jd(dom_idx, j_idx, rng)
        is_test = j_idx in test_jd_set
        jd_records.append(
            {
                "jd_id": jd_id,
                "split": "test" if is_test else "train",
                "domain": DOMAIN_TEMPLATES[dom_idx]["domain"],
                "jd_profile": jd.to_dict(),
            }
        )

        pool_tiers = (tiers * ((candidates_per_jd // len(tiers)) + 1))[:candidates_per_jd]
        rng.shuffle(pool_tiers)

        for tier in pool_tiers:
            cand = _sample_candidate(dom_idx, jd, tier, cand_global_id, rng)
            cand_global_id += 1
            vec, ev = extract_pair_features(jd, cand, embedder=emb, semantic_threshold=semantic_threshold)
            score = _oracle_fit_score(vec, rng)
            rel = _score_to_relevance(score)

            row_payload = {
                "jd_id": jd_id,
                "domain": DOMAIN_TEMPLATES[dom_idx]["domain"],
                "candidate_id": cand["candidate_id"],
                "tier": tier,
                "candidate": cand,
                "features": ev.feature_dict,
                "y_score": round(float(score), 4),
                "y_rel": int(rel),
            }

            if is_test:
                X_te.append(vec)
                ys_te.append(score)
                yr_te.append(rel)
                test_rows.append(row_payload)
            else:
                X_tr.append(vec)
                ys_tr.append(score)
                yr_tr.append(rel)
                train_rows.append(row_payload)

        if is_test:
            grp_te.append(candidates_per_jd)
            ids_te.append(jd_id)
        else:
            grp_tr.append(candidates_per_jd)
            ids_tr.append(jd_id)

    if save_dir is not None:
        out_dir = Path(save_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "jds.json").write_text(json.dumps(jd_records, indent=2), encoding="utf-8")
        (out_dir / "train_pairs.jsonl").write_text(
            "\n".join(json.dumps(r) for r in train_rows) + "\n", encoding="utf-8"
        )
        (out_dir / "test_pairs.jsonl").write_text(
            "\n".join(json.dumps(r) for r in test_rows) + "\n", encoding="utf-8"
        )
        summary = {
            "seed": seed,
            "semantic_threshold": semantic_threshold,
            "num_jds_total": num_jds,
            "candidates_per_jd": candidates_per_jd,
            "train_jds": len(grp_tr),
            "test_jds": len(grp_te),
            "train_pairs": len(train_rows),
            "test_pairs": len(test_rows),
            "domains": [d["domain"] for d in DOMAIN_TEMPLATES],
            "feature_names": FEATURE_NAMES,
            "files": ["jds.json", "train_pairs.jsonl", "test_pairs.jsonl", "dataset_summary.json"],
        }
        (out_dir / "dataset_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")

    return RankingDatasetSplit(
        X_train=np.vstack(X_tr).astype(np.float32),
        y_score_train=np.array(ys_tr, dtype=np.float32),
        y_rel_train=np.array(yr_tr, dtype=np.int32),
        groups_train=grp_tr,
        jd_ids_train=ids_tr,
        X_test=np.vstack(X_te).astype(np.float32),
        y_score_test=np.array(ys_te, dtype=np.float32),
        y_rel_test=np.array(yr_te, dtype=np.int32),
        groups_test=grp_te,
        jd_ids_test=ids_te,
    )
