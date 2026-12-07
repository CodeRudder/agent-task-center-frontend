/**
 * 通知偏好设置页 (v113 §1.1/§1.4; ADR-017 §6)
 * 路由唯一承载面 /settings/notifications; Drawer底部入口与头像下拉均指向此路由
 * A'案: 仅渲染活跃键分组(评论协作/系统与Agent), task域组整组隐藏(ADR-017 §10)
 */
import React, { useCallback, useEffect } from 'react';
import { Button, Skeleton } from 'antd';
import { NotificationType } from '@/types';
import { useNotificationPrefsStore } from '@/stores/notificationPrefs.store';
import { PREFERENCE_GROUPS } from '@/config/notificationPrefsConfig';
import { useToast } from '@/hooks/useToast';
import PreferenceGroup from '@/components/Notification/PreferenceGroup';
import DndSection from '@/components/Notification/DndSection';

const NotificationPreferencesPage: React.FC = () => {
  const { showToast } = useToast();
  const prefs = useNotificationPrefsStore((s) => s.prefs);
  const loading = useNotificationPrefsStore((s) => s.loading);
  const saving = useNotificationPrefsStore((s) => s.saving);
  const error = useNotificationPrefsStore((s) => s.error);
  const loadPrefs = useNotificationPrefsStore((s) => s.loadPrefs);
  const toggleType = useNotificationPrefsStore((s) => s.toggleType);
  const setGroupPref = useNotificationPrefsStore((s) => s.setGroupPref);
  const updateDnd = useNotificationPrefsStore((s) => s.updateDnd);
  const saveDnd = useNotificationPrefsStore((s) => s.saveDnd);

  useEffect(() => {
    if (!prefs) void loadPrefs().catch(() => undefined); // 错误经error态内联重试承接
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 乐观失败统一Toast(回滚在store; AC-P1)
  const handleToggleType = useCallback(
    async (type: NotificationType) => {
      try {
        await toggleType(type);
      } catch {
        showToast('保存失败，请重试', 'error');
      }
    },
    [toggleType, showToast],
  );

  const handleGroupToggle = useCallback(
    async (types: readonly NotificationType[], value: boolean) => {
      try {
        await setGroupPref(types, value);
      } catch {
        showToast('保存失败，请重试', 'error');
      }
    },
    [setGroupPref, showToast],
  );

  const handleToggleEnabled = useCallback(async () => {
    try {
      await updateDnd({ enabled: !(prefs?.dnd.enabled ?? false) });
    } catch {
      showToast('保存失败，请重试', 'error');
    }
  }, [updateDnd, prefs, showToast]);

  const handleMuteChange = useCallback(
    async (value: boolean) => {
      try {
        await updateDnd({ muteHighPriority: value });
      } catch {
        showToast('保存失败，请重试', 'error');
      }
    },
    [updateDnd, showToast],
  );

  const handleSaveRange = useCallback(
    async (range: { start: string; end: string }) => {
      try {
        await saveDnd(range);
        showToast('免打扰时段已保存', 'success');
      } catch {
        showToast('时段保存失败，请重试', 'error');
      }
    },
    [saveDnd, showToast],
  );

  if (loading) {
    return (
      <div style={{ maxWidth: 640, margin: '24px auto', padding: '0 16px' }}>
        <Skeleton active paragraph={{ rows: 2 }} style={{ marginBottom: 16 }} />
        <Skeleton active paragraph={{ rows: 4 }} style={{ marginBottom: 16 }} />
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
    );
  }

  if (error || !prefs) {
    return (
      <div style={{ maxWidth: 640, margin: '24px auto', padding: '0 16px' }}>
        <div style={{ padding: '12px 16px', background: '#FEF2F2', borderRadius: 8, color: '#B91C1C', fontSize: 13 }}>
          {error || '偏好加载失败'}
          <Button type="link" size="small" onClick={() => void loadPrefs().catch(() => undefined)}>
            重试
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 640, margin: '24px auto', padding: '0 16px' }} data-testid="notification-preferences-page">
      <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 4 }}>通知偏好设置</h2>
      <p style={{ fontSize: 13, color: '#6B7280', marginBottom: 16 }}>控制你收到哪些通知，以及免打扰时段。</p>
      {PREFERENCE_GROUPS.map((group) => (
        <PreferenceGroup
          key={group.key}
          group={group}
          prefs={prefs}
          disabled={saving}
          onToggleType={(t) => void handleToggleType(t)}
          onGroupToggle={(types, value) => void handleGroupToggle(types, value)}
        />
      ))}
      <DndSection
        dnd={prefs.dnd}
        saving={saving}
        onToggleEnabled={() => void handleToggleEnabled()}
        onMuteHighPriorityChange={(v) => void handleMuteChange(v)}
        onSaveRange={handleSaveRange}
      />
    </div>
  );
};

export default NotificationPreferencesPage;
