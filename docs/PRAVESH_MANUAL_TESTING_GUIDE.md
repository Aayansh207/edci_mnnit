# EDC MNNIT Recruitment Portal — Manual Testing Guide

This beginner-friendly guide walks you through starting the portal locally, preparing test accounts and realistic sample data, and manually verifying every recruitment workflow across **Admin**, **Student**, and **Security / RBAC** scenarios.

> **Important Note**: This guide only prepares instructions for your manual verification. No test data has been inserted into your database, and no manual browser/Postman checks have been claimed as passed.

---

## 1. Environment & Startup Preparation

### 1.1 Branch Check
- Your main repository directory `/Users/pravesh/Desktop/edci_mnnit` is currently on branch **`feature/pravesh-recruitment-backend`**.
- The implementation worktree `/Users/pravesh/.gemini/antigravity/worktrees/edci_mnnit/core_recruitment_backend` is on branch **`core_recruitment_backend`** (where all newly implemented backend modules, API routes, frontend integration, and Prisma migration reside).
- Before starting the server to test the new recruitment features, either:
  - Run the commands below directly inside `/Users/pravesh/.gemini/antigravity/worktrees/edci_mnnit/core_recruitment_backend`, **or**
  - Once you are ready, merge `core_recruitment_backend` into `feature/pravesh-recruitment-backend` in `/Users/pravesh/Desktop/edci_mnnit`.

### 1.2 Environment Variables & Connectivity Status
Checked without exposing any secret values:

