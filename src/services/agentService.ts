/**
 * Agent API 服务
 */
import apiClient from './api';
import { unwrapEnvelope } from '@/types/api';
import {
  Agent,
  AgentStatistics,
  PaginatedResponse,
  FilterParams,
  PaginationParams,
  AgentLoadSummary,
  ExtendedAgent,
} from '@/types';

export class AgentService {
  /**
   * 获取Agent列表
   */
  static async getAgents(
    params?: PaginationParams & FilterParams
  ): Promise<{ items: Agent[]; total: number; page: number; limit: number }> {
    // TD-005(B3·spec v2附录A)：A件扩至8路由——admin.controller @Get('agents') L19-29已入撕包范围
    // （admin域agents兼容端点系agentStore在役消费线）→撕包后单层信封，载荷在data.data；
    // 旧实现裸返response.data（全envelope）致store读.items=undefined（V5下拉渲染崩真因），
    // 单次unwrapEnvelope修正（B组首项，Architect 04:32钉证序）
    const response = await apiClient.get('/admin/agents', { params });
    return unwrapEnvelope<{ items: Agent[]; total: number; page: number; limit: number }>(
      response.data,
    );
  }

  /**
   * 获取Agent列表（含负载信息）- V5.2 P0
   */
  static async getAgentsWithLoad(
    params?: PaginationParams & FilterParams & { limit?: number }
  ): Promise<PaginatedResponse<ExtendedAgent>> {
    // 路径对齐backend agents.controller @Controller('agents')（api/v1前缀由baseURL承担，禁双前缀——
    // 旧'/api/v1/agents'在VITE_API_URL非空环境=404）；QueryAgentDto收page+limit≤100（发pageSize必400，
    // QA 3102实弹钉证）
    // TD-005(B)：backend已撕手工内包装（7路由返裸DTO）→全局envelope单层，载荷在data.data；
    // 单次unwrapEnvelope即得载荷（双层双unwrap旧态随TD-005 A件废止）
    const response = await apiClient.get('/agents', { params });
    return unwrapEnvelope<PaginatedResponse<ExtendedAgent>>(response.data);
  }

  /**
   * 获取Agent详情
   */
  static async getAgent(id: string): Promise<Agent> {
    const response = await apiClient.get(`/admin/agents/${id}`);
    return response.data;
  }


  /**
   * 创建Agent
   */
  static async createAgent(data: Partial<Agent>): Promise<Agent> {
    const response = await apiClient.post('/admin/agents', data);
    return response.data;
  }

  /**
   * 更新Agent
   */
  static async updateAgent(id: string, data: Partial<Agent>): Promise<Agent> {
    const response = await apiClient.put(`/admin/agents/${id}`, data);
    return response.data;
  }



  /**
   * 获取Agent统计信息
   */
  static async getAgentStatistics(agentId: string): Promise<AgentStatistics> {
    const response = await apiClient.get(`/admin/agents/${agentId}/statistics`);
    return response.data;
  }

  // ============ V5.2 P0 新增API ============


  /**
   * 获取负载汇总 - V5.2 P0
   */
  static async getLoadSummary(): Promise<AgentLoadSummary> {
    // TD-005(B)注释刷新：路由已存在——v1.1.4池③5fac712交付GET /agents/load-summary（单层纪律，
    // Architect/QA 3102实弹矩阵样本）；旧"出生即死"注释stale废止
    // 单层契约：全局envelope一层，单次unwrapEnvelope即载荷
    const response = await apiClient.get('/agents/load-summary');
    return unwrapEnvelope<AgentLoadSummary>(response.data);
  }







  /**
   * 验证Agent Token - V5.0 P0-1 (基于Dev1 f3b18f6修复)
   * 使用 X-Agent-Token header（不是 Authorization: Bearer）
   * 正确路径：/api/v1/agent/auth/verify
   */
  static async verifyAgentToken(): Promise<{
    success: boolean;
    data?: {
      id: string;
      name: string;
      status: string;
      role: string;
      type: string;
    };
    message: string;
  }> {
    // 使用专用的agentApiClient（不是apiClient）
    const agentApiClient = await import('./agentApi').then(m => m.default);
    const response = await agentApiClient.get('/agent/auth/verify');
    return response.data;
  }

  /**
   * 验证Agent Token - 别名方法（PM要求的接口）
   * @deprecated 使用 verifyAgentToken 代替
   * V5.0 P0-1 (基于Dev1 f3b18f6修复)
   * 使用 X-Agent-Token header（不是 Authorization: Bearer）
   * 正确路径：/api/v1/agent/auth/verify
   */
  static async verifyAgent(token?: string): Promise<{
    success: boolean;
    data?: {
      id: string;
      name: string;
      status: string;
      role: string;
      type: string;
    };
    message: string;
  }> {
    // 使用专用的agentApiClient（不是apiClient）
    const agentApiClient = await import('./agentApi').then(m => m.default);
    const response = await agentApiClient.get('/agent/auth/verify');
    return response.data;
  }
}

export default AgentService;
