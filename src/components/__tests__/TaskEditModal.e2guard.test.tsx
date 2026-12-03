/**
 * E2守卫测试（BUG-V108-05 FE半边）：非法assigneeId不进PATCH payload
 * 口径=QA双断言：payload无非法键（或值为合法UUID）；置空提交路径可用
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TaskEditModal from '../TaskEditModal';
import type { Task } from '@/types/task';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
global.ResizeObserver = global.ResizeObserverStub = ResizeObserverStub as any;

const VALID_UUID = 'a1b2c3d4-e5f6-4789-9abc-def012345678';
const LEGACY_SUB = 'auth0|123456789';
// V108-05残余形态（QA rc2实证）：UUID语法合法但FK无主（不在assignee-options名单）
const GHOST_UUID = 'a0000000-0000-0000-0000-000000000001';

const makeTask = (assigneeId?: string): Task => ({
  id: 't-e2',
  title: 'E2守卫测试任务',
  description: '原始描述',
  status: 'in_progress',
  priority: 'high',
  progress: 10,
  version: 3,
  tags: [],
  attachments: [],
  createdBy: 'u-1',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  ...(assigneeId !== undefined ? { assigneeId } : {}),
});

const mockUpdateTask = vi.fn().mockResolvedValue({});
const mockLoadTask = vi.fn();
let mockCurrentTask: Task = makeTask(LEGACY_SUB);

vi.mock('@/stores/taskStore', () => ({
  useTaskStore: () => ({
    updateTask: mockUpdateTask,
    updateTaskStatus: vi.fn(),
    currentTask: mockCurrentTask,
    loadTask: mockLoadTask,
    isLoading: false,
  }),
}));

// 稳定引用：useAgentStore每次调用返回同一数组（模拟zustand ref稳定性）——
// 内联字面量会在每次渲染新建数组，使useEffect的assigneeOptions引用dep无限重渲（OOM根因）
// H4归一：status大写'ONLINE'对齐后端DTO/DB契约（BUG-V4-01；chore/hygiene-status-h4 §8解冲规则PM批准）
const MOCK_OPTIONS = [{ id: VALID_UUID, name: '探针Agent', status: 'ONLINE' }];
vi.mock('@/stores/agentStore', () => ({
  useAgentStore: () => ({
    assigneeOptions: MOCK_OPTIONS,
    loadAssigneeOptions: vi.fn(async () => {}),
  }),
}));

const renderAndSubmit = async () => {
  render(<TaskEditModal taskId="t-e2" onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));
  await waitFor(() => expect(mockUpdateTask).toHaveBeenCalled());
  return mockUpdateTask.mock.calls[0][1] as Record<string, unknown>;
};

describe('TaskEditModal.e2guard - should_not_send_invalid_assigneeId', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const openAssigneeDropdown = (container: HTMLElement) => {
    // 负责人Select触发器=含"请选择负责人"占位或已选label的button（label文案在field label区）
    const triggers = Array.from(container.querySelectorAll('button[type="button"]'));
    return triggers.find((b) => {
      const txt = b.textContent || '';
      return txt.includes('请选择负责人') || txt.includes('探针Agent') || txt.includes(LEGACY_SUB);
    });
  };

  it('should_normalize_legacy_invalid_assigneeId_to_placeholder_on_load', () => {
    mockCurrentTask = makeTask(LEGACY_SUB);
    const { container } = render(<TaskEditModal taskId="t-e2" onClose={vi.fn()} />);
    // 表单归一化：脏值不渲染进触发器（显示占位符而非raw sub）
    expect(container.textContent).not.toContain(LEGACY_SUB);
    expect(container.textContent).toContain('请选择负责人');
  });

  it('should_omit_non_uuid_assigneeId_key_from_patch_payload', async () => {
    mockCurrentTask = makeTask(LEGACY_SUB);
    const { container } = render(<TaskEditModal taskId="t-e2" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));
    await waitFor(() => expect(mockUpdateTask).toHaveBeenCalled());
    const payload = mockUpdateTask.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.assigneeId).toBeUndefined(); // 省键=wire无此字段=不动负责人
  });

  it('should_send_valid_uuid_assignee_after_user_pick', async () => {
    mockCurrentTask = makeTask(LEGACY_SUB);
    const { container } = render(<TaskEditModal taskId="t-e2" onClose={vi.fn()} />);
    const trigger = openAssigneeDropdown(container);
    expect(trigger).toBeTruthy();
    fireEvent.click(trigger!); // 展开下拉
    fireEvent.click(screen.getByRole('button', { name: '探针Agent' })); // 选项button
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));
    await waitFor(() => expect(mockUpdateTask).toHaveBeenCalled());
    const payload = mockUpdateTask.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.assigneeId).toBe(VALID_UUID);
  });

  it('should_keep_valid_assignee_untouched_when_user_not_modify', async () => {
    mockCurrentTask = makeTask(VALID_UUID);
    const { container } = render(<TaskEditModal taskId="t-e2" onClose={vi.fn()} />);
    expect(container.textContent).toContain('探针Agent'); // 合法值正常回显
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));
    await waitFor(() => expect(mockUpdateTask).toHaveBeenCalled());
    const payload = mockUpdateTask.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.assigneeId).toBe(VALID_UUID); // 无改动→合法值原样携带
  });

  // V108-05残余（QA rc2 14:05实证）：UUID合法但名单外（FK无主legacy sub）→归一化未分配
  it('should_normalize_ghost_uuid_assignee_to_placeholder_on_load', async () => {
    mockCurrentTask = makeTask(GHOST_UUID);
    const { container } = render(<TaskEditModal taskId="t-e2" onClose={vi.fn()} />);
    expect(container.textContent).not.toContain(GHOST_UUID); // 名单外id不回显
    fireEvent.click(screen.getByRole('button', { name: /保存修改/ }));
    await waitFor(() => expect(mockUpdateTask).toHaveBeenCalled());
    const payload = mockUpdateTask.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.assigneeId).toBeUndefined(); // 省键→DB原值保留零丢失
  });
});
