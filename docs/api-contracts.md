# EDC Recruitment Portal — Unified API Contract Register

**Version:** 1.0 (Aligned with SRS v2.0 & `feature/shivam-integration`)  
**Maintainer:** Shivam (Integration Lead)  
**Source of Truth:** Verified directly against `src/app/api/**`, `src/lib/*`, and `src/modules/**`.

---

## 1. Shared Conventions

### 1.1 Response Envelope (`src/lib/api-response.js`)

All `/api/auth/me` and `/api/v1/**` endpoints return JSON in this format (note: `/api/health` uses a standalone readiness payload):

- **200 OK (`ok(data, meta?)`):**
  ```json
  {
    "success": true,
    "data": {}
  }
  ```
- **201 Created (`created(data)`):**
  ```json
  {
    "success": true,
    "data": {}
  }
  ```
- **Error (`handleApiError(error)`):**
  ```json
  {
    "success": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Invalid request payload",
      "details": [
        { "path": "fieldName", "message": "Validation message" }
      ]
    }
  }
  ```

### 1.2 Standard Error Codes (`src/lib/errors.js`, `src/lib/api-response.js`)

| HTTP Status | `error.code` | Cause |
|---|---|---|
| `400` | `BAD_REQUEST` | Invalid UUID route param (`parseUuidParam`) or malformed JSON body (`parseBody`) |
| `401` | `UNAUTHORIZED` | Missing/invalid Clerk session or missing primary email |
| `403` | `FORBIDDEN` / `ELIGIBILITY_NOT_MET` | `DISABLED` account, legacy `Startup` role, insufficient role, ownership mismatch (IDOR), or ineligibility gate (`ELIGIBILITY_NOT_MET` on apply) |
| `404` | `NOT_FOUND` | Missing resource, incomplete student profile (`requireStudentContext`), or invisible opening (`DRAFT`/`PAUSED`/`CLOSED` to student) |
| `409` | `CONFLICT` | Unique constraint (`P2002`), invalid state transition, inactive company publish, expired opening, or deleting a resume attached to an application |
| `422` | `VALIDATION_ERROR` | Zod validation failure (`error.details` contains `{ path, message }[]`) |
| `500` | `INTERNAL_ERROR` | Unhandled server error |
| `200` / `503` | *(standalone)* | `GET /api/health` uses `{ status: "healthy" \| "unhealthy", ... }` without the standard `{ success, data }` envelope |

### 1.3 Pagination Convention

All implemented paginated endpoints return `{ items, total, page, pageSize }` directly inside `data` via `ok(page)` (compatible with `requestPage` in `src/lib/api-client.js`):

```json
{
  "success": true,
  "data": {
    "items": [],
    "total": 0,
    "page": 1,
    "pageSize": 10
  }
}
```

- **Query params:** `page` (integer `>= 1`, default `1`), `pageSize` (integer `1..100` for admin routes, `1..50` for student routes, default `10`).

### 1.4 Known Contract Mismatches (`BLOCKED / NEEDS CONFIRMATION`)

1. **Client Validation Error Field Mapping (`Resolved in src/lib/api-client.js`):**
   - `src/lib/api-client.js` (`requestJson` / `normalizeFieldErrors`) now converts `error.details` issues (including nested/array paths, duplicate paths, empty paths → `_form`, and plain string reasons → `_form`) into `ApiError.fields` while preserving `error.code`, `error.status`, `error.details`, and legacy `errors` / `error.fields` maps.
   - Coordinate with **Samar** and **Yash** to verify field-level error rendering in student and staff forms.
2. **HR Access to Companies (`NEEDS CONFIRMATION` — Prabhat / Pravesh):**
   - `GET /api/v1/admin/companies` and `GET /api/v1/admin/companies/:id` allow `ADMIN_ROLES` (`HR`, `ADMIN`, `SUPER_ADMIN`).
   - `src/features/admin/permissions.js` hides the `companies` section from `HR` in the UI.
3. **Legacy `Startup` Signup (`NEEDS CONFIRMATION` — Prabhat):**
   - SRS v2.0 excludes `STARTUP` in V1, and `requireApiUser()` blocks `Startup` with `403`, but `SIGNUP_ROLES` in `src/constants/roles.js` and `src/components/auth/signup-with-role.jsx` still expose `Startup` self-signup.

