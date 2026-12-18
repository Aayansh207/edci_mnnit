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
 */
export async function sendNotification({
  userId,
  title,
  message,
  type = "SYSTEM",
  entityType = undefined,
  entityId = undefined,
}) {
  if (!userId) return null;

  try {
    return await prisma.notification.create({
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
    console.warn("[NOTIFICATION_DISPATCH_WARN]", {
      userId,
      type,
      entityType,
      entityId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * Dispatches notifications to multiple users concurrently while isolating errors.
 *
 * @param {Array<{ userId: string, title: string, message: string, type?: import("@/generated/prisma/enums").NotificationType, entityType?: string, entityId?: string }>} items
 */
export async function sendBulkNotifications(items = []) {
  if (!Array.isArray(items) || items.length === 0) return [];
  return Promise.all(items.map((item) => sendNotification(item)));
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
      orderBy: { createdAt: "desc" },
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
