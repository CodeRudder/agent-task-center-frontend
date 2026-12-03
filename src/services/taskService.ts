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
  AgentAssigneeOption,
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
   * 更新任务（v5-task-edit-api §2/§3）
   * - PATCH Merge Patch：只改提交字段（PUT全量替换已废弃，D5/D7裁决）
   * - 请求体携带expectedVersion做乐观锁；409=VERSION_CONFLICT（isConflictError判定）
   * - status禁止经此端点提交（§4），流转唯一入口updateTaskStatus
   */
  static async updateTask(
    id: string,
    data: Partial<Task> & { expectedVersion?: number }
  ): Promise<Task> {
    const response = await apiClient.patch(`/tasks/${id}`, data);
    return unwrapEnvelope<Task>(response.data);
  }

  /**
   * 删除任务
   */
  static async deleteTask(id: string): Promise<void> {
    await apiClient.delete(`/tasks/${id}`);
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

  /**
   * 负责人下拉选项（v1.0.9 C-4成对修复，dev1方案①）
   * - 登录可读（无@Roles），普通用户建/编辑任务流的数据源
   * - 纯数组{id,name,status}[]无分页信封（QA/PM契约锁定）；单层unwrap防漂移
   * - 成对序：本端点FE切换落地后，dev1才对/admin/agents全量补@Roles（不切换不收紧）
   */
  static async getAssigneeOptions(): Promise<AgentAssigneeOption[]> {
    const response = await apiClient.get('/tasks/assignee-options');
    const payload = unwrapEnvelope<AgentAssigneeOption[]>(response.data);
    // E2同款coerce：非数组形态→空数组（下拉降级不白屏）
    return Array.isArray(payload) ? payload : [];
  }
}

export default TaskService;

/* ===================== 409并发冲突解析（v5-task-edit-api §3.3，D7唯一权威） ===================== */

/** 409冲突响应体：error.details数组携带currentVersion/serverUpdatedAt */
export interface ConflictErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
}

/** 判断是否为并发冲突（409状态码 或 VERSION_CONFLICT错误码，双保险） */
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