---

## 2. Platform & Auth Endpoints (Owner: Prabhat)

### `GET /api/health`
- **Auth:** Public
- **Response (`200` healthy / `503` unhealthy):**
  `{ status: "healthy" | "unhealthy", timestamp, services: { application: "up", database: "connected" | "disconnected" }, latency?: { databaseMs }, error? }`
- **Headers:** `Cache-Control: no-store, no-cache, must-revalidate`

### `GET /api/auth/me`
- **Auth:** Required (`ACTIVE` account; blocks `Startup` with `403`)
- **Roles:** `STUDENT`, `HR`, `ADMIN`, `SUPER_ADMIN`
- **Response (`200`):** `{ user: { id, clerkUserId, email, role, accountStatus, firstName, lastName, fullName, imageUrl } }`
- **Errors:** `401`, `403`

### `GET /api/v1/branches`
- **Auth:** Required (`ACTIVE` account)
- **Roles:** `STUDENT`, `HR`, `ADMIN`, `SUPER_ADMIN`
- **Response (`200`):** `{ branches: [{ id, name, code }] }`
- **Errors:** `401`, `403`

---

## 3. Student Foundation Endpoints (Owner: Prabhat)

### `GET /api/v1/student/profile`
- **Auth / Roles:** `STUDENT` (`ACTIVE`)
- **Response (`200`):** `{ profile: StudentProfile | null, completion: { percentage, completed, missingFields } }`

### `PATCH /api/v1/student/profile`
- **Auth / Roles:** `STUDENT` (`ACTIVE`)
- **Body:** `{ enrollmentNumber, fullName, phone, branchId, batchYear, currentSemester }` (all required on first create; partial on update)
- **Response (`200`):** `{ profile, completion }`
- **Errors:** `400`, `401`, `403`, `409` (duplicate `enrollmentNumber`), `422`

### `GET /api/v1/student/academics`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Response (`200`):** `{ academics: StudentAcademic[] }`

### `POST /api/v1/student/academics`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Body:** `{ qualification ("CLASS_10"|"CLASS_12"|"DIPLOMA"|"UG"|"PG"|"OTHER"), institution, boardOrUniversity, passingYear, percentageOrCgpa, backlogs? }`
- **Response (`201`):** `{ academic }` (starts with `verificationStatus: "PENDING"`)

### `PATCH /api/v1/student/academics/:id`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required, owns record)
- **Params:** `id` (UUID)
- **Body:** Partial `createAcademicSchema`
- **Response (`200`):** `{ academic }` (resets `verificationStatus` to `"PENDING"`)
- **Errors:** `400`, `403`, `404`, `422`

### `GET /api/v1/student/resumes`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Response (`200`):** `{ resumes: [{ id, title, isDefault, createdAt, file: { id, originalName, mimeType, sizeBytes, createdAt }, downloadUrl, downloadUrlExpiresAt }] }` (never exposes raw `storageKey`)

### `POST /api/v1/student/resumes`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Body:** `{ title, originalName (".pdf"), mimeType ("application/pdf"), sizeBytes (1..5242880), isDefault? }`
- **Response (`201`):** `{ resume: { id, title, status: "PENDING" }, upload: { url, expiresAt, method: "PUT", headers } }`

The reservation lasts 300 seconds. It is absent from lists and cannot be used in an application until completed. The default version does not change during reservation.

### Private file transfer

1. Send the raw PDF bytes to the returned relative URL with PUT and the supplied headers using the active student session. The gateway at `/api/v1/storage/file` verifies the method, signed token, expiry and owner. Expect 204. A second write before completion returns 409.
2. POST `/api/v1/student/resumes/:id/complete` using the reservation ID. No body is needed. Expect 200 with `data.resume`. The server checks the stored bytes before creating the file and version. Repeating completion for a finished version returns that version.
3. Refresh the list to obtain `downloadUrl`. GET it with the user's session. A student can download their own version. Staff access requires an attached application. Linked supported logo images are readable by active recruitment accounts. Never persist a signed URL. Expiry values are Unix seconds.

Invalid payloads return 422, invalid or expired signatures return 403, and unavailable storage returns 503. A missing object or expired reservation can return 404. A 429 includes Retry-After in seconds. An interrupted upload can be retried before expiry if no object was stored. After an uncertain PUT, try completion first.

