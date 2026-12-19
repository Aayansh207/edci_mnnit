# EDC MNNIT Recruitment Portal — Postman Testing Guide

This guide lists every implemented backend API endpoint with exact URLs, HTTP methods, authentication/role requirements, sample request payloads matching the Zod schemas, and expected responses.

---

## 1. Setting Up Postman Authentication (Clerk Session Cookie)

Because the API routes authenticate via Clerk (`@clerk/nextjs/server` `currentUser()`), Postman requests must include the active Clerk browser session cookie (`__session`) for the role you are testing:

1. Start the app (`npm run dev`) and sign in at `http://127.0.0.1:3000/sign-in` as the user you want to test (`STUDENT`, `HR`, `ADMIN`, or `SUPER_ADMIN`).
2. Open Browser **DevTools** -> **Application** (Chrome) or **Storage** (Firefox) -> **Cookies** -> `http://127.0.0.1:3000`.
3. Copy the value of the **`__session`** cookie (note: Clerk short-lived session tokens refresh periodically; if you get `401`, refresh the browser tab and copy the fresh `__session` value).
4. In Postman, set a collection/environment variable `session_cookie` and add the header to every authenticated request:
   - `Cookie: __session={{session_cookie}}`
   - `Content-Type: application/json` (for `POST` / `PATCH`)
   - `Accept: application/json`

**Base URL**: `http://127.0.0.1:3000`

### Standard Response Envelopes
- **Success**: `{ "success": true, "data": { ... } }`
- **Paginated `data`**: `{ "items": [...], "total": 12, "page": 1, "pageSize": 10 }`
- **Error**: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

---

## 2. Prerequisite Setup Requests (Health, Branches & Student Profile/Resume)

### 2.1 Health Check (Public)
- **Method & URL**: `GET {{baseUrl}}/api/health`
- **Auth**: None
- **Expected (`200`)**: `{ "status": "healthy", "services": { "application": "up", "database": "connected" }, ... }`

### 2.2 Current Authenticated User
- **Method & URL**: `GET {{baseUrl}}/api/auth/me`
- **Auth**: Any active user (`Cookie: __session={{session_cookie}}`)
- **Expected (`200`)**: `{ "success": true, "data": { "user": { "id": "...", "email": "...", "role": "STUDENT", "accountStatus": "ACTIVE" } } }`

### 2.3 List Active Branches
- **Method & URL**: `GET {{baseUrl}}/api/v1/branches`
- **Auth**: Any active user
- **Expected (`200`)**: `{ "success": true, "data": { "branches": [{ "id": "<CSE_BRANCH_UUID>", "name": "Computer Science and Engineering", "code": "CSE" }, ...] } }`
  > Save the `CSE` and `ME` branch UUIDs for the requests below.

### 2.4 Create / Update Student Profile (`STUDENT`)
- **Method & URL**: `PATCH {{baseUrl}}/api/v1/student/profile`
- **Auth**: `STUDENT`
- **Body**:
```json
{
  "enrollmentNumber": "20234001",
  "fullName": "Aarav Mehta",
  "phone": "9876543210",
  "branchId": "<CSE_BRANCH_UUID>",
  "batchYear": 2027,
  "currentSemester": 6
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "profile": { ... }, "completion": { "percentage": 86, "completed": false, "missingFields": ["academics"] } } }`

### 2.5 Add Student Academic Record (`STUDENT`)
- **Method & URL**: `POST {{baseUrl}}/api/v1/student/academics`
- **Auth**: `STUDENT`
- **Body**:
```json
{
  "qualification": "UG",
  "institution": "MNNIT Allahabad",
  "boardOrUniversity": "MNNIT Allahabad",
  "passingYear": 2027,
  "percentageOrCgpa": 8.65,
  "backlogs": 0
}
```
- **Expected (`201`)**: `{ "success": true, "data": { "academic": { "id": "...", "verificationStatus": "PENDING", ... } } }`
  > After this, `student_profiles.profileCompleted` automatically flips to `true`.

