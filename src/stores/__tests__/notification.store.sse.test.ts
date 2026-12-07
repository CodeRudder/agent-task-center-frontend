/**
 * notification.store SSE事件处理单测 (v1.0.13)
 * 覆盖: eventId幂等去重 / 500ms窗口合并→单次loadUnreadCount / 窗口外独立拉取
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockUnreadCount } = vi.hoisted(() => ({ mockUnreadCount: vi.fn() }));

vi.mock('@/services/notification.service', () => ({
  __esModule: true,
  default: class {
    static unreadCount = mockUnreadCount;
    static list = vi.fn();
  },
}));

import { useNotificationStore } from '@/stores/notification.store';

describe('notification.store handleNotificationCreated (v1.0.13)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockUnreadCount.mockReset().mockResolvedValue({ count: 1 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should_dedup_same_eventId_with_zero_extra_fetch', async () => {
    const store = useNotificationStore.getState();
    store.handleNotificationCreated('evt-1');
    store.handleNotificationCreated('evt-1'); // 重复事件: 零副作用
    await vi.advanceTimersByTimeAsync(500);
    await vi.advanceTimersByTimeAsync(500);
    expect(mockUnreadCount).toHaveBeenCalledTimes(1);
  });

  it('should_merge_burst_events_into_single_refetch_within_500ms', async () => {
    const store = useNotificationStore.getState();
    store.handleNotificationCreated('a');
    await vi.advanceTimersByTimeAsync(100);
    store.handleNotificationCreated('b'); // 窗口内第二事件: 合并
    await vi.advanceTimersByTimeAsync(100);
    store.handleNotificationCreated('c');
    expect(mockUnreadCount).toHaveBeenCalledTimes(0); // 窗口未到不拉取
    await vi.advanceTimersByTimeAsync(400);
    expect(mockUnreadCount).toHaveBeenCalledTimes(1); // 合并为一次
  });

  it('should_fetch_again_for_distinct_event_after_window', async () => {
    const store = useNotificationStore.getState();
    store.handleNotificationCreated('x');
    await vi.advanceTimersByTimeAsync(500);
    expect(mockUnreadCount).toHaveBeenCalledTimes(1);
    store.handleNotificationCreated('y'); // 新事件(窗口已过)
    await vi.advanceTimersByTimeAsync(500);
    expect(mockUnreadCount).toHaveBeenCalledTimes(2);
  });
});
