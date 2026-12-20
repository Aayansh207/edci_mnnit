import assert from "node:assert/strict";
import test from "node:test";
import {
  correctAdminStudent,
  fetchAdminStudent,
  fetchAdminStudentsPage,
} from "../src/features/admin/admin-api-service.js";
import { permissionsFor } from "../src/features/admin/permissions.js";
import { createSampleService } from "../src/features/admin/sample-service.js";
import {
  studentQuery,
  studentCorrection,
  sampleStudentPage,
} from "../src/features/admin/student-directory.js";

const sample = () => createSampleService("preview", { getItem: () => null, setItem: () => {} }).load();

test("student list maps nested pagination, keeps false and encodes filters", async (t) => {
  const query = studentQuery(
    new URLSearchParams("search=A%26B&profileCompleted=false&page=2&pageSize=10"),
  );
  const pagination = { page: 2, pageSize: 10, total: 11, totalPages: 2 };
  const students = [sample().students[0]];
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { students, pagination } }),
  );
  assert.deepEqual(await fetchAdminStudentsPage(query), {
    items: students,
    total: 11,
    page: 2,
    pageSize: 10,
  });
  const url = new URL(String(fetch.mock.calls[0].arguments[0]), "http://localhost");
  assert.equal(url.pathname, "/api/v1/admin/students");
  assert.equal(url.searchParams.get("profileCompleted"), "false");
  assert.equal(url.searchParams.get("search"), "A&B");
  fetch.mock.mockImplementation(async () => Response.json({ data: { students } }));
  await assert.rejects(fetchAdminStudentsPage(query), { status: 502 });
});

test("student search combines branch, batch, enrollment and completion and validates links", () => {
  const { students } = sample();
  const target = students.find((student) => !student.profileCompleted);
  const params = new URLSearchParams({
    branchId: target.branchId,
    batchYear: String(target.batchYear),
    search: target.enrollmentNumber.toLowerCase(),
    profileCompleted: "false",
  });
  assert.deepEqual(sampleStudentPage(students, studentQuery(params)).items, [target]);
  params.set("profileCompleted", "true");
  assert.equal(sampleStudentPage(students, studentQuery(params)).total, 0);
  for (const input of [
    "page=-1",
    "pageSize=101",
    "branchId=bad",
    "batchYear=2000",
    "profileCompleted=no",
  ]) {
    assert.equal(studentQuery(new URLSearchParams(input)), null);
  }
});

test("corrections send changed profile fields and trimmed reason to the profile ID only", async (t) => {
  const student = sample().students[0];
  const draft = {
    ...student,
    role: "ADMIN",
    accountStatus: "DISABLED",
    verificationStatus: "VERIFIED",
    fullName: " " + student.fullName,
    currentSemester: "0" + student.currentSemester,
    reason: "  Updated semester  ",
  };
  assert.equal(studentCorrection(student, draft).success, false);
  draft.currentSemester = "6";
  for (const reason of ["", "  ok ", "x".repeat(501)]) {
    assert.equal(studentCorrection(student, { ...draft, reason }).success, false);
  }
  const result = studentCorrection(student, draft);
  assert.deepEqual(result.data, { currentSemester: 6, reason: "Updated semester" });
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data: { student } }));
  assert.deepEqual(await fetchAdminStudent(student.id), student);
  await correctAdminStudent(student.id, result.data);
  for (const {
    arguments: [url],
  } of fetch.mock.calls)
    assert.equal(url, "/api/v1/admin/students/" + student.id);
  const options = fetch.mock.calls[1].arguments[1];
  assert.equal(options.method, "PATCH");
  assert.deepEqual(JSON.parse(String(options.body)), result.data);
});

test("staff can inspect, only managers can correct, and the preview survives reload", () => {
  let saved;
  const storage = {
    getItem: () => saved,
    setItem: (_, value) => {
      saved = value;
    },
  };
  const service = createSampleService("preview", storage);
  const student = service.load().students[0];
  const command = {
    type: "correctStudent",
    id: student.id,
    fields: { currentSemester: 6, reason: "Verified update" },
  };
  assert.ok(permissionsFor("HR").sections.includes("students"));
  assert.ok(!permissionsFor("STUDENT").sections.includes("students"));
  assert.throws(() => service.mutate({ ...command, role: "HR" }), { status: 403 });
  assert.equal(saved, undefined);
  assert.ok(permissionsFor("SUPER_ADMIN").correctStudents);
  service.mutate({ ...command, role: "ADMIN" });
  const reloaded = createSampleService("preview", storage).load().students[0];
  assert.equal(reloaded.currentSemester, 6);
  assert.equal("reason" in reloaded, false);
});
