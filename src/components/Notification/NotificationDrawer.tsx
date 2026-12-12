/**
 * 通知抽屉 (designer稿§2/§3.4-1/3/7/8): Tab[全部|未读] + 全部已读 + 列表 + Esc关闭 + 键盘可达
 */
import React, { useEffect } from 'react';
import { Drawer, Tabs, Button, Popconfirm } from 'antd';
import { CheckOutlined, SettingOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useNotificationStore } from '@/stores/notification.store';
import { useNotificationPrefsStore } from '@/stores/notificationPrefs.store';
import { useToast } from '@/hooks/useToast';
import NotificationList from './NotificationList';

export interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
}

const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const frozen = useNotificationPrefsStore((s) => s.frozen);
  const dnd = useNotificationPrefsStore((s) => s.prefs?.dnd);
  const {
    items,
    total,
    loading,
    error,
    status,
    unreadCount,
    setStatus,
    loadList,
    loadUnreadCount,
    markRead,
    readAll,
    remove,
  } = useNotificationStore();

  // 打开即拉取; 切换status重拉
  useEffect(() => {
    if (open) loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, status]);

  // AC7: Esc关闭
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleMarkRead = async (id: string) => {
    try {
      await markRead(id); // 乐观+回滚在store
    } catch {
      showToast('标记已读失败，请重试', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      // v1.0.13幂等口径(设计稿§3.1/§3.2建议②): BE统一204后重复删除同=2xx成功
      // → 此处无需特判; 本地filter对"条目已不在列表"天然no-op, 角标以服务端unread-count重算为准
      await remove(id);
      await loadUnreadCount();
      showToast('已删除', 'success');
    } catch {
      // 404仅用于「非本人数据/从未存在」(§3.1边界) → 保留错误Toast
      showToast('删除失败，请重试', 'error');
    }
  };

  const handleReadAll = async () => {
    try {
      const count = await readAll();
      await loadUnreadCount();
      showToast(`已全部读完（${count}条）`, 'success');
    } catch {
      showToast('操作失败，请重试', 'error');
    }
  };

  const handleViewAll = () => {
    onClose();
    navigate('/notifications');
  };

  const handleOpenSettings = () => {
    onClose();
    navigate('/settings/notifications'); // v113 §1.1入口A(主): Drawer底部→唯一设置承载面
  };

  const handleErrorRetry = () => {
    loadList();
  };

  return (
    <Drawer
      title="通知中心"
      placement="right"
      width={400}
      open={open}
      onClose={onClose}
      destroyOnClose
      headerStyle={{ padding: '12px 16px' }}
      extra={
        <Popconfirm title="将所有通知标记为已读？" onConfirm={handleReadAll} okText="全部已读" cancelText="取消">
          <Button type="text" icon={<CheckOutlined />} disabled={unreadCount === 0} data-testid="notification-read-all">
            全部已读
          </Button>
        </Popconfirm>
      }
    >
      {/* AC-P5: 免打扰生效提示条(操作不受限, 仅角标冻结语义提示) */}
      {frozen && dnd && (
        <div
          style={{ margin: '8px 0', padding: '8px 12px', background: '#EFF6FF', borderRadius: 8, color: '#1D4ED8', fontSize: 13 }}
          data-testid="dnd-banner"
        >
          🌙 免打扰中 {dnd.start}–{dnd.end} · {dnd.muteHighPriority ? '高优已静默' : '高优提醒继续'}
        </div>
      )}
      <Tabs
        activeKey={status === 'unread' ? 'unread' : 'all'}
        onChange={(k) => setStatus(k as 'all' | 'unread')}
        items={[
          { key: 'all', label: `全部${status === 'all' ? `(${total})` : ''}` },
          { key: 'unread', label: `未读${status === 'unread' ? `(${total})` : ''}` },
        ]}
        size="small"
      />
      {error && (
        <div style={{ margin: '8px 0', padding: '8px 12px', background: '#FEF2F2', borderRadius: 8, color: '#B91C1C', fontSize: 13 }}>
          {error}
          <Button type="link" size="small" onClick={handleErrorRetry}>
            重试
          </Button>
        </div>
      )}
      <NotificationList
        items={items}
        loading={loading}
        total={total}
        loadedCount={items.length}
        onMarkRead={handleMarkRead}
        onDelete={handleDelete}
        onLoadMore={() => loadList({}, true)}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderTop: '1px solid #F3F4F6' }}>
        <Button type="link" icon={<SettingOutlined />} onClick={handleOpenSettings} data-testid="notification-settings-link">
          通知设置
        </Button>
        <Button type="link" onClick={handleViewAll}>
          查看全部通知 →
        </Button>
      </div>
    </Drawer>
  );
};

export default NotificationDrawer;