### `DELETE /api/v1/student/resumes/:id`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required, owns resume)
- **Params:** `id` (UUID)
- **Response (`200`):** `{ deleted: true, id, cleanupPending }`
- **Errors:** `400`, `403`, `404`, `409` (resume attached to an application)

### `GET /api/v1/student/openings/:id/eligibility`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Params:** `id` (UUID)
- **Response (`200`):** `{ openingId, status ("ELIGIBLE"|"INELIGIBLE"|"NEEDS_REVIEW"), reasons: string[], snapshot }`
- **Errors:** `400`, `404` (opening not `PUBLISHED` or company not `ACTIVE`)

---

## 4. Student Recruitment Endpoints (Owner: Pravesh)

### `GET /api/v1/student/openings`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Query:** `page`, `pageSize` (1..50), `search`, `companyId`, `employmentType`, `workMode`, `sortBy` (`"deadline"` | `"newest"`)
- **Response (`200`):** `{ items, total, page, pageSize }` (only `PUBLISHED` openings of `ACTIVE` companies with `deadline > now`; includes per-student `eligibility` & `application` summary; strips `adminNotes` and company contact fields)

### `GET /api/v1/student/openings/:id`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Params:** `id` (UUID)
- **Response (`200`):** `{ opening }` (`404` if not `PUBLISHED`, inactive company, or expired)

### `POST /api/v1/student/openings/:id/apply`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, completed profile & academics)
- **Params:** `id` (UUID)
- **Body:** `{ resumeId (UUID) }`
- **Response (`201`):** `{ application }`
- **Errors:** `400`, `403` (ineligible or resume not owned), `404`, `409` (duplicate application, expired deadline, or closed opening), `422`

### `GET /api/v1/student/applications`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Query:** `page`, `pageSize` (1..50), `status` (`ApplicationStatus`)
- **Response (`200`):** `{ items, total, page, pageSize }`

### `GET /api/v1/student/applications/:id`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required, owns application)
- **Params:** `id` (UUID)
- **Response (`200`):** `{ application }` (includes signed resume URL, `statusHistory`, student-safe `interviews`; excludes internal `feedbacks` and `adminNotes`)

### `POST /api/v1/student/applications/:id/withdraw`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required, owns application)
- **Params:** `id` (UUID)
- **Body:** `{ remarks? }` (optional)
- **Response (`200`):** `{ application }` (cancels open `SCHEDULED`/`RESCHEDULED` interviews; `409` if in terminal status)

### `GET /api/v1/student/interviews`
- **Auth / Roles:** `STUDENT` (`ACTIVE`, profile required)
- **Query:** `page`, `pageSize` (1..50), `status` (`InterviewStatus`)
- **Response (`200`):** `{ items, total, page, pageSize }` (excludes internal `feedbacks`)

---

## 5. Admin Recruitment Endpoints (Owner: Pravesh)

