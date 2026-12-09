/**
 * 通知列表 (designer稿§2): items渲染 + 加载更多(分页append) + 加载/空态
 */
import React from 'react';
import { Button, Skeleton } from 'antd';
import { Notification } from '@/types';
import NotificationItem from './NotificationItem';

export interface NotificationListProps {
  items: Notification[];
  loading: boolean;
  total: number;
  loadedCount: number;
  onMarkRead: (id: string) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
  onLoadMore: () => void;
  emptyText?: string;
}

const NotificationList: React.FC<NotificationListProps> = ({
  items,
  loading,
  total,
  loadedCount,
  onMarkRead,
  onDelete,
  onLoadMore,
  emptyText = '🔔 暂无通知，保持专注',
}) => {
  if (loading && items.length === 0) {
    return (
      <div style={{ padding: 16 }} data-testid="notification-skeleton">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} active avatar paragraph={{ rows: 1 }} style={{ marginBottom: 12 }} />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div style={{ padding: 48, textAlign: 'center', color: '#9CA3AF' }} data-testid="notification-empty">
        <div style={{ fontSize: 40 }}>{emptyText.slice(0, 2)}</div>
        <div style={{ marginTop: 8 }}>{emptyText.slice(2)}</div>
      </div>
    );
  }

  const hasMore = loadedCount < total;

  return (
    <div data-testid="notification-list">
      {items.map((n) => (
        <div key={n.id} className="notification-item-row" onMouseEnter={(e) => {
          const btn = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.notification-item-delete');
          if (btn) btn.style.opacity = '1';
        }} onMouseLeave={(e) => {
          const btn = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.notification-item-delete');
          if (btn) btn.style.opacity = '0';
        }}>
          <NotificationItem notification={n} onMarkRead={onMarkRead} onDelete={onDelete} />
        </div>
      ))}
      {hasMore && (
        <div style={{ textAlign: 'center', padding: 12 }}>
          <Button type="link" loading={loading} onClick={onLoadMore}>
            加载更多
          </Button>
        </div>
      )}
      {!hasMore && total > 0 && (
        <div style={{ textAlign: 'center', color: '#D1D5DB', fontSize: 12, padding: '8px 0' }}>已全部加载</div>
      )}
    </div>
  );
};

export default NotificationList;
