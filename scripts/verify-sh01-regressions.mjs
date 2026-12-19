import "dotenv/config";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dbUrl = process.env.DATABASE_URL || "";
const isExplicitTestDb =
  process.env.ALLOW_SH01_DB_TEST === "1" || /(_test|\/test\b|test_db)/i.test(dbUrl);

if (!dbUrl || !isExplicitTestDb) {
  console.error(
    "Refusing to run SH-01 DB regression script: DATABASE_URL must explicitly point to a disposable test database (or set ALLOW_SH01_DB_TEST=1)."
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
        source: `export async function currentUser() { return globalThis.__SH01_CLERK__ ?? null; }`,
      };
    }
    return nextLoad(url, context);
  },
});

function setClerkUser(user) {
  globalThis.__SH01_CLERK__ = user;
}

function makeRequest(urlPath, method = "GET", body = undefined) {
  const url = new URL(`http://127.0.0.1:3000${urlPath}`);
  const rawBody =
    typeof body === "string" ? body : body !== undefined ? JSON.stringify(body) : undefined;
  const req = new Request(url, {
    method,
    headers: rawBody !== undefined ? { "Content-Type": "application/json" } : {},
    body: rawBody,
  });
  Object.defineProperty(req, "nextUrl", { value: url });
  return req;
}

async function readResponse(response) {
  return { status: response.status, json: await response.json() };
}

const EXPECTED_STATE_BY_ID = {
  "PV-01": "status remains INACTIVE; 0 visible openings",
  "PV-02": "eligibleBatchYears=[2027], branch preserved, 0 criteria audits",
  "PB-01": "backlogs=3 preserved on institution edit; explicit 0 sets 0",
  "PB-02": "score 55 vs minCgpa 8.5 is not ELIGIBLE",
  "PB-03": "seed.js idempotent with active stable branch IDs",
  "PB-04": "unverified draft resume not selectable; 0 applications created",
  "AA-01": "missing prod storage leaves File/StudentResume counts & default unchanged",
  "PV-04": "parent transitions out of INTERVIEW_SCHEDULED with matching history & audit",
  "MALFORMED-WITHDRAWAL": "400 BAD_REQUEST; application status unchanged",
  "OVERLAPPING-STATUS-EDITS": "one 200, one 409; exactly 1 history & 1 audit row",
  "STALE-ELIGIBILITY-OVERRIDE": "override snapshot & AuditLog match; academics unchanged",
};

function formatActualFailure(error) {
  if (error && typeof error === "object" && "actual" in error && "expected" in error) {
    return `actual=${JSON.stringify(error.actual)} (expected=${JSON.stringify(error.expected)})`;
  }
  const msg = error instanceof Error ? error.message : String(error);
  return msg.split("\n")[0].slice(0, 120);
}

async function runCase(results, id, owner, fn) {
  const expected = EXPECTED_STATE_BY_ID[id] || "passes assertions";
  try {
    await fn();
    results.push({ id, owner, status: "PASS", expected, actual: "matched expected" });
  } catch (error) {
    results.push({
      id,
      owner,
      status: "FAIL",
      expected,
      actual: formatActualFailure(error),
    });
  }
}

