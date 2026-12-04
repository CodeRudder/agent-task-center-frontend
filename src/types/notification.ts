/**
 * 通知中心类型定义 (v1.0.11)
 * 数据契约: designer稿v1.0 §1.2 + BE /notifications v1.0.10实测
 */
export type NotificationType =
  | 'task_created'
  | 'task_assigned'
  | 'task_completed'
  | 'task_updated'
  | 'system_message'
  | 'agent_message'
  | 'comment_added'
  | 'comment_mention'
  | 'comment_reply';

export type NotificationStatus = 'all' | 'read' | 'unread';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  content?: string | null;
  relatedTaskId?: string | null;
  relatedCommentId?: string | null;
  senderId?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationListResult {
  items: Notification[];
  total: number;
}
