import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  listStudentNotificationsQuerySchema,
  NOTIFICATION_TYPES,
} from "../src/modules/notifications/notifications.validation.js";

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
    assert.equal(listStudentNotificationsQuerySchema.parse({ page: "2", pageSize: "25" }).pageSize, 25);
  });
});
