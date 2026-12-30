/**
 * CommentList 边界AC测试（v1.0.7 前端小版本 · 评审会pre-converged四点）
 * 覆盖：@提及分段渲染(§红线禁innerHTML) / 空评论拦截 / 超长拦截 / 防重复提交本地锁
 *      / trim后提交 / 失败内容保留 / maxLength属性
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import CommentList, {
  renderContentWithMentions,
  COMMENT_CONTENT_MAX,
} from '../CommentList';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
global.ResizeObserver = ResizeObserverStub as any;

const mockFetch = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();

// 可变store状态：分页/空态测试按用例覆写
const storeState: Record<string, any> = {
  comments: [
    {
      id: 'c-1',
      taskId: 't-1',
      userId: 'u-9',
      content: 'hello @alice check <img src=x> this',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
      user: { id: 'u-9', name: '张三' },
    },
  ],
  loading: false,
  error: null,
  total: 1,
  page: 1,
  fetchComments: mockFetch,
  createComment: mockCreate,
  updateComment: mockUpdate,
  deleteComment: mockDelete,
};

vi.mock('@/stores/comment.store', () => ({
  useCommentStore: () => storeState,
}));

const renderList = () => render(<CommentList taskId="t-1" />);

describe('CommentList 边界AC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreate.mockResolvedValue(undefined);
    mockUpdate.mockResolvedValue(undefined);
    mockDelete.mockResolvedValue(undefined);
  });

  it('should_render_mention_as_styled_span_when_content_contains_at_text', () => {
    renderList();
    const mention = screen.getByText('@alice');
    expect(mention).toBeTruthy();
    expect(mention.getAttribute('data-mention')).toBe('@alice');
    // §红线：纯JSX插值渲染，html注入内容必须以文本呈现
    expect(screen.getByText(/<img src=x>/)).toBeTruthy();
  });

  it('should_split_plain_text_when_no_mention_present', () => {
    const node = renderContentWithMentions('plain text only');
    render(<div>{node}</div>);
    expect(screen.getByText('plain text only')).toBeTruthy();
    expect(document.querySelector('[data-mention]')).toBeNull();
  });

  it('should_not_call_create_when_content_is_blank', () => {
    renderList();
    const ta = screen.getByPlaceholderText(/写下你的评论/);
    fireEvent.change(ta, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /发表评论/ }));
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it(`should_not_call_create_when_content_exceeds_${COMMENT_CONTENT_MAX}`, () => {
    renderList();
    const ta = screen.getByPlaceholderText(/写下你的评论/) as HTMLTextAreaElement;
    expect(ta.getAttribute('maxlength')).toBe(String(COMMENT_CONTENT_MAX));
    // 绕过maxLength属性（编程式超长），验证handler守卫
    fireEvent.change(ta, { target: { value: 'x'.repeat(COMMENT_CONTENT_MAX + 1) } });
    fireEvent.click(screen.getByRole('button', { name: /发表评论/ }));
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('should_submit_trimmed_content_when_user_inputs_surrounding_spaces', async () => {
    renderList();
    const ta = screen.getByPlaceholderText(/写下你的评论/);
    fireEvent.change(ta, { target: { value: '  有效内容  ' } });
    fireEvent.click(screen.getByRole('button', { name: /发表评论/ }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledWith('t-1', { content: '有效内容' });
  });

  it('should_keep_input_when_create_fails_and_clear_only_on_success', async () => {
    mockCreate.mockRejectedValueOnce(new Error('500'));
    renderList();
    const ta = screen.getByPlaceholderText(/写下你的评论/);
    fireEvent.change(ta, { target: { value: '会失败的内容' } });
    fireEvent.click(screen.getByRole('button', { name: /发表评论/ }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    // 失败内容保留
    expect((ta as HTMLTextAreaElement).value).toBe('会失败的内容');
    // T7 flake闸门（冷启A类吞击根治·RCA 2026-12-20）：锁释放flush到DOM后再派发click#2，竞态窗归零
    await waitFor(() => expect(screen.getByRole('button', { name: /发表评论/ })).not.toBeDisabled());
    // 成功才清空
    fireEvent.click(screen.getByRole('button', { name: /发表评论/ }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(2));
    expect((ta as HTMLTextAreaElement).value).toBe('');
  });

  it('should_submit_on_enter_without_shift_and_keep_newline_with_shift', async () => {
    renderList();
    const ta = screen.getByPlaceholderText(/Enter发送/);
    fireEvent.change(ta, { target: { value: 'Enter发送的内容' } });
    // Enter（无Shift）→提交
    fireEvent.keyDown(ta, { key: 'Enter', shiftKey: false });
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    // Shift+Enter→换行不提交
    fireEvent.change(ta, { target: { value: '第二行' } });
    fireEvent.keyDown(ta, { key: 'Enter', shiftKey: true });
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('should_show_counter_in_count_max_format', () => {
    renderList();
    const ta = screen.getByPlaceholderText(/Enter发送/);
    fireEvent.change(ta, { target: { value: '12345' } });
    expect(screen.getByText(`5/${COMMENT_CONTENT_MAX}`)).toBeInTheDocument();
  });

  it('should_refetch_with_page_number_when_pagination_changes', async () => {
    storeState.total = 45; // 3页
    renderList();
    const page2 = screen.getByTitle('2');
    fireEvent.click(page2);
    await waitFor(() => expect(mockFetch).toHaveBeenCalledWith('t-1', 2));
    storeState.total = 1;
  });

  it('should_hide_pagination_when_total_within_single_page', () => {
    storeState.total = 1;
    renderList();
    expect(document.querySelector('.ant-pagination')).toBeNull();
  });

  it('should_show_pagination_with_total_when_multiple_pages', () => {
    storeState.total = 45;
    renderList();
    expect(document.querySelector('.ant-pagination')).toBeTruthy();
    expect(screen.getByText(/共 45 条/)).toBeTruthy();
    storeState.total = 1;
  });

  it('should_ignore_second_click_while_first_submit_in_flight', async () => {
    let resolveFn!: () => void;
    mockCreate.mockImplementation(
      () => new Promise((resolve) => { resolveFn = resolve; }),
    );
    renderList();
    const ta = screen.getByPlaceholderText(/写下你的评论/);
    fireEvent.change(ta, { target: { value: '双击窗口期' } });
    const btn = screen.getByRole('button', { name: /发表评论/ });
    fireEvent.click(btn);
    fireEvent.click(btn); // 在途第二击
    resolveFn();
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  });
});
