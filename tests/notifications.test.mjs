import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  listStudentNotificationsQuerySchema,
  NOTIFICATION_TYPES,
} from "../src/modules/notifications/notifications.validation.js";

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
    if (specifier === "@/lib/prisma") {
      return { shortCircuit: true, url: "test://notif-mock-prisma" };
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
    if (url === "test://notif-mock-prisma") {
      return {
        shortCircuit: true,
        format: "module",
        source: `export const prisma = { notification: {} };`,
      };
    }
    return nextLoad(url, context);
  },
});

describe("Notification query validation", () => {
  it("applies default pagination when query params are omitted", () => {
    const parsed = listStudentNotificationsQuerySchema.parse({});
    assert.deepEqual(parsed, {
      page: 1,
      pageSize: 10,
    });
  });

  it("parses string boolean values for isRead accurately", () => {
    assert.equal(listStudentNotificationsQuerySchema.parse({ isRead: "true" }).isRead, true);
    assert.equal(listStudentNotificationsQuerySchema.parse({ isRead: "false" }).isRead, false);
    assert.equal(listStudentNotificationsQuerySchema.parse({ isRead: "" }).isRead, undefined);
    assert.equal(listStudentNotificationsQuerySchema.safeParse({ isRead: "yes" }).success, false);
  });

  it("validates notification type against Prisma NotificationType enum values", () => {
    for (const type of NOTIFICATION_TYPES) {
      assert.equal(listStudentNotificationsQuerySchema.parse({ type }).type, type);
    }
    assert.equal(
      listStudentNotificationsQuerySchema.safeParse({ type: "UNKNOWN_EVENT" }).success,
      false
    );
  });

  it("enforces student pagination bounds (page >= 1, pageSize 1..50)", () => {
    assert.equal(listStudentNotificationsQuerySchema.safeParse({ page: 0 }).success, false);
    assert.equal(listStudentNotificationsQuerySchema.safeParse({ pageSize: 0 }).success, false);
    assert.equal(listStudentNotificationsQuerySchema.safeParse({ pageSize: 51 }).success, false);
    assert.equal(
      listStudentNotificationsQuerySchema.parse({ page: "2", pageSize: "25" }).pageSize,
      25
    );
  });
});

