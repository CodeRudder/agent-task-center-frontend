import api from './api';
import { unwrapEnvelope } from '@/types/api';
import type { AgentTokenIssued } from '@/types';

export interface Agent {
  id: string; // 后端UUID（ParseUUIDPipe）
  name: string;
  // BUG-V4-01：与后端DTO/DB大写枚举契约对齐
  type: 'DEVELOPER' | 'DESIGNER' | 'QA' | 'ARCHITECT' | 'PM' | 'DEVOPS';
  status: 'ONLINE' | 'OFFLINE' | 'BUSY';
  capabilities: string[];
  maxConcurrentTasks: number;
  currentTaskCount: number;
  lastHeartbeatAt: string;
  createdAt: string;
  apiToken?: string;
  // ADR-002 Token生命周期字段（后端Dev1落地后生效，前端已做undefined兜底）
  tokenCreatedAt?: string;
  tokenExpiresAt?: string;
  // V5聚合列表字段（GET /agents DTO实返，designer v1.1）
  tokenKeyId?: string | null;
  apiTokenExpiresAt?: string | null;
  lastApiAccessAt?: string | null;
}

/**
 * BUG-V107-FE-01 信封防御化解包（window后FE批）：
 * agents域存在全局envelope{success,timestamp,data}叠加controller手工内包装{success,data}的双层形态
 * （TD-005：v1.2后端撕手工内包装后此函数自动收敛到单层，无需改动）。
 * 策略：循环剥'data'键至最深业务层（上限3层防死循环），任何一层缺失返回null由调用方兜底，
 * 杜绝 undefined.items 白屏。
 */
export const unwrapEnvelopeDeep = (payload: unknown): any => {
  let cur: any = payload;
  for (let i = 0; i < 3; i++) {
    if (cur && typeof cur === 'object' && !Array.isArray(cur) && 'data' in cur) {
      cur = cur.data;
    } else {
      break;
    }
  }
  return cur ?? null;
};

export const agentService = {
  // 获取Agent列表
  getAgents: async (params?: {
    status?: string;
    type?: string;
  }): Promise<Agent[]> => {
    const response = await api.get('/agents', { params });
    const inner = unwrapEnvelopeDeep(response.data);
    const items = inner?.items;
    // FE-01：信封形态漂移时返回空数组而非undefined，AgentList不再白屏
    return Array.isArray(items) ? (items as Agent[]) : [];
  },

  // 获取Agent详情
  getAgent: async (id: string): Promise<Agent> => {
    const response = await api.get(`/agents/${id}`);
    const inner = unwrapEnvelopeDeep(response.data);
    // FE-01：无有效载荷时抛可读错误（调用方catch展示），避免undefined字段级联崩溃
    if (!inner || typeof inner !== 'object') {
      throw new Error('Agent详情数据为空，请稍后重试');
    }
    return inner as Agent;
  },

  // 创建Agent
  createAgent: async (data: {
    name: string;
    type: string;
    description?: string;
    capabilities: string[];
    maxConcurrentTasks: number;
  }): Promise<Agent> => {
    const response = await api.post('/agents', data);
    return response.data.data;
  },

  // 更新Agent
  updateAgent: async (id: string, data: Partial<Agent>): Promise<Agent> => {
    const response = await api.patch(`/agents/${id}`, data);
    return response.data.data;
  },

  // 删除Agent

  // V5 Token管理：生成/撤销（明文仅一次性下发，列表零明文/零哈希）
  issueApiToken: async (
    id: string,
    body?: { expiresInDays?: number; note?: string }, // 后端参数片落地前被忽略，向前兼容
  ): Promise<AgentTokenIssued> => {
    const response = await api.post(`/agents/${id}/api-token`, body);
    return unwrapEnvelope<AgentTokenIssued>(response.data);
  },
  revokeApiToken: async (id: string): Promise<void> => {
    await api.delete(`/agents/${id}/api-token`);
  },
  regenerateApiToken: async (
    id: string,
    body?: { expiresInDays?: number; note?: string },
  ): Promise<AgentTokenIssued> => {
    const response = await api.post(`/agents/${id}/api-token/regenerate`, body);
    return unwrapEnvelope<AgentTokenIssued>(response.data);
  },
  // V5聚合列表：分页版（Token管理页数据源，含tokenKeyId/expiresAt/lastApiAccessAt）
  // 参数名逐字对齐后端QueryAgentDto（page/limit≤100）。QA 3102@276a79b实弹钉证：后端仅收
  // page+limit（forbidNonWhitelisted，发pageSize必400"property pageSize should not exist"），
  // 响应体分页字段亦为limit——36a0f7b旧注释"limit被白名单忽略"系误诊，本提交回摆
  getTokenAgents: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<{ items: Agent[]; total: number; page: number; limit: number }> => {
    const response = await api.get('/agents', { params });
    // agents.controller手工内包装{success,data,timestamp}叠加全局envelope=双层信封——载荷在
    // response.data.data.data（QA 3102 node实锤）。v1.2 TD-005后端撕手工内包装后随删外层unwrap
    return unwrapEnvelope<{ items: Agent[]; total: number; page: number; limit: number }>(
      unwrapEnvelope(response.data),
    );
  },
};
