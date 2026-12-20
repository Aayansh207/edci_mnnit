# Frontend readiness and remaining work

**EDCI Recruitment Portal · 20 December 2026 · V1 review**

**Baseline** — `feature/deployment-devops` and `origin/dev` at [fd91b70](https://github.com/Aayansh207/edci_mnnit/commit/fd91b70). The audit included the cleanup and configuration changes accompanying this report. The latest fetched student, admin and public frontend branch tips are already ancestors of this revision.

[Delivery order](#1-recommended-delivery-order) · [Student portal](#2-student-portal) · [Identity and public site](#3-identity-public-website-and-navigation) · [Administration](#4-administration) · [Shared quality tasks](#5-shared-implementation-and-quality-tasks) · [Test plan](#6-release-test-plan) · [API inventory](#7-api-coverage-inventory) · [Decisions](#8-decisions-for-the-next-team-review)

## Release assessment

**A new student cannot complete a first application through the UI.** The Personal information card on `/student/profile` renders a fixed message. It never fetches or saves a profile. The academic record and résumé screens have the same problem. The server requires a profile for the openings list, then checks completion and ownership of a ready résumé on submission. A seeded account can therefore make the recruitment demo look functional while a new account gets stuck.

The first milestone is a student signing up, entering profile and academic information, uploading a private PDF and applying without database edits or a separate API tool. The second is a staff reviewer verifying that application and scheduling an interview that the same student can see.

| Finding | Evidence | Consequence |
|---|---|---|
| Six student destinations contain placeholders or static empty states | Profile, academics, résumés, opening detail, application detail and notifications | Working list dialogs do not provide account setup, direct detail navigation or a notification inbox |
| Dashboard values are fixed | Identity and date are dynamic, counts and checklist are constants | Returning students can see zero applications and no interviews despite having both |
| Three public destinations are broken | Local HTTP GET returned 404 for `/programs`, `/events` and `/contact` | Home, navigation, footer and About links can lead visitors to dead ends |
| Two admin resources lack screens | Student management and audit log handlers exist, but the live workspace has no sections for them | Staff have to leave the UI to use these capabilities |
| One SRS administration endpoint is absent | SRS section 11.2 lists `GET /api/v1/admin/notifications`. No matching handler exists | A live staff notification console needs a backend decision |
| Existing recruitment functionality needs targeted checks | The openings, applications and interviews lists make real requests. The admin workspace has distinct live and sample modes | Preserve working features and test the live paths separately |

### How to use this report

- **P0** blocks a first application or creates a V1 account-access conflict. **P1** affects a core workflow, a misleading display or broken navigation. **P2** is a follow-up improvement or a decision that can be handled separately if explicitly deferred.
- **Missing** means no usable screen or integration was found. **Partial** means some live behavior exists. **Verify** identifies a test obligation, not a reproduced defect. **Decision** requires agreement on product scope or a server contract.
- Priorities and suggested owners below are recommendations. The requirements baseline is the local *EDCI Enterprise Website SRS Architecture Roadmap*, v2.0, especially FR-01–57 and sections 11, 13, 15 and 16. The SRS is in the ignored `personal-record` directory. This report includes the relevant behavior so readers do not need that file.
- Evidence comes from the current Next.js pages, shared components, API handlers, validators, services and tests. Local unauthenticated HTTP checks ran against `http://127.0.0.1:3000`. No authenticated browser session, real student changes, assistive technology run or production Cloudinary transfer was performed for this audit.
- Source links are relative to this report. API paths in the task descriptions use the `/api/v1` prefix unless a full path is shown. The route inventory at the end gives the exact methods.

## 1. Recommended delivery order

| Order | Suggested owner | Work | Exit condition |
|---|---|---|---|
| 1 | Student UI + authentication | S01, S02, S03, S04 and I01 | A new student can create a profile, add an academic record and obtain a ready PDF. No privileged or legacy role is offered for self-registration |
| 2 | Student recruitment | S05–S08 | A student can open a shared link, understand eligibility, apply once and reopen the submitted record |
| 3 | Student UI + integration | S09–S11 | Schedule, notifications, completion and counts agree after changes and refresh |
| Parallel | Public website | W01–W02 | Every visible link works on mobile and desktop |
| Parallel | Admin UI + API owners | A01–A08 | Staff can perform and review permitted actions using live data, including error cases |
| Before release | QA + all area owners | Q01–Q05 and the release scenarios | Record build, role, test result and remaining exceptions for each acceptance criterion |

## 2. Student portal

All student page references below are under [the student route group](./src/app/(portal)/student/). The shared [student recruitment component](./src/features/student/student-portal.jsx) powers the three list screens. Editing only the page wrappers will not fix their dialogs and data loading.

### S01 · P0 · Missing — Create and edit a student profile

**Evidence.** [Profile page](./src/app/(portal)/student/profile/page.jsx), lines 1–23, returns static markup. [Profile handler](./src/app/api/v1/student/profile/route.js), [student validation](./src/modules/students/students.validation.js) and [student service](./src/modules/students/students.service.js) already implement read, create, partial update and completion. FR-06 and FR-08.

1. Load `GET /student/profile` and `GET /branches`. Treat a successful `profile: null` as first-time setup. Show a retryable failure separately from an empty profile. Use active branch IDs, not typed branch names.
2. Render the following fields with persistent labels. Show the signed-in email as read-only if available. The editable profile schema has no email, photograph, social links, gender or date-of-birth input.
3. Send all six fields to `PATCH /student/profile` for creation. Later changes can send only changed fields. A first-time partial payload fails even though the route uses an update schema. Disable a no-change submission.
4. Read `data.profile` and `data.completion` after saving. Render `percentage`, `completed` and human-readable `missingFields`. Link directly to academics when it is the missing requirement.
5. Handle an inactive branch by reloading choices. If no branches exist, explain the setup dependency to the student and alert the administrator. Retain all entered values on failed saves.

| Payload field | Server rule | UI behavior |
|---|---|---|
| `enrollmentNumber` | Trimmed, 3–40 characters | Text input preserving leading zeros |
| `fullName` | Trimmed, 2–120 characters | Show a field error for whitespace or short names |
| `phone` | 10–15 digits, allows spaces, plus and hyphen | Use telephone input and count digits independently of separators |
| `branchId` | UUID of an active branch | Show branch name and code, submit its ID |
| `batchYear` | Integer 2020–2035 | Reject blank and out-of-range values |
| `currentSemester` | Integer 1–10 | Keep an empty input distinct from zero |

**Accept when** a fresh student can save, reload and edit one field without losing the others. Invalid input and duplicate enrollment errors keep the form open. A failed fetch never overwrites existing data with defaults.

### S02 · P0 · Missing — Academic records

**Evidence.** [Academics page](./src/app/(portal)/student/academics/page.jsx) contains only a connection message. [Academic endpoints](./src/app/api/v1/student/academics/), [validators](./src/modules/students/students.validation.js) and [eligibility evaluator](./src/modules/eligibility/eligibility.evaluator.js) define the contract. FR-07, FR-08 and FR-37–39.

- Load `GET /student/academics` and display `data.academics` with qualification, institution, board/university, year, score, scale, backlog count and verification status. A missing profile needs an action leading to S01.
- Create using `POST /student/academics` and edit using `PATCH /student/academics/:id`. The returned record is `data.academic`. There is no academic DELETE route. Do not show a delete action without a contract.
- Support `CLASS_10`, `CLASS_12`, `DIPLOMA`, `UG`, `PG` and `OTHER`. Both `institution` and `boardOrUniversity` are trimmed strings of 2–200 characters. `passingYear` is an integer from 2000 through 2035.
- Require an explicit scale in the UI. Send `percentageOrCgpa` with `gradeScale` equal to `CGPA_10` for 0–10 or `PERCENT_100` for 0–100. The server defaults omitted scales to CGPA on creation. Flag legacy unknown scales for correction. Never invent a conversion.
- `backlogs` is an integer from 0 to 50. Do not convert a blank edit to zero. Keep values omitted from a partial update. Recheck score and scale together when either changes.
- Display verification as read-only. Refresh profile completion and eligibility after a change. The current completion calculation requires at least one academic record in addition to the six profile fields. A completed profile can still require eligibility review.

**Accept when** a student can create a percentage record and a degree record, edit just the institution, preserve existing backlogs and see the updated completion state. A score of 85 on a 10-point scale is rejected.

### S03 · P0 · Missing — Private résumé upload and completion

**Evidence.** [Résumés page](./src/app/(portal)/student/resumes/page.jsx) is a placeholder. [Résumé service](./src/modules/resumes/resumes.service.js), [storage helper](./src/lib/storage.js), [file route](./src/app/api/v1/storage/file/route.js) and [storage integration checks](./scripts/verify-storage.mjs) implement the flow. FR-09–13.

| Step | Browser action | Expected result and recovery |
|---|---|---|
| Validate | Collect a 2–100 character title, PDF filename up to 255 characters, `application/pdf` and actual file size from 1 to 5,242,880 bytes | Explain size and format before starting. The server also checks PDF structure and readability |
| Reserve | `POST /student/resumes` with `title`, `originalName`, `mimeType`, `sizeBytes` and optional boolean `isDefault` | Save `data.resume.id` and `data.upload` in memory. Pending does not mean the PDF is usable |
| Transfer | Send the raw File to `upload.url` using the returned method and headers with the current same-origin session | Expect 204. Do not JSON-encode, use multipart, or prefix the returned URL with another `/api` |
| Complete | `POST /student/resumes/:id/complete` with an empty body or `{"isDefault":true}` | Read `data.resume`. Confirm READY before showing success. If the response was lost, retry completion or refresh the list before reserving another version |
| Reconcile | Reload `GET /student/resumes` and refresh the application selector | Show the actual default and the ready versions. Never offer pending uploads for applications |

Present distinct selecting, uploading, finalizing, success and failure states. The current signed upload lasts 300 seconds. If it expires, start a new reservation. Explain unreadable, encrypted, empty and truncated PDFs. A storage outage should offer retry. A write conflict requires reconciling the existing reservation, not silently replacing its bytes.

**Cloudinary boundary.** The browser talks to the app’s signed file endpoint. Keep Cloudinary credentials, storage keys and provider operations on the server. Do not log tokens, persist signed URLs in local storage or include them in issue screenshots.

**Accept when** a valid PDF becomes selectable only after completion, an invalid PDF never appears, and a lost completion response can be recovered without an extra résumé version.

### S04 · P0 · Missing — Version management and access

- Render `data.resumes` with title, filename, size, upload date, default badge and a signed open/download action. If a link expires, reload the list to obtain a new one. An embedded preview is optional.
- Use `PATCH /student/resumes/:id/default` and refresh the list after success. Make the effective default unambiguous. Uploading a newer PDF creates another version.
- Confirm `DELETE /student/resumes/:id` with the title. Explain a 409 when an application references the file. Refresh after deleting a default because the server may promote another version. Distinguish `cleanupPending` from a failed logical deletion.
- Link the empty state directly to upload. Keep the application selector synchronized when a default changes or a version is deleted.

**Accept when** version A remains attached to an existing application after B becomes default. An unrelated student cannot retrieve A. Deleting an unused version works and deleting A while attached is blocked.

### S05 · P1 · Partial — Opening discovery and direct detail

**Evidence.** [Openings list](./src/app/(portal)/student/openings/page.jsx) uses `OpportunitiesTab`, lines 21–265 of the shared component. Search, employment type, mode, eligibility, paging and an apply dialog exist. [Opening detail](./src/app/(portal)/student/openings/[id]/page.jsx) prints the ID and connection text. FR-26–29 and FR-37–40.

- Give each row a details link even if the student has applied or is ineligible. A disabled apply button must not hide the job description. Support loading the URL directly, refreshing it and returning to the filtered list.
- Fetch `GET /student/openings/:id`. Display company, description, responsibilities, qualifications, type, location, mode, compensation if disclosed, vacancies if known, eligibility criteria, deadline and additional instructions. Render missing optional fields honestly.
- Refresh the evaluation using `GET /student/openings/:id/eligibility` when necessary. Use `status`, `reasons`, `deadline` and `isAcceptingApplications`. Explain all applicable reasons on the detail page. Keep ELIGIBLE, INELIGIBLE and NEEDS_REVIEW distinct. Avoid scores or rankings.
- The list already searches title, location and company. Expose `sortBy=deadline` or `newest` if sorting is offered. A dedicated `companyId` filter would need a student-safe source of choices. Never call staff company endpoints from a student session.
- Show a clear next step for a missing profile. If an opening has become unavailable, explain that it can no longer be viewed or applied to and return to the list. Preserve a granted application’s history independently of opening visibility.

**Accept when** eligible, ineligible, already-applied and review-needed students can understand the correct action. Test a link after pause, deadline expiry and company deactivation.

### S06 · P0 · Partial — Apply safely from either entry point

**Evidence.** `openApplyModal` and `submitApplication` in [student-portal.jsx](./src/features/student/student-portal.jsx#L71) fetch résumés and post `{resumeId}`. The current dialog opens before the résumé request resolves. It can briefly show an empty list or keep a previous selection when a later request fails. This is a code-path risk to reproduce under throttling. FR-30–33.

1. Clear the old selection and list before each request. Show loading, empty and failed states separately. Cancel or ignore responses for closed or superseded dialogs.
2. Link an empty list to `/student/resumes` and an incomplete profile to the specific missing section. Preserve the intended opening through onboarding. Preselect the current default and allow another ready version. Show title and filename before confirmation.
3. Reuse one apply flow for the list and detail page. Disable submit while loading, submitting or missing a valid selection. Show the current deadline in IST. An INELIGIBLE result blocks application. NEEDS_REVIEW must follow the server’s decision rather than being relabeled ineligible.
4. Send `POST /student/openings/:id/apply` once. On success link to the new application and refresh affected lists and counts. On a timeout or duplicate response, reconcile with the server before offering another submission. If eligibility, deadline or file state changed, preserve the reason and prompt an appropriate refresh.

**Accept when** switching quickly between openings cannot submit a stale file, double-clicking creates one application and a closed opening cannot show false success. Test with a new account as well as seeded data.

### S07 · P1 · Partial — Application history and direct detail

The [applications list](./src/app/(portal)/student/applications/page.jsx) already opens a live detail dialog with history, résumé access and withdrawal. The [direct detail page](./src/app/(portal)/student/applications/[id]/page.jsx) only echoes the ID and says history will appear later. FR-33–36.

- Share the detail presentation and actions across dialog and URL. Fetch `GET /student/applications/:id` and render `data.application` including the opening, company, submission date, status, eligibility, submitted résumé and student-visible history. Use the original attachment even after the default changes.
- Display a friendly pending state for an empty history and avoid exposing internal remarks, private feedback or staff override notes. Handle unavailable or unauthorized records without rendering cached information from another session.
- Link from the dashboard, list and notification context. Keep back navigation and page position. Refresh the record to renew expired download links.

**Accept when** opening a link in a fresh tab shows the same status and résumé as the list dialog. A second student cannot see the first student’s data.

### S08 · P1 · Verify — Withdrawal and synchronization

The existing dialog checks `canWithdraw`, prompts for confirmation and sends optional remarks through `POST /student/applications/:id/withdraw`. Preserve that policy on the detail page. Verify cancellation, blank remarks, validation errors, duplicate clicks and a concurrent staff decision. Clear the previous student’s draft remarks on close. Keep the application in history, refresh its status and recheck upcoming interviews and dashboard counts. A rejected withdrawal must explain what changed and leave the record available.

### S09 · P1 · Partial — Interview schedule

[InterviewsTab](./src/features/student/student-portal.jsx#L458) loads a paginated schedule, round, start time, mode, link or venue and status. The [student interview response](./src/modules/interviews/interviews.service.js#L85) also supplies `endAt` and `instructions`. FR-47–51.

- Display the time range when supplied, instructions, opening and application link. Show the time zone explicitly. Date formatting currently depends on browser time zone even with the `en-IN` locale.
- Use the supported `status` filter and distinguish upcoming, rescheduled, completed and cancelled records. Remove active join controls for cancelled meetings. Verify that changing from online to offline removes the old link from the displayed record.
- Keep feedback, scores and internal notes outside student views. On a failed refresh, label stale data and offer retry instead of claiming there are no interviews.

**Accept when** a reschedule and cancellation appear correctly after refresh in two device time zones. A student sees no private feedback.

### S10 · P1 · Missing — Notification inbox and bell

[Inbox](./src/app/(portal)/student/notifications/page.jsx) always renders an empty message. [Student shell](./src/components/student/student-shell.jsx#L155) links the bell to that page without displaying a count. The [notification service](./src/modules/notifications/notifications.service.js) returns the data. FR-52–55.

- Fetch `GET /student/notifications` with `page`, `pageSize` up to 50, optional `isRead` and `type`. Use returned `items`, `total` and `unreadCount`. The server count spans the account, so counting unread rows on one page is inaccurate.
- Show title, message, timestamp and a non-color unread indicator. Add an accessible count to the bell. Only show an empty state after a successful request. Provide distinct empty messages for unread-only and all records.
- Use `PATCH /student/notifications/:id/read` and `POST /student/notifications/read-all`. Reconcile both views after either operation, including when the last unread row disappears from a page. Recover the previous state on failure.
- Map known `entityType` and `entityId` pairs to safe internal destinations. Use the interviews list when there is no standalone interview route. Unknown, missing or expired entities must still leave the notification readable. Refresh on tab focus and after meaningful actions. A failed count request must not block an application.

**Accept when** a real publication or decision appears, read state survives reload, the count remains correct across pages and two students see independent histories.

### S11 · P1 · Partial — Dashboard and navigation

[Dashboard](./src/app/(portal)/student/dashboard/page.jsx#L14) resolves the signed-in user but hardcodes Pending, a dash, two zeroes, a static three-step checklist and empty interview and application panels. There is no student dashboard aggregate route in the inspected API tree.

| Widget | Source | Required behavior |
|---|---|---|
| Profile and checklist | Profile completion, academics and ready résumé list | Separate profile completion from the résumé requirement. Link each incomplete step to its actual screen. Remove the unsupported profile-links promise |
| Openings and applications | Paginated list `total` fields | Use scoped totals, never the length of page one. If no profile exists, show onboarding instead of a failed request |
| Recent applications | Applications list | Verify ordering before labeling results recent. Link to S07 and show status and date |
| Upcoming interviews | Interview schedule | Count future active rounds only. A page of mixed history cannot establish an accurate total. Agree on a server filter or aggregate if necessary |
| Bell and identity | Notification response and current account | Synchronize with S10. Preserve independent loading and retry for each widget |

**Accept when** a fresh account sees specific next steps, a returning account sees its actual records and one failed request cannot turn other widgets into false zeroes.

## 3. Identity, public website and navigation

### I01 · P0 · Decision and implementation — V1 account types

The [signup selector](./src/components/auth/signup-with-role.jsx), [role constants](./src/constants/roles.js), [signup completion](./src/app/(auth)/complete-signup/page.jsx) and [dashboard router](./src/app/(portal)/dashboard/page.jsx) still support Startup. The [auth service](./src/modules/auth/auth.service.js) handles it separately and blocks recruitment API access. FR-03 excludes this role from V1. This is a product mismatch, not evidence of staff privilege escalation.

- Align public signup, Clerk metadata validation, redirects and landing copy with student-only recruitment registration. Keep HR, ADMIN and SUPER_ADMIN provisioning controlled by authorized staff. Never trust a role proposed by the browser.
- Decide what existing Startup accounts should see before changing their route. Do not silently convert them to students or delete their records. If incubation remains a separate product, label and route it separately.
- Test sign-in, first signup, interrupted onboarding, refresh, logout, disabled users and expired sessions. Preserve a safe internal return destination. Ensure blocked users see a recovery path instead of a redirect loop.

**Observed locally.** Anonymous direct GETs of `/admin/dashboard` and `/student/dashboard` returned 404. Both routes exist and [middleware](./src/middleware.js) uses Clerk protection. Check direct browser navigation with and without a session before classifying this as a broken route. Preserve access restrictions.

### W01 · P1 · Confirmed — Public links

Local requests returned **200** for `/`, `/about`, `/sign-in` and `/sign-up`. The following destinations returned **404** and have no corresponding page in the inspected tree.

| Destination | Visible entry points | Task and acceptance |
|---|---|---|
| `/programs` | Header, footer, home hero, program cards, About | Publish approved program descriptions and next steps, or point users to an existing relevant section. All cards must land on meaningful content |
| `/events` | Header, footer and homepage | Publish an approved events destination or remove links until content exists. Do not promise registration without a service |
| `/contact` | Header, footer, home and About calls to action | Provide verified contact details or an approved destination. A submission form would need a new contract, validation and delivery handling |

Inspect the [navbar](./src/components/layout/public-navbar.jsx), [footer](./src/components/layout/public-footer.jsx), [home](./src/app/(public)/page.jsx) and [About page](./src/app/(public)/about/page.jsx) together. Removing one header link leaves other broken entry points. Public content can be static. Event registration and an enquiry system are separate scope decisions.

### W02 · P1 · Partial — Mobile access

The public link group uses `hidden ... md:flex` without a corresponding small-screen navigation menu. Add a keyboard-accessible mobile menu or visible compact links for approved destinations. Keep sign-in, signup and signed-in dashboard reachable. Verify at 320, 375 and 768 CSS pixels, with a long account name and at 200% zoom. Confirm focus restoration, Escape, active state and closing on route change. Test student and staff drawers separately.

## 4. Administration

The [live workspace](./src/features/admin/workspace.jsx), [API service](./src/features/admin/admin-api-service.js) and [permission map](./src/features/admin/permissions.js) already support five major sections. `/admin-preview` uses a separate sample workflow. A successful preview does not prove that server-side permissions, mutations or filtering work.

### A01 · P1 · Missing — Staff student directory and corrections

There is no student section in the workspace or `/admin/students` page. The [student administration handlers](./src/app/api/v1/admin/students/) and [service](./src/modules/students/students.service.js#L265) already exist. SRS section 11.2.

1. Add a navigation item and independently addressable list and detail pages. Add live service functions. Allow HR, ADMIN and SUPER_ADMIN to read the list and detail.
2. Support `search`, `branchId`, `batchYear`, `profileCompleted`, `page` and `pageSize`. Display enrollment, name, branch, batch, semester, completion and account status. Preserve filters when returning from detail.
3. **Handle the response shape explicitly.** The list returns `data.students` plus `data.pagination`. [requestPage](./src/lib/api-client.js#L144) requires `items`, `page`, `pageSize` and `total` at one level. Use `requestJson` with an adapter or coordinate a compatible backend response. Otherwise a valid request will surface as an unexpected list response.
4. Pass the student **profile ID**, not the Clerk or user ID, to `GET /admin/students/:id`. Render `data.student`, academic records and available résumé metadata. Never fabricate a download link from metadata.
5. For ADMIN and SUPER_ADMIN only, show an edit preview of changed profile fields and require `reason` of 3–500 trimmed characters. Send that reason and at least one changed profile field to `PATCH /admin/students/:id`. Do not expose arbitrary role, academic verification or account-status changes through this operation.

**Accept when** HR can inspect but cannot submit corrections, an empty correction cannot be saved, and a manager’s legitimate correction survives refresh with its reason verifiable in the audit trail.

### A02 · P1 · Missing — Read-only audit viewer

The [audit endpoint](./src/app/api/v1/admin/audit-logs/route.js) is restricted to ADMIN and SUPER_ADMIN. There is no audit navigation entry or page. FR-56–57 require logging. The viewer supports inspection of that evidence and is separate from whether events are recorded.

- Create a paginated view of `GET /admin/audit-logs`. Support `actorId`, `action`, `entityType`, `entityId`, `from` and `to`. Validate IDs and reject reversed dates before requesting. Explain date boundaries. The action filter uses an exact case-insensitive comparison.
- Show timestamp, actor or system fallback, action and affected entity. Offer a restricted detail view of safe changes from `oldValues` and `newValues`. Redact sensitive metadata by default and avoid copying private data into telemetry. No edit or delete controls.
- Handle large changes, missing actors, empty results and permission loss during a session. Verify an HR direct request is denied and never displays previously loaded manager data.

**Accept when** a manager can locate a known change by actor and entity, inspect its time and safe differences, and return to the same page of results.

### A03 · P2 · Decision — Staff notification management

SRS section 11.2 mentions `GET /api/v1/admin/notifications`. Only student notification endpoints exist. Decide whether V1 requires monitoring delivery or viewing message records. Define authorized roles, fields, filters, pagination and redaction before building a screen. Do not substitute another user’s student endpoint. Email is optional under FR-53. Delivery retries and email infrastructure belong to backend operations.

### A04 · P1 · Partial and verify — Dashboard and companies

- [Admin overview](./src/features/admin/overview.jsx#L71) already fetches counts, volume, interviews and recent applications. Verify a known dataset, empty results, navigation, date buckets and refresh after company, opening and interview changes. Do not introduce a second sample dashboard.
- [Companies](./src/features/admin/companies.jsx) already supports create, list, detail, editing, status and linked openings. Check deactivation with live openings, failed saves, reactivation and retained historical applications. Confirm contact information and internal notes are restricted. Verify the submitted fields map to the live DTO rather than sample field names.
- **HR policy decision.** The UI hides Companies from HR. The [company API](./src/app/api/v1/admin/companies/route.js) permits staff reads and the [service](./src/modules/companies/companies.service.js) limits sensitive fields. Decide whether HR gets a read-only section or only the company selector for filtering. Preserve server checks either way.
- Logo display or upload is optional under FR-14. A résumé signing endpoint is not a general company asset uploader. Agree on a logo-specific contract before exposing an upload control.

**Accept when** staff summaries match the corresponding scoped records, an inactive company cannot be used for a new publication, and changing its status leaves existing history visible.

### A05 · P1 · Partial and verify — Opening management

[Opening management](./src/features/admin/openings.jsx) includes editor fields, paged company selection, criteria, IST deadlines, linked details and lifecycle controls. FR-18–25.

- Test draft, publication, pause, permitted republication, close and archive using actual `allowedActions`. Restrict archive to SUPER_ADMIN. If a second administrator changed the opening, reload permitted actions after a rejection.
- Test partial edits with zero backlogs, empty optional values and selected branches and years. Show what will change before modifying criteria after applications exist. Confirm old application snapshots remain unchanged. Avoid accidental resets from untouched inputs.
- Check end-of-day IST round trips in a browser outside India. Verify inactive companies, expired deadlines and invalid semester ranges have actionable errors.
- The live list has search and status controls. The server also supports company, employment type and work mode. Expose the additional filters where required, with a clear reset and page-one behavior.

**Accept when** an admin can publish and close an opening, a student’s view reflects visibility changes, and HR cannot use management actions.

### A06 · P1 · Partial and verify — Application review and decisions

[Applications](./src/features/admin/applications.jsx#L221) and [application profile](./src/features/admin/application-profile.jsx#L198) implement live filtering, a submitted snapshot, résumé access, review, overrides and history. FR-39–46.

- `LiveReviewBar` uses the bulk endpoint for both a single record and multiple records. The API service additionally defines individual status and verify methods. Test the actual bulk path with one, many and mixed states before deciding to change endpoints.
- The action list combines actions across selected rows. An action available on one record may fail for another. Explain the eligible subset or anticipated partial outcome before confirmation. Keep individual failures visible after refresh and allow retry of failed IDs only. Never repeat successes by default.
- Make selection scope explicit across pages and filters. Verify branch, company, opening, batch, status, eligibility and submitted date or range. Clear stale selection when the query changes. Test records beyond the first 100.
- Distinguish application status from eligibility. Flagging for review can move an application to UNDER_REVIEW while eligibility becomes NEEDS_REVIEW. Never infer final selection from eligibility. Enforce final decisions and overrides using server permissions.
- When a record has no reasons, the current detail fallback says all rules were satisfied. Show that statement only for confirmed ELIGIBLE outcomes. Display a neutral explanation for missing review details. Keep historical scores and grade scales distinct from current values.
- Verify override reasons and staff-only history, snapshot immutability and expired résumé renewal. Never expose internal text on the student timeline.

**Accept when** an authorized reviewer can verify, hold, reject and shortlist appropriate records, partial failures identify specific records, and only permitted roles can make final decisions. Confirm history after reload.

### A07 · P1 · Partial and verify — Staff interviews

[Interview management](./src/features/admin/interviews.jsx) already includes candidate selection, scheduling, editing and feedback. The live list currently requests a status filter. The [query schema](./src/modules/interviews/interviews.validation.js) also supports search, application and opening IDs.

- Add live search and relevant opening or application filters. Keep candidate search distinct from schedule search. Validate that later pages of schedulable candidates are reachable.
- Specify the scheduling time zone beside the input. The editor currently interprets local browser time before converting to ISO. Confirm matching start and end times on staff and student devices. Validate future times, end after start, HTTPS links online and venue offline.
- Test reschedule, cancellation, terminal states and switching modes. Remove obsolete venue or link values. If another reviewer already closed the round, refresh before offering more actions.
- Feedback is ADMIN and SUPER_ADMIN only. Validate required feedback of 2–5,000 trimmed characters and optional rating of 0–10. Preserve a zero score. Test rejected writes, role loss and student privacy.

**Accept when** the correct applicant sees the updated schedule, cancelled rounds cannot be joined through the UI and HR cannot read or submit private feedback.

### A08 · P1 · Decision and implementation — Table sorting

SRS section 13.5 calls for administrative search, filters, sorting and pagination. No general live sort selector or shared server sort contract was found across the inspected admin lists. Sample-data sorting does not cover live pagination. Coordinate allowed fields and directions, a stable tie-breaker, reset-to-first-page behavior and accessible sort headers. Never sort only eight loaded records and present them as a sorted dataset. Verify ties across at least three pages.

## 5. Shared implementation and quality tasks

| ID | Priority | Work and evidence of completion |
|---|---|---|
| Q01 | P0 | Use [the shared API client](./src/lib/api-client.js). Pass paths such as `v1/student/profile` because the helper prepends `/api/`. For signed upload URLs, use the returned URL directly. Surface `ApiError.fields` and form-level errors. Test that invalid fields retain entered values and focus moves to the first error |
| Q02 | P1 | Model loading, empty success, denied, missing prerequisite, failed and stale states separately. Abort obsolete queries, guard late responses, disable duplicate writes and invalidate dependent views. Test a slow first response arriving after the next filter result |
| Q03 | P1 | Check keyboard navigation, dialog focus entry and return, Escape, screen-reader labels, status announcements, contrast and reduced motion. Test wide tables, sticky actions, drawers, long file names and large text. Use [shared controls](./src/components/shared/recruitment-ui.jsx) for consistent behavior |
| Q04 | P1 | Standardize institute deadlines and interview time zones. Test midnight, date-only inputs, end times, locale changes and browser back navigation. Label each time zone. Keep server enforcement authoritative |
| Q05 | P0 | Add repeatable signed-in browser tests to the existing unit, integration and smoke checks. Use disposable records, real role boundaries and non-sensitive PDFs. Record the tested revision, viewport, role, expected and actual result. Exclude tokens and personal data from logs |

### Error handling checklist

| Condition | What the user should see |
|---|---|
| No network or timeout | Retain input, show retry, check whether a mutation succeeded before repeating it |
| 400 or 422 | Field-level feedback where available. A malformed request needs a form message, not a silent retry |
| 401 or expired session | Reauthenticate and return safely. Clear private data on account change |
| 403 | Explain insufficient access or expired file authorization. Reacquire a link only from an authorized source |
| 404 | Distinguish missing profile from expired upload, unavailable opening and inaccessible record using the operation context |
| 409 | Explain the conflict, refresh authoritative state and preserve unsaved input where possible |
| 429 | Respect Retry-After when present. Pause repeated actions and avoid polling loops |
| 5xx or storage outage | Display a temporary failure, retain the current workflow, and offer a safe retry. Never expose raw database or provider errors |

## 6. Release test plan

Run these on the live app with a disposable dataset. Use two students, an HR representative, an admin, a super admin and a disabled account. Include an active and inactive branch, active and inactive companies, openings in different states, a valid one-page PDF, a damaged PDF and enough data to paginate. These are proposed tests, not a record of passing browser sessions.

| Test | Steps | Expected evidence |
|---|---|---|
| T01 New account | Sign up, open profile, save, reload, add academics and a PDF | Completion updates, correct branch and score scale persist, exactly one ready default version exists |
| T02 File failures | Try empty, oversized, renamed non-PDF, encrypted and interrupted uploads. Retry after expiry | Clear error per failure, no pending version offered for applications, successful recovery |
| T03 Discovery | Search for a company and role, change work mode and eligibility, open a detail link and reload | Consistent pagination, criteria, instructions and reasons. Inactive, expired or paused opportunities cannot accept applications |
| T04 Application race | Choose version A, submit twice, then repeat with a second tab and a concurrent closure | One authoritative application or a clear rejection. History and list agree |
| T05 Snapshot | Make B default, change academics and opening criteria, request deletion of A | Existing application still references A and the original snapshot. Attached A is protected |
| T06 Withdrawal | Try allowed, forbidden and concurrent withdrawal, then reload | Correct status and history, no stale meeting or unsupported action |
| T07 Review | Filter multiple pages, select mixed statuses and apply a bulk decision | Per-row summary, accurate totals, valid history, no double-processing |
| T08 Scheduling | Schedule online, change to offline, reschedule, record feedback and cancel a separate active round | Correct time, venue and instructions on both sides. Feedback remains private |
| T09 Notifications | Publish, apply and change status. Read one item and then all. Refresh another tab | History survives reload, count reconciles, links resolve and account isolation holds |
| T10 Roles | Try each protected page and action using the applicable allowed and denied roles | Navigation and server responses agree. No privileged controls or cached records after sign-out |
| T11 Administration | Correct a student field with a reason, inspect its audit entry, test HR view | Saved value and audit evidence agree. Unauthorized updates and audit reads do not succeed |
| T12 Public and accessibility | Follow header, footer, card and CTA links on desktop and mobile. Use keyboard only through key tasks | No dead links, trapped focus, hidden primary actions or unlabeled errors |
| T13 Resilience | Simulate slow search, blocked file access, session expiry, 429 and service outage in a test environment | Clear retry path without stale account data, repeated mutations or false empty states |

### SRS section 16 traceability

| Acceptance items | Work and tests | Evidence still required |
|---|---|---|
| 1–2 Authentication, profile, academics and résumés | I01, S01–S04, T01–T02 | Fresh account completes onboarding without manual setup |
| 3–4 Companies and publication | A04–A05, T03, T10 | Authorized creation, status transitions and historical retention |
| 5–8 Discovery, eligibility, application and duplicates | S05–S06, T03–T05 | First-time and concurrent submissions using the live student UI |
| 9–11 Review, bulk actions and decisions | A06, T07, T10 | Valid transitions, failures, history and role checks |
| 12–13 Scheduling and student tracking | A07, S07–S09, T06, T08 | Both roles see matching records without private feedback leakage |
| 14–15 Notifications and audit | S10, A01–A03, T09, T11 | Generated events and their history verified independently of optional email |
| 16–17 Access, files and integration | I01, Q01–Q05, T01–T13 | Signed-in regression evidence, role isolation, private file checks and documented exceptions |

### Existing checks to retain

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Run `npm run test:integration` with local PostgreSQL and `npm run smoke` against the intended running instance. See [local setup](./ops/local-setup.md), [the workflow](./.github/workflows/portal.yml), [recruitment checks](./scripts/verify-db-integration.mjs) and [PDF checks](./scripts/verify-storage.mjs). The integration harness uses disposable databases and filesystem storage. Test Cloudinary separately in an approved test environment. HTTP success alone cannot establish that a form submits, data survives reload or an authenticated user sees the correct records.

## 7. API coverage inventory

The following table covers every route file found in `src/app/api` at audit time. Each row links to its handler. Bracketed segments are path parameters. A route’s presence confirms a contract exists in source, not successful end-to-end behavior.

| HTTP methods | Route | Related work |
|---|---|---|
| GET | [`/api/auth/me`](<./src/app/api/auth/me/route.js>) | I01 |
| GET | [`/api/health`](<./src/app/api/health/route.js>) | Q05 |
| GET | [`/api/v1/admin/applications`](<./src/app/api/v1/admin/applications/route.js>) | A06 |
| GET | [`/api/v1/admin/applications/[id]`](<./src/app/api/v1/admin/applications/[id]/route.js>) | A06 |
| POST | [`/api/v1/admin/applications/[id]/eligibility-override`](<./src/app/api/v1/admin/applications/[id]/eligibility-override/route.js>) | A06 |
| PATCH | [`/api/v1/admin/applications/[id]/status`](<./src/app/api/v1/admin/applications/[id]/status/route.js>) | A06 |
| POST | [`/api/v1/admin/applications/[id]/verify`](<./src/app/api/v1/admin/applications/[id]/verify/route.js>) | A06 |
| POST | [`/api/v1/admin/applications/bulk-action`](<./src/app/api/v1/admin/applications/bulk-action/route.js>) | A06 |
| GET | [`/api/v1/admin/audit-logs`](<./src/app/api/v1/admin/audit-logs/route.js>) | A02 |
| GET, POST | [`/api/v1/admin/companies`](<./src/app/api/v1/admin/companies/route.js>) | A04 |
| GET, PATCH | [`/api/v1/admin/companies/[id]`](<./src/app/api/v1/admin/companies/[id]/route.js>) | A04 |
| PATCH | [`/api/v1/admin/companies/[id]/status`](<./src/app/api/v1/admin/companies/[id]/status/route.js>) | A04 |
| GET | [`/api/v1/admin/dashboard`](<./src/app/api/v1/admin/dashboard/route.js>) | A04 |
| GET, POST | [`/api/v1/admin/interviews`](<./src/app/api/v1/admin/interviews/route.js>) | A07 |
| GET, PATCH | [`/api/v1/admin/interviews/[id]`](<./src/app/api/v1/admin/interviews/[id]/route.js>) | A07 |
| POST | [`/api/v1/admin/interviews/[id]/feedback`](<./src/app/api/v1/admin/interviews/[id]/feedback/route.js>) | A07 |
| GET, POST | [`/api/v1/admin/openings`](<./src/app/api/v1/admin/openings/route.js>) | A05 |
| GET, PATCH | [`/api/v1/admin/openings/[id]`](<./src/app/api/v1/admin/openings/[id]/route.js>) | A05 |
| POST | [`/api/v1/admin/openings/[id]/archive`](<./src/app/api/v1/admin/openings/[id]/archive/route.js>) | A05 |
| POST | [`/api/v1/admin/openings/[id]/close`](<./src/app/api/v1/admin/openings/[id]/close/route.js>) | A05 |
| POST | [`/api/v1/admin/openings/[id]/pause`](<./src/app/api/v1/admin/openings/[id]/pause/route.js>) | A05 |
| POST | [`/api/v1/admin/openings/[id]/publish`](<./src/app/api/v1/admin/openings/[id]/publish/route.js>) | A05 |
| GET | [`/api/v1/admin/students`](<./src/app/api/v1/admin/students/route.js>) | A01 |
| GET, PATCH | [`/api/v1/admin/students/[id]`](<./src/app/api/v1/admin/students/[id]/route.js>) | A01 |
| GET | [`/api/v1/branches`](<./src/app/api/v1/branches/route.js>) | S01, A01, A05 |
| PUT, GET | [`/api/v1/storage/file`](<./src/app/api/v1/storage/file/route.js>) | S03, S04 |
| GET, POST | [`/api/v1/student/academics`](<./src/app/api/v1/student/academics/route.js>) | S02 |
| PATCH | [`/api/v1/student/academics/[id]`](<./src/app/api/v1/student/academics/[id]/route.js>) | S02 |
| GET | [`/api/v1/student/applications`](<./src/app/api/v1/student/applications/route.js>) | S07, S08 |
| GET | [`/api/v1/student/applications/[id]`](<./src/app/api/v1/student/applications/[id]/route.js>) | S07, S08 |
| POST | [`/api/v1/student/applications/[id]/withdraw`](<./src/app/api/v1/student/applications/[id]/withdraw/route.js>) | S07, S08 |
| GET | [`/api/v1/student/interviews`](<./src/app/api/v1/student/interviews/route.js>) | S09 |
| GET | [`/api/v1/student/notifications`](<./src/app/api/v1/student/notifications/route.js>) | S10 |
| PATCH | [`/api/v1/student/notifications/[id]/read`](<./src/app/api/v1/student/notifications/[id]/read/route.js>) | S10 |
| POST | [`/api/v1/student/notifications/read-all`](<./src/app/api/v1/student/notifications/read-all/route.js>) | S10 |
| GET | [`/api/v1/student/openings`](<./src/app/api/v1/student/openings/route.js>) | S05, S06 |
| GET | [`/api/v1/student/openings/[id]`](<./src/app/api/v1/student/openings/[id]/route.js>) | S05, S06 |
| POST | [`/api/v1/student/openings/[id]/apply`](<./src/app/api/v1/student/openings/[id]/apply/route.js>) | S05, S06 |
| GET | [`/api/v1/student/openings/[id]/eligibility`](<./src/app/api/v1/student/openings/[id]/eligibility/route.js>) | S05, S06 |
| GET, PATCH | [`/api/v1/student/profile`](<./src/app/api/v1/student/profile/route.js>) | S01, S11 |
| GET, POST | [`/api/v1/student/resumes`](<./src/app/api/v1/student/resumes/route.js>) | S03, S04, S06 |
| DELETE | [`/api/v1/student/resumes/[id]`](<./src/app/api/v1/student/resumes/[id]/route.js>) | S03, S04, S06 |
| POST | [`/api/v1/student/resumes/[id]/complete`](<./src/app/api/v1/student/resumes/[id]/complete/route.js>) | S03, S04, S06 |
| PATCH | [`/api/v1/student/resumes/[id]/default`](<./src/app/api/v1/student/resumes/[id]/default/route.js>) | S03, S04, S06 |

**Inventory total** — 44 route files and 55 HTTP operations.

## 8. Decisions for the next team review

| Decision | Suggested owner | Recommended starting point |
|---|---|---|
| V1 self-registration and legacy Startup accounts | Product and authentication | Student-only recruitment signup, separate handling for existing legacy accounts |
| Branch data and missing student setup | Admin and student UI | Make active branches available before onboarding and provide a missing-profile prompt on dependent screens |
| HR company visibility | Product and admin API | Agree on read-only directory versus selector-only access. Keep sensitive fields restricted |
| Notification administration and optional email | Product and integration | Deliver the student inbox first. Specify the staff use case before building another API |
| Accurate dashboard totals and sorting | API and UI owners | Agree on stable server filters and counts wherever one page cannot answer the question |
| Public programs, events and contact | Public frontend and content owner | Fix the links immediately and publish only approved destinations |

**Release recommendation.** Start with T01 on a new student account. Treat the first successful application and its exact submitted PDF as the initial milestone. Then complete the staff-to-student review cycle, record each remaining test result and document any explicitly deferred scope before declaring V1 ready.
