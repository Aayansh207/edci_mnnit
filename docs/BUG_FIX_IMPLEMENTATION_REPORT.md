# Bug Fix & Verification Implementation Report (PV-01 through PV-07)

**Date:** 2026-12-19  
**Baseline commit:** `4171b45` (`origin/dev`)  
**Scope:** EDC Recruitment Portal core recruitment backend, security/privacy projections, frontend integration, regression tests, and documentation (no schema migrations required).

---

## 1. Executive Summary

All seven reported recruitment bugs (**PV-01** through **PV-07**) were audited against `02_Pravesh_Fixes.md`, `EDCI_Enterprise_Website_SRS_Architecture_Roadmap.md` (v2.0), `docs/PRAVESH_API_CONTRACT.md`, and `docs/PRAVESH_MANUAL_TESTING_GUIDE.md`. Confirmed defects across validation, transaction locking, concurrency control, interview lifecycle reconciliation, student privacy projections, HR scoping, eligibility filtering, date-range validation, notification dispatch, and 100-row UI selector caps were fixed and verified against both unit tests and a disposable PostgreSQL 16 database.

| ID | Priority | Status | Summary |
| :--- | :--- | :--- | :--- |
| **PV-01** | P0 | **FIXED & VERIFIED** | Removed `status` from editable company details contract (`updateCompanySchema` uses `.strict()` and rejects `status` with `422`); `updateCompany` never writes `status`; locked both `updateCompany` and `updateCompanyStatus` in transactions; hardened logo file validation. |
| **PV-02** | P0 | **FIXED & VERIFIED** | Kept empty-array defaults create-only; canonicalized (deduplicated + sorted) criteria snapshots so unchanged arrays do not emit spurious `OPENING_ELIGIBILITY_MODIFIED` audits; moved opening locking (`companies FOR SHARE` -> `openings FOR UPDATE`), branch validation, semester check, and relation replacement into one transaction; updated `openings.jsx` to send minimal diffs, validate batch years strictly, and confirm before widening criteria. |
| **PV-03** | P0 | **FIXED & VERIFIED** | Added `parseOptionalBody` in `src/lib/validation.js` to read body once as text; updated `POST /api/v1/student/applications/:id/withdraw` (and `resumes/:id/complete`) so empty bodies follow optional schema, malformed JSON returns `400`, and validation failures return `422` without calling the mutation service; locked withdrawal transaction cancels `SCHEDULED`/`RESCHEDULED` rounds while preserving `COMPLETED` rounds. |
| **PV-04** | P1 | **FIXED & VERIFIED** | Aligned `SCHEDULABLE_APPLICATION_STATUSES` with SRS §6.4/§7.2 (`SHORTLISTED`, `INTERVIEW_SCHEDULED`, `INTERVIEW_COMPLETED`, removing `VERIFIED`); locked parent application rows for interview create/update/feedback; enforced unique `roundNumber` per application; cleared obsolete `venue`/`meetingLink` on mode change; rejected mixing schedule/mode mutations with terminal `COMPLETED`/`CANCELLED` transitions (`422`); enforced strict `https:` URL parsing; reconciled parent application state on cancellation and completion (restoring recorded pre-interview history or returning `409` if no history exists, never inventing a fallback or reopening terminal/withdrawn apps); synced `getAllowedApplicationActions` and `applySingleTransition` checks for `MOVE_TO_INTERVIEW`/`COMPLETE_INTERVIEW`. |
| **PV-05** | P1 | **FIXED & VERIFIED** | Wrapped `applyToOpening`, `withdrawStudentApplication`, `applySingleTransition`, and `overrideApplicationEligibility` in transactions with global lock ordering (`companies` -> `openings` -> `student_profiles` -> `applications`), optimistic pre-read state checks + conditional `updateMany`, and post-commit notifications. Caught `P2002` as `409`. Bulk actions explicitly deduplicate repeated IDs and report `requested`, `received`, `duplicatesRemoved`, `succeeded`, `failed`. Fixed accidental `await` inside `Promise.all` in `scripts/verify-sh01-regressions.mjs`. |
| **PV-06** | P1 | **FIXED & VERIFIED** | Built explicit allow-listed `toStudentEligibilitySnapshot` (strips `overrides`, `actorId`, `actorEmail`, `reason`, `overriddenAt`, internal IDs, and `storageKey`); stripped internal staff `remarks` and `changedBy` from student `statusHistory`; used explicit `select` so student queries never load `feedbacks` or `createdBy`; omitted `feedbacks` from Prisma queries for `HR`; restricted `GET /api/v1/admin/companies*` for `HR` to a non-confidential summary/selector projection (no `adminNotes` or direct contacts); labeled staff remarks as internal in admin UI. |
| **PV-07** | P1 | **FIXED & VERIFIED** | Added `eligibilityStatus` query filter to `GET /api/v1/student/openings` evaluated before counting and paginating; added deterministic `id` tie-breakers across list queries; reused shared `getAcceptingOpeningsWhere(now)`; validated calendar dates (rejecting rollovers like `2026-02-30`) and reversed ranges with `422`; standardized date-only deadlines and application date filters on institute timezone **`Asia/Kolkata` (IST, `+05:30`)** with UI `(IST)` labels; added `schedulable=true` to `GET /api/v1/admin/applications`; replaced 100-row selector caps with reusable `PaginatedSearchSelect` in `openings.jsx`, `interviews.jsx`, and `applications.jsx`; replaced `take: 500` publish cap with stable keyset pagination (`id > lastId`) + per-batch idempotency filter feeding `sendBulkNotifications` (**caught & fixed a real cursor-skip bug where `notifications: { none: ... }` inside `where` + `cursor`/`skip: 1` dropped 4 of 501 students!**). |

