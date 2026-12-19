# Pravesh — Core Recruitment Backend API Contract

All endpoints share the standard envelope from `src/lib/api-response.js`:

### Success Envelope
```json
{
  "success": true,
  "data": {}
}
```

### Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Readable explanation",
    "details": []
  }
}
```

### Standard Pagination Format (`requestPage` compatible)
Paginated list endpoints return `data` as:
```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "pageSize": 10
}
```

### Common Error Codes
- `400 BAD_REQUEST`: Invalid UUID route parameter or malformed JSON body.
- `401 UNAUTHORIZED`: Missing or invalid Clerk session.
- `403 FORBIDDEN`: Disabled account, insufficient role, ownership mismatch (IDOR), or ineligibility gate.
- `404 NOT_FOUND`: Resource missing or invisible (e.g., DRAFT/PAUSED/CLOSED opening to student).
- `409 CONFLICT`: Duplicate record (`P2002`), invalid state transition, inactive company publish, or expired/closed opening.
- `422 VALIDATION_ERROR`: Zod validation failure (`details` contains `{ path, message }[]`).

---

## 1. Admin Company Management

### `POST /api/v1/admin/companies`
- **Auth**: Required (`ACTIVE` account)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Request Body**: `{ name, description?, website?, industry?, location?, logoFileId?, contactPerson?, contactEmail?, contactPhone?, adminNotes?, status? ("ACTIVE"|"INACTIVE") }`
- **Success (`201`)**: `{ company }`
- **Errors**: `401`, `403`, `409` (duplicate name), `400` (missing logoFileId), `422`

### `GET /api/v1/admin/companies`
- **Auth**: Required (`ACTIVE` account)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Query Params**: `page` (default 1), `pageSize` (1..100, default 10), `search`, `status` (`ACTIVE`|`INACTIVE`), `industry`
- **Success (`200`)**: `{ items, total, page, pageSize }`

### `GET /api/v1/admin/companies/:id`
- **Auth**: Required (`ACTIVE` account)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Success (`200`)**: `{ company }` (includes signed `logo`, `openings[]`, `openingsCount`, `adminNotes`, contact fields)
- **Errors**: `400`, `401`, `403`, `404`

### `PATCH /api/v1/admin/companies/:id`
- **Auth**: Required (`ACTIVE` account)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Request Body**: Partial editable company fields (`name`, `description`, `website`, `industry`, `location`, `logoFileId`, `contactPerson`, `contactEmail`, `contactPhone`, `adminNotes`). **Strictly rejects `status` and unknown keys with HTTP `422`** (status changes are exclusively managed by `PATCH /api/v1/admin/companies/:id/status`). Empty strings on optional fields clear them to `null`; omitted properties preserve existing values.
- **Logo validation**: `logoFileId` must reference an existing JPEG/PNG/WebP `File` not linked to any student resume.
- **Success (`200`)**: `{ company }` (writes `COMPANY_UPDATED` audit log atomically inside a locked transaction; never changes `status`).

### `GET /api/v1/admin/companies` & `GET /api/v1/admin/companies/:id` — HR Projection Note
- `ADMIN` / `SUPER_ADMIN` receive full details including `contactPerson`, `contactEmail`, `contactPhone`, `adminNotes`, `createdBy`, and `updatedBy`.
- `HR` receives a non-confidential summary/selector projection (omits `contactPerson`, `contactEmail`, `contactPhone`, `adminNotes`, `createdBy`, `updatedBy`) so HR filtering in Applications/Openings works without exposing internal contacts or admin notes. *(Open policy confirmation item for Prabhat & Yash if HR ever needs direct company contacts.)*

### `PATCH /api/v1/admin/companies/:id/status`
- **Auth**: Required (`ACTIVE` account)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Request Body**: `{ status: "ACTIVE" | "INACTIVE" }`
- **Success (`200`)**: `{ company }` (preserves all historical openings/applications; writes audit log)

---

## 2. Admin Recruitment Opening Management

### `POST /api/v1/admin/openings`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Request Body**: `{ companyId, title, description, responsibilities?, qualifications?, employmentType ("FULL_TIME"|"INTERN"|"PART_TIME"|"CONTRACT"), workMode ("ONSITE"|"REMOTE"|"HYBRID"), location?, compensation?, minCgpa?, maxBacklogs?, eligibleBatchYears?, eligibleBranchIds?, minSemester?, maxSemester?, deadline, vacancies?, additionalInstructions? }`
- **Success (`201`)**: `{ opening }` (created in `DRAFT` status)
- **Errors**: `404` (company missing), `422` (past deadline, invalid semester bounds)

### `GET /api/v1/admin/openings`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Query Params**: `page`, `pageSize`, `search`, `companyId`, `status`, `employmentType`, `workMode`
- **Success (`200`)**: `{ items, total, page, pageSize }`

### `GET /api/v1/admin/openings/:id`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Success (`200`)**: `{ opening }` (includes `company`, `eligibleBranches`, `allowedActions`, `applicationsCount`)

### `PATCH /api/v1/admin/openings/:id`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Request Body**: Partial opening fields (strict object; rejects `status` and unknown keys with `422`). Omitted fields preserve existing values (`eligibleBatchYears` and `eligibleBranchIds` defaults apply only on `POST` creation). Explicit empty arrays (`[]`) clear only the corresponding restriction. All branch validation, merged semester validation, relation updates, and audit logs execute inside a single transaction with `FOR UPDATE` locking. Blocked with `409` when status is `CLOSED` or `ARCHIVED`. Canonicalizes (deduplicates + sorts) criteria before comparison so no spurious `OPENING_ELIGIBILITY_MODIFIED` audit is logged when criteria are unchanged.
- **Date-only deadline semantics**: `YYYY-MM-DD` deadlines are validated against the real Gregorian calendar (rejecting e.g. `2026-02-30` with `422`) and interpreted as end-of-day in institute timezone **`Asia/Kolkata` (IST, `23:59:59.999+05:30` = `18:29:59.999Z`)**.
- **Success (`200`)**: `{ opening }`

### `POST /api/v1/admin/openings/:id/publish`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Rules**: Valid from `DRAFT` or `PAUSED`; re-validates `company.status === "ACTIVE"` (with `FOR SHARE` lock on company and `FOR UPDATE` on opening) and future `deadline` inside the transaction. On initial `DRAFT -> PUBLISHED`, dispatches `OPENING_PUBLISHED` notifications via cursor-paginated batches (`dispatchBatchedNotifications`, no 500-student cap), skipping users who already have an `OPENING_PUBLISHED` notification for that opening (preventing duplicate sends on retry or pause/resume).
- **Success (`200`)**: `{ opening }`

### `POST /api/v1/admin/openings/:id/pause`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Rules**: Valid from `PUBLISHED` -> `PAUSED`.

### `POST /api/v1/admin/openings/:id/close`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Rules**: Valid from `PUBLISHED` or `PAUSED` -> `CLOSED`.

### `POST /api/v1/admin/openings/:id/archive`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `SUPER_ADMIN`
- **Rules**: Valid from `DRAFT` or `CLOSED` -> `ARCHIVED`.

---

## 3. Student Opportunity Discovery

### `GET /api/v1/student/openings`
- **Auth**: Required (`ACTIVE`, `STUDENT` with profile)
- **Query Params**: `page`, `pageSize` (1..50), `search`, `companyId`, `employmentType`, `workMode`, `eligibilityStatus` (`ELIGIBLE` | `INELIGIBLE` | `NEEDS_REVIEW`), `sortBy` (`deadline` | `newest`)
- **Visibility & Filtering Rules**: Reuses shared `getAcceptingOpeningsWhere(now)` (`PUBLISHED`, `ACTIVE` company, `deadline > now`). When `eligibilityStatus` is provided, eligibility is evaluated **before** counting and paginating so `total` and page boundaries are exact. Sorting uses a deterministic `id` tie-breaker. Strips `adminNotes` and confidential company contact details. Includes per-student `eligibility` evaluation and existing `application` summary.
- **Success (`200`)**: `{ items, total, page, pageSize }`

### `GET /api/v1/student/openings/:id`
- **Auth**: Required (`ACTIVE`, `STUDENT` with profile)
- **Success (`200`)**: `{ opening }` (same visibility & sanitization guarantees; `404` otherwise)

### `GET /api/v1/student/openings/:id/eligibility`
- **Auth**: Required (`ACTIVE`, `STUDENT` with profile)
- **Success (`200`)**: `{ openingId, status, reasons, snapshot }` (existing Prabhat endpoint reused)

---

## 4. Student Application Lifecycle

### `POST /api/v1/student/openings/:id/apply`
- **Auth**: Required (`ACTIVE`, `STUDENT` with completed profile & academics)
- **Request Body**: `{ resumeId }`
- **Validation**: Enforces `profileCompleted`, `PUBLISHED` opening, `ACTIVE` company, `deadline > now`, `verifyResumeOwnership`, `evaluateEligibility` (blocks `INELIGIBLE`), and duplicate protection (`@@unique([studentId, openingId])`). Preserves immutable snapshots inside `eligibilitySnapshot`.
- **Success (`201`)**: `{ application }`

### `GET /api/v1/student/applications`
- **Auth**: Required (`ACTIVE`, `STUDENT`)
- **Query Params**: `page`, `pageSize`, `status`
- **Ownership**: Scoped strictly to `studentProfile.id`.
- **Success (`200`)**: `{ items, total, page, pageSize }`

### `GET /api/v1/student/applications/:id`
- **Auth**: Required (`ACTIVE`, `STUDENT`)
- **Ownership**: Verifies `application.studentId === studentProfile.id` (`403` on mismatch). Uses an explicit student-safe projection: excludes internal `feedbacks`, `adminNotes`, `storageKey`, internal `eligibilitySnapshot.overrides` (`actorId`, `actorEmail`, `reason`, `overriddenAt`), and staff-only `statusHistory[].remarks` (remarks are included only for initial `SUBMITTED` or the student's own `WITHDRAWN` entry). Includes signed resume download URL, student-safe status history, and student-safe interview schedules.
- **Success (`200`)**: `{ application }`

### `POST /api/v1/student/applications/:id/withdraw`
- **Auth**: Required (`ACTIVE`, `STUDENT`)
- **Ownership**: Verifies `application.studentId === studentProfile.id` (`403` on mismatch; `404` if missing).
- **Request Body**: Optional `{ remarks? }` (strict object; max 2,000 trimmed chars; whitespace-only strings normalize to `null`). Body is read once as text: genuinely empty/whitespace bodies behave as `{}`, malformed JSON returns **`400 BAD_REQUEST`**, and schema errors (e.g., numeric `remarks`, >2,000 chars, `null`, unknown keys) return **`422 VALIDATION_ERROR`** without calling the withdrawal service or mutating any row.
- **Rules**: Allowed only when `status` is in `WITHDRAWABLE_APPLICATION_STATUSES` (`409` on terminal/already withdrawn). Runs inside one locked transaction, cancels open `SCHEDULED`/`RESCHEDULED` interviews, and preserves `COMPLETED` rounds.
- **Success (`200`)**: `{ application }`

---

## 5. Admin Application Review & Dashboard

### `GET /api/v1/admin/dashboard`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Success (`200`)**: `{ counts, applicationVolume, upcomingInterviews, recentApplications }`

### `GET /api/v1/admin/applications`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Query Params**: `page`, `pageSize`, `search`, `companyId`, `openingId`, `branchId`, `batchYear`, `status`, `schedulable` (`true`|`false` — filters strictly to `SHORTLISTED`, `INTERVIEW_SCHEDULED`, `INTERVIEW_COMPLETED` before counting/paging), `eligibilityStatus`, `submittedDate` (valid `YYYY-MM-DD`, IST day boundaries; takes precedence over `submittedFrom`/`submittedTo` when provided), `submittedFrom` (`YYYY-MM-DD` or ISO-8601), `submittedTo` (`YYYY-MM-DD` or ISO-8601; must be `>= submittedFrom`). Invalid calendar dates or reversed ranges return `422`.
- **Success (`200`)**: `{ items, total, page, pageSize }`

### `GET /api/v1/admin/applications/:id`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` stripped for `HR`)
- **Success (`200`)**: `{ application }` (includes `academics`, `eligibilitySnapshot`, signed `resume`, `statusHistory`, `interviews`)

