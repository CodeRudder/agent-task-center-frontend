/**
 * 顶栏铃铛 (designer稿§2/§3.4-1): Badge角标 + Drawer挂载
 * v1.0.13(SSE批): 轮询→SSE连接生命周期接管(传输层替换, 组件结构零改动·设计稿§4)
 *   - mount: 首拉角标 → 建立SSE; 收到notification.created → store.handleNotificationCreated
 *     (eventId去重+500ms合并, 内部最终调REST刷角标)
 *   - 降级: SSE连续失败≥3次 → 透明回退60s轮询(用户无感知); SSE恢复live → 停轮询+全量拉取一次
 *   - AC8语义升级: unmount关SSE+清轮询定时器, 零泄漏
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useNotificationStore } from '@/stores/notification.store';
import { useAuthStore } from '@/stores/auth.store';
import NotificationDrawer from './NotificationDrawer';
import NotificationSseClient, { SseStatus } from '@/services/notification-sse';

const FALLBACK_POLL_INTERVAL_MS = 60_000;
const BADGE_CAP = 99;

const NotificationBell: React.FC = () => {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { unreadCount, loadUnreadCount, handleNotificationCreated } = useNotificationStore();
  const token = useAuthStore((s) => s.token);
  const clientRef = useRef<NotificationSseClient | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const statusRef = useRef<SseStatus>('connecting');

  // fallback轮询开关(透明降级, 设计稿§4: 用户无感知)
  const startPolling = useCallback(() => {
    if (pollTimerRef.current) return;
    pollTimerRef.current = setInterval(() => void loadUnreadCount(), FALLBACK_POLL_INTERVAL_MS);
  }, [loadUnreadCount]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = null;
  }, []);

  const onSseStatus = useCallback(
    (status: SseStatus) => {
      statusRef.current = status;
      if (status === 'live') {
        stopPolling();
        void loadUnreadCount(); // 重连成功→全量拉取(契约: 无Last-Event-ID续传)
      } else if (status === 'fallback') {
        startPolling();
      }
    },
    [loadUnreadCount, startPolling, stopPolling],
  );

  useEffect(() => {
    if (!token) return undefined;
    void loadUnreadCount(); // 登录后首拉(不变)
    const client = new NotificationSseClient(
      (import.meta as unknown as { env: Record<string, string> }).env.VITE_API_URL || '/api/v1',
      () => useAuthStore.getState().token,
      {
        onEvent: (ev) => {
          if (ev.event !== 'notification.created') return;
          let eventId: string | undefined;
          try {
            eventId = JSON.parse(ev.data)?.id;
          } catch {
            eventId = undefined; // 非JSON数据帧: 无eventId仍合并刷新(依赖窗口去抖)
          }
          handleNotificationCreated(eventId);
        },
        onStatus: onSseStatus,
      },
    );
    clientRef.current = client;
    client.connect();
    return () => {
      // AC8: 卸载清理SSE与轮询, 无内存泄漏
      client.close();
      clientRef.current = null;
      stopPolling();
    };
  }, [token, loadUnreadCount, handleNotificationCreated, onSseStatus, stopPolling]);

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
