/**
 * StatusActions 组件单元测试（矩阵下线后口径）
 * 规则：后端nextStatuses优先；缺失fallback=枚举全集；400兜底；reasonRequired驱动原因弹窗
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StatusActions } from '../StatusActions';
import { useTaskStore } from '@/stores/taskStore';

vi.mock('@/stores/taskStore');

describe('StatusActions 组件（无本地矩阵口径）', () => {
  const mockTaskId = 'task-123';
  const mockUpdateTaskStatus = vi.fn();

  const mockStore = (overrides: Record<string, unknown> = {}) => {
    vi.mocked(useTaskStore).mockReturnValue({
      updateTaskStatus: mockUpdateTaskStatus,
      ...overrides,
    } as any);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockStore();
  });

  it('渲染当前状态标签', () => {
    render(<StatusActions taskId={mockTaskId} currentStatus="todo" />);
    // fallback渲染时当前状态徽标与按钮列表都会出现"待办"，用getAllByText断言存在即可
    expect(screen.getAllByText('📋').length).toBeGreaterThan(0);
    expect(screen.getAllByText('待办').length).toBeGreaterThan(0);
  });

  it('未传nextStatuses时fallback渲染枚举全集（后端400兜底）', () => {
    render(<StatusActions taskId={mockTaskId} currentStatus="todo" />);
    expect(screen.getByText('流转到：')).toBeInTheDocument();
    // 5状态全集均出现
    for (const label of ['待办', '进行中', '审核中', '已完成', '已阻塞']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it('传入nextStatuses时仅渲染后端下发集合', () => {
    render(
      <StatusActions taskId={mockTaskId} currentStatus="todo" nextStatuses={['in_progress']} />
    );
    expect(screen.getByText('进行中')).toBeInTheDocument();
    expect(screen.queryByText('审核中')).not.toBeInTheDocument();
    expect(screen.queryByText('已完成')).not.toBeInTheDocument();
  });

  it('点击状态按钮调用updateTaskStatus（无reasonRequired时）', async () => {
    mockUpdateTaskStatus.mockResolvedValue({});
    render(
      <StatusActions taskId={mockTaskId} currentStatus="todo" nextStatuses={['in_progress']} />
    );
    fireEvent.click(screen.getByText('进行中'));
    await waitFor(() => {
      expect(mockUpdateTaskStatus).toHaveBeenCalledWith(mockTaskId, 'in_progress');
    });
  });

  it('reasonRequired=true时先弹原因对话框而非直接流转', async () => {
    render(
      <StatusActions
        taskId={mockTaskId}
        currentStatus="todo"
        nextStatuses={['in_progress']}
        reasonRequired={true}
      />
    );
    fireEvent.click(screen.getByText('进行中'));
    await waitFor(() => {
      expect(mockUpdateTaskStatus).not.toHaveBeenCalled();
    });
  });
});
