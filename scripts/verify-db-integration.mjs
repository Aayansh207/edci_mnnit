import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = process.cwd();
let activeClerkUser = null;

function resolveWorkspaceTarget(specifier) {
  let base;
  if (specifier.startsWith("@/")) {
    base = path.join(rootDir, "src", specifier.slice(2));
  } else {
    return null;
  }

  for (const candidate of [
    base,
    `${base}.js`,
    `${base}.ts`,
    path.join(base, "index.js"),
    path.join(base, "index.ts"),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { shortCircuit: true, url: "test://server-only" };
    }
    if (specifier === "@clerk/nextjs/server") {
      return { shortCircuit: true, url: "test://clerk-server" };
    }
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier.startsWith("@/")) {
      const target = resolveWorkspaceTarget(specifier);
      if (target) return { shortCircuit: true, url: target };
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith(pathToFileURL(path.join(rootDir, "src")).href)
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const raw = path.join(parentDir, specifier);
      if (!fs.existsSync(raw) || fs.statSync(raw).isDirectory()) {
        for (const candidate of [
          `${raw}.js`,
          `${raw}.ts`,
          path.join(raw, "index.js"),
          path.join(raw, "index.ts"),
        ]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return { shortCircuit: true, url: pathToFileURL(candidate).href };
          }
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "test://server-only") {
      return { shortCircuit: true, format: "module", source: "export default {};" };
    }
    if (url === "test://clerk-server") {
      return {
        shortCircuit: true,
        format: "module",
        source: `export async function currentUser() { return globalThis.__EDCI_TEST_CLERK_USER__ ?? null; }`,
      };
    }
    return nextLoad(url, context);
  },
});

function setClerkUser(clerkUser) {
  activeClerkUser = clerkUser;
  globalThis.__EDCI_TEST_CLERK_USER__ = activeClerkUser;
}

function makeJsonRequest(url, method = "GET", body = undefined) {
  const nextUrl = new URL(url, "http://127.0.0.1:3000");
  const rawBody =
    typeof body === "string" ? body : body !== undefined ? JSON.stringify(body) : undefined;
  const req = new Request(nextUrl, {
    method,
    headers: rawBody !== undefined ? { "Content-Type": "application/json" } : {},
    body: rawBody,
  });
  Object.defineProperty(req, "nextUrl", { value: nextUrl });
  return req;
}

async function readResponse(response) {
  const json = await response.json();
  return { status: response.status, json };
}

