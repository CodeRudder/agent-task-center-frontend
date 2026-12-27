import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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
// FE#9-P3-05：stub透传canWrite prop——钉TaskDetail→CommentList谓词透传接线；
// 输入框本体的渲染/隐藏行为由CommentList.test.tsx钉覆盖
vi.mock('../../../components/Comment/CommentList', () => ({
  default: (props: { canWrite?: boolean }) => (
    <div data-testid="comment-list-stub" data-can-write={String(props.canWrite)} />
  ),
}));

import TaskDetail from '../index';
import TaskService from '@/services/taskService';

// P3-01：authStore可变桩——默认u-1=fixture属主（既有流转用例成立），非属主用例运行时切人
const { mockUserRef } = vi.hoisted(() => ({
  mockUserRef: {
    current: { id: 'u-1', role: 'user' } as { id: string; role: string } | null,
  },
}));
vi.mock('@/stores/authStore', () => ({
  default: () => ({ user: mockUserRef.current }),
}));

const mockedGetTask = vi.mocked(TaskService.getTask);
const mockedUpdateStatus = vi.mocked(TaskService.updateTaskStatus);

const renderPage = (initialEntry = '/tasks/uuid-1') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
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


// ==================== BUG-2026-12-08-05（V6.2 B池，spec §2.3状态操作按钮组） ====================
describe('TaskDetail - BUG-05 状态操作按钮组（spec §2.3三态映射）', () => {
  const mkTask = (over: Partial<Task> = {}): Task => ({
    id: 'uuid-1',
    title: 'BUG-05流转测试任务',
    description: 'spec§2.3按钮组',
    status: 'todo',
    priority: 'medium',
    tags: [],
    attachments: [],
    createdBy: 'u-1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    version: 3,
    ...over,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUserRef.current = { id: 'u-1', role: 'user' }; // 默认属主，既有流转用例不回退
    vi.spyOn(message, 'error').mockImplementation(() => undefined);
    vi.spyOn(message, 'success').mockImplementation(() => undefined);
    vi.spyOn(message, 'warning').mockImplementation(() => undefined);
  });

  it('should_render_start_button_for_todo_and_send_in_progress_via_status_endpoint', async () => {
    mockedGetTask.mockResolvedValueOnce(mkTask({ status: 'todo' }));
    mockedUpdateStatus.mockResolvedValueOnce(mkTask({ status: 'in_progress', progress: 10 }));
    renderPage();

    const btn = await screen.findByTestId('detail-flow-start');
    expect(btn).toHaveTextContent('开始任务');
    fireEvent.click(btn);

    // 流转唯一入口=/status端点（§4），携带乐观锁expectedVersion；目标态=canonical流转
    await waitFor(() => {
      expect(mockedUpdateStatus).toHaveBeenCalledWith('uuid-1', {
        status: 'in_progress',
        expectedVersion: 3,
      });
    });
    // 成功后按钮组切换为in_progress态（[标记完成]）
    expect(await screen.findByTestId('detail-flow-complete')).toBeInTheDocument();
    expect(screen.queryByTestId('detail-flow-start')).not.toBeInTheDocument();
  });

  it('should_render_complete_button_for_in_progress_and_send_completed_final_status', async () => {
    mockedGetTask.mockResolvedValueOnce(mkTask({ status: 'in_progress', progress: 65 }));
    mockedUpdateStatus.mockResolvedValueOnce(mkTask({ status: 'completed', progress: 100 }));
    renderPage();

    const btn = await screen.findByTestId('detail-flow-complete');
    expect(btn).toHaveTextContent('标记完成');
    fireEvent.click(btn);

    await waitFor(() => {
      expect(mockedUpdateStatus).toHaveBeenCalledWith('uuid-1', {
        status: 'completed',
        expectedVersion: 3,
      });
    });
    expect(await screen.findByTestId('detail-completed-marker')).toBeInTheDocument();
  });

  it('should_render_no_flow_buttons_and_gray_completed_marker_when_completed', async () => {
    mockedGetTask.mockResolvedValueOnce(
      mkTask({ status: 'completed', progress: 100, completedAt: '2026-12-08T10:00:00Z' })
    );
    renderPage();

    expect(await screen.findByTestId('detail-completed-marker')).toBeInTheDocument();
    const marker = screen.getByTestId('detail-completed-marker');
    expect(marker.textContent).toContain('已完成');
    expect(marker.textContent).toContain('完成时间');
    expect(screen.queryByTestId('detail-flow-start')).not.toBeInTheDocument();
    expect(screen.queryByTestId('detail-flow-complete')).not.toBeInTheDocument();
    expect(mockedUpdateStatus).not.toHaveBeenCalled();
  });

  it('should_hide_flow_button_when_backend_nextStatuses_excludes_target', async () => {
    // 后端矩阵为唯一权威（architect裁定）：nextStatuses不含目标态→按钮隐藏，禁FE硬编码放行
    mockedGetTask.mockResolvedValueOnce(
      mkTask({ status: 'in_progress', nextStatuses: ['todo'] })
    );
    renderPage();

    await screen.findByText('BUG-05流转测试任务');
    expect(screen.queryByTestId('detail-flow-complete')).not.toBeInTheDocument();
    expect(screen.queryByTestId('detail-flow-start')).not.toBeInTheDocument();
  });

  it('should_show_transition_invalid_message_with_nextStatuses_guide', async () => {
    // BUG-03（V6.2 B池）：STATUS_TRANSITION_INVALID→error.message主文案+nextStatuses引导（§4.4口径）
    mockedGetTask.mockResolvedValueOnce(mkTask({ status: 'in_progress' }));
    mockedUpdateStatus.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          error: {
            code: 'STATUS_TRANSITION_INVALID',
            message: '状态流转被拒绝',
            details: [{ field: 'nextStatuses', message: 'todo' }],
          },
        },
      },
    });
    renderPage();
    fireEvent.click(await screen.findByTestId('detail-flow-complete'));

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('状态流转被拒绝，可先切换到 todo');
    });
  });

  it('should_passthrough_generic_400_details_on_transition_failure', async () => {
    // 非流转类400：apiError层透传details/message首条（BUG-03同一错误处理层）
    mockedGetTask.mockResolvedValueOnce(mkTask({ status: 'in_progress' }));
    mockedUpdateStatus.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          error: {
            code: 'VERSION_MISSING',
            message: '任务版本信息缺失',
            details: [{ field: 'expectedVersion', message: 'expectedVersion required' }],
          },
        },
      },
    });
    renderPage();
    fireEvent.click(await screen.findByTestId('detail-flow-complete'));

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('expectedVersion required');
    });
  });

  it('should_show_rate_limit_dedicated_copy_on_transition_429', async () => {
    mockedGetTask.mockResolvedValueOnce(mkTask({ status: 'in_progress' }));
    mockedUpdateStatus.mockRejectedValueOnce({ response: { status: 429, data: {} } });
    renderPage();
    fireEvent.click(await screen.findByTestId('detail-flow-complete'));

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('请求过于频繁，请稍后重试');
    });
  });

  it('should_show_flow_button_when_nextStatuses_contains_target', async () => {
    mockedGetTask.mockResolvedValueOnce(
      mkTask({ status: 'in_progress', nextStatuses: ['completed'] })
    );
    renderPage();

    expect(await screen.findByTestId('detail-flow-complete')).toBeInTheDocument();
  });
});


