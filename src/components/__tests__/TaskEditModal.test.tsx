/**
 * TaskEditModal 关键路径测试（V5.0 Phase 1）
 * 覆盖：字段校验拦截 / status不入PATCH(§4) / expectedVersion携带(§3) / 409保留弹窗(§3.3)
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TaskEditModal from '../TaskEditModal';
import { useTaskStore } from '@/stores/taskStore';
import type { Task } from '@/types/task';

// jsdom补丁：组件树用到的浏览器API
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
global.ResizeObserver = ResizeObserverStub as any;

const baseTask: Task = {
  id: 't-1',
  title: 'V5编辑弹窗测试任务',
  description: '原始描述',
  status: 'in_progress',
  priority: 'high',
  progress: 40,
  version: 7,
  dueDate: '2026-12-31T00:00:00Z',
  tags: [],
  attachments: [],
  createdBy: 'u-1',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  nextStatuses: ['review', 'done'],
};

const mockUpdateTask = vi.fn();
const mockUpdateTaskStatus = vi.fn();
const mockLoadTask = vi.fn();

vi.mock('@/stores/taskStore', () => ({
  useTaskStore: () => ({
    updateTask: mockUpdateTask,
    updateTaskStatus: mockUpdateTaskStatus,
    currentTask: baseTask,
    loadTask: mockLoadTask,
    isLoading: false,
  }),
}));

const EMPTY_OPTIONS: { id: string; name: string; status: string }[] = [];
vi.mock('@/stores/agentStore', () => ({
  // 稳定引用（模拟zustand ref稳定性）：内联[]每次渲染新建→useEffect数组dep无限重渲（OOM根因）
  useAgentStore: () => ({ assigneeOptions: EMPTY_OPTIONS, loadAssigneeOptions: vi.fn(async () => {}) }),
}));

describe('TaskEditModal - should_guard_edit_payload_per_v5_contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should_reject_whitespace_only_title_without_calling_update', async () => {
    render(<TaskEditModal taskId="t-1" onClose={vi.fn()} />);
    const titleInput = screen.getByDisplayValue(baseTask.title);
    fireEvent.change(titleInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    await waitFor(() => {
      expect(mockUpdateTask).not.toHaveBeenCalled();
    });
  });

  it('should_reject_title_over_100_chars_without_calling_update', async () => {
    render(<TaskEditModal taskId="t-1" onClose={vi.fn()} />);
    const titleInput = screen.getByDisplayValue(baseTask.title);
    fireEvent.change(titleInput, { target: { value: 'a'.repeat(101) } });
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    await waitFor(() => {
      expect(mockUpdateTask).not.toHaveBeenCalled();
    });
  });

  it('should_not_send_status_in_patch_payload_per_section4', async () => {
    const onClose = vi.fn();
    mockUpdateTask.mockResolvedValue(baseTask);
    render(<TaskEditModal taskId="t-1" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    await waitFor(() => {
      expect(mockUpdateTask).toHaveBeenCalledTimes(1);
      const payload = mockUpdateTask.mock.calls[0][1];
      // §4：status禁止在PATCH端点提交，流转唯一入口为 /status
      expect(payload).not.toHaveProperty('status');
    });
  });

  it('should_send_expectedVersion_from_task_per_section3', async () => {
    mockUpdateTask.mockResolvedValue(baseTask);
    render(<TaskEditModal taskId="t-1" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    await waitFor(() => {
      const payload = mockUpdateTask.mock.calls[0][1];
      // §3：乐观锁必传
      expect(payload.expectedVersion).toBe(7);
      expect(payload.progress).toBe(40);
    });
  });

  it('should_keep_modal_open_and_reload_task_on_409_conflict', async () => {
    const onClose = vi.fn();
    mockUpdateTask.mockRejectedValue({
      response: {
        status: 409,
        data: {
          success: false,
          error: {
            code: 'VERSION_CONFLICT',
            message: '任务已被他人修改，请刷新后重试',
            details: [{ field: 'currentVersion', message: '9' }],
          },
        },
      },
    });
    render(<TaskEditModal taskId="t-1" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    await waitFor(() => {
      // §3.3：冲突后拉取最新数据供用户重试
      expect(mockLoadTask).toHaveBeenCalledWith('t-1');
    });
    // 弹窗保留：不触发onClose
    expect(onClose).not.toHaveBeenCalled();
  });

  it('should_passthrough_backend_field_level_details_on_400_save_failure', async () => {
    // BUG-03（V6.2 B池）：保存失败toast透传后端字段级details首条（spec §2.3：错误信息取后端details具体可懂）
    mockUpdateTask.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          success: false,
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Validation failed',
            details: [{ field: 'progress', message: 'progress不得超过100' }],
          },
        },
      },
    });
    const onClose = vi.fn();
    render(<TaskEditModal taskId="t-1" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    expect(await screen.findByText('progress不得超过100')).toBeInTheDocument();
    // 失败回滚+表单保留：弹窗不关闭（onClose未触发），数据不回退
    expect(onClose).not.toHaveBeenCalled();
  });

  it('should_passthrough_message_array_first_entry_on_400_validation_shape', async () => {
    // 形态②：message数组（class-validator批量校验）取首条透传
    mockUpdateTask.mockRejectedValueOnce({
      response: {
        status: 400,
        data: { message: ['progress must not be greater than 100'] },
      },
    });
    render(<TaskEditModal taskId="t-1" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    expect(await screen.findByText('progress must not be greater than 100')).toBeInTheDocument();
  });

  it('should_show_rate_limit_dedicated_copy_on_429', async () => {
    // BUG-03（04:59复验并入）：429专属文案【请求过于频繁，请稍后重试】，禁通用兜底
    mockUpdateTask.mockRejectedValueOnce({ response: { status: 429, data: {} } });
    render(<TaskEditModal taskId="t-1" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    expect(await screen.findByText('请求过于频繁，请稍后重试')).toBeInTheDocument();
  });

  it('should_fallback_to_generic_copy_when_body_has_no_structured_info', async () => {
    // 无结构化信息（裸错误码无message）→通用兜底（禁JSON裸奔/Unknown error）
    mockUpdateTask.mockRejectedValueOnce({
      response: { status: 500, data: { error: { code: 'INTERNAL_ERROR' } } },
    });
    render(<TaskEditModal taskId="t-1" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    expect(await screen.findByText('更新任务失败，请重试')).toBeInTheDocument();
  });

  it('should_passthrough_readable_error_message_when_present', async () => {
    // 后端给出可读message（非JSON/非Unknown error）→透传原文（spec §2.3：具体可懂）
    mockUpdateTask.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Internal Server Error' } },
    });
    render(<TaskEditModal taskId="t-1" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    expect(await screen.findByText('Internal Server Error')).toBeInTheDocument();
  });

  it('should_not_render_status_flow_entry_per_bug05_convergence', () => {
    // BUG-05（V6.2 B池）：流转入口收敛出编辑modal——详情页状态操作按钮组为唯一入口
    render(<TaskEditModal taskId="t-1" onClose={vi.fn()} />);
    expect(screen.queryByText('状态流转')).not.toBeInTheDocument();
  });

  it('should_close_modal_on_successful_update', async () => {
    const onClose = vi.fn();
    mockUpdateTask.mockResolvedValue(baseTask);
    render(<TaskEditModal taskId="t-1" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });
});
