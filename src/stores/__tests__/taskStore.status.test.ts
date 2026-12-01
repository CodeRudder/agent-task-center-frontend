/**
 * taskStore 状态流转相关单元测试
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useTaskStore } from '../taskStore';
import TaskService from '@/services/taskService';
import type { TaskStatus } from '@/types/task';

// Mock TaskService
vi.mock('@/services/taskService');

describe('taskStore - 状态流转功能', () => {
  beforeEach(() => {
    // 重置store状态
    useTaskStore.setState({
      tasks: [],
      currentTask: null,
      statusHistories: [],
      isLoading: false,
      error: null,
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });


  describe('updateTaskStatus', () => {
    const mockTask = {
      id: 'task-123',
      title: '测试任务',
      description: '这是一个测试任务',
      status: 'in_progress' as TaskStatus,
      version: 3, // §8.4：/status请求必须携带expectedVersion=3
      priority: 'medium',
      tags: [],
      attachments: [],
      createdBy: 'user-1',
      createdAt: '2026-03-08T00:00:00Z',
      updatedAt: '2026-03-08T00:00:00Z',
    };

    it('应该成功更新任务状态（不需要原因）', async () => {
      const newStatus: TaskStatus = 'review';
      const updatedTask = { ...mockTask, status: newStatus };

      vi.mocked(TaskService.updateTaskStatus).mockResolvedValue(updatedTask);

      // 使用 setState 来设置初始状态
      useTaskStore.setState({
        tasks: [mockTask],
        currentTask: mockTask,
      });

      const store = useTaskStore.getState();
      
      // 更新状态
      const result = await store.updateTaskStatus(mockTask.id, newStatus);

      expect(TaskService.updateTaskStatus).toHaveBeenCalledWith(
        mockTask.id,
        { status: newStatus, expectedVersion: 3 }
      );
      expect(result.status).toBe(newStatus);
      
      // 验证store状态已更新
      const updatedStore = useTaskStore.getState();
      expect(updatedStore.tasks[0].status).toBe(newStatus);
      expect(updatedStore.currentTask?.status).toBe(newStatus);
    });

    it('应该成功更新任务状态（需要原因）', async () => {
      const newStatus: TaskStatus = 'blocked';
      const reason = '等待外部资源';
      const updatedTask = { ...mockTask, status: newStatus };

      vi.mocked(TaskService.updateTaskStatus).mockResolvedValue(updatedTask);

      // 使用 setState 来设置初始状态
      useTaskStore.setState({
        tasks: [mockTask],
        currentTask: mockTask,
      });

      const store = useTaskStore.getState();
      
      // 更新状态
      const result = await store.updateTaskStatus(mockTask.id, newStatus, reason);

      expect(TaskService.updateTaskStatus).toHaveBeenCalledWith(
        mockTask.id,
        { status: newStatus, reason, expectedVersion: 3 }
      );
      expect(result.status).toBe(newStatus);
      
      // 验证store状态已更新
      const updatedStore = useTaskStore.getState();
      expect(updatedStore.tasks[0].status).toBe(newStatus);
    });

    it('应该在本地version缺失时前置拦截且不调用API（§8.4）', async () => {
      const noVersionTask = { ...mockTask, version: undefined };
      useTaskStore.setState({ tasks: [noVersionTask], currentTask: null });

      const store = useTaskStore.getState();
      await expect(store.updateTaskStatus(mockTask.id, 'review'))
        .rejects.toThrow('任务版本信息未加载');

      expect(TaskService.updateTaskStatus).not.toHaveBeenCalled();
      const updatedStore = useTaskStore.getState();
      expect(updatedStore.error).toBe('任务版本信息未加载，请刷新后重试');
      expect(updatedStore.isLoading).toBe(false);
    });

    it('应该处理API错误并更新错误状态', async () => {
      const newStatus: TaskStatus = 'blocked';
      const mockError = new Error('状态流转不合法');

      vi.mocked(TaskService.updateTaskStatus).mockRejectedValue(mockError);

      // 使用 setState 来设置初始状态
      useTaskStore.setState({
        tasks: [mockTask],
        error: null,
      });

      const store = useTaskStore.getState();
      
      // 尝试更新状态
      await expect(store.updateTaskStatus(mockTask.id, newStatus))
        .rejects.toThrow('状态流转不合法');

      // 验证错误状态已更新
      const updatedStore = useTaskStore.getState();
      expect(updatedStore.error).toBe('更新任务状态失败');
      expect(updatedStore.isLoading).toBe(false);
    });

    it('应该正确更新loading状态', async () => {
      const newStatus: TaskStatus = 'review';
      const updatedTask = { ...mockTask, status: newStatus };

      vi.mocked(TaskService.updateTaskStatus).mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve(updatedTask), 100))
      );

      // 使用 setState 来设置初始状态
      useTaskStore.setState({
        tasks: [mockTask],
        isLoading: false,
      });

      const store = useTaskStore.getState();
      
      // 开始更新
      const updatePromise = store.updateTaskStatus(mockTask.id, newStatus);

      // 等待一个tick，确保loading状态已设置
      await new Promise(resolve => setTimeout(resolve, 10));

      // 检查loading状态
      const loadingStore = useTaskStore.getState();
      expect(loadingStore.isLoading).toBe(true);

      // 等待完成
      await updatePromise;

      // 检查loading状态已重置
      const completedStore = useTaskStore.getState();
      expect(completedStore.isLoading).toBe(false);
    });
  });
    });
