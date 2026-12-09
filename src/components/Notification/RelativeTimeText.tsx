/**
 * 相对时间 (designer稿§3.2): <60min=X分钟前 / 今日=HH:mm / 昨日=昨天HH:mm / 更早=MM-DD; hover title完整时间
 */
import React from 'react';

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMin = Math.floor((now.getTime() - date.getTime()) / 60000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hhmm = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (diffMin < 60) return diffMin <= 0 ? '刚刚' : `${diffMin}分钟前`;
  if (sameDay(date, now)) return hhmm;
  if (sameDay(date, yesterday)) return `昨天 ${hhmm}`;
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const RelativeTimeText: React.FC<{ iso: string; now?: Date }> = ({ iso, now }) => {
  const full = new Date(iso);
  const fullText = Number.isNaN(full.getTime()) ? '' : full.toLocaleString('zh-CN');
  return (
    <span title={fullText} style={{ color: '#9CA3AF', fontSize: 12, whiteSpace: 'nowrap' }}>
      {formatRelativeTime(iso, now)}
    </span>
  );
};

export default RelativeTimeText;