### 2.6 Register Student Resume Metadata (`STUDENT`)
- **Method & URL**: `POST {{baseUrl}}/api/v1/student/resumes`
- **Auth**: `STUDENT` (with profile)
- **Body**:
```json
{
  "title": "Aarav SDE Resume",
  "originalName": "aarav_sde.pdf",
  "mimeType": "application/pdf",
  "sizeBytes": 245760,
  "isDefault": true
}
```
- Set `sizeBytes` to the actual PDF byte count. Expect 201 and save `data.resume.id` and `data.upload`.
- PUT the binary PDF to `{{baseUrl}}{{upload.url}}` using the same authenticated session and `Content-Type: application/pdf`. Expect 204. Do not use multipart encoding or append parameters.
- POST `{{baseUrl}}/api/v1/student/resumes/{{resumeId}}/complete` before expiry. Expect 200. List the versions and download the file using its signed link. Only a completed ID can be used to apply.

---

## 3. Admin Company Endpoints

### 3.1 Create Company
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/companies`
- **Roles**: `ADMIN`, `SUPER_ADMIN` (`HR` / `STUDENT` -> `403`)
- **Body**:
```json
{
  "name": "Orbit Labs India",
  "description": "Cloud infrastructure and developer tooling startup.",
  "website": "https://orbitlabs.example.com",
  "industry": "Software",
  "location": "Bengaluru",
  "contactPerson": "Meera Nair",
  "contactEmail": "campus@orbitlabs.example.com",
  "contactPhone": "+91 9876543210",
  "adminNotes": "CONFIDENTIAL: HR rate card notes.",
  "status": "ACTIVE"
}
```
- **Expected (`201`)**: `{ "success": true, "data": { "company": { "id": "<COMPANY_UUID>", "status": "ACTIVE", ... } } }`
- **Duplicate Name (`409`)**: `{ "success": false, "error": { "code": "CONFLICT", "message": "A company with this name already exists" } }`

### 3.2 List Companies
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/companies?page=1&pageSize=10&search=Orbit&status=ACTIVE`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Expected (`200`)**: `{ "success": true, "data": { "items": [...], "total": 1, "page": 1, "pageSize": 10 } }`

### 3.3 Get Company Details
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/companies/{{companyId}}`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Expected (`200`)**: `{ "success": true, "data": { "company": { "id": "...", "openings": [...], "adminNotes": "...", ... } } }`

### 3.4 Update Company
- **Method & URL**: `PATCH {{baseUrl}}/api/v1/admin/companies/{{companyId}}`
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Body**:
```json
{
  "location": "Bengaluru, KA",
  "adminNotes": "Updated confidential notes"
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "company": { ... } } }`
- **Strict Details Contract (`PV-01`)**: Do **not** send `status` in `PATCH /api/v1/admin/companies/:id` — sending `status` (or any unknown key) returns **`422 VALIDATION_ERROR`** and preserves the existing company status. Optional string fields cleared with `""` normalize to `null`; omitted properties remain unchanged.
- **HR Read Scope (`PV-06`)**: `GET /api/v1/admin/companies` and `GET /api/v1/admin/companies/:id` omit `adminNotes`, `contactPerson`, `contactEmail`, `contactPhone`, `createdBy`, and `updatedBy` when called with an `HR` cookie.

### 3.5 Activate / Deactivate Company
- **Method & URL**: `PATCH {{baseUrl}}/api/v1/admin/companies/{{companyId}}/status`
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Body**:
```json
{
  "status": "INACTIVE"
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "company": { "status": "INACTIVE", "openings": [...] } } }`

---

## 4. Admin Recruitment Opening Endpoints

### 4.1 Create Opening (Starts in `DRAFT`)
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/openings`
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Body**:
```json
{
  "companyId": "{{companyId}}",
  "title": "Software Development Engineer Intern",
  "description": "Build backend services and React dashboards with our platform team.",
  "responsibilities": "Design REST APIs, write unit tests, collaborate in code reviews.",
  "qualifications": "Strong CS fundamentals and knowledge of JS/SQL.",
  "employmentType": "INTERN",
  "workMode": "HYBRID",
  "location": "Bengaluru",
  "compensation": "INR 60,000 / month",
  "minCgpa": 7.5,
  "maxBacklogs": 0,
  "eligibleBatchYears": [2027],
  "eligibleBranchIds": ["<CSE_BRANCH_UUID>"],
  "minSemester": 5,
  "maxSemester": 8,
  "deadline": "2027-06-30T23:59:59.000Z",
  "vacancies": 5,
  "additionalInstructions": "Include GitHub link on top of resume."
}
```
- **Expected (`201`)**: `{ "success": true, "data": { "opening": { "id": "<OPENING_UUID>", "status": "DRAFT", "allowedActions": [...] } } }`
- **Past Deadline (`422`)**: `VALIDATION_ERROR`

