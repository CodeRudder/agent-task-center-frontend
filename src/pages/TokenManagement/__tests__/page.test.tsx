/**
 * Token管理页fetch-all数据源测试（Designer观察项：只取首页20条→循环拉全量）
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TokenManagementPage from '../index';
import { agentService } from '@/services/agent.service';

vi.mock('@/services/agent.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/agent.service')>();
  return {
    ...actual,
    agentService: {
      ...actual.agentService,
      getTokenAgents: vi.fn(),
      issueApiToken: vi.fn(),
      regenerateApiToken: vi.fn(),
      revokeApiToken: vi.fn(),
    },
  };
});

const mockedGet = vi.mocked(agentService.getTokenAgents);

const mkAgent = (i: number, tokenKeyId?: string) => ({
  id: `uuid-${i}`,
  name: `agent-${i}`,
  type: 'DEVELOPER',
  status: 'ONLINE',
  description: '',
  capabilities: [],
  tokenKeyId: tokenKeyId ?? null,
  apiTokenExpiresAt: null,
  lastApiAccessAt: null,
  createdAt: '2026-11-30T00:00:00Z',
  updatedAt: '2026-11-30T00:00:00Z',
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TokenManagementPage - fetch-all数据源', () => {
  it('should_fetch_all_pages_when_total_exceeds_pageSize', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => mkAgent(i));
    const page2 = [mkAgent(100, 'k_100'), mkAgent(101)];
    mockedGet
      .mockResolvedValueOnce({ items: page1, total: 102, page: 1, pageSize: 100 })
      .mockResolvedValueOnce({ items: page2, total: 102, page: 2, pageSize: 100 });

    render(<MemoryRouter><TokenManagementPage /></MemoryRouter>);

    await waitFor(() => {
      expect(mockedGet).toHaveBeenCalledTimes(2);
    });
    expect(mockedGet).toHaveBeenNthCalledWith(1, { page: 1, pageSize: 100 });
    expect(mockedGet).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 100 });
    // 第2页的活跃Token Agent出现在表格（fetch-all生效的直接证据）
    await waitFor(() => {
      expect(screen.getByText(/agent-100/)).toBeInTheDocument();
    });
    expect(screen.getByText(/共 102 个Agent/)).toBeInTheDocument();
  });

  it('should_single_page_when_total_within_pageSize', async () => {
    mockedGet.mockResolvedValueOnce({
      items: [mkAgent(1), mkAgent(2)],
      total: 2,
      page: 1,
      pageSize: 100,
    });
    render(<MemoryRouter><TokenManagementPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/agent-2/)).toBeInTheDocument();
    });
    expect(mockedGet).toHaveBeenCalledTimes(1);
  });
});
