import api from './api';
import { unwrapEnvelope } from '@/types/api';

export interface Task {
  id: string;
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
}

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
