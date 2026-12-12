/**
 * CommentList mention选择器数据源测试（issue#3 v1.0.16预研 dev2草案，基线1b801fc）
 * 覆盖：信封解包(数据源数组化) / label映射u.name→displayName / displayName缺失兜底
 *      / 候选拉取失败兜底不阻塞主功能 / 60s TTL缓存（候裁项，architect终裁案）
 * 策略：mock '@/services/api'（axios层），走真实UserService.getMentionCandidates
 *      → 信封unwrapEnvelope与缓存逻辑被真实执行
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import CommentList from '../CommentList';
import { UserService } from '@/services/userService';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
global.ResizeObserver = ResizeObserverStub as any;

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock('@/services/api', () => ({
  default: { get: (...args: unknown[]) => mockGet(...args) },
  getWithETag: vi.fn(),
}));

const mockFetch = vi.fn();
const storeState = {
  comments: [],
  loading: false,
  error: null,
  total: 0,
  page: 1,
  fetchComments: mockFetch,
  createComment: vi.fn().mockResolvedValue(undefined),
  updateComment: vi.fn().mockResolvedValue(undefined),
  deleteComment: vi.fn().mockResolvedValue(undefined),
};
vi.mock('@/stores/comment.store', () => ({
  useCommentStore: () => storeState,
}));

const envelope = (data: unknown) => ({
  data: {
    success: true,
    statusCode: 200,
    message: 'Success',
    data,
    timestamp: '2026-12-12T04:00:00.000Z',
  },
});

const openMentionDropdown = async () => {
  const select = screen.getByTestId('mention-selector');
  const trigger = (select.querySelector('.ant-select-selector') ??
    select) as HTMLElement;
  fireEvent.mouseDown(trigger);
};

describe('CommentList mention选择器数据源（issue#3草案）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    UserService.resetMentionCandidatesCache();
  });

  it('should_render_displayName_label_when_mentions_envelope_unwrapped', async () => {
    // 线上形状=TransformInterceptor信封，data为裸数组（v1.0.14直读res.users恒空的根因形状）
    mockGet.mockResolvedValueOnce(
      envelope([{ id: 'u-1', username: 'alice', displayName: '爱丽丝' }])
    );
    render(<CommentList taskId="t-1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/users/mentions'));
    await openMentionDropdown();
    expect(await screen.findByText('爱丽丝（@alice）')).toBeTruthy();
  });

  it('should_fallback_label_to_username_when_displayName_missing', async () => {
    mockGet.mockResolvedValueOnce(
      envelope([
        { id: 'u-2', username: 'bob', displayName: undefined as unknown as string },
      ])
    );
    render(<CommentList taskId="t-1" />);
    await openMentionDropdown();
    expect(await screen.findByText('bob（@bob）')).toBeTruthy();
  });

  it('should_show_empty_placeholder_when_candidates_fetch_rejected', async () => {
    mockGet.mockRejectedValueOnce(new Error('403'));
    render(<CommentList taskId="t-1" />);
    await openMentionDropdown();
    expect(await screen.findByText('无可提及用户')).toBeTruthy();
  });

  it('should_not_block_comment_create_when_candidates_fetch_rejected', async () => {
    mockGet.mockRejectedValueOnce(new Error('network'));
    render(<CommentList taskId="t-1" />);
    const textarea = screen.getAllByRole('textbox')[0] as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '正文不受候选失败影响' } });
    fireEvent.keyDown(textarea, { key: 'Enter', code: 'Enter' });
    await waitFor(() => expect(storeState.createComment).toHaveBeenCalledTimes(1));
    expect(storeState.createComment).toHaveBeenCalledWith('t-1', {
      content: '正文不受候选失败影响',
    });
  });

  it('should_degrade_to_username_when_displayName_is_empty_string_G4mock', async () => {
    // G4（kickoff⑦批准，QA降级UT mock）：displayName=''空串在||链下降级username——
    // 选择器label与作者显示双路径均不得渲染空白或「未知用户」
    mockGet.mockResolvedValueOnce(
      envelope([{ id: 'u-3', username: 'carol', displayName: '' }])
    );
    storeState.comments = [
      {
        id: 'c-9',
        taskId: 't-1',
        userId: 'u-3',
        content: '空串作者回归',
        createdAt: '2026-12-12T04:00:00Z',
        updatedAt: '2026-12-12T04:00:00Z',
        user: { id: 'u-3', username: 'carol', displayName: '' },
      },
    ];
    render(<CommentList taskId="t-1" />);
    await openMentionDropdown();
    expect(await screen.findByText('carol（@carol）')).toBeTruthy(); // label||链
    expect(screen.getAllByText('carol').length).toBeGreaterThan(0); // 作者||链降级username（多节点命中取存在性）
    expect(screen.queryByText('未知用户')).toBeNull();
    expect(screen.queryByText('（@carol）')).toBeNull(); // 无空白label
    storeState.comments = [];
  });

  it('should_hit_mentions_endpoint_once_within_60s_ttl_across_remounts', async () => {
    // 候裁项：60s缓存（若architect终裁不采纳，本用例随Patch B缓存段一并移除）
    mockGet.mockResolvedValue(
      envelope([{ id: 'u-1', username: 'alice', displayName: '爱丽丝' }])
    );
    const first = render(<CommentList taskId="t-1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));
    first.unmount();
    render(<CommentList taskId="t-1" />);
    await waitFor(() => expect(screen.getByTestId('mention-selector')).toBeTruthy());
    expect(mockGet).toHaveBeenCalledTimes(1); // 第二次挂载命中缓存，零新增请求
  });
});