### 4.2 List Openings (Admin)
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/openings?page=1&pageSize=10&status=DRAFT&employmentType=INTERN`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Expected (`200`)**: `{ "success": true, "data": { "items": [...], "total": 1, "page": 1, "pageSize": 10 } }`

### 4.3 Get Opening Details (Admin)
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/openings/{{openingId}}`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Expected (`200`)**: `{ "success": true, "data": { "opening": { ... } } }`

### 4.4 Update Opening
- **Method & URL**: `PATCH {{baseUrl}}/api/v1/admin/openings/{{openingId}}`
- **Roles**: `ADMIN`, `SUPER_ADMIN` (Blocked with `409` if `CLOSED` or `ARCHIVED`)
- **Body**:
```json
{
  "minCgpa": 7.25,
  "compensation": "INR 65,000 / month"
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "opening": { "minCgpa": 7.25, ... } } }`
- **Omitted Fields & Validation (`PV-02` / `PV-07`)**: Omitting `eligibleBatchYears` or `eligibleBranchIds` preserves existing values without logging `OPENING_ELIGIBILITY_MODIFIED`. Explicit `[]` clears only that restriction. Sending `status` or unknown keys returns `422`. Invalid calendar dates (e.g., `"2026-02-30"`) return `422`; date-only `YYYY-MM-DD` deadlines are parsed as end-of-day IST (`23:59:59.999+05:30` = `18:29:59.999Z`).

### 4.5 Publish Opening
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/openings/{{openingId}}/publish`
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Body**: `{}` (optional / empty)
- **Expected (`200`)**: `{ "success": true, "data": { "opening": { "status": "PUBLISHED", "publishedAt": "..." } } }`
- **Inactive Company / Invalid Transition (`409`)**: `CONFLICT`

### 4.6 Pause Opening
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/openings/{{openingId}}/pause`
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Expected (`200`)**: `{ "success": true, "data": { "opening": { "status": "PAUSED" } } }`

### 4.7 Close Opening
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/openings/{{openingId}}/close`
- **Roles**: `ADMIN`, `SUPER_ADMIN`
- **Expected (`200`)**: `{ "success": true, "data": { "opening": { "status": "CLOSED" } } }`

### 4.8 Archive Opening
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/openings/{{openingId}}/archive`
- **Roles**: `SUPER_ADMIN` only (`ADMIN` / `HR` -> `403`)
- **Expected (`200`)**: `{ "success": true, "data": { "opening": { "status": "ARCHIVED" } } }`

---

## 5. Student Opportunity Discovery Endpoints

### 5.1 Browse Published Openings
- **Method & URL**: `GET {{baseUrl}}/api/v1/student/openings?page=1&pageSize=10&search=Engineer&employmentType=INTERN&workMode=HYBRID&eligibilityStatus=ELIGIBLE&sortBy=deadline`
- **Roles**: `STUDENT` (with profile)
- **Expected (`200`)**: `{ "success": true, "data": { "items": [{ "id": "...", "company": { "name": "...", "status": "ACTIVE" }, "eligibility": { "status": "ELIGIBLE", "reasons": [] }, "application": null }], "total": 1, "page": 1, "pageSize": 10 } }`
  > `eligibilityStatus` (`ELIGIBLE` | `INELIGIBLE` | `NEEDS_REVIEW`) is evaluated **before** counting and paginating. Verify `company` has NO `adminNotes`, `contactPerson`, `contactEmail`, or `contactPhone`.

### 5.2 Get Published Opening Details
- **Method & URL**: `GET {{baseUrl}}/api/v1/student/openings/{{openingId}}`
- **Roles**: `STUDENT`
- **Expected (`200`)**: `{ "success": true, "data": { "opening": { ... } } }`
- **Draft / Paused / Closed / Expired (`404`)**: `NOT_FOUND`

### 5.3 Check Opening Eligibility
- **Method & URL**: `GET {{baseUrl}}/api/v1/student/openings/{{openingId}}/eligibility`
- **Roles**: `STUDENT`
- **Expected (`200`)**: `{ "success": true, "data": { "openingId": "...", "status": "ELIGIBLE", "reasons": [], "snapshot": { ... } } }`

