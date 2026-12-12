/**
 * 偏好配置契约锁 (ADR-017 §5/§10 + designer v1.0-FINAL §4a)
 * FE/BE成对契约测试之FE侧: 锁高优canonical映射定义与活跃/隐藏键子集判定
 */
import { describe, it, expect } from 'vitest';
import { NotificationType } from '@/types';
import {
  ACTIVE_TYPES,
  HIDDEN_TYPES,
  HIGH_PRIORITY_TYPES,
  PREFERENCE_GROUPS,
  isHighPriorityType,
} from '../notificationPrefsConfig';

const ALL_TYPES: NotificationType[] = [
  'task_created',
  'task_assigned',
  'task_completed',
  'task_updated',
  'system_message',
  'agent_message',
  'comment_added',
  'comment_mention',
  'comment_reply',
];

describe('notificationPrefsConfig should_cover_all_types_when_partition_active_hidden', () => {
  it('should_partition_enum_exactly_into_active_and_hidden', () => {
    const union = [...ACTIVE_TYPES, ...HIDDEN_TYPES].sort();
    expect(union).toEqual([...ALL_TYPES].sort());
    const intersection = ACTIVE_TYPES.filter((t) => HIDDEN_TYPES.includes(t));
    expect(intersection).toEqual([]); // 无交集
  });

  it('should_match_canonical_high_priority_set_from_adr_017_sec5', () => {
    // canonical={@提及, 任务指派}; 成对契约测试锁映射定义而非生产者存在性
    expect([...HIGH_PRIORITY_TYPES].sort()).toEqual(['comment_mention', 'task_assigned'].sort());
    expect(isHighPriorityType('comment_mention')).toBe(true);
    expect(isHighPriorityType('task_assigned')).toBe(true);
    expect(isHighPriorityType('comment_added')).toBe(false);
    expect(isHighPriorityType('system_message')).toBe(false);
  });

  it('should_render_exactly_active_keys_when_groups_mapped', () => {
    // 分组渲染域=活跃键全集(A'案: task域整组隐藏)
    const rendered = PREFERENCE_GROUPS.flatMap((g) => g.rows.map((r) => r.type)).sort();
    expect(rendered).toEqual([...ACTIVE_TYPES].sort());
  });

  it('should_mark_comment_mention_high_priority_in_group_rows', () => {
    const mention = PREFERENCE_GROUPS.flatMap((g) => g.rows).find((r) => r.type === 'comment_mention');
    expect(mention?.highPriority).toBe(true);
    const others = PREFERENCE_GROUPS.flatMap((g) => g.rows).filter((r) => r.type !== 'comment_mention');
    expect(others.every((r) => !r.highPriority)).toBe(true); // 渲染域内仅@提及挂高优Tag(task_assigned隐藏)
  });

  it('should_have_5_active_and_4_hidden_keys_per_a_prime_ruling', () => {
    expect(ACTIVE_TYPES).toHaveLength(5);
    expect(HIDDEN_TYPES).toHaveLength(4);
  });
});
