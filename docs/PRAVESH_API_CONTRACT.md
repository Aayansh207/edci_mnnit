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
- **Request Body**: Partial company fields
- **Success (`200`)**: `{ company }` (writes `COMPANY_UPDATED` audit log)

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
- **Request Body**: Partial opening fields (blocked when status is `CLOSED` or `ARCHIVED`; audits `OPENING_ELIGIBILITY_MODIFIED` when criteria change on a `PUBLISHED` opening)
- **Success (`200`)**: `{ opening }`

### `POST /api/v1/admin/openings/:id/publish`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Rules**: Valid from `DRAFT` or `PAUSED`; requires `company.status === "ACTIVE"` and future `deadline`. Dispatches `OPENING_PUBLISHED` notifications to matching active students.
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
- **Query Params**: `page`, `pageSize` (1..50), `search`, `companyId`, `employmentType`, `workMode`, `sortBy` (`deadline` | `newest`)
- **Visibility Rules**: Returns ONLY `PUBLISHED` openings of `ACTIVE` companies with `deadline > now`. Strips `adminNotes` and confidential company contact details. Includes per-student `eligibility` evaluation and existing `application` summary.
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
- **Ownership**: Verifies `application.studentId === studentProfile.id` (`403` on mismatch). Excludes internal feedback and admin notes. Includes signed resume download URL, status history, and student-safe interview schedules.
- **Success (`200`)**: `{ application }`

### `POST /api/v1/student/applications/:id/withdraw`
- **Auth**: Required (`ACTIVE`, `STUDENT`)
- **Ownership**: Verifies `application.studentId === studentProfile.id`.
- **Request Body**: `{ remarks? }` (optional)
- **Rules**: Allowed only when `status` is in `WITHDRAWABLE_APPLICATION_STATUSES` (blocks terminal `REJECTED`, `HIRED`, `NOT_SELECTED`, `WITHDRAWN`). Preserves application, records history, cancels open interviews.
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
- **Query Params**: `page`, `pageSize`, `search`, `companyId`, `openingId`, `branchId`, `batchYear`, `status`, `eligibilityStatus`, `submittedDate`, `submittedFrom`, `submittedTo`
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
- **Request Body**: `{ applicationIds: UUID[], action: "VERIFY"|"FLAG_FOR_REVIEW"|"SHORTLIST"|"HOLD"|"REJECT"|"MOVE_TO_INTERVIEW"|"COMPLETE_INTERVIEW"|"SELECT"|"OFFER"|"HIRE"|"NOT_SELECTED", remarks? }`
- **Success (`200`)**: `{ action, summary: { requested, succeeded, failed }, results: [{ applicationId, studentName, success, previousStatus, status, error }] }`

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
- **Request Body**: `{ applicationId, roundNumber?, title, scheduledAt (UTC ISO-8601 future), endAt?, mode ("ONLINE"|"OFFLINE"), venue?, meetingLink? (HTTPS), instructions? }`
- **Success (`201`)**: `{ interview }`

### `GET /api/v1/admin/interviews/:id`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` omitted for `HR`)
- **Success (`200`)**: `{ interview }`

### `PATCH /api/v1/admin/interviews/:id`
- **Auth**: Required (`ACTIVE`)
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Request Body**: Partial `{ roundNumber, title, scheduledAt, endAt, mode, venue, meetingLink, instructions, status ("SCHEDULED"|"RESCHEDULED"|"COMPLETED"|"CANCELLED") }`
- **Success (`200`)**: `{ interview }`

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
