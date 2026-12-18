# Pravesh — Core Recruitment Backend Implementation Plan

> Generated after full repository audit of `edci_mnnit` (`core_recruitment_backend` worktree).
> Status: Milestones 1–11 Complete — Verified against PostgreSQL, unit tests, lint, typecheck, and `next build`.

---

## 1. Existing Repository Architecture

The repository implements a **modular monolithic Next.js 14 (App Router) application** in JavaScript (`jsconfig.json` + TypeScript `checkJs` verification via `ops/tsconfig.json`).

- **Runtime & Frameworks**: Next.js `^14.2.3`, React `^18.3.1`, Tailwind CSS `^3.4.19`, Zod `^4.6.7`, Clerk (`@clerk/nextjs` `^5.7.6`), PostgreSQL (`pg` `^8.23.1`) with Prisma `^7.10.1` (`@prisma/adapter-pg`, `prisma7.config.ts`).
- **Database Client**: `src/lib/prisma.js` exports a `server-only` `prisma` singleton importing from `src/generated/prisma/client.ts`.
- **Middleware (`src/middleware.js`)**: Protects `/api/v1/(.*)`, `/api/auth/me`, `/admin(.*)`, `/student(.*)`, `/dashboard(.*)`, `/profile(.*)`, and `/applications(.*)` via Clerk. API routes return JSON `401` when unauthenticated. `/admin-preview(.*)` bypasses Clerk in `NODE_ENV === "development"`.
- **Route Structure**:
  - `src/app/api/v1/` — Versioned REST API route handlers (thin controllers).
  - `src/app/(admin)/admin/` — Protected staff pages wrapping `src/features/admin/` via `AdminLayout` (`requireRole(STAFF_ROLES)`).
  - `src/app/admin-preview/` — Development-only preview wrapper using fictional session-storage sample data.
  - `src/app/(portal)/` — Authenticated student and legacy startup portal routes (`student/page.jsx`, `dashboard/page.jsx`, `startup/page.jsx`).
- **Verification Tooling**:
  - `npm test` (`node --test`): Runs `tests/*.test.mjs` and `src/modules/eligibility/__tests__/*.test.js` (currently 18 passing tests).
  - `npm run lint`: ESLint (`ops/eslint.json`, `next/core-web-vitals`).
  - `npm run typecheck`: `tsc -p ops/tsconfig.json` (`checkJs: true`).
  - `npx prisma validate --config prisma7.config.ts` & `npx prisma migrate status --config prisma7.config.ts`.

---

## 2. Existing Modules & Shared Contracts to Reuse

