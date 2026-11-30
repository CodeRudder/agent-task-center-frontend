/**
 * Task状态管理（P1-6 状态流转优化更新版）
 */
import { create } from 'zustand';
import {
  Task,
  TaskComment,
  TaskAttachment,
  TaskHistory,
  TaskFilters,
  TaskSorting,
  StatusHistoryItem,
  TaskStatus,
} from '@/types/task';
import TaskService from '@/services/taskService';

/**
 * 状态流转规则定义
 * 定义每个状态可以流转到的下一个状态列表
 */
const TRANSITION_RULES: Record<TaskStatus, TaskStatus[]> = {
  todo: ['in_progress'],
  in_progress: ['review', 'blocked', 'todo'],
  review: ['done', 'in_progress'],
  blocked: ['in_progress'],
  done: ['in_progress'],
};

/**
 * 需要填写原因的状态流转
 */
const REQUIRE_REASON_TRANSITIONS: Array<[TaskStatus, TaskStatus]> = [
  ['in_progress', 'blocked'],
  ['in_progress', 'todo'],
  ['review', 'in_progress'],
  ['done', 'in_progress'],
];

interface TaskState {
  // 状态
  tasks: Task[];
  selectedTasks: string[];
  currentTask: Task | null;
  comments: TaskComment[];
  attachments: TaskAttachment[];
  history: TaskHistory[];
  statusHistories: StatusHistoryItem[]; // 新增：状态变更历史
  statistics: any;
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
  updateTask: (id: string, data: Partial<Task>) => Promise<Task>;
  deleteTask: (id: string) => Promise<void>;
  batchDeleteTasks: (ids: string[]) => Promise<{ success: number; failed: number }>;
  batchArchiveTasks: (ids: string[]) => Promise<{ success: number; failed: number }>;
  batchAssignTasks: (
    ids: string[],
    assigneeId: string
  ) => Promise<{ success: number; failed: number }>;
  loadComments: (taskId: string) => Promise<void>;
  createComment: (taskId: string, content: string) => Promise<TaskComment>;
  deleteComment: (taskId: string, commentId: string) => Promise<void>;
  loadAttachments: (taskId: string) => Promise<void>;
  uploadAttachment: (taskId: string, file: File) => Promise<TaskAttachment>;
  deleteAttachment: (taskId: string, attachmentId: string) => Promise<void>;
  loadHistory: (taskId: string) => Promise<void>;
  loadStatistics: () => Promise<void>;
  toggleTaskSelection: (taskId: string) => void;
  toggleAllTasks: () => void;
  clearSelection: () => void;
  setFilters: (filters: TaskFilters) => void;
  setSorting: (sorting: TaskSorting) => void;
  clearError: () => void;