### `PATCH /api/v1/admin/applications/:id/status`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`SELECTED`, `OFFERED`, `HIRED`, `NOT_SELECTED` require `ADMIN` or `SUPER_ADMIN`)
- **Request Body**: `{ status, remarks? }`
- **Success (`200`)**: `{ application }`

### `POST /api/v1/admin/applications/:id/verify`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Request Body**: `{ outcome: "VERIFIED" | "NEEDS_REVIEW" | "REJECTED", remarks? }`
- **Success (`200`)**: `{ application }`

### `POST /api/v1/admin/applications/bulk-action`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (final-decision bulk actions require `ADMIN` or `SUPER_ADMIN`)
- **Request Body**: `{ applicationIds: UUID[] (1..100), action: "VERIFY"|"FLAG_FOR_REVIEW"|"SHORTLIST"|"HOLD"|"REJECT"|"MOVE_TO_INTERVIEW"|"COMPLETE_INTERVIEW"|"SELECT"|"OFFER"|"HIRE"|"NOT_SELECTED", remarks? }` (repeated IDs are explicitly deduplicated; `MOVE_TO_INTERVIEW` requires an active interview round and `COMPLETE_INTERVIEW` requires zero active rounds and >=1 completed round).
- **Success (`200`)**: `{ action, summary: { requested, received, duplicatesRemoved, succeeded, failed }, results: [{ applicationId, studentName, success, previousStatus, status, error }] }` (`requested === succeeded + failed`)

