# Senior feedback work plan

**For review** · Proposed split between Yash and Samar · Based on local `dev` at `9df8d14`

This round covers the public home page and the student portal. Yash owns the public design and shared student navigation. Samar owns the student profile and the combined résumé and academics workflow. The estimates are relative effort for frontend work and integration. Backend contract changes are shared dependencies.

| Owner | Work | Relative effort |
| --- | --- | --- |
| Yash | Y1 Public home typography, hero background and scroll reveals | 5 |
| Yash | Y2 Student dashboard styling, collapsible sidebar, Home shortcut, notifications and logout | 5 |
| Yash | Y3 Openings status and application-action checks | 3 |
| **Yash total** | | **13** |
| Samar | S1 Student profile redesign, pop-out editor and new fields | 5 |
| Samar | S2 Combined résumé and academics page with a 1 MB file limit | 5 |
| Samar | S3 Editable extraction review and save flow | 3 |
| **Samar total** | | **13** |

## Yash

### Y1 · Public homepage typography and motion

- Improve the first screen of the public homepage with a consistent heading and body type scale, readable line lengths, and clear primary actions. Carry the typography into the opening sections. Check light and dark themes on desktop and mobile.
- Replace the current animated wave behind the hero with a calmer background animation. Keep the motion behind the content and preserve contrast. Provide a static fallback for reduced-motion settings and slower devices.
- Reveal sections as they enter the viewport using a short fade or small upward movement. Content should stay readable with reduced motion or if the animation fails. Reduce competing motion if the existing marquees distract from the reveal.

Start with the [public homepage](<../src/app/(public)/page.jsx>) and [global styles](../src/app/global.css).

### Y2 · Student dashboard and navigation

- Refresh the shared portal layout and student dashboard. Use clearer page titles, fewer repeated cards and more space for the actual records and next actions. Share typography, buttons, forms and spacing with Samar so the screens feel like one portal. Apply the common visual treatment to existing applications, interviews and notifications screens as needed.
- Add a **Home** shortcut to the public `/` page. Keep **Dashboard** pointing to `/student/dashboard` so the destinations are clear.
- Let students collapse and reopen the desktop sidebar. Keep the existing mobile drawer pattern and verify keyboard operation, Escape, focus return and active navigation.
- Remove **Notifications** from the sidebar. Keep the existing header bell, unread count and notifications page accessible.
- Replace the student header's Clerk account menu with a **Log out** action that uses Clerk sign-out and returns to sign-in. Keep this change scoped to the student portal.
- Point dashboard completion links and the sidebar entry to Samar's combined page after the route and readiness behavior are agreed. Keep existing deep links usable.

Start with the [student shell](../src/components/student/student-shell.jsx) and [student dashboard](../src/features/student/student-dashboard-view.jsx).

### Y3 · Status on student Openings

- Replace the visible Eligibility column and filter in the student openings list with a **Status** display. Agree on whether a status filter is useful given the records the API returns. Align the opening detail header with the list.
- Proposed display shows **Open** for an available opening and the existing application status, such as **Applied**, when the student has applied. Show **Closed** or **Unavailable** only where the API returns a visible record the student can see. The current openings list is limited to published openings with active companies and deadlines.
- Preserve server eligibility checks, application permissions and duplicate prevention. Show a short, actionable explanation when the backend prevents applying. Verify that the status updates after an application and remains correct after refresh.

Start with the [openings list](../src/features/student/student-portal.jsx), [opening detail](../src/features/student/student-opening-detail-view.jsx), and [openings service](../src/modules/openings/openings.service.js).

## Samar

### S1 · Student profile layout and pop-out editor

- Present saved details in grouped **Contact** and **Education** sections. Open a focused dialog or side panel to add or edit details, with an accessible full-width layout on small screens. Give clear save and cancel actions and retain entered values when a save fails.
- Add a secondary email field. Keep the primary sign-in email visible as account information. Confirm whether the second email is optional, whether it needs verification, and where it may be used.
- Add course information. Confirm whether **course** means the student's program or degree, or a list of individual courses, before mapping it to the backend.
- Add **Other / Miscellaneous** to the branch selector. Show a text field when selected and display the student's custom branch on their profile. Agree how it is recorded and how eligibility should handle it. Keep the official branch catalogue managed separately.

