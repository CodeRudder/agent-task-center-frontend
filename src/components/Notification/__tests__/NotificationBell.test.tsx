/**
 * NotificationBell (v1.0.13 SSE批): SSE生命周期接管+透明降级轮询+AC8卸载清理
 * 口径(设计稿v113 §4): 组件结构零改动; 降级回退轮询对用户无感知
 */
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, beforeEach, afterEach } from 'vitest';
import NotificationBell from '@/components/Notification/NotificationBell';
import type { SseStatus } from '@/services/notification-sse';

const mockLoadUnreadCount = vi.fn().mockResolvedValue(undefined);
const mockHandleCreated = vi.fn();

vi.mock('@/stores/notification.store', () => ({
  // v1.0.20方案c: 组件新增使用zustand静态API（getState读数广播/setState follower消费）——mock补全模块真实表面
  useNotificationStore: Object.assign(
    () => ({
    unreadCount: (globalThis as Record<string, unknown>).__bellUnread as number ?? 0,
    loadUnreadCount: mockLoadUnreadCount,
    handleNotificationCreated: mockHandleCreated,
    // Drawer挂载所需最小shape
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
    status: 'all',
    loading: false,
    error: null,
    setStatus: vi.fn(),
    setType: vi.fn(),
    setPage: vi.fn(),
    loadList: vi.fn().mockResolvedValue(undefined),
    markRead: vi.fn(),
    markReadBatch: vi.fn(),
    readAll: vi.fn(),
    remove: vi.fn(),
    removeBatch: vi.fn(),
    reset: vi.fn(),
  }), {
      getState: () => ({ unreadCount: (globalThis as Record<string, unknown>).__bellUnread as number ?? 0 }),
      setState: (partial: Record<string, unknown>) => {
        if (typeof partial === 'object' && partial && 'unreadCount' in partial) {
          (globalThis as Record<string, unknown>).__bellUnread = partial.unreadCount;
        }
      },
    }),
}));

vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (sel: (s: { token: string | null }) => unknown) =>
    sel({ token: (globalThis as Record<string, unknown>).__bellToken as string | null ?? 'test-token' }),
}));

// SSE客户端整体mock: 捕获handlers, 由用例驱动状态/事件
const sseInstances: Array<{
  connect: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  handlers: { onEvent: (ev: { event: string; data: string }) => void; onStatus?: (s: SseStatus) => void };
}> = [];

vi.mock('@/services/notification-sse', () => ({
  __esModule: true,
  default: class {
    connect = vi.fn();
    close = vi.fn();
    handlers: { onEvent: (ev: { event: string; data: string }) => void; onStatus?: (s: SseStatus) => void };
    constructor(
      _base: string,
      _token: () => string | null,
      handlers: { onEvent: (ev: { event: string; data: string }) => void; onStatus?: (s: SseStatus) => void },
    ) {
      this.handlers = handlers;
      sseInstances.push(this as never);
    }
  },
}));

const lastClient = () => sseInstances[sseInstances.length - 1];

describe('NotificationBell (v1.0.13 SSE生命周期)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockLoadUnreadCount.mockClear();
    mockHandleCreated.mockClear();
    sseInstances.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as Record<string, unknown>).__bellUnread;
  });

  const renderBell = () =>
    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>,
    );

  it('should_pull_badge_once_on_mount_and_connect_sse', async () => {
    renderBell();
    await act(async () => {});
    expect(mockLoadUnreadCount).toHaveBeenCalledTimes(1); // 首拉
    expect(lastClient().connect).toHaveBeenCalledTimes(1); // SSE建立
  });

  it('should_fall_back_to_60s_polling_when_sse_fallback (透明降级)', async () => {
    renderBell();
    await act(async () => {});
    act(() => lastClient().handlers.onStatus?.('fallback'));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(mockLoadUnreadCount).toHaveBeenCalledTimes(2); // 首拉+1轮询
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(mockLoadUnreadCount).toHaveBeenCalledTimes(3); // 60s节奏
  });

  it('should_stop_polling_and_full_pull_when_sse_recovers_live', async () => {
    renderBell();
    await act(async () => {});
    act(() => lastClient().handlers.onStatus?.('fallback'));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    const callsAtFallback = mockLoadUnreadCount.mock.calls.length;
    act(() => lastClient().handlers.onStatus?.('live')); // SSE恢复
    await act(async () => {});
    expect(mockLoadUnreadCount.mock.calls.length).toBe(callsAtFallback + 1); // live即全量拉取
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    expect(mockLoadUnreadCount.mock.calls.length).toBe(callsAtFallback + 1); // 轮询已停
  });

  it('should_route_notification_created_event_to_store_action', async () => {
    renderBell();
    await act(async () => {});
    act(() => lastClient().handlers.onEvent({ event: 'notification.created', data: '{"id":"n1","type":"comment_added","createdAt":"2026-12-06T00:00:00Z"}' }));
    expect(mockHandleCreated).toHaveBeenCalledWith('n1', 'comment_added'); // v1.0.15: type透传(DND高优突破判定输入)
    act(() => lastClient().handlers.onEvent({ event: 'heartbeat', data: 'ignored' }));
    expect(mockHandleCreated).toHaveBeenCalledTimes(1); // 非created事件不透传
  });

  it('should_close_sse_and_stop_polling_on_unmount (AC8)', async () => {
    const { unmount } = renderBell();
    await act(async () => {});
    act(() => lastClient().handlers.onStatus?.('fallback'));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    const callsBeforeUnmount = mockLoadUnreadCount.mock.calls.length;
    unmount();
    expect(lastClient().close).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(180_000); });
    expect(mockLoadUnreadCount.mock.calls.length).toBe(callsBeforeUnmount); // 卸载后零调用
  });

  it('should_render_bell_button', () => {
    renderBell();
    expect(screen.getByRole('button', { name: /通知/ })).toBeInTheDocument();
  });
});