### Dashboard
- **`GET /api/v1/admin/dashboard`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` → `200`: `{ counts, applicationVolume, upcomingInterviews, recentApplications }`

### Companies
- **`GET /api/v1/admin/companies`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` | Query: `page`, `pageSize` (1..100), `search`, `status`, `industry` → `200`: `{ items, total, page, pageSize }`
- **`POST /api/v1/admin/companies`** — Roles: `ADMIN`, `SUPER_ADMIN` | Body: `{ name, description?, website?, industry?, location?, logoFileId?, contactPerson?, contactEmail?, contactPhone?, adminNotes?, status? }` → `201`: `{ company }`
- **`GET /api/v1/admin/companies/:id`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` → `200`: `{ company }`
- **`PATCH /api/v1/admin/companies/:id`** — Roles: `ADMIN`, `SUPER_ADMIN` → `200`: `{ company }`
- **`PATCH /api/v1/admin/companies/:id/status`** — Roles: `ADMIN`, `SUPER_ADMIN` | Body: `{ status: "ACTIVE"|"INACTIVE" }` → `200`: `{ company }`

### Openings
- **`GET /api/v1/admin/openings`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` | Query: `page`, `pageSize` (1..100), `search`, `companyId`, `status`, `employmentType`, `workMode` → `200`: `{ items, total, page, pageSize }`
- **`POST /api/v1/admin/openings`** — Roles: `ADMIN`, `SUPER_ADMIN` → `201`: `{ opening }` (`DRAFT`)
- **`GET /api/v1/admin/openings/:id`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` → `200`: `{ opening }`
- **`PATCH /api/v1/admin/openings/:id`** — Roles: `ADMIN`, `SUPER_ADMIN` → `200`: `{ opening }` (blocked when `CLOSED`/`ARCHIVED`)
- **`POST /api/v1/admin/openings/:id/publish`** — Roles: `ADMIN`, `SUPER_ADMIN` → `200`: `{ opening }`
- **`POST /api/v1/admin/openings/:id/pause`** — Roles: `ADMIN`, `SUPER_ADMIN` → `200`: `{ opening }`
- **`POST /api/v1/admin/openings/:id/close`** — Roles: `ADMIN`, `SUPER_ADMIN` → `200`: `{ opening }`
- **`POST /api/v1/admin/openings/:id/archive`** — Roles: `SUPER_ADMIN` → `200`: `{ opening }`

### Applications
- **`GET /api/v1/admin/applications`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` | Query: `page`, `pageSize` (1..100), `search`, `companyId`, `openingId`, `branchId`, `batchYear`, `status`, `eligibilityStatus`, `submittedDate`, `submittedFrom`, `submittedTo` → `200`: `{ items, total, page, pageSize }`
- **`GET /api/v1/admin/applications/:id`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` stripped for `HR`) → `200`: `{ application }`
- **`PATCH /api/v1/admin/applications/:id/status`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` (`SELECTED`, `OFFERED`, `HIRED`, `NOT_SELECTED` require `ADMIN`/`SUPER_ADMIN`) | Body: `{ status, remarks? }` → `200`: `{ application }`
- **`POST /api/v1/admin/applications/:id/verify`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` | Body: `{ outcome: "VERIFIED"|"NEEDS_REVIEW"|"REJECTED", remarks? }` → `200`: `{ application }`
- **`POST /api/v1/admin/applications/bulk-action`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` (final decisions require `ADMIN`/`SUPER_ADMIN`) | Body: `{ applicationIds: UUID[] (1..100), action, remarks? }` → `200`: `{ action, summary: { requested, succeeded, failed }, results }`
- **`POST /api/v1/admin/applications/:id/eligibility-override`** — Roles: `ADMIN`, `SUPER_ADMIN` | Body: `{ eligibilityStatus: "ELIGIBLE"|"INELIGIBLE"|"NEEDS_REVIEW", reason }` → `200`: `{ application }`

