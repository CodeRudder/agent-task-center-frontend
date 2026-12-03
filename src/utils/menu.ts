/**
 * 导航菜单角色过滤（v1.0.9 AdminRoute配套，BUG-V108-01守卫面FE半边）
 * admin命名空间页面（/agents团队成员、/tokens Token管理）仅管理员可见——
 * 与后端@Roles('admin')守卫（2c419a0，PRD §2.1）同口径，非admin导航隐藏入口。
 */
export interface MenuItemLike {
  key: string;
}

/** 仅管理员可见的菜单key（与App.tsx AdminRoute包裹路由保持同源清单） */
export const ADMIN_ONLY_MENU_KEYS = new Set(['/agents', '/tokens']);

export function filterMenuByRole<T extends MenuItemLike>(items: T[], isAdmin: boolean): T[] {
  return items.filter((item) => isAdmin || !ADMIN_ONLY_MENU_KEYS.has(item.key));
}
