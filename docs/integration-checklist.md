# EDC Recruitment Portal — Integration Checklist

**Maintainer:** Shivam (Integration Lead)  
**Scope:** End-to-end workflow readiness, cross-module integration gates, and teammate blockers (`03_Shivam_Integration_Backend.md` §3.2).

---

## 1. Workflow Readiness Matrix

| # | Critical Workflow (`03_Shivam_Integration_Backend.md` §2.D) | Backend API Status | Frontend UI Status | Integration Test Status | Overall Status |
|---|---|---|---|---|---|
| **1** | Clerk user resolves to local `users` row & role | **Ready** (`src/modules/auth/auth.service.js`, `GET /api/auth/me`) | **Partial** (`Startup` signup still present in `signup-with-role.jsx`) | **Ready** (`scripts/verify-db-integration.mjs` mocks Clerk) | **Needs Confirmation** (remove/confirm `Startup` signup) |
| **2** | Student profile, academics & resume creation | **Ready** (`students` & `resumes` modules + APIs) | **Blocked** (`student/{profile,academics,resumes}/page.jsx` are placeholders — **Samar**) | **Handler tests passed** (onboarding and private PDF transfer with mocked Clerk, browser validation pending) | **Blocked** |
| **3** | Admin creates company & publishes opening | **Ready** (`companies` & `openings` modules + APIs) | **Ready** (`src/features/admin/{companies,openings}.jsx` via `admin-api-service.js`) | **Ready** (`scripts/verify-db-integration.mjs`) | **Ready (Backend/Admin)** |
| **4** | Student checks eligibility & applies | **Ready** (`GET .../eligibility`, `POST .../apply`) | **Partial** (`student/openings/page.jsx` wired; `student/openings/[id]/page.jsx` placeholder — **Samar**) | **Ready** (`scripts/verify-db-integration.mjs`) | **Partial** |
| **5** | Admin verifies, shortlists, rejects & bulk-acts | **Ready** (`applications` module + APIs) | **Ready** (`src/features/admin/applications.jsx`) | **Ready** (`scripts/verify-db-integration.mjs`) | **Ready** |
| **6** | Admin schedules interview & student views it | **Ready** (`interviews` module + APIs) | **Ready** (`src/features/admin/interviews.jsx` & `student/interviews/page.jsx`) | **Ready** (`scripts/verify-db-integration.mjs`) | **Ready** |
| **7** | Notification & Audit records created + retrievable | **Ready** (`sendNotification`, `GET /api/v1/student/notifications`, `PATCH .../read`, `POST .../read-all`, `recordAuditLog`, `GET /api/v1/admin/audit-logs`) | **Blocked** (`student/notifications/page.jsx` placeholder — **Samar**; no admin audit-log UI) | **Ready** (`scripts/verify-shivam-integration.mjs` passed against live PostgreSQL) | **Ready (Backend/API); Blocked (Student UI — Samar)** |

---

## 2. Cross-Module Event & Hook Checklist

| Event (`03_Shivam_Integration_Backend.md` §3.5) | Trigger Location | Notification Emitted? | Audit Log Emitted? | Notes / Blockers |
|---|---|---|---|---|
| `opening.published` | `openings.service.js` (`transitionOpeningStatus`) | Yes (`OPENING_PUBLISHED`) | Yes (`OPENING_PUBLISHED`) | **NEEDS CONFIRMATION (Pravesh):** Capped at `take: 500` students; only triggers on `DRAFT → PUBLISHED`, not `PAUSED → PUBLISHED`. |
| `application.submitted` | `applications.service.js` (`applyToOpening`) | Yes (`APPLICATION_SUBMITTED`) | Yes (`APPLICATION_SUBMITTED`) | Non-blocking notification after transaction commit. |
| `application.status_changed` | `applications.service.js` (`applySingleTransition`) | Yes (`APPLICATION_VERIFIED`, `APPLICATION_SHORTLISTED`, `APPLICATION_REJECTED`, `DECISION_UPDATED`, `SYSTEM`) | Yes (`APPLICATION_{STATUS}`) | Covers single verify, status update, and bulk actions. |
| `application.withdrawn` | `applications.service.js` (`withdrawApplication`) | No | Yes (`APPLICATION_WITHDRAWN`) | **NEEDS CONFIRMATION (Pravesh):** Confirm if student withdrawal should also create a confirmation notification. |
| `application.eligibility_overridden` | `applications.service.js` (`overrideEligibility`) | No | Yes (`ELIGIBILITY_OVERRIDDEN`) | **NEEDS CONFIRMATION (Pravesh):** Confirm if eligibility override should notify the student. |
| `interview.scheduled` | `interviews.service.js` (`scheduleInterview`) | Yes (`INTERVIEW_SCHEDULED`) | Yes (`INTERVIEW_SCHEDULED`) | Non-blocking notification after transaction commit. |
| `interview.updated` | `interviews.service.js` (`updateInterview`) | Yes (`INTERVIEW_RESCHEDULED`, `INTERVIEW_CANCELLED`, `SYSTEM`) | Yes (`INTERVIEW_{STATUS}`) | Feedback (`addInterviewFeedback`) is audited (`INTERVIEW_FEEDBACK_RECORDED`) and intentionally does **not** notify students. |

---

## 3. Open Blockers & Unresolved Decisions (`BLOCKED / NEEDS CONFIRMATION`)

1. **`422` Validation Error Contract (`NEEDS CONFIRMATION` — Prabhat / Pravesh / Samar):**
   `src/lib/api-response.js` returns `error.details`, whereas `src/lib/api-client.js` reads `error.fields` / `errors`. Must be unified before final integration sign-off.
2. **Notification Read-State Endpoint Shape (`NEEDS CONFIRMATION` — Shivam / Samar):**
   Confirm exact route & payload for marking notifications read (`PATCH /api/v1/student/notifications/:id/read` vs `PATCH /api/v1/student/notifications/:id`) and whether `GET /api/v1/admin/notifications` is needed.
3. **HR Company Read Access (`NEEDS CONFIRMATION` — Prabhat / Pravesh):**
   `GET /api/v1/admin/companies*` permits `HR`, while `src/features/admin/permissions.js` hides `companies` from `HR`. Confirm intended RBAC rule for integration tests.
4. **Legacy `Startup` Role in Signup (`NEEDS CONFIRMATION` — Prabhat):**
   Confirm removal of `Startup` from `src/constants/roles.js` (`SIGNUP_ROLES`) and `src/components/auth/signup-with-role.jsx` to match SRS v2.0.
5. **Hosted file acceptance (Aayansh)**
   Offline transfer and Cloudinary SDK contract tests passed. Verify the live Cloudinary product environment and browser session using `ops/deployment.md`.
6. **Student Portal Remaining Pages (`BLOCKED` — Samar):**
   `profile`, `academics`, `resumes`, `dashboard`, `openings/[id]`, `applications/[id]`, and `notifications` pages are still placeholders.
