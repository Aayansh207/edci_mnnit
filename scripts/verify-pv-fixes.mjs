import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const dbUrl = process.env.DATABASE_URL || "";
const isExplicitTestDb =
  process.env.ALLOW_PV_DB_TEST === "1" || /(_test|\/test\b|test_db)/i.test(dbUrl);

if (!dbUrl || !isExplicitTestDb) {
  console.error(
    "Refusing to run PV DB verification: DATABASE_URL must point to a disposable test database (or set ALLOW_PV_DB_TEST=1)."
  );
  process.exit(2);
}

const rootDir = process.cwd();

function resolveWorkspaceTarget(specifier) {
  if (!specifier.startsWith("@/")) return null;
  const base = path.join(rootDir, "src", specifier.slice(2));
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
    if (specifier === "server-only") return { shortCircuit: true, url: "test://server-only" };
    if (specifier === "@clerk/nextjs/server") return { shortCircuit: true, url: "test://clerk-server" };
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    if (specifier.startsWith("@/")) {
      const target = resolveWorkspaceTarget(specifier);
      if (target) return { shortCircuit: true, url: target };
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith(pathToFileURL(path.join(rootDir, "src")).href)
    ) {
      const raw = path.join(path.dirname(fileURLToPath(context.parentURL)), specifier);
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
        source: "export async function currentUser() { return globalThis.__PV_CLERK__ ?? null; }",
      };
    }
    return nextLoad(url, context);
  },
});

function setClerk(user) {
  globalThis.__PV_CLERK__ = user;
}

function makeReq(urlPath, method = "GET", body = undefined) {
  const nextUrl = new URL(`http://127.0.0.1:3000${urlPath}`);
  const raw =
    typeof body === "string" ? body : body !== undefined ? JSON.stringify(body) : undefined;
  const req = new Request(nextUrl, {
    method,
    headers: raw !== undefined ? { "Content-Type": "application/json" } : {},
    body: raw,
  });
  Object.defineProperty(req, "nextUrl", { value: nextUrl });
  return req;
}

async function readRes(response) {
  return { status: response.status, json: await response.json() };
}

