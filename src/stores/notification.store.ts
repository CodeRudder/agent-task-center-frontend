/**
 * 通知中心 store (v1.0.11)
 * 设计要点: markRead乐观更新(AC3/AC8) + 角标本地同步 + 60s轮询由NotificationBell承载(卸载清理)
 */
import { create } from 'zustand';
import { Notification, NotificationListResult, NotificationStatus } from '@/types';
import NotificationService, { NotificationListParams } from '@/services/notification.service';

interface NotificationStore {
  items: Notification[];
  total: number;
  page: number;
  pageSize: number;
  status: NotificationStatus;
  type?: string;
  unreadCount: number;
  loading: boolean;
  error: string | null;

  loadList: (params?: Partial<NotificationListParams>, append?: boolean) => Promise<void>;
  loadUnreadCount: () => Promise<void>;
  setStatus: (status: NotificationStatus) => void;
  setType: (type?: string) => void;
  setPage: (page: number) => void;
  markRead: (id: string) => Promise<void>; // 乐观: 先置灰后请求, 失败回滚
  markReadBatch: (ids: string[]) => Promise<number>;
  readAll: () => Promise<number>;
  remove: (id: string) => Promise<void>;
  removeBatch: (ids: string[]) => Promise<number>;
  reset: () => void;
}

const DEFAULT_PAGE_SIZE = 20;

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  items: [],
  total: 0,
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
  status: 'all',
  type: undefined,
  unreadCount: 0,
  loading: false,
  error: null,

  loadList: async (params = {}, append = false) => {
    const { status, type, pageSize } = get();
    const page = params.page ?? (append ? get().page + 1 : 1);
    set({ loading: true, error: null });
    try {
      const result: NotificationListResult = await NotificationService.list({
        status,
        type,
        page,
        pageSize: params.pageSize ?? pageSize,
        ...params,
      });
      set((prev) => ({
        items: append ? [...prev.items, ...result.items] : result.items,
        total: result.total,
        page,
        loading: false,
      }));
    } catch (err: any) {
      set({ loading: false, error: err?.response?.data?.message || err?.message || '加载通知失败' });
      throw err;
    }
  },

  loadUnreadCount: async () => {
    try {
      const { count } = await NotificationService.unreadCount();
      set({ unreadCount: count });
    } catch {
      // 角标失败静默(轮询通道), 不打断主流程
    }
  },

  setStatus: (status) => set({ status, page: 1, items: [] }),
  setType: (type) => set({ type, page: 1, items: [] }),
  setPage: (page) => set({ page }),

  // AC3/AC8: 乐观置灰 + 角标-1, 失败回滚并重抛(调用方Toast)
  markRead: async (id) => {
    const prev = get();
    const target = prev.items.find((n) => n.id === id);
    if (!target || target.isRead) return;
    set({
      items: prev.items.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n)),
      unreadCount: Math.max(0, prev.unreadCount - 1),
    });
    try {
      await NotificationService.markRead(id);
    } catch (err) {
      // 回滚
      set({ items: prev.items, unreadCount: prev.unreadCount });
      throw err;
    }
  },

  // AC5: 返回服务端count回显; 本地同步未读角标
  markReadBatch: async (ids) => {
    const { count } = await NotificationService.markReadBatch(ids);
    const idSet = new Set(ids);
    set((prev) => {
      const beforeUnread = prev.items.filter((n) => idSet.has(n.id) && !n.isRead).length;
      return {
        items: prev.items.map((n) => (idSet.has(n.id) ? { ...n, isRead: true, readAt: new Date().toISOString() } : n)),
        unreadCount: Math.max(0, prev.unreadCount - beforeUnread),
      };
    });
    return count;
  },

  readAll: async () => {
    const { count } = await NotificationService.readAll();
    set((prev) => ({
      items: prev.items.map((n) => ({ ...n, isRead: true, readAt: n.readAt ?? new Date().toISOString() })),
      unreadCount: 0,
    }));
    return count;
  },

  remove: async (id) => {
    await NotificationService.remove(id);
    const wasUnread = get().items.find((n) => n.id === id && !n.isRead);
    set((prev) => ({
      items: prev.items.filter((n) => n.id !== id),
      total: Math.max(0, prev.total - 1),
      unreadCount: wasUnread ? Math.max(0, prev.unreadCount - 1) : prev.unreadCount,
    }));
  },

  removeBatch: async (ids) => {
    const { count } = await NotificationService.removeBatch(ids);
    const idSet = new Set(ids);
    set((prev) => {
      const beforeUnread = prev.items.filter((n) => idSet.has(n.id) && !n.isRead).length;
      return {
        items: prev.items.filter((n) => !idSet.has(n.id)),
        total: Math.max(0, prev.total - ids.length),
        unreadCount: Math.max(0, prev.unreadCount - beforeUnread),
      };
    });
    return count;
  },

  reset: () => set({ items: [], total: 0, page: 1, status: 'all', type: undefined, error: null, loading: false }),
}));

export default useNotificationStore;
