import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AgentCreate from '../index';
import { agentService } from '../../../services/agent.service';

vi.mock('../../../services/agent.service', () => ({
  agentService: {
    createAgent: vi.fn(),
    issueApiToken: vi.fn(),
  },
}));

// Mock antd message，便于断言提示文案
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

const mockCreateAgent = vi.mocked(agentService.createAgent);
const mockIssueApiToken = vi.mocked(agentService.issueApiToken);

const renderPage = () => render(<AgentCreate />);

const fillValidForm = () => {
  fireEvent.change(screen.getByLabelText(/Agent名称/), {
    target: { value: '测试Agent' },
  });
  fireEvent.change(screen.getByLabelText(/描述/), {
    target: { value: '这是一个测试Agent' },
  });
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AgentCreate - Rendering', () => {
  it('should_render_create_form_with_all_fields', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: '创建Agent' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Agent名称/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Agent类型/)).toBeInTheDocument();
    expect(screen.getByLabelText(/描述/)).toBeInTheDocument();
    expect(screen.getByLabelText(/能力标签/)).toBeInTheDocument();
    expect(screen.getByLabelText(/最大并发任务数/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /创建Agent/ })).toBeInTheDocument();
  });

  it('should_render_type_select_with_default_value', () => {
    renderPage();

    // 默认类型为developer（开发），通过Select选中态断言
    expect(screen.getByText('开发')).toBeInTheDocument();
  });
});

describe('AgentCreate - Field Validation', () => {
  it('should_validate_required_name_field', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /创建Agent/ }));

    await waitFor(() => {
      expect(screen.getByText(/请输入Agent名称/)).toBeInTheDocument();
    });
    expect(mockCreateAgent).not.toHaveBeenCalled();
  });

  it('should_validate_name_minimum_length', async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText(/Agent名称/), {
      target: { value: 'A' },
    });
    fireEvent.click(screen.getByRole('button', { name: /创建Agent/ }));

    await waitFor(() => {
      expect(screen.getByText(/名称至少2个字符/)).toBeInTheDocument();
    });
  });

  it('should_validate_required_description_field', async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText(/Agent名称/), {
      target: { value: '测试Agent' },
    });
    fireEvent.click(screen.getByRole('button', { name: /创建Agent/ }));

    await waitFor(() => {
      expect(screen.getByText(/请输入描述/)).toBeInTheDocument();
    });
    expect(mockCreateAgent).not.toHaveBeenCalled();
  });
});

describe('AgentCreate - Submission', () => {
  it('should_call_createAgent_and_show_token_modal_on_success', async () => {
    // live契约：createAgent响应不含Token，创建成功后显式issueApiToken签发一次性明文
    mockCreateAgent.mockResolvedValueOnce({
      id: 'uuid-1',
      name: '测试Agent',
      type: 'DEVELOPER',
      status: 'OFFLINE',
      capabilities: [],
      maxConcurrentTasks: 3,
      currentTaskCount: 0,
      lastHeartbeatAt: '2026-03-06T00:00:00Z',
      createdAt: '2026-03-06T00:00:00Z',
    });
    mockIssueApiToken.mockResolvedValueOnce({
      token: 'at_abc123_secret',
      keyId: 'k_abc123',
      expiresAt: null,
    });

    renderPage();
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /创建Agent/ }));

    await waitFor(() => {
      expect(mockIssueApiToken).toHaveBeenCalledWith('uuid-1');
    });
    // 一次性Token弹窗展示明文Token
    await waitFor(() => {
      expect(screen.getByText('Agent创建成功')).toBeInTheDocument();
      expect(screen.getByText('at_abc123_secret')).toBeInTheDocument();
    });
    expect(message.success).toHaveBeenCalledWith('Agent创建成功');
  });

  it('should_warn_when_created_without_token', async () => {
    mockCreateAgent.mockResolvedValueOnce({
      id: 'uuid-2',
      name: '测试Agent',
      type: 'DEVELOPER',
      status: 'OFFLINE',
      capabilities: [],
      maxConcurrentTasks: 3,
      currentTaskCount: 0,
      lastHeartbeatAt: '2026-03-06T00:00:00Z',
      createdAt: '2026-03-06T00:00:00Z',
    });
    mockIssueApiToken.mockResolvedValueOnce({
      token: '',
      keyId: '',
      expiresAt: null,
    });

    renderPage();
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /创建Agent/ }));

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('Agent创建成功，但Token签发失败');
    });
    expect(screen.queryByText('API Token:')).not.toBeInTheDocument();
  });

  it('should_show_error_and_keep_modal_closed_on_failure', async () => {
    mockCreateAgent.mockRejectedValueOnce(new Error('网络错误'));

    renderPage();
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /创建Agent/ }));

    await waitFor(() => {
      expect(message.error).toHaveBeenCalledWith('Agent创建失败');
    });
    expect(screen.queryByText('Agent创建成功')).not.toBeInTheDocument();
  });
});

describe('AgentCreate - Token Modal Security', () => {
  it('should_clear_plaintext_token_when_modal_closed', async () => {
    mockCreateAgent.mockResolvedValueOnce({
      id: 'uuid-3',
      name: '测试Agent',
      type: 'DEVELOPER',
      status: 'OFFLINE',
      capabilities: [],
      maxConcurrentTasks: 3,
      currentTaskCount: 0,
      lastHeartbeatAt: '2026-03-06T00:00:00Z',
      createdAt: '2026-03-06T00:00:00Z',
    });
    mockIssueApiToken.mockResolvedValueOnce({
      token: 'at_xyz789_secret',
      keyId: 'k_xyz789',
      expiresAt: null,
    });

    renderPage();
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /创建Agent/ }));

    await waitFor(() => {
      expect(screen.getByText('at_xyz789_secret')).toBeInTheDocument();
    });

    // 关闭弹窗后明文Token从UI清除（对应一次性展示安全要求）
    fireEvent.click(screen.getByRole('button', { name: /我已复制Token/ }));

    // 等待modal进入关闭动画阶段
    await new Promise((r) => setTimeout(r, 100));

    // jsdom不触发CSS动画，手动派发transitionend让rc-motion完成卸载
    Array.from(document.querySelectorAll('[class*="ant-modal"]')).forEach((el) => {
      fireEvent(el, new Event('transitionend', { bubbles: true, cancelable: true }));
    });

    await waitFor(() => {
      expect(screen.queryByText('at_xyz789_secret')).not.toBeInTheDocument();
    });
  });
});