async function run() {
  const { prisma } = await import("../src/lib/prisma.js");
  const companyIdRoute = await import("../src/app/api/v1/admin/companies/[id]/route.js");
  const openingIdRoute = await import("../src/app/api/v1/admin/openings/[id]/route.js");
  const academicIdRoute = await import("../src/app/api/v1/student/academics/[id]/route.js");
  const resumesRoute = await import("../src/app/api/v1/student/resumes/route.js");
  const eligibilityRoute = await import("../src/app/api/v1/student/openings/[id]/eligibility/route.js");
  const studentOpeningsRoute = await import("../src/app/api/v1/student/openings/route.js");
  const studentOpeningIdRoute = await import("../src/app/api/v1/student/openings/[id]/route.js");
  const applyRoute = await import("../src/app/api/v1/student/openings/[id]/apply/route.js");
  const studentAppIdRoute = await import("../src/app/api/v1/student/applications/[id]/route.js");
  const withdrawRoute = await import("../src/app/api/v1/student/applications/[id]/withdraw/route.js");
  const appStatusRoute = await import("../src/app/api/v1/admin/applications/[id]/status/route.js");
  const overrideRoute = await import("../src/app/api/v1/admin/applications/[id]/eligibility-override/route.js");
  const interviewRoute = await import("../src/app/api/v1/admin/interviews/route.js");
  const interviewIdRoute = await import("../src/app/api/v1/admin/interviews/[id]/route.js");
  const feedbackRoute = await import("../src/app/api/v1/admin/interviews/[id]/feedback/route.js");

  const runId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const createdUserIds = [];
  const createdCompanyIds = [];
  const createdBranchIds = [];
  const results = [];
  const cleanupErrors = [];

  async function cleanupStep(label, fn) {
    try {
      await fn();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      cleanupErrors.push({ label, error: msg });
      console.error(`[CLEANUP_ERROR] ${label}:`, error);
    }
  }

  try {
    const branch = await prisma.branch.create({
      data: { name: `SH01 Branch ${runId}`, code: `SH1${runId.slice(-5)}`, isActive: true },
    });
    createdBranchIds.push(branch.id);

    const makeClerk = (tag, email) => ({
      id: `clerk_sh01_${tag}_${runId}`,
      firstName: tag,
      lastName: "SH01",
      emailAddresses: [{ id: "e1", emailAddress: email }],
      primaryEmailAddressId: "e1",
    });

    const adminClerk = makeClerk("admin", `sh01.admin.${runId}@mnnit.ac.in`);
    const s1Clerk = makeClerk("s1", `sh01.s1.${runId}@mnnit.ac.in`);
    const s2Clerk = makeClerk("s2", `sh01.s2.${runId}@mnnit.ac.in`);
    const s3Clerk = makeClerk("s3", `sh01.s3.${runId}@mnnit.ac.in`);

    const [adminUser, s1User, s2User, s3User] = await Promise.all([
      prisma.user.create({
        data: {
          clerkUserId: adminClerk.id,
          email: adminClerk.emailAddresses[0].emailAddress,
          role: "ADMIN",
          accountStatus: "ACTIVE",
        },
      }),
      prisma.user.create({
        data: {
          clerkUserId: s1Clerk.id,
          email: s1Clerk.emailAddresses[0].emailAddress,
          role: "STUDENT",
          accountStatus: "ACTIVE",
        },
      }),
      prisma.user.create({
        data: {
          clerkUserId: s2Clerk.id,
          email: s2Clerk.emailAddresses[0].emailAddress,
          role: "STUDENT",
          accountStatus: "ACTIVE",
        },
      }),
      prisma.user.create({
        data: {
          clerkUserId: s3Clerk.id,
          email: s3Clerk.emailAddresses[0].emailAddress,
          role: "STUDENT",
          accountStatus: "ACTIVE",
        },
      }),
    ]);
    createdUserIds.push(adminUser.id, s1User.id, s2User.id, s3User.id);

    // Isolated Student Profiles:
    // s1Profile -> PV-04, MALFORMED-WITHDRAWAL, OVERLAPPING-STATUS-EDITS, PB-04, AA-01
    // s2Profile -> PB-02 (isolated 55 score academic record)
    // s3Profile -> PB-01 (isolated 3 backlogs academic records) & STALE-ELIGIBILITY-OVERRIDE
    const [s1Profile, s2Profile, s3Profile] = await Promise.all([
      prisma.studentProfile.create({
        data: {
          userId: s1User.id,
          enrollmentNumber: `SH01A${runId.slice(-5)}`,
          fullName: "SH01 Student A",
          phone: "9876543210",
          branchId: branch.id,
          batchYear: 2027,
          currentSemester: 6,
          profileCompleted: true,
        },
      }),
      prisma.studentProfile.create({
        data: {
          userId: s2User.id,
          enrollmentNumber: `SH01B${runId.slice(-5)}`,
          fullName: "SH01 Student B",
          phone: "9876543211",
          branchId: branch.id,
          batchYear: 2027,
          currentSemester: 6,
          profileCompleted: true,
        },
      }),
      prisma.studentProfile.create({
        data: {
          userId: s3User.id,
          enrollmentNumber: `SH01C${runId.slice(-5)}`,
          fullName: "SH01 Student C",
          phone: "9876543212",
          branchId: branch.id,
          batchYear: 2027,
          currentSemester: 6,
          profileCompleted: true,
        },
      }),
    ]);

    const s1File = await prisma.file.create({
      data: {
        storageKey: `resumes/${s1Profile.id}/verified-${runId}.pdf`,
        originalName: "verified.pdf",
        mimeType: "application/pdf",
        sizeBytes: BigInt(102400),
        uploadedBy: s1User.id,
      },
    });
    const verifiedResume = await prisma.studentResume.create({
      data: { studentId: s1Profile.id, fileId: s1File.id, title: "Verified CV", isDefault: true },
    });

    const s3File = await prisma.file.create({
      data: {
        storageKey: `resumes/${s3Profile.id}/s3-${runId}.pdf`,
        originalName: "s3.pdf",
        mimeType: "application/pdf",
        sizeBytes: BigInt(102400),
        uploadedBy: s3User.id,
      },
    });
    const s3Resume = await prisma.studentResume.create({
      data: { studentId: s3Profile.id, fileId: s3File.id, title: "S3 CV", isDefault: true },
    });

    const futureDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // PV-01: Inactive company, edit description only -> must remain INACTIVE & no newly visible opening
    await runCase(results, "PV-01", "Pravesh", async () => {
      const company = await prisma.company.create({
        data: {
          name: `InactiveCo ${runId}`,
          status: "INACTIVE",
          adminNotes: "Confidential admin note",
          contactEmail: "secret@inactive.example",
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
        },
      });
      createdCompanyIds.push(company.id);

      await prisma.opening.create({
        data: {
          companyId: company.id,
          title: "Hidden Role",
          description: "Should stay hidden while company is INACTIVE",
          employmentType: "INTERN",
          workMode: "REMOTE",
          deadline: futureDeadline,
          status: "PUBLISHED",
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
        },
      });

      setClerkUser(adminClerk);
      const res = await readResponse(
        await companyIdRoute.PATCH(
          makeRequest(`/api/v1/admin/companies/${company.id}`, "PATCH", { description: "Edited only" }),
          { params: { id: company.id } }
        )
      );
      assert.equal(res.status, 200);

      const persisted = await prisma.company.findUnique({ where: { id: company.id } });
      assert.equal(persisted?.status, "INACTIVE");

      setClerkUser(s1Clerk);
      const visible = await readResponse(await studentOpeningsRoute.GET(makeRequest("/api/v1/student/openings")));
      assert.equal(visible.status, 200);
      assert.equal(
        visible.json.data.items.some((item) => item.companyId === company.id),
        false
      );
    });

    // Shared active company for independent openings
    const activeCompany = await prisma.company.create({
      data: {
        name: `ActiveCo ${runId}`,
        status: "ACTIVE",
        adminNotes: "Internal company note",
        contactPerson: "Hidden Contact",
        contactEmail: "hr@active.example",
        contactPhone: "9999999999",
        createdBy: adminUser.id,
        updatedBy: adminUser.id,
      },
    });
    createdCompanyIds.push(activeCompany.id);

    // PV-02: Opening with 1 branch and 2027 batch, edit title only -> preserve restrictions & no criteria audit
    await runCase(results, "PV-02", "Pravesh", async () => {
      const opening = await prisma.opening.create({
        data: {
          companyId: activeCompany.id,
          title: "Original Title",
          description: "Opening description",
          employmentType: "INTERN",
          workMode: "ONSITE",
          eligibleBatchYears: [2027],
          deadline: futureDeadline,
          status: "PUBLISHED",
          publishedAt: new Date(),
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
          eligibleBranches: { create: [{ branchId: branch.id }] },
        },
      });

      setClerkUser(adminClerk);
      const res = await readResponse(
        await openingIdRoute.PATCH(
          makeRequest(`/api/v1/admin/openings/${opening.id}`, "PATCH", { title: "Renamed Title" }),
          { params: { id: opening.id } }
        )
      );
      assert.equal(res.status, 200);

      const persisted = await prisma.opening.findUnique({
        where: { id: opening.id },
        include: { eligibleBranches: true },
      });
      assert.deepEqual(persisted?.eligibleBatchYears, [2027]);
      assert.deepEqual(
        persisted?.eligibleBranches.map((b) => b.branchId),
        [branch.id]
      );

      const criteriaAudits = await prisma.auditLog.count({
        where: { entityId: opening.id, action: "OPENING_ELIGIBILITY_MODIFIED" },
      });
      assert.equal(criteriaAudits, 0);
    });

    // PB-01 (isolated fixtures): editing institution preserves 3 backlogs; explicit 0 updates to 0
    await runCase(results, "PB-01", "Prabhat", async () => {
      const academicPartial = await prisma.studentAcademic.create({
        data: {
          studentId: s3Profile.id,
          qualification: "UG",
          institution: "MNNIT",
          boardOrUniversity: "MNNIT",
          passingYear: 2027,
          percentageOrCgpa: 8.1,
          backlogs: 3,
          verificationStatus: "VERIFIED",
        },
      });
      const academicZero = await prisma.studentAcademic.create({
        data: {
          studentId: s3Profile.id,
          qualification: "DIPLOMA",
          institution: "MNNIT",
          boardOrUniversity: "MNNIT",
          passingYear: 2024,
          percentageOrCgpa: 8.1,
          backlogs: 3,
          verificationStatus: "VERIFIED",
        },
      });

      setClerkUser(s3Clerk);
      const editZero = await readResponse(
        await academicIdRoute.PATCH(
          makeRequest(`/api/v1/student/academics/${academicZero.id}`, "PATCH", { backlogs: 0 }),
          { params: { id: academicZero.id } }
        )
      );
      assert.equal(editZero.status, 200);
      const afterZero = await prisma.studentAcademic.findUnique({ where: { id: academicZero.id } });
      assert.equal(afterZero?.backlogs, 0);

      const editInst = await readResponse(
        await academicIdRoute.PATCH(
          makeRequest(`/api/v1/student/academics/${academicPartial.id}`, "PATCH", {
            institution: "MNNIT Prayagraj",
          }),
          { params: { id: academicPartial.id } }
        )
      );
      assert.equal(editInst.status, 200);
      const afterInst = await prisma.studentAcademic.findUnique({ where: { id: academicPartial.id } });
      assert.equal(afterInst?.backlogs, 3);
    });

    // PB-02 (isolated s2Profile): saved score 55 vs minCgpa 8.5 -> must not return ELIGIBLE
    await runCase(results, "PB-02", "Prabhat", async () => {
      await prisma.studentAcademic.create({
        data: {
          studentId: s2Profile.id,
          qualification: "UG",
          institution: "MNNIT",
          boardOrUniversity: "MNNIT",
          passingYear: 2027,
          percentageOrCgpa: 55,
          backlogs: 0,
          verificationStatus: "VERIFIED",
        },
      });

      const opening = await prisma.opening.create({
        data: {
          companyId: activeCompany.id,
          title: "CGPA Gate Role",
          description: "Checks CGPA vs percentage unit mismatch",
          employmentType: "FULL_TIME",
          workMode: "HYBRID",
          minCgpa: 8.5,
          maxBacklogs: 5,
          eligibleBatchYears: [2027],
          deadline: futureDeadline,
          status: "PUBLISHED",
          publishedAt: new Date(),
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
          eligibleBranches: { create: [{ branchId: branch.id }] },
        },
      });

      setClerkUser(s2Clerk);
      const res = await readResponse(
        await eligibilityRoute.GET(makeRequest(`/api/v1/student/openings/${opening.id}/eligibility`), {
          params: { id: opening.id },
        })
      );
      assert.equal(res.status, 200);
      assert.notEqual(res.json.data.status, "ELIGIBLE");
    });

    // PB-03: Run actual prisma/seed.js twice and assert active, stable IDs + track newly created branches
    await runCase(results, "PB-03", "Prabhat", async () => {
      const preExisting = await prisma.branch.findMany({ select: { id: true, code: true } });
      const preExistingIds = new Set(preExisting.map((b) => b.id));

      execFileSync(process.execPath, ["prisma/seed.js"], { env: process.env, stdio: "pipe" });
      const afterFirst = await prisma.branch.findMany({
        orderBy: { code: "asc" },
        select: { id: true, code: true, isActive: true },
      });
      for (const b of afterFirst) {
        if (!preExistingIds.has(b.id)) {
          createdBranchIds.push(b.id);
        }
      }
      assert.ok(afterFirst.length >= 10);
      assert.ok(afterFirst.every((b) => b.isActive));

      execFileSync(process.execPath, ["prisma/seed.js"], { env: process.env, stdio: "pipe" });
      const afterSecond = await prisma.branch.findMany({
        orderBy: { code: "asc" },
        select: { id: true, code: true, isActive: true },
      });
      assert.deepEqual(afterSecond, afterFirst);
    });

    // PB-04: Metadata request before sending bytes -> unverified resume must not be selectable or usable to apply
    await runCase(results, "PB-04", "Prabhat", async () => {
      const opening = await prisma.opening.create({
        data: {
          companyId: activeCompany.id,
          title: "Resume Verification Role",
          description: "Requires verified uploaded resume",
          employmentType: "INTERN",
          workMode: "REMOTE",
          eligibleBatchYears: [2027],
          deadline: futureDeadline,
          status: "PUBLISHED",
          publishedAt: new Date(),
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
          eligibleBranches: { create: [{ branchId: branch.id }] },
        },
      });

      setClerkUser(s1Clerk);
      const uploadInit = await readResponse(
        await resumesRoute.POST(
          makeRequest("/api/v1/student/resumes", "POST", {
            title: "Unuploaded Draft",
            originalName: "draft.pdf",
            mimeType: "application/pdf",
            sizeBytes: 2048,
            isDefault: false,
          })
        )
      );
      assert.equal(uploadInit.status, 201);
      const draftResumeId = uploadInit.json.data.resume.id;

      const listRes = await readResponse(await resumesRoute.GET());
      assert.equal(listRes.status, 200);
      const listedDraft = listRes.json.data.resumes.find((r) => r.id === draftResumeId);
      assert.equal(listedDraft, undefined);

      const beforeAppCount = await prisma.application.count({ where: { openingId: opening.id } });
      const applyRes = await readResponse(
        await applyRoute.POST(
          makeRequest(`/api/v1/student/openings/${opening.id}/apply`, "POST", { resumeId: draftResumeId }),
          { params: { id: opening.id } }
        )
      );
      assert.notEqual(applyRes.status, 201);
      const afterAppCount = await prisma.application.count({ where: { openingId: opening.id } });
      assert.equal(afterAppCount, beforeAppCount);
    });

    // AA-01: Missing production storage rejects upload without changing File, StudentResume counts or default
    await runCase(results, "AA-01", "Aayansh / Prabhat", async () => {
      const env = /** @type {Record<string, string | undefined>} */ (process.env);
      const prevEnv = env.NODE_ENV;
      const prevEndpoint = env.STORAGE_ENDPOINT;
      const prevBucket = env.STORAGE_BUCKET;

      const beforeResumes = await prisma.studentResume.count({ where: { studentId: s1Profile.id } });
      const beforeFiles = await prisma.file.count({ where: { uploadedBy: s1User.id } });
      const beforeDefault = await prisma.studentResume.findUnique({ where: { id: verifiedResume.id } });

      try {
        env.NODE_ENV = "production";
        delete env.STORAGE_ENDPOINT;
        delete env.STORAGE_BUCKET;

        setClerkUser(s1Clerk);
        const res = await readResponse(
          await resumesRoute.POST(
            makeRequest("/api/v1/student/resumes", "POST", {
              title: "Prod Fail Resume",
              originalName: "prod.pdf",
              mimeType: "application/pdf",
              sizeBytes: 4096,
              isDefault: true,
            })
          )
        );
        assert.ok(res.status >= 400);

        const afterResumes = await prisma.studentResume.count({ where: { studentId: s1Profile.id } });
        const afterFiles = await prisma.file.count({ where: { uploadedBy: s1User.id } });
        const afterDefault = await prisma.studentResume.findUnique({ where: { id: verifiedResume.id } });
        assert.equal(afterResumes, beforeResumes);
        assert.equal(afterFiles, beforeFiles);
        assert.equal(afterDefault?.isDefault, beforeDefault?.isDefault);
      } finally {
        env.NODE_ENV = prevEnv;
        if (prevEndpoint !== undefined) env.STORAGE_ENDPOINT = prevEndpoint;
        if (prevBucket !== undefined) env.STORAGE_BUCKET = prevBucket;
      }
    });

    // PV-04 (isolated opening & application): Cancel sole interview -> parent fallback + history + audit agree
    await runCase(results, "PV-04", "Pravesh", async () => {
      const opening = await prisma.opening.create({
        data: {
          companyId: activeCompany.id,
          title: "PV04 Role",
          description: "Sole interview cancellation check",
          employmentType: "INTERN",
          workMode: "HYBRID",
          eligibleBatchYears: [2027],
          deadline: futureDeadline,
          status: "PUBLISHED",
          publishedAt: new Date(),
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
          eligibleBranches: { create: [{ branchId: branch.id }] },
        },
      });
      const appPv04 = await prisma.application.create({
        data: {
          studentId: s1Profile.id,
          openingId: opening.id,
          resumeId: verifiedResume.id,
          eligibilityStatus: "ELIGIBLE",
          status: "SHORTLISTED",
        },
      });

      setClerkUser(adminClerk);
      const createInt = await readResponse(
        await interviewRoute.POST(
          makeRequest("/api/v1/admin/interviews", "POST", {
            applicationId: appPv04.id,
            title: "Sole Round",
            scheduledAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
            mode: "ONLINE",
            meetingLink: "https://meet.example.com/sh01",
          })
        )
      );
      assert.equal(createInt.status, 201);
      const interviewId = createInt.json.data.interview.id;

      await readResponse(
        await feedbackRoute.POST(
          makeRequest(`/api/v1/admin/interviews/${interviewId}/feedback`, "POST", {
            rating: 7,
            feedback: "Internal secret feedback",
            recommendation: "HOLD",
          }),
          { params: { id: interviewId } }
        )
      );

      const cancelInt = await readResponse(
        await interviewIdRoute.PATCH(
          makeRequest(`/api/v1/admin/interviews/${interviewId}`, "PATCH", { status: "CANCELLED" }),
          { params: { id: interviewId } }
        )
      );
      assert.equal(cancelInt.status, 200);

      const persistedApp = await prisma.application.findUnique({ where: { id: appPv04.id } });
      assert.notEqual(persistedApp?.status, "INTERVIEW_SCHEDULED");

      const latestHistory = await prisma.applicationStatusHistory.findFirst({
        where: { applicationId: appPv04.id },
        orderBy: { createdAt: "desc" },
      });
      assert.equal(latestHistory?.oldStatus, "INTERVIEW_SCHEDULED");
      assert.equal(latestHistory?.newStatus, persistedApp?.status);

      const cancelAudit = await prisma.auditLog.findFirst({
        where: { entityType: "Interview", entityId: interviewId, action: "INTERVIEW_CANCELLED" },
      });
      assert.ok(cancelAudit);

      // Student-safe projection check on this opening & application
      setClerkUser(s1Clerk);
      const openRes = await readResponse(
        await studentOpeningIdRoute.GET(makeRequest(`/api/v1/student/openings/${opening.id}`), {
          params: { id: opening.id },
        })
      );
      assert.equal(openRes.status, 200);
      assert.equal("adminNotes" in openRes.json.data.opening.company, false);
      assert.equal("contactEmail" in openRes.json.data.opening.company, false);

      const appRes = await readResponse(
        await studentAppIdRoute.GET(makeRequest(`/api/v1/student/applications/${appPv04.id}`), {
          params: { id: appPv04.id },
        })
      );
      assert.equal(appRes.status, 200);
      for (const iv of appRes.json.data.application.interviews || []) {
        assert.equal("feedbacks" in iv, false);
      }
    });

    // MALFORMED-WITHDRAWAL (isolated opening & application)
    await runCase(results, "MALFORMED-WITHDRAWAL", "Pravesh", async () => {
      const opening = await prisma.opening.create({
        data: {
          companyId: activeCompany.id,
          title: "Withdrawal Role",
          description: "Malformed withdrawal body check",
          employmentType: "INTERN",
          workMode: "ONSITE",
          eligibleBatchYears: [2027],
          deadline: futureDeadline,
          status: "PUBLISHED",
          publishedAt: new Date(),
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
          eligibleBranches: { create: [{ branchId: branch.id }] },
        },
      });
      const appWithdraw = await prisma.application.create({
        data: {
          studentId: s1Profile.id,
          openingId: opening.id,
          resumeId: verifiedResume.id,
          eligibilityStatus: "ELIGIBLE",
          status: "SUBMITTED",
        },
      });

      setClerkUser(s1Clerk);
      const res = await readResponse(
        await withdrawRoute.POST(
          makeRequest(`/api/v1/student/applications/${appWithdraw.id}/withdraw`, "POST", "{bad-json"),
          { params: { id: appWithdraw.id } }
        )
      );
      assert.equal(res.status, 400);
      const after = await prisma.application.findUnique({ where: { id: appWithdraw.id } });
      assert.equal(after?.status, "SUBMITTED");
    });

    // OVERLAPPING-STATUS-EDITS (isolated opening & application): exactly 1 transition in history & audit
    await runCase(results, "OVERLAPPING-STATUS-EDITS", "Pravesh", async () => {
      const opening = await prisma.opening.create({
        data: {
          companyId: activeCompany.id,
          title: "Overlap Role",
          description: "Concurrent status transition check",
          employmentType: "INTERN",
          workMode: "REMOTE",
          eligibleBatchYears: [2027],
          deadline: futureDeadline,
          status: "PUBLISHED",
          publishedAt: new Date(),
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
          eligibleBranches: { create: [{ branchId: branch.id }] },
        },
      });
      const appOverlap = await prisma.application.create({
        data: {
          studentId: s1Profile.id,
          openingId: opening.id,
          resumeId: verifiedResume.id,
          eligibilityStatus: "ELIGIBLE",
          status: "VERIFIED",
        },
      });

      setClerkUser(adminClerk);
      const [r1, r2] = await Promise.all([
        readResponse(
          await appStatusRoute.PATCH(
            makeRequest(`/api/v1/admin/applications/${appOverlap.id}/status`, "PATCH", {
              status: "SHORTLISTED",
            }),
            { params: { id: appOverlap.id } }
          )
        ),
        readResponse(
          await appStatusRoute.PATCH(
            makeRequest(`/api/v1/admin/applications/${appOverlap.id}/status`, "PATCH", {
              status: "REJECTED",
            }),
            { params: { id: appOverlap.id } }
          )
        ),
      ]);
      const statuses = [r1.status, r2.status];
      assert.ok(statuses.includes(200));
      assert.ok(statuses.includes(409));

      const historyCount = await prisma.applicationStatusHistory.count({
        where: { applicationId: appOverlap.id },
      });
      const auditCount = await prisma.auditLog.count({
        where: { entityType: "Application", entityId: appOverlap.id },
      });
      assert.equal(historyCount, 1);
      assert.equal(auditCount, 1);
    });

    // STALE-ELIGIBILITY-OVERRIDE (isolated s3Profile): concurrent overrides + unchanged academics + snapshot/audit
    await runCase(results, "STALE-ELIGIBILITY-OVERRIDE", "Pravesh", async () => {
      const academicOverride = await prisma.studentAcademic.create({
        data: {
          studentId: s3Profile.id,
          qualification: "PG",
          institution: "MNNIT",
          boardOrUniversity: "MNNIT",
          passingYear: 2027,
          percentageOrCgpa: 6.2,
          backlogs: 0,
          verificationStatus: "VERIFIED",
        },
      });
      const opening = await prisma.opening.create({
        data: {
          companyId: activeCompany.id,
          title: "Override Role",
          description: "Concurrent/stale eligibility override check",
          employmentType: "FULL_TIME",
          workMode: "ONSITE",
          minCgpa: 7.5,
          eligibleBatchYears: [2027],
          deadline: futureDeadline,
          status: "PUBLISHED",
          publishedAt: new Date(),
          createdBy: adminUser.id,
          updatedBy: adminUser.id,
          eligibleBranches: { create: [{ branchId: branch.id }] },
        },
      });
      const appOverride = await prisma.application.create({
        data: {
          studentId: s3Profile.id,
          openingId: opening.id,
          resumeId: s3Resume.id,
          eligibilityStatus: "INELIGIBLE",
          eligibilitySnapshot: { evaluatedAt: new Date().toISOString() },
          status: "UNDER_REVIEW",
        },
      });

      setClerkUser(adminClerk);
      const [o1, o2] = await Promise.all([
        readResponse(
          await overrideRoute.POST(
            makeRequest(`/api/v1/admin/applications/${appOverride.id}/eligibility-override`, "POST", {
              eligibilityStatus: "ELIGIBLE",
              reason: "Override 1",
            }),
            { params: { id: appOverride.id } }
          )
        ),
        readResponse(
          await overrideRoute.POST(
            makeRequest(`/api/v1/admin/applications/${appOverride.id}/eligibility-override`, "POST", {
              eligibilityStatus: "NEEDS_REVIEW",
              reason: "Override 2",
            }),
            { params: { id: appOverride.id } }
          )
        ),
      ]);

      const successCount = [o1.status, o2.status].filter((s) => s === 200).length;
      assert.ok(successCount >= 1);

      const persistedApp = await prisma.application.findUnique({ where: { id: appOverride.id } });
      const snapshot = /** @type {any} */ (persistedApp?.eligibilitySnapshot);
      const overrideAudits = await prisma.auditLog.count({
        where: { entityType: "Application", entityId: appOverride.id, action: "ELIGIBILITY_OVERRIDDEN" },
      });
      assert.equal(snapshot?.overrides?.length, successCount);
      assert.equal(overrideAudits, successCount);

      const persistedAcademic = await prisma.studentAcademic.findUnique({
        where: { id: academicOverride.id },
      });
      assert.equal(Number(persistedAcademic?.percentageOrCgpa), 6.2);
    });

    console.table(results);
    const failed = results.filter((r) => r.status === "FAIL");
    if (failed.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await cleanupStep("auditLog/notification", async () => {
      if (createdUserIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
        await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      }
    });

    await cleanupStep("openings/applications/companies", async () => {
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

    await cleanupStep("resumes/files/profiles/users", async () => {
      if (createdUserIds.length > 0) {
        const profiles = await prisma.studentProfile.findMany({
          where: { userId: { in: createdUserIds } },
          select: { id: true },
        });
        const profileIds = profiles.map((p) => p.id);
        if (profileIds.length > 0) {
          await prisma.studentResume.deleteMany({ where: { studentId: { in: profileIds } } });
        }
        await prisma.studentProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.file.deleteMany({ where: { uploadedBy: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    });

    await cleanupStep("branches", async () => {
      if (createdBranchIds.length > 0) {
        await prisma.branch.deleteMany({ where: { id: { in: createdBranchIds } } });
      }
    });

    await cleanupStep("prisma.$disconnect", async () => {
      await prisma.$disconnect();
    });

    if (cleanupErrors.length > 0) {
      console.error("Cleanup failures detected:", cleanupErrors);
      process.exitCode = 1;
    }
  }
}

run().catch((err) => {
  console.error("SH-01 regression harness failed:", err);
  process.exit(1);
});