| Module / Utility | Location | Exports & Behaviour |
| --- | --- | --- |
| **Role & Status Constants** | `src/constants/roles.js` | `ROLES`, `ADMIN_ROLES` (`[HR, ADMIN, SUPER_ADMIN]`), `STAFF_ROLES`, `ACCOUNT_STATUS`, `ELIGIBILITY_STATUS`, `APPLICATION_STATUS`. |
| **Auth & RBAC** | `src/modules/auth/` | `resolveCurrentUser`, `requireApiUser`, `requireApiRole(allowedRoles)`, `requireStudentContext({ requireProfile })`, `hasRole`, `isAdminStaff`, `isSuperAdmin`. |
| **Server Component Auth** | `src/lib/auth.js` | `getCurrentAppUser`, `requireUser`, `requireRole`. |
| **Error Classes** | `src/lib/errors.js` | `AppError`, `BadRequestError` (400), `ValidationError` (422), `UnauthorizedError` (401), `ForbiddenError` (403), `NotFoundError` (404), `ConflictError` (409). |
| **API Response Envelope** | `src/lib/api-response.js` | `ok(data, meta)`, `created(data)`, `handleApiError(error)` (normalizes `AppError`, `ZodError`, Prisma `P2002` -> 409, `P2025` -> 404). |
| **Request Validation** | `src/lib/validation.js` | `parseUuidParam(value, label)`, `parseBody(request, schema)`, `parseQuery(searchParams, schema)`. |
| **Pagination & Client** | `src/lib/pagination.js`, `src/lib/api-client.js` | `requestJson`, `sendJson`, `requestPage` (expects `{ items, total, page, pageSize }` directly or inside `data`). |
| **Storage** | `src/lib/storage.js` | `createSignedDownloadUrl(storageKey)` for short-lived resume/logo access without exposing raw storage keys. |
| **Students** | `src/modules/students/` | `getStudentProfile`, `upsertStudentProfile`, `calculateProfileCompletion`, `listActiveBranches`, `listStudentAcademics`, `createStudentAcademic`, `updateStudentAcademic`. |
| **Resumes** | `src/modules/resumes/` | `verifyResumeOwnership(studentId, resumeId)`, `listStudentResumes`, `createStudentResume`, `deleteStudentResume`. |
| **Eligibility** | `src/modules/eligibility/` | `evaluateEligibility({ studentProfile, academics, opening })`, `selectPrimaryAcademicRecord`, `checkStudentOpeningEligibility`. |
| **Shared UI** | `src/components/shared/recruitment-ui.jsx`, `request-states.jsx` | `Action`, `Field`, `Dialog`, `Badge`, `DataTable`, `LoadingRecords`, `EmptyState`, `ErrorNotice`, `Notification`. |

---

## 3. Missing Backend Functionality

### 3.1 Core Recruitment Modules (`src/modules/`)
- `src/modules/companies/` — Service, Zod validation, and tests for company CRUD, search/filtering/pagination, status toggling, and public/student projection (excluding `adminNotes` and confidential contact details).
- `src/modules/openings/` — Service, Zod validation, lifecycle transition validator (`DRAFT` -> `PUBLISHED`/`ARCHIVED`, `PUBLISHED` -> `PAUSED`/`CLOSED`, `PAUSED` -> `PUBLISHED`/`CLOSED`, `CLOSED` -> `ARCHIVED`), eligible branch sync, audit on published eligibility changes, and student discovery queries.
- `src/modules/applications/` — Service, Zod validation, transition state machine (`ApplicationStatus`), transactional submission with snapshots (`eligibilitySnapshot`, academic snapshot, opening criteria snapshot, resume snapshot), duplicate prevention, withdrawal policy, admin review/verify/status/bulk-action/eligibility-override.
- `src/modules/interviews/` — Service, Zod validation, multi-round scheduling, reschedule/cancel/complete transitions, internal `InterviewFeedback` restricted to authorized staff, student interview schedule projection (strictly omitting feedback).
- `src/modules/audit/` & `src/modules/notifications/` — Lightweight integration layer persisting to existing `AuditLog` and `Notification` tables cleanly (and fail-safe so notification failures never abort recruitment transactions), ready for Shivam to extend with email/push delivery.

### 3.2 Missing API Routes (`src/app/api/v1/`)
- **Admin Companies**: `POST/GET /api/v1/admin/companies`, `GET/PATCH /api/v1/admin/companies/[id]`, `PATCH /api/v1/admin/companies/[id]/status`.
- **Admin Openings**: `POST/GET /api/v1/admin/openings`, `GET/PATCH /api/v1/admin/openings/[id]`, `POST /api/v1/admin/openings/[id]/publish`, `pause`, `close`, `archive`.
- **Admin Applications**: `GET /api/v1/admin/applications`, `GET /api/v1/admin/applications/[id]`, `PATCH /api/v1/admin/applications/[id]/status`, `POST /api/v1/admin/applications/[id]/verify`, `POST /api/v1/admin/applications/bulk-action`, `POST /api/v1/admin/applications/[id]/eligibility-override`.
- **Admin Interviews & Overview**: `GET/POST /api/v1/admin/interviews`, `GET/PATCH /api/v1/admin/interviews/[id]`, `POST /api/v1/admin/interviews/[id]/feedback`, plus `GET /api/v1/admin/dashboard` (counts, 7-day application volume, upcoming interviews, recent applications).
- **Student Discovery, Applications & Interviews**: `GET /api/v1/student/openings`, `GET /api/v1/student/openings/[id]`, `POST /api/v1/student/openings/[id]/apply`, `GET /api/v1/student/applications`, `GET /api/v1/student/applications/[id]`, `POST /api/v1/student/applications/[id]/withdraw`, `GET /api/v1/student/interviews`.