---

## 6. Student Application Lifecycle Endpoints

### 6.1 Apply to Opening
- **Method & URL**: `POST {{baseUrl}}/api/v1/student/openings/{{openingId}}/apply`
- **Roles**: `STUDENT` (completed profile + active account)
- **Body**:
```json
{
  "resumeId": "{{resumeId}}"
}
```
- **Expected (`201`)**: `{ "success": true, "data": { "application": { "id": "<APPLICATION_UUID>", "status": "SUBMITTED", "eligibilityStatus": "ELIGIBLE", "eligibilitySnapshot": { ... }, "canWithdraw": true } } }`
- **Error Cases**:
  - Another student's `resumeId` -> `403 FORBIDDEN`
  - Ineligible student -> `403 ELIGIBILITY_NOT_MET`
  - Duplicate application -> `409 CONFLICT`
  - Paused / closed / expired opening -> `409 CONFLICT`

### 6.2 List My Applications
- **Method & URL**: `GET {{baseUrl}}/api/v1/student/applications?page=1&pageSize=10`
- **Roles**: `STUDENT`
- **Expected (`200`)**: `{ "success": true, "data": { "items": [...], "total": 1, "page": 1, "pageSize": 10 } }`

### 6.3 Get My Application Details
- **Method & URL**: `GET {{baseUrl}}/api/v1/student/applications/{{applicationId}}`
- **Roles**: `STUDENT` (owner only; another student -> `403`)
- **Expected (`200`)**: `{ "success": true, "data": { "application": { "id": "...", "resume": { "downloadUrl": "..." }, "eligibilitySnapshot": { ... }, "statusHistory": [...], "interviews": [...] } } }`
  > **Privacy Check (`PV-06`)**: Verify response contains **no** `overrides`, `actorId`, `actorEmail`, override `reason`, internal staff `remarks`, `changedBy`, `feedbacks`, `adminNotes`, or `storageKey`.

### 6.4 Withdraw Application
- **Method & URL**: `POST {{baseUrl}}/api/v1/student/applications/{{applicationId}}/withdraw`
- **Roles**: `STUDENT` (owner only)
- **Body** (optional; empty body or `{}` allowed; `remarks` trimmed, whitespace-only -> `null`, max 2,000 chars):
```json
{
  "remarks": "Accepted another offer"
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "application": { "status": "WITHDRAWN", "canWithdraw": false } } }`
- **Error Cases (`PV-03`)**:
  - Malformed JSON (e.g. `{bad-json`) -> `400 BAD_REQUEST` (no DB mutation)
  - Schema error (e.g. `{"remarks": 42}` or 2,001 chars) -> `422 VALIDATION_ERROR` (no DB mutation)
  - Wrong owner -> `403 FORBIDDEN`; missing -> `404 NOT_FOUND`; terminal/already withdrawn -> `409 CONFLICT`

---

## 7. Admin Application Review & Dashboard Endpoints

### 7.1 Admin Dashboard Overview
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/dashboard`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Expected (`200`)**: `{ "success": true, "data": { "counts": { ... }, "applicationVolume": [...], "upcomingInterviews": [...], "recentApplications": [...] } }`

### 7.2 List Admin Applications (Filtered & Paginated)
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/applications?page=1&pageSize=10&companyId={{companyId}}&status=SUBMITTED&eligibilityStatus=ELIGIBLE&submittedFrom=2026-12-01&submittedTo=2026-12-31&schedulable=false`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Query Notes (`PV-07`)**: `schedulable=true` returns only `SHORTLISTED`, `INTERVIEW_SCHEDULED`, and `INTERVIEW_COMPLETED` rows before counting/paging. `submittedDate` (`YYYY-MM-DD`, IST) takes precedence over `submittedFrom`/`submittedTo` when sent; invalid calendar dates or `submittedFrom > submittedTo` return **`422`**.
- **Expected (`200`)**: `{ "success": true, "data": { "items": [...], "total": 1, "page": 1, "pageSize": 10 } }`

### 7.3 Get Admin Application Detail
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/applications/{{applicationId}}`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` omitted when caller is `HR`)
- **Expected (`200`)**: `{ "success": true, "data": { "application": { "student": {...}, "academics": [...], "resume": {...}, "statusHistory": [...], "allowedActions": [...] } } }`

