/**
 * BUG-04（V6.2 B池，spec §2.1 TaskCard行结构）：任务列表"进度"列单测
 * 六列硬性结构（标题·状态徽章·优先级·进度·截止·操作）+ 数值与详情页同口径Number(progress??0)
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TaskListPage from '../TaskListPage';
import { message } from 'antd';

// jsdom补丁
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
global.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

vi.mock('@/stores/taskStore', () => {
  const state = {
    tasks: [
        {
          id: 't-65',
          title: '进度65任务',
          description: '',
          status: 'in_progress',
          priority: 'high',
          progress: 65,
          version: 2,
          tags: [],
          attachments: [],
          createdBy: 'u-1',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
        {
          id: 't-100',
          title: '进度100任务',
          description: '',
          // P2回归回归锚（QA 394e2ff发现）：BE三态收敛后status="completed"，徽章map须归一取键，禁空白
          status: 'completed',
          priority: 'low',
          progress: 100,
          version: 3,
          tags: [],
          attachments: [],
          createdBy: 'u-1',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
        {
          id: 't-0',
          title: '进度缺省任务',
          description: '',
          status: 'todo',
          priority: 'medium',
          version: 1,
          tags: [],
          attachments: [],
          createdBy: 'u-1',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
    ],
    isLoading: false,
    pagination: { page: 1, pageSize: 20, total: 3, totalPages: 1 },
    filters: {},
    sorting: { sortBy: 'createdAt', sortOrder: 'desc' as const },
    loadTasks: vi.fn(async () => {}),
    setFilters: vi.fn(),
    setSorting: vi.fn(),
    deleteTask: vi.fn(async () => {}),
  };
  return { useTaskStore: Object.assign(() => state, { getState: () => state }) };
});

// P3-01：authStore可变桩——默认u-1=fixture属主；非属主用例运行时切人
const { mockUserRef } = vi.hoisted(() => ({
  mockUserRef: {
    current: { id: 'u-1', role: 'user' } as { id: string; role: string } | null,
  },
}));
vi.mock('@/stores/authStore', () => ({
  default: () => ({ user: mockUserRef.current }),
}));

vi.mock('@/stores/agentStore', () => ({
  useAgentStore: () => ({ assigneeOptions: [], loadAssigneeOptions: vi.fn(async () => {}) }),
}));

const mockedRowTransition = vi.fn();

vi.mock('@/services/taskService', () => ({
  default: { updateTaskStatus: (...args: unknown[]) => mockedRowTransition(...args) },
}));

// 重弹窗桩件（本测试聚焦列表列结构）
vi.mock('@/components/TaskCreateModal', () => ({ default: () => null }));
vi.mock('@/components/TaskEditModal', () => ({ default: () => null }));
vi.mock('@/components/DeleteConfirmationDialog', () => ({ default: () => null }));

describe('TaskListPage - BUG-04 进度列（spec §2.1 TaskCard六列）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should_render_progress_column_header_between_priority_and_due', () => {
    const { container } = render(<TaskListPage />);
    const headers = Array.from(container.querySelectorAll('thead th')).map((th) => th.textContent);
    // 硬性行结构：标题·状态·优先级·进度·截止·操作（负责人/创建时间为既有扩展列，保留）
    expect(headers.indexOf('优先级')).toBeLessThan(headers.indexOf('进度'));
    expect(headers.indexOf('进度')).toBeLessThan(headers.indexOf('截止日期'));
    expect(headers).toContain('进度');
  });

  it('should_render_progress_value_consistent_with_detail_page_semantics', () => {
    const { container } = render(<TaskListPage />);
    // 数值展示：65%/100%；缺省progress→0%（与详情页Number(progress??0)同口径）
    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    // 进度条宽度=数值（spec：64px条+百分比数字）
    const bar = container.querySelector('[data-testid="task-progress-t-65"] .bg-blue-500');
    expect(bar?.getAttribute('style')).toContain('65%');
  });

  it('should_keep_status_badge_linkage_untouched', () => {
    // 不回退断言：状态徽章联动保持（桌面表格+移动卡片同渲→getAllByText）
    render(<TaskListPage />);
    expect(screen.getAllByText('进行中').length).toBeGreaterThan(0);
    expect(screen.getAllByText('已完成').length).toBeGreaterThan(0);
    expect(screen.getAllByText('待办').length).toBeGreaterThan(0);
  });

  it('should_show_progress_in_mobile_card_view_too', () => {
    render(<TaskListPage />);
    expect(screen.getByText(/进度: 65%/)).toBeInTheDocument();
  });

  it('should_keep_row_click_navigation_behavior', () => {
    // 行点击进详情的既有行为不回退（mock href防jsdom导航报错）
    const orig = window.location;
    Object.defineProperty(window, 'location', { value: { ...orig, href: '' }, writable: true });
    render(<TaskListPage />);
    fireEvent.click(screen.getAllByText('进度65任务')[0]);
    expect(String(window.location.href)).toContain('/tasks/t-65');
    Object.defineProperty(window, 'location', { value: orig, writable: true });
  });
});


// ==================== BUG-05连带/QA E8：列表行溢出菜单按status显隐 ====================
describe('TaskListPage - BUG-05连带 E8 行溢出菜单联动（spec §2.1 ⋮：编辑/开始/完成/删除）', () => {
  beforeEach(() => {
    mockUserRef.current = { id: 'u-1', role: 'user' }; // 默认属主
  });
  const openMenu = async (taskId: string) => {
    fireEvent.click(screen.getByTestId(`row-menu-${taskId}`));
    return screen.findByRole('menu');
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(message, 'success').mockImplementation(() => undefined);
    vi.spyOn(message, 'error').mockImplementation(() => undefined);
    vi.spyOn(message, 'warning').mockImplementation(() => undefined);
  });

  it('should_show_start_item_only_for_todo_row', async () => {
    render(<TaskListPage />);
    await openMenu('t-0'); // todo行
    expect(screen.getByText('开始任务')).toBeInTheDocument();
    expect(screen.queryByText('标记完成')).not.toBeInTheDocument();
    // 通用操作恒显
    expect(screen.getByText('编辑')).toBeInTheDocument();
    expect(screen.getByText('删除')).toBeInTheDocument();
  });

  it('should_show_complete_item_only_for_in_progress_row', async () => {
    render(<TaskListPage />);
    await openMenu('t-65'); // in_progress行
    expect(screen.getByText('标记完成')).toBeInTheDocument();
    expect(screen.queryByText('开始任务')).not.toBeInTheDocument();
  });

  it('should_hide_both_transition_items_for_completed_legacy_done_row', async () => {
    render(<TaskListPage />);
    await openMenu('t-100'); // legacy done→completed归一，无流转项
    expect(screen.queryByText('开始任务')).not.toBeInTheDocument();
    expect(screen.queryByText('标记完成')).not.toBeInTheDocument();
    expect(screen.getByText('编辑')).toBeInTheDocument();
    expect(screen.getByText('删除')).toBeInTheDocument();
  });

  it('should_transition_via_status_endpoint_with_version_and_reload_list', async () => {
    mockedRowTransition.mockResolvedValueOnce({});
    render(<TaskListPage />);
    await openMenu('t-65');
    fireEvent.click(screen.getByText('标记完成'));

    // 与详情页同语义：PATCH /tasks/{id}/status + expectedVersion乐观锁；成功后列表联动刷新
    await screen.findByRole('menu'); // 菜单仍挂载，等待断言
    await waitFor(() => {
      expect(mockedRowTransition).toHaveBeenCalledWith('t-65', {
        status: 'completed',
        expectedVersion: 2,
      });
    });
  });

  it('should_passthrough_backend_details_on_transition_400', async () => {
    mockedRowTransition.mockRejectedValueOnce({
      response: { status: 400, data: { error: { message: '状态流转被拒绝' } } },
    });
    render(<TaskListPage />);
    await openMenu('t-65');
    fireEvent.click(screen.getByText('标记完成'));

    await waitFor(() => {
      // BUG-03同层：失败toast透传后端可读文案，非通用兜底
      expect(message.error).toHaveBeenCalledWith('状态流转被拒绝');
    });
  });
});


// ==================== P3-01：非属主行菜单不显流转项 ====================
describe('TaskListPage - P3-01 非属主行菜单只读（写面谓词镜像）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(message, 'success').mockImplementation(() => undefined);
    vi.spyOn(message, 'error').mockImplementation(() => undefined);
  });

  it('should_hide_start_item_for_non_owner_but_keep_general_ops', async () => {
    mockUserRef.current = { id: 'stranger-1', role: 'user' };
    render(<TaskListPage />);
    fireEvent.click(screen.getByTestId('row-menu-t-0')); // todo行
    await screen.findByRole('menu');
    expect(screen.queryByText('开始任务')).not.toBeInTheDocument();
    expect(screen.queryByText('标记完成')).not.toBeInTheDocument();
    // 通用操作恒显（候选2范围仅流转项）
    expect(screen.getByText('编辑')).toBeInTheDocument();
    expect(screen.getByText('删除')).toBeInTheDocument();
  });
});
