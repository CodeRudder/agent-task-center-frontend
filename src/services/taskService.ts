/**
 * Task API 服务（F4收敛后：仅保留live消费面8方法，死族见F4-dead-code-inventory.md）
 */
import apiClient from './api';
import { unwrapEnvelope } from '@/types/api';
import {
  Task,
  TaskFilters,
  TaskSorting,
  UpdateTaskStatusRequest,
} from '@/types/task';

export class TaskService {
  static async getTasks(
    filters?: TaskFilters,
    sorting?: TaskSorting,
    page?: number,
    pageSize?: number
  ): Promise<{ items: Task[]; total: number }> {
    const params = {
      ...filters,
      ...sorting,
      page,
      pageSize,
    };
    const response = await apiClient.get('/tasks', { params });
    // tasks域单层envelope（task.controller无手工双包）——零解包曾致live TaskList
    // items恒undefined（#13第四形态；Architect 07:01 cut前必修裁定）
    return unwrapEnvelope<{ items: Task[]; total: number }>(response.data);
  }

  /**
   * 获取任务详情
   */
  static async getTask(id: string): Promise<Task> {
    const response = await apiClient.get(`/tasks/${id}`);
    return unwrapEnvelope<Task>(response.data);
  }

  /**
   * 创建任务
   */
  static async createTask(data: Partial<Task>): Promise<Task> {
    const response = await apiClient.post('/tasks', data);
    return unwrapEnvelope<Task>(response.data);
  }

  /**
   * 更新任务
   */
  static async updateTask(id: string, data: Partial<Task>): Promise<Task> {
    const response = await apiClient.put(`/tasks/${id}`, data);
    return unwrapEnvelope<Task>(response.data);
  }

  /**
   * 删除任务
   */
  static async deleteTask(id: string): Promise<void> {
    await apiClient.delete(`/tasks/${id}`);
  }

  /**
   * 批量删除任务
   */
  static async batchDeleteTasks(ids: string[]): Promise<{ success: number; failed: number }> {
    const response = await apiClient.post('/tasks/batch-delete', { ids });
    return response.data;
  }

  /**
   * 批量归档任务
   */
  static async batchArchiveTasks(ids: string[]): Promise<{ success: number; failed: number }> {
    const response = await apiClient.post('/tasks/batch-archive', { ids });
    return response.data;
  }
  /**
   * 更新任务状态（P1-6 状态流转优化）
   * @param taskId 任务ID
   * @param data 状态更新请求
   * @returns 更新后的任务
   */
  static async updateTaskStatus(
    taskId: string,
    data: UpdateTaskStatusRequest
  ): Promise<Task> {
    const response = await apiClient.patch(`/tasks/${taskId}/status`, data);
    return unwrapEnvelope<Task>(response.data);
  }
}

export default TaskService;