### 7.4 Verify Application (`VERIFIED` | `NEEDS_REVIEW` | `REJECTED`)
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/applications/{{applicationId}}/verify`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Body**:
```json
{
  "outcome": "VERIFIED",
  "remarks": "All academic records match transcript."
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "application": { "status": "VERIFIED" } } }`

### 7.5 Update Application Status
- **Method & URL**: `PATCH {{baseUrl}}/api/v1/admin/applications/{{applicationId}}/status`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`SELECTED`, `OFFERED`, `HIRED`, `NOT_SELECTED` require `ADMIN` or `SUPER_ADMIN`)
- **Body**:
```json
{
  "status": "SHORTLISTED",
  "remarks": "Shortlisted for technical interview round."
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "application": { "status": "SHORTLISTED" } } }`
- **Invalid Transition (`409`)**: `CONFLICT`

### 7.6 Bulk Application Action
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/applications/bulk-action`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (final-decision actions require `ADMIN` or `SUPER_ADMIN`)
- **Body**:
```json
{
  "applicationIds": ["<APP_1_UUID>", "<APP_2_UUID>"],
  "action": "VERIFY",
  "remarks": "Batch verification review"
}
```
- **Valid `action` values**: `VERIFY`, `FLAG_FOR_REVIEW`, `SHORTLIST`, `HOLD`, `REJECT`, `MOVE_TO_INTERVIEW`, `COMPLETE_INTERVIEW`, `SELECT`, `OFFER`, `HIRE`, `NOT_SELECTED`
- **Expected (`200`)**: `{ "success": true, "data": { "action": "VERIFY", "summary": { "requested": 2, "received": 2, "duplicatesRemoved": 0, "succeeded": 1, "failed": 1 }, "results": [...] } }`
  > Repeated IDs in `applicationIds` are explicitly deduplicated (`requested === succeeded + failed`). `MOVE_TO_INTERVIEW` requires an active round; `COMPLETE_INTERVIEW` requires zero active rounds and at least one completed round.

### 7.7 Eligibility Override
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/applications/{{applicationId}}/eligibility-override`
- **Roles**: `ADMIN`, `SUPER_ADMIN` (`HR` -> `403`)
- **Body**:
```json
{
  "eligibilityStatus": "ELIGIBLE",
  "reason": "Approved by placement committee after reviewing updated marksheet."
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "application": { "eligibilityStatus": "ELIGIBLE", "eligibilitySnapshot": { "overrides": [...] } } } }`

---

## 8. Interview Management Endpoints

### 8.1 List Admin Interviews
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/interviews?page=1&pageSize=10&status=SCHEDULED`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` omitted for `HR`)
- **Expected (`200`)**: `{ "success": true, "data": { "items": [...], "total": 1, "page": 1, "pageSize": 10 } }`

### 8.2 Schedule Interview
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/interviews`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Body (Online)**:
```json
{
  "applicationId": "{{applicationId}}",
  "roundNumber": 1,
  "title": "Technical Round 1",
  "scheduledAt": "2027-02-15T10:30:00.000Z",
  "endAt": "2027-02-15T11:15:00.000Z",
  "mode": "ONLINE",
  "meetingLink": "https://meet.example.com/edci-round-1",
  "instructions": "Keep laptop and student ID ready."
}
```
- **Body (Offline)**:
```json
{
  "applicationId": "{{applicationId}}",
  "title": "HR Round",
  "scheduledAt": "2027-02-16T14:00:00.000Z",
  "mode": "OFFLINE",
  "venue": "EDC Seminar Room 1",
  "instructions": "Bring printed resume."
}
```
- **Expected (`201`)**: `{ "success": true, "data": { "interview": { "id": "<INTERVIEW_UUID>", "status": "SCHEDULED" } } }`
- **Lifecycle Rules (`PV-04`)**: Parent application must be `SHORTLISTED`, `INTERVIEW_SCHEDULED`, or `INTERVIEW_COMPLETED` (`VERIFIED` returns `409`). Duplicate `roundNumber` per application returns `409`. Online interviews require strict `https:` link (`venue` cleared); offline interviews require `venue` (`meetingLink` cleared).

