# Recruitment admin frontend

## Try the sample workspace

Run `npm ci` from the repository root. For the frontend preview alone, run
`npm run preview:admin` and open
[the preview](http://127.0.0.1:3030/admin-preview). The script generates
the Prisma client. This route is development-only and uses a
fictional staff account. It works without Clerk keys or a database.

Only the preview uses sample records. Preview changes live in session
storage for the current tab and account. Use **Reset sample
data** in the sidebar to restore the fixtures. Use fictional information only.
Press Escape to close dialogs or the mobile menu.

Click **Sample data** in the header for **Slow load**, **Empty records**,
**Load error** and **Fail next save**. Retry a failed load with **Retry**.
A failed submission keeps the form filled, so you can save again.
**Show sample records** leaves the simulation without clearing saved data.

To try a mixed result, select Aarav Mehta and Arjun Das under Applications
and choose **Verify**. Aarav advances and Arjun stays pending. Review each
result, then open the applicant details to check the history.

Open Aarav Mehta for a sample résumé preview and downloadable text copy.
Arjun Das demonstrates pending eligibility and Sara Khan has no résumé.
All sample profiles are fictional.

Open **Students** and filter by batch or profile completion. Open a student
and return to the same results. As ADMIN, change the semester, enter a reason,
check the before and after values, and save. Refresh to verify the correction.
Switch to HR to check read-only access. Student corrections use the profile ID
and only send changed fields and a reason. Résumé details are metadata only.

Choose **View audit log** on a student profile to filter by profile ID.
Open **Inspect** and choose **Show correction reason** to verify a saved
correction. Close the dialog to keep the same results page. The preview
creates a sample audit event in the same tab as each saved correction.
HR cannot open this page. In the live viewer, access is rechecked on focus,
when the tab becomes visible and every minute while visible.

## Check the staff workflows without credentials

Stay in the same preview tab while moving between sections. Use the sidebar
to reset the samples before repeating these checks.

1. Open Orbit Labs under **Companies**. Deactivate it, check its linked
   opening, then refresh the dashboard. The live opening count changes from
   four to three. Activate the company again.
2. Filter **Openings** by company, type and work mode. Edit Frontend Developer,
   set maximum backlogs to zero and save. Inspect the changes, cancel, then
   confirm. Pause, resume and close the opening. Only SUPER_ADMIN can archive.
3. In **Applications**, select Aarav Mehta, Arjun Das and Rohan Shah. Choose
   Verify. Rohan is skipped, Aarav succeeds and Arjun has pending eligibility.
   Choose **Retry failed only** and check that only Arjun appears. Open his
   application to try the simulated expired résumé and a manager override.
4. Under **Interviews**, schedule a round for Rohan Shah. The sample picker
   uses two records per page so you can try pagination. Use a future IST time
   and an HTTPS URL. Switch to in-person, enter a venue and save. Record
   feedback with a rating of zero. Switch to HR and check that feedback is
   hidden. Cancel the round and check that no meeting link remains.
5. Use **Sample data** to test slow, empty, offline and rejected saves.
   Try the filters and dialogs using Tab, arrow keys, Enter and Escape.
   At narrow widths use the navigation drawer and scroll within wide tables.

Preview data is fictional. Check signed-in access, actual delivery of private
files, concurrent updates, database persistence and student visibility against
a disposable backend before release.
The [Q05 signed-in browser test cases](q05-admin-browser-test-cases.md) list
the staging fixtures, expected results and evidence to record.

## Check table sorting without credentials

Open [Students with four rows per page](http://127.0.0.1:3030/admin-preview/students?pageSize=4).
Choose **Batch** to sort the twelve sample students across three pages. Equal
years use ascending profile IDs to break ties. On page three, choose **Batch**
again to reverse the order and return to page one. A third click restores the
original order. Try the same actions with Tab and Enter or Space. Opening a
student and returning keeps the sort, page and applied filters in the URL.

In **Applications**, select an applicant, then sort by **Submitted**. The
selection clears when the order changes. Try **Deadline** in Openings,
**Openings** in Companies, **Schedule (IST)** in Interviews and **Actor** in
the audit log. The preview filters and sorts the full list before pagination.
Company openings and student academic records are complete detail lists and
can be sorted locally. Scores use different scales so the score column stays
static. The dashboard keeps its recent applications in chronological order.

## Routes and shared components

| Route | Purpose |
| --- | --- |
| `/admin/dashboard` | Overview, application volume, upcoming interviews and recent applications |
| `/admin/students` | Search student profiles, inspect academics and résumés, and correct profile fields |
| `/admin/audit-logs` | Inspect filtered events and permitted changes as ADMIN or SUPER_ADMIN |
| `/admin/companies` | Search, filter, create, edit and change company status |
| `/admin/openings` | Create drafts, edit, publish, pause, resume, close and archive |
| `/admin/applications` | Filter, review, act in bulk and inspect status history |
| `/admin/interviews` | Schedule, reschedule, cancel, complete and record feedback |

Append `/[id]` for record details. Audit events open in a read-only dialog.
Companies, openings and interviews accept
`/new` for creation. Replace `/admin` with `/admin-preview` for local previews.

Keep route entries in `src/app/(admin)/admin` thin. Implement screens in
`src/features/admin`, add navigation in `workspace.jsx` and register preview
screens in `src/app/admin-preview/[[...path]]/page.jsx`. Use the existing JSX
convention. The workspace owns the sample dataset and storage errors.
`records.jsx` handles common forms, details and confirmation actions.

Shared controls live in `src/components/shared/recruitment-ui.jsx`. Use
`Action` for buttons, `Field` for inputs, text areas and selects, `Dialog`
for modal actions, `Badge` for status and `DataTable` for local pagination.
Import them from student screens without importing the admin workspace.

## Access and API dependencies

Normal routes use the existing Clerk setup. Set the team's development
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and server-only `CLERK_SECRET_KEY`
in the ignored `.env.local`. The regular `npm run dev` predev step also
reads `DATABASE_URL` from the environment or `.env`.

Use **Preview role** in development to switch between staff roles within a
tab. The protected workspace uses the role resolved for the signed-in account.

| Role | Sample access |
| --- | --- |
| HR | Read student profiles and openings, review applications and manage interviews |
| ADMIN | HR actions plus student corrections, audit review, companies, opening edits and publication, final selection and internal feedback |
| SUPER_ADMIN | ADMIN actions plus archiving |

Switching roles clears open forms. Authorization is enforced by the API.
The Companies section remains manager-only. HR can use company filters.

Use `requestJson` from `src/lib/api-client.js` for same-origin API requests.
It prefixes paths with `/api/`, includes session cookies and exposes HTTP
failures through `ApiError.status` and `ApiError.fields`. For example,
`requestJson("auth/me")` reads the current user. The student list adapter in
`admin-api-service.js` maps `data.students` and `data.pagination` into one page.

The local adapter in `sample-service.js` loads sample records, prepares
display fields and applies record changes or batch reviews. Keep storage in
this adapter. `use-workspace-data.js` manages loading, saving and retry state.

For integration, `requestPage(path, {page, pageSize, filters}, signal)` expects
a one-based page with `items`, `total`, `page` and `pageSize`. Pass that result
as `page` with `onPageChange` to `DataTable` to avoid slicing a page twice.
`sendJson(path, method, fields, signal)` supports JSON writes. Network failures use status 0.
Cancelled requests propagate the original abort error. A valid Retry-After
header on a 429 response sets `ApiError.retryAt` for timed retries.

The dashboard uses the API’s UTC volume buckets. Opening deadlines are
inclusive IST dates. Interview start and end fields use IST even on devices
in another time zone. The interview API receives ISO instants.

Live staff records, signed résumé URLs and internal feedback stay out of
preview storage. The audit viewer shows only permitted changes. Staff
notification management still needs a team decision.

### Proposed admin sorting API

The current admin list APIs use fixed ordering. Live paginated lists keep
that order until the API advertises support. The frontend never downloads
extra pages to sort them or reorders a partial response.

- Return `sortableFields` on each page in `data` (in `data.pagination` for
  Students). Include only keys permitted for the current role and resource.
  The frontend recognizes the field names in
  [table-columns.js](../src/features/admin/table-columns.js). For example,
  an opening list could return `"sortableFields": ["title", "deadline"]`.
- A header sends `sortBy=deadline&sortDirection=asc` or `desc` alongside
  the existing filters and page parameters. Clearing sort omits both keys.
- Validate the field and direction on the server. Filter first, sort all
  matches with missing values last and ID ascending for ties, then paginate.
  Test equal values over three pages with authorized accounts before release.
