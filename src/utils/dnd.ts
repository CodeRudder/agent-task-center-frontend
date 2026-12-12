/**
 * 免打扰时段纯函数 (v1.0.15; ADR-017 §4 DND纯FE语义)
 * 跨午夜窗口(22:00→07:00)支持; start==end系BE校验拒绝态, 此处按无效处理返回false
 */

export function parseHhMm(value: string): { h: number; m: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value?.trim() ?? '');
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return { h, m };
}

export function minutesOfHhMm(value: string): number | null {
  const t = parseHhMm(value);
  return t ? t.h * 60 + t.m : null;
}

/**
 * 当前时刻是否处于免打扰窗口
 * - 正常区间(s<e): s <= cur < e
 * - 跨午夜(s>e): cur >= s || cur < e (如22:00→07:00: 23:00/03:00均命中, 07:00整点解除)
 * - start==end或非法值: false (BE五条校验拒绝态)
 */
export function isInDndWindow(now: Date, start: string, end: string): boolean {
  const s = minutesOfHhMm(start);
  const e = minutesOfHhMm(end);
  if (s === null || e === null || s === e) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  if (s < e) return cur >= s && cur < e;
  return cur >= s || cur < e;
}
