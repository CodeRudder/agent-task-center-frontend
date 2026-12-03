/**
 * Agent状态管理
 * v1.0.9 C-4成对修复（012§八）：下拉数据源切换 /tasks/assignee-options（登录可读）；
 * /admin/agents列表线（loadAgents/filters/pagination）随FE切换退役——dev1收紧@Roles后
 * 普通用户任务流不再有任何admin命名空间依赖（不切换不收紧硬约束的FE侧完成态）。
 */
import { create } from 'zustand';
import { Agent, AgentStatistics } from '@/types';
import { AgentAssigneeOption } from '@/types/task';
import TaskService from '@/services/taskService';
import AgentService from '@/services/agentService';

interface AgentState {
  // 状态
  assigneeOptions: AgentAssigneeOption[];
  currentAgent: Agent | null;
  agentStatistics: AgentStatistics | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  loadAssigneeOptions: () => Promise<void>;
  loadAgent: (id: string) => Promise<void>;
  createAgent: (data: Partial<Agent>) => Promise<Agent>;
  updateAgent: (id: string, data: Partial<Agent>) => Promise<Agent>;
  loadAgentStatistics: (agentId: string) => Promise<void>;
  clearError: () => void;
  verifyAgentToken: () => Promise<unknown>;
}

export const useAgentStore = create<AgentState>((set) => ({
  // 初始状态
  assigneeOptions: [],
  currentAgent: null,
  agentStatistics: null,
  isLoading: false,
  error: null,

  // 负责人下拉选项（v1.0.9 C-4成对：GET /tasks/assignee-options，登录可读，普通用户任务流数据源）
  loadAssigneeOptions: async () => {
    set({ isLoading: true, error: null });
    try {
      const options = await TaskService.getAssigneeOptions();
      // coerce：服务层已兜底数组，store层双保险（E2同款纪律）
      set({ assigneeOptions: Array.isArray(options) ? options : [], isLoading: false });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.response?.data?.message || '加载负责人选项失败',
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
      set({ isLoading: false });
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
      set({
        currentAgent: agent,
        isLoading: false,
      });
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