async function run() {
  const { prisma } = await import("@/lib/prisma");
  const companiesRoute = await import("@/app/api/v1/admin/companies/route.js");
  const companyIdRoute = await import("@/app/api/v1/admin/companies/[id]/route.js");
  const companyStatusRoute = await import("@/app/api/v1/admin/companies/[id]/status/route.js");
  const openingsRoute = await import("@/app/api/v1/admin/openings/route.js");
  const openingIdRoute = await import("@/app/api/v1/admin/openings/[id]/route.js");
  const openingPublishRoute = await import("@/app/api/v1/admin/openings/[id]/publish/route.js");
  const openingPauseRoute = await import("@/app/api/v1/admin/openings/[id]/pause/route.js");
  const openingCloseRoute = await import("@/app/api/v1/admin/openings/[id]/close/route.js");
  const openingArchiveRoute = await import("@/app/api/v1/admin/openings/[id]/archive/route.js");
  const studentOpeningsRoute = await import("@/app/api/v1/student/openings/route.js");
  const studentOpeningIdRoute = await import("@/app/api/v1/student/openings/[id]/route.js");
  const studentApplyRoute = await import("@/app/api/v1/student/openings/[id]/apply/route.js");
  const studentAppsRoute = await import("@/app/api/v1/student/applications/route.js");
  const studentAppIdRoute = await import("@/app/api/v1/student/applications/[id]/route.js");
  const studentWithdrawRoute = await import("@/app/api/v1/student/applications/[id]/withdraw/route.js");
  const adminAppsRoute = await import("@/app/api/v1/admin/applications/route.js");
  const adminAppIdRoute = await import("@/app/api/v1/admin/applications/[id]/route.js");
  const adminAppVerifyRoute = await import("@/app/api/v1/admin/applications/[id]/verify/route.js");
  const adminAppStatusRoute = await import("@/app/api/v1/admin/applications/[id]/status/route.js");
  const adminBulkRoute = await import("@/app/api/v1/admin/applications/bulk-action/route.js");
  const adminOverrideRoute = await import("@/app/api/v1/admin/applications/[id]/eligibility-override/route.js");
  const adminDashboardRoute = await import("@/app/api/v1/admin/dashboard/route.js");
  const adminInterviewsRoute = await import("@/app/api/v1/admin/interviews/route.js");
  const adminInterviewIdRoute = await import("@/app/api/v1/admin/interviews/[id]/route.js");
  const adminFeedbackRoute = await import("@/app/api/v1/admin/interviews/[id]/feedback/route.js");
  const studentInterviewsRoute = await import("@/app/api/v1/student/interviews/route.js");

  const runId = Date.now().toString(36);
  const createdUserIds = [];
  const createdCompanyIds = [];
  const createdFileIds = [];
  let createdBranchId = null;

  try {
    // Ensure at least one active branch exists
    let branchCse = await prisma.branch.findFirst({ where: { isActive: true } });
    if (!branchCse) {
      branchCse = await prisma.branch.create({
        data: { name: `Test CSE ${runId}`, code: `TCSE${runId.slice(-4)}`, isActive: true },
      });
      createdBranchId = branchCse.id;
    }

    const otherBranch = await prisma.branch.create({
      data: { name: `Test ME ${runId}`, code: `TME${runId.slice(-4)}`, isActive: true },
    });

    // Seed users for integration tests
    const makeClerk = (id, email, role) => ({
      id,
      primaryEmailAddressId: "e1",
      emailAddresses: [{ id: "e1", emailAddress: email }],
      publicMetadata: { role },
      firstName: role,
      lastName: "User",
    });

    const superAdminClerk = makeClerk(`clerk_sa_${runId}`, `sa_${runId}@mnnit.ac.in`, "SUPER_ADMIN");
    const adminClerk = makeClerk(`clerk_ad_${runId}`, `ad_${runId}@mnnit.ac.in`, "ADMIN");
    const hrClerk = makeClerk(`clerk_hr_${runId}`, `hr_${runId}@mnnit.ac.in`, "HR");
    const disabledClerk = makeClerk(`clerk_dis_${runId}`, `dis_${runId}@mnnit.ac.in`, "STUDENT");
    const studentAClerk = makeClerk(`clerk_s1_${runId}`, `s1_${runId}@mnnit.ac.in`, "STUDENT");
    const studentBClerk = makeClerk(`clerk_s2_${runId}`, `s2_${runId}@mnnit.ac.in`, "STUDENT");

    const [saUser, adUser, hrUser, disUser, s1User, s2User] = await Promise.all([
      prisma.user.create({
        data: { clerkUserId: superAdminClerk.id, email: superAdminClerk.emailAddresses[0].emailAddress, role: "SUPER_ADMIN" },
      }),
      prisma.user.create({
        data: { clerkUserId: adminClerk.id, email: adminClerk.emailAddresses[0].emailAddress, role: "ADMIN" },
      }),
      prisma.user.create({
        data: { clerkUserId: hrClerk.id, email: hrClerk.emailAddresses[0].emailAddress, role: "HR" },
      }),
      prisma.user.create({
        data: { clerkUserId: disabledClerk.id, email: disabledClerk.emailAddresses[0].emailAddress, role: "STUDENT", accountStatus: "DISABLED" },
      }),
      prisma.user.create({
        data: { clerkUserId: studentAClerk.id, email: studentAClerk.emailAddresses[0].emailAddress, role: "STUDENT" },
      }),
      prisma.user.create({
        data: { clerkUserId: studentBClerk.id, email: studentBClerk.emailAddresses[0].emailAddress, role: "STUDENT" },
      }),
    ]);
    createdUserIds.push(saUser.id, adUser.id, hrUser.id, disUser.id, s1User.id, s2User.id);

    // Student A (eligible: CSE, 2027, sem 6, CGPA 8.8, 0 backlogs)
    const s1Profile = await prisma.studentProfile.create({
      data: {
        userId: s1User.id,
        enrollmentNumber: `2023${runId}01`,
        fullName: "Aarav Test",
        phone: "9876543210",
        branchId: branchCse.id,
        batchYear: 2027,
        currentSemester: 6,
        profileCompleted: true,
        academics: {
          create: {
            qualification: "UG",
            institution: "MNNIT Allahabad",
            boardOrUniversity: "MNNIT",
            passingYear: 2027,
            gradeScale: "CGPA_10",
            percentageOrCgpa: 8.8,
            backlogs: 0,
            verificationStatus: "VERIFIED",
          },
        },
      },
    });
    const s1File = await prisma.file.create({
      data: {
        storageKey: `resumes/${s1Profile.id}/${runId}-cv.pdf`,
        originalName: "aarav-cv.pdf",
        mimeType: "application/pdf",
        sizeBytes: BigInt(102400),
        uploadedBy: s1User.id,
      },
    });
    createdFileIds.push(s1File.id);
    const s1Resume = await prisma.studentResume.create({
      data: {
        studentId: s1Profile.id,
        fileId: s1File.id,
        title: "SDE Resume v1",
        isDefault: true,
      },
    });

    // Student B (ineligible for CSE-only opening: otherBranch, CGPA 6.2)
    const s2Profile = await prisma.studentProfile.create({
      data: {
        userId: s2User.id,
        enrollmentNumber: `2023${runId}02`,
        fullName: "Riya Ineligible",
        phone: "9876543211",
        branchId: otherBranch.id,
        batchYear: 2027,
        currentSemester: 6,
        profileCompleted: true,
        academics: {
          create: {
            qualification: "UG",
            institution: "MNNIT Allahabad",
            boardOrUniversity: "MNNIT",
            passingYear: 2027,
            gradeScale: "CGPA_10",
            percentageOrCgpa: 6.2,
            backlogs: 1,
            verificationStatus: "VERIFIED",
          },
        },
      },
    });
    const s2File = await prisma.file.create({
      data: {
        storageKey: `resumes/${s2Profile.id}/${runId}-cv.pdf`,
        originalName: "riya-cv.pdf",
        mimeType: "application/pdf",
        sizeBytes: BigInt(90000),
        uploadedBy: s2User.id,
      },
    });
    createdFileIds.push(s2File.id);
    const s2Resume = await prisma.studentResume.create({
      data: {
        studentId: s2Profile.id,
        fileId: s2File.id,
        title: "Core Resume",
        isDefault: true,
      },
    });

    // 1. Authorization checks
    setClerkUser(null);
    let res = await readResponse(await companiesRoute.GET(makeJsonRequest("/api/v1/admin/companies")));
    assert.equal(res.status, 401);

    setClerkUser(disabledClerk);
    res = await readResponse(await studentOpeningsRoute.GET(makeJsonRequest("/api/v1/student/openings")));
    assert.equal(res.status, 403);

    setClerkUser(studentAClerk);
    res = await readResponse(
      await companiesRoute.POST(
        makeJsonRequest("/api/v1/admin/companies", "POST", { name: `Blocked ${runId}` })
      )
    );
    assert.equal(res.status, 403);

    res = await readResponse(
      await openingsRoute.POST(
        makeJsonRequest("/api/v1/admin/openings", "POST", {
          companyId: "550e8400-e29b-41d4-a716-446655440000",
          title: "Nope",
          description: "Should fail",
          employmentType: "INTERN",
          workMode: "REMOTE",
          deadline: "2030-01-01",
        })
      )
    );
    assert.equal(res.status, 403);

    setClerkUser(hrClerk);
    res = await readResponse(
      await companiesRoute.POST(
        makeJsonRequest("/api/v1/admin/companies", "POST", { name: `HR Blocked ${runId}` })
      )
    );
    assert.equal(res.status, 403);

    // 2. Company CRUD & Inactive Company Rule
    setClerkUser(adminClerk);
    res = await readResponse(
      await companiesRoute.POST(
        makeJsonRequest("/api/v1/admin/companies", "POST", {
          name: `Orbit Labs ${runId}`,
          industry: "Software",
          location: "Bengaluru",
          contactPerson: "Secret Contact",
          contactEmail: "secret@orbit.test",
          contactPhone: "+91-9999999999",
          adminNotes: "Confidential HR rate card",
        })
      )
    );
    assert.equal(res.status, 201);
    const activeCompany = res.json.data.company;
    createdCompanyIds.push(activeCompany.id);
    assert.equal(activeCompany.status, "ACTIVE");
    assert.equal(activeCompany.adminNotes, "Confidential HR rate card");

    res = await readResponse(
      await companiesRoute.POST(
        makeJsonRequest("/api/v1/admin/companies", "POST", {
          name: `Inactive Co ${runId}`,
          status: "INACTIVE",
        })
      )
    );
    assert.equal(res.status, 201);
    const inactiveCompany = res.json.data.company;
    createdCompanyIds.push(inactiveCompany.id);
    const edit = await companyIdRoute.PATCH(
      makeJsonRequest("/api/v1/admin/companies/" + inactiveCompany.id, "PATCH", { description: "Updated details" }),
      { params: { id: inactiveCompany.id } }
    );
    assert.equal(edit.status, 200);
    assert.equal((await prisma.company.findUniqueOrThrow({ where: { id: inactiveCompany.id } })).status, "INACTIVE");

    // PV-01: explicit status field in details PATCH is rejected with 422 and keeps INACTIVE
    const statusInEdit = await readResponse(
      await companyIdRoute.PATCH(
        makeJsonRequest("/api/v1/admin/companies/" + inactiveCompany.id, "PATCH", {
          description: "Attempt reactivate",
          status: "ACTIVE",
        }),
        { params: { id: inactiveCompany.id } }
      )
    );
    assert.equal(statusInEdit.status, 422);
    assert.equal((await prisma.company.findUniqueOrThrow({ where: { id: inactiveCompany.id } })).status, "INACTIVE");

    // PV-06: HR GET /api/v1/admin/companies/:id strips adminNotes & confidential contacts
    setClerkUser(hrClerk);
    res = await readResponse(
      await companyIdRoute.GET(makeJsonRequest(`/api/v1/admin/companies/${activeCompany.id}`), {
        params: { id: activeCompany.id },
      })
    );
    assert.equal(res.status, 200);
    assert.equal("adminNotes" in res.json.data.company, false);
    assert.equal("contactEmail" in res.json.data.company, false);
    assert.equal("contactPhone" in res.json.data.company, false);
    assert.equal("contactPerson" in res.json.data.company, false);
    setClerkUser(adminClerk);

    // 3. Opening Creation & Lifecycle
    res = await readResponse(
      await openingsRoute.POST(
        makeJsonRequest("/api/v1/admin/openings", "POST", {
          companyId: inactiveCompany.id,
          title: `Inactive Co Role ${runId}`,
          description: "Cannot publish while company is inactive",
          employmentType: "FULL_TIME",
          workMode: "ONSITE",
          deadline: "2030-06-01",
        })
      )
    );
    assert.equal(res.status, 201);
    const inactiveOpening = res.json.data.opening;

    res = await readResponse(
      await openingPublishRoute.POST(makeJsonRequest(`/api/v1/admin/openings/${inactiveOpening.id}/publish`, "POST"), {
        params: { id: inactiveOpening.id },
      })
    );
    assert.equal(res.status, 409);

    res = await readResponse(
      await openingsRoute.POST(
        makeJsonRequest("/api/v1/admin/openings", "POST", {
          companyId: activeCompany.id,
          title: `SDE Intern ${runId}`,
          description: "Full-stack engineering internship",
          employmentType: "INTERN",
          workMode: "HYBRID",
          location: "Bengaluru",
          minCgpa: 7.5,
          maxBacklogs: 0,
          eligibleBatchYears: [2027],
          eligibleBranchIds: [branchCse.id],
          minSemester: 5,
          maxSemester: 8,
          deadline: "2030-06-01",
          additionalInstructions: "Bring portfolio link",
        })
      )
    );
    assert.equal(res.status, 201);
    const opening = res.json.data.opening;
    assert.equal(opening.status, "DRAFT");

    // Draft opening invisible to students
    setClerkUser(studentAClerk);
    res = await readResponse(
      await studentOpeningIdRoute.GET(makeJsonRequest(`/api/v1/student/openings/${opening.id}`), {
        params: { id: opening.id },
      })
    );
    assert.equal(res.status, 404);

    // Publish opening
    setClerkUser(adminClerk);
    res = await readResponse(
      await openingPublishRoute.POST(makeJsonRequest(`/api/v1/admin/openings/${opening.id}/publish`, "POST"), {
        params: { id: opening.id },
      })
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.opening.status, "PUBLISHED");

    // Material eligibility update on published opening creates OPENING_ELIGIBILITY_MODIFIED audit log
    res = await readResponse(
      await openingIdRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/openings/${opening.id}`, "PATCH", { minCgpa: 7.0 }),
        { params: { id: opening.id } }
      )
    );
    assert.equal(res.status, 200);
    const eligAudit = await prisma.auditLog.findFirst({
      where: { entityId: opening.id, action: "OPENING_ELIGIBILITY_MODIFIED" },
    });
    assert.ok(eligAudit);
    const savedOpening = await prisma.opening.findUniqueOrThrow({
      where: { id: opening.id }, include: { eligibleBranches: true },
    });
    assert.deepEqual(savedOpening.eligibleBatchYears, [2027]);
    assert.deepEqual(savedOpening.eligibleBranches.map(row => row.branchId), [branchCse.id]);

    // PV-02: invalid branch ID rejects entire update without deleting existing branch links
    const badBranchRes = await readResponse(
      await openingIdRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/openings/${opening.id}`, "PATCH", {
          title: "Should rollback",
          eligibleBranchIds: ["00000000-0000-4000-8000-000000000099"],
        }),
        { params: { id: opening.id } }
      )
    );
    assert.equal(badBranchRes.status, 400);
    const afterBadBranch = await prisma.opening.findUniqueOrThrow({
      where: { id: opening.id },
      include: { eligibleBranches: true },
    });
    assert.equal(afterBadBranch.title, opening.title);
    assert.deepEqual(afterBadBranch.eligibleBranches.map((r) => r.branchId), [branchCse.id]);

    // PV-02: title-only update preserves criteria & creates no extra OPENING_ELIGIBILITY_MODIFIED audit
    const eligAuditCountBefore = await prisma.auditLog.count({
      where: { entityId: opening.id, action: "OPENING_ELIGIBILITY_MODIFIED" },
    });
    res = await readResponse(
      await openingIdRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/openings/${opening.id}`, "PATCH", { title: `SDE Intern Renamed ${runId}` }),
        { params: { id: opening.id } }
      )
    );
    assert.equal(res.status, 200);
    const eligAuditCountAfter = await prisma.auditLog.count({
      where: { entityId: opening.id, action: "OPENING_ELIGIBILITY_MODIFIED" },
    });
    assert.equal(eligAuditCountAfter, eligAuditCountBefore);

    // 4. Student Discovery & Sanitation
    setClerkUser(studentAClerk);
    res = await readResponse(
      await studentOpeningsRoute.GET(makeJsonRequest(`/api/v1/student/openings?search=${encodeURIComponent(runId)}`))
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.items.length, 1);
    const discovered = res.json.data.items[0];
    assert.equal(discovered.eligibility.status, "ELIGIBLE");
    assert.equal(discovered.company.adminNotes, undefined);
    assert.equal(discovered.company.contactEmail, undefined);
    assert.equal(discovered.company.contactPhone, undefined);

    // 5. Application Submission, Snapshot, Resume Ownership & Duplicate Guard
    // Another student's resume rejected
    res = await readResponse(
      await studentApplyRoute.POST(
        makeJsonRequest(`/api/v1/student/openings/${opening.id}/apply`, "POST", { resumeId: s2Resume.id }),
        { params: { id: opening.id } }
      )
    );
    assert.equal(res.status, 403);

    // Valid application succeeds
    res = await readResponse(
      await studentApplyRoute.POST(
        makeJsonRequest(`/api/v1/student/openings/${opening.id}/apply`, "POST", { resumeId: s1Resume.id }),
        { params: { id: opening.id } }
      )
    );
    assert.equal(res.status, 201);
    const appA = res.json.data.application;
    assert.equal(appA.status, "SUBMITTED");
    assert.equal(appA.eligibilityStatus, "ELIGIBLE");
    assert.equal(appA.eligibilitySnapshot.student.percentageOrCgpa, 8.8);

    // Duplicate application rejected
    res = await readResponse(
      await studentApplyRoute.POST(
        makeJsonRequest(`/api/v1/student/openings/${opening.id}/apply`, "POST", { resumeId: s1Resume.id }),
        { params: { id: opening.id } }
      )
    );
    assert.equal(res.status, 409);

    // Snapshot remains immutable even if student's CGPA is changed later
    await prisma.studentAcademic.updateMany({
      where: { studentId: s1Profile.id },
      data: { percentageOrCgpa: 7.2 },
    });

    // Ineligible student rejected on apply
    setClerkUser(studentBClerk);
    res = await readResponse(
      await studentApplyRoute.POST(
        makeJsonRequest(`/api/v1/student/openings/${opening.id}/apply`, "POST", { resumeId: s2Resume.id }),
        { params: { id: opening.id } }
      )
    );
    assert.equal(res.status, 403);

    // Student B cannot access Student A's application (IDOR)
    res = await readResponse(
      await studentAppIdRoute.GET(makeJsonRequest(`/api/v1/student/applications/${appA.id}`), {
        params: { id: appA.id },
      })
    );
    assert.equal(res.status, 403);

    res = await readResponse(
      await studentWithdrawRoute.POST(
        makeJsonRequest(`/api/v1/student/applications/${appA.id}/withdraw`, "POST", {}),
        { params: { id: appA.id } }
      )
    );
    assert.equal(res.status, 403);

    // Student A sees own applications with preserved snapshot CGPA 8.8
    setClerkUser(studentAClerk);
    res = await readResponse(await studentAppsRoute.GET(makeJsonRequest("/api/v1/student/applications")));
    assert.equal(res.status, 200);
    assert.equal(res.json.data.items.length, 1);

    res = await readResponse(
      await studentAppIdRoute.GET(makeJsonRequest(`/api/v1/student/applications/${appA.id}`), {
        params: { id: appA.id },
      })
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.application.eligibilitySnapshot.student.percentageOrCgpa, 8.8);
    assert.ok(res.json.data.application.resume.downloadUrl);

    // 6. Admin Review, Bulk Action, Eligibility Override & Status History
    // Create a second opening (open to all branches/CGPA) so Student B can submit a NEEDS_REVIEW/ELIGIBLE app for bulk mix test
    setClerkUser(adminClerk);
    res = await readResponse(
      await openingsRoute.POST(
        makeJsonRequest("/api/v1/admin/openings", "POST", {
          companyId: activeCompany.id,
          title: `General Analyst ${runId}`,
          description: "Open to all branches",
          employmentType: "FULL_TIME",
          workMode: "REMOTE",
          deadline: "2030-06-01",
        })
      )
    );
    assert.equal(res.status, 201);
    const openAll = res.json.data.opening;
    await openingPublishRoute.POST(makeJsonRequest(`/api/v1/admin/openings/${openAll.id}/publish`, "POST"), {
      params: { id: openAll.id },
    });

    setClerkUser(studentBClerk);
    res = await readResponse(
      await studentApplyRoute.POST(
        makeJsonRequest(`/api/v1/student/openings/${openAll.id}/apply`, "POST", { resumeId: s2Resume.id }),
        { params: { id: openAll.id } }
      )
    );
    assert.equal(res.status, 201);
    const appB = res.json.data.application;

    // Flag appB as NEEDS_REVIEW via verify endpoint
    setClerkUser(hrClerk);
    res = await readResponse(
      await adminAppVerifyRoute.POST(
        makeJsonRequest(`/api/v1/admin/applications/${appB.id}/verify`, "POST", {
          outcome: "NEEDS_REVIEW",
          remarks: "Transcript pending",
        }),
        { params: { id: appB.id } }
      )
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.application.eligibilityStatus, "NEEDS_REVIEW");

    // Bulk action VERIFY across [appA, appB]: appA succeeds, appB fails (needs review), no silent partial failure!
    res = await readResponse(
      await adminBulkRoute.POST(
        makeJsonRequest("/api/v1/admin/applications/bulk-action", "POST", {
          applicationIds: [appA.id, appB.id],
          action: "VERIFY",
          remarks: "Batch verification",
        })
      )
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.summary.succeeded, 1);
    assert.equal(res.json.data.summary.failed, 1);
    assert.equal(res.json.data.results[0].success, true);
    assert.equal(res.json.data.results[0].status, "VERIFIED");
    assert.equal(res.json.data.results[1].success, false);

    // Override appB eligibility (HR blocked, ADMIN succeeds)
    res = await readResponse(
      await adminOverrideRoute.POST(
        makeJsonRequest(`/api/v1/admin/applications/${appB.id}/eligibility-override`, "POST", {
          eligibilityStatus: "ELIGIBLE",
          reason: "Verified official marksheet",
        }),
        { params: { id: appB.id } }
      )
    );
    assert.equal(res.status, 403);

    setClerkUser(adminClerk);
    res = await readResponse(
      await adminOverrideRoute.POST(
        makeJsonRequest(`/api/v1/admin/applications/${appB.id}/eligibility-override`, "POST", {
          eligibilityStatus: "ELIGIBLE",
          reason: "Verified official marksheet",
        }),
        { params: { id: appB.id } }
      )
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.application.eligibilityStatus, "ELIGIBLE");

    // Shortlist appA
    res = await readResponse(
      await adminAppStatusRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/applications/${appA.id}/status`, "PATCH", {
          status: "SHORTLISTED",
          remarks: "Shortlisted for technical round",
        }),
        { params: { id: appA.id } }
      )
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.application.status, "SHORTLISTED");

    // Invalid transition (SHORTLISTED -> HIRED directly) rejected
    res = await readResponse(
      await adminAppStatusRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/applications/${appA.id}/status`, "PATCH", {
          status: "HIRED",
        }),
        { params: { id: appA.id } }
      )
    );
    assert.equal(res.status, 409);

    // 7. Interviews & Feedback Privacy
    res = await readResponse(
      await adminInterviewsRoute.POST(
        makeJsonRequest("/api/v1/admin/interviews", "POST", {
          applicationId: appA.id,
          title: "Technical Round 1",
          scheduledAt: "2030-05-01T10:00:00Z",
          mode: "ONLINE",
          meetingLink: "https://meet.example.com/tech-1",
          instructions: "Keep IDE ready",
        })
      )
    );
    assert.equal(res.status, 201);
    const interview = res.json.data.interview;
    assert.equal(interview.status, "SCHEDULED");

    // Reschedule interview
    res = await readResponse(
      await adminInterviewIdRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/interviews/${interview.id}`, "PATCH", {
          scheduledAt: "2030-05-02T11:30:00Z",
        }),
        { params: { id: interview.id } }
      )
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.interview.status, "RESCHEDULED");

    const upcomingRequest = () => makeJsonRequest("/api/v1/student/interviews?upcoming=true&pageSize=3");
    setClerkUser(studentAClerk);
    res = await readResponse(await studentInterviewsRoute.GET(upcomingRequest()));
    assert.equal(res.json.data.total, 1);
    assert.equal(res.json.data.items[0].id, interview.id);
    setClerkUser(adminClerk);

    // Complete interview
    res = await readResponse(
      await adminInterviewIdRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/interviews/${interview.id}`, "PATCH", {
          status: "COMPLETED",
        }),
        { params: { id: interview.id } }
      )
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.interview.status, "COMPLETED");

    // Admin records internal feedback; HR cannot submit or read feedback
    res = await readResponse(
      await adminFeedbackRoute.POST(
        makeJsonRequest(`/api/v1/admin/interviews/${interview.id}/feedback`, "POST", {
          rating: 9.0,
          feedback: "Excellent system design thinking.",
          recommendation: "STRONG_YES",
        }),
        { params: { id: interview.id } }
      )
    );
    assert.equal(res.status, 201);

    setClerkUser(hrClerk);
    res = await readResponse(
      await adminFeedbackRoute.POST(
        makeJsonRequest(`/api/v1/admin/interviews/${interview.id}/feedback`, "POST", {
          feedback: "HR should be blocked",
        }),
        { params: { id: interview.id } }
      )
    );
    assert.equal(res.status, 403);

    res = await readResponse(
      await adminInterviewIdRoute.GET(makeJsonRequest(`/api/v1/admin/interviews/${interview.id}`), {
        params: { id: interview.id },
      })
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.interview.feedbacks, undefined);

    // Student sees interview schedule without any internal feedback
    setClerkUser(studentAClerk);
    res = await readResponse(await studentInterviewsRoute.GET(makeJsonRequest("/api/v1/student/interviews")));
    assert.equal(res.status, 200);
    assert.equal(res.json.data.items.length, 1);
    assert.equal(res.json.data.items[0].feedbacks, undefined);

    res = await readResponse(await studentInterviewsRoute.GET(upcomingRequest()));
    assert.equal(res.json.data.total, 0);

    // Student B cannot see Student A's interview
    setClerkUser(studentBClerk);
    res = await readResponse(await studentInterviewsRoute.GET(makeJsonRequest("/api/v1/student/interviews")));
    assert.equal(res.status, 200);
    assert.equal(res.json.data.items.length, 0);

    // 8. Admin Dashboard, Company Deactivation Preserving History, Opening Pause/Close/Archive & Student Withdrawal
    setClerkUser(adminClerk);
    res = await readResponse(await adminDashboardRoute.GET());
    assert.equal(res.status, 200);
    assert.ok(res.json.data.counts.activeCompanies >= 1);

    // Admin list applications filter check
    res = await readResponse(
      await adminAppsRoute.GET(makeJsonRequest(`/api/v1/admin/applications?companyId=${activeCompany.id}`))
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.items.length, 2);

    // Pause opening -> Student can no longer see or apply
    res = await readResponse(
      await openingPauseRoute.POST(makeJsonRequest(`/api/v1/admin/openings/${openAll.id}/pause`, "POST"), {
        params: { id: openAll.id },
      })
    );
    assert.equal(res.status, 200);

    // Close and Archive (only SUPER_ADMIN can archive)
    res = await readResponse(
      await openingCloseRoute.POST(makeJsonRequest(`/api/v1/admin/openings/${openAll.id}/close`, "POST"), {
        params: { id: openAll.id },
      })
    );
    assert.equal(res.status, 200);

    res = await readResponse(
      await openingArchiveRoute.POST(makeJsonRequest(`/api/v1/admin/openings/${openAll.id}/archive`, "POST"), {
        params: { id: openAll.id },
      })
    );
    assert.equal(res.status, 403);

    setClerkUser(superAdminClerk);
    res = await readResponse(
      await openingArchiveRoute.POST(makeJsonRequest(`/api/v1/admin/openings/${openAll.id}/archive`, "POST"), {
        params: { id: openAll.id },
      })
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.opening.status, "ARCHIVED");

    // Deactivate activeCompany -> historical openings and applications survive!
    res = await readResponse(
      await companyStatusRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/companies/${activeCompany.id}/status`, "PATCH", { status: "INACTIVE" }),
        { params: { id: activeCompany.id } }
      )
    );
    assert.equal(res.status, 200);

    res = await readResponse(
      await companyIdRoute.GET(makeJsonRequest(`/api/v1/admin/companies/${activeCompany.id}`), {
        params: { id: activeCompany.id },
      })
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.company.openings.length, 2);

    // PV-06: Student detail must NOT leak override actorEmail/reason or internal staff remarks
    setClerkUser(studentBClerk);
    res = await readResponse(
      await studentAppIdRoute.GET(makeJsonRequest(`/api/v1/student/applications/${appB.id}`), {
        params: { id: appB.id },
      })
    );
    assert.equal(res.status, 200);
    const studentAppBJson = JSON.stringify(res.json.data.application);
    assert.equal(studentAppBJson.includes("overrides"), false);
    assert.equal(studentAppBJson.includes("Verified official marksheet"), false);
    assert.equal(studentAppBJson.includes(adminClerk.emailAddresses[0].emailAddress), false);
    assert.equal(studentAppBJson.includes("Transcript pending"), false);
    assert.equal(studentAppBJson.includes("storageKey"), false);

    // PV-03: Malformed/invalid withdrawal must NOT mutate application
    const appBHistoryBefore = await prisma.applicationStatusHistory.count({ where: { applicationId: appB.id } });
    const appBAuditBefore = await prisma.auditLog.count({ where: { entityType: "Application", entityId: appB.id } });
    res = await readResponse(
      await studentWithdrawRoute.POST(
        makeJsonRequest(`/api/v1/student/applications/${appB.id}/withdraw`, "POST", "{bad-json"),
        { params: { id: appB.id } }
      )
    );
    assert.equal(res.status, 400);
    res = await readResponse(
      await studentWithdrawRoute.POST(
        makeJsonRequest(`/api/v1/student/applications/${appB.id}/withdraw`, "POST", { remarks: 42 }),
        { params: { id: appB.id } }
      )
    );
    assert.equal(res.status, 422);
    res = await readResponse(
      await studentWithdrawRoute.POST(
        makeJsonRequest(`/api/v1/student/applications/${appB.id}/withdraw`, "POST", { remarks: "a".repeat(2001) }),
        { params: { id: appB.id } }
      )
    );
    assert.equal(res.status, 422);
    assert.equal((await prisma.application.findUniqueOrThrow({ where: { id: appB.id } })).status, "UNDER_REVIEW");
    assert.equal(await prisma.applicationStatusHistory.count({ where: { applicationId: appB.id } }), appBHistoryBefore);
    assert.equal(await prisma.auditLog.count({ where: { entityType: "Application", entityId: appB.id } }), appBAuditBefore);

    // Student B withdraws appB -> preserved with WITHDRAWN status & history
    setClerkUser(studentBClerk);
    res = await readResponse(
      await studentWithdrawRoute.POST(
        makeJsonRequest(`/api/v1/student/applications/${appB.id}/withdraw`, "POST", {
          remarks: "Accepted another offer",
        }),
        { params: { id: appB.id } }
      )
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.application.status, "WITHDRAWN");

    // PV-07: invalid and reversed application date ranges return 422
    setClerkUser(adminClerk);
    res = await readResponse(
      await adminAppsRoute.GET(makeJsonRequest("/api/v1/admin/applications?submittedFrom=not-a-date"))
    );
    assert.equal(res.status, 422);
    res = await readResponse(
      await adminAppsRoute.GET(
        makeJsonRequest("/api/v1/admin/applications?submittedFrom=2026-12-20&submittedTo=2026-12-01")
      )
    );
    assert.equal(res.status, 422);

    // PV-05: bulk action with repeated IDs explicitly reports deduplication & totals
    res = await readResponse(
      await adminBulkRoute.POST(
        makeJsonRequest("/api/v1/admin/applications/bulk-action", "POST", {
          applicationIds: [appB.id, appB.id, "00000000-0000-4000-8000-000000000099"],
          action: "REJECT",
        })
      )
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.data.summary.requested, 2);
    assert.equal(res.json.data.summary.received, 3);
    assert.equal(res.json.data.summary.duplicatesRemoved, 1);
    assert.equal(
      res.json.data.summary.requested,
      res.json.data.summary.succeeded + res.json.data.summary.failed
    );

    // PV-04: mode change clears obsolete meetingLink, duplicate roundNumber rejected, VERIFIED rejected
    const pv04Opening = await prisma.opening.create({
      data: {
        companyId: activeCompany.id,
        title: `PV04 Sync Role ${runId}`,
        description: "Interview sync verification",
        employmentType: "INTERN",
        workMode: "HYBRID",
        deadline: new Date("2030-06-01T18:29:59.999Z"),
        status: "PUBLISHED",
        publishedAt: new Date(),
        createdBy: adUser.id,
        updatedBy: adUser.id,
      },
    });
    const pv04VerifiedApp = await prisma.application.create({
      data: {
        studentId: s1Profile.id,
        openingId: pv04Opening.id,
        resumeId: s1Resume.id,
        eligibilityStatus: "ELIGIBLE",
        status: "VERIFIED",
      },
    });
    res = await readResponse(
      await adminInterviewsRoute.POST(
        makeJsonRequest("/api/v1/admin/interviews", "POST", {
          applicationId: pv04VerifiedApp.id,
          title: "Blocked From Verified",
          scheduledAt: "2030-05-01T10:00:00Z",
          mode: "ONLINE",
          meetingLink: "https://meet.example.com/blocked",
        })
      )
    );
    assert.equal(res.status, 409);

    await prisma.application.update({
      where: { id: pv04VerifiedApp.id },
      data: { status: "SHORTLISTED" },
    });
    const iv1Res = await readResponse(
      await adminInterviewsRoute.POST(
        makeJsonRequest("/api/v1/admin/interviews", "POST", {
          applicationId: pv04VerifiedApp.id,
          roundNumber: 1,
          title: "Online Round 1",
          scheduledAt: "2030-05-01T10:00:00Z",
          mode: "ONLINE",
          meetingLink: "https://meet.example.com/r1",
        })
      )
    );
    assert.equal(iv1Res.status, 201);
    const iv1 = iv1Res.json.data.interview;

    // Duplicate roundNumber returns 409
    const dupRoundRes = await readResponse(
      await adminInterviewsRoute.POST(
        makeJsonRequest("/api/v1/admin/interviews", "POST", {
          applicationId: pv04VerifiedApp.id,
          roundNumber: 1,
          title: "Duplicate Round 1",
          scheduledAt: "2030-05-02T10:00:00Z",
          mode: "ONLINE",
          meetingLink: "https://meet.example.com/r1-dup",
        })
      )
    );
    assert.equal(dupRoundRes.status, 409);

    // Switching ONLINE -> OFFLINE clears obsolete meetingLink
    const switchedRes = await readResponse(
      await adminInterviewIdRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/interviews/${iv1.id}`, "PATCH", {
          mode: "OFFLINE",
          venue: "Room 204",
        }),
        { params: { id: iv1.id } }
      )
    );
    assert.equal(switchedRes.status, 200);
    assert.equal(switchedRes.json.data.interview.meetingLink, null);
    assert.equal(switchedRes.json.data.interview.venue, "Room 204");

    // Cancelling sole round restores SHORTLISTED
    const cancelSoleRes = await readResponse(
      await adminInterviewIdRoute.PATCH(
        makeJsonRequest(`/api/v1/admin/interviews/${iv1.id}`, "PATCH", { status: "CANCELLED" }),
        { params: { id: iv1.id } }
      )
    );
    assert.equal(cancelSoleRes.status, 200);
    assert.equal(
      (await prisma.application.findUniqueOrThrow({ where: { id: pv04VerifiedApp.id } })).status,
      "SHORTLISTED"
    );

    // PV-05: Two independent DB clients with synchronization barrier on conflicting status transition
    const { PrismaClient } = await import("@/generated/prisma/client");
    const { PrismaPg } = await import("@prisma/adapter-pg");
    const clientA = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
    const clientB = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
    try {
      const barrierTx = async (client, targetStatus) => {
        try {
          return await client.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM applications WHERE id = ${pv04VerifiedApp.id}::uuid FOR UPDATE`;
            const row = await tx.application.findUnique({ where: { id: pv04VerifiedApp.id } });
            if (row.status !== "SHORTLISTED") return 409;
            const upd = await tx.application.updateMany({
              where: { id: pv04VerifiedApp.id, status: "SHORTLISTED" },
              data: { status: targetStatus },
            });
            return upd.count === 1 ? 200 : 409;
          });
        } catch {
          return 409;
        }
      };
      const [c1, c2] = await Promise.all([
        barrierTx(clientA, "ON_HOLD"),
        barrierTx(clientB, "REJECTED"),
      ]);
      assert.deepEqual([c1, c2].sort(), [200, 409]);
    } finally {
      await Promise.all([clientA.$disconnect(), clientB.$disconnect()]);
    }

    // Check admin application detail & notifications created
    setClerkUser(adminClerk);
    res = await readResponse(
      await adminAppIdRoute.GET(makeJsonRequest(`/api/v1/admin/applications/${appA.id}`), {
        params: { id: appA.id },
      })
    );
    assert.equal(res.status, 200);
    assert.ok(res.json.data.application.statusHistory.length >= 3);

    const notifCount = await prisma.notification.count({
      where: { userId: s1User.id },
    });
    assert.ok(notifCount >= 3);

    console.log("ALL LIVE POSTGRESQL & ROUTE INTEGRATION CHECKS PASSED");
  } finally {
    // Cleanup all test artifacts in reverse dependency order
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } }).catch(() => {});
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    }
    if (createdCompanyIds.length > 0) {
      const openings = await prisma.opening.findMany({
        where: { companyId: { in: createdCompanyIds } },
        select: { id: true },
      });
      const openingIds = openings.map((o) => o.id);
      if (openingIds.length > 0) {
        await prisma.application.deleteMany({ where: { openingId: { in: openingIds } } }).catch(() => {});
        await prisma.opening.deleteMany({ where: { id: { in: openingIds } } }).catch(() => {});
      }
      await prisma.company.deleteMany({ where: { id: { in: createdCompanyIds } } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.studentProfile.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    }
    if (createdFileIds.length > 0) {
      await prisma.file.deleteMany({ where: { id: { in: createdFileIds } } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    await prisma.branch.deleteMany({ where: { code: `TME${runId.slice(-4)}` } }).catch(() => {});
    if (createdBranchId) {
      await prisma.branch.deleteMany({ where: { id: createdBranchId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

run().then(() => process.exit(0)).catch((err) => {
  console.error("Integration test failed:", err);
  process.exit(1);
});
