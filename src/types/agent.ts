/**
 * Agent相关类型定义
 */

// BUG-V4-01修复：对齐后端DTO/DB大写枚举契约（3102/3011两后端一致）
export enum AgentStatus {
  ONLINE = 'ONLINE',
  OFFLINE = 'OFFLINE',
  BUSY = 'BUSY',
}

// designer v1.1：未生成/活跃/已过期（撤销→回未生成占位，单Token轮换）
export enum TokenStatus {
  NONE = 'none',
  ACTIVE = 'active',
  EXPIRED = 'expired',
}

/** 由列表DTO字段推导Token展示状态（服务端为权威） */
export const deriveTokenState = (
  tokenKeyId?: string | null,
  apiTokenExpiresAt?: string | null,
): TokenStatus => {
  if (!tokenKeyId) return TokenStatus.NONE;
  if (!apiTokenExpiresAt) return TokenStatus.ACTIVE; // 永久
  return new Date(apiTokenExpiresAt).getTime() <= Date.now()
    ? TokenStatus.EXPIRED
    : TokenStatus.ACTIVE;
};

export enum AgentType {
  DEVELOPER = 'DEVELOPER',
  DESIGNER = 'DESIGNER',
  QA = 'QA',
  ARCHITECT = 'ARCHITECT',
  PM = 'PM',
  DEVOPS = 'DEVOPS',
}

export interface Agent {
  id: string;
  name: string;
  type: AgentType;
  description: string;
  status: AgentStatus;
  tokenStatus: TokenStatus;
  /** V5聚合列表：Token状态字段（GET /agents DTO已返回） */
  tokenKeyId?: string | null;
  apiTokenExpiresAt?: string | null;
  lastApiAccessAt?: string | null;
  currentTasks: number;
  maxTasks: number;
  lastActiveAt: string;
  createdAt: string;
  tags: string[];
}

export interface TokenInfo {
  status: TokenStatus;
  createdAt?: string;
  lastUsedAt?: string;
  usageCount?: number;
}

export interface AgentStatistics {
  currentTasks: number;
  maxTasks: number;
  loadRate: number;
  totalTasks: number;
  completionRate: number;
  averageDuration: number;
}

export interface TokenLog {
  id: string;
  agentId: string;
  action: TokenAction;
  operator: string;
  details: string;
  timestamp: string;
}

export enum TokenAction {
  GENERATE = 'generate',
  REGENERATE = 'regenerate',
  REVOKE = 'revoke',
  CREATE_AGENT = 'create_agent',
}

// V5.2 P0: Agent能力标签
export interface AgentCapability {
  id: string;
  agentId: string;
  capability: string;
  proficiency: number; // 1-5 熟练度
  createdAt: string;
}

// V5.2 P0: Agent负载信息
export interface AgentLoad {
  total: number;
  byPriority: {
    urgent: number;
    high: number;
    medium: number;
    low: number;
  };
  byStatus: {
    todo: number;
    in_progress: number;
    review: number;
  };
  loadPercentage: number;
  loadWarning: boolean;
  recommendedCapacity?: number;
}

// V5.2 P0: Agent表现统计
export interface AgentPerformance {
  agentId: string;
  period: string; // last_7_days, last_30_days, last_90_days
  stats: {
    totalTasksAssigned: number;
    completedTasks: number;
    completionRate: number;
    onTimeRate: number;
    avgCompletionTimeHours: number;
    rejectedTasks: number;
  };
  trend: 'improving' | 'stable' | 'declining';
}

// V5.2 P0: Agent负载汇总（按状态分布）
export interface AgentLoadSummary {
  online: number;
  offline: number;
  busy: number;
  totalAgents: number;
  totalLoad: number;
  avgLoadPercentage: number;
}

// V5.2 P0: 扩展Agent接口以支持新功能
export interface ExtendedAgent extends Agent {
  currentTaskCount: number;
  maxConcurrentTasks: number;
  loadPercentage: number;
  capabilities: string[];
  performanceScore: number;
  profileImage?: string;
}


// ---------- V5 ADR-002 Token（SHA-256存储，明文仅一次性下发，列表零明文/零哈希） ----------

/** 创建/再生成Token的一次性响应——唯一一次能看到明文的机会（live swagger：token/keyId/expiresAt） */
export interface AgentTokenIssued {
  token: string;
  keyId: string;
  expiresAt: string | null;
}

/** Agent×Token聚合（designer v1.1：单Token轮换，撤销后回NONE占位可重新生成） */
export interface AgentTokenState {
  agentId: string;
  status: TokenStatus;
  tokenCreatedAt?: string;
  tokenExpiresAt?: string;
  lastUsedAt?: string;
  note?: string;
}