// ==================== BUG-2026-12-08-02（V6.2 B池，spec §2.3加载态Skeleton） ====================
describe('TaskDetail - BUG-02 详情加载态Skeleton占位（禁spinner）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should_render_skeleton_placeholder_without_spinner_while_loading', () => {
    // 永挂起promise=慢网模拟（走查单：GET /tasks/{id}注入3.5s延迟）
    mockedGetTask.mockImplementationOnce(() => new Promise(() => undefined));
    const { container } = renderPage();

    // DOM探测口径：无.ant-spin-spinning；含skeleton/pulse类节点
    expect(container.querySelector('.ant-spin-spinning')).toBeNull();
    expect(screen.getByTestId('task-detail-skeleton')).toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid="task-detail-skeleton"] .animate-pulse').length
    ).toBeGreaterThan(5);
    // 进度区灰条占位存在（bg-gray-200骨架节点，防空值闪断）
    expect(container.querySelector('[data-testid="task-detail-skeleton"] .bg-gray-200')).not.toBeNull();
  });

  it('should_swap_skeleton_for_content_after_load_completes', async () => {
    mockedGetTask.mockResolvedValueOnce({
      id: 'uuid-1',
      title: 'BUG-02加载态任务',
      description: '',
      status: 'todo',
      priority: 'medium',
      tags: [],
      attachments: [],
      createdBy: 'u-1',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      version: 1,
    });
    renderPage();

    expect(await screen.findByText('BUG-02加载态任务')).toBeInTheDocument();
    expect(screen.queryByTestId('task-detail-skeleton')).not.toBeInTheDocument();
    expect(screen.queryByTestId('detail-flow-start')).toBeInTheDocument(); // todo态按钮组（BUG-05）就位
  });
});


