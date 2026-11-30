/**
 * TaskCard测试（V5重写：3态归一+当前行为断言，替代2026-03-06隔离版）
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TaskCard from '../index';
import { Task } from '../../../services/task.service';

const buildTask = (overrides: Partial<Task> = {}): Task => ({
  id: 42,
  title: '实现登录页',
  description: 'desc',
  status: 'todo',
  priority: 'high',
  progress: 40,
  dueDate: '2099-12-31T23:59:59Z',
  assignments: [],
  createdAt: '2026-11-30T00:00:00Z',
  updatedAt: '2026-11-30T00:00:00Z',
  ...overrides,
});

describe('TaskCard', () => {
  it('should_render_title_progress_and_tags', () => {
    render(<TaskCard task={buildTask()} />);
    expect(screen.getByText('实现登录页')).toBeInTheDocument();
    expect(screen.getByText('high')).toBeInTheDocument(); // 优先级Tag原文
    expect(screen.getByText('待办')).toBeInTheDocument();
    expect(screen.getByText(/截止：/)).toBeInTheDocument();
  });

  it('should_normalize_legacy_done_to_completed_display', () => {
    // V5终审3态：done归一为completed展示
    render(<TaskCard task={buildTask({ status: 'done' })} />);
    expect(screen.getByText('已完成')).toBeInTheDocument();
    expect(screen.queryByText('done')).not.toBeInTheDocument();
  });

  it('should_normalize_legacy_review_to_in_progress_display', () => {
    render(<TaskCard task={buildTask({ status: 'review' })} />);
    expect(screen.getByText('进行中')).toBeInTheDocument();
  });

  it('should_highlight_overdue_task_with_red_border', () => {
    render(<TaskCard task={buildTask({ dueDate: '2020-01-01T00:00:00Z' })} />);
    const card = screen.getByText('实现登录页').closest('.ant-card') as HTMLElement;
    expect(card.getAttribute('style')).toContain('rgb(255, 77, 79)'); // #ff4d4f归一化
  });

  it('should_call_onEdit_with_task_on_edit_click', () => {
    const onEdit = vi.fn();
    render(<TaskCard task={buildTask()} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole('img', { name: 'edit' }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 42 }));
  });

  it('should_open_confirm_dialog_then_call_onDelete_on_confirm', () => {
    const onDelete = vi.fn();
    render(<TaskCard task={buildTask()} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('img', { name: 'delete' }));
    expect(screen.getByText('确认删除任务')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /确\s*认\s*删\s*除/ }));
    expect(onDelete).toHaveBeenCalledWith(42);
  });

  it('should_not_delete_when_dialog_cancelled', () => {
    const onDelete = vi.fn();
    render(<TaskCard task={buildTask()} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('img', { name: 'delete' }));
    fireEvent.click(screen.getByRole('button', { name: /取\s*消/ }));
    // 主断言：取消后不触发删除（弹窗退场动画期DOM仍短暂存在，不作断言）
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('should_render_assignments_when_present', () => {
    render(
      <TaskCard
        task={buildTask({ assignments: [{ agentId: 1, agentName: 'dev1', role: 'dev' }] })}
      />,
    );
    expect(screen.getByText(/负责人：dev1/)).toBeInTheDocument();
  });
});