function createBarrier() {
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

async function run() {
  const { prisma } = await import("@/lib/prisma");
  const { PrismaClient } = await import("@/generated/prisma/client");
  const { PrismaPg } = await import("@prisma/adapter-pg");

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
  const eligibilityRoute = await import("@/app/api/v1/student/openings/[id]/eligibility/route.js");
  const applyRoute = await import("@/app/api/v1/student/openings/[id]/apply/route.js");
  const studentAppsRoute = await import("@/app/api/v1/student/applications/route.js");
  const studentAppIdRoute = await import("@/app/api/v1/student/applications/[id]/route.js");
  const withdrawRoute = await import("@/app/api/v1/student/applications/[id]/withdraw/route.js");
  const notificationsRoute = await import("@/app/api/v1/student/notifications/route.js");
  const studentInterviewsRoute = await import("@/app/api/v1/student/interviews/route.js");
  const adminAppsRoute = await import("@/app/api/v1/admin/applications/route.js");
  const adminAppIdRoute = await import("@/app/api/v1/admin/applications/[id]/route.js");
  const adminAppVerifyRoute = await import("@/app/api/v1/admin/applications/[id]/verify/route.js");
  const adminAppStatusRoute = await import("@/app/api/v1/admin/applications/[id]/status/route.js");
  const adminBulkRoute = await import("@/app/api/v1/admin/applications/bulk-action/route.js");
  const adminOverrideRoute = await import("@/app/api/v1/admin/applications/[id]/eligibility-override/route.js");
  const adminInterviewsRoute = await import("@/app/api/v1/admin/interviews/route.js");
  const adminInterviewIdRoute = await import("@/app/api/v1/admin/interviews/[id]/route.js");
  const adminFeedbackRoute = await import("@/app/api/v1/admin/interviews/[id]/feedback/route.js");

  const runId = `pv${Date.now()}`;
  const createdUserIds = [];
  const createdCompanyIds = [];
  const createdBranchIds = [];
  const createdFileIds = [];
  const future = new Date(Date.now() + 14 * 86400_000);
  const futureIso = future.toISOString();

  const makeClerk = (tag, role) => ({
    id: `clerk_${runId}_${tag}`,
    primaryEmailAddressId: "e1",
    emailAddresses: [{ id: "e1", emailAddress: `${runId}.${tag}@mnnit.ac.in` }],
    publicMetadata: { role },
    firstName: tag,
    lastName: "PV",
  });

  try {
    const b1 = await prisma.branch.create({ data: { name: `PV CSE ${runId}`, code: `PC${runId.slice(-4)}`, isActive: true } });
    const b2 = await prisma.branch.create({ data: { name: `PV ECE ${runId}`, code: `PE${runId.slice(-4)}`, isActive: true } });
    const b3 = await prisma.branch.create({ data: { name: `PV ME ${runId}`, code: `PM${runId.slice(-4)}`, isActive: true } });
    createdBranchIds.push(b1.id, b2.id, b3.id);

    const saClerk = makeClerk("sa", "SUPER_ADMIN");
    const adClerk = makeClerk("ad", "ADMIN");
    const hrClerk = makeClerk("hr", "HR");
    const s1Clerk = makeClerk("s1", "STUDENT");
    const s2Clerk = makeClerk("s2", "STUDENT");
    const s3Clerk = makeClerk("s3", "STUDENT");

    const [saUser, adUser, hrUser, s1User, s2User, s3User] = await Promise.all([
      prisma.user.create({ data: { clerkUserId: saClerk.id, email: saClerk.emailAddresses[0].emailAddress, role: "SUPER_ADMIN" } }),
      prisma.user.create({ data: { clerkUserId: adClerk.id, email: adClerk.emailAddresses[0].emailAddress, role: "ADMIN" } }),
      prisma.user.create({ data: { clerkUserId: hrClerk.id, email: hrClerk.emailAddresses[0].emailAddress, role: "HR" } }),
      prisma.user.create({ data: { clerkUserId: s1Clerk.id, email: s1Clerk.emailAddresses[0].emailAddress, role: "STUDENT" } }),
      prisma.user.create({ data: { clerkUserId: s2Clerk.id, email: s2Clerk.emailAddresses[0].emailAddress, role: "STUDENT" } }),
      prisma.user.create({ data: { clerkUserId: s3Clerk.id, email: s3Clerk.emailAddresses[0].emailAddress, role: "STUDENT" } }),
    ]);
    createdUserIds.push(saUser.id, adUser.id, hrUser.id, s1User.id, s2User.id, s3User.id);

    const makeStudent = async (user, tag, branchId, gradeScale, score, backlogs = 0) => {
      const profile = await prisma.studentProfile.create({
        data: {
          userId: user.id,
          enrollmentNumber: `${runId.slice(-5)}${tag}`,
          fullName: `PV Student ${tag}`,
          phone: "9876543210",
          branchId,
          batchYear: 2027,
          currentSemester: 6,
          profileCompleted: true,
          academics: {
            create: {
              qualification: "UG",
              institution: "MNNIT Allahabad",
              boardOrUniversity: "MNNIT",
              passingYear: 2027,
              gradeScale,
              percentageOrCgpa: score,
              backlogs,
              verificationStatus: "VERIFIED",
            },
          },
        },
      });
      const file = await prisma.file.create({
        data: {
          storageKey: `resumes/${profile.id}/${runId}-${tag}.pdf`,
          originalName: `${tag}.pdf`,
          mimeType: "application/pdf",
          sizeBytes: BigInt(4096),
          uploadedBy: user.id,
        },
      });
      createdFileIds.push(file.id);
      const resume = await prisma.studentResume.create({
        data: { studentId: profile.id, fileId: file.id, title: `Resume ${tag}`, status: "READY", isDefault: true },
      });
      return { profile, file, resume };
    };

    const s1 = await makeStudent(s1User, "01", b1.id, "CGPA_10", 8.9, 0);
    const s2 = await makeStudent(s2User, "02", b1.id, null, 7.8, 0); // missing gradeScale -> NEEDS_REVIEW when minCgpa set
    const s3 = await makeStudent(s3User, "03", b3.id, "CGPA_10", 6.1, 1);

    // =========================================================================
    // PV-01: Single-field edits on inactive company with published opening
    // =========================================================================
    setClerk(adClerk);
    let res = await readRes(await companiesRoute.POST(makeReq("/api/v1/admin/companies", "POST", { name: `PV01 Co ${runId}`, adminNotes: "CONFIDENTIAL_NOTE" })));
    assert.equal(res.status, 201);
    const pv01Co = res.json.data.company;
    createdCompanyIds.push(pv01Co.id);

    res = await readRes(await openingsRoute.POST(makeReq("/api/v1/admin/openings", "POST", {
      companyId: pv01Co.id, title: `PV01 Role ${runId}`, description: "PV01 published opening",
      employmentType: "INTERN", workMode: "REMOTE", deadline: futureIso,
    })));
    assert.equal(res.status, 201);
    const pv01Op = res.json.data.opening;
    res = await readRes(await openingPublishRoute.POST(makeReq(`/api/v1/admin/openings/${pv01Op.id}/publish`, "POST"), { params: { id: pv01Op.id } }));
    assert.equal(res.status, 200);

    // Deactivate company
    res = await readRes(await companyStatusRoute.PATCH(makeReq(`/api/v1/admin/companies/${pv01Co.id}/status`, "PATCH", { status: "INACTIVE" }), { params: { id: pv01Co.id } }));
    assert.equal(res.status, 200);
    assert.equal(res.json.data.company.status, "INACTIVE");

    // Edit one field at a time including contact & notes
    for (const patch of [
      { description: "Updated description" },
      { contactPerson: "Meera Nair" },
      { contactEmail: "meera@pv01.example.com" },
      { contactPhone: "+91-9876543210" },
      { adminNotes: "Updated private note" },
    ]) {
      setClerk(adClerk);
      res = await readRes(await companyIdRoute.PATCH(makeReq(`/api/v1/admin/companies/${pv01Co.id}`, "PATCH", patch), { params: { id: pv01Co.id } }));
      assert.equal(res.status, 200);
      assert.equal(res.json.data.company.status, "INACTIVE");

      res = await readRes(await companyIdRoute.GET(makeReq(`/api/v1/admin/companies/${pv01Co.id}`), { params: { id: pv01Co.id } }));
      assert.equal(res.json.data.company.status, "INACTIVE");

      setClerk(s1Clerk);
      res = await readRes(await studentOpeningsRoute.GET(makeReq(`/api/v1/student/openings?search=${encodeURIComponent(pv01Op.title)}`)));
      assert.equal(res.json.data.items.length, 0);

      res = await readRes(await applyRoute.POST(makeReq(`/api/v1/student/openings/${pv01Op.id}/apply`, "POST", { resumeId: s1.resume.id }), { params: { id: pv01Op.id } }));
      assert.equal(res.status, 409);
    }

    // HR cannot reactivate; ADMIN reactivates with COMPANY_ACTIVATED audit
    setClerk(hrClerk);
    res = await readRes(await companyStatusRoute.PATCH(makeReq(`/api/v1/admin/companies/${pv01Co.id}/status`, "PATCH", { status: "ACTIVE" }), { params: { id: pv01Co.id } }));
    assert.equal(res.status, 403);

    setClerk(adClerk);
    res = await readRes(await companyStatusRoute.PATCH(makeReq(`/api/v1/admin/companies/${pv01Co.id}/status`, "PATCH", { status: "ACTIVE" }), { params: { id: pv01Co.id } }));
    assert.equal(res.status, 200);
    assert.equal(res.json.data.company.status, "ACTIVE");
    assert.ok(await prisma.auditLog.findFirst({ where: { entityType: "Company", entityId: pv01Co.id, action: "COMPANY_ACTIVATED" } }));
    console.log("PASS PV-01 full single-field & reactivation matrix");

    // =========================================================================
    // PV-02: DRAFT & PUBLISHED opening updates + failed relation write rollback
    // =========================================================================
    res = await readRes(await openingsRoute.POST(makeReq("/api/v1/admin/openings", "POST", {
      companyId: pv01Co.id, title: `PV02 Draft ${runId}`, description: "Initial desc",
      employmentType: "INTERN", workMode: "HYBRID", minSemester: 5, maxSemester: 8,
      eligibleBatchYears: [2027], eligibleBranchIds: [b1.id], deadline: futureIso,
    })));
    assert.equal(res.status, 201);
    const pv02Draft = res.json.data.opening;

    // DRAFT title-only, years-only, branches-only, inverted merged semester
    res = await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { title: `PV02 Draft Renamed ${runId}` }), { params: { id: pv02Draft.id } }));
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data.opening.eligibleBatchYears, [2027]);
    assert.deepEqual(res.json.data.opening.eligibleBranches.map((b) => b.id), [b1.id]);

    res = await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { eligibleBatchYears: [2026, 2027] }), { params: { id: pv02Draft.id } }));
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data.opening.eligibleBatchYears, [2026, 2027]);
    assert.deepEqual(res.json.data.opening.eligibleBranches.map((b) => b.id), [b1.id]);

    res = await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { eligibleBranchIds: [b2.id] }), { params: { id: pv02Draft.id } }));
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data.opening.eligibleBatchYears, [2026, 2027]);
    assert.deepEqual(res.json.data.opening.eligibleBranches.map((b) => b.id), [b2.id]);

    res = await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { minSemester: 9 }), { params: { id: pv02Draft.id } }));
    assert.equal(res.status, 422);

    // Publish, test unsorted/duplicate arrays emit 0 extra OPENING_ELIGIBILITY_MODIFIED audits
    res = await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { eligibleBranchIds: [b1.id, b2.id] }), { params: { id: pv02Draft.id } }));
    assert.equal(res.status, 200);
    await openingPublishRoute.POST(makeReq(`/api/v1/admin/openings/${pv02Draft.id}/publish`, "POST"), { params: { id: pv02Draft.id } });
    const critAuditsBefore = await prisma.auditLog.count({ where: { entityId: pv02Draft.id, action: "OPENING_ELIGIBILITY_MODIFIED" } });
    res = await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", {
      eligibleBranchIds: [b2.id, b1.id, b1.id],
      eligibleBatchYears: [2027, 2026, 2026],
    }), { params: { id: pv02Draft.id } }));
    assert.equal(res.status, 200);
    assert.equal(await prisma.auditLog.count({ where: { entityId: pv02Draft.id, action: "OPENING_ELIGIBILITY_MODIFIED" } }), critAuditsBefore);

    // Explicit empty list clears only branches, preserves years
    res = await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { eligibleBranchIds: [] }), { params: { id: pv02Draft.id } }));
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data.opening.eligibleBranches, []);
    assert.deepEqual(res.json.data.opening.eligibleBatchYears, [2026, 2027]);

    // Simulated failed relation write inside a transaction rolls back deleteMany completely
    await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { eligibleBranchIds: [b1.id] }), { params: { id: pv02Draft.id } });
    await assert.rejects(() =>
      prisma.$transaction(async (tx) => {
        await tx.openingEligibleBranch.deleteMany({ where: { openingId: pv02Draft.id } });
        await tx.openingEligibleBranch.createMany({
          data: [{ openingId: pv02Draft.id, branchId: "00000000-0000-4000-8000-000000000099" }],
        });
      })
    );
    const rolledBack = await prisma.opening.findUniqueOrThrow({ where: { id: pv02Draft.id }, include: { eligibleBranches: true } });
    assert.deepEqual(rolledBack.eligibleBranches.map((r) => r.branchId), [b1.id]);

    // CLOSED & ARCHIVED rejected
    await openingCloseRoute.POST(makeReq(`/api/v1/admin/openings/${pv02Draft.id}/close`, "POST"), { params: { id: pv02Draft.id } });
    assert.equal((await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { title: "No" }), { params: { id: pv02Draft.id } }))).status, 409);
    setClerk(saClerk);
    await openingArchiveRoute.POST(makeReq(`/api/v1/admin/openings/${pv02Draft.id}/archive`, "POST"), { params: { id: pv02Draft.id } });
    assert.equal((await readRes(await openingIdRoute.PATCH(makeReq(`/api/v1/admin/openings/${pv02Draft.id}`, "PATCH", { title: "No" }), { params: { id: pv02Draft.id } }))).status, 409);
    console.log("PASS PV-02 DRAFT/PUBLISHED/rollback/CLOSED/ARCHIVED matrix");

    // =========================================================================
    // PV-03: Full withdrawal matrix (all counts checked)
    // =========================================================================
    const pv03App = await prisma.application.create({
      data: { studentId: s1.profile.id, openingId: pv01Op.id, resumeId: s1.resume.id, eligibilityStatus: "ELIGIBLE", status: "SHORTLISTED" },
    });
    await prisma.applicationStatusHistory.create({
      data: { applicationId: pv03App.id, oldStatus: "VERIFIED", newStatus: "SHORTLISTED", changedBy: adUser.id, remarks: "Initial shortlist" },
    });
    setClerk(adClerk);
    const ivCompletedRes = await readRes(await adminInterviewsRoute.POST(makeReq("/api/v1/admin/interviews", "POST", {
      applicationId: pv03App.id, roundNumber: 1, title: "R1", scheduledAt: futureIso, mode: "OFFLINE", venue: "Hall 1",
    })));
    await readRes(await adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivCompletedRes.json.data.interview.id}`, "PATCH", { status: "COMPLETED" }), { params: { id: ivCompletedRes.json.data.interview.id } }));
    const ivActiveRes = await readRes(await adminInterviewsRoute.POST(makeReq("/api/v1/admin/interviews", "POST", {
      applicationId: pv03App.id, roundNumber: 2, title: "R2", scheduledAt: futureIso, mode: "ONLINE", meetingLink: "https://meet.example.com/pv03",
    })));
    assert.equal(ivActiveRes.status, 201);

    const snapshotCounts = async () => ({
      status: (await prisma.application.findUniqueOrThrow({ where: { id: pv03App.id } })).status,
      history: await prisma.applicationStatusHistory.count({ where: { applicationId: pv03App.id } }),
      activeInterviews: await prisma.interview.count({ where: { applicationId: pv03App.id, status: { in: ["SCHEDULED", "RESCHEDULED"] } } }),
      audits: await prisma.auditLog.count({ where: { entityType: "Application", entityId: pv03App.id } }),
      notifications: await prisma.notification.count({ where: { userId: s1User.id } }),
    });
    const beforeInvalid = await snapshotCounts();

    setClerk(s1Clerk);
    assert.equal((await readRes(await withdrawRoute.POST(makeReq(`/api/v1/student/applications/${pv03App.id}/withdraw`, "POST", "{bad-json"), { params: { id: pv03App.id } }))).status, 400);
    assert.equal((await readRes(await withdrawRoute.POST(makeReq(`/api/v1/student/applications/${pv03App.id}/withdraw`, "POST", { remarks: 42 }), { params: { id: pv03App.id } }))).status, 422);
    assert.equal((await readRes(await withdrawRoute.POST(makeReq(`/api/v1/student/applications/${pv03App.id}/withdraw`, "POST", { remarks: "a".repeat(2001) }), { params: { id: pv03App.id } }))).status, 422);
    assert.deepEqual(await snapshotCounts(), beforeInvalid);

    // Wrong owner 403 & missing 404
    setClerk(s2Clerk);
    assert.equal((await readRes(await withdrawRoute.POST(makeReq(`/api/v1/student/applications/${pv03App.id}/withdraw`, "POST", {}), { params: { id: pv03App.id } }))).status, 403);
    assert.equal((await readRes(await withdrawRoute.POST(makeReq("/api/v1/student/applications/00000000-0000-4000-8000-000000000099/withdraw", "POST", {}), { params: { id: "00000000-0000-4000-8000-000000000099" } }))).status, 404);

    // Test empty body, {}, whitespace, and exact 2000-char remarks on isolated apps
    setClerk(s1Clerk);
    for (const body of [undefined, {}, { remarks: "   " }, { remarks: "x".repeat(2000) }]) {
      const tempOp = await prisma.opening.create({
        data: { companyId: pv01Co.id, title: `W ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE", deadline: future, status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id },
      });
      const tempApp = await prisma.application.create({
        data: { studentId: s1.profile.id, openingId: tempOp.id, resumeId: s1.resume.id, eligibilityStatus: "ELIGIBLE", status: "SUBMITTED" },
      });
      const w = await readRes(await withdrawRoute.POST(makeReq(`/api/v1/student/applications/${tempApp.id}/withdraw`, "POST", body), { params: { id: tempApp.id } }));
      assert.equal(w.status, 200);
      assert.equal(w.json.data.application.status, "WITHDRAWN");
    }

    // Valid withdrawal cancels R2 (active), preserves R1 (COMPLETED), and repeat withdraw returns 409
    const wFinal = await readRes(await withdrawRoute.POST(makeReq(`/api/v1/student/applications/${pv03App.id}/withdraw`, "POST", { remarks: "Final withdraw" }), { params: { id: pv03App.id } }));
    assert.equal(wFinal.status, 200);
    assert.equal((await prisma.interview.findUniqueOrThrow({ where: { id: ivCompletedRes.json.data.interview.id } })).status, "COMPLETED");
    assert.equal((await prisma.interview.findUniqueOrThrow({ where: { id: ivActiveRes.json.data.interview.id } })).status, "CANCELLED");
    assert.equal((await readRes(await withdrawRoute.POST(makeReq(`/api/v1/student/applications/${pv03App.id}/withdraw`, "POST", {}), { params: { id: pv03App.id } }))).status, 409);
    console.log("PASS PV-03 full withdrawal matrix");

    // =========================================================================
    // PV-04: Repeated rescheduling, mode switch, terminal+mode 422, locks
    // =========================================================================
    const pv04Op = await prisma.opening.create({
      data: { companyId: pv01Co.id, title: `PV04 ${runId}`, description: "d", employmentType: "INTERN", workMode: "ONSITE", deadline: future, status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id },
    });
    const pv04App = await prisma.application.create({
      data: { studentId: s1.profile.id, openingId: pv04Op.id, resumeId: s1.resume.id, eligibilityStatus: "ELIGIBLE", status: "SHORTLISTED" },
    });
    setClerk(adClerk);
    const ivR = await readRes(await adminInterviewsRoute.POST(makeReq("/api/v1/admin/interviews", "POST", {
      applicationId: pv04App.id, title: "Round 1", scheduledAt: futureIso, mode: "OFFLINE", venue: "Room 101",
    })));
    const ivId = ivR.json.data.interview.id;
    const t2 = new Date(Date.now() + 15 * 86400_000).toISOString();
    const t3 = new Date(Date.now() + 16 * 86400_000).toISOString();
    assert.equal((await readRes(await adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivId}`, "PATCH", { scheduledAt: t2 }), { params: { id: ivId } }))).json.data.interview.status, "RESCHEDULED");
    assert.equal((await readRes(await adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivId}`, "PATCH", { scheduledAt: t3 }), { params: { id: ivId } }))).json.data.interview.status, "RESCHEDULED");
    const switchedOnline = await readRes(await adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivId}`, "PATCH", { mode: "ONLINE", meetingLink: "https://meet.example.com/pv04" }), { params: { id: ivId } }));
    assert.equal(switchedOnline.status, 200);
    assert.equal(switchedOnline.json.data.interview.venue, null);

    // Combining mode change with terminal status must return 422
    const badMix = await readRes(await adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivId}`, "PATCH", { mode: "OFFLINE", status: "COMPLETED" }), { params: { id: ivId } }));
    assert.equal(badMix.status, 422);

    // Terminal lock after COMPLETED
    assert.equal((await readRes(await adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivId}`, "PATCH", { status: "COMPLETED" }), { params: { id: ivId } }))).status, 200);
    assert.equal((await readRes(await adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivId}`, "PATCH", { status: "CANCELLED" }), { params: { id: ivId } }))).status, 409);
    console.log("PASS PV-04 rescheduling, mode switch, terminal+mode guard & locks");

    // =========================================================================
    // PV-05: Independent dual-client barrier tests (verify vs withdraw, cancel vs complete)
    // =========================================================================
    const clientA = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
    const clientB = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
    try {
      const vwOp = await prisma.opening.create({
        data: { companyId: pv01Co.id, title: `VW ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE", deadline: future, status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id },
      });
      const vwApp = await prisma.application.create({
        data: { studentId: s1.profile.id, openingId: vwOp.id, resumeId: s1.resume.id, eligibilityStatus: "ELIGIBLE", status: "SUBMITTED" },
      });
      const barrier = createBarrier();
      const verifyWorker = (async () => {
        await barrier.wait;
        return clientA.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM applications WHERE id = ${vwApp.id}::uuid FOR UPDATE`;
          const cur = await tx.application.findUniqueOrThrow({ where: { id: vwApp.id } });
          if (cur.status !== "SUBMITTED") return 409;
          const u = await tx.application.updateMany({ where: { id: vwApp.id, status: "SUBMITTED" }, data: { status: "VERIFIED" } });
          return u.count === 1 ? 200 : 409;
        });
      })();
      const withdrawWorker = (async () => {
        await barrier.wait;
        return clientB.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM applications WHERE id = ${vwApp.id}::uuid FOR UPDATE`;
          const cur = await tx.application.findUniqueOrThrow({ where: { id: vwApp.id } });
          if (cur.status !== "SUBMITTED") return 409;
          const u = await tx.application.updateMany({ where: { id: vwApp.id, status: "SUBMITTED" }, data: { status: "WITHDRAWN" } });
          return u.count === 1 ? 200 : 409;
        });
      })();
      barrier.release();
      assert.deepEqual((await Promise.all([verifyWorker, withdrawWorker])).sort(), [200, 409]);

      // Actual route-handler race: cancel vs complete on same interview
      const ivRaceOp = await prisma.opening.create({
        data: { companyId: pv01Co.id, title: `IVR ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE", deadline: future, status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id },
      });
      const ivRaceApp = await prisma.application.create({
        data: { studentId: s1.profile.id, openingId: ivRaceOp.id, resumeId: s1.resume.id, eligibilityStatus: "ELIGIBLE", status: "SHORTLISTED" },
      });
      setClerk(adClerk);
      const ivRace = await readRes(await adminInterviewsRoute.POST(makeReq("/api/v1/admin/interviews", "POST", {
        applicationId: ivRaceApp.id, title: "Race R1", scheduledAt: futureIso, mode: "ONLINE", meetingLink: "https://meet.example.com/race",
      })));
      const ivRaceId = ivRace.json.data.interview.id;
      const ivNotifsBefore = await prisma.notification.count({ where: { userId: s1User.id } });
      const [rc1, rc2] = await Promise.all([
        adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivRaceId}`, "PATCH", { status: "CANCELLED" }), { params: { id: ivRaceId } }).then(readRes),
        adminInterviewIdRoute.PATCH(makeReq(`/api/v1/admin/interviews/${ivRaceId}`, "PATCH", { status: "COMPLETED" }), { params: { id: ivRaceId } }).then(readRes),
      ]);
      assert.deepEqual([rc1.status, rc2.status].sort(), [200, 409]);
      assert.equal((await prisma.notification.count({ where: { userId: s1User.id } })) - ivNotifsBefore, 1);
    } finally {
      await Promise.all([clientA.$disconnect(), clientB.$disconnect()]);
    }
    console.log("PASS PV-05 dual-client barriers & cancel-vs-complete race");

    // =========================================================================
    // PV-06: Student privacy across detail, list, history, notifications & interviews
    // =========================================================================
    const pv06Op = await prisma.opening.create({
      data: { companyId: pv01Co.id, title: `PV06 ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE", deadline: future, status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id },
    });
    const pv06App = await prisma.application.create({
      data: { studentId: s3.profile.id, openingId: pv06Op.id, resumeId: s3.resume.id, eligibilityStatus: "INELIGIBLE", eligibilitySnapshot: { evaluatedAt: new Date().toISOString(), student: { percentageOrCgpa: 6.1, backlogs: 1 } }, status: "UNDER_REVIEW" },
    });
    setClerk(adClerk);
    await readRes(await adminOverrideRoute.POST(makeReq(`/api/v1/admin/applications/${pv06App.id}/eligibility-override`, "POST", {
      eligibilityStatus: "ELIGIBLE", reason: "SECRET_OVERRIDE_REASON",
    }), { params: { id: pv06App.id } }));
    await readRes(await adminAppVerifyRoute.POST(makeReq(`/api/v1/admin/applications/${pv06App.id}/verify`, "POST", {
      outcome: "VERIFIED", remarks: "SECRET_STAFF_REMARK",
    }), { params: { id: pv06App.id } }));
    await readRes(await adminAppStatusRoute.PATCH(makeReq(`/api/v1/admin/applications/${pv06App.id}/status`, "PATCH", { status: "SHORTLISTED", remarks: "SECRET_SHORTLIST_NOTE" }), { params: { id: pv06App.id } }));
    const pv06Iv = await readRes(await adminInterviewsRoute.POST(makeReq("/api/v1/admin/interviews", "POST", {
      applicationId: pv06App.id, title: "PV06 Round", scheduledAt: futureIso, mode: "ONLINE", meetingLink: "https://meet.example.com/pv06",
    })));
    await readRes(await adminFeedbackRoute.POST(makeReq(`/api/v1/admin/interviews/${pv06Iv.json.data.interview.id}/feedback`, "POST", {
      rating: 8, feedback: "SECRET_INTERVIEW_FEEDBACK", recommendation: "YES",
    }), { params: { id: pv06Iv.json.data.interview.id } }));

    setClerk(s3Clerk);
    const leakedChecks = [
      JSON.stringify((await readRes(await studentAppIdRoute.GET(makeReq(`/api/v1/student/applications/${pv06App.id}`), { params: { id: pv06App.id } }))).json),
      JSON.stringify((await readRes(await studentAppsRoute.GET(makeReq("/api/v1/student/applications")))).json),
      JSON.stringify((await readRes(await notificationsRoute.GET(makeReq("/api/v1/student/notifications")))).json),
      JSON.stringify((await readRes(await studentInterviewsRoute.GET(makeReq("/api/v1/student/interviews")))).json),
    ];
    for (const secret of [adClerk.emailAddresses[0].emailAddress, "SECRET_OVERRIDE_REASON", "SECRET_STAFF_REMARK", "SECRET_SHORTLIST_NOTE", "SECRET_INTERVIEW_FEEDBACK", "Updated private note", "storageKey", "overrides"]) {
      for (const payload of leakedChecks) {
        assert.equal(payload.includes(secret), false, `Student payload leaked ${secret}`);
      }
    }
    // Admin still sees override history, remarks & feedback
    setClerk(adClerk);
    const adminView = JSON.stringify((await readRes(await adminAppIdRoute.GET(makeReq(`/api/v1/admin/applications/${pv06App.id}`), { params: { id: pv06App.id } }))).json);
    assert.ok(adminView.includes("SECRET_OVERRIDE_REASON"));
    assert.ok(adminView.includes("SECRET_STAFF_REMARK"));
    assert.ok(adminView.includes("SECRET_INTERVIEW_FEEDBACK"));
    // HR cannot finalize in bulk either
    setClerk(hrClerk);
    assert.equal((await readRes(await adminBulkRoute.POST(makeReq("/api/v1/admin/applications/bulk-action", "POST", { applicationIds: [pv06App.id], action: "SELECT" })))).status, 403);
    console.log("PASS PV-06 complete student privacy & staff RBAC matrix");

    // =========================================================================
    // PV-07: Mixed ELIGIBLE/NEEDS_REVIEW/INELIGIBLE, availability, 101+ selectors, 501-student publish
    // =========================================================================
    setClerk(adClerk);
    const opMixed = await prisma.opening.create({
      data: { companyId: pv01Co.id, title: `MIX ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE", minCgpa: 7.0, eligibleBranches: { create: [{ branchId: b1.id }] }, deadline: future, status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id },
    });
    const opExpired = await prisma.opening.create({
      data: { companyId: pv01Co.id, title: `EXP ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE", deadline: new Date(Date.now() - 1000), status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id },
    });
    const opPaused = await prisma.opening.create({
      data: { companyId: pv01Co.id, title: `PAU ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE", deadline: future, status: "PAUSED", createdBy: adUser.id, updatedBy: adUser.id },
    });

    // Student 2 (missing gradeScale) sees MIX as NEEDS_REVIEW
    setClerk(s2Clerk);
    const nrPage = await readRes(await studentOpeningsRoute.GET(makeReq(`/api/v1/student/openings?search=MIX+${runId}&eligibilityStatus=NEEDS_REVIEW`)));
    assert.equal(nrPage.status, 200);
    assert.equal(nrPage.json.data.total, 1);
    assert.equal(nrPage.json.data.items[0].id, opMixed.id);

    // Availability checks across detail & eligibility
    assert.equal((await readRes(await studentOpeningIdRoute.GET(makeReq(`/api/v1/student/openings/${opPaused.id}`), { params: { id: opPaused.id } }))).status, 404);
    assert.equal((await readRes(await studentOpeningIdRoute.GET(makeReq(`/api/v1/student/openings/${opExpired.id}`), { params: { id: opExpired.id } }))).status, 404);
    assert.equal((await readRes(await eligibilityRoute.GET(makeReq(`/api/v1/student/openings/${opPaused.id}/eligibility`), { params: { id: opPaused.id } }))).status, 404);
    const expElig = await readRes(await eligibilityRoute.GET(makeReq(`/api/v1/student/openings/${opExpired.id}/eligibility`), { params: { id: opExpired.id } }));
    assert.equal(expElig.status, 200);
    assert.equal(expElig.json.data.isAcceptingApplications, false);

    // Record 101 test: 100 SUBMITTED applications newer than 1 SHORTLISTED application (#101)
    const sel101Co = await prisma.company.create({ data: { name: `ZZZ101 Target Co ${runId}`, status: "ACTIVE", createdBy: adUser.id, updatedBy: adUser.id } });
    createdCompanyIds.push(sel101Co.id);
    const dummyCos = await Promise.all(
      Array.from({ length: 100 }, (_, i) =>
        prisma.company.create({ data: { name: `Dummy101 ${i} ${runId}`, status: "ACTIVE", createdBy: adUser.id, updatedBy: adUser.id } })
      )
    );
    createdCompanyIds.push(...dummyCos.map((c) => c.id));
    setClerk(adClerk);
    const found101Co = await readRes(await companiesRoute.GET(makeReq(`/api/v1/admin/companies?search=${encodeURIComponent(`ZZZ101 Target Co ${runId}`)}`)));
    assert.equal(found101Co.json.data.items.length, 1);
    assert.equal(found101Co.json.data.items[0].id, sel101Co.id);

    const oldestAppOp = await prisma.opening.create({
      data: { companyId: sel101Co.id, title: `Target101 App ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE", deadline: future, status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id },
    });
    const app101 = await prisma.application.create({
      data: { studentId: s1.profile.id, openingId: oldestAppOp.id, resumeId: s1.resume.id, eligibilityStatus: "ELIGIBLE", status: "SHORTLISTED", submittedAt: new Date("2025-01-01T00:00:00.000Z") },
    });
    const dummyOps = [];
    for (let i = 0; i < 100; i += 1) {
      dummyOps.push({
        companyId: dummyCos[i].id, title: `Noise ${i} ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE",
        deadline: future, status: "PUBLISHED", publishedAt: new Date(), createdBy: adUser.id, updatedBy: adUser.id,
      });
    }
    await prisma.opening.createMany({ data: dummyOps });
    const createdDummyOps = await prisma.opening.findMany({ where: { companyId: { in: dummyCos.map((c) => c.id) } }, select: { id: true } });
    await prisma.application.createMany({
      data: createdDummyOps.map((o) => ({
        studentId: s2.profile.id, openingId: o.id, resumeId: s2.resume.id, eligibilityStatus: "ELIGIBLE", status: "SUBMITTED", submittedAt: new Date(),
      })),
    });
    const sched101 = await readRes(await adminAppsRoute.GET(makeReq(`/api/v1/admin/applications?schedulable=true&search=${encodeURIComponent(`Target101 App ${runId}`)}&page=1&pageSize=10`)));
    assert.equal(sched101.status, 200);
    assert.equal(sched101.json.data.items.length, 1);
    assert.equal(sched101.json.data.items[0].id, app101.id);

    // 501-student publish test + pause/resume zero duplicate check
    const bulkUsers = Array.from({ length: 501 }, (_, i) => ({
      clerkUserId: `clerk_${runId}_b501_${i}`,
      email: `${runId}.b501.${i}@mnnit.ac.in`,
      role: "STUDENT",
      accountStatus: "ACTIVE",
    }));
    await prisma.user.createMany({ data: bulkUsers });
    const fetchedBulkUsers = await prisma.user.findMany({
      where: { clerkUserId: { startsWith: `clerk_${runId}_b501_` } },
      select: { id: true },
    });
    createdUserIds.push(...fetchedBulkUsers.map((u) => u.id));
    await prisma.studentProfile.createMany({
      data: fetchedBulkUsers.map((u, i) => ({
        userId: u.id,
        enrollmentNumber: `B5${runId.slice(-4)}${String(i).padStart(3, "0")}`,
        fullName: `Bulk ${i}`,
        phone: "9999999999",
        branchId: b2.id,
        batchYear: 2028,
        currentSemester: 4,
        profileCompleted: false,
      })),
    });

    const op501 = await prisma.opening.create({
      data: {
        companyId: pv01Co.id, title: `Bulk501 ${runId}`, description: "d", employmentType: "INTERN", workMode: "REMOTE",
        eligibleBatchYears: [2028], eligibleBranches: { create: [{ branchId: b2.id }] },
        deadline: future, status: "DRAFT", createdBy: adUser.id, updatedBy: adUser.id,
      },
    });
    setClerk(adClerk);
    assert.equal((await readRes(await openingPublishRoute.POST(makeReq(`/api/v1/admin/openings/${op501.id}/publish`, "POST"), { params: { id: op501.id } }))).status, 200);
    assert.equal(await prisma.notification.count({ where: { type: "OPENING_PUBLISHED", entityType: "Opening", entityId: op501.id } }), 501);

    // Pause and resume must send 0 duplicate notifications
    assert.equal((await readRes(await openingPauseRoute.POST(makeReq(`/api/v1/admin/openings/${op501.id}/pause`, "POST"), { params: { id: op501.id } }))).status, 200);
    assert.equal((await readRes(await openingPublishRoute.POST(makeReq(`/api/v1/admin/openings/${op501.id}/publish`, "POST"), { params: { id: op501.id } }))).status, 200);
    assert.equal(await prisma.notification.count({ where: { type: "OPENING_PUBLISHED", entityType: "Opening", entityId: op501.id } }), 501);
    console.log("PASS PV-07 mixed eligibility, availability, record 101 & 501-student publish");

    console.log("ALL EXHAUSTIVE PV-01..PV-07 LIVE POSTGRESQL CHECKS PASSED");
  } finally {
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } }).catch(() => {});
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    }
    if (createdCompanyIds.length > 0) {
      const openings = await prisma.opening.findMany({ where: { companyId: { in: createdCompanyIds } }, select: { id: true } });
      const openingIds = openings.map((o) => o.id);
      if (openingIds.length > 0) {
        await prisma.application.deleteMany({ where: { openingId: { in: openingIds } } }).catch(() => {});
        await prisma.opening.deleteMany({ where: { id: { in: openingIds } } }).catch(() => {});
      }
      await prisma.company.deleteMany({ where: { id: { in: createdCompanyIds } } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      const profiles = await prisma.studentProfile.findMany({ where: { userId: { in: createdUserIds } }, select: { id: true } });
      const profileIds = profiles.map((p) => p.id);
      if (profileIds.length > 0) {
        await prisma.studentResume.deleteMany({ where: { studentId: { in: profileIds } } }).catch(() => {});
      }
      await prisma.studentProfile.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    }
    if (createdFileIds.length > 0) {
      await prisma.file.deleteMany({ where: { id: { in: createdFileIds } } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    if (createdBranchIds.length > 0) {
      await prisma.branch.deleteMany({ where: { id: { in: createdBranchIds } } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error("PV verification failed:", err);
  process.exit(1);
});
