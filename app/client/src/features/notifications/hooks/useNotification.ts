import { useContext } from 'react';
import { NotificationContext, type NotificationContextValue } from '@/features/notifications/context/notification-context';

const defaultNotificationContext: NotificationContextValue = {
  notifications: [],
  unreadCount: 0,
  markAsRead: () => {},
  markNotificationAsRead: () => {},
  markAllRead: () => {},
  markAllNotificationsAsRead: () => {},
  clearNotifications: () => {},
};

// hook to consume notification context
export function useNotification(): NotificationContextValue {
  const context = useContext(NotificationContext);
  return context || defaultNotificationContext;
}
export default useNotification;
