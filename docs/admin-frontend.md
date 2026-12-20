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

The provisional staff values in Clerk public metadata are `HR`, `ADMIN`
and `SUPER_ADMIN`. Only Student and Startup are self-selectable during
signup. Use **Preview role** in development to switch roles within a tab.
The provisional navigation and actions are as follows.

| Role | Sample access |
| --- | --- |
| HR | Read student profiles and openings, review applications and manage interviews |
| ADMIN | HR actions plus student corrections, audit review, companies, opening edits and publication, final selection and internal feedback |
| SUPER_ADMIN | ADMIN actions plus archiving |

Switching roles clears open forms. The protected layout takes its role from
Clerk. The backend must check every request and omit restricted fields. Confirm the access matrix with the auth team before integration.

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
`sendJson(path, method, fields, signal)` supports JSON writes. Adapt these
provisional shapes to the agreed endpoints. Network errors use status 0
and cancelled requests propagate the original abort error.

- Replace sample reads and writes with authorized queries and mutations.
  Keep real student data and internal feedback out of session storage.
- Request dashboard counts, activity, paginated filters, eligibility reasons,
  authorized resume URLs and application history from the server.
- Render server-provided actions and validation errors. Map every bulk result
  by application ID. The sample transitions in `sample-review.js` and
  `sample-service.js` illustrate UI states only.
- Agree on interview time zones, feedback permissions and scheduling rules.
  The sample form uses browser-local time.
- Confirm audit log and notification scope before adding those routes.
