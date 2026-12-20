import catalog from "../prisma/branches.mnnit.json" with { type: "json" };
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { PDFDocument } from "pdf-lib";
import { setClerkUser, makeRequest } from "./route-fixtures.mjs";

if (!/^\/edci_test_[a-f0-9]{32}$/.test(new URL(process.env.DATABASE_URL).pathname) ||
    process.env.STORAGE_DRIVER !== "filesystem") throw Error("Use npm run test:integration");
const { prisma } = await import("../src/lib/prisma.js");
const profile = await import("@/app/api/v1/student/profile/route.js");
const academic = await import("@/app/api/v1/student/academics/route.js");
const resumes = await import("@/app/api/v1/student/resumes/route.js");
const remove = await import("@/app/api/v1/student/resumes/[id]/route.js");
const complete = await import("@/app/api/v1/student/resumes/[id]/complete/route.js");
const files = await import("@/app/api/v1/storage/file/route.js");
const { createSignedDownloadUrl, getObject } = await import("../src/lib/storage.js");

const student = id => ({ id, emailAddresses: [{ emailAddress: id + "@example.org" }] });
const post = body => resumes.POST(makeRequest("/api/v1/student/resumes", "POST", body));
const list = async () => (await (await resumes.GET()).json()).data.resumes;
const download = url => files.GET(makeRequest(url));
const cleanup = () => execFileSync(process.execPath, ["scripts/storage-ops.mjs", "cleanup"], { stdio: "inherit" });