---

## 4. Frontend Integration Requirements

- **Admin Workspace (`src/features/admin/`)**:
  - Preserve `/admin-preview/*` (`preview = true`) using `createSampleService` and fictional session-storage fixtures for development testing.
  - Wire `/admin/*` (`preview = false`) to a real API data-access service (`admin-api-service.js`) built on `requestJson`, `requestPage`, and `sendJson`.
  - Remove the `"Sample data"` badge and `"Reset sample data"` sidebar block when `preview = false`.
  - Support server-side pagination (`DataTable` controlled `page` + `onPageChange`), backend search & filters, real form mutations, server-driven `allowedActions`, bulk review per-record result dialog, signed resume download URLs, interview feedback access control, and rich opening/company fields (`website`, `industry`, `contactPerson`, `contactPhone`, `adminNotes`, `minCgpa`, `maxBacklogs`, `eligibleBranchIds`, `eligibleBatchYears`, `minSemester`, `maxSemester`, `vacancies`, `compensation`, `responsibilities`, `qualifications`, `additionalInstructions`).
- **Student Portal (`src/app/(portal)/student/`)**:
  - Wire student opportunity discovery, eligibility inspection, application submission (selecting resume version), application tracking/withdrawal, and interview schedule viewing using `src/components/shared/recruitment-ui.jsx` and `src/lib/api-client.js`.

---

## 5. Database Models & Relationships

All 15 tables exist in `prisma/schema.prisma` and are already migrated (`20261218074500_recruitment`).

**Owned Models**:
- `Company` -> has many `Opening`; optional `logoFile` (`File`); `createdByUser` / `updatedByUser` (`User`). No auth/login relation.
- `Opening` -> belongs to `Company`; has many `OpeningEligibleBranch` (`Branch`) and `Application`.
- `OpeningEligibleBranch` -> unique `(openingId, branchId)`.
- `Application` -> belongs to `StudentProfile`, `Opening`, `StudentResume`; unique `(studentId, openingId)`; has many `ApplicationStatusHistory` and `Interview`.
- `ApplicationStatusHistory` -> belongs to `Application`, `User` (`changedByUser`).
- `Interview` -> belongs to `Application`, `User` (`createdByUser`); has many `InterviewFeedback`.
- `InterviewFeedback` -> belongs to `Interview`, `User` (`submittedByUser`).

**Planned Additive Schema Check (Milestone 2)**:
- Add nullable `additionalInstructions String? @db.Text` to `Opening` (explicitly listed in Part 7 Opening fields and currently absent from `Opening`).
- All existing enums (`CompanyStatus`, `OpeningStatus`, `EligibilityStatus`, `ApplicationStatus`, `InterviewMode`, `InterviewStatus`, `InterviewRecommendation`, `NotificationType`) match the SRS and must NOT be renamed.

---

## 6. API Endpoint Implementation Plan & RBAC Matrix

### Role Access Matrix (aligned with `src/constants/roles.js` & `src/features/admin/permissions.js`)
- **Companies**:
  - `GET /api/v1/admin/companies`, `GET /api/v1/admin/companies/:id`: `ADMIN_ROLES` (`HR`, `ADMIN`, `SUPER_ADMIN` — HR needs read access for filters/references, or `ADMIN`/`SUPER_ADMIN` in UI sidebar).
  - `POST`, `PATCH`, `PATCH .../status`: `[ADMIN, SUPER_ADMIN]`.
