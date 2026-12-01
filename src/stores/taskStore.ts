/**
 * Task状态管理（P1-6 状态流转优化更新版）
 */
import { create } from 'zustand';
import {
  Task,
  TaskFilters,
  TaskSorting,
  TaskStatus,
} from '@/types/task';
import TaskService from '@/services/taskService';

interface TaskState {
  // 状态
  tasks: Task[];
  selectedTasks: string[];
  currentTask: Task | null;
  isLoading: boolean;
  error: string | null;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  filters: TaskFilters;
  sorting: TaskSorting;

  // 原有Actions
  loadTasks: (
    filters?: TaskFilters,
    sorting?: TaskSorting,
    page?: number
  ) => Promise<void>;
  loadTask: (id: string) => Promise<void>;
  createTask: (data: Partial<Task>) => Promise<Task>;
  updateTask: (id: string, data: Partial<Task> & { expectedVersion?: number }) => Promise<Task>;
  deleteTask: (id: string) => Promise<void>;
  batchDeleteTasks: (ids: string[]) => Promise<{ success: number; failed: number }>;
  batchArchiveTasks: (ids: string[]) => Promise<{ success: number; failed: number }>;
  toggleTaskSelection: (taskId: string) => void;
  toggleAllTasks: () => void;
  clearSelection: () => void;
  setFilters: (filters: TaskFilters) => void;
  setSorting: (sorting: TaskSorting) => void;
  clearError: () => void;

  // 状态流转Actions（矩阵唯一权威在后端，v5-task-edit-api §4；D7/PM裁定前端不下发矩阵）
  updateTaskStatus: (taskId: string, status: TaskStatus, reason?: string) => Promise<Task>;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  // 初始状态
  tasks: [],
  selectedTasks: [],
  currentTask: null,
  isLoading: false,
  error: null,
  pagination: {
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
  },
  filters: {},
  sorting: {},

  // 加载任务列表
  loadTasks: async (filters, sorting, page) => {
    set({ isLoading: true, error: null });
    try {
      const mergedFilters = { ...get().filters, ...filters };
      const mergedSorting = { ...get().sorting, ...sorting };
      const currentPage = page || get().pagination.page;

      const response = await TaskService.getTasks(
        mergedFilters,
        mergedSorting,
        currentPage,
        get().pagination.pageSize
      );

      // backend真形{items,total}（无page/totalPages）——分页元数据由本地推导
      set({
        tasks: response.items,
        pagination: {
          page: currentPage,
          pageSize: get().pagination.pageSize,
          total: response.total,
          totalPages: Math.max(1, Math.ceil(response.total / get().pagination.pageSize)),
        },
        filters: mergedFilters,
        sorting: mergedSorting,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载任务列表失败',
      });
      throw error;
    }
  },

