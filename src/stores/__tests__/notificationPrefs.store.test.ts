/**
 * 通知偏好 store 单测 (v1.0.15; ADR-017 §6/§10 + AC-P1/P2/P5)
 * 覆盖: 乐观保存+回滚 / 组派生渲染域 / PUT全量9键隐藏键透传 / GET回读深比较 /
 *       DND冻结闸shouldFreezeBadge矩阵(高优突破/静默) / tick迁移
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockGetPrefs, mockPutPrefs } = vi.hoisted(() => ({ mockGetPrefs: vi.fn(), mockPutPrefs: vi.fn() }));

vi.mock('@/services/notification.service', () => ({
  __esModule: true,
  default: class {
    static getPreferences = mockGetPrefs;
    static putPreferences = mockPutPrefs;
  },
}));

import { useNotificationPrefsStore } from '@/stores/notificationPrefs.store';
import { NotificationPreferences } from '@/types';

const fullPrefs = (over?: Partial<NotificationPreferences>): NotificationPreferences => ({
  typePrefs: {
    task_created: true,
    task_assigned: true,
    task_completed: true,
    task_updated: true,
    system_message: true,
    agent_message: true,
    comment_added: true,
    comment_mention: true,
    comment_reply: true,
  },
  dnd: { enabled: false, start: '22:00', end: '07:00', muteHighPriority: false },
  ...over,
});

describe('notificationPrefs store should_load_once_when_loadPrefs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0)); // 白天12:00: 默认窗(22-07)外
    mockGetPrefs.mockReset().mockResolvedValue(fullPrefs());
    mockPutPrefs.mockReset().mockImplementation(async (p) => p); // 默认回显=直写一致
    useNotificationPrefsStore.getState().reset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should_fetch_and_set_frozen_false_when_outside_window', async () => {
    await useNotificationPrefsStore.getState().loadPrefs();
    expect(mockGetPrefs).toHaveBeenCalledTimes(1);
    expect(useNotificationPrefsStore.getState().prefs?.dnd.enabled).toBe(false);
    expect(useNotificationPrefsStore.getState().frozen).toBe(false);
  });

  it('should_skip_refetch_when_already_loaded', async () => {
    await useNotificationPrefsStore.getState().loadPrefs();
    await useNotificationPrefsStore.getState().loadPrefs();
    expect(mockGetPrefs).toHaveBeenCalledTimes(1);
  });

  it('should_set_error_and_rethrow_when_fetch_fails', async () => {
    mockGetPrefs.mockRejectedValueOnce(new Error('boom'));
    await expect(useNotificationPrefsStore.getState().loadPrefs()).rejects.toThrow('boom');
    expect(useNotificationPrefsStore.getState().error).toBe('boom');
  });
});

describe('notificationPrefs store should_optimistic_toggle_with_rollback_when_toggleType', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0));
    mockPutPrefs.mockReset().mockImplementation(async (p) => p);
    mockGetPrefs.mockReset();
    useNotificationPrefsStore.getState().reset();
    useNotificationPrefsStore.setState({ prefs: fullPrefs() });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should_flip_value_and_keep_when_put_echoes', async () => {
    await useNotificationPrefsStore.getState().toggleType('comment_added');
    const prefs = useNotificationPrefsStore.getState().prefs!;
    expect(prefs.typePrefs.comment_added).toBe(false);
    expect(mockPutPrefs).toHaveBeenCalledTimes(1);
    const sent = mockPutPrefs.mock.calls[0][0] as NotificationPreferences;
    expect(Object.keys(sent.typePrefs)).toHaveLength(9); // 全量9键
  });

  it('should_rollback_and_rethrow_when_put_fails', async () => {
    mockPutPrefs.mockRejectedValueOnce(new Error('500'));
    await expect(useNotificationPrefsStore.getState().toggleType('comment_added')).rejects.toThrow('500');
    expect(useNotificationPrefsStore.getState().prefs!.typePrefs.comment_added).toBe(true); // 回滚(AC-P1)
    expect(useNotificationPrefsStore.getState().error).toBe('500');
  });

  it('should_adopt_server_value_when_readback_drifts', async () => {
    const server = fullPrefs();
    server.typePrefs.comment_added = true;
    server.typePrefs.comment_mention = false; // 服务端漂移位
    mockPutPrefs.mockResolvedValueOnce(server);
    await useNotificationPrefsStore.getState().toggleType('comment_added');
    expect(useNotificationPrefsStore.getState().prefs!.typePrefs.comment_mention).toBe(false); // 以服务端为准
  });
});

describe('notificationPrefs store should_group_put_rendered_keys_when_setGroupPref', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0));
    mockPutPrefs.mockReset().mockImplementation(async (p) => p);
    useNotificationPrefsStore.getState().reset();
    useNotificationPrefsStore.setState({ prefs: fullPrefs() });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should_set_only_group_keys_but_send_full_nine', async () => {
    await useNotificationPrefsStore.getState().setGroupPref(['comment_added', 'comment_mention', 'comment_reply'], false);
    const prefs = useNotificationPrefsStore.getState().prefs!;
    expect(prefs.typePrefs.comment_added).toBe(false);
    expect(prefs.typePrefs.comment_mention).toBe(false);
    expect(prefs.typePrefs.system_message).toBe(true); // 组外活跃键不动
    expect(prefs.typePrefs.task_created).toBe(true); // A'案隐藏键true透传
    const sent = mockPutPrefs.mock.calls[0][0] as NotificationPreferences;
    expect(Object.keys(sent.typePrefs)).toHaveLength(9);
    expect(sent.typePrefs.task_created).toBe(true);
  });

  it('should_rollback_whole_group_when_put_fails', async () => {
    mockPutPrefs.mockRejectedValueOnce(new Error('400'));
    await expect(
      useNotificationPrefsStore.getState().setGroupPref(['system_message', 'agent_message'], false),
    ).rejects.toThrow('400');
    const prefs = useNotificationPrefsStore.getState().prefs!;
    expect(prefs.typePrefs.system_message).toBe(true);
    expect(prefs.typePrefs.agent_message).toBe(true);
  });
});

describe('notificationPrefs store should_gate_badge_refresh_when_dnd_frozen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockGetPrefs.mockReset();
    mockPutPrefs.mockReset().mockImplementation(async (p) => p);
    useNotificationPrefsStore.getState().reset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const setFrozenPrefs = (muteHighPriority: boolean) => {
    useNotificationPrefsStore.setState({
      prefs: fullPrefs({ dnd: { enabled: true, start: '00:00', end: '23:59', muteHighPriority } }),
      frozen: true, // 全天窗: 恒在冻结态
    });
  };

  it('should_not_freeze_when_outside_window', () => {
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0));
    useNotificationPrefsStore.setState({
      prefs: fullPrefs({ dnd: { enabled: true, start: '22:00', end: '07:00', muteHighPriority: false } }),
    });
    useNotificationPrefsStore.getState().tick();
    expect(useNotificationPrefsStore.getState().shouldFreezeBadge('comment_added')).toBe(false);
  });

  it('should_freeze_non_high_type_when_frozen', () => {
    vi.setSystemTime(new Date(2026, 11, 8, 23, 0));
    setFrozenPrefs(false);
    useNotificationPrefsStore.getState().tick();
    expect(useNotificationPrefsStore.getState().shouldFreezeBadge('comment_added')).toBe(true);
    expect(useNotificationPrefsStore.getState().shouldFreezeBadge(undefined)).toBe(true); // 未知type冻结
    expect(useNotificationPrefsStore.getState().shouldFreezeBadge('task_created')).toBe(true);
  });

  it('should_bypass_high_type_when_not_muted', () => {
    vi.setSystemTime(new Date(2026, 11, 8, 23, 0));
    setFrozenPrefs(false);
    useNotificationPrefsStore.getState().tick();
    expect(useNotificationPrefsStore.getState().shouldFreezeBadge('comment_mention')).toBe(false); // AC-P5高优突破
    expect(useNotificationPrefsStore.getState().shouldFreezeBadge('task_assigned')).toBe(false);
  });

  it('should_freeze_high_type_when_mute_enabled', () => {
    vi.setSystemTime(new Date(2026, 11, 8, 23, 0));
    setFrozenPrefs(true);
    useNotificationPrefsStore.getState().tick();
    expect(useNotificationPrefsStore.getState().shouldFreezeBadge('comment_mention')).toBe(true); // 高优已静默
  });

  it('should_not_freeze_when_prefs_absent', () => {
    expect(useNotificationPrefsStore.getState().shouldFreezeBadge('comment_added')).toBe(false);
  });
});

describe('notificationPrefs store should_report_transition_when_tick_crosses_window', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockGetPrefs.mockReset();
    mockPutPrefs.mockReset().mockImplementation(async (p) => p);
    useNotificationPrefsStore.getState().reset();
    useNotificationPrefsStore.setState({
      prefs: fullPrefs({ dnd: { enabled: true, start: '22:00', end: '07:00', muteHighPriority: false } }),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should_signal_transition_when_window_covers_then_exits', () => {
    vi.setSystemTime(new Date(2026, 11, 8, 23, 0)); // 23:00在窗内
    expect(useNotificationPrefsStore.getState().tick()).toBe(true); // false→true
    expect(useNotificationPrefsStore.getState().frozen).toBe(true);
    vi.setSystemTime(new Date(2026, 11, 9, 8, 0)); // 次日08:00出窗(AC-P6)
    expect(useNotificationPrefsStore.getState().tick()).toBe(true); // true→false
    expect(useNotificationPrefsStore.getState().frozen).toBe(false);
    expect(useNotificationPrefsStore.getState().tick()).toBe(false); // 无迁移
  });

  it('should_recompute_frozen_when_dnd_disabled_via_updateDnd', async () => {
    vi.setSystemTime(new Date(2026, 11, 8, 23, 0));
    useNotificationPrefsStore.getState().tick();
    expect(useNotificationPrefsStore.getState().frozen).toBe(true);
    await useNotificationPrefsStore.getState().updateDnd({ enabled: false });
    expect(useNotificationPrefsStore.getState().frozen).toBe(false); // updateDnd内部tick
  });

  it('should_not_optimistic_apply_range_when_saveDnd_in_flight', async () => {
    vi.setSystemTime(new Date(2026, 11, 8, 23, 0));
    let resolvePut: (v: NotificationPreferences) => void = () => undefined;
    mockPutPrefs.mockImplementationOnce(() => new Promise<NotificationPreferences>((res) => (resolvePut = res)));
    const p = useNotificationPrefsStore.getState().saveDnd({ start: '23:00', end: '06:00' });
    expect(useNotificationPrefsStore.getState().prefs!.dnd.start).toBe('22:00'); // 非乐观: 在途保持原值
    resolvePut(fullPrefs({ dnd: { enabled: true, start: '23:00', end: '06:00', muteHighPriority: false } }));
    await p;
    expect(useNotificationPrefsStore.getState().prefs!.dnd.start).toBe('23:00');
    expect(useNotificationPrefsStore.getState().prefs!.dnd.end).toBe('06:00');
  });

  it('should_keep_prev_range_when_saveDnd_fails', async () => {
    mockPutPrefs.mockRejectedValueOnce(new Error('start==end'));
    await expect(useNotificationPrefsStore.getState().saveDnd({ start: '12:00', end: '12:00' })).rejects.toThrow();
    expect(useNotificationPrefsStore.getState().prefs!.dnd.start).toBe('22:00');
    expect(useNotificationPrefsStore.getState().prefs!.dnd.end).toBe('07:00');
  });
});
