import assert from "node:assert/strict";
import test from "node:test";
import { permissionsFor } from "../src/features/admin/permissions.js";
import { createSampleService } from "../src/features/admin/sample-service.js";
import { ApiError, requestJson, requestPage, sendJson, retryDeadline } from "../src/lib/api-client.js";
import { localPage } from "../src/lib/pagination.js";

test("preview permissions distinguish HR, admin and super admin and deny unknown roles", () => {
  const hr = permissionsFor("HR");
  assert.ok(hr.sections.includes("openings"));
  assert.ok(!hr.sections.includes("companies"));
  assert.ok(!hr.create.includes("openings"));
  assert.equal(hr.feedback, false);
  assert.equal(hr.finalSelection, false);
  assert.ok(permissionsFor("ADMIN").feedback);
  assert.equal(permissionsFor("ADMIN").archive, false);
  assert.ok(permissionsFor("SUPER_ADMIN").archive);
  assert.deepEqual(permissionsFor("Student").sections, []);
});

test("a saved review survives reload, is scoped to the account and resets cleanly", () => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const service = createSampleService("preview", storage);
  const first = service.load().applications[0];
  const result = service.mutate({ type: "review", ids: [first.id], action: "Verify" });
  assert.equal(result.data.applications[0].status, "Verified");
  assert.equal(createSampleService("preview", storage).load().applications[0].status, "Verified");
  assert.equal(createSampleService("another", storage).load().applications[0].status, "Submitted");
  assert.equal(service.mutate({ type: "reset" }).data.applications[0].status, "Submitted");
});

test("a failed write keeps the previous sample snapshot for retry", () => {
  let full = true;
  const storage = {
    getItem: () => null,
    setItem: () => {
      if (full) throw new Error("Storage full");
    },
  };
  const service = createSampleService("preview", storage);
  const company = service.load().companies[0];
  const change = { type: "upsert", section: "companies", id: company.id, fields: { name: "Renamed" } };
  assert.throws(() => service.mutate(change), /Storage full/);
  full = false;
  const retry = service.mutate({ ...change, fields: { city: "Kolkata" } });
  assert.equal(retry.data.companies[0].name, company.name);
  assert.equal(retry.data.companies[0].city, "Kolkata");
});

test("page requests encode filters and send session cookies", async (t) => {
  const expected = localPage([1, 2, 3], { page: 2, pageSize: 2 });
  assert.deepEqual(expected, { items: [3], page: 2, pageSize: 2, total: 3 });
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data: expected }));
  const page = await requestPage("records", {
    page: 2,
    pageSize: 2,
    filters: { name: "A & B", active: false, batch: "" },
  });
  assert.deepEqual(page, expected);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, "/api/records?name=A+%26+B&active=false&page=2&pageSize=2");
  assert.equal(options.credentials, "same-origin");
});

test("the API client reports field errors, invalid pages and network failures", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "Invalid input", errors: { title: "Required" } }, { status: 422 }),
  );
  await assert.rejects(sendJson("records", "POST", { title: "" }), {
    status: 422,
    fields: { title: "Required" },
  });
  assert.equal(fetch.mock.calls[0].arguments[1].body, '{"title":""}');
  fetch.mock.mockImplementation(async () => Response.json({ items: [] }));
  await assert.rejects(requestPage("records", {}), { status: 502 });
  fetch.mock.mockImplementation(async () => {
    throw new TypeError("offline");
  });
  await assert.rejects(
    requestJson("records"),
    (error) => error instanceof ApiError && error.status === 0,
  );
  const abort = new DOMException("Cancelled", "AbortError");
  fetch.mock.mockImplementation(async () => {
    throw abort;
  });
  await assert.rejects(requestJson("records"), (error) => error === abort);
});

test("API retries respect delay seconds and HTTP dates and mask admin service failures", async (t) => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  assert.equal(retryDeadline("9", now), now + 9000);
  assert.equal(retryDeadline("Sun, 20 Dec 2026 12:00:10 GMT", now), now + 10000);
  assert.equal(retryDeadline("invalid", now), undefined);
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "Slow down" }, { status: 429, headers: { "Retry-After": "30" } }),
  );
  await assert.rejects(
    requestJson("v1/admin/companies"),
    (error) =>
      error instanceof ApiError && error.status === 429 && error.retryAt > Date.now() && error.message.includes("Retry after"),
  );
  fetch.mock.mockImplementation(async () =>
    Response.json({ message: "private internal details" }, { status: 503 }),
  );
  await assert.rejects(
    requestJson("v1/admin/dashboard"),
    (error) => error instanceof ApiError && error.status === 503 && !error.message.includes("private internal details"),
  );
});