- **Openings**:
  - `GET /api/v1/admin/openings`, `GET /api/v1/admin/openings/:id`: `ADMIN_ROLES`.
  - `POST`, `PATCH`, `publish`, `pause`, `close`: `[ADMIN, SUPER_ADMIN]`.
  - `archive`: `[SUPER_ADMIN]`.
- **Applications**:
  - `GET /api/v1/admin/applications`, `GET /api/v1/admin/applications/:id`: `ADMIN_ROLES`.
  - `POST .../verify`, `POST /bulk-action`, `PATCH .../status`: `ADMIN_ROLES`, except final selection decisions (`SELECTED`, `OFFERED`, `HIRED`, `NOT_SELECTED`) and `POST .../eligibility-override` require `[ADMIN, SUPER_ADMIN]`.
- **Interviews**:
  - `GET`, `POST`, `PATCH`: `ADMIN_ROLES` (feedback stripped when caller is `HR`).
  - `POST /api/v1/admin/interviews/:id/feedback`: `[ADMIN, SUPER_ADMIN]`.
- **Student Endpoints**:
  - `requireStudentContext()` (`ROLES.STUDENT`, `ACTIVE` account, completed/existing profile as needed).

### Documented Policy Decisions (Reversible)
1. **Application Eligibility Gate**:
   - `ELIGIBLE`: Permitted to apply.
   - `INELIGIBLE`: Rejected on `apply` (`ForbiddenError` / `403`) unless an authorized override exists.
   - `NEEDS_REVIEW` (e.g., incomplete optional academic metrics or pending verification): Permitted to submit with `eligibilityStatus = "NEEDS_REVIEW"` so admins can inspect/verify/override on `/api/v1/admin/applications/:id/eligibility-override` (matching the existing admin review fixtures).
2. **Application Withdrawal Policy (`POST /api/v1/student/applications/:id/withdraw`)**:
   - Allowed only while application status is in pre-offer/active review stages (`SUBMITTED`, `UNDER_REVIEW`, `VERIFIED`, `SHORTLISTED`, `ON_HOLD`, `INTERVIEW_SCHEDULED`, `INTERVIEW_COMPLETED`) and before terminal statuses (`REJECTED`, `SELECTED`, `OFFERED`, `HIRED`, `NOT_SELECTED`, `WITHDRAWN`).
   - Configurable via `WITHDRAWABLE_APPLICATION_STATUSES` constant in `src/modules/applications/applications.constants.js`.
   - Sets `status = "WITHDRAWN"`, records `ApplicationStatusHistory` (`changedBy = student user.id`, remarks), cancels any future `SCHEDULED`/`RESCHEDULED` interviews for that application if applicable, and preserves the application row.
3. **Verification Outcomes (`POST /api/v1/admin/applications/:id/verify`)**:
   - `VERIFIED`: Requires `eligibilityStatus === "ELIGIBLE"` (or prior override to `ELIGIBLE`); transitions `status` -> `VERIFIED`.
   - `NEEDS_REVIEW`: Sets `eligibilityStatus = "NEEDS_REVIEW"` and transitions `status` -> `UNDER_REVIEW` (if `SUBMITTED`) or keeps `ON_HOLD`/`UNDER_REVIEW`, recording remarks in `ApplicationStatusHistory` + `AuditLog` without introducing contradictory duplicate status columns.
   - `REJECTED`: Transitions `status` -> `REJECTED` with required/optional remarks.
4. **Timezone Handling**:
   - All backend datetimes (`deadline`, `scheduledAt`, `endAt`, timestamps) are stored and returned as UTC ISO-8601 strings (`Date.toISOString()`). Input schemas accept ISO-8601 datetimes (with timezone offset or `Z`, or `YYYY-MM-DD` / local datetime converted explicitly by the client with timezone offset).

---

## 7. Integration Dependencies