// ==================== P3-01（QA候选2立案）：非属主任务详情只读态 ====================
describe('TaskDetail - P3-01 非属主只读态（写面谓词creator∨assignee∨admin镜像）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(message, 'error').mockImplementation(() => undefined);
    vi.spyOn(message, 'success').mockImplementation(() => undefined);
    vi.spyOn(message, 'warning').mockImplementation(() => undefined);
  });

  it('should_hide_flow_buttons_for_non_owner_role_user', async () => {
    mockUserRef.current = { id: 'stranger-1', role: 'user' }; // 非属主非被指派非admin
    mockedGetTask.mockResolvedValueOnce({
      id: 'uuid-1', title: '只读态任务', description: '', status: 'todo',
      priority: 'medium', tags: [], attachments: [], createdBy: 'u-1',
      createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', version: 3,
    } as unknown as Task);
    renderPage();

    expect(await screen.findByText('只读态任务')).toBeInTheDocument();
    // 流转入口隐藏（403不可达）；只读渲染
    expect(screen.queryByTestId('detail-flow-start')).not.toBeInTheDocument();
    expect(screen.queryByTestId('detail-flow-complete')).not.toBeInTheDocument();
    expect(mockedUpdateStatus).not.toHaveBeenCalled();
  });

  it('should_show_flow_buttons_for_assignee_per_access_predicate', async () => {
    mockUserRef.current = { id: 'agent-77', role: 'user' }; // 被指派人=写面谓词第二分支
    mockedGetTask.mockResolvedValueOnce({
      id: 'uuid-1', title: '被指派流转任务', description: '', status: 'todo',
      priority: 'medium', tags: [], attachments: [], createdBy: 'u-1',
      assigneeId: 'agent-77',
      createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', version: 3,
    } as unknown as Task);
    renderPage();

    expect(await screen.findByTestId('detail-flow-start')).toBeInTheDocument();
  });
});

// ==================== FE#9-P3-05（PM 04:51终裁·v1全口径）：非属主只读态全遮蔽 ====================
// 基准稿：design/v14-c2-fe9-p3-05-readonly-masking-ux-criteria-2026-12-28.md（46行终版）
// 锚1=非属主全遮蔽 / 锚2=属主写面回归 / 锚3=completed属主灰字marker；锚4（匿名→login）在
// src/__tests__/anonymousRedirect.test.tsx（App级ProtectedRoute守卫，非本页职责面）
describe('TaskDetail - FE#9-P3-05 非属主只读态全遮蔽（4隐藏+6disabled·canWriteTask单一谓词）', () => {
  const mkTask = (over: Partial<Task> = {}): Task => ({
    id: 'uuid-1',
    title: 'P3-05遮蔽测试任务',
    description: 'v1全口径',
    status: 'todo',
    priority: 'medium',
    tags: [],
    attachments: [],
    createdBy: 'u-1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    version: 3,
    ...over,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUserRef.current = { id: 'u-1', role: 'user' }; // 默认属主，非属主用例运行时切人
    vi.spyOn(message, 'error').mockImplementation(() => undefined);
    vi.spyOn(message, 'success').mockImplementation(() => undefined);
    vi.spyOn(message, 'warning').mockImplementation(() => undefined);
  });

  it('should_mask_all_write_faces_for_non_owner', async () => {
    // QA锚1：非属主（role=user·非creator非assignee）→4隐藏+6disabled
    mockUserRef.current = { id: 'stranger-1', role: 'user' };
    mockedGetTask.mockResolvedValueOnce(mkTask());
    const { container } = renderPage();

    await screen.findByText('P3-05遮蔽测试任务');
    // 隐藏#2/#3：编辑（TaskEditModal入口）/删除按钮0渲染（隐藏=不渲染·DOM零残留）
    expect(screen.queryByRole('button', { name: /编\s*辑/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /删\s*除/ })).not.toBeInTheDocument();
    // 隐藏#1回归（P3-01）：流转按钮0渲染
    expect(screen.queryByTestId('detail-flow-start')).not.toBeInTheDocument();
    expect(screen.queryByTestId('detail-flow-complete')).not.toBeInTheDocument();
    // 隐藏#5：评论输入面——谓词结果透传CommentList=false（输入框本体渲染行为由CommentList.test钉覆盖）
    expect(screen.getByTestId('comment-list-stub')).toHaveAttribute('data-can-write', 'false');
    // 6disabled：读面在位（字段值保留）、无铅笔icon、点击不进入编辑态（beginEdit守卫）
    for (const f of ['title', 'priority', 'progress', 'dueDate', 'assigneeId', 'description']) {
      const disp = screen.getByTestId(`inline-field-${f}`);
      expect(disp.querySelector('.anticon-edit')).toBeNull();
      fireEvent.click(disp);
      expect(screen.queryByTestId(`inline-edit-${f}`)).not.toBeInTheDocument();
    }
    // 全页写面icon零残留（编辑按钮EditOutlined+6处铅笔全无）
    expect(container.querySelectorAll('.anticon-edit').length).toBe(0);
    expect(mockedUpdateStatus).not.toHaveBeenCalled();
  });

  it('should_keep_all_write_faces_for_owner', async () => {
    // QA锚2：属主回归——按钮/输入面在位+内联编辑态可用
    mockedGetTask.mockResolvedValueOnce(mkTask());
    renderPage();

    await screen.findByText('P3-05遮蔽测试任务');
    expect(screen.getByRole('button', { name: /编\s*辑/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /删\s*除/ })).toBeInTheDocument();
    expect(screen.getByTestId('comment-list-stub')).toHaveAttribute('data-can-write', 'true');
    // 内联编辑态可用（title代表位；6处disabled=!canWrite同一谓词求值）
    fireEvent.click(screen.getByTestId('inline-field-title'));
    expect(screen.getByTestId('inline-edit-title')).toBeInTheDocument();
  });

  it('should_show_completed_gray_marker_for_owner_without_flow_buttons', async () => {
    // QA锚3：completed态属主→状态区灰字marker在位、无流转按钮（读面不受遮蔽影响）
    mockedGetTask.mockResolvedValueOnce(
      mkTask({ status: 'completed', progress: 100, completedAt: '2026-12-08T10:00:00Z' })
    );
    renderPage();

    const marker = await screen.findByTestId('detail-completed-marker');
    expect(marker.textContent).toContain('已完成');
    expect(marker.textContent).toContain('完成时间');
    expect(screen.queryByTestId('detail-flow-start')).not.toBeInTheDocument();
    expect(screen.queryByTestId('detail-flow-complete')).not.toBeInTheDocument();
    // 属主写面与状态无关（canWriteTask仅看creator/assignee/admin）——编辑仍在位
    expect(screen.getByRole('button', { name: /编\s*辑/ })).toBeInTheDocument();
  });
});

