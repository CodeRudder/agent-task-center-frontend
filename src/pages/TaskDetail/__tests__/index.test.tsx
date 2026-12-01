import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { message } from 'antd';

vi.mock('@/services/taskService', () => ({
  default: {
    getTask: vi.fn(),
    deleteTask: vi.fn(),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    updateTaskStatus: vi.fn(),
  },
}));
vi.mock('../../../components/Comment/CommentList', () => ({
  default: () => <div data-testid="comment-list-stub" />,
}));

import TaskDetail from '../index';
import TaskService from '@/services/taskService';

const mockedGetTask = vi.mocked(TaskService.getTask);

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/tasks/uuid-1']}>
      <Routes>
        <Route path="/tasks/:id" element={<TaskDetail />} />
      </Routes>
    </MemoryRouter>
  );

describe('TaskDetail - BUG-V107-FE-02 assignments空值守卫', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(message, 'error').mockImplementation(() => undefined);
  });

  it('should_render_assignments_section_as_unassigned_when_field_absent', async () => {
    // 后端从未实现assignments字段（恒undefined）——裸.length/map=白屏，守卫后应显示"未分配"
    mockedGetTask.mockResolvedValueOnce({
      id: 'uuid-1',
      title: 'FE-02回归任务',
      description: '无assignments字段',
      status: 'todo',
      priority: 'medium',
      tags: [],
      attachments: [],
      createdBy: 'u-1',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    } as any);

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('FE-02回归任务')).toBeInTheDocument();
    });
    expect(screen.getByText('未分配')).toBeInTheDocument();
  });
});

describe('TaskDetail - TD-003/T2 404-for-both中性页', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(message, 'error').mockImplementation(() => undefined);
  });

  it('should_render_neutral_page_when_getTask_returns_404', async () => {
    mockedGetTask.mockRejectedValueOnce({
      response: { status: 404, data: { message: 'Not Found' } },
    });

    renderPage();

    await waitFor(() => {
      expect(mockedGetTask).toHaveBeenCalledTimes(1);
    });
    // 两因一体中性文案（防存在探测）：不存在与无访问同一表述
    await waitFor(() => {
      expect(screen.getByText('任务不存在或您无权访问')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /返\s*回.*任\s*务.*列\s*表/ })).toBeInTheDocument();
    // 404路径禁toast禁跳转：停留中性页
    expect(message.error).not.toHaveBeenCalled();
  });

  it('should_keep_legacy_toast_redirect_when_error_is_not_404', async () => {
    mockedGetTask.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Internal Error' } },
    });

    renderPage();

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('加载任务失败');
    });
    expect(screen.queryByText('任务不存在或您无权访问')).not.toBeInTheDocument();
  });

  it('should_render_neutral_page_when_getTask_returns_400_no_toast', async () => {
    mockedGetTask.mockRejectedValueOnce({
      response: { status: 400, data: { message: 'Bad Request' } },
    });
    renderPage();
    await waitFor(() => expect(mockedGetTask).toHaveBeenCalledTimes(1));
    // F1A-4：垃圾id→400→与404同一中性页（无差异响应防探测），禁toast禁跳转
    expect(await screen.findByText(/任\s*务\s*不\s*存\s*在/)).toBeTruthy();
    expect(message.error).not.toHaveBeenCalled();
  });
});
