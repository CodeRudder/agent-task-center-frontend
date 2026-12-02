/**
 * Agent状态管理
 */
import { create } from 'zustand';
import { Agent, AgentStatistics, PaginatedResponse, FilterParams, PaginationParams } from '@/types';
import AgentService from '@/services/agentService';

interface AgentState {
  // 状态
  agents: Agent[];
  currentAgent: Agent | null;
  agentStatistics: AgentStatistics | null;
  isLoading: boolean;
  error: string | null;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  filters: FilterParams;

  // Actions
  loadAgents: (params?: PaginationParams & FilterParams) => Promise<void>;
  loadAgent: (id: string) => Promise<void>;
  createAgent: (data: Partial<Agent>) => Promise<Agent>;
  updateAgent: (id: string, data: Partial<Agent>) => Promise<Agent>;
  loadAgentStatistics: (agentId: string) => Promise<void>;
  setFilters: (filters: FilterParams) => void;
  clearError: () => void;
}

export const useAgentStore = create<AgentState>((set, get) => ({
  // 初始状态
  agents: [],
  currentAgent: null,
  agentStatistics: null,
  isLoading: false,
  error: null,
  pagination: {
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
  },
  filters: {},

  // 加载Agent列表
  loadAgents: async (params = {}) => {
    set({ isLoading: true, error: null });
    try {
      const mergedParams = { ...get().filters, ...params };
      // TD-005(B3)：类型随AgentListResponseDto真形（items/total/page/limit），不再借PaginatedResponse谎型
      const response = await AgentService.getAgents(mergedParams);

      set({
        // FE-01c(4)：配对错位时response为undefined（决策007矩阵），store层兜底空数组，
        // 防御未来新增消费者（90b5361承诺的store coerce补齐）
        agents: Array.isArray(response?.items) ? response.items : [],
        pagination: {
          page: response?.page ?? 1,
          // TD-005(B3)审计钉证：AgentListResponseDto分页字段=page/limit（无pageSize/totalPages）
          pageSize: response.limit,
          total: response.total,
          totalPages: response.limit > 0 ? Math.ceil(response.total / response.limit) : 1,
        },
        filters: mergedParams,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载Agent列表失败',
      });
      throw error;
    }
  },

  // 加载Agent详情
  loadAgent: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      const agent = await AgentService.getAgent(id);
      set({
        currentAgent: agent,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载Agent详情失败',
      });
      throw error;
    }
  },

  // 创建Agent
  createAgent: async (data: Partial<Agent>) => {
    set({ isLoading: true, error: null });
    try {
      const agent = await AgentService.createAgent(data);
      set((state) => ({
        agents: [agent, ...state.agents],
        isLoading: false,
      }));
      return agent;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '创建Agent失败',
      });
      throw error;
    }
  },

  // 更新Agent
  updateAgent: async (id: string, data: Partial<Agent>) => {
    set({ isLoading: true, error: null });
    try {
      const agent = await AgentService.updateAgent(id, data);
      set((state) => ({
        agents: state.agents.map((a) => (a.id === id ? agent : a)),
        currentAgent: state.currentAgent?.id === id ? agent : state.currentAgent,
        isLoading: false,
      }));
      return agent;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '更新Agent失败',
      });
      throw error;
    }
  },

  // 加载Agent统计信息
  loadAgentStatistics: async (agentId: string) => {
    set({ isLoading: true, error: null });
    try {
      const statistics = await AgentService.getAgentStatistics(agentId);
      set({
        agentStatistics: statistics,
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

  // 设置筛选条件
  setFilters: (filters: FilterParams) => {
    set({ filters });
  },

  // 清除错误
  clearError: () => {
    set({ error: null });
  },

  // 验证Agent Token - V5.0 P0-1 (基于Dev1 f3b18f6修复)
  verifyAgentToken: async () => {
    set({ isLoading: true, error: null });
    try {
      const result = await AgentService.verifyAgentToken();
      set({ isLoading: false });
      return result;
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || 'Token验证失败',
      });
      throw error;
    }
  },

}));

export default useAgentStore;