### Interviews
- **`GET /api/v1/admin/interviews`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` omitted for `HR`) | Query: `page`, `pageSize` (1..100), `status`, `applicationId`, `openingId`, `search` → `200`: `{ items, total, page, pageSize }`
- **`POST /api/v1/admin/interviews`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` | Body: `{ applicationId, roundNumber?, title, scheduledAt, endAt?, mode, venue?, meetingLink?, instructions? }` → `201`: `{ interview }`
- **`GET /api/v1/admin/interviews/:id`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` omitted for `HR`) → `200`: `{ interview }`
- **`PATCH /api/v1/admin/interviews/:id`** — Roles: `HR`, `ADMIN`, `SUPER_ADMIN` → `200`: `{ interview }`
- **`POST /api/v1/admin/interviews/:id/feedback`** — Roles: `ADMIN`, `SUPER_ADMIN` | Body: `{ rating? (0..10), feedback, recommendation? }` → `201`: `{ feedback }`

---

## 6. Notifications & Audit Logging Endpoints (Owner: Shivam)

### `GET /api/v1/student/notifications`
- **Auth / Roles:** `STUDENT` (`ACTIVE`)
- **Ownership:** Scoped strictly to authenticated `user.id`.
- **Query Params:** `page` (default `1`), `pageSize` (`1..50`, default `10`), `isRead` (`"true"` | `"false"`), `type` (`NotificationType`)
- **Response (`200`):** `{ items, total, page, pageSize, unreadCount }`
- **Errors:** `401`, `403`, `422`

### `PATCH /api/v1/student/notifications/:id/read`
- **Auth / Roles:** `STUDENT` (`ACTIVE`)
- **Params:** `id` (UUID)
- **Ownership:** Verifies `notification.userId === user.id` (`403` on mismatch, `404` if missing). Idempotent if already read.
- **Response (`200`):** `{ notification }`
- **Errors:** `400`, `401`, `403`, `404`

### `POST /api/v1/student/notifications/read-all`
- **Auth / Roles:** `STUDENT` (`ACTIVE`)
- **Response (`200`):** `{ updatedCount }`
- **Errors:** `401`, `403`

### `GET /api/v1/admin/audit-logs`
- **Auth / Roles:** `ADMIN`, `SUPER_ADMIN` (`ACTIVE`; rejects `STUDENT` and `HR` with `403`)
- **Query Params:** `page` (default `1`), `pageSize` (`1..100`, default `20`), `actorId` (UUID), `action`, `entityType`, `entityId` (UUID), `from` (`YYYY-MM-DD` or ISO-8601), `to` (`YYYY-MM-DD` or ISO-8601; must be `>= from`)
- **Ordering:** `createdAt DESC, id DESC` (read-only; no mutation routes exist).
- **Response (`200`):** `{ items, total, page, pageSize }` (each item includes `actor: { id, email, role }`)
- **Errors:** `401`, `403`, `422`

---

## 7. Cross-Module Event Contracts (`src/modules/events/events.contracts.js`)

| Event | Producer & Owner | Payload Contract | Notification & Audit Effects | Failure Behavior |
|---|---|---|---|---|
| `opening.published` | `openings.service.js` (`transitionOpeningStatus`) — **Pravesh** | `{ openingId, companyId, companyName, title, actorId, targetStudentUserIds }` | **Notification:** `OPENING_PUBLISHED` to matching active students (`take: 500` on `DRAFT → PUBLISHED`).<br>**Audit:** `OPENING_PUBLISHED` (`Opening`). | Audit is transactional; notification failure is logged (`[OPENING_PUBLISH_NOTIFY_WARN]` / `[NOTIFICATION_DISPATCH_WARN]`) and never rolls back publish. |
| `application.submitted` | `applications.service.js` (`applyToOpening`) — **Pravesh** | `{ applicationId, openingId, openingTitle, companyName, studentUserId, resumeId, eligibilityStatus }` | **Notification:** `APPLICATION_SUBMITTED` to applicant.<br>**Audit:** `APPLICATION_SUBMITTED` (`Application`). | Audit is transactional; notification runs post-commit and never fails application submission. |
| `application.status_changed` | `applications.service.js` (`applySingleTransition`) — **Pravesh** | `{ applicationId, studentUserId, openingTitle, companyName, actorId, previousStatus, newStatus, remarks? }` | **Notification:** `APPLICATION_VERIFIED`, `APPLICATION_SHORTLISTED`, `APPLICATION_REJECTED`, `DECISION_UPDATED`, or `SYSTEM` to applicant.<br>**Audit:** `APPLICATION_{STATUS}` (`Application`). | Audit is transactional; notification runs post-commit and never fails single or bulk review actions. |
| `interview.scheduled` | `interviews.service.js` (`createInterview`) — **Pravesh** | `{ interviewId, applicationId, studentUserId, actorId, roundNumber, title, scheduledAt, mode }` | **Notification:** `INTERVIEW_SCHEDULED` to applicant.<br>**Audit:** `INTERVIEW_SCHEDULED` (`Interview`). | Audit is transactional; notification post-commit and never fails interview scheduling. |
| `interview.updated` | `interviews.service.js` (`updateInterview`) — **Pravesh** | `{ interviewId, applicationId, studentUserId, actorId, previousStatus, newStatus, title, scheduledAt }` | **Notification:** `INTERVIEW_RESCHEDULED`, `INTERVIEW_CANCELLED`, or `SYSTEM` to applicant.<br>**Audit:** `INTERVIEW_{STATUS}` (`Interview`). | Audit is transactional; notification runs post-commit and never fails interview updates. |

---

## 8. Pending / Optional Endpoints (Not Yet Implemented)

| Endpoint | Owner | Status |
|---|---|---|
| `GET /api/v1/admin/notifications` | Shivam | **Optional / NEEDS CONFIRMATION** (only if required by agreed admin UI) |
| `GET/PATCH /api/v1/admin/students*` | Prabhat | **Not Implemented** (SRS §11.2) |
