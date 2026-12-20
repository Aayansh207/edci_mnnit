export {
  sendNotification,
  sendBulkNotifications,
  dispatchBatchedNotifications,
  getUnreadNotificationCount,
  listStudentNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "./notifications.service";

export {
  NOTIFICATION_TYPES,
  listStudentNotificationsQuerySchema,
} from "./notifications.validation";
