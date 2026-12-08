/**
 * 任务相关类型定义
 */

/**
 * 任务状态枚举
 * TODO: 待办
 * IN_PROGRESS: 进行中
 * REVIEW: 审核中
 * DONE: 已完成
 * BLOCKED: 已阻塞
 */
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'blocked';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  /** 乐观锁版本号（v5-task-edit-api §3；后端VERSION_MISSING=400强制前可缺省） */
  version?: number;
  /** 完成进度0-100（v5-task-edit-api §2.3） */
  progress?: number;
  /** 状态机允许的下一状态（§4.5；缺失时前端fallback渲染枚举全集，后端400兜底） */
  nextStatuses?: TaskStatus[];
  /** 下一状态是否必须填写原因（§4.5） */
  reasonRequired?: boolean;
  /** 任务指派（D7合并自旧栈Task定义；后端返回） */
  assignments?: Array<{ agentId: number; agentName: string; role: string }>;
  /** 验收/驳回元数据（D7合并自旧栈Task定义；后端返回） */
  metadata?: {
    acceptComment?: string;
    acceptedAt?: string;
    rejectReason?: string;
    requiredChanges?: string[];
    rejectedAt?: string;
  };
  priority: TaskPriority;
  assigneeId?: string;
  assigneeName?: string;
  dueDate?: string;
  tags: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

// V5.2 P0: 扩展任务类型以支持子任务
export interface ExtendedTask extends Task {
  parentId?: string;
  subtaskCount?: number;
  isBlockedByDependency?: boolean;
  dependencyCount?: number;
  progress?: number;
}

// V5.2 P0: 子任务
export interface SubTask extends ExtendedTask {
  parentId: string;
  isBlocked: boolean;
  dependencies: TaskDependency[];
}

// V5.2 P0: 任务依赖关系
export interface TaskDependency {
  id: string;
  taskId: string;
  dependsOnTaskId: string;
  dependencyType: 'FS' | 'SS'; // FS: Finish-Start, SS: Start-Start
  createdAt: string;
}

// V5.2 P0: 任务标签
export interface TaskTag {
  id: string;
  taskId: string;
  tagName: string;
  tagColor: string;
  createdAt: string;
}

// V5.2 P0: 子任务列表响应
export interface SubTaskListResponse {
  parentTask: ExtendedTask;
  subtasks: SubTask[];
  pagination: {
    total: number;
    page: number;
    pageSize: number;
  };
}

// V5.2 P0: 创建子任务请求
export interface CreateSubTaskRequest {
  title: string;
  description?: string;
  assigneeId?: string;
  priority?: TaskPriority;
  dueDate?: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  userId: string;
  userName: string;
  content: string;
  createdAt: string;
}


export interface TaskHistory {
  id: string;
  taskId: string;
  userId: string;
  userName: string;
  action: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  createdAt: string;
}

/**
 * 状态变更历史项
 */
export interface StatusHistoryItem {
  id: string;
  taskId: string;
  oldStatus: TaskStatus;
  newStatus: TaskStatus;
  changedBy: string;
  changedByType: 'user' | 'agent';
  changerName?: string;
  reason?: string;
  changedAt: string;
}

/**
 * 更新任务状态请求参数
 */
export interface UpdateTaskStatusRequest {
  /** BUG-05（V6.2 B池）：终版3态含completed——FE legacy TaskStatus联合缺completed，详情页流转直发终态值 */
  status: TaskStatus | FinalTaskStatus;
  reason?: string;
  /** 乐观锁版本号（§8.4 /status版本守卫；v1.0.6后端必填，缺失=400 VERSION_MISSING） */
  expectedVersion: number;
}

/**
 * 获取状态历史响应
 */
export interface StatusHistoriesResponse {
  items: StatusHistoryItem[];
  total: number;
  page: number;
  limit: number;
}

export interface TaskFilters {
  /** V6.2 P2放宽：BE三态收敛后筛选值含completed（legacy联合缺该键） */
  status?: TaskStatus | FinalTaskStatus;
  priority?: TaskPriority;
  assigneeId?: string;
  tags?: string[];
  search?: string;
  parentId?: string; // V5.2 P0: 筛选子任务
}

export interface TaskSorting {
  sortBy?: 'createdAt' | 'dueDate' | 'priority' | 'title';
  sortOrder?: 'asc' | 'desc';
}

/**
 * 状态流转规则
 */
export interface StatusTransition {
  from: TaskStatus;
  to: TaskStatus;
  allowed: boolean;
  requireReason?: boolean;
  description: string;
}

// V5.2 P0: 树形结构任务节点
export interface TaskTreeNode {
  key: string;
  title: string;
  children?: TaskTreeNode[];
  data: ExtendedTask;
  isLeaf?: boolean;
}

// V5.2 P0: 任务依赖检测结果
export interface DependencyCheckResult {
  hasCycle: boolean;
  cyclePath?: string[];
  blockedBy?: string[];
}

// V5.2 P0: 设置依赖关系请求
export interface SetDependenciesRequest {
  dependsOnTaskIds: string[];
  dependencyType?: 'FS' | 'SS';
}


// ---------- V5状态机终版（16:14 PM终审：3态 todo/in_progress/completed，永久关闭） ----------
// blocked相关提议属新需求，走V5.2变更流程评估；本周期blocked零投入。

/** 权威3态模型（权威PRD v5-agent-integration-prd.md，与live后端一致） */
export type FinalTaskStatus = 'todo' | 'in_progress' | 'completed';

/**
 * 过渡期状态归一：live后端枚举含历史值 review/done（swagger实际契约）。
 * done→completed、review→in_progress。状态机收敛后此函数可整体删除。
 */
export const mapLegacyStatus = (status: string): FinalTaskStatus => {
  switch (status) {
    case 'done':
      return 'completed';
    case 'review':
      return 'in_progress';
    case 'completed':
      return 'completed';
    case 'in_progress':
      return 'in_progress';
    case 'todo':
      return 'todo';
    default:
      // 架构Review备忘①：DEV下告警未知枚举漂移，防止后端新增状态被静默吞掉
      if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
        console.warn(`[mapLegacyStatus] 未知任务状态 "${status}"，回退为 todo`);
      }
      return 'todo';
  }
};

/** 任务验收：管理者动作，独立于状态机（PM批准映射：accepted/rejected移出status枚举） */
export interface TaskAcceptance {
  status: 'pending' | 'accepted' | 'rejected';
  note?: string;
  acceptedAt?: string;
  rejectedAt?: string;
}

/**
 * 负责人下拉选项（v1.0.9 C-4成对修复：GET /tasks/assignee-options最小投影）
 * 契约：登录可读（无@Roles）、纯数组无分页信封、仅active agent、不含token/密钥类字段
 * （dev1方案①形态锁定：仅id/name/status三字段——FE下拉消费id+name，status留余量）
 */
export interface AgentAssigneeOption {
  id: string;
  name: string;
  status: string;
}
