# Q05 signed-in admin browser test cases

**Status** Prepared for staging. All cases are pending execution. This plan
covers Yash's admin dashboard and the student-facing checks needed to confirm
its changes. A03 staff notification management remains pending the V1 scope
decision. See [Frontend readiness and remaining work](../FRONTEND_PENDING_TASKS.md#5-shared-implementation-and-quality-tasks).

## Run the automated preview checks

Run these commands from the repository root. Install Chromium once after
installing project dependencies or updating Playwright. See the
[Playwright browser installation guide](https://playwright.dev/docs/browsers#install-browsers).

```sh
npm ci
npx playwright install chromium
npm run test:preview:admin
```

The runner starts and stops the local preview on port 3030. Close any
manually started preview on that port before running the suite. These tests
use fictional records from the preview and run without Clerk keys, a database
connection or staging credentials. Browser requests to APIs or external
hosts fail the tests.

The suite covers the correction and audit flows from Q05-03 and Q05-04
and HR read-only access from Q05-01 and Q05-03. Record preview results
separately from the full signed-in staging cases below.

## Staging setup

- Use the staging deployment of the branch and record its Git commit. Run
  these cases through the signed-in `/admin` and `/student` pages. The sample
  preview remains useful for UI checks while staging access is pending.
- Ask the staging owner to provision disposable HR, ADMIN, SUPER_ADMIN,
  Student A, Student B, and a disabled account. Keep each role in a separate
  browser profile or automation context. Use a logged-out window for the
  anonymous checks.
- Prepare a dataset with two branches and batches, one complete and one
  incomplete student, and two companies. Start with one active company and one
  inactive company. Give the active company a published opening with a future
  deadline and at least one application. Use fictional contact details and
  distinguishable internal notes so privacy checks have a known value.
- Give Student A a submitted application and a separate shortlisted
  application. Seed additional disposable applications in eligible,
  pending-eligibility, and terminal states for bulk review. Attach a
  non-sensitive, one-page PDF marked Q05 A to a submitted application. Prepare
  a second ready version marked Q05 B for the snapshot check.
- Seed at least 12 directory records with the same batch across page
  boundaries. Use four rows per page. For the large application filter check,
  prepare more than 100 applications with a known matching record beyond the
  first 100 in the default order.
- Prefix fixture labels with the run ID, such as Q05-01. Use fresh records
  for independent write scenarios, or restore the disposable dataset between
  runs. Record the dashboard baseline and the expected audit and application
  history before making changes. Use the staging owner's cleanup process at
  the end of the run.

Run the access cases first. For an end-to-end smoke pass, follow a test opening
from publication to application review and interview scheduling, then check
what Student A sees in their separate session.

## Access and student records

| Case | Steps | Expected result |
| --- | --- | --- |
| **Q05-01 · Sign-in and role access** | Open /admin/dashboard while logged out, then sign in separately as Student B, HR, ADMIN and SUPER_ADMIN. Open Dashboard, Students, Openings, Applications and Interviews as each staff role. Open the Companies and Audit log URLs as HR and as both managers. Try the admin dashboard with the disabled account. | Logged-out, student and disabled sessions cannot view staff records. All three staff roles can use the common sections. HR can use company selectors, and the Companies and Audit log pages are restricted. ADMIN and SUPER_ADMIN can open both. |
| **Q05-02 · Sign-out and session expiry** | Open a populated admin page and an audit detail as ADMIN. Sign out in a second tab, return to the first and refresh or go Back. Sign in as HR in that browser. Repeat with a staging session revoked by the staging owner while the page is open. | The browser requires a valid session or shows a clear access message. Manager-only details disappear after the session check and stay unavailable to HR. Opening protected links again does not reveal previous account data. |
| **Q05-03 · Student directory and correction** | As HR, search by name and enrollment number. Apply branch, batch and completion filters, go to page two, open a matching student and return. As ADMIN, edit the semester. Try saving with no change, then with an invalid reason, then submit one valid change with a reason. Reload the detail. Open the profile as SUPER_ADMIN and HR. | Search and filters return the expected fixtures. Returning preserves the page and applied filters. HR sees profile, academic and résumé metadata with read-only controls. Invalid submissions preserve input and make no change. The valid correction shows a before/after comparison, persists after reload and appears to the other roles on the same profile. |
| **Q05-04 · Audit evidence** | As ADMIN, open the student's Audit log link. Find the correction using the entity, actor, action and IST date filters. Open the entry, reveal the reason, close it and check the page position. Enter a reversed date range. As SUPER_ADMIN, repeat the lookup. | The matching entry identifies the actor, time and profile, and shows the changed semester and reason. Details remain read-only and redact private fields. Closing the entry preserves the page. The reversed range is rejected with a field message. No new audit entry is produced by an invalid correction in Q05-03. |

## Recruitment workflows

| Case | Steps | Expected result |
| --- | --- | --- |
| **Q05-05 · Companies and dashboard** | As ADMIN, record the dashboard baseline. Create a disposable company and edit its details. Deactivate the fixture company with the published opening, confirm the impact, and check its linked openings and applications. Refresh the dashboard, then reactivate and refresh again. Compare dashboard totals and UTC volume buckets with the fixture baseline and the mutations. Check an HR company selector. | Saved company details persist. Deactivation removes the affected opening from the live count and blocks publication for that company. Linked openings and prior application history stay available. Reactivation restores eligible live openings. Dashboard totals reflect the fixture changes. HR can select companies without seeing internal notes or private contact fields. |
| **Q05-06 · Opening lifecycle** | As ADMIN, create a draft with a future IST deadline and eligible branch and batch. Publish, pause, resume and close it. Refresh each time and check Student A's openings view. Try publishing a separate draft with an inactive company or an expired deadline. Check HR and ADMIN controls, then archive the closed opening as SUPER_ADMIN. While a second manager has an active opening detail open, close it and have the second manager attempt an action that was allowed before closure. | Current status and available actions match after each transition. Students can apply only while the opening is published, in date, and accepts their application. Invalid publication shows an actionable error. HR has read access, and only SUPER_ADMIN can archive. A stale action is rejected and the UI refreshes the permitted actions. |
| **Q05-07 · Opening filters and submission snapshot** | Filter openings by company, employment type and work mode. Change filters on a later page. Edit an opening with an existing application. Set maximum backlogs to 0, change one other criterion and clear an optional field supported by the form. Review and confirm the eligibility changes. Reload the opening and the earlier application. Change Student A's default résumé from Q05 A to Q05 B on a staging build with that student flow available. | Filters combine correctly and changing them returns to page one. Zero and the cleared value persist. Untouched fields remain the same. The confirmation identifies the changed rules and affected application count. The previous application keeps its original academic and eligibility snapshot and its submitted Q05 A PDF. |
| **Q05-08 · Application review and decisions** | As HR, filter by opening, branch, batch, status, eligibility and submission range, including a known record beyond the first 100. On fresh, eligible records, run a single Verify, then Shortlist, Hold or Reject as permitted by their current states. As ADMIN, exercise a final decision on an allowed fixture and an eligibility override with a reason on a separate fixture. Open history and reload. Check the same actions under HR. | Filters cover all matching records. Successful status changes persist with the correct history. Eligibility and recruitment status remain distinct. HR can perform regular review actions. Final decisions and eligibility overrides are limited to managers. Override reasons and internal remarks are visible only to the intended staff roles. |
| **Q05-09 · Mixed bulk review** | Select eligible, pending-eligibility and incompatible-status applications on one page and choose Verify. Read the confirmation. Check the per-row result, then use **Retry failed only** while the results are available. Open the updated records and reload to check history. On fresh selections, change the page and filter separately. Repeat for sort where supported. | The confirmation identifies eligible and incompatible rows. The result reports successes, rejections and skipped records individually. Retry includes only failed records and creates no second transition for a success. Changing the page, filter or sort clears the earlier selection. |
| **Q05-10 · Private résumé** | As authorized staff, open Student A's submitted application and download the Q05 A PDF. Keep the detail open until the staging link expires, then use **Renew résumé link** and download again. Repeat under an authorized role with an application that has no attached PDF. As Student B, check their own application and interview views for Student A's content. | The authorized download yields the exact submitted test PDF. An expired link is identified, renewal opens that same version, and an unattached application shows the appropriate empty state. Student B sees only their own records. Save the test file label and download outcome as evidence. |
| **Q05-11 · Interview scheduling and feedback** | As HR, find the shortlisted applicant, including a candidate on a later picker page. Schedule an online round at a future IST time, then reschedule it to an in-person venue. Check the list filters and reload. As ADMIN, record valid feedback with a rating of 0. Check the feedback as SUPER_ADMIN and HR. Use a separate active round for cancellation. Repeat the time check from a browser configured outside India. | Correct applicant, time, round and venue persist. Staff and student views show the same instant, including the correct date near midnight IST. Switching modes removes the old link or venue. Cancelled rounds offer no join action. ADMIN and SUPER_ADMIN can review the private feedback, including the zero rating. HR and student views keep that feedback private. |
| **Q05-12 · Student visibility** | In Student A's separate session, open /student/openings, /student/applications and /student/interviews. Check the opening state from Q05-06, the published status change from Q05-08, and the scheduling, rescheduling and cancellation from Q05-11. Refresh after each staff change and repeat in Student B's session. | Student A sees the permitted changes to their application and interview, including date, mode, venue or link and instructions. Internal remarks, feedback and audit reasons remain private. Student B sees only their own results. Record admin and student results separately if a student route or fixture is still pending. |

## Sorting, accessibility and recovery

| Case | Steps | Expected result |
| --- | --- | --- |
| **Q05-13 · Server-side sorting** | On a build with the sorting API, open Students with four rows per page. Sort by Batch and record fixture aliases across three pages. Repeat descending and clear the sort. Return from student detail to the sorted list. Repeat on each other admin list that advertises sorting support. | The complete filtered result is ordered before pagination. Ties use ascending record IDs in both directions, and no row is repeated or skipped. Changing or clearing sort returns to page one. Student detail keeps the sort on return. A list without API support keeps its server order. Mark the enhanced sort check **Blocked** for any list still waiting for that support. |
| **Q05-14 · Keyboard and small screens** | On desktop and at 320 CSS px, use Tab, Enter, Space and Escape through navigation, a filter, a confirmation, a sort button where available and an audit inspection. Repeat a form submission with an invalid value. Test at 200% zoom and check labels and announcements with a screen reader. | Focus is visible, moves to the first invalid field and returns to the trigger after closing a dialog. Sort direction and errors are announced. The drawer can be opened and closed by keyboard. Wide tables scroll within their own region and primary actions remain reachable. |
| **Q05-15 · Errors and stale responses** | Enter an invalid semester range for an opening and invalid dates or an invalid online URL for an interview. Change filters twice while the first request is delayed. Using controlled test responses, run a field validation failure, a lost connection during a save, a read throttled with Retry-After, and a temporary service failure. Recover the connection and check the record before retrying an uncertain write. | Field errors retain user input. A slower obsolete response cannot replace current results. Genuine empty lists differ from failures. Repeated submissions are prevented while saving. The throttled read can be retried after the advertised wait. A service failure offers useful recovery without exposing internal details or duplicating a write. |

## Run evidence

Use **Pass**, **Fail**, **Blocked** or **Not run** per case. Record any
dependency and the exact point reached. For instance, a placeholder student
detail route can block detail verification while the student list and the
admin workflow still have recorded results. The simulated preview and any
controlled error responses can support UI checks. Use real sessions and the
deployed API for the staging access and persistence results.

| Case | Build / date | Role / browser / viewport / time zone | Fixture alias | Actual result | Status | Evidence / ticket |
| --- | --- | --- | --- | --- | --- | --- |
| Q05-01 | — | — | — | — | Not run | — |

Use fixture aliases and redacted screenshots or status summaries. Keep
credentials, cookies, signed URLs, PDF contents and personal information out
of the run record. For repeatable browser automation, start with role
boundaries, correction and audit, bulk review, and interview visibility. Use
the same case IDs and resettable fixtures for each run.
