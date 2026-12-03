import { describe, it, expect } from 'vitest';
import { filterMenuByRole, ADMIN_ONLY_MENU_KEYS } from '../menu';

const baseMenu = [
  { key: '/dashboard', label: '首页' },
  { key: '/tasks', label: '任务列表' },
  { key: '/agents', label: '团队成员' },
  { key: '/tokens', label: 'Token管理' },
  { key: '/settings', label: '设置' },
];

describe('filterMenuByRole - should_hide_admin_nav_for_non_admin', () => {
  it('should_keep_all_items_for_admin', () => {
    const out = filterMenuByRole(baseMenu, true);
    expect(out).toHaveLength(baseMenu.length);
  });
  it('should_drop_admin_only_keys_for_non_admin', () => {
    const out = filterMenuByRole(baseMenu, false);
    expect(out.map((i) => i.key)).toEqual(['/dashboard', '/tasks', '/settings']);
  });
  it('should_keep_common_keys_for_non_admin', () => {
    const out = filterMenuByRole(baseMenu, false);
    expect(out.map((i) => i.key)).not.toContain('/agents');
    expect(out.map((i) => i.key)).not.toContain('/tokens');
    expect(ADMIN_ONLY_MENU_KEYS.has('/agents')).toBe(true);
    expect(ADMIN_ONLY_MENU_KEYS.has('/tokens')).toBe(true);
  });
  it('should_not_mutate_input_array', () => {
    const snapshot = [...baseMenu];
    filterMenuByRole(baseMenu, false);
    expect(baseMenu).toEqual(snapshot);
  });
});
