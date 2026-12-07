/**
 * 通知中心 API 服务 (v1.0.11)
 * 端点契约: designer稿§1.1 (BE v1.0.10已就位, 实机探针确认)
 * 注: POST /notifications 与 /notifications/push 为系统/服务端专用, FE不暴露
 */
import apiClient from './api';
import { Notification, NotificationListResult, NotificationPreferences, NotificationStatus } from '@/types';

export interface NotificationListParams {
  status?: NotificationStatus;
  type?: string;
  page?: number;
  pageSize?: number;
}

export interface UnreadCountResult {
  count: number;
}

export interface BatchResult {
  count: number;
}

export class NotificationService {
  /** 通知列表 {items, total} */
  static async list(params: NotificationListParams = {}): Promise<NotificationListResult> {
    const response = await apiClient.get('/notifications', { params });
    return response.data.data || response.data;
  }

  /** 未读数 (角标) */
  static async unreadCount(): Promise<UnreadCountResult> {
    const response = await apiClient.get('/notifications/unread-count');
    return response.data.data || response.data;
  }

  /** 单条详情 */
  static async getById(id: string): Promise<Notification> {
    const response = await apiClient.get(`/notifications/${id}`);
    return response.data.data || response.data;
  }

  /** 单条标记已读 */
  static async markRead(id: string): Promise<Notification> {
    const response = await apiClient.post(`/notifications/${id}/read`);
    return response.data.data || response.data;
  }

  /** 批量已读 */
  static async markReadBatch(notificationIds: string[]): Promise<BatchResult> {
    const response = await apiClient.post('/notifications/mark-read', { notificationIds });
    return response.data.data || response.data;
  }

  /** 全部已读 */
  static async readAll(): Promise<BatchResult> {
    const response = await apiClient.post('/notifications/read-all');
    return response.data.data || response.data;
  }

  /** 单条删除 */
  static async remove(id: string): Promise<void> {
    await apiClient.delete(`/notifications/${id}`);
  }

  /** 批量删除 */
  static async removeBatch(notificationIds: string[]): Promise<BatchResult> {
    const response = await apiClient.delete('/notifications', { data: { notificationIds } });
    return response.data.data || response.data;
  }

  /** 偏好读取 (v1.0.15; BE v1.0.13已上线: 无行返默认全true+dnd关闭) */
  static async getPreferences(): Promise<NotificationPreferences> {
    const response = await apiClient.get('/notifications/preferences');
    return response.data.data || response.data;
  }

  /** 偏好全量覆盖 (PUT; 契约不变: 9键白名单+HH:mm校验+start≠end) */
  static async putPreferences(prefs: NotificationPreferences): Promise<NotificationPreferences> {
    const response = await apiClient.put('/notifications/preferences', prefs);
    return response.data.data || response.data;
  }
}

export default NotificationService;
