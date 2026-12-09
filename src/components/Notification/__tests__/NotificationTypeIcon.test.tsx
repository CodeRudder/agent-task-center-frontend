/**
 * type矩阵唯一实现点测试 (designer稿§3.1) + 未知type兜底
 */
import { render, screen } from '@testing-library/react';
import NotificationTypeIcon, { getTypeMeta } from '@/components/Notification/NotificationTypeIcon';

describe('NotificationTypeIcon (§3.1矩阵)', () => {
  it('should_map_task_assigned_to_primary_blue', () => {
    const meta = getTypeMeta('task_assigned');
    expect(meta.color).toBe('#3B82F6');
    expect(meta.label).toBe('指派给我');
  });

  it('should_map_all_nine_types_non_empty', () => {
    const types = ['task_created','task_assigned','task_completed','task_updated','system_message','agent_message','comment_added','comment_mention','comment_reply'];
    types.forEach((t) => {
      const meta = getTypeMeta(t);
      expect(meta.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(meta.label.length).toBeGreaterThan(0);
    });
  });

  it('should_fallback_to_system_style_for_unknown_type', () => {
    const meta = getTypeMeta('future_unknown_type');
    expect(meta.color).toBe(getTypeMeta('system_message').color);
    render(<NotificationTypeIcon type="future_unknown_type" />);
    // 渲染不抛错即通过(兜底Avatar)
    expect(screen.getByTitle('系统通知')).toBeInTheDocument();
  });
});
