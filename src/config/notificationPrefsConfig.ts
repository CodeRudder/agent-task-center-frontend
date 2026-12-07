/**
 * 通知偏好配置常量 (v1.0.15; ADR-017 §5/§10 + designer v1.0-FINAL §4a)
 * A'案(PM 04:45终裁): 仅渲染活跃键5个; task域4键隐藏(生产者缺失); 组三态只计活跃键
 * 高优canonical集合: FE本地映射定义, FE/BE成对契约测试锁定义(不锁生产者存在性)
 */
import { NotificationType } from '@/types';

/** 高优type canonical集合 (ADR-017 §5: @提及/任务指派; 高优豁免仅作用DND角标冻结, 不豁免type开关) */
export const HIGH_PRIORITY_TYPES: readonly NotificationType[] = ['comment_mention', 'task_assigned'];

/** A'案活跃键=5: 当前有生产者(system/agent经通用create + 评论链3种) */
export const ACTIVE_TYPES: readonly NotificationType[] = [
  'comment_mention',
  'comment_added',
  'comment_reply',
  'system_message',
  'agent_message',
];

/** A'案隐藏键=4: task域(3死方法dev1删除+TASK_UPDATED零生产路径); task producer接线后FE解除隐藏 */
export const HIDDEN_TYPES: readonly NotificationType[] = [
  'task_created',
  'task_assigned',
  'task_completed',
  'task_updated',
];

export interface PreferenceRowConfig {
  type: NotificationType;
  label: string;
  description: string;
  /** 高优标识Tag(与v111 §3.1 primary感知色一致) */
  highPriority?: boolean;
}

export interface PreferenceGroupConfig {
  key: string;
  title: string;
  rows: PreferenceRowConfig[];
}

/** 偏好设置分组 (v113 §1.4线框; task流转组整组隐藏=A'案落地面) */
export const PREFERENCE_GROUPS: PreferenceGroupConfig[] = [
  {
    key: 'comment',
    title: '评论协作',
    rows: [
      { type: 'comment_mention', label: '@提及我', description: '有人@你时立即提醒', highPriority: true },
      { type: 'comment_added', label: '新评论', description: '任务下的新评论' },
      { type: 'comment_reply', label: '回复我的评论', description: '有人回复你' },
    ],
  },
  {
    key: 'system',
    title: '系统与Agent',
    rows: [
      { type: 'system_message', label: '系统通知', description: '平台公告与维护' },
      { type: 'agent_message', label: 'Agent消息', description: 'Agent执行通报' },
    ],
  },
];

export const isHighPriorityType = (type: NotificationType): boolean => HIGH_PRIORITY_TYPES.includes(type);

/** DND展示默认区间 (与BE DEFAULT_NOTIFICATION_PREFERENCES一致; GET始终返回完整dnd, 此值仅防御) */
export const DND_DEFAULT_RANGE = { start: '22:00', end: '07:00' } as const;
