import { prisma } from "@/lib/prisma";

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