Start with the [student profile](../src/features/student/student-profile-view.jsx), [profile utilities](../src/features/student/profile-utils.js), and [student validation](../src/modules/students/students.validation.js).

### S2 · Combine academics and résumé

- Create one **Academics & Résumé** page with a file picker first, followed by an editable academic summary or form. Coordinate the page name, navigation and compatibility for existing `/student/academics` and `/student/resumes` links with Yash.
- Accept a PDF up to **1 MB** for this flow. Propose 1,048,576 bytes to match the repository's current size convention. Give a clear rejection for oversized or invalid files. The current résumé validator allows 5 MB. Agree on the shared limit and apply it at the browser and receiving API boundaries for any upload path covered by the new requirement.
- Show **Add résumé** on first use and **Update résumé** for replacing it later. Keep the combined student page focused on the current academic details and a single update action.

Start with the [academics view](../src/features/student/student-academics-view.jsx), [résumé view](../src/features/student/student-resumes-view.jsx), and [résumé validator](../src/modules/resumes/resumes.validation.js).

### S3 · Review extracted fields and save

- Extract available academic details into an editable draft. Show which values came from the PDF and leave uncertain or missing values for manual entry. Let students review and correct the result before saving. Imported fields keep the same verification rules as manually entered fields.
- Support manual entry when extraction fails, yields incomplete results, or encounters a scanned PDF. Keep existing saved details safe if the student cancels or tries another file.
- For the requested temporary import, save only the confirmed fields and discard the PDF and raw extracted text. Avoid logging either. Agree with the backend owner whether extraction can run locally or needs a transient service. Reuse existing academic APIs where the approved fields already fit.

## Decisions for the team

| Decision | What to agree before integration |
| --- | --- |
| Résumé retention | Confirm whether the no-storage request applies to profile import only or also to submitted applications. The existing Apply flow requires a saved `resumeId`, past applications keep their submitted résumé, and the ranking service reads the stored PDF. Recommended starting point is temporary import for academics with a separate decision on application attachments. If the team chooses zero retention for every PDF, agree on replacement contracts for applying, staff review, historical records and ranking before changing storage. |
| Profile fields and branches | Agree on the secondary-email rules, meaning of course, and where free-text branches are stored. The current profile requires a catalogue branch UUID that is also used by opening eligibility. Decide how a custom branch is mapped or reviewed. |
| Opening status | Confirm the student-facing labels, whether applied status should show more detail, and whether the list should support filtering by status. Confirm the expected treatment of closed and expired openings. |

Relevant contracts are in the [application service](../src/modules/applications/applications.service.js), [ranking service](../src/modules/ranking/ranking.service.js), and [Prisma schema](../prisma/schema.prisma).

## Implementation order

1. **Agree on the scope.** Confirm the status labels, profile fields and résumé retention with the seniors and backend team. Pick the combined page route and shared visual defaults together.
2. **Work in parallel.** Yash starts the home page and student shell from Y1 and Y2. Samar designs the profile editor and the combined page from S1 and S2. Use fictional data for new fields and extraction while the contracts are being agreed.
3. **Connect the flows.** Yash finishes status display and points the student shell and dashboard to the combined route. Samar wires the confirmed profile fields, size limit, extraction and save flow.
4. **Review together.** Samar checks the home and navigation on mobile and desktop. Yash checks profile editing, résumé updates and the openings-to-application flow. Use separate implementation branches so the two sets of changes can be reviewed independently.

## Review checklist

- **Home** · Hero text stays legible over the new background. Scroll reveals work on desktop and mobile. Reduced motion keeps every section visible.
- **Navigation** · Home opens the public site. The sidebar collapses and reopens by mouse and keyboard. Notifications stay reachable from the bell. Log out ends the student session.
- **Profile** · Secondary email, course and a custom branch save and display correctly once supported. Cancel and failed saves preserve earlier details.
- **Academics & Résumé** · A valid PDF at the approved limit is accepted and a file one byte over is rejected. A partial or failed import can be completed manually. Updating requires review before saving, and the temporary import retains only approved fields.
- **Openings and applications** · Status reflects availability or the student's submitted application. Apply still follows backend rules. If application attachments are retained, an older application still points to the original résumé and ranking still works for an eligible test opening.