async function verify() {
  const branches = await import("@/app/api/v1/branches/route.js");
  const owner = student("file-test");
  setClerkUser(owner);
  const available = (await (await branches.GET()).json()).data.branches;
  // Migration supplies the MNNIT catalogue. The import test adds TEST twice.
  assert.deepEqual(available.map(row => row.code).sort(), [...catalog.map(row => row.code), "TEST"].sort());
  const branch = available.find(row => row.code === "CSE");
  // A new account can load every dashboard widget before its first profile save.
  const studentOpenings = await import("@/app/api/v1/student/openings/route.js");
  const applications = await import("@/app/api/v1/student/applications/route.js");
  const interviews = await import("@/app/api/v1/student/interviews/route.js");
  assert.equal((await (await profile.GET()).json()).data.profile, null);
  for (const route of [studentOpenings, applications, interviews]) {
    const result = await route.GET(makeRequest("/?page=2&pageSize=3"));
    assert.equal(result.status, 200);
    assert.deepEqual((await result.json()).data, {
      items: [], total: 0, page: 2, pageSize: 3, profileRequired: true,
    });
    assert.equal((await route.GET(makeRequest("/?pageSize=0"))).status, 422);
  }
  assert.deepEqual((await (await academic.GET()).json()).data, { academics: [], profileRequired: true });
  assert.deepEqual((await (await resumes.GET()).json()).data, { resumes: [], profileRequired: true });
  const blocked = await post({});
  assert.equal(blocked.status, 404);
  assert.equal((await blocked.json()).error.details.profileRequired, true);
  assert.equal(await prisma.studentProfile.count(), 0);

  const response = await profile.PATCH(makeRequest("/profile", "PATCH", {
    enrollmentNumber: "TEST123", fullName: "Fixture Student", phone: "1234567890",
    branchId: branch.id, batchYear: 2027, currentSemester: 6,
  }));
  assert.equal(response.status, 200);
  assert.deepEqual((await (await resumes.GET()).json()).data, { resumes: [] });
  assert.deepEqual((await (await academic.GET()).json()).data, { academics: [] });
  assert.equal((await (await studentOpenings.GET(makeRequest("/"))).json()).data.profileRequired, undefined);
  assert.equal((await academic.POST(makeRequest("/academics", "POST", {
    qualification: "UG", institution: "Example", boardOrUniversity: "Example",
    passingYear: 2027, percentageOrCgpa: 8.5, backlogs: 3,
  }))).status, 201);
  const edit = await import("@/app/api/v1/student/academics/[id]/route.js");
  const [record] = await prisma.studentAcademic.findMany();
  assert.equal((await edit.PATCH(makeRequest("/academics", "PATCH", { institution: "New College" }),
    { params: { id: record.id } })).status, 200);
  assert.equal((await prisma.studentAcademic.findUniqueOrThrow({ where: { id: record.id } })).backlogs, 3);
  const doc = await PDFDocument.create();
  doc.addPage().drawText("Synthetic PDF");
  const bytes = Buffer.from(await doc.save());
  const fields = { title: "Test CV", originalName: "test.pdf", mimeType: "application/pdf", sizeBytes: bytes.length };
  for (const sizeBytes of [0, 5242881]) assert.equal((await post({ ...fields, sizeBytes })).status, 422);
  process.env.STORAGE_DRIVER = "cloudinary";
  process.env.CLOUDINARY_API_SECRET = "";
  assert.equal((await post(fields)).status, 503);
  assert.equal(await prisma.storageTask.count(), 0);
  process.env.STORAGE_DRIVER = "filesystem";
  const { upload, resume } = (await (await post(fields)).json()).data;
  const ctx = { params: { id: resume.id } };
  const finish = (context = ctx, body = undefined) => complete.POST(
    makeRequest(`/api/v1/student/resumes/${context.params.id}/complete`, "POST", body),
    context
  );
  const put = body => {
    const url = new URL(upload.url, "http://localhost");
    const request = new Request(url, { method: "PUT", headers: upload.headers, body });
    Object.defineProperty(request, "nextUrl", { value: url });
    return files.PUT(request);
  };
  assert.equal((await list()).length, 0);
  assert.equal((await finish()).status, 404);
  assert.equal((await finish(ctx, { isDefault: "yes" })).status, 422);
  assert.equal((await put(bytes.subarray(1))).status, 422);
  assert.equal((await put(Buffer.alloc(bytes.length))).status, 422);
  assert.equal((await put(Buffer.concat([bytes, bytes]))).status, 422);
  assert.equal((await put(bytes)).status, 204);
  assert.equal((await put(bytes)).status, 409);
  assert.equal((await list()).length, 0);
  assert.equal((await finish()).status, 200);
  assert.equal((await finish()).status, 200);
  assert.equal((await put(bytes)).status, 404);
  const versions = await list();
  assert.equal(versions.length, 1);
  const [ready] = versions;
  assert.equal(ready.isDefault, true);
  const row = await prisma.file.findUniqueOrThrow({ where: { id: ready.file.id } });
  assert.ok(!ready.downloadUrl.includes(row.storageKey));
  assert.deepEqual(Buffer.from(await (await download(ready.downloadUrl)).arrayBuffer()), bytes);
  assert.equal((await download(upload.url)).status, 403);
  const expired = await createSignedDownloadUrl(row.id, { expiresInSeconds: -1 });
  assert.equal((await download(expired.url)).status, 403);
  setClerkUser(student("second"));
  assert.equal((await download(ready.downloadUrl)).status, 403);
  setClerkUser(owner);
  await prisma.user.update({ where: { clerkUserId: owner.id }, data: { accountStatus: "DISABLED" } });
  assert.equal((await download(ready.downloadUrl)).status, 403);
  await prisma.user.update({ where: { clerkUserId: owner.id }, data: { accountStatus: "ACTIVE" } });
  const abandoned = (await (await post({ ...fields, isDefault: true })).json()).data.resume;
  assert.equal((await list())[0].id, ready.id);
  await prisma.storageTask.update({ where: { id: abandoned.id }, data: { dueAt: new Date(0) } });
  process.env.STORAGE_DRIVER = "unavailable";
  const deleted = await remove.DELETE(null, ctx);
  assert.equal((await deleted.json()).data.cleanupPending, true);
  process.env.STORAGE_DRIVER = "filesystem";
  cleanup();
  assert.equal(await prisma.storageTask.count(), 0);
  await assert.rejects(getObject(row.storageKey, row.mimeType, bytes.length), { statusCode: 404 });
  assert.equal((await download(ready.downloadUrl)).status, 404);
  // Use the actual application and staff routes with a completed version.
  const companies = await import("@/app/api/v1/admin/companies/route.js");
  const openings = await import("@/app/api/v1/admin/openings/route.js");
  const publish = await import("@/app/api/v1/admin/openings/[id]/publish/route.js");
  const apply = await import("@/app/api/v1/student/openings/[id]/apply/route.js");
  const detail = await import("@/app/api/v1/admin/applications/[id]/route.js");
  const admin = { ...student("reviewer"), publicMetadata: { role: "ADMIN" } };
  setClerkUser(admin);
  const identity = await import("@/app/api/auth/me/route.js");
  const reviewer = await (await identity.GET()).json();
  const logo = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  await mkdir(join(process.env.STORAGE_DIRECTORY, "logos"), { recursive: true });
  await writeFile(join(process.env.STORAGE_DIRECTORY, "logos/fixture.png"), logo);
  const image = await prisma.file.create({ data: {
    storageKey: "logos/fixture.png", mimeType: "image/png", sizeBytes: BigInt(logo.length),
    originalName: "fixture.png", uploadedBy: reviewer.data.user.id,
  } });
  const company = (await (await companies.POST(makeRequest("/companies", "POST", {
    name: "Storage test", logoFileId: image.id,
  }))).json()).data.company;
  assert.deepEqual(Buffer.from(await (await download(company.logo.url)).arrayBuffer()), logo);
  const opening = (await (await openings.POST(makeRequest("/openings", "POST", {
    companyId: company.id, title: "Intern", description: "Sample opening", employmentType: "INTERN",
    workMode: "REMOTE", deadline: new Date(Date.now() + 86400000).toISOString(),
  }))).json()).data.opening;
  const openingCtx = { params: { id: opening.id } };
  assert.equal((await publish.POST(null, openingCtx)).status, 200);
  setClerkUser(owner);
  const second = (await (await post(fields)).json()).data;
  upload.url = second.upload.url;
  assert.equal((await put(bytes)).status, 204);
  const next = { params: { id: second.resume.id } };
  assert.equal((await finish(next)).status, 200);
  const submitted = await apply.POST(makeRequest("/apply", "POST", { resumeId: next.params.id }), openingCtx);
  assert.equal(submitted.status, 201);
  const application = (await submitted.json()).data.application;
  assert.deepEqual(Buffer.from(await (await download(application.resume.downloadUrl)).arrayBuffer()), bytes);
  const replacement = (await (await post(fields)).json()).data;
  upload.url = replacement.upload.url;
  assert.equal((await put(bytes)).status, 204);
  assert.equal((await finish({ params: { id: replacement.resume.id } }, { isDefault: true })).status, 200);
  assert.equal((await list())[0].id, replacement.resume.id);
  const defaults = await import("@/app/api/v1/student/resumes/[id]/default/route.js");
  assert.equal((await defaults.PATCH(null, next)).status, 200);
  const updatedVersions = await list();
  assert.ok(updatedVersions.every(version => version.status === "READY"));
  assert.deepEqual(updatedVersions.filter(version => version.isDefault).map(version => version.id), [next.params.id]);
  assert.equal((await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).resumeId, next.params.id);
  assert.equal((await remove.DELETE(null, next)).status, 409);
  setClerkUser(admin);
  const review = await detail.GET(null, { params: { id: application.id } });
  const attachment = (await review.json()).data.application.resume;
  assert.deepEqual(Buffer.from(await (await download(attachment.downloadUrl)).arrayBuffer()), bytes);
  console.log("Student onboarding, PDF round trip, access checks and cleanup passed.");
}
verify().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
