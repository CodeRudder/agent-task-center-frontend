import api from './api';
import { unwrapEnvelope } from '@/types/api';

export interface Comment {
  id: string;
  taskId: string;
  userId: string;
  content: string;
  mentions?: Mention[];
  replies?: Comment[];
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string;
    username?: string; // AC-8/API-12：toUserSummary六字段投影含username（作者||链降级锚）
    displayName?: string; // issue#3：BE User实体字段为displayName（无name），作者显示名优先读此字段
    avatar?: string;
  };
}

export interface Mention {
  id: string;
  name: string;
}

export interface CreateCommentDTO {
  content: string;
  mentions?: string[];
}

export interface UpdateCommentDTO {
  content: string;
}

export interface CommentListResponse {
  comments: Comment[];
  total: number;
  page: number;
  limit: number;
}

// ---- V5.7后端响应归一（origin/main权威契约）：author关系→user、username→name、pageSize→limit ----
type RawComment = Record<string, unknown>;

const asRecord = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

const asArray = (v: unknown): RawComment[] =>
  (Array.isArray(v) ? (v as RawComment[]) : []);

const mapComment = (raw: RawComment): Comment => ({
  id: String(raw.id ?? ''),
  taskId: String(raw.taskId ?? ''),
  userId: String(raw.authorId ?? asRecord(raw.author).id ?? ''),
  content: String(raw.content ?? ''),
  mentions: asArray(raw.mentions).map((m) => ({
    id: String(m.id ?? ''),
    name: String(asRecord(m.mentionedUser).username ?? ''),
  })),
  replies: asArray(raw.replies).map(mapComment),
  createdAt: String(raw.createdAt ?? ''),
  updatedAt: String(raw.updatedAt ?? ''),
  user: raw.author
    ? {
        id: String(asRecord(raw.author).id ?? ''),
        name: String(asRecord(raw.author).username ?? asRecord(raw.author).name ?? '未知用户'),
        // AC-8/BUG-2026-12-12-01（QA 10:42 FAIL修复）：透传toUserSummary六字段投影中的
        // displayName/username——缺此接线则渲染层displayName||username恒undefined→作者恒「未知用户」
        username: asRecord(raw.author).username as string | undefined,
        displayName: asRecord(raw.author).displayName as string | undefined,
        // BE实体字段=avatarUrl（col avatar_url），avatar为兼容旧契约兜底
        avatar: (asRecord(raw.author).avatarUrl ?? asRecord(raw.author).avatar) as string | undefined,
      }
    : undefined,
});

export const commentService = {
  // 获取任务评论列表（V5.7：GET /comments/task/:taskId，page/limit分页——线格式pageSize→limit归一）
  getComments: async (taskId: string, page = 1, limit = 20): Promise<CommentListResponse> => {
    const response = await api.get(`/comments/task/${taskId}`, {
      params: { page, pageSize: limit },
    });
    // 全局envelope单层（comments controller无手工内包装）——漏解包则raw.comments恒undefined
    const raw =
      unwrapEnvelope<{ comments?: Record<string, unknown>[]; total?: number; page?: number; pageSize?: number }>(
        response.data,
      ) ?? {};
    return {
      comments: (raw.comments ?? []).map(mapComment),
      total: raw.total ?? 0,
      page: raw.page ?? page,
      limit: raw.pageSize ?? limit, // BE线pageSize→FE归一limit（V5.7词表,零行为注记）
    };
  },

  // 创建评论（V5.7：POST /comments，taskId入body）
  createComment: async (taskId: string, data: CreateCommentDTO): Promise<Comment> => {
    const response = await api.post('/comments', { taskId, ...data });
    return mapComment(unwrapEnvelope(response.data));
  },

  // 更新评论
  updateComment: async (commentId: string, data: UpdateCommentDTO): Promise<Comment> => {
    const response = await api.put(`/comments/${commentId}`, data);
    return mapComment(unwrapEnvelope(response.data));
  },

  // 删除评论
  deleteComment: async (commentId: string): Promise<void> => {
    await api.delete(`/comments/${commentId}`);
  },


};
