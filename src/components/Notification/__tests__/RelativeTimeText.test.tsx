/**
 * §3.2相对时间规则
 */
import { formatRelativeTime } from '@/components/Notification/RelativeTimeText';

const NOW = new Date('2026-12-04T16:00:00');

describe('formatRelativeTime (§3.2)', () => {
  it('should_render_minutes_ago_under_60min', () => {
    expect(formatRelativeTime('2026-12-04T15:30:00', NOW)).toBe('30分钟前');
  });
  it('should_render_hhmm_for_today', () => {
    expect(formatRelativeTime('2026-12-04T08:05:00', NOW)).toBe('08:05');
  });
  it('should_render_yesterday_prefix', () => {
    expect(formatRelativeTime('2026-12-03T09:10:00', NOW)).toBe('昨天 09:10');
  });
  it('should_render_MMDD_for_older', () => {
    expect(formatRelativeTime('2026-11-20T09:10:00', NOW)).toBe('11-20');
  });
  it('should_return_empty_for_invalid_iso', () => {
    expect(formatRelativeTime('not-a-date', NOW)).toBe('');
  });
});
