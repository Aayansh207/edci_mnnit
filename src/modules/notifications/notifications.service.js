import { prisma } from "@/lib/prisma";
import { ForbiddenError, NotFoundError } from "@/lib/errors";

function toNotificationDto(notification) {
  return {
    id: notification.id,
    title: notification.title,
    message: notification.message,
    type: notification.type,
    entityType: notification.entityType ?? null,
    entityId: notification.entityId ?? null,
    isRead: Boolean(notification.isRead),
    createdAt: notification.createdAt,
  };
}

/**
 * Persists an in-app notification for a user without ever throwing or aborting
 * the caller's recruitment transaction on delivery failure.
 *
 * @param {object} params
 * @param {string} params.userId
 * @param {string} params.title
 * @param {string} params.message
 * @param {import("@/generated/prisma/enums").NotificationType} [params.type]
 * @param {string} [params.entityType]
 * @param {string} [params.entityId]
 * @param {number} [params.maxAttempts]
 * @param {any} [params.client]
 */
export async function sendNotification({
  userId,
  title,
  message,
  type = "SYSTEM",
  entityType = undefined,
  entityId = undefined,
  maxAttempts = 2,
  client = prisma,
}) {
  if (!userId) return null;

  let lastError = null;
  for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt += 1) {
    try {
      return await client.notification.create({
        data: {
          userId,
          title,
          message,
          type,
          ...(entityType ? { entityType } : {}),
          ...(entityId ? { entityId } : {}),
        },
      });
    } catch (error) {
      lastError = error;
    }
  }

  console.warn("[NOTIFICATION_DISPATCH_WARN]", {
    userId,
    type,
    entityType,
    entityId,
    attempts: Math.max(1, maxAttempts),
    error: lastError instanceof Error ? lastError.message : String(lastError),
  });
  return null;
}

/**
 * Dispatches notifications in bounded batches with bounded concurrency,
 * in-batch deduplication, and error isolation.
 *
 * @param {Array<{ userId: string, title: string, message: string, type?: import("@/generated/prisma/enums").NotificationType, entityType?: string, entityId?: string }>} items
 * @param {{ batchSize?: number, concurrency?: number, dedupe?: boolean, maxAttempts?: number, client?: any }} [options]
 */
export async function sendBulkNotifications(
  items = [],
  { batchSize = 50, concurrency = 10, dedupe = true, maxAttempts = 2, client = prisma } = {}
) {
  if (!Array.isArray(items) || items.length === 0) return [];

  const uniqueItems = [];
  const seen = new Set();
  let suppressedDuplicates = 0;

  for (const item of items) {
    if (!item?.userId) continue;
    if (dedupe) {
      const key = `${item.userId}:${item.type || "SYSTEM"}:${item.entityType || ""}:${item.entityId || ""}`;
      if (seen.has(key)) {
        suppressedDuplicates += 1;
        continue;
      }
      seen.add(key);
    }
    uniqueItems.push(item);
  }

  const results = [];
  const safeBatchSize = Math.max(1, batchSize);
  const safeConcurrency = Math.max(1, concurrency);

  for (let i = 0; i < uniqueItems.length; i += safeBatchSize) {
    const batch = uniqueItems.slice(i, i + safeBatchSize);
    for (let j = 0; j < batch.length; j += safeConcurrency) {
      const chunk = batch.slice(j, j + safeConcurrency);
      const chunkResults = await Promise.all(
        chunk.map((item) => sendNotification({ ...item, maxAttempts, client }))
      );
      results.push(...chunkResults);
    }
  }

  const failed = results.filter((r) => r === null).length;
  if (failed > 0 || suppressedDuplicates > 0) {
    console.warn("[NOTIFICATION_BULK_SUMMARY]", {
      requested: items.length,
      attempted: uniqueItems.length,
      delivered: results.length - failed,
      suppressedDuplicates,
      failed,
    });
  }

  return results;
}

/**
 * Cursor-paginated notification dispatcher for large audiences (e.g. opening publication).
 * Fetches recipients using an opaque cursor until exhausted and dispatches in bounded batches.
 *
 * @template T
 * @param {object} params
 * @param {(cursor: string | undefined, take: number) => Promise<{ items: T[], nextCursor?: string | null }>} params.fetchBatch
 * @param {(recipient: T) => { userId: string, title: string, message: string, type?: import("@/generated/prisma/enums").NotificationType, entityType?: string, entityId?: string }} params.buildNotification
 * @param {number} [params.batchSize]
 * @param {number} [params.concurrency]
 * @param {any} [params.client]
 */
export async function dispatchBatchedNotifications({
  fetchBatch,
  buildNotification,
  batchSize = 100,
  concurrency = 10,
  client = prisma,
}) {
  let cursor = undefined;
  let totalAttempted = 0;
  let totalDelivered = 0;
  let totalFailed = 0;
  const seenUsers = new Set();

  while (true) {
    const { items, nextCursor } = await fetchBatch(cursor, batchSize);
    if (!Array.isArray(items) || items.length === 0) break;

    const notifications = [];
    for (const recipient of items) {
      const payload = buildNotification(recipient);
      if (!payload?.userId || seenUsers.has(payload.userId)) continue;
      seenUsers.add(payload.userId);
      notifications.push(payload);
    }

    if (notifications.length > 0) {
      const batchResults = await sendBulkNotifications(notifications, {
        batchSize,
        concurrency,
        dedupe: false,
        client,
      });
      const failed = batchResults.filter((r) => r === null).length;
      totalAttempted += batchResults.length;
      totalDelivered += batchResults.length - failed;
      totalFailed += failed;
    }

    if (!nextCursor) break;
    cursor = nextCursor;
  }

  return { totalAttempted, totalDelivered, totalFailed };
}

/**
 * Returns the total unread notification count for a user.
 *
 * @param {string} userId
 */
export async function getUnreadNotificationCount(userId) {
  return prisma.notification.count({
    where: { userId, isRead: false },
  });
}

/**
 * Lists paginated notifications belonging strictly to `userId`, along with unread count.
 *
 * @param {object} params
 * @param {string} params.userId
 * @param {{ page?: number, pageSize?: number, isRead?: boolean, type?: import("@/generated/prisma/enums").NotificationType }} params.query
 */
export async function listStudentNotifications({ userId, query }) {
  const { page = 1, pageSize = 10, isRead, type } = query;
  const where = {
    userId,
    ...(isRead !== undefined ? { isRead } : {}),
    ...(type ? { type } : {}),
  };

  const [total, rows, unreadCount] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getUnreadNotificationCount(userId),
  ]);

  return {
    items: rows.map(toNotificationDto),
    total,
    page,
    pageSize,
    unreadCount,
  };
}

/**
 * Marks a single notification as read after verifying ownership (IDOR protection).
 *
 * @param {object} params
 * @param {string} params.userId
 * @param {string} params.notificationId
 */
export async function markNotificationAsRead({ userId, notificationId }) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing) {
    throw new NotFoundError("Notification not found");
  }

  if (existing.userId !== userId) {
    throw new ForbiddenError("You cannot modify another user's notification");
  }

  if (existing.isRead) {
    return { notification: toNotificationDto(existing) };
  }

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: { isRead: true },
  });

  return { notification: toNotificationDto(updated) };
}

/**
 * Marks all unread notifications belonging to `userId` as read.
 *
 * @param {string} userId
 */
export async function markAllNotificationsAsRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });

  return { updatedCount: result.count };
}