  // 加载任务详情
  loadTask: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      const task = await TaskService.getTask(id);
      set({
        currentTask: task,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载任务详情失败',
      });
      throw error;
    }
  },

  // 创建任务
  createTask: async (data: Partial<Task>) => {
    set({ isLoading: true, error: null });
    try {
      const task = await TaskService.createTask(data);
      set((state) => ({
        tasks: [task, ...state.tasks],
        isLoading: false,
      }));
      return task;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '创建任务失败',
      });
      throw error;
    }
  },

  // 更新任务
  updateTask: async (id: string, data: Partial<Task> & { expectedVersion?: number }) => {
    set({ isLoading: true, error: null });
    try {
      const task = await TaskService.updateTask(id, data);
      set((state) => ({
        tasks: state.tasks.map((t) => (t.id === id ? task : t)),
        currentTask: state.currentTask?.id === id ? task : state.currentTask,
        isLoading: false,
      }));
      return task;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '更新任务失败',
      });
      throw error;
    }
  },

  // 删除任务
  deleteTask: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      await TaskService.deleteTask(id);
      set((state) => ({
        tasks: state.tasks.filter((t) => t.id !== id),
        selectedTasks: state.selectedTasks.filter((tid) => tid !== id),
        isLoading: false,
      }));
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '删除任务失败',
      });
      throw error;
    }
  },

  // 批量删除任务
  batchDeleteTasks: async (ids: string[]) => {
    set({ isLoading: true, error: null });
    try {
      const result = await TaskService.batchDeleteTasks(ids);
      set((state) => ({
        tasks: state.tasks.filter((t) => !ids.includes(t.id)),
        selectedTasks: state.selectedTasks.filter((tid) => !ids.includes(tid)),
        isLoading: false,
      }));
      return result;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '批量删除任务失败',
      });
      throw error;
    }
  },

  // 批量归档任务
  batchArchiveTasks: async (ids: string[]) => {
    set({ isLoading: true, error: null });
    try {
      const result = await TaskService.batchArchiveTasks(ids);
      set((state) => ({
        tasks: state.tasks.filter((t) => !ids.includes(t.id)),
        selectedTasks: state.selectedTasks.filter((tid) => !ids.includes(tid)),
        isLoading: false,
      }));
      return result;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '批量归档任务失败',
      });
      throw error;
    }
  },

  // 批量分配任务

  // ==================== 新增：状态流转相关Actions ====================

  /**
   * 更新任务状态
   * @param taskId 任务ID
   * @param status 新状态
   * @param reason 变更原因（某些流转必需）
   */
  updateTaskStatus: async (taskId: string, status: TaskStatus, reason?: string) => {
    // §8.4版本守卫（architect 04:25断点修复）：/status请求必须携带expectedVersion，
    // 否则v1.0.6+后端=400 VERSION_MISSING。store统一从本地状态解析（currentTask优先，
    // tasks列表兜底），调用方零改动；解析不到=前置拦截并引导刷新。
    const state0 = get();
    const localTask =
      (state0.currentTask?.id === taskId ? state0.currentTask : undefined) ??
      state0.tasks.find((t) => t.id === taskId);
    const expectedVersion = localTask?.version;
    if (typeof expectedVersion !== 'number') {
      set({ isLoading: false, error: '任务版本信息未加载，请刷新后重试' });
      throw new Error('任务版本信息未加载，请刷新后重试');
    }
    set({ isLoading: true, error: null });
    try {
      const updatedTask = await TaskService.updateTaskStatus(taskId, { status, reason, expectedVersion });
      
      set((state) => ({
        tasks: state.tasks.map((t) => 
          t.id === taskId ? updatedTask : t
        ),
        currentTask: state.currentTask?.id === taskId 
          ? updatedTask 
          : state.currentTask,
        isLoading: false,
      }));
      
      return updatedTask;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '更新任务状态失败',
      });
      throw error;
    }
  },

  /**
   * 获取任务状态变更历史
   * @param taskId 任务ID
   * @param page 页码，默认1
   * @param limit 每页数量，默认20
   */

  /**
   * 获取允许流转的下一个状态列表
   * @param currentStatus 当前状态
   * @returns 允许的状态列表
   */
  /**
   * 检查状态流转是否需要填写原因
   * @param fromStatus 起始状态
   * @param toStatus 目标状态
   * @returns 是否需要填写原因
   */

  // ================================================================

  // 切换任务选择状态
  toggleTaskSelection: (taskId: string) => {
    set((state) => ({
      selectedTasks: state.selectedTasks.includes(taskId)
        ? state.selectedTasks.filter((id) => id !== taskId)
        : [...state.selectedTasks, taskId],
    }));
  },

  // 切换所有任务选择状态
  toggleAllTasks: () => {
    const { tasks, selectedTasks } = get();
    const allSelected = selectedTasks.length === tasks.length && tasks.length > 0;

    set({
      selectedTasks: allSelected ? [] : tasks.map((t) => t.id),
    });
  },

  // 清除选择
  clearSelection: () => {
    set({ selectedTasks: [] });
  },

  // 设置筛选条件
  setFilters: (filters: TaskFilters) => {
    set({ filters });
  },

  // 设置排序条件
  setSorting: (sorting: TaskSorting) => {
    set({ sorting });
  },

  // 清除错误
  clearError: () => {
    set({ error: null });
  },
}));

export default useTaskStore;
