import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AgentDetail from '../index';
import { agentService, Agent } from '../../../services/agent.service';

// 可配置的路由参数，便于测试无效id等场景
const mockParams: Record<string, string> = { id: '1' };
const mockNavigate = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useParams: () => mockParams,
    useNavigate: () => mockNavigate,
  };
});

const mockAgentService = vi.mocked(agentService);

vi.mock('../../../services/agent.service', () => ({
  agentService: {
    getAgent: vi.fn(),
    createAgent: vi.fn(),
    deleteAgent: vi.fn(),
    regenerateToken: vi.fn(),
    revokeToken: vi.fn(),
  },
}));

vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>();
  return {
    ...actual,
    message: {
      ...actual.message,
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
    },
  };
});

import { message } from 'antd';

const buildAgent = (overrides: Partial<Agent> = {}): Agent => ({
  id: '1',
  name: 'dev2',
  type: 'developer',
  status: 'online',
  capabilities: ['react', 'typescript'],
  maxConcurrentTasks: 3,
  currentTaskCount: 1,
  lastHeartbeatAt: '2026-03-06T08:00:00Z',
  createdAt: '2026-03-05T00:00:00Z',
  apiToken: 'agt-existing-token',
  tokenCreatedAt: '2026-03-05T00:00:00Z',
  tokenExpiresAt: '2026-04-05T00:00:00Z',
  ...overrides,
});

const renderPage = () => render(<AgentDetail />);

beforeEach(() => {
  vi.clearAllMocks();
  mockParams.id = '1';
  mockAgentService.getAgent.mockResolvedValue(buildAgent());
});

describe('AgentDetail - Loading', () => {
  it('should_render_agent_details_after_load', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('dev2')).toBeInTheDocument();
    });
    expect(mockAgentService.getAgent).toHaveBeenCalledWith(1);
    expect(screen.getByText('开发')).toBeInTheDocument(); // 类型标签
    expect(screen.getByText('ONLINE')).toBeInTheDocument(); // 状态标签
    expect(screen.getByText('react')).toBeInTheDocument(); // 能力标签
    expect(screen.getByText('typescript')).toBeInTheDocument();
    expect(screen.getByText('agt-existing-token')).toBeInTheDocument();
  });

  it('should_navigate_back_with_error_on_load_failure', async () => {
    mockAgentService.getAgent.mockRejectedValueOnce(new Error('404'));

    renderPage();

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('加载Agent详情失败');
      expect(mockNavigate).toHaveBeenCalledWith('/agents');
    });
  });
});

describe('AgentDetail - Token Regeneration', () => {
  it('should_show_one_time_modal_with_new_token_after_regenerate', async () => {
    mockAgentService.regenerateToken.mockResolvedValueOnce({
      success: true,
      data: { apiToken: 'agt-brand-new-token' },
    });

    renderPage();
    await screen.findByText('dev2');

    fireEvent.click(screen.getByRole('button', { name: /重新生成Token/ }));

    await waitFor(() => {
      expect(mockAgentService.regenerateToken).toHaveBeenCalledWith(1);
      expect(screen.getByText('agt-brand-new-token')).toBeInTheDocument();
    });
    expect(message.success).toHaveBeenCalledWith('Token重新生成成功');
    // 重新生成后刷新Agent数据
    expect(mockAgentService.getAgent.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('should_clear_plaintext_token_when_modal_closed', async () => {
    mockAgentService.regenerateToken.mockResolvedValueOnce({
      success: true,
      data: { apiToken: 'agt-temp-token' },
    });

    renderPage();
    await screen.findByText('dev2');
    fireEvent.click(screen.getByRole('button', { name: /重新生成Token/ }));
    await waitFor(() => {
      expect(screen.getByText('agt-temp-token')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /我已复制Token/ }));

    // 等待modal进入关闭动画阶段
    await new Promise((r) => setTimeout(r, 100));

    // jsdom不触发CSS动画，手动派发transitionend让rc-motion完成卸载
    Array.from(document.querySelectorAll('[class*="ant-modal"]')).forEach((el) => {
      fireEvent(el, new Event('transitionend', { bubbles: true, cancelable: true }));
    });

    await waitFor(() => {
      expect(screen.queryByText('agt-temp-token')).not.toBeInTheDocument();
    });
  });

  it('should_show_error_when_regenerate_fails', async () => {
    mockAgentService.regenerateToken.mockRejectedValueOnce(new Error('500'));

    renderPage();
    await screen.findByText('dev2');
    fireEvent.click(screen.getByRole('button', { name: /重新生成Token/ }));

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('Token重新生成失败');
    });
  });
});

describe('AgentDetail - Token Revocation', () => {
  it('should_revoke_token_and_reload_after_confirm', async () => {
    mockAgentService.revokeToken.mockResolvedValueOnce({ success: true });

    renderPage();
    await screen.findByText('dev2');

    // Popconfirm确认
    fireEvent.click(screen.getByRole('button', { name: /撤销Token/ }));
    const confirmBtn = await screen.findByRole('button', { name: /确\s*定|OK/ });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockAgentService.revokeToken).toHaveBeenCalledWith(1);
      expect(message.success).toHaveBeenCalledWith('Token已撤销');
    });
  });
});

describe('AgentDetail - Revoked State', () => {
  it('should_show_revoked_placeholder_and_enable_generate_when_no_token', async () => {
    mockAgentService.getAgent.mockResolvedValue(buildAgent({ apiToken: undefined }));

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Token已被撤销/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /生成Token/ })).toBeInTheDocument();
    });
  });
});

describe('AgentDetail - Delete', () => {
  it('should_delete_agent_and_navigate_back_after_confirm', async () => {
    mockAgentService.deleteAgent.mockResolvedValueOnce(undefined);

    renderPage();
    await screen.findByText('dev2');

    fireEvent.click(screen.getByRole('button', { name: /删\s*除/ }));
    const confirmBtn = await screen.findByRole('button', { name: /确\s*定|OK/ });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockAgentService.deleteAgent).toHaveBeenCalledWith(1);
      expect(message.success).toHaveBeenCalledWith('Agent删除成功');
      expect(mockNavigate).toHaveBeenCalledWith('/agents');
    });
  });
});

describe('AgentDetail - Expiry Display', () => {
  it('should_mark_expired_token_as_expired', async () => {
    mockAgentService.getAgent.mockResolvedValue(
      buildAgent({ tokenExpiresAt: '2020-01-01T00:00:00Z' }),
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/已过期/)).toBeInTheDocument();
    });
  });
});