  // 新增：状态流转相关Actions
  updateTaskStatus: (taskId: string, status: TaskStatus, reason?: string) => Promise<Task>;
  getStatusHistories: (taskId: string, page?: number, limit?: number) => Promise<StatusHistoryItem[]>;
  getNextStatuses: (currentStatus: TaskStatus) => TaskStatus[];
  requireReason: (fromStatus: TaskStatus, toStatus: TaskStatus) => boolean;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  // 初始状态
  tasks: [],
  selectedTasks: [],
  currentTask: null,
  comments: [],
  attachments: [],
  history: [],
  statusHistories: [], // 新增初始状态
  statistics: null,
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
  updateTask: async (id: string, data: Partial<Task>) => {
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
  batchAssignTasks: async (ids: string[], assigneeId: string) => {
    set({ isLoading: true, error: null });
    try {
      const result = await TaskService.batchAssignTasks(ids, assigneeId);
      set((state) => ({
        tasks: state.tasks.map((t) =>
          ids.includes(t.id)
            ? { ...t, assigneeId, assigneeName: state.currentTask?.assigneeName }
            : t
        ),
        isLoading: false,
      }));
      return result;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '批量分配任务失败',
      });
      throw error;
    }
  },

  // 加载评论
  loadComments: async (taskId: string) => {
    set({ isLoading: true, error: null });
    try {
      const comments = await TaskService.getTaskComments(taskId);
      set({
        comments,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载评论失败',
      });
      throw error;
    }
  },

  // 创建评论
  createComment: async (taskId: string, content: string) => {
    set({ isLoading: true, error: null });
    try {
      const comment = await TaskService.createTaskComment(taskId, content);
      set((state) => ({
        comments: [...state.comments, comment],
        isLoading: false,
      }));
      return comment;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '创建评论失败',
      });
      throw error;
    }
  },

  // 删除评论
  deleteComment: async (taskId: string, commentId: string) => {
    set({ isLoading: true, error: null });
    try {
      await TaskService.deleteTaskComment(taskId, commentId);
      set((state) => ({
        comments: state.comments.filter((c) => c.id !== commentId),
        isLoading: false,
      }));
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '删除评论失败',
      });
      throw error;
    }
  },

  // 加载附件
  loadAttachments: async (taskId: string) => {
    set({ isLoading: true, error: null });
    try {
      const attachments = await TaskService.getTaskAttachments(taskId);
      set({
        attachments,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载附件失败',
      });
      throw error;
    }
  },

  // 上传附件
  uploadAttachment: async (taskId: string, file: File) => {
    set({ isLoading: true, error: null });
    try {
      const attachment = await TaskService.uploadTaskAttachment(taskId, file);
      set((state) => ({
        attachments: [...state.attachments, attachment],
        isLoading: false,
      }));
      return attachment;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '上传附件失败',
      });
      throw error;
    }
  },

  // 删除附件
  deleteAttachment: async (taskId: string, attachmentId: string) => {
    set({ isLoading: true, error: null });
    try {
      await TaskService.deleteTaskAttachment(taskId, attachmentId);
      set((state) => ({
        attachments: state.attachments.filter((a) => a.id !== attachmentId),
        isLoading: false,
      }));
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '删除附件失败',
      });
      throw error;
    }
  },

  // 加载历史记录
  loadHistory: async (taskId: string) => {
    set({ isLoading: true, error: null });
    try {
      const history = await TaskService.getTaskHistory(taskId);
      set({
        history,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载历史记录失败',
      });
      throw error;
    }
  },

  // 加载统计信息
  loadStatistics: async () => {
    set({ isLoading: true, error: null });
    try {
      const statistics = await TaskService.getTaskStatistics();
      set({
        statistics,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载统计信息失败',
      });
      throw error;
    }
  },

  // ==================== 新增：状态流转相关Actions ====================

  /**
   * 更新任务状态
   * @param taskId 任务ID
   * @param status 新状态
   * @param reason 变更原因（某些流转必需）
   */
  updateTaskStatus: async (taskId: string, status: TaskStatus, reason?: string) => {
    set({ isLoading: true, error: null });
    try {
      const updatedTask = await TaskService.updateTaskStatus(taskId, { status, reason });
      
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
  getStatusHistories: async (taskId: string, page = 1, limit = 20) => {
    set({ isLoading: true, error: null });
    try {
      const response = await TaskService.getStatusHistories(taskId, page, limit);
      
      set({
        statusHistories: response.items,
        isLoading: false,
      });
      
      return response.items;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载状态历史失败',
      });
      throw error;
    }
  },

  /**
   * 获取允许流转的下一个状态列表
   * @param currentStatus 当前状态
   * @returns 允许的状态列表
   */
  getNextStatuses: (currentStatus: TaskStatus): TaskStatus[] => {
    return TRANSITION_RULES[currentStatus] || [];
  },

  /**
   * 检查状态流转是否需要填写原因
   * @param fromStatus 起始状态
   * @param toStatus 目标状态
   * @returns 是否需要填写原因
   */
  requireReason: (fromStatus: TaskStatus, toStatus: TaskStatus): boolean => {
    return REQUIRE_REASON_TRANSITIONS.some(
      ([from, to]) => from === fromStatus && to === toStatus
    );
  },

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
