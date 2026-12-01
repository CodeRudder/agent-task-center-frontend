import api from './api';
import { unwrapEnvelope } from '@/types/api';

export interface Task {
  id: string;
  /** 乐观锁版本号（服务端维护，PATCH经expectedVersion回传） */
  version: number;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'review' | 'done' | 'accepted' | 'rejected';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  progress: number;
  dueDate: string;
  categoryId?: number;
  assignments: Array<{
    agentId: number;
    agentName: string;
    role: string;
  }>;
  /** 状态机允许的下一状态（GET :id增强字段，v5-task-edit-api §4.5） */
  nextStatuses?: string[];
  /** 下一状态是否必须填写原因 */
  reasonRequired?: boolean;
  createdAt: string;
  updatedAt: string;
  metadata?: {
    acceptComment?: string;
    acceptedAt?: string;
    rejectReason?: string;
    requiredChanges?: string[];
    rejectedAt?: string;
  };
}

export interface CreateTaskDTO {
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate: string;
  categoryId?: number;
  assignments: Array<{
    agentId: number;
    role: string;
  }>;
}

export interface UpdateTaskDTO {
  title?: string;
  description?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  progress?: number;
  dueDate?: string;
  /** 乐观锁：必填（后端VERSION_MISSING=400强制），值来自Task.version */
  expectedVersion?: number;
  // 注意：status禁止在此DTO——状态流转唯一入口为 /status 端点（§4）
}

/** 409冲突响应体（v5-task-edit-api §3.3）：error.details数组携带currentVersion */
export interface ConflictErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
}

/** 判断是否为并发冲突（409 VERSION_CONFLICT，v5-task-edit-api §3.3） */
export const isConflictError = (
  error: unknown
): error is { response?: { status: number; data?: ConflictErrorBody } } => {
  const status = (error as any)?.response?.status;
  const code = (error as any)?.response?.data?.error?.code;
  return status === 409 || code === 'VERSION_CONFLICT';
};

/** 从409错误体提取服务端当前version（details[].field==='currentVersion'） */
export const getServerVersion = (error: unknown): number | undefined => {
  if (!isConflictError(error)) return undefined;
  const details = (error as any).response?.data?.error?.details ?? [];
  const entry = details.find((d: { field: string }) => d.field === 'currentVersion');
  const n = Number(entry?.message);
  return Number.isFinite(n) ? n : undefined;
};

/** 从409错误体提取服务端最后更新时间（details[].field==='serverUpdatedAt'） */
export const getServerUpdatedAt = (error: unknown): string | undefined => {
  if (!isConflictError(error)) return undefined;
  const details = (error as any).response?.data?.error?.details ?? [];
  return details.find((d: { field: string }) => d.field === 'serverUpdatedAt')?.message;
};

export const taskService = {
  // 获取任务列表
  getTasks: async (params?: {
    status?: string;
    priority?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ tasks: Task[]; total: number }> => {
    const response = await api.get('/tasks', { params });
    return response.data;
  },

  // 获取任务详情——id为uuid直传（backend ParseUUIDPipe，parseInt=NaN病）；tasks域单层envelope
  // 无手工双包（Architect 06:10抽验），漏解包则返回整信封（TD-005族）
  getTask: async (id: string): Promise<Task> => {
    const response = await api.get(`/tasks/${id}`);
    return unwrapEnvelope<Task>(response.data);
  },

  // 创建任务
  createTask: async (data: CreateTaskDTO): Promise<Task> => {
    const response = await api.post('/tasks', data);
    return response.data;
  },

  // 更新任务
  updateTask: async (id: string, data: UpdateTaskDTO): Promise<Task> => {
    const response = await api.patch(`/tasks/${id}`, data);
    return response.data;
  },

  // 更新任务状态
  updateTaskStatus: async (id: string, status: string): Promise<Task> => {
    const response = await api.patch(`/tasks/${id}/status`, { status });
    return response.data;
  },

  // 删除任务
  deleteTask: async (id: string): Promise<void> => {
    await api.delete(`/tasks/${id}`);
  },

  // 分配任务
  assignTask: async (id: string, assignments: Array<{ agentId: number; role: string }>): Promise<Task> => {
    const response = await api.post(`/tasks/${id}/assignments`, { assignments });
    return response.data;
  },

  // 验收任务
  acceptTask: async (id: string, comment?: string): Promise<Task> => {
    const response = await api.post(`/tasks/${id}/accept`, { comment });
    return response.data;
  },

  // 驳回任务
  rejectTask: async (id: string, reason: string, requiredChanges?: string[]): Promise<Task> => {
    const response = await api.post(`/tasks/${id}/reject`, { reason, requiredChanges });
    return response.data;
  },
};
