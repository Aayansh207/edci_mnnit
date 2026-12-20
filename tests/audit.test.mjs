import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { listAuditLogsQuerySchema } from "../src/modules/audit/audit.validation.js";

const SAMPLE_UUID = "550e8400-e29b-41d4-a716-446655440000";

describe("Audit log query validation", () => {
  it("applies default pagination when query params are omitted", () => {
    const parsed = listAuditLogsQuerySchema.parse({});
    assert.deepEqual(parsed, {
      page: 1,
      pageSize: 20,
    });
  });

  it("validates UUID filters and pagination bounds", () => {
    assert.equal(listAuditLogsQuerySchema.safeParse({ actorId: "not-a-uuid" }).success, false);
    assert.equal(listAuditLogsQuerySchema.safeParse({ entityId: "bad" }).success, false);
    assert.equal(listAuditLogsQuerySchema.safeParse({ page: 0 }).success, false);
    assert.equal(listAuditLogsQuerySchema.safeParse({ pageSize: 101 }).success, false);

    const parsed = listAuditLogsQuerySchema.parse({
      page: "2",
      pageSize: "50",
      actorId: SAMPLE_UUID,
      entityId: SAMPLE_UUID,
      action: "COMPANY_CREATED",
      entityType: "Company",
    });
    assert.equal(parsed.page, 2);
    assert.equal(parsed.pageSize, 50);
    assert.equal(parsed.actorId, SAMPLE_UUID);
    assert.equal(parsed.entityId, SAMPLE_UUID);
    assert.equal(parsed.action, "COMPANY_CREATED");
    assert.equal(parsed.entityType, "Company");
  });

  it("parses date range filters and rejects from > to", () => {
    const parsed = listAuditLogsQuerySchema.parse({
      from: "2026-12-01",
      to: "2026-12-18",
    });
    assert.equal(parsed.from.toISOString(), "2026-12-01T00:00:00.000Z");
    assert.equal(parsed.to.toISOString(), "2026-12-18T23:59:59.999Z");

    const invalid = listAuditLogsQuerySchema.safeParse({
      from: "2026-12-20",
      to: "2026-12-10",
    });
    assert.equal(invalid.success, false);
  });
});

describe("GET /api/v1/admin/audit-logs RBAC, filtering, and pagination", () => {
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
      if (specifier === "@/lib/prisma") {
        return { shortCircuit: true, url: "test://mock-prisma" };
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
          for (const candidate of [`${raw}.js`, path.join(raw, "index.js")]) {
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
          source: `export async function currentUser() { return globalThis.__AUDIT_TEST_CLERK__ ?? null; }`,
        };
      }
      if (url === "test://mock-prisma") {
        return {
          shortCircuit: true,
          format: "module",
          source: `
            export const prisma = {
              user: {
                findUnique: async () => globalThis.__AUDIT_TEST_DB_USER__ ?? null,
              },
              auditLog: {
                count: async (args) => {
                  globalThis.__AUDIT_LAST_QUERY__ = { countArgs: args };
                  return globalThis.__AUDIT_TEST_COUNT__ ?? 0;
                },
                findMany: async (args) => {
                  globalThis.__AUDIT_LAST_QUERY__ = { ...(globalThis.__AUDIT_LAST_QUERY__ || {}), findArgs: args };
                  return globalThis.__AUDIT_TEST_ROWS__ ?? [];
                },
              },
            };
          `,
        };
      }
      return nextLoad(url, context);
    },
  });

  function makeRequest(queryString = "") {
    const url = new URL(`http://localhost:3000/api/v1/admin/audit-logs${queryString}`);
    return { nextUrl: url };
  }

  it("rejects unauthenticated requests with 401 and STUDENT / HR roles with 403", async () => {
    const { GET } = await import("../src/app/api/v1/admin/audit-logs/route.js");

    globalThis.__AUDIT_TEST_CLERK__ = null;
    const unauth = await GET(makeRequest());
    assert.equal(unauth.status, 401);

    for (const role of ["STUDENT", "HR"]) {
      globalThis.__AUDIT_TEST_CLERK__ = {
        id: `clerk-${role}`,
        emailAddresses: [{ id: "e1", emailAddress: `${role.toLowerCase()}@example.com` }],
        primaryEmailAddressId: "e1",
      };
      globalThis.__AUDIT_TEST_DB_USER__ = {
        id: SAMPLE_UUID,
        clerkUserId: `clerk-${role}`,
        email: `${role.toLowerCase()}@example.com`,
        role,
        accountStatus: "ACTIVE",
      };
      const forbidden = await GET(makeRequest());
      assert.equal(forbidden.status, 403);
    }
  });

  it("allows ADMIN and SUPER_ADMIN and passes filters and pagination to Prisma", async () => {
    const { GET } = await import("../src/app/api/v1/admin/audit-logs/route.js");

    globalThis.__AUDIT_TEST_CLERK__ = {
      id: "clerk-admin",
      emailAddresses: [{ id: "e1", emailAddress: "admin@example.com" }],
      primaryEmailAddressId: "e1",
    };
    globalThis.__AUDIT_TEST_DB_USER__ = {
      id: SAMPLE_UUID,
      clerkUserId: "clerk-admin",
      email: "admin@example.com",
      role: "ADMIN",
      accountStatus: "ACTIVE",
    };
    globalThis.__AUDIT_TEST_COUNT__ = 1;
    globalThis.__AUDIT_TEST_ROWS__ = [
      {
        id: SAMPLE_UUID,
        actorId: SAMPLE_UUID,
        actor: { id: SAMPLE_UUID, email: "admin@example.com", role: "ADMIN" },
        action: "OPENING_PUBLISHED",
        entityType: "Opening",
        entityId: SAMPLE_UUID,
        oldValues: { status: "DRAFT" },
        newValues: { status: "PUBLISHED" },
        metadata: null,
        createdAt: new Date("2026-12-18T10:00:00.000Z"),
      },
    ];

    const res = await GET(
      makeRequest(`?page=2&pageSize=15&action=OPENING_PUBLISHED&entityType=Opening&actorId=${SAMPLE_UUID}`)
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.total, 1);
    assert.equal(body.data.page, 2);
    assert.equal(body.data.pageSize, 15);
    assert.equal(body.data.items.length, 1);
    assert.equal(body.data.items[0].action, "OPENING_PUBLISHED");

    const { findArgs } = globalThis.__AUDIT_LAST_QUERY__;
    assert.equal(findArgs.skip, 15);
    assert.equal(findArgs.take, 15);
    assert.equal(findArgs.where.actorId, SAMPLE_UUID);
    assert.deepEqual(findArgs.where.action, { equals: "OPENING_PUBLISHED", mode: "insensitive" });
    assert.deepEqual(findArgs.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
  });
});
