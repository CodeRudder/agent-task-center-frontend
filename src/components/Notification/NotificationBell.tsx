/**
 * 顶栏铃铛 (designer稿§2/§3.4-1): Badge角标 + 60s独立轮询(AC8卸载清理) + Drawer挂载
 * 轮询裁决(architect 15:36): 独立60s, 不并入遥测通道; SSE=P2范围外
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useNotificationStore } from '@/stores/notification.store';
import NotificationDrawer from './NotificationDrawer';

const POLL_INTERVAL_MS = 60_000;
const BADGE_CAP = 99;

const NotificationBell: React.FC = () => {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { unreadCount, loadUnreadCount } = useNotificationStore();
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const poll = useCallback(() => {
    loadUnreadCount();
  }, [loadUnreadCount]);

  useEffect(() => {
    poll(); // 登录后首拉
    timerRef.current = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      // AC8: 卸载清理, 无内存泄漏
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [poll]);

  return (
    <>
      <Badge count={unreadCount > BADGE_CAP ? `${BADGE_CAP}+` : unreadCount} offset={[-2, 2]} data-testid="notification-badge">
        <button
          type="button"
          aria-label={`通知${unreadCount > 0 ? `（${unreadCount}条未读）` : ''}`}
          onClick={() => setDrawerOpen(true)}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: 18,
            color: '#6B7280',
            display: 'flex',
            alignItems: 'center',
            padding: 4,
          }}
        >
          <BellOutlined />
        </button>
      </Badge>
      <NotificationDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
};

export default NotificationBell;
