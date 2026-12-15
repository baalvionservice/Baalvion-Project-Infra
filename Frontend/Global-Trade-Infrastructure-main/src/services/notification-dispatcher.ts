/**
 * @file notification-dispatcher.ts
 * @description Puts an in-app notification in front of the company concerned. Email and SMS are sent
 * by the backend where they exist; nothing here pretends to send them.
 */
import { apiClient } from '@/lib/api-client';
import { logger } from './observability-service';

export type NotificationChannel = 'email' | 'sms' | 'inApp';
export type NotificationPriority = 'low' | 'medium' | 'high' | 'critical';

export interface NotificationPayload {
  companyId: string;
  userId?: string;
  title: string;
  message: string;
  priority: NotificationPriority;
  type: 'system' | 'trade' | 'compliance' | 'finance';
  metadata?: any;
}

export const notificationDispatcher = {
  async dispatch(payload: NotificationPayload) {
    logger.info('NotificationDispatcher', `Dispatching ${payload.type} alert for company ${payload.companyId}`);
    await apiClient.post('/notifications', {
      companyId: payload.companyId,
      userId: payload.userId,
      title: payload.title,
      description: payload.message,
      type: payload.type === 'finance' ? 'order' : payload.type === 'trade' ? 'deal' : 'system',
      isRead: false,
      createdAt: new Date().toISOString()
    });
  },
};