### `POST /api/v1/admin/applications/:id/eligibility-override`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Request Body**: `{ eligibilityStatus: "ELIGIBLE"|"INELIGIBLE"|"NEEDS_REVIEW", reason }`
- **Success (`200`)**: `{ application }` (never modifies `student_academics`; logs `ELIGIBILITY_OVERRIDDEN` audit entry)

---

## 6. Interview Management

### `GET /api/v1/admin/interviews`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` omitted for `HR`)
- **Query Params**: `page`, `pageSize`, `status`, `applicationId`, `openingId`, `search`
- **Success (`200`)**: `{ items, total, page, pageSize }`

### `POST /api/v1/admin/interviews`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Request Body**: `{ applicationId, roundNumber?, title, scheduledAt (UTC ISO-8601 future), endAt? (must be > scheduledAt), mode ("ONLINE"|"OFFLINE"), venue?, meetingLink? (strict HTTPS URL), instructions? }`
- **Lifecycle Rules**: Aligned with SRS §6.4/§7.2 — requires parent application status in `SHORTLISTED`, `INTERVIEW_SCHEDULED`, or `INTERVIEW_COMPLETED` (not `VERIFIED` directly). Serializes round assignment under a parent application row lock; rejects duplicate `roundNumber` values per application with `409`. Clears `venue` for `ONLINE` rounds and `meetingLink` for `OFFLINE` rounds.
- **Success (`201`)**: `{ interview }`