### 8.3 Get Interview Details (Admin)
- **Method & URL**: `GET {{baseUrl}}/api/v1/admin/interviews/{{interviewId}}`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN` (`feedbacks` omitted for `HR`)
- **Expected (`200`)**: `{ "success": true, "data": { "interview": { ... } } }`

### 8.4 Update / Reschedule / Complete / Cancel Interview
- **Method & URL**: `PATCH {{baseUrl}}/api/v1/admin/interviews/{{interviewId}}`
- **Roles**: `HR`, `ADMIN`, `SUPER_ADMIN`
- **Body (Reschedule)**:
```json
{
  "scheduledAt": "2027-02-18T11:00:00.000Z",
  "endAt": "2027-02-18T11:45:00.000Z"
}
```
- **Body (Complete)**:
```json
{
  "status": "COMPLETED"
}
```
- **Body (Cancel)**:
```json
{
  "status": "CANCELLED"
}
```
- **Expected (`200`)**: `{ "success": true, "data": { "interview": { "status": "RESCHEDULED" | "COMPLETED" | "CANCELLED" } } }`
- **Reconciliation & Guards (`PV-04`)**: Combining schedule/mode changes (`scheduledAt`, `endAt`, `mode`, `venue`, `meetingLink`) with terminal `status` (`COMPLETED` / `CANCELLED`) returns `422`. Switching `mode` clears the obsolete `venue` or `meetingLink`. Cancelling the last active round transitions to `INTERVIEW_COMPLETED` if completed rounds exist, or restores the recorded prior pre-interview status from `application_status_history` (`409` if no prior history exists). Never reopens withdrawn or terminal applications.

### 8.5 Record Internal Interview Feedback
- **Method & URL**: `POST {{baseUrl}}/api/v1/admin/interviews/{{interviewId}}/feedback`
- **Roles**: `ADMIN`, `SUPER_ADMIN` (`HR` / `STUDENT` -> `403`)
- **Body**:
```json
{
  "rating": 9.0,
  "feedback": "Strong fundamentals, clean code structure, and clear communication.",
  "recommendation": "STRONG_YES"
}
```
- **Expected (`201`)**: `{ "success": true, "data": { "feedback": { "id": "...", "rating": 9, "recommendation": "STRONG_YES" } } }`

### 8.6 Student View Scheduled Interviews
- **Method & URL**: `GET {{baseUrl}}/api/v1/student/interviews?page=1&pageSize=10`
- **Roles**: `STUDENT`
- **Expected (`200`)**: `{ "success": true, "data": { "items": [{ "id": "...", "roundNumber": 1, "title": "Technical Round 1", "scheduledAt": "...", "mode": "ONLINE", "meetingLink": "https://...", "status": "SCHEDULED" }], "total": 1, "page": 1, "pageSize": 10 } }`
  > Verify `feedbacks` is **never** present in student interview objects.

---

## 9. Complete End-to-End Postman Execution Order

1. `GET /api/health` -> Confirm DB connected (`200`).
2. `node prisma/seed.js` (terminal) -> `GET /api/v1/branches` -> Copy `CSE` and `ME` branch UUIDs.
3. With **Student A** cookie: `PATCH /api/v1/student/profile` -> `POST /api/v1/student/academics` -> `POST /api/v1/student/resumes`.
4. With **ADMIN** cookie: `POST /api/v1/admin/companies` -> `POST /api/v1/admin/openings` -> `POST /api/v1/admin/openings/:id/publish`.
5. With **Student A** cookie: `GET /api/v1/student/openings` -> `GET /api/v1/student/openings/:id/eligibility` -> `POST /api/v1/student/openings/:id/apply`.
6. With **ADMIN** cookie: `GET /api/v1/admin/applications` -> `POST /api/v1/admin/applications/:id/verify` -> `PATCH /api/v1/admin/applications/:id/status` (`SHORTLISTED`).
7. With **ADMIN** cookie: `POST /api/v1/admin/interviews` -> `PATCH /api/v1/admin/interviews/:id` (`COMPLETED`).
8. With **Student A** cookie: `GET /api/v1/student/interviews` (confirm schedule visible, feedback absent).
9. With **ADMIN** cookie: `POST /api/v1/admin/interviews/:id/feedback` -> `PATCH /api/v1/admin/applications/:id/status` (`SELECTED`).
