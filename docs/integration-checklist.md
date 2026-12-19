# EDC Recruitment Portal — Integration Checklist

**Maintainer:** Shivam (Integration Lead)  
**Scope:** End-to-end workflow readiness, cross-module integration gates, and teammate blockers (`03_Shivam_Integration_Backend.md` §3.2).

---

## 1. Workflow Readiness Matrix

| # | Critical Workflow (`03_Shivam_Integration_Backend.md` §2.D) | Backend API Status | Frontend UI Status | Integration Test Status | Overall Status |
|---|---|---|---|---|---|
| **1** | Clerk user resolves to local `users` row & role | **Ready** (`src/modules/auth/auth.service.js`, `GET /api/auth/me`) | **Partial** (`Startup` signup still present in `signup-with-role.jsx`) | **Ready** (`scripts/verify-db-integration.mjs` mocks Clerk) | **Needs Confirmation** (remove/confirm `Startup` signup) |
| **2** | Student profile, academics & resume creation | **Ready** (`students` & `resumes` modules + APIs) | **Blocked** (`student/{profile,academics,resumes}/page.jsx` are placeholders — **Samar**) | **Partial** (no E2E API test for profile/academics/resume CRUD; local storage mock routes missing — **Aayansh**) | **Blocked** |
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

1. **SH-01 P0 Persisted-State Bugs (`BLOCKED` — Pravesh / Prabhat / Aayansh):**
   - `PV-01`, `PV-02`, `PV-04` (Pravesh); `PB-01`, `PB-02`, `PB-03`, `PB-04` (Prabhat); `AA-01` (Aayansh + Prabhat).
2. **SH-03 >500-Recipient Cursor Dispatch (`BLOCKED` — Pravesh / Aayansh):**
   - `dispatchBatchedNotifications` is ready in `src/modules/notifications/notifications.service.js`, and the exact integration patch for `openings.service.js` is prepared in `docs/PRAVESH_SH03_CURSOR_DISPATCH_PATCH.md` (**Pravesh** to apply in `transitionOpeningStatus`). Persisted delivery retry/worker scheduling requires schema/infra agreement with **Prabhat/Pravesh/Aayansh**.
3. **HR Company Read Access (`NEEDS CONFIRMATION` — Prabhat / Pravesh):**
   - `GET /api/v1/admin/companies*` permits `HR`, while `src/features/admin/permissions.js` hides `companies` from `HR`.
4. **Legacy `Startup` Role in Signup (`NEEDS CONFIRMATION` — Prabhat):**
   - Confirm removal of `Startup` from `src/constants/roles.js` (`SIGNUP_ROLES`) and `src/components/auth/signup-with-role.jsx` to match SRS v2.0.
5. **Local Dev Storage Mock Routes & Real File Transfer (`BLOCKED` — Aayansh):**
   - `/api/v1/storage/mock-upload` and `/api/v1/storage/mock-download` referenced by `src/lib/storage.js` are unimplemented; real S3 upload/download verification is pending.
6. **Student Portal & Admin Audit UI Consumers (`BLOCKED` — Samar / Yash):**
   - **Samar:** `student/{profile,academics,resumes,dashboard,openings/[id],applications/[id],notifications}/page.jsx` are placeholders; needs to wire `/api/v1/student/notifications*` and verify SH-02 `error.fields`.
   - **Yash:** Needs to wire an Admin Audit Log viewer to `GET /api/v1/admin/audit-logs` and verify SH-02 `error.fields` in staff forms.
   - **Conditional Admin Notifications (`NEEDS CONFIRMATION`):** `GET /api/v1/admin/notifications` will not be added unless team agrees on role, scope, and purpose.

---

## 4. Live Test Evidence (`edci_test` @ `7ba2e83` + local Shivam changes)

| Script / Suite | Fixture / Scope | Expected Result | Actual Result | Unresolved Dependency |
|---|---|---|---|---|
| `node scripts/verify-sh01-regressions.mjs` | Disposable `edci_test` DB, 11 isolated SH-01 cases | All 11 pass once domain fixes land | **2 PASS** (`PB-03`, `STALE-ELIGIBILITY-OVERRIDE`), **9 FAIL** (`PV-01`, `PV-02`, `PB-01`, `PB-02`, `PB-04`, `AA-01`, `PV-04`, `MALFORMED-WITHDRAWAL`, `OVERLAPPING-STATUS-EDITS`); cleanup left `0` rows | **Pravesh**, **Prabhat**, **Aayansh** |
| `node scripts/verify-shivam-integration.mjs` | Disposable `edci_test` DB, notifications, audit RBAC/filters, SH-04 failure isolation, SH-05 parallel isolation/redaction, SH-06 Clerk resolution, disabled student/admin 403 & concurrent apply | Exit `0`, all checks pass, 0 rows left | **PASSED** (`SHIVAM LIVE POSTGRESQL INTEGRATION CHECKS PASSED`); cleanup left `0` rows | Real Clerk browser session & S3 transfer (**Aayansh**) |
| `node scripts/verify-db-integration.mjs` | Disposable `edci_test` DB (Windows `fileURLToPath` fix applied) | Exit `0` | **PASSED** (`ALL LIVE POSTGRESQL & ROUTE INTEGRATION CHECKS PASSED`) | Real Clerk browser session & S3 transfer (**Aayansh**) |
| Unit suites (`notifications`, `events`, `audit`, `api-client`, `loader-resolution`, `admin-*`, `checks`, `recruitment-unit`, `eligibility`) | Mocked `fetch` / Prisma | All pass | **51 / 51 PASS** (`tests/sh01-regressions.test.mjs` excluded; 4 expected failures) | **Pravesh** (`PV-01`, `PV-02`), **Prabhat** (`PB-01`, `PB-02`) |

---

## 5. Mocked-Handler vs. Real Staging/Browser Verification

- **Verified via Mocked Clerk + Direct Route Handlers (`scripts/verify-shivam-integration.mjs`, `npm test`):**
  - Notification listing, filtering, global `unreadCount`, ID-tie-breaker ordering, empty last page, idempotent `PATCH .../read`, `POST .../read-all`, parallel-student isolation, IDOR (`403`), `GET /api/v1/admin/audit-logs` RBAC (`401`/`403`/`200`), filters, metadata redaction, SH-02 `ApiError` normalization, SH-03 `0/1/499/500/501` batching/dedupe/retries/mid-batch failure, SH-04 failure isolation, and SH-06 first-user Clerk resolution, disabled `403`, and concurrent duplicate-apply `409`.
- **Not Yet Verified (Requires Real Staging / Browser Session):**
  - Real Clerk cookie/session redirects and middleware protection in browser.
  - Real PDF upload/download via S3-compatible storage (`AA-01`).
  - Real UI form error rendering (`error.fields`) across Samar's student forms and Yash's staff forms.