### `GET /api/v1/admin/interviews/:id`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` omitted from query and response for `HR`)
- **Success (`200`)**: `{ interview }`

### `PATCH /api/v1/admin/interviews/:id`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Request Body**: Partial `{ roundNumber, title, scheduledAt, endAt, mode, venue, meetingLink, instructions, status ("SCHEDULED"|"RESCHEDULED"|"COMPLETED"|"CANCELLED") }`
- **Lifecycle & Reconciliation Rules**: Clears obsolete `venue`/`meetingLink` when switching modes; enforces unique `roundNumber` per application; locks parent application row. When cancelling/completing a round while parent is `INTERVIEW_SCHEDULED`: if any active round remains, keep `INTERVIEW_SCHEDULED`; else if any `COMPLETED` round remains, transition to `INTERVIEW_COMPLETED`; else restore the recorded prior pre-interview status from `application_status_history` (returns `409` if no prior history exists rather than inventing a fallback). Never reopens withdrawn or terminal applications.
- **Success (`200`)**: `{ interview }`

---

## 7. Remaining Open Policy Decisions
- **Pre-submission eligibility override**: `INELIGIBLE` students currently receive `403 ELIGIBILITY_NOT_MET` on `POST .../apply`; eligibility override applies only to existing applications. Pre-submission approval requires an agreed schema/policy decision.
- **HR access to company contact details**: `GET /api/v1/admin/companies*` returns a non-confidential summary/selector projection to `HR` (stripping `adminNotes` and contact fields) while `ADMIN`/`SUPER_ADMIN` receive full records. Confirm final HR permission policy with Prabhat and Yash.
- **Student withdrawal notifications**: `POST .../withdraw` records history and `APPLICATION_WITHDRAWN` audit log without creating a notification. Confirm if confirmation notifications are desired.
- **Cross-restart exactly-once opening publish notifications**: Intra-process cursor batching + unnotified-user filtering prevents duplicate sends on retries; durable cross-restart delivery tracking requires an agreed delivery-attempt table.
- **Student-visible status messages vs internal staff remarks**: `statusHistory[].remarks` is treated as internal staff-only (except on initial `SUBMITTED` and student-owned `WITHDRAWN` entries). Adding a separate student-facing message requires schema approval.

### `POST /api/v1/admin/interviews/:id/feedback`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Request Body**: `{ rating? (0..10), feedback, recommendation? ("STRONG_YES"|"YES"|"HOLD"|"NO") }`
- **Success (`201`)**: `{ feedback }`

### `GET /api/v1/student/interviews`
- **Auth**: Required (`ACTIVE`, `STUDENT`)
- **Ownership**: Scoped strictly to `studentProfile.id`; excludes all internal feedback.
- **Query Params**: `page`, `pageSize`, `status`
- **Success (`200`)**: `{ items, total, page, pageSize }`
