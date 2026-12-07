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

// ===== v1.0.15 通知偏好 (ADR-017 §1.2契约; 对齐BE NotificationPreferencesDto) =====
/** 9键类型开关; 键集与NotificationType枚举1:1; PUT全量覆盖(A'案: 4隐藏键true透传) */
export type NotificationTypePrefs = Record<NotificationType, boolean>;

export interface NotificationDndPrefs {
  enabled: boolean;
  /** HH:mm */
  start: string;
  /** HH:mm */
  end: string;
  muteHighPriority: boolean;
}

export interface NotificationPreferences {
  typePrefs: NotificationTypePrefs;
  dnd: NotificationDndPrefs;
}
