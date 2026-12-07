/**
 * notification.store DND冻结闸单测 (v1.0.15; AC-P5: 冻结期事件零角标副作用, 高优突破)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockUnreadCount } = vi.hoisted(() => ({ mockUnreadCount: vi.fn() }));

vi.mock('@/services/notification.service', () => ({
  __esModule: true,
  default: class {
    static unreadCount = mockUnreadCount;
    static list = vi.fn();
    static getPreferences = vi.fn();
    static putPreferences = vi.fn();
  },
}));

import { useNotificationStore } from '@/stores/notification.store';
import { useNotificationPrefsStore } from '@/stores/notificationPrefs.store';

const frozenState = (muteHighPriority: boolean) => {
  useNotificationPrefsStore.setState({
    prefs: {
      typePrefs: {
        task_created: true, task_assigned: true, task_completed: true, task_updated: true,
        system_message: true, agent_message: true, comment_added: true, comment_mention: true, comment_reply: true,
      },
      dnd: { enabled: true, start: '00:00', end: '23:59', muteHighPriority },
    },
    frozen: true, // 全天窗: 恒冻结
  });
};

describe('notification.store handleNotificationCreated should_gate_by_dnd_when_frozen (v1.0.15)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockUnreadCount.mockReset().mockResolvedValue({ count: 1 });
    useNotificationPrefsStore.getState().reset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should_skip_badge_refetch_for_normal_type_when_frozen', async () => {
    frozenState(false);
    useNotificationStore.getState().handleNotificationCreated('dnd-1', 'comment_added');
    await vi.advanceTimersByTimeAsync(600);
    expect(mockUnreadCount).not.toHaveBeenCalled(); // 冻结闸: 零角标副作用
  });

  it('should_refetch_for_high_priority_type_when_not_muted', async () => {
    frozenState(false);
    useNotificationStore.getState().handleNotificationCreated('dnd-2', 'comment_mention'); // 高优突破(AC-P5)
    await vi.advanceTimersByTimeAsync(600);
    expect(mockUnreadCount).toHaveBeenCalledTimes(1);
  });

  it('should_skip_high_priority_type_when_mute_enabled', async () => {
    frozenState(true);
    useNotificationStore.getState().handleNotificationCreated('dnd-3', 'comment_mention'); // 高优已静默
    await vi.advanceTimersByTimeAsync(600);
    expect(mockUnreadCount).not.toHaveBeenCalled();
  });

  it('should_refetch_normally_when_not_frozen', async () => {
    useNotificationPrefsStore.setState({ frozen: false, prefs: null });
    useNotificationStore.getState().handleNotificationCreated('dnd-4', 'comment_added');
    await vi.advanceTimersByTimeAsync(600);
    expect(mockUnreadCount).toHaveBeenCalledTimes(1);
  });
});
