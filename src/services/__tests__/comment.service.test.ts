/**
 * V5.7评论契约适配测试（origin/main后端为权威）
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { commentService } from '../comment.service';
import api from '../api';

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const mockedApi = vi.mocked(api, true);

const backendComment = {
  id: 'c-1',
  taskId: 't-1',
  authorId: 'u-1',
  author: { id: 'u-1', username: 'zhang', email: 'z@x.com', avatar: 'a.png' },
  content: 'hello',
  mentions: [{ id: 'm-1', mentionedUser: { id: 'u-2', username: 'li' }, createdAt: '2026-11-30T00:00:00Z' }],
  replies: [
    { id: 'c-2', taskId: 't-1', authorId: 'u-2', author: { id: 'u-2', username: 'li' }, content: 're', mentions: [], replies: [], createdAt: '2026-11-30T01:00:00Z', updatedAt: '2026-11-30T01:00:00Z' },
  ],
  createdAt: '2026-11-30T00:00:00Z',
  updatedAt: '2026-11-30T00:00:00Z',
};

describe('commentService - V5.7契约适配', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should_use_v57_list_route_and_normalize_shape', async () => {
    // 真HTTP包深（#13第四形态）：axios response.data=全局envelope{success,...,data}
    mockedApi.get.mockResolvedValueOnce({
      data: {
        success: true,
        statusCode: 200,
        message: 'Success',
        data: { total: 1, page: 2, pageSize: 20, comments: [backendComment] },
        timestamp: '2026-12-01T00:00:00Z',
      },
    });
    const res = await commentService.getComments('t-1', 2);
    expect(mockedApi.get).toHaveBeenCalledWith('/comments/task/t-1', { params: { page: 2, pageSize: 20 } });
    expect(res.total).toBe(1);
    expect(res.limit).toBe(20); // pageSize→limit归一
    expect(res.comments[0].user?.name).toBe('zhang'); // username→name
    expect(res.comments[0].mentions?.[0].name).toBe('li'); // mentionedUser.username→name
    expect(res.comments[0].replies?.[0].user?.name).toBe('li'); // 递归归一
  });

  it('should_post_to_comments_root_with_taskId_in_body', async () => {
    mockedApi.post.mockResolvedValueOnce({
      data: { success: true, statusCode: 201, message: 'Success', data: backendComment, timestamp: '2026-12-01T00:00:00Z' },
    });
    await commentService.createComment('t-1', { content: 'hello' });
    expect(mockedApi.post).toHaveBeenCalledWith('/comments', { taskId: 't-1', content: 'hello' });
  });

  it('should_keep_put_delete_routes_unchanged', async () => {
    mockedApi.put.mockResolvedValueOnce({
      data: { success: true, statusCode: 200, message: 'Success', data: backendComment, timestamp: '2026-12-01T00:00:00Z' },
    });
    await commentService.updateComment('c-1', { content: 'x' });
    expect(mockedApi.put).toHaveBeenCalledWith('/comments/c-1', { content: 'x' });
    mockedApi.delete.mockResolvedValueOnce({});
    await commentService.deleteComment('c-1');
    expect(mockedApi.delete).toHaveBeenCalledWith('/comments/c-1');
  });

  it('should_map_author_six_field_projection_to_user_display_fields_AC8', async () => {
    // AC-8/BUG-2026-12-12-01接线测试（QA 10:42 FAIL防再发）：toUserSummary六字段
    // (id/username/displayName/avatarUrl/role/isActive)经真实mapComment后，
    // Comment.user必须携带displayName/username——渲染层displayName||username||'未知用户'才有数据可读
    const sixFieldAuthor = {
      id: 'u-9',
      username: 'carol',
      displayName: '卡罗尔',
      avatarUrl: 'https://cdn/a.png',
      role: 'user',
      isActive: true,
    };
    mockedApi.get.mockResolvedValueOnce({
      data: {
        success: true,
        statusCode: 200,
        message: 'Success',
        data: {
          total: 1,
          page: 1,
          pageSize: 20,
          comments: [{ ...backendComment, author: sixFieldAuthor }],
        },
        timestamp: '2026-12-12T04:00:00Z',
      },
    });
    const res = await commentService.getComments('t-1');
    const user = res.comments[0].user!;
    expect(user.displayName).toBe('卡罗尔');
    expect(user.username).toBe('carol');
    expect(user.avatar).toBe('https://cdn/a.png'); // avatarUrl源修正后可达
  });

  it('should_degrade_author_to_username_when_displayName_empty_G4mock', async () => {
    // G4空串场景（QA降级UT口径）：displayName=''→渲染层||链降级username，不渲染空白/未知用户
    mockedApi.get.mockResolvedValueOnce({
      data: {
        success: true,
        statusCode: 200,
        message: 'Success',
        data: {
          total: 1,
          page: 1,
          pageSize: 20,
          comments: [
            { ...backendComment, author: { id: 'u-9', username: 'carol', displayName: '' } },
          ],
        },
        timestamp: '2026-12-12T04:00:00Z',
      },
    });
    const res = await commentService.getComments('t-1');
    const user = res.comments[0].user!;
    expect(user.displayName).toBe(''); // mapper如实透传空串（不吞）
    expect(user.username).toBe('carol'); // 渲染层||链降级锚
  });

  it('should_tolerate_missing_relations_gracefully', async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: { total: 0, page: 1, comments: [{ id: 'c-9', taskId: 't-1', content: 'bare' }] },
    });
    const res = await commentService.getComments('t-1');
    expect(res.comments[0].user).toBeUndefined();
    expect(res.comments[0].mentions).toEqual([]);
    expect(res.comments[0].replies).toEqual([]);
  });
});
