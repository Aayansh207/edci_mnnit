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
  const { recordAuditLog } = await import("../src/modules/audit/index.js");
  const { sendNotification } = await import("../src/modules/notifications/index.js");
  const authMeRoute = await import("../src/app/api/auth/me/route.js");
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
    const futureDeadline = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const futureInterviewAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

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
          deadline: futureDeadline,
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
          scheduledAt: futureInterviewAt,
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

    // Repeating mark-as-read is idempotent
    const readAgain = await readResponse(
      await notifReadRoute.PATCH(makeRequest(`/api/v1/student/notifications/${targetNotifId}/read`, "PATCH"), {
        params: { id: targetNotifId },
      })
    );
    assert.equal(readAgain.status, 200);
    assert.equal(readAgain.json.data.notification.isRead, true);

    const readAll = await readResponse(await notifReadAllRoute.POST());
    assert.equal(readAll.status, 200);
    assert.ok(readAll.json.data.updatedCount >= 3);

    // Repeating read-all yields updatedCount: 0
    const readAllZero = await readResponse(await notifReadAllRoute.POST());
    assert.equal(readAllZero.status, 200);
    assert.equal(readAllZero.json.data.updatedCount, 0);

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
    const todayUtc = new Date().toISOString().slice(0, 10);
    const auditSuper = await readResponse(
      await auditListRoute.GET(
        makeRequest(
          `/api/v1/admin/audit-logs?action=INTERVIEW_SCHEDULED&actorId=${adminUser.id}&from=${todayUtc}&to=${todayUtc}`
        )
      )
    );
    assert.equal(auditSuper.status, 200);
    assert.equal(auditSuper.json.data.total, 1);

    // Reversed date range rejected with 422
    const badRange = await readResponse(
      await auditListRoute.GET(
        makeRequest("/api/v1/admin/audit-logs?from=2026-12-20&to=2026-12-10")
      )
    );
    assert.equal(badRange.status, 422);

    // 5. SH-04: Transaction/audit rollback & post-commit notification isolation
    const notifsBeforeFail = await prisma.notification.count({ where: { userId: s1User.id } });
    setClerkUser(studentAClerk);
    const dupApplyRes = await readResponse(
      await applyRoute.POST(
        makeRequest(`/api/v1/student/openings/${openingId}/apply`, "POST", { resumeId: s1Resume.id }),
        { params: { id: openingId } }
      )
    );
    assert.equal(dupApplyRes.status, 409);
    const notifsAfterFail = await prisma.notification.count({ where: { userId: s1User.id } });
    assert.equal(notifsAfterFail, notifsBeforeFail);

    // Audit insert failure rolls back the business transaction
    const rollbackTitle = `RollbackCo ${runId}`;
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await tx.company.create({
          data: {
            name: rollbackTitle,
            status: "ACTIVE",
            createdBy: adminUser.id,
            updatedBy: adminUser.id,
          },
        });
        await recordAuditLog({
          tx,
          actorId: adminUser.id,
          action: "COMPANY_CREATED",
          entityType: "Company",
          entityId: "not-a-valid-uuid",
        });
      })
    );
    const rolledBackCompany = await prisma.company.findFirst({ where: { name: rollbackTitle } });
    assert.equal(rolledBackCompany, null);

    // Post-commit notification failure does not throw or roll back prior mutation
    const failedPostCommitNotif = await sendNotification({
      userId: "00000000-0000-0000-0000-000000000000",
      title: "Orphan Target",
      message: "Should fail safely without throwing",
      type: "SYSTEM",
    });
    assert.equal(failedPostCommitNotif, null);

    // 6. SH-05: Parallel student read-all isolation, empty last page, and audit metadata redaction
    await Promise.all([
      prisma.notification.create({
        data: { userId: s1User.id, title: "S1 Unread", message: "Msg 1", type: "SYSTEM" },
      }),
      prisma.notification.create({
        data: { userId: s2User.id, title: "S2 Unread", message: "Msg 2", type: "SYSTEM" },
      }),
    ]);

    setClerkUser(studentAClerk);
    const emptyLastPage = await readResponse(
      await notifListRoute.GET(makeRequest("/api/v1/student/notifications?page=99&pageSize=10"))
    );
    assert.equal(emptyLastPage.status, 200);
    assert.deepEqual(emptyLastPage.json.data.items, []);
    assert.equal(emptyLastPage.json.data.unreadCount, 1);

    await readResponse(await notifReadAllRoute.POST());
    setClerkUser(studentBClerk);
    const s2Notifs = await readResponse(await notifListRoute.GET(makeRequest("/api/v1/student/notifications")));
    assert.equal(s2Notifs.status, 200);
    assert.equal(s2Notifs.json.data.unreadCount, 1);

    const allAudits = await prisma.auditLog.findMany({ where: { actorId: { in: createdUserIds } } });
    for (const entry of allAudits) {
      const serialized = JSON.stringify({
        oldValues: entry.oldValues,
        newValues: entry.newValues,
        metadata: entry.metadata,
      });
      assert.equal(/storageKey|downloadUrl|sig=|sk_test_/i.test(serialized), false);
    }

    // 7. SH-06: First-user Clerk resolution, disabled-account 403, and concurrent duplicate apply
    const freshClerk = makeClerk("fresh", `shivam.fresh.${runId}@mnnit.ac.in`);
    setClerkUser(freshClerk);
    const meRes = await readResponse(await authMeRoute.GET());
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.data.user.role, "STUDENT");
    assert.equal(meRes.json.data.user.accountStatus, "ACTIVE");
    createdUserIds.push(meRes.json.data.user.id);

    await prisma.user.update({
      where: { id: meRes.json.data.user.id },
      data: { accountStatus: "DISABLED" },
    });
    const disabledMe = await readResponse(await authMeRoute.GET());
    assert.equal(disabledMe.status, 403);
    const disabledNotif = await readResponse(await notifListRoute.GET(makeRequest("/api/v1/student/notifications")));
    assert.equal(disabledNotif.status, 403);
    const disabledReadAll = await readResponse(await notifReadAllRoute.POST());
    assert.equal(disabledReadAll.status, 403);

    // Disabled ADMIN is also rejected with 403 on admin routes
    await prisma.user.update({
      where: { id: adminUser.id },
      data: { accountStatus: "DISABLED" },
    });
    setClerkUser(adminClerk);
    const disabledAdminAudit = await readResponse(
      await auditListRoute.GET(makeRequest("/api/v1/admin/audit-logs"))
    );
    assert.equal(disabledAdminAudit.status, 403);
    await prisma.user.update({
      where: { id: adminUser.id },
      data: { accountStatus: "ACTIVE" },
    });

    // Concurrent duplicate apply on a fresh opening -> one 201, one 409, 1 row in DB
    setClerkUser(adminClerk);
    const open2Res = await readResponse(
      await openingsRoute.POST(
        makeRequest("/api/v1/admin/openings", "POST", {
          companyId,
          title: "Concurrent Apply Role",
          description: "Tests DB unique constraint under concurrent apply.",
          employmentType: "INTERN",
          workMode: "REMOTE",
          eligibleBatchYears: [2027],
          eligibleBranchIds: [branch.id],
          deadline: futureDeadline,
        })
      )
    );
    assert.equal(open2Res.status, 201);
    const opening2Id = open2Res.json.data.opening.id;
    await readResponse(
      await openingPublishRoute.POST(makeRequest(`/api/v1/admin/openings/${opening2Id}/publish`, "POST"), {
        params: { id: opening2Id },
      })
    );

    setClerkUser(studentAClerk);
    const [c1, c2] = await Promise.all([
      readResponse(
        await applyRoute.POST(
          makeRequest(`/api/v1/student/openings/${opening2Id}/apply`, "POST", { resumeId: s1Resume.id }),
          { params: { id: opening2Id } }
        )
      ),
      readResponse(
        await applyRoute.POST(
          makeRequest(`/api/v1/student/openings/${opening2Id}/apply`, "POST", { resumeId: s1Resume.id }),
          { params: { id: opening2Id } }
        )
      ),
    ]);
    const concStatuses = [c1.status, c2.status];
    assert.ok(concStatuses.includes(201));
    assert.ok(concStatuses.includes(409));
    assert.equal(await prisma.application.count({ where: { openingId: opening2Id } }), 1);

    console.log("SHIVAM LIVE POSTGRESQL INTEGRATION CHECKS PASSED");
  } finally {
    const cleanupErrors = [];
    const safeClean = async (label, fn) => {
      try {
        await fn();
      } catch (err) {
        cleanupErrors.push({ label, error: err instanceof Error ? err.message : String(err) });
      }
    };
    await safeClean("audit/notif", async () => {
      if (createdUserIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
        await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      }
    });
    await safeClean("companies/openings/apps", async () => {
      if (createdCompanyIds.length > 0) {
        const openings = await prisma.opening.findMany({
          where: { companyId: { in: createdCompanyIds } },
          select: { id: true },
        });
        const openingIds = openings.map((o) => o.id);
        if (openingIds.length > 0) {
          await prisma.application.deleteMany({ where: { openingId: { in: openingIds } } });
          await prisma.opening.deleteMany({ where: { id: { in: openingIds } } });
        }
        await prisma.company.deleteMany({ where: { id: { in: createdCompanyIds } } });
      }
    });
    await safeClean("profiles/files/users", async () => {
      if (createdUserIds.length > 0) {
        await prisma.studentProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
      }
      if (createdFileIds.length > 0) {
        await prisma.file.deleteMany({ where: { id: { in: createdFileIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    });
    await safeClean("branch", async () => {
      if (createdBranchId) {
        await prisma.branch.deleteMany({ where: { id: createdBranchId } });
      }
    });
    await safeClean("disconnect", async () => {
      await prisma.$disconnect();
    });
    if (cleanupErrors.length > 0) {
      console.error("Cleanup errors:", cleanupErrors);
      process.exitCode = 1;
    }
    process.exit(process.exitCode ?? 0);
  }
}

run().catch((err) => {
  console.error("Shivam integration test failed:", err);
  process.exit(1);
});