| Variable | Status | Purpose |
| :--- | :--- | :--- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | **SET** | Docker PostgreSQL credentials & port |
| `DATABASE_URL` | **SET** | PostgreSQL connection string (`127.0.0.1:5432/edci_mnnit`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | **SET** | Clerk frontend auth key |
| `CLERK_SECRET_KEY` | **SET** | Clerk backend auth key |
| `APP_URL` | **SET** | Local application origin |
| `STORAGE_DRIVER` | Cloudinary by default, filesystem for offline tests | See `ops/local-setup.md` and `ops/deployment.md` |

- **PostgreSQL container (`edci_mnnit-db-1`)**: Running and healthy on `127.0.0.1:5432`.
- **Prisma migrations**: Up to date (`3 migrations found in prisma/migrations`, including `20261218103830_add_opening_additional_instructions`).
- **Branches table**: Currently has `0` rows — you **must seed branches** before creating student profiles or branch-restricted openings (command below).

### 1.3 Exact Commands to Start the Application
Run these commands from the project folder containing the new code (`/Users/pravesh/.gemini/antigravity/worktrees/edci_mnnit/core_recruitment_backend`):

```bash
# 1. Ensure PostgreSQL is running (skip if already Up)
docker compose up -d db

# 2. Seed MNNIT branches (CSE, IT, ECE, EE, ME, CE, CHE, BT, PIE, ECM)
node prisma/seed.js

# 3. Start Next.js development server (runs prisma generate automatically via predev)
npm run dev
```

### 1.4 Local URLs to Open
- **Main Application**: `http://127.0.0.1:3000` (or `http://localhost:3000`)
- **Sign In / Sign Up**: `http://127.0.0.1:3000/sign-in` and `http://127.0.0.1:3000/sign-up`
- **Admin Portal**: `http://127.0.0.1:3000/admin/dashboard`
- **Student Portal**: `http://127.0.0.1:3000/student`
- **Health Check**: `http://127.0.0.1:3000/api/health`
- **Dev-Only Sample Preview (no Clerk/DB)**: `http://127.0.0.1:3000/admin-preview`

---

## 2. Implemented vs Blocked by Teammate Dependencies

Before testing, note clearly what is live today versus what depends on teammates:

| Feature Area | Status | Notes |
| :--- | :--- | :--- |
| **Company, Opening, Discovery, Application, Review, Override, Interview APIs** | **Implemented** | All endpoints under `/api/v1/admin/*` and `/api/v1/student/*` backed by PostgreSQL + Prisma 7. |
| **Admin Portal UI (`/admin/*`)** | **Implemented** | Wired to real backend APIs with server-side pagination, filters, bulk actions, overrides, and feedback. |
| **Student Recruitment Portal UI (`/student`)** | **Implemented** | Opportunity discovery, eligibility badges, apply modal, application timeline, withdrawal, and interview list. |
| **Audit Logs & In-App Notifications** | **Implemented (DB persistence)** | `AuditLog` and `Notification` rows are written to PostgreSQL. |
| **Student Profile / Academics / Resume UI Pages** | **Blocked / Pending (Prabhat UI)** | `src/app/(portal)/profile/.gitkeep` and `applications/.gitkeep` are placeholders; student profile, academic records, and resume metadata must be created via API (`PATCH /api/v1/student/profile`, `POST /api/v1/student/academics`, `POST /api/v1/student/resumes` — see Postman Guide) before applying. |
| **PDF transfer** | Local handler tests passed | Reserve a version, PUT PDF bytes, POST completion and use the returned signed download URL with the same session. Staging verification remains open. |
| **Email / Notification Inbox UI** | **Blocked / Pending (Shivam)** | `src/app/api/notifications/` and `src/services/email/templates/` are `.gitkeep` placeholders. Notifications are persisted in the `notifications` PostgreSQL table and can be inspected via SQL. |

---

## 3. Preparing Test Accounts (Using Real Clerk + PostgreSQL Auth)

You need **5 test accounts** across the 4 roles (`STUDENT` x2, `HR` x1, `ADMIN` x1, `SUPER_ADMIN` x1).

> **How Auth Sync Works (`src/modules/auth/auth.service.js`)**:
> On first API/page request after signing in via Clerk, `resolveCurrentUser()` creates the local PostgreSQL `users` row using `clerkUser.publicMetadata.role` (defaulting to `STUDENT`). Once the `users` row exists, authorization reads `users.role` from PostgreSQL.

### 3.1 Create Two `STUDENT` Accounts
1. Open `http://127.0.0.1:3000/sign-up`.
2. Select **Student** (`🎓`).
3. Complete sign-up with:
   - **Student A (Eligible)**: e.g. `aarav.student@example.com`
   - **Student B (Ineligible / Mixed)**: e.g. `riya.student@example.com` (use a separate browser profile or incognito window).
4. After email verification, `/complete-signup` assigns `role: "STUDENT"` and redirects you to `/student`.
5. Use the **Student Setup** requests in `PRAVESH_POSTMAN_TESTING_GUIDE.md` (Section 2) to populate each student's profile, academic record, and resume record.

### 3.2 Create `HR`, `ADMIN`, and `SUPER_ADMIN` Accounts
`HR`, `ADMIN`, and `SUPER_ADMIN` cannot be self-selected on `/sign-up`. Use **Clerk Dashboard**:

**Method A (Recommended — before first sign-in):**
1. Open your **Clerk Dashboard** -> **Users** -> **Create user**.
2. Create three users:
   - `hr.staff@example.com`
   - `admin.staff@example.com`
   - `superadmin.staff@example.com`
3. For each user in Clerk Dashboard, scroll to **Metadata** -> **Public** -> **Edit**, and set:
   - For HR: `{"role": "HR"}`
   - For Admin: `{"role": "ADMIN"}`
   - For Super Admin: `{"role": "SUPER_ADMIN"}`
4. Sign in with each user at `http://127.0.0.1:3000/sign-in`. On first load, the backend automatically creates their PostgreSQL `users` row with the matching role.

**Method B (If a user already signed in earlier and already has a `users` row in PostgreSQL):**
Update both Clerk `publicMetadata.role` **and** the PostgreSQL `users` table:
```bash
docker exec -it edci_mnnit-db-1 psql -U edci_user -d edci_mnnit -c "UPDATE users SET role = 'ADMIN' WHERE email = 'admin.staff@example.com';"
```

---

## 4. Realistic Sample Test Data (Enter Manually)

### 4.1 Companies (2 Companies)
1. **Company 1 (Active)**:
   - **Company name**: `Orbit Labs India`
   - **Industry**: `Software`
   - **Location**: `Bengaluru`
   - **Website**: `https://orbitlabs.example.com`
   - **Contact person**: `Meera Nair`
   - **Contact email**: `campus@orbitlabs.example.com`
   - **Contact phone**: `+91 9876543210`
   - **Description**: `Cloud infrastructure and developer tooling startup.`
   - **Internal admin notes**: `CONFIDENTIAL: Do not share HR personal phone with students.`
2. **Company 2 (Will be tested Inactive)**:
   - **Company name**: `Vanguard Core Systems`
   - **Industry**: `Semiconductors`
   - **Location**: `Hyderabad`
   - **Website**: `https://vanguard.example.com`
   - **Contact person**: `Rakesh Verma`
   - **Contact email**: `hiring@vanguard.example.com`
   - **Contact phone**: `+91 9123456789`
   - **Description**: `Embedded hardware and VLSI engineering firm.`
   - **Internal admin notes**: `CONFIDENTIAL: On hold for Q1 cycle.`

### 4.2 Openings (3 Openings)
1. **Opening 1 — Strict Eligibility (`PUBLISHED`)**:
   - **Company**: `Orbit Labs India`
   - **Title**: `Software Development Engineer Intern`
   - **Employment type**: `Internship` (`INTERN`)
   - **Work mode**: `Hybrid` (`HYBRID`)
   - **Location**: `Bengaluru`
   - **Compensation**: `INR 60,000 / month`
   - **Vacancies**: `5`
   - **Minimum CGPA**: `7.5`
   - **Maximum backlogs**: `0`
   - **Minimum semester**: `5`
   - **Maximum semester**: `8`
   - **Eligible batch years**: `2027`
   - **Eligible branches**: Check `CSE` and `IT`
   - **Deadline**: Pick a date **30 days in the future**
   - **Description**: `Build backend services and React dashboards with our platform team.`
   - **Additional instructions**: `Keep your GitHub profile link on top of your PDF resume.`
2. **Opening 2 — Open to All (`PUBLISHED`, then test `PAUSED` / `CLOSED`)**:
   - **Company**: `Orbit Labs India`
   - **Title**: `Product Operations Associate`
   - **Employment type**: `Full-time` (`FULL_TIME`)
   - **Work mode**: `Remote` (`REMOTE`)
   - **Location**: `Pan India`
   - **Compensation**: `10 LPA`
   - **Vacancies**: `3`
   - **Minimum CGPA**: *(leave empty)*
   - **Maximum backlogs**: `2`
   - **Eligible batch years**: `2026, 2027`
   - **Eligible branches**: *(leave all unchecked to allow all branches)*
   - **Deadline**: Pick a date **15 days in the future**
   - **Description**: `Work closely with product managers on campus launches and analytics.`
3. **Opening 3 — Draft / Inactive Company Test (`DRAFT`)**:
   - **Company**: `Vanguard Core Systems`
   - **Title**: `Embedded Firmware Engineer`
   - **Employment type**: `Full-time` (`FULL_TIME`)
   - **Work mode**: `On-site` (`ONSITE`)
   - **Location**: `Hyderabad`
   - **Deadline**: Pick a date **45 days in the future**
   - **Eligible branches**: Check `ECE` and `EE`
   - **Description**: `Develop low-level C drivers and board bring-up firmware.`

### 4.3 Student Profiles (2 Students)
- **Student A (`aarav.student@example.com` — Eligible for Opening 1 & 2)**:
  - Enrollment: `20234001`, Full Name: `Aarav Mehta`, Phone: `9876543210`
  - Branch: `CSE`, Batch Year: `2027`, Current Semester: `6`
  - Academic (`UG`): MNNIT Allahabad, Passing Year: `2027`, CGPA: `8.65`, Backlogs: `0`
  - Resume: Title `Aarav SDE Resume`, Filename `aarav_sde.pdf`
- **Student B (`riya.student@example.com` — Ineligible for Opening 1, Eligible for Opening 2)**:
  - Enrollment: `20235099`, Full Name: `Riya Verma`, Phone: `9876500000`
  - Branch: `ME`, Batch Year: `2027`, Current Semester: `6`
  - Academic (`UG`): MNNIT Allahabad, Passing Year: `2027`, CGPA: `6.80`, Backlogs: `1`
  - Resume: Title `Riya General Resume`, Filename `riya_cv.pdf`

---

## 5. Step-by-Step Browser Manual Testing Guide

### Part A — Admin Tests (Sign in as `ADMIN`)

#### Test A1: Create & Update Company
1. **Navigate**: `http://127.0.0.1:3000/admin/companies`
2. **Action**: Click **Add company**.
3. **Enter**: Details for **Orbit Labs India** from Section 4.1. Click **Save**.
4. **Expected**: Redirects to company details page, shows green notification `"Company created."`, status `ACTIVE`, and all fields including `Admin notes (internal)`.
5. **Bug Indicator**: Page errors, missing fields, or duplicate-name creation allowed without a conflict error.
6. **Edit Check**: Click **Edit company**, change `Location` to `Bengaluru, KA`, click **Save**. Expected: `"Company updated."` and updated location shown.

#### Test A2: Create Second Company & Deactivate / Reactivate
1. **Navigate**: `/admin/companies` -> click **Add company**.
2. **Enter**: **Vanguard Core Systems** from Section 4.1 -> **Save**.
3. **Action**: Click **Deactivate** -> **Confirm**.
4. **Expected**: Status changes to `INACTIVE`, historical openings remain visible under **Associated openings** (none deleted). Repeat with **Activate** -> returns to `ACTIVE`.
5. **Bug Indicator**: Deactivation deletes openings or throws a 500 error.

#### Test A3: Opening Creation, Eligibility Configuration & Inactive Company Guard
1. **Navigate**: `/admin/openings` -> click **New opening**.
2. **Enter**: **Opening 1** (`Software Development Engineer Intern`) and **Opening 2** (`Product Operations Associate`).
3. **Expected**: Both save in `DRAFT` status; eligible branches & batch years display accurately on the details page.
4. **Inactive Company Guard**:
   - Create **Opening 3** under `Vanguard Core Systems`.
   - Go to `/admin/companies`, **Deactivate** `Vanguard Core Systems`.
   - Return to `/admin/openings`, open **Opening 3**, click **Publish** -> **Confirm**.
   - **Expected**: Red error banner `"Cannot publish an opening for an inactive company"`. Status remains `DRAFT`.
   - Reactivate `Vanguard Core Systems` afterwards if desired, leaving Opening 3 as `DRAFT`.
   - **Bug Indicator**: Opening publishes for an inactive company.

#### Test A4: Publish, Edit Audit, Pause, Close & Archive Lifecycle
1. **Publish**: Open **Opening 1** -> click **Publish** -> **Confirm**.
   - **Expected**: Status becomes `PUBLISHED`. Only **Pause** and **Close** actions appear (no Archive for `ADMIN`).
2. **Publish Opening 2**: Open **Opening 2** -> click **Publish** -> **Confirm**.
3. **Edit Published Eligibility**: Click **Edit opening** on **Opening 1**, change `Minimum CGPA` from `7.5` to `7.25`, click **Save**.
   - **Expected**: Update succeeds (and writes `OPENING_ELIGIBILITY_MODIFIED` in `audit_logs`).
4. **Pause & Resume**: On **Opening 2**, click **Pause** -> **Confirm**. Status becomes `PAUSED`. Click **Resume** -> **Confirm** -> back to `PUBLISHED`.
5. **Archive Permission Check (`ADMIN` vs `SUPER_ADMIN`)**:
   - On **Opening 3** (`DRAFT`), notice `ADMIN` does **not** see the **Archive** button.
   - Sign out and sign in as **`SUPER_ADMIN`**, open **Opening 3**, verify **Archive** button appears -> click **Archive** -> **Confirm** -> status becomes `ARCHIVED` and **Edit opening** disappears.
   - **Bug Indicator**: `ADMIN` can archive, or an `ARCHIVED` opening can still be edited.

---

### Part B — Student Tests (Sign in as Student A, then Student B)

#### Test B1: Opportunity Discovery & Confidential Field Isolation
1. **Navigate**: Sign in as **Student A** -> `http://127.0.0.1:3000/student`.
2. **Action**: Stay on **Opportunities** tab. Search `"Orbit"` and test filters (`Employment type`, `Work mode`).
3. **Expected**:
   - Only `PUBLISHED` openings of `ACTIVE` companies with future deadlines appear (**Opening 1** and **Opening 2**).
   - **Opening 3** (`DRAFT`/`ARCHIVED`) does **not** appear.
   - **Opening 1** shows `ELIGIBLE` badge and **View & Apply** button.
   - **Internal admin notes** (`CONFIDENTIAL:...`) and company HR contact phone/email are **never** shown.
4. **Bug Indicator**: Draft/paused/inactive-company openings appear, or `adminNotes` / `contactPhone` / `contactEmail` is visible.

#### Test B2: Opening Details & Application Submission
1. **Action**: On **Opening 1**, click **View & Apply**.
2. **Enter**: Select `Aarav SDE Resume` from the resume dropdown -> click **Submit application**.
3. **Expected**: Green notification `"Applied to Software Development Engineer Intern."`. Row button changes to `SUBMITTED` badge.
4. **Bug Indicator**: Submitting fails despite completed profile, or duplicate application button remains active.

#### Test B3: Ineligible Student Rejection
1. **Navigate**: Sign in as **Student B** (`riya.student@example.com`) in another browser profile/incognito -> `/student`.
2. **Expected**:
   - **Opening 1** shows `INELIGIBLE` badge and reason (e.g., branch/CGPA/backlog mismatch), with **no** Apply button.
   - **Opening 2** shows `ELIGIBLE` -> click **View & Apply**, select `Riya General Resume`, click **Submit application** -> succeeds!
3. **Bug Indicator**: Student B is allowed to apply to Opening 1.

#### Test B4: Application History & Snapshot Check
1. **Action**: As **Student A**, click **My Applications** tab -> click **Details** on Opening 1's application.
2. **Expected**: Shows `SUBMITTED` status, `ELIGIBLE` badge, timeline entry, resume attachment name, and **Withdraw application** button.
3. **Bug Indicator**: History is missing or another student's application appears.

#### Test B5: Application Withdrawal
1. **Action**: As **Student B**, open **My Applications** -> click **Details** on Opening 2 -> click **Withdraw application**.
2. **Expected**: A confirmation dialog opens with an optional withdrawal remarks box (max 2,000 characters). Confirming transitions status to `WITHDRAWN`, removes the **Withdraw application** button, and records `WITHDRAWN` in the timeline. Active scheduled interviews are cancelled while completed rounds remain preserved.
3. **Bug Indicator**: Record disappears completely, withdraws without confirmation, or malformed/invalid API payloads mutate application state.

#### Test B6: Eligibility Filtering & IST Deadline Labels
1. **Action**: On **Opportunities** tab, filter by **Eligibility** (`Eligible`, `Needs review`, `Ineligible`).
2. **Expected**: Server evaluates eligibility before counting and paginating, so totals and page boundaries reflect only matching openings. Deadlines display with `IST` (`Asia/Kolkata`, end of day `23:59:59.999+05:30`).
3. **Bug Indicator**: Page counts don't match filtered results or ineligible openings appear under `Eligible`.

---

### Part C — Admin Review, Bulk Actions, Overrides & Interviews (Sign in as `ADMIN`)

#### Test C1: Dashboard Statistics
1. **Navigate**: `/admin/dashboard`
2. **Expected**:
   - **Active companies** count reflects active companies (`2` if both active).
   - **Live openings** reflects published active-deadline openings.
   - **Applications** reflects submitted applications; **Application volume** bar chart shows today's count; **Recent applications** lists Student A and Student B.
3. **Bug Indicator**: Hardcoded sample names (`Aarav Mehta`, `Diya Kapoor` from `sample-data.js`) appear on `/admin/dashboard`.

#### Test C2: Application Filters & Detailed Review
1. **Navigate**: `/admin/applications`
2. **Action**: Filter by **Company** (`Orbit Labs India`), **Branch** (`CSE`), **Batch year** (`2027`), **Status** (`SUBMITTED`).
3. **Expected**: Table updates via backend pagination showing Student A. Click Student A's name to inspect Academic Snapshot (`8.65 / 10`, `0` backlogs), Eligibility, and Status History.

#### Test C3: Verification, Flagging & Mixed Bulk Action
1. On Student B's application (if not withdrawn yet): click **Flag for review** -> **Confirm**. Status becomes `UNDER REVIEW`, eligibility becomes `NEEDS REVIEW`.
2. Return to `/admin/applications`, check checkboxes for **both** Student A (`ELIGIBLE`, `SUBMITTED`) and Student B (`NEEDS REVIEW`, `UNDER REVIEW`).
3. Click **Verify** -> **Confirm**.
4. **Expected**: **Review results** dialog appears showing **per-record** outcomes:
   - Student A: Updated to `VERIFIED` (green).
   - Student B: Failed with `"Cannot move application to VERIFIED while eligibility status is NEEDS_REVIEW"` (red).
5. **Bug Indicator**: Both fail together silently, or Student B gets verified despite `NEEDS REVIEW`.

#### Test C4: Eligibility Override
1. Open **Student B's** application detail page -> click **Override eligibility**.
2. **Enter**: New status `ELIGIBLE`, Reason `"Approved by placement committee after marksheet check"` -> click **Apply override**.
3. **Expected**: Eligibility badge updates to `ELIGIBLE`. Now **Verify** succeeds!
4. **Bug Indicator**: `student_academics` CGPA/backlog values are altered, or `HR` sees the override button.

#### Test C5: Shortlist, Schedule Interview, Reschedule & Complete
1. Open **Student A's** application -> click **Shortlist** -> **Confirm** (status becomes `SHORTLISTED`).
2. **Navigate**: `/admin/interviews` -> click **Schedule interview**.
3. **Enter**:
   - **Applicant**: Student A (`Software Development Engineer Intern`)
   - **Round title**: `Technical Round 1`
   - **Round number**: `1`
   - **Start date and time**: Tomorrow at `10:30`
   - **Mode**: `Online`
   - **Meeting link**: `https://meet.example.com/edci-round-1`
   - **Instructions**: `Keep laptop and ID ready.`
   - Click **Save**.
4. **Expected**: Interview created (`SCHEDULED`), Student A's application automatically moves to `INTERVIEW SCHEDULED`.
5. **Reschedule**: Click **Edit or reschedule**, change time to 2 days from now -> **Save**. Status becomes `RESCHEDULED`.
6. **Complete**: Click **Complete interview** -> **Confirm**. Status becomes `COMPLETED` (application moves to `INTERVIEW COMPLETED`).

#### Test C6: Student Views Interview & Admin Records Internal Feedback
1. **Student View**: Sign in as **Student A** -> `/student` -> **Interviews** tab.
   - **Expected**: Student A sees Round 1, time, mode, HTTPS meeting link, instructions, and status `COMPLETED`. **No feedback is visible.**
2. **Admin Feedback**: Sign in as `ADMIN` -> `/admin/interviews`, open the interview -> click **Record feedback**.
   - **Enter**: Rating `9`, Recommendation `STRONG YES`, Feedback `"Strong DSA and system design clarity."` -> **Save**.
   - **Expected**: Feedback appears under **Internal feedback** for `ADMIN`/`SUPER_ADMIN`.
3. **Final Selection**: Open Student A's application -> click **Select** -> **Confirm** (`SELECTED`), then **Mark offered** (`OFFERED`) or **Mark hired** (`HIRED`).

---

### Part D — Security & RBAC Verification

| Test Case | Role / Actor | Steps | Expected Result | Bug Indicator |
| :--- | :--- | :--- | :--- | :--- |
| **S1. Student accessing Admin UI** | `STUDENT` | Visit `http://127.0.0.1:3000/admin/dashboard` | Redirected to `/unauthorized` | Admin sidebar or data loads |
| **S2. Student accessing another student's application** | Student B | Copy Student A's application UUID and call `GET /api/v1/student/applications/<A_ID>` (or withdraw) in Postman/browser | HTTP `403 FORBIDDEN` | Student A's data returned |
| **S3. Unauthenticated API call** | Logged out | Call `GET http://127.0.0.1:3000/api/v1/admin/companies` or `GET /api/v1/student/openings` without cookies | HTTP `401 UNAUTHORIZED` | `200` or `500` error |
| **S4. HR Permissions** | `HR` | Sign in as `HR` -> open `/admin/dashboard` | Companies link hidden in sidebar; cannot create openings, archive openings, submit final `Select`/`Hire`, override eligibility, or view/submit interview feedback | `HR` sees Companies nav or feedback section |
| **S5. ADMIN vs SUPER_ADMIN** | `ADMIN` | Open a `DRAFT` or `CLOSED` opening as `ADMIN` | **Archive** action is hidden; `POST .../archive` returns `403` | `ADMIN` can archive |
| **S6. Confidential Data Leak Check** | `STUDENT` | Inspect Network response for `GET /api/v1/student/openings` and `GET /api/v1/student/interviews` in browser DevTools | Zero `adminNotes`, `contactPerson`, `contactEmail`, `contactPhone`, `storageKey`, or `feedbacks` keys present | Any of those fields appear in JSON |
#### Test S8: PV-01..PV-07 Security & Data Integrity Regression Checks
| Check | Endpoint / Flow | Expected Result |
| :--- | :--- | :--- |
| **PV-01 Company status guard** | `PATCH /api/v1/admin/companies/:id` with `{ "description": "x", "status": "ACTIVE" }` on an `INACTIVE` company | HTTP `422 VALIDATION_ERROR`; company stays `INACTIVE` |
| **PV-02 Opening criteria preservation** | `PATCH /api/v1/admin/openings/:id` with `{ "title": "New Title" }` (or invalid branch ID) | Branch links and `eligibleBatchYears` preserved; invalid branch rejects entire update with `400` and zero relation deletion |
| **PV-03 Malformed/invalid withdrawal** | `POST /api/v1/student/applications/:id/withdraw` with `{bad-json`, `{ "remarks": 42 }`, or 2,001-char remarks | `400` for malformed JSON, `422` for validation errors; zero DB mutation |
| **PV-04 Interview sync** | Schedule from `VERIFIED`, cancel sole round, switch `ONLINE` -> `OFFLINE`, duplicate `roundNumber` | `VERIFIED` returns `409` (must shortlist first); sole cancel restores `SHORTLISTED`; mode switch clears `meetingLink`; duplicate round returns `409` |
| **PV-05 Concurrent transitions & bulk dedupe** | Overlapping `PATCH .../status` edits; `bulk-action` with duplicate IDs | One `200`, one `409`, 1 history & 1 audit row; bulk reports `requested`, `received`, `duplicatesRemoved`, `succeeded`, `failed` |
| **PV-06 Student privacy & HR scope** | Student calls `GET /api/v1/student/applications/:id` after override + staff remark; HR calls `GET /api/v1/admin/companies/:id` | Student JSON omits `overrides`, `actorEmail`, override `reason`, internal staff `remarks`, `feedbacks`, `storageKey`; HR JSON omits `adminNotes` and direct company contact fields |
| **PV-07 Date validation & 101+ selectors** | `GET /api/v1/admin/applications?submittedFrom=2026-12-20&submittedTo=2026-12-01`; open Company/Applicant selector with >100 rows | Reversed/invalid dates return `422`; paginated search selects record 101+ (interviews filter with `schedulable=true`) |
