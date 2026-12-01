/**
 * AgentService契约测试 — TD-005(B)单层信封适配版
 *
 * 契约基线：TD-005 A件（backend agents.controller 7路由撕手工内包装）后：
 * - /agents* 路由=全局envelope单层（载荷在response.data.data）
 * - /admin/agents（admin.controller，A件范围外不撕）=手工内包装叠加全局envelope仍双层
 *   （载荷在response.data.data.data）
 * - 冷链批裁（C件）：getAgentDetails/getAgentLoad/getAgentPerformance/getPerformanceRanking/
 *   addCapability/removeCapability/getCapabilities/regenerateToken/revokeToken已删（Wave-2+TD-005零消费钉证）
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AgentService } from '../agentService';
import apiClient from '../api';
import { agentService } from '../agent.service';

vi.mock('../api');

describe('AgentService — TD-005单层信封契约', () => {
  beforeEach(() => {
    vi.mocked(apiClient.get).mockReset();
  });

  describe('getAgentsWithLoad', () => {
    it('单层信封：单次unwrap即载荷（/agents已撕手工内包装）', async () => {
      const mockResponse = {
        data: {
          success: true,
          statusCode: 200,
          message: 'Success',
          data: {
            items: [
              {
                id: '1',
                name: 'Agent 1',
                type: 'DEVELOPER',
                status: 'ONLINE',
                currentTaskCount: 3,
                maxConcurrentTasks: 5,
                loadPercentage: 60,
                capabilities: ['React', 'Node.js'],
                performanceScore: 4.5,
              },
            ],
            page: 1,
            limit: 100,
            total: 1,
          },
          timestamp: '2026-12-02T00:00:00Z',
        },
      };

      vi.mocked(apiClient.get).mockResolvedValue(mockResponse);

      const result = await AgentService.getAgentsWithLoad({ page: 1, limit: 100 });

      // 钉真实契约：路径/agents（baseURL承担/api/v1）+params仅page/limit（发pageSize=400）
      expect(apiClient.get).toHaveBeenCalledWith('/agents', {
        params: { page: 1, limit: 100 },
      });
      expect(result.items).toHaveLength(1);
      expect(result.items[0].loadPercentage).toBe(60);
    });
  });

  describe('getLoadSummary', () => {
    it('单层信封：单次unwrap即载荷（5fac712单层纪律路由）', async () => {
      const payload = {
        online: 5,
        offline: 2,
        busy: 3,
        totalAgents: 10,
        totalLoad: 25,
        avgLoadPercentage: 50,
      };
      vi.mocked(apiClient.get).mockResolvedValue({
        data: { success: true, statusCode: 200, message: 'Success', data: payload, timestamp: '2026-12-02T00:00:00Z' },
      });

      const result = await AgentService.getLoadSummary();

      expect(apiClient.get).toHaveBeenCalledWith('/agents/load-summary');
      expect(result.totalAgents).toBe(10);
      expect(result.avgLoadPercentage).toBe(50);
    });
  });

  describe('getAgents（/admin/agents admin面）', () => {
    it('双层信封保持双unwrap：admin.controller不在TD-005 A件撕包范围', async () => {
      const list = { items: [{ id: '1', name: 'Agent 1' }], total: 1, page: 1, limit: 20 };
      vi.mocked(apiClient.get).mockResolvedValue({
        data: {
          success: true, statusCode: 200, message: 'Success',
          data: { success: true, data: list, timestamp: '2026-12-02T00:00:00Z' },
          timestamp: '2026-12-02T00:00:00Z',
        },
      });

      const result = await AgentService.getAgents({ page: 1 });

      expect(apiClient.get).toHaveBeenCalledWith('/admin/agents', { params: { page: 1 } });
      expect(result.items).toHaveLength(1);
      expect(result.limit).toBe(20);
    });
  });
});

describe('agentService.getTokenAgents - fetch-all参数契约', () => {
  it('should_send_limit_param_matching_backend_QueryAgentDto', async () => {
    // TD-005(B)：/agents已撕手工内包装→单层信封，载荷在data.data（#13旧第四形态双unwrap废止）
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        success: true,
        statusCode: 200,
        message: 'Success',
        data: { items: [], total: 0, page: 1, limit: 100 },
        timestamp: '2026-12-01T00:00:00Z',
      },
    });
    await agentService.getTokenAgents({ page: 1, limit: 100 });
    // toHaveBeenCalledWith为全形匹配：params多出pageSize任意键即失败（天然防回归）
    expect(apiClient.get).toHaveBeenCalledWith('/agents', {
      params: { page: 1, limit: 100 },
    });
  });
});