describe("SH-03 notification delivery, retries, deduplication & bounded concurrency", () => {
  it("retries transient failure and never throws when all attempts fail", async () => {
    const { sendNotification } = await import(
      "../src/modules/notifications/notifications.service.js"
    );

    let attempts = 0;
    const transientClient = {
      notification: {
        create: async ({ data }) => {
          attempts += 1;
          if (attempts === 1) throw new Error("Transient DB error");
          return { id: "n-1", ...data, isRead: false, createdAt: new Date() };
        },
      },
    };

    const recovered = await sendNotification({
      userId: "user-1",
      title: "Recovered",
      message: "OK",
      client: transientClient,
      maxAttempts: 2,
    });
    assert.equal(attempts, 2);
    assert.equal(recovered?.id, "n-1");

    const alwaysFailClient = {
      notification: {
        create: async () => {
          throw new Error("DB down");
        },
      },
    };
    const failed = await sendNotification({
      userId: "user-1",
      title: "Fail",
      message: "Should not throw",
      client: alwaysFailClient,
      maxAttempts: 2,
    });
    assert.equal(failed, null);
  });

  it("deduplicates repeated recipients and bounds concurrency in sendBulkNotifications", async () => {
    const { sendBulkNotifications } = await import(
      "../src/modules/notifications/notifications.service.js"
    );

    let active = 0;
    let maxActive = 0;
    const created = [];

    const client = {
      notification: {
        create: async ({ data }) => {
          active += 1;
          maxActive = Math.max(maxActive, active);
          await new Promise((r) => setTimeout(r, 2));
          active -= 1;
          created.push(data.userId);
          return { id: `n-${created.length}`, ...data, isRead: false, createdAt: new Date() };
        },
      },
    };

    const items = [];
    for (let i = 0; i < 25; i += 1) {
      items.push({
        userId: `u-${i}`,
        title: "Opening",
        message: "Published",
        type: "OPENING_PUBLISHED",
        entityType: "Opening",
        entityId: "op-1",
      });
    }
    // Duplicate entry
    items.push({
      userId: "u-0",
      title: "Opening",
      message: "Published",
      type: "OPENING_PUBLISHED",
      entityType: "Opening",
      entityId: "op-1",
    });

    const res = await sendBulkNotifications(items, {
      batchSize: 10,
      concurrency: 4,
      dedupe: true,
      client,
    });

    assert.equal(res.length, 25);
    assert.equal(created.length, 25);
    assert.ok(maxActive <= 4);
  });

  it("dispatches >500 recipients across cursor pages without dropping items", async () => {
    const { dispatchBatchedNotifications } = await import(
      "../src/modules/notifications/notifications.service.js"
    );

    const allStudents = Array.from({ length: 505 }, (_, i) => ({ userId: `stu-${i}` }));
    const deliveredUsers = new Set();

    const client = {
      notification: {
        create: async ({ data }) => {
          deliveredUsers.add(data.userId);
          return { id: data.userId, ...data, isRead: false, createdAt: new Date() };
        },
      },
    };

    const summary = await dispatchBatchedNotifications({
      batchSize: 100,
      concurrency: 20,
      client,
      fetchBatch: async (cursor, take) => {
        const start = cursor ? Number(cursor) : 0;
        const slice = allStudents.slice(start, start + take);
        const next = start + take < allStudents.length ? String(start + take) : null;
        return { items: slice, nextCursor: next };
      },
      buildNotification: (student) => ({
        userId: student.userId,
        title: "New Opening",
        message: "Apply now",
        type: "OPENING_PUBLISHED",
        entityType: "Opening",
        entityId: "op-505",
      }),
    });

    assert.equal(summary.totalAttempted, 505);
    assert.equal(summary.totalDelivered, 505);
    assert.equal(summary.totalFailed, 0);
    assert.equal(deliveredUsers.size, 505);
  });

  it("handles 0, 1, 499, 500, 501 recipient boundaries and isolates mid-batch write failures", async () => {
    const { dispatchBatchedNotifications } = await import(
      "../src/modules/notifications/notifications.service.js"
    );

    for (const count of [0, 1, 499, 500, 501]) {
      const recipients = Array.from({ length: count }, (_, i) => ({ userId: `u-${count}-${i}` }));
      const delivered = new Set();
      const summary = await dispatchBatchedNotifications({
        batchSize: 100,
        concurrency: 25,
        client: {
          notification: {
            create: async ({ data }) => {
              delivered.add(data.userId);
              return { id: data.userId, ...data, isRead: false, createdAt: new Date() };
            },
          },
        },
        fetchBatch: async (cursor, take) => {
          const start = cursor ? Number(cursor) : 0;
          const slice = recipients.slice(start, start + take);
          const next = start + take < recipients.length ? String(start + take) : null;
          return { items: slice, nextCursor: next };
        },
        buildNotification: (r) => ({
          userId: r.userId,
          title: "Boundary",
          message: "Test",
          type: "OPENING_PUBLISHED",
          entityType: "Opening",
          entityId: "op-boundary",
        }),
      });

      assert.equal(summary.totalAttempted, count);
      assert.equal(summary.totalDelivered, count);
      assert.equal(summary.totalFailed, 0);
      assert.equal(delivered.size, count);
    }

    // Mid-batch write failure: one user fails persistently, remaining 9 succeed
    const batchRecipients = Array.from({ length: 10 }, (_, i) => ({ userId: `mid-${i}` }));
    const midSummary = await dispatchBatchedNotifications({
      batchSize: 5,
      concurrency: 3,
      client: {
        notification: {
          create: async ({ data }) => {
            if (data.userId === "mid-4") {
              throw new Error("Simulated mid-batch DB failure");
            }
            return { id: data.userId, ...data, isRead: false, createdAt: new Date() };
          },
        },
      },
      fetchBatch: async (cursor, take) => {
        const start = cursor ? Number(cursor) : 0;
        const slice = batchRecipients.slice(start, start + take);
        const next = start + take < batchRecipients.length ? String(start + take) : null;
        return { items: slice, nextCursor: next };
      },
      buildNotification: (r) => ({
        userId: r.userId,
        title: "Mid-batch",
        message: "Test",
        type: "OPENING_PUBLISHED",
        entityType: "Opening",
        entityId: "op-mid",
      }),
    });

    assert.equal(midSummary.totalAttempted, 10);
    assert.equal(midSummary.totalDelivered, 9);
    assert.equal(midSummary.totalFailed, 1);
  });

  it("simulates opening-publish take+1 cursor pagination filtering active/branch/batch beyond 500", async () => {
    const { dispatchBatchedNotifications } = await import(
      "../src/modules/notifications/notifications.service.js"
    );

    const eligibleBatch = [2027];
    const eligibleBranch = "branch-cse";
    const profiles = [
      ...Array.from({ length: 505 }, (_, i) => ({
        id: `prof-${String(i).padStart(4, "0")}`,
        userId: `user-${String(i).padStart(4, "0")}`,
        branchId: eligibleBranch,
        batchYear: 2027,
        accountStatus: "ACTIVE",
      })),
      { id: "prof-9001", userId: "user-disabled", branchId: eligibleBranch, batchYear: 2027, accountStatus: "DISABLED" },
      { id: "prof-9002", userId: "user-other-branch", branchId: "branch-me", batchYear: 2027, accountStatus: "ACTIVE" },
      { id: "prof-9003", userId: "user-other-batch", branchId: eligibleBranch, batchYear: 2026, accountStatus: "ACTIVE" },
    ];

    const matching = profiles.filter(
      (p) =>
        p.accountStatus === "ACTIVE" &&
        p.branchId === eligibleBranch &&
        eligibleBatch.includes(p.batchYear)
    );

    const deliveredIds = [];
    const summary = await dispatchBatchedNotifications({
      batchSize: 100,
      concurrency: 15,
      client: {
        notification: {
          create: async ({ data }) => {
            deliveredIds.push(data.userId);
            return { id: data.userId, ...data, isRead: false, createdAt: new Date() };
          },
        },
      },
      fetchBatch: async (cursor, take) => {
        const startIdx = cursor ? matching.findIndex((p) => p.id === cursor) + 1 : 0;
        const rows = matching.slice(startIdx, startIdx + take + 1);
        const hasMore = rows.length > take;
        const items = hasMore ? rows.slice(0, take) : rows;
        return {
          items,
          nextCursor: hasMore ? items[items.length - 1].id : null,
        };
      },
      buildNotification: (student) => ({
        userId: student.userId,
        title: "New Opening: SWE",
        message: "Open",
        type: "OPENING_PUBLISHED",
        entityType: "Opening",
        entityId: "op-505-cursor",
      }),
    });

    assert.equal(summary.totalAttempted, 505);
    assert.equal(summary.totalDelivered, 505);
    assert.equal(deliveredIds.length, 505);
    assert.equal(deliveredIds.includes("user-disabled"), false);
    assert.equal(deliveredIds.includes("user-other-branch"), false);
    assert.equal(deliveredIds.includes("user-other-batch"), false);
  });
});
