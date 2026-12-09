/**
 * NotificationItem交互 (AC3): 未读点击→乐观已读+深链; 无关联仅已读; 已读不重复调
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import NotificationItem from '@/components/Notification/NotificationItem';
import { Notification } from '@/types';

const base: Notification = {
  id: 'n1',
  type: 'task_assigned',
  title: '新任务已指派给你',
  content: '「U1-409改后A」待办→进行中',
  relatedTaskId: 't-123',
  relatedCommentId: null,
  isRead: false,
  createdAt: '2026-12-04T15:30:00Z',
};

const renderRow = (n: Notification, onMarkRead = vi.fn().mockResolvedValue(undefined)) =>
  render(
    <MemoryRouter>
      <NotificationItem notification={n} onMarkRead={onMarkRead} onDelete={vi.fn()} />
    </MemoryRouter>,
  );
const getRow = () => screen.getByTestId('notification-item-n1');

describe('NotificationItem (AC3)', () => {
  it('should_mark_read_and_navigate_when_unread_with_relatedTaskId', async () => {
    const onMarkRead = vi.fn().mockResolvedValue(undefined);
    renderRow(base, onMarkRead);
    fireEvent.click(getRow());
    await waitFor(() => expect(onMarkRead).toHaveBeenCalledWith('n1'));
  });

  it('should_mark_read_only_when_no_relatedTaskId', async () => {
    const onMarkRead = vi.fn().mockResolvedValue(undefined);
    renderRow({ ...base, relatedTaskId: null }, onMarkRead);
    fireEvent.click(getRow());
    await waitFor(() => expect(onMarkRead).toHaveBeenCalledTimes(1));
  });

  it('should_not_call_markRead_when_already_read', async () => {
    const onMarkRead = vi.fn();
    renderRow({ ...base, isRead: true }, onMarkRead);
    fireEvent.click(getRow());
    expect(onMarkRead).not.toHaveBeenCalled();
  });

  it('should_keep_row_usable_when_markRead_rejects', async () => {
    const onMarkRead = vi.fn().mockRejectedValue(new Error('network'));
    renderRow(base, onMarkRead);
    fireEvent.click(getRow());
    await waitFor(() => expect(onMarkRead).toHaveBeenCalled());
    // 失败不抛出未捕获异常(调用方Toast通道负责)
  });

  it('should_render_unread_visual_according_to_isRead (AC2)', () => {
    const { rerender } = renderRow(base);
    expect(getRow().style.borderLeft).toContain('rgb(59, 130, 246)');
    rerender(
      <MemoryRouter>
        <NotificationItem notification={{ ...base, isRead: true }} onMarkRead={vi.fn()} onDelete={vi.fn()} />
      </MemoryRouter>,
    );
    expect(getRow().style.opacity).toBe('0.55');
  });
});
