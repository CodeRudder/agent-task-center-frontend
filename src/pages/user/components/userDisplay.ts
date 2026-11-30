/**
 * V5.6 用户展示辅助（designer规格§2：相对时间/飞书ID脱敏）
 */
export const relativeTime = (iso?: string | null): string => {
  if (!iso) return '—（未登录）';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins}分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}小时前`;
  return `${Math.floor(hours / 24)}天前`;
};

export const maskFeishuId = (id?: string): string =>
  id && id.length > 10 ? `${id.slice(0, 6)}***${id.slice(-4)}` : (id || '—');

export interface UserFilters {
  role?: string;
  status?: string;
  search?: string;
}

/** 筛选合并（Select onChange语义：undefined=清除该筛选） */
export const applyFilter = (
  filters: UserFilters,
  key: 'role' | 'status' | 'search',
  value: string | undefined,
): UserFilters => ({ ...filters, [key]: value });
