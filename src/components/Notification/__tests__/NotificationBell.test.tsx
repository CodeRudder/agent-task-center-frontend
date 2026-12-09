/**
 * NotificationBell (AC1/AC8): 角标=unread-count值; 60s轮询; 卸载清理; 0隐藏
 */
import { render, screen, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, beforeEach, afterEach } from 'vitest';
import NotificationBell from '@/components/Notification/NotificationBell';

const mockLoadUnreadCount = vi.fn().mockResolvedValue(undefined);

vi.mock('@/stores/notification.store', () => ({
  useNotificationStore: () => ({
    unreadCount: (globalThis as any).__bellUnread ?? 0,
    loadUnreadCount: mockLoadUnreadCount,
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
  }),
}));

describe('NotificationBell (AC1/AC8)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockLoadUnreadCount.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as any).__bellUnread;
  });

  const renderBell = () =>
    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>,
    );

  it('should_poll_immediately_then_every_60s (AC8)', async () => {
    renderBell();
    // 首拉(登录后/挂载即拉)
    await act(async () => {});
    expect(mockLoadUnreadCount).toHaveBeenCalledTimes(1);
    // 60s一次
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(mockLoadUnreadCount).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(mockLoadUnreadCount).toHaveBeenCalledTimes(3);
  });

  it('should_clear_interval_on_unmount (AC8卸载清理)', async () => {
    const { unmount } = renderBell();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    const callsAfterMount = mockLoadUnreadCount.mock.calls.length;
    unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    // 卸载后不再轮询
    expect(mockLoadUnreadCount.mock.calls.length).toBe(callsAfterMount);
  });

  it('should_render_bell_button', () => {
    renderBell();
    expect(screen.getByRole('button', { name: /通知/ })).toBeInTheDocument();
  });
});
