/**
 * 通知偏好 store (v1.0.15; ADR-017 §6 + designer v1.0-FINAL §4a)
 * - 乐观保存+失败回滚 (v111 §3.4-2模式; AC-P1)
 * - PUT全量9键: A'案隐藏4键true透传, GET回读深比较回归 (ADR-017 §10)
 * - DND角标冻结闸: shouldFreezeBadge=SSE/轮询角标写入唯一闸 (AC-P5高优突破/静默; AC-P6时段结束恢复由tick迁移驱动)
 */
import { create } from 'zustand';
import { NotificationPreferences, NotificationType, NotificationTypePrefs } from '@/types';
import NotificationService from '@/services/notification.service';
import { isInDndWindow } from '@/utils/dnd';
import { HIGH_PRIORITY_TYPES } from '@/config/notificationPrefsConfig';

interface NotificationPrefsStore {
  prefs: NotificationPreferences | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  /** 派生: 当前时刻处于免打扰冻结窗 (tick/loadPrefs驱动重算) */
  frozen: boolean;

  loadPrefs: () => Promise<void>;
  /** 单type开关乐观切换 (v113 §1.5-1) */
  toggleType: (type: NotificationType) => Promise<void>;
  /** 组开关一次PUT该组全部typePrefs (v113 §1.5-2; 仅渲染域=活跃键) */
  setGroupPref: (types: readonly NotificationType[], value: boolean) => Promise<void>;
  /** 免打扰主开关/高优静默: 单字段乐观 (v113 §1.5-1) */
  updateDnd: (partial: Partial<NotificationPreferences['dnd']>) => Promise<void>;
  /** 时段显式保存 (v113 §1.5-3: 双字段+校验不乐观; 失败抛出由调用方Toast承接) */
  saveDnd: (range: { start: string; end: string }) => Promise<void>;
  /** 周期重算frozen (Bell定时驱动); 返回是否发生冻结状态迁移(解冻→调用方AC-P6恢复拉取) */
  tick: () => boolean;
  /** SSE/轮询角标写入唯一闸: true=该事件不得刷新角标 (冻结且非高优突破) */
  shouldFreezeBadge: (type?: NotificationType) => boolean;
  reset: () => void;
}

const errMessage = (err: unknown): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
  (err as Error)?.message ||
  '保存失败';

/** GET回读深比较回归锁 (PUT直写与回源序列化一致; 漂移时以服务端为准) */
function deepEqualPrefs(a: NotificationPreferences, b: NotificationPreferences): boolean {
  const keysA = Object.keys(a.typePrefs).sort().join(',');
  const keysB = Object.keys(b.typePrefs).sort().join(',');
  if (keysA !== keysB) return false;
  if ((Object.keys(a.typePrefs) as (keyof NotificationTypePrefs)[]).some((k) => a.typePrefs[k] !== b.typePrefs[k])) {
    return false;
  }
  return (
    a.dnd.enabled === b.dnd.enabled &&
    a.dnd.start === b.dnd.start &&
    a.dnd.end === b.dnd.end &&
    a.dnd.muteHighPriority === b.dnd.muteHighPriority
  );
}

export const useNotificationPrefsStore = create<NotificationPrefsStore>((set, get) => ({
  prefs: null,
  loading: false,
  saving: false,
  error: null,
  frozen: false,

  loadPrefs: async () => {
    if (get().prefs || get().loading) return; // 已载入/在途: 幂等跳过
    set({ loading: true, error: null });
    try {
      const prefs = await NotificationService.getPreferences();
      const frozen = prefs.dnd.enabled && isInDndWindow(new Date(), prefs.dnd.start, prefs.dnd.end);
      set({ prefs, loading: false, frozen });
    } catch (err: unknown) {
      set({ loading: false, error: errMessage(err) });
      throw err;
    }
  },

  toggleType: async (type) => {
    const prev = get().prefs;
    if (!prev) return;
    const next: NotificationPreferences = {
      ...prev,
      typePrefs: { ...prev.typePrefs, [type]: !prev.typePrefs[type] },
    };
    set({ prefs: next, saving: true, error: null });
    try {
      const server = await NotificationService.putPreferences(next);
      if (!deepEqualPrefs(server, next)) set({ prefs: server }); // 回读漂移防护
      set({ saving: false });
    } catch (err) {
      set({ prefs: prev, saving: false, error: errMessage(err) }); // 乐观回滚(AC-P1)
      throw err;
    }
  },

  setGroupPref: async (types, value) => {
    const prev = get().prefs;
    if (!prev) return;
    const typePrefs = { ...prev.typePrefs };
    types.forEach((t) => {
      typePrefs[t] = value;
    });
    const next: NotificationPreferences = { ...prev, typePrefs };
    set({ prefs: next, saving: true, error: null });
    try {
      const server = await NotificationService.putPreferences(next); // 全量9键: 隐藏键保持现值(true)透传
      if (!deepEqualPrefs(server, next)) set({ prefs: server });
      set({ saving: false });
    } catch (err) {
      set({ prefs: prev, saving: false, error: errMessage(err) });
      throw err;
    }
  },

  updateDnd: async (partial) => {
    const prev = get().prefs;
    if (!prev) return;
    const next: NotificationPreferences = { ...prev, dnd: { ...prev.dnd, ...partial } };
    set({ prefs: next, saving: true, error: null });
    try {
      const server = await NotificationService.putPreferences(next);
      if (!deepEqualPrefs(server, next)) set({ prefs: server });
      set({ saving: false });
      get().tick(); // enabled切换即时重算冻结态
    } catch (err) {
      set({ prefs: prev, saving: false, error: errMessage(err) });
      throw err;
    }
  },

  saveDnd: async ({ start, end }) => {
    const prev = get().prefs;
    if (!prev) throw new Error('偏好未载入');
    const next: NotificationPreferences = { ...prev, dnd: { ...prev.dnd, start, end } };
    set({ saving: true, error: null });
    try {
      const server = await NotificationService.putPreferences(next);
      set({ prefs: server, saving: false });
      get().tick();
    } catch (err) {
      set({ saving: false, error: errMessage(err) }); // 非乐观: 保持原值
      throw err;
    }
  },

  tick: () => {
    const { prefs, frozen } = get();
    const now =
      !!prefs && prefs.dnd.enabled && isInDndWindow(new Date(), prefs.dnd.start, prefs.dnd.end);
    if (now !== frozen) {
      set({ frozen: now });
      return true; // 迁移发生(解冻方据AC-P6恢复一次真实拉取)
    }
    return false;
  },

  shouldFreezeBadge: (type) => {
    const { prefs, frozen } = get();
    if (!frozen) return false;
    // 高优突破(AC-P5): 高优type默认角标照常刷新; 勾选muteHighPriority后同样冻结
    if (type && HIGH_PRIORITY_TYPES.includes(type) && !prefs?.dnd.muteHighPriority) return false;
    return true; // 非高优/未知type/已静默 → 冻结
  },

  reset: () => set({ prefs: null, loading: false, saving: false, error: null, frozen: false }),
}));

export default useNotificationPrefsStore;
