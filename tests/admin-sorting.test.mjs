import assert from "node:assert/strict";
import test from "node:test";
import { listParams, localPage } from "../src/lib/pagination.js";
import { nextSort, sortRows } from "../src/lib/table-sort.js";
import {
  fetchAdminApplicationsPage,
  fetchAdminAuditPage,
  fetchAdminStudentsPage,
} from "../src/features/admin/admin-api-service.js";
import { sampleAuditPage } from "../src/features/admin/audit-view.js";
import { companyPage } from "../src/features/admin/company-data.js";
import { sampleOpeningsPage } from "../src/features/admin/opening-data.js";
import { sampleSchedule } from "../src/features/admin/sample-interviews.js";
import { createSampleService } from "../src/features/admin/sample-service.js";
import { sampleStudentPage, studentQuery } from "../src/features/admin/student-directory.js";
import { applicationColumns, companyColumns } from "../src/features/admin/table-columns.js";

const sample = () => createSampleService("sorting", { getItem: () => null }).load();
const asc = (field) => ({ field, direction: "asc" });
const desc = (field) => ({ field, direction: "desc" });

test("headers cycle through both directions and the original order", () => {
  assert.deepEqual(nextSort(undefined, "status"), asc("status"));
  assert.deepEqual(nextSort(asc("status"), "status"), desc("status"));
  assert.equal(nextSort(desc("status"), "status"), undefined);
  assert.deepEqual(nextSort(desc("status"), "title"), asc("title"));
  assert.equal(listParams({}).toString(), "page=1&pageSize=8");
});

test("ties retain ascending IDs across three filtered pages in either direction", () => {
  const { students } = sample();
  const rows = students.map((row, index) => ({ ...row, batchYear: 2025 + (index % 2) }));
  const filters = { profileCompleted: true };
  for (const sort of [asc("batchYear"), desc("batchYear")]) {
    const pages = [1, 2, 3].map((page) =>
      sampleStudentPage(page === 2 ? [...rows].reverse() : rows, { filters, sort, page, pageSize: 4 }),
    );
    const ids = pages.flatMap((result) => result.items.map((row) => row.id));
    const years = sort.direction === "asc" ? [2025, 2026] : [2026, 2025];
    const expected = years.flatMap((year) =>
      rows.filter((row) => row.profileCompleted && row.batchYear === year).map((row) => row.id),
    );
    assert.equal(pages[2].total, 11);
    assert.deepEqual(ids, expected);
  }
});

test("student links keep sort, page and false filters, rejecting unrecognized keys and directions", () => {
  const query = { filters: { profileCompleted: false }, page: 2, pageSize: 4, sort: desc("fullName") };
  assert.deepEqual(studentQuery(listParams(query)), query);
  for (const input of [
    "sortBy=fullName",
    "sortDirection=desc",
    "sortBy=fullName&sortDirection=sideways",
    "sortBy=phone&sortDirection=asc",
    "sortBy=__proto__&sortDirection=asc",
  ]) {
    assert.equal(studentQuery(new URLSearchParams(input)), null);
  }
});

test("sorting compares numbers, names and blanks without changing the input", () => {
  const rows = [
    { id: "a", name: null, openingsCount: 10 },
    { id: "c", name: "Lab 10", openingsCount: 0 },
    { id: "b", name: "lab 2", openingsCount: 2 },
  ];
  const ids = (sort) => sortRows(rows, companyColumns, sort).map((row) => row.id);
  assert.deepEqual(ids(asc("openingsCount")), ["c", "b", "a"]);
  assert.deepEqual(ids(asc("name")), ["b", "c", "a"]);
  assert.deepEqual(ids(desc("name")), ["c", "b", "a"]);
  assert.deepEqual(ids(asc("unknown")), ["a", "c", "b"]);
  assert.deepEqual(rows.map((row) => row.id), ["a", "c", "b"]);
});

test("admin lists order matching records before taking the requested slice", () => {
  const data = sample();
  const query = { page: 1, pageSize: 1, filters: {} };
  const companies = companyPage(data.companies, { ...query, sort: asc("name") });
  assert.equal(companies.items[0].name, "Cobalt AI");
  const openings = sampleOpeningsPage(data, {
    ...query,
    filters: { status: "PUBLISHED" },
    sort: desc("deadline"),
  });
  assert.equal(openings.items[0].title, "Operations Associate");
  const applications = localPage(data.applications, { ...query, sort: desc("studentName") }, applicationColumns);
  assert.equal(applications.items[0].name, "Sara Khan");
  const rounds = sampleSchedule(data.interviews, { ...query, sort: desc("scheduledAt") });
  assert.equal(rounds.items[0].application.student.fullName, "Neil Jain");
  const events = sampleAuditPage(data.auditLogs, { ...query, sort: asc("createdAt") });
  assert.equal(events.items[0].id, data.auditLogs.at(-1).id);
  assert.equal(events.items[0].actor, "System");
  assert.equal(Object.hasOwn(events.items[0], "oldValues"), false);
});

test("the live adapter sends the requested sort and leaves partial server pages in server order", async (t) => {
  const query = { page: 2, pageSize: 2, filters: { search: "A & B" }, sort: asc("status") };
  const items = [{ id: "z", status: "VERIFIED" }, { id: "a", status: "SUBMITTED" }];
  const data = { page: 2, pageSize: 2, total: 50, items };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data }));
  const page = await fetchAdminApplicationsPage(query);
  assert.deepEqual(page, data);
  assert.equal(fetch.mock.calls.length, 1);
  const url = new URL(String(fetch.mock.calls[0].arguments[0]), "http://localhost");
  assert.equal(url.searchParams.get("search"), "A & B");
  assert.equal(url.searchParams.get("sortBy"), "status");
  assert.equal(url.searchParams.get("sortDirection"), "asc");
  assert.equal(url.searchParams.get("page"), "2");
});

test("student and audit adapters retain only supported sort keys, without exposing private fields", async (t) => {
  const pagination = { page: 1, pageSize: 10, total: 0, sortableFields: ["fullName", "phone"] };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { students: [], pagination } }),
  );
  assert.deepEqual((await fetchAdminStudentsPage({})).sortableFields, ["fullName"]);
  fetch.mock.mockImplementation(async () =>
    Response.json({ data: { ...pagination, items: [], sortableFields: ["actor", "metadata"] } }),
  );
  assert.deepEqual((await fetchAdminAuditPage({})).sortableFields, ["actor"]);
});