// ==================== FE#8（PM第2轮派令，代码级验收）：深链锚点高亮恢复定时器清理 ====================
describe('TaskDetail - FE#8 深链高亮恢复定时器（卸载后无孤儿timer）', () => {
  const scrollSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(message, 'error').mockImplementation(() => undefined);
    // jsdom未实现scrollIntoView（深链定位路径必经），桩化仅记录调用
    window.HTMLElement.prototype.scrollIntoView = scrollSpy;
  });

  afterEach(() => {
    vi.useRealTimers();
    scrollSpy.mockClear();
    document.getElementById('comment-c1')?.remove();
  });

  it('should_not_leave_orphan_restore_timer_after_unmount', async () => {
    // 缺陷证据（src/pages/TaskDetail/index.tsx L160-177，修复前）：setTimeout(1600ms)恢复背景
    // 句柄未保存，useEffect cleanup仅clearInterval——unmount后恢复回调仍执行（孤儿timer操作
    // detached节点）。钉：unmount后恢复回调不得执行，且无残留定时器。
    mockedGetTask.mockResolvedValueOnce({
      id: 'uuid-1', title: 'FE#8深链锚点任务', description: '', status: 'todo',
      priority: 'medium', tags: [], attachments: [], createdBy: 'u-1',
      createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', version: 1,
    } as any);
    // 深链锚点元素：挂document.body（非组件树内），模拟"评论已渲染→随后页面卸载"场景
    const anchor = document.createElement('div');
    anchor.id = 'comment-c1';
    document.body.appendChild(anchor);

    vi.useFakeTimers();
    const { unmount } = renderPage('/tasks/uuid-1#comment-c1');
    await act(async () => {}); // 冲刷getTask微任务

    // 首个轮询tick(300ms)：定位成功→smooth滚动→高亮#FFFBEB→调度1600ms恢复回调
    // （jsdom将颜色归一化为rgb形式）
    act(() => { vi.advanceTimersByTime(300); });
    expect(scrollSpy).toHaveBeenCalled();
    expect(anchor.style.background).toBe('rgb(255, 251, 235)'); // #FFFBEB归一化
    expect(vi.getTimerCount()).toBe(1); // 仅剩恢复定时器在挂起

    unmount(); // cleanup应clearInterval+clearTimeout（FE#8补clearTimeout）

    expect(vi.getTimerCount()).toBe(0); // 无孤儿定时器残留
    act(() => { vi.advanceTimersByTime(2000); }); // 越过1600ms恢复窗口
    expect(anchor.style.background).toBe('rgb(255, 251, 235)'); // 恢复回调未执行（原缺陷会被清空为''）
  });
});
