/**
 * 顶栏铃铛 (designer稿§2/§3.4-1): Badge角标 + Drawer挂载
 * v1.0.13(SSE批): 轮询→SSE连接生命周期接管(传输层替换, 组件结构零改动·设计稿§4)
 *   - mount: 首拉角标 → 建立SSE; 收到notification.created → store.handleNotificationCreated
 *     (eventId去重+500ms合并, 内部最终调REST刷角标)
 *   - 降级: SSE连续失败≥3次 → 透明回退60s轮询(用户无感知); SSE恢复live → 停轮询+全量拉取一次
 *   - AC8语义升级: unmount关SSE+清轮询定时器, 零泄漏
 * v1.0.15(ADR-017 §4/AC-P5/P6): DND冻结期SSE事件与轮询均不刷角标(高优突破由store闸判定);
 *   🌙标识; 20s tick重算冻结态, 解冻迁移→一次unread-count拉取恢复真实值
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useNotificationStore } from '@/stores/notification.store';
import { useNotificationPrefsStore } from '@/stores/notificationPrefs.store';
import { useAuthStore } from '@/stores/auth.store';
import { NotificationType } from '@/types';
import NotificationDrawer from './NotificationDrawer';
import NotificationSseClient, { SseStatus } from '@/services/notification-sse';

const FALLBACK_POLL_INTERVAL_MS = 60_000;
const DND_TICK_INTERVAL_MS = 20_000;
const BADGE_CAP = 99;

const NotificationBell: React.FC = () => {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { unreadCount, loadUnreadCount, handleNotificationCreated } = useNotificationStore();
  const frozen = useNotificationPrefsStore((s) => s.frozen);
  const stateToken = useAuthStore((s) => s.token);
  // hotfix v1013-sse-token: 实际登录流走authStore.ts(LoginPage/Layout/App), 仅写localStorage('accessToken')
  // 不写本store→stateToken永null→SSE永不握手(TC-FE-01 P0根因)。localStorage优先=与axios拦截器同源
  // (单一事实源; refreshToken轮换/登出清除即时一致, store兜底); 覆盖登录不刷新/刷新恢复/登出三路径
  const token = (typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null) ?? stateToken;
  const clientRef = useRef<NotificationSseClient | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const statusRef = useRef<SseStatus>('connecting');

  // fallback轮询开关(透明降级, 设计稿§4: 用户无感知); DND冻结期轮询同样不刷角标(AC-P5)
  const startPolling = useCallback(() => {
    if (pollTimerRef.current) return;
    pollTimerRef.current = setInterval(() => {
      if (!useNotificationPrefsStore.getState().frozen) void loadUnreadCount();
    }, FALLBACK_POLL_INTERVAL_MS);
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
        // 重连成功→全量拉取(契约: 无Last-Event-ID续传); DND冻结期跳过(AC-P5, 解冻时AC-P6恢复)
        if (!useNotificationPrefsStore.getState().frozen) void loadUnreadCount();
      } else if (status === 'fallback') {
        startPolling();
      }
    },
    [loadUnreadCount, startPolling, stopPolling],
  );

  // v1.0.15: 偏好载入(幂等) + 20s tick重算冻结态; 解冻迁移→AC-P6一次真实拉取恢复角标
  useEffect(() => {
    if (!token) return undefined;
    void useNotificationPrefsStore.getState().loadPrefs().catch(() => undefined);
    const timer = setInterval(() => {
      const ended = useNotificationPrefsStore.getState().tick();
      if (ended && !useNotificationPrefsStore.getState().frozen) void loadUnreadCount();
    }, DND_TICK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [token, loadUnreadCount]);

  useEffect(() => {
    if (!token) return undefined;
    void loadUnreadCount(); // 登录后首拉(不变)
    const client = new NotificationSseClient(
      (import.meta as unknown as { env: Record<string, string> }).env.VITE_API_URL || '/api/v1',
      () => (typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null) ?? useAuthStore.getState().token,
      {
        onEvent: (ev) => {
          if (ev.event !== 'notification.created') return;
          let eventId: string | undefined;
          let eventType: NotificationType | undefined;
          try {
            const data = JSON.parse(ev.data);
            eventId = data?.id;
            eventType = data?.type; // SSE事件体含type(契约§C): DND高优突破判定输入
          } catch {
            eventId = undefined; // 非JSON数据帧: 无eventId仍合并刷新(依赖窗口去抖)
          }
          handleNotificationCreated(eventId, eventType);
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
      <span style={{ display: 'flex', alignItems: 'center' }}>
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
        {frozen && (
          <span data-testid="dnd-indicator" title="免打扰中" style={{ fontSize: 12, marginLeft: 2 }} aria-label="免打扰中">
            🌙
          </span>
        )}
      </span>
      <NotificationDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
};

export default NotificationBell;