---

## 2. Files Modified & Added

### Backend & Shared Libraries
- [validation.js](file:///Users/pravesh/Desktop/edci_mnnit/src/lib/validation.js) — Added `parseOptionalBody`, `isValidCalendarDate`, `INSTITUTE_TIMEZONE`, `INSTITUTE_TIMEZONE_OFFSET`, `parseInstituteDateInput`; added `.js` extension on `./errors.js` for Node ESM compatibility.
- [companies.validation.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/companies/companies.validation.js) — Separated editable fields from create-only `status` default; `.strict()` on `updateCompanySchema`.
- [companies.service.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/companies/companies.service.js) — Removed `status` writes from `updateCompany`; added `FOR UPDATE` locking, logo MIME/resume validation, stable `id` tie-breaker, and role-scoped `toAdminCompanyDto` projection (`HR` omits confidential contacts & `adminNotes`).
- [route.js (companies)](file:///Users/pravesh/Desktop/edci_mnnit/src/app/api/v1/admin/companies/route.js) & [route.js (company id)](file:///Users/pravesh/Desktop/edci_mnnit/src/app/api/v1/admin/companies/%5Bid%5D/route.js) — Passed `user.role` into company read services.
- [eligibility.service.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/eligibility/eligibility.service.js) & [index.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/eligibility/index.js) — Exported shared `getAcceptingOpeningsWhere(now)`.
- [openings.validation.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/openings/openings.validation.js) — IST date-only deadline parsing, calendar date validation, `.strict()` on `updateOpeningSchema`, added `eligibilityStatus` query filter.
- [openings.service.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/openings/openings.service.js) — Canonical criteria snapshot, locked transactional `updateOpening` & `transitionOpeningStatus`, shared `getAcceptingOpeningsWhere`, pre-pagination `eligibilityStatus` filtering, stable `id` tie-breakers, SH-03 cursor-paginated `dispatchBatchedNotifications` with unnotified-user filtering.
- [interviews.constants.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/interviews/interviews.constants.js) — Removed `VERIFIED` from `SCHEDULABLE_APPLICATION_STATUSES`; added `isHttpsMeetingLink`.
- [interviews.validation.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/interviews/interviews.validation.js) — Strict HTTPS link validation on create & update.
- [interviews.service.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/interviews/interviews.service.js) — Locked transactions per application, unique `roundNumber`, mode-switch clearing, parent status reconciliation on cancellation & completion (no invented fallbacks), HR query omission of `feedbacks`, stable `id` tie-breakers.
- [applications.constants.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/applications/applications.constants.js) — Interview-synced `getAllowedApplicationActions` gating `MOVE_TO_INTERVIEW` and `COMPLETE_INTERVIEW`.
- [applications.validation.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/applications/applications.validation.js) — `.strict()` on `withdrawApplicationSchema`; calendar date, IST boundary, reversed range, and `schedulable` query validation.
- [applications.service.js](file:///Users/pravesh/Desktop/edci_mnnit/src/modules/applications/applications.service.js) — Allow-listed `toStudentEligibilitySnapshot`, stripped staff remarks from student history, explicit student interview `select`, HR query omission of `feedbacks`, `gradeScale` in admin academics view, atomic locked `applyToOpening`/`withdrawStudentApplication`/`applySingleTransition`/`overrideApplicationEligibility` with optimistic state checks + conditional writes, `P2002` handling, explicit bulk deduplication stats, `schedulable` filter, `getAcceptingOpeningsWhere`, stable `id` tie-breakers.
- [route.js (withdraw)](file:///Users/pravesh/Desktop/edci_mnnit/src/app/api/v1/student/applications/%5Bid%5D/withdraw/route.js) — Uses `parseOptionalBody`.
- [route.js (resume complete)](file:///Users/pravesh/Desktop/edci_mnnit/src/app/api/v1/student/resumes/%5Bid%5D/complete/route.js) — Uses `parseOptionalBody`.

### Frontend Integration
- [paginated-select.jsx](file:///Users/pravesh/Desktop/edci_mnnit/src/features/admin/paginated-select.jsx) *(new)* — Reusable searchable, server-paginated selector removing 100-row caps.
- [openings.jsx](file:///Users/pravesh/Desktop/edci_mnnit/src/features/admin/openings.jsx) — Minimal diff updates (omitted fields stay omitted), strict batch-year validation, confirmation dialog when widening branch/batch criteria, `PaginatedSearchSelect` for company selector, IST deadline labels & round-tripping.
- [interviews.jsx](file:///Users/pravesh/Desktop/edci_mnnit/src/features/admin/interviews.jsx) — `PaginatedSearchSelect` querying `schedulable=true`, `endAt > scheduledAt` and strict HTTPS client-side checks.
- [applications.jsx](file:///Users/pravesh/Desktop/edci_mnnit/src/features/admin/applications.jsx) — `PaginatedSearchSelect` for Company & Opening filters, added `submittedFrom`/`submittedTo` IST date-range filters, labeled bulk remarks as staff-only.
- [application-profile.jsx](file:///Users/pravesh/Desktop/edci_mnnit/src/features/admin/application-profile.jsx) — Shows `gradeScale` accurately, displays internal override history for staff, labels history remarks as internal, validates override reason length.
- [student-portal.jsx](file:///Users/pravesh/Desktop/edci_mnnit/src/features/student/student-portal.jsx) — Added `Eligibility` filter dropdown, IST deadline label, confirmation dialog (with optional remarks) for destructive application withdrawal.

### Tests & Documentation
- [recruitment-unit.test.mjs](file:///Users/pravesh/Desktop/edci_mnnit/tests/recruitment-unit.test.mjs) — Added unit regressions for PV-01, PV-02, PV-03 (`parseOptionalBody`), PV-04, and PV-07.
- [verify-db-integration.mjs](file:///Users/pravesh/Desktop/edci_mnnit/scripts/verify-db-integration.mjs) — Switched `makeJsonRequest` to real Web `Request`; added live DB checks for PV-01..PV-07 including two independent `PrismaClient` connections with a barrier.
- [verify-sh01-regressions.mjs](file:///Users/pravesh/Desktop/edci_mnnit/scripts/verify-sh01-regressions.mjs) — Removed accidental `await` inside `Promise.all` in `OVERLAPPING-STATUS-EDITS` and `STALE-ELIGIBILITY-OVERRIDE`.
- [PRAVESH_API_CONTRACT.md](file:///Users/pravesh/Desktop/edci_mnnit/docs/PRAVESH_API_CONTRACT.md) — Documented updated contracts, IST semantics, privacy projections, interview reconciliation, and open policy decisions.
- [PRAVESH_MANUAL_TESTING_GUIDE.md](file:///Users/pravesh/Desktop/edci_mnnit/docs/PRAVESH_MANUAL_TESTING_GUIDE.md) — Added withdrawal confirmation, eligibility filtering, and PV-01..PV-07 security/integrity verification checklist.
- [PRAVESH_POSTMAN_TESTING_GUIDE.md](file:///Users/pravesh/Desktop/edci_mnnit/docs/PRAVESH_POSTMAN_TESTING_GUIDE.md) — Updated examples and error codes for PV-01..PV-07.
- [verify-pv-fixes.mjs](file:///Users/pravesh/Desktop/edci_mnnit/scripts/verify-pv-fixes.mjs) *(new)* — Exhaustive live PostgreSQL verification suite covering every PV-01..PV-07 requirement, including single-field inactive-company edits, `DRAFT`/`PUBLISHED` + failed relation rollback, invalid withdrawal invariance across all 5 counts, repeated rescheduling + terminal-mode `422` guard, dual-client barriers (`verify` vs `withdraw`, `cancel` vs `complete`), full student privacy leakage scan, record-101 selector test, and 501-student publish + pause/resume deduplication check.

---

## 3. Database Schema & Migrations

- **No schema changes or new migrations were required.**
- Existing 5 migrations in `prisma/migrations/` applied cleanly to a fresh disposable PostgreSQL 16 database (`edci_test` on `127.0.0.1:55432`).
- Existing unique constraints (`applications(studentId, openingId)`, `opening_eligible_branches(openingId, branchId)`, etc.) and foreign keys remain intact.

---

## 4. Verification Commands & Actual Results

All database tests ran against a freshly created disposable container (`postgres:16-alpine` on `127.0.0.1:55432`), which was stopped and removed afterward. The existing `edci_mnnit-db-1` container was left untouched.

| Command | Result | Notes |
| :--- | :--- | :--- |
| `npm ci --ignore-scripts` | **PASS** | Synced newly pulled `cloudinary`, `jose`, `pdf-lib` packages. |
| `DATABASE_URL="postgresql://dummy:dummy@127.0.0.1:5432/dummy" npm run generate` | **PASS** | Generated Prisma Client 7.10.1 (no `.env` present in workspace). |
| `npm run lint` | **PASS** | Zero ESLint errors or warnings. |
| `npm run typecheck` | **PASS** | Zero TypeScript errors across `src`, `scripts`, `tests`. |
| `npm test` | **PASS** | **87 / 87 passed** (17 suites, 0 failed). |
| `npm run migrate` (disposable Postgres 16) | **PASS** | All 5 migrations applied cleanly. |
| `ALLOW_PV_DB_TEST=1 node scripts/verify-pv-fixes.mjs` (disposable Postgres 16 + `STORAGE_DRIVER=filesystem`) | **PASS** | `ALL EXHAUSTIVE PV-01..PV-07 LIVE POSTGRESQL CHECKS PASSED` — single-field inactive-company edits + reactivation audit, `DRAFT`/`PUBLISHED` + failed relation rollback, invalid withdrawal invariance across all 5 counts, repeated rescheduling + terminal-mode `422` guard, dual-client barriers (`verify` vs `withdraw`, `cancel` vs `complete`), full student privacy leakage scan, record-101 selector test, and **501/501** publish notifications with 0 duplicates on pause/resume. |
| `node scripts/verify-db-integration.mjs` (disposable Postgres 16 + `STORAGE_DRIVER=filesystem`) | **PASS** | `ALL LIVE POSTGRESQL & ROUTE INTEGRATION CHECKS PASSED` (including dual-client barrier concurrency test). |
| `node scripts/verify-shivam-integration.mjs` (disposable Postgres 16 + `STORAGE_DRIVER=filesystem`) | **PASS** | Exit `0` (notifications, audit RBAC/filters, isolation, Clerk sync, disabled `403`, concurrent apply `409`). |
| `ALLOW_SH01_DB_TEST=1 node scripts/verify-sh01-regressions.mjs` (disposable Postgres 16 + `STORAGE_DRIVER=filesystem`) | **10 / 11 PASS, 1 ENV-RELATED FAIL** | **PASS:** `PV-01`, `PV-02`, `PB-01`, `PB-02`, `PB-03`, `PB-04`, `PV-04`, `MALFORMED-WITHDRAWAL`, `OVERLAPPING-STATUS-EDITS`, `STALE-ELIGIBILITY-OVERRIDE`. **FAIL (`AA-01`):** test deletes `STORAGE_ENDPOINT`/`STORAGE_BUCKET` without clearing `STORAGE_DRIVER=filesystem` exported for offline signing in this environment (out-of-scope file/owner). |
| Extra disposable verification (`verify-extra-pv.mjs` in artifact scratch dir) | **PASS** | Printed `ALL EXTRA PV-03/04/05/07 LIVE POSTGRESQL VERIFICATION CHECKS PASSED` (pre-pagination `eligibilityStatus` filtering, tie-breaker uniqueness, concurrent duplicate submit `201`/`409`, submit-vs-close race, historical no-history cancellation `409`, concurrent unique round numbering `[1,2]`, multi-round cancel/complete reconciliation, withdrawal preserving `COMPLETED` round, raw `MOVE_TO_INTERVIEW` `409`, `schedulable=true`). Process later emitted `57P01` when the disposable container was stopped before idle pool exit. |

---

## 5. Remaining Open Issues & Manual Verification Needed

1. **Unresolved Business Policy Decisions (documented, not silently invented):**
   - Pre-submission eligibility overrides (currently `403 ELIGIBILITY_NOT_MET` on apply; override applies only to existing applications).
   - Final HR company-detail visibility (currently summary/selector projection without `adminNotes` or direct contacts).
   - Student withdrawal confirmation notifications (currently history + audit only).
   - Separate student-facing status message column vs internal `statusHistory[].remarks`.
   - Durable cross-restart exactly-once opening-publish notification delivery table (SH-03).
   - Legacy `Startup` self-signup removal in `src/constants/roles.js` and `src/components/auth/signup-with-role.jsx` (SRS v2.0 excludes `STARTUP`).
2. **Manual / Staging Verification Still Required:**
   - No `.env` file, live Clerk session cookies, or live Cloudinary credentials were available in this machine's workspace; end-to-end browser verification of Clerk auth, private Cloudinary PDF upload/download, and visual UI checks on `/admin/*` and `/student` remain pending.
   - `AA-01` in `scripts/verify-sh01-regressions.mjs` should be updated by Aayansh/Prabhat to also unset `STORAGE_DRIVER` if intended to run when offline filesystem storage is configured.
