import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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
        source: `export async function currentUser() { return globalThis.__SHIVAM_INT_CLERK__ ?? null; }`,
      };
    }
    return nextLoad(url, context);
  },
});

function setClerkUser(user) {
  globalThis.__SHIVAM_INT_CLERK__ = user;
}

function makeRequest(urlPath, method = "GET", body = undefined) {
  const url = new URL(`http://127.0.0.1:3000${urlPath}`);
  const req = new Request(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  Object.defineProperty(req, "nextUrl", { value: url });
  return req;
}

async function readResponse(response) {
  return { status: response.status, json: await response.json() };
}

async function run() {
  const { prisma } = await import("../src/lib/prisma.js");
  const notifListRoute = await import("../src/app/api/v1/student/notifications/route.js");
  const notifReadRoute = await import("../src/app/api/v1/student/notifications/[id]/read/route.js");
  const notifReadAllRoute = await import("../src/app/api/v1/student/notifications/read-all/route.js");
  const auditListRoute = await import("../src/app/api/v1/admin/audit-logs/route.js");
  const companiesRoute = await import("../src/app/api/v1/admin/companies/route.js");
  const openingsRoute = await import("../src/app/api/v1/admin/openings/route.js");
  const openingPublishRoute = await import("../src/app/api/v1/admin/openings/[id]/publish/route.js");
  const applyRoute = await import("../src/app/api/v1/student/openings/[id]/apply/route.js");
  const verifyRoute = await import("../src/app/api/v1/admin/applications/[id]/verify/route.js");
  const interviewRoute = await import("../src/app/api/v1/admin/interviews/route.js");

  const runId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const createdUserIds = [];
  const createdCompanyIds = [];
  const createdFileIds = [];
  let createdBranchId = null;

  try {
    const branch = await prisma.branch.create({
      data: { name: `Integration Branch ${runId}`, code: `INT${runId.slice(-5)}`, isActive: true },
    });
    createdBranchId = branch.id;

    const makeClerk = (tag, email) => ({
      id: `clerk_shivam_${tag}_${runId}`,
      firstName: tag,
      lastName: "Test",
      emailAddresses: [{ id: "e1", emailAddress: email }],
      primaryEmailAddressId: "e1",
    });

    const adminClerk = makeClerk("admin", `shivam.admin.${runId}@mnnit.ac.in`);
    const superAdminClerk = makeClerk("super", `shivam.super.${runId}@mnnit.ac.in`);
    const hrClerk = makeClerk("hr", `shivam.hr.${runId}@mnnit.ac.in`);
    const studentAClerk = makeClerk("s1", `shivam.s1.${runId}@mnnit.ac.in`);
    const studentBClerk = makeClerk("s2", `shivam.s2.${runId}@mnnit.ac.in`);

    const [adminUser, superAdminUser, hrUser, s1User, s2User] = await Promise.all([
      prisma.user.create({ data: { clerkUserId: adminClerk.id, email: adminClerk.emailAddresses[0].emailAddress, role: "ADMIN", accountStatus: "ACTIVE" } }),
      prisma.user.create({ data: { clerkUserId: superAdminClerk.id, email: superAdminClerk.emailAddresses[0].emailAddress, role: "SUPER_ADMIN", accountStatus: "ACTIVE" } }),
      prisma.user.create({ data: { clerkUserId: hrClerk.id, email: hrClerk.emailAddresses[0].emailAddress, role: "HR", accountStatus: "ACTIVE" } }),
      prisma.user.create({ data: { clerkUserId: studentAClerk.id, email: studentAClerk.emailAddresses[0].emailAddress, role: "STUDENT", accountStatus: "ACTIVE" } }),
      prisma.user.create({ data: { clerkUserId: studentBClerk.id, email: studentBClerk.emailAddresses[0].emailAddress, role: "STUDENT", accountStatus: "ACTIVE" } }),
    ]);
    createdUserIds.push(adminUser.id, superAdminUser.id, hrUser.id, s1User.id, s2User.id);

    const s1Profile = await prisma.studentProfile.create({
      data: {
        userId: s1User.id,
        enrollmentNumber: `INT${runId.slice(-6)}A`,
        fullName: "Integration Student A",
        phone: "9876543210",
        branchId: branch.id,
        batchYear: 2027,
        currentSemester: 6,
        profileCompleted: true,
        academics: {
          create: {
            qualification: "UG",
            institution: "MNNIT",
            boardOrUniversity: "MNNIT",
            passingYear: 2027,
            percentageOrCgpa: 8.6,
            backlogs: 0,
            verificationStatus: "VERIFIED",
          },
        },
      },
    });

    const s1File = await prisma.file.create({
      data: {
        storageKey: `resumes/${s1Profile.id}/int-${runId}.pdf`,
        originalName: "resume.pdf",
        mimeType: "application/pdf",
        sizeBytes: BigInt(102400),
        uploadedBy: s1User.id,
      },
    });
    createdFileIds.push(s1File.id);

    const s1Resume = await prisma.studentResume.create({
      data: { studentId: s1Profile.id, fileId: s1File.id, title: "Default CV", isDefault: true },
    });

    // 1. Admin creates company & publishes opening -> triggers audit + OPENING_PUBLISHED notification
    setClerkUser(adminClerk);
    const compRes = await readResponse(
      await companiesRoute.POST(makeRequest("/api/v1/admin/companies", "POST", { name: `IntCorp ${runId}` }))
    );
    assert.equal(compRes.status, 201);
    const companyId = compRes.json.data.company.id;
    createdCompanyIds.push(companyId);

    const openRes = await readResponse(
      await openingsRoute.POST(
        makeRequest("/api/v1/admin/openings", "POST", {
          companyId,
          title: "Integration Engineer",
          description: "End-to-end integration verification role.",
          employmentType: "INTERN",
          workMode: "HYBRID",
          minCgpa: 7.0,
          maxBacklogs: 0,
          eligibleBatchYears: [2027],
          eligibleBranchIds: [branch.id],
          deadline: "2030-01-01",
        })
      )
    );
    assert.equal(openRes.status, 201);
    const openingId = openRes.json.data.opening.id;

    const pubRes = await readResponse(
      await openingPublishRoute.POST(makeRequest(`/api/v1/admin/openings/${openingId}/publish`, "POST"), {
        params: { id: openingId },
      })
    );
    assert.equal(pubRes.status, 200);

    // 2. Student A applies, Admin verifies & schedules interview -> triggers notifications + audit logs
    setClerkUser(studentAClerk);
    const applyRes = await readResponse(
      await applyRoute.POST(
        makeRequest(`/api/v1/student/openings/${openingId}/apply`, "POST", { resumeId: s1Resume.id }),
        { params: { id: openingId } }
      )
    );
    assert.equal(applyRes.status, 201);
    const applicationId = applyRes.json.data.application.id;

    setClerkUser(adminClerk);
    const verRes = await readResponse(
      await verifyRoute.POST(
        makeRequest(`/api/v1/admin/applications/${applicationId}/verify`, "POST", { outcome: "VERIFIED" }),
        { params: { id: applicationId } }
      )
    );
    assert.equal(verRes.status, 200);

    const intRes = await readResponse(
      await interviewRoute.POST(
        makeRequest("/api/v1/admin/interviews", "POST", {
          applicationId,
          title: "Technical Round 1",
          scheduledAt: "2030-01-05T10:00:00.000Z",
          mode: "ONLINE",
          meetingLink: "https://meet.example.com/int",
        })
      )
    );
    assert.equal(intRes.status, 201);

    // 3. Student A lists notifications, filters, marks one read, tests IDOR from Student B, then read-all
    setClerkUser(studentAClerk);
    const listAll = await readResponse(await notifListRoute.GET(makeRequest("/api/v1/student/notifications")));
    assert.equal(listAll.status, 200);
    assert.ok(listAll.json.data.total >= 4);
    assert.equal(listAll.json.data.unreadCount, listAll.json.data.total);

    const listFiltered = await readResponse(
      await notifListRoute.GET(makeRequest("/api/v1/student/notifications?isRead=false&type=INTERVIEW_SCHEDULED"))
    );
    assert.equal(listFiltered.status, 200);
    assert.equal(listFiltered.json.data.items.length, 1);
    const targetNotifId = listFiltered.json.data.items[0].id;

    // Student B cannot mark Student A's notification read (IDOR -> 403)
    setClerkUser(studentBClerk);
    const idorRes = await readResponse(
      await notifReadRoute.PATCH(makeRequest(`/api/v1/student/notifications/${targetNotifId}/read`, "PATCH"), {
        params: { id: targetNotifId },
      })
    );
    assert.equal(idorRes.status, 403);

    // Student A marks one read -> unreadCount decrements
    setClerkUser(studentAClerk);
    const readOne = await readResponse(
      await notifReadRoute.PATCH(makeRequest(`/api/v1/student/notifications/${targetNotifId}/read`, "PATCH"), {
        params: { id: targetNotifId },
      })
    );
    assert.equal(readOne.status, 200);
    assert.equal(readOne.json.data.notification.isRead, true);

    const readAll = await readResponse(await notifReadAllRoute.POST());
    assert.equal(readAll.status, 200);
    assert.ok(readAll.json.data.updatedCount >= 3);

    const afterReadAll = await readResponse(
      await notifListRoute.GET(makeRequest("/api/v1/student/notifications?isRead=false"))
    );
    assert.equal(afterReadAll.status, 200);
    assert.equal(afterReadAll.json.data.unreadCount, 0);
    assert.equal(afterReadAll.json.data.items.length, 0);

    // 4. Audit logs API RBAC + filtering + pagination
    setClerkUser(null);
    assert.equal((await readResponse(await auditListRoute.GET(makeRequest("/api/v1/admin/audit-logs")))).status, 401);

    setClerkUser(studentAClerk);
    assert.equal((await readResponse(await auditListRoute.GET(makeRequest("/api/v1/admin/audit-logs")))).status, 403);

    setClerkUser(hrClerk);
    assert.equal((await readResponse(await auditListRoute.GET(makeRequest("/api/v1/admin/audit-logs")))).status, 403);

    setClerkUser(adminClerk);
    const auditAdmin = await readResponse(
      await auditListRoute.GET(
        makeRequest(`/api/v1/admin/audit-logs?actorId=${adminUser.id}&entityType=Opening&entityId=${openingId}&page=1&pageSize=10`)
      )
    );
    assert.equal(auditAdmin.status, 200);
    assert.equal(auditAdmin.json.data.total, 2); // OPENING_CREATED + OPENING_PUBLISHED

    setClerkUser(superAdminClerk);
    const auditSuper = await readResponse(
      await auditListRoute.GET(makeRequest(`/api/v1/admin/audit-logs?action=INTERVIEW_SCHEDULED&actorId=${adminUser.id}`))
    );
    assert.equal(auditSuper.status, 200);
    assert.equal(auditSuper.json.data.total, 1);

    console.log("SHIVAM LIVE POSTGRESQL INTEGRATION CHECKS PASSED");
  } finally {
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
    if (createdBranchId) {
      await prisma.branch.deleteMany({ where: { id: createdBranchId } }).catch(() => {});
    }
    await prisma.$disconnect();
    process.exit(0);
  }
}

run().catch((err) => {
  console.error("Shivam integration test failed:", err);
  process.exit(1);
});