1. **Prabhat (`auth`, `students`, `resumes`, `eligibility`)**:
   - `requireApiRole`, `requireStudentContext`, `verifyResumeOwnership`, `evaluateEligibility` are all implemented and tested.
   - Note: `src/modules/students/students.service.js` computes `profileCompleted`; application submission will enforce `studentProfile.profileCompleted === true` and `user.accountStatus === "ACTIVE"`.
2. **Shivam (`notifications`, `audit`)**:
   - Not yet implemented in the repo (`.gitkeep` placeholders exist in `src/app/api/notifications/` and `src/services/email/templates/`).
   - Resolution: Create `src/modules/audit/` and `src/modules/notifications/` writing directly to Prisma `AuditLog` and `Notification` models with clean interfaces (`recordAuditLog`, `dispatchNotification`). Notification failures are caught and logged without failing the primary DB transaction.
3. **Aayansh (Storage / DevOps)**:
   - `src/lib/storage.js` provides `createSignedDownloadUrl(storageKey)` for both S3-compatible production and local dev `/api/v1/storage/mock-download`.

---

## 8. Testing Strategy

- **Unit Tests (`node --test`)**:
  - Company validation & projection sanitization (no `adminNotes` or contact secrets leaked).
  - Opening lifecycle state machine & eligibility criteria validation.
  - Application state transition validator, bulk action partial-failure validator, withdrawal policy, and snapshot builder.
  - Interview schedule/reschedule/cancel/complete validation & feedback role gating.
- **Route & Authorization Integration Tests (`node --test` with mocked/testable service or Prisma layer + real DB verification where possible)**:
  - Student blocked from admin endpoints (403).
  - Disabled accounts blocked (403).
  - HR vs ADMIN vs SUPER_ADMIN role matrix enforcement.
  - Student IDOR prevention (cannot read/withdraw another student's application or view another student's interviews, cannot attach another student's resume).
  - Internal interview feedback excluded from student & HR responses.
  - Duplicate application prevented, expired/paused/closed openings reject applications, inactive company cannot publish opening.
  - Bulk review returns per-ID success/failure summary and creates history only for successes.
  - Lint (`npm run lint`), Typecheck (`npm run typecheck`), and existing tests (`npm test`) pass after every milestone.

---

## 9. Ordered Implementation Milestones

1. **Milestone 1**: Repository audit and implementation plan (`docs/PRAVESH_IMPLEMENTATION_PLAN.md`).
2. **Milestone 2**: Schema verification (`Opening.additionalInstructions`), additive Prisma migration, `AuditLog` & `Notification` integration helpers (`src/modules/audit`, `src/modules/notifications`).
3. **Milestone 3**: Company management (`src/modules/companies` + `/api/v1/admin/companies*`).
4. **Milestone 4**: Opening management (`src/modules/openings` + `/api/v1/admin/openings*`).
5. **Milestone 5**: Student opportunity discovery & eligibility integration (`/api/v1/student/openings*`).
6. **Milestone 6**: Application submission, snapshots, ownership & withdrawal (`src/modules/applications` + `/api/v1/student/openings/[id]/apply`, `/api/v1/student/applications*`).
7. **Milestone 7**: Admin application review, status history, bulk operations & eligibility override (`/api/v1/admin/applications*`, `/api/v1/admin/dashboard`).
8. **Milestone 8**: Interview management & internal feedback (`src/modules/interviews` + `/api/v1/admin/interviews*`, `/api/v1/student/interviews`).
9. **Milestone 9**: Full audit & notification event wiring verification across all mutations.
10. **Milestone 10**: Frontend integration (`src/features/admin/*` API adapter + student portal discovery/applications/interviews pages).
11. **Milestone 11**: Comprehensive unit & integration test suite, security review, `docs/PRAVESH_API_CONTRACT.md`, `docs/PRAVESH_PROGRESS.md`, and final verification (`npm test`, `npm run lint`, `npm run typecheck`, `npm run build`).
