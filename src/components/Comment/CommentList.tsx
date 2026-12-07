import React, { useState, useEffect } from 'react';
import { List, Avatar, Input, Button, message, Spin, Empty, Popconfirm, Pagination, Select } from 'antd';
import { UserOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons';
import { useCommentStore } from '../../stores/comment.store';
import { Comment } from '../../services/comment.service';
import { UserService } from '../../services/userService';
import type { UserListItem } from '../../types/user';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

export interface CommentListProps {
  taskId: string;
}

/**
 * 评论内容长度上限=500（09:30评审会第6项落锤：评论500上限，PRD口径为准）。
 * 单一事实源：前端TextArea maxLength/校验守卫/测试断言均引用此常量。
 * 注：后端comment.dto.ts现为@MaxLength(2000)——PRD收敛后由dev1随v1.0.8对齐，
 * 前端500严于后端2000，用户无功能损失（超500前端即拦，不产生400）。
 */
export const COMMENT_CONTENT_MAX = 500;

/** 分页大小：与comment.service.getComments默认limit=20严格一致（§V5.7 page/pageSize契约） */
export const COMMENT_PAGE_SIZE = 20;

/**
 * @提及渲染（V5.0文本语法版，评审会pre-converged）。
 * 实现红线（architect 12-01）：严禁 regex→span→innerHTML 注入路径——
 * 会破坏 dangerouslySetInnerHTML=0 的 US-004 安全不变量。
 * 正确做法：split 成 文本段/提及段 数组，JSX map 渲染 span（纯插值）。
 */
export const renderContentWithMentions = (content: string): React.ReactNode => {
  // 捕获组分割：提及段以@开头，后接中英文/数字/下划线/连字符
  const segments = content.split(/(@[A-Za-z0-9_\u4e00-\u9fa5-]+)/g);
  return segments.map((seg, i) =>
    seg.startsWith('@') && seg.length > 1 ? (
      <span
        key={i}
        data-mention={seg}
        style={{ color: '#1677ff', fontWeight: 500 }}
      >
        {seg}
      </span>
    ) : (
      <React.Fragment key={i}>{seg}</React.Fragment>
    ),
  );
};

const CommentList: React.FC<CommentListProps> = ({ taskId }) => {
  // U6固化（设计冻结v1.5）：Enter发送/Shift+Enter换行；中文输入法组合期不触发（isComposing守卫）
  const handleEnterSubmit = (onSubmit: () => void) => {
    return (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey && !(e.nativeEvent as any).isComposing) {
        e.preventDefault();
        onSubmit();
      }
    };
  };
  const {
    comments,
    loading,
    error,
    total,
    fetchComments,
    createComment,
    updateComment,
    deleteComment,
  } = useCommentStore();

  const [newComment, setNewComment] = useState('');
  // v1.0.14 P1-recipient（domain-normalization §2b-1配对）：mention选择器数据源=users域username
  // 选项=users清单（显示名name+username值），提交载荷mentions=[username,...]；
  // 400 UNKNOWN_MENTION由既有D2 Toast路径承接（serverMsg直读后端error.message，不崩溃）
  const [mentionUsernames, setMentionUsernames] = useState<string[]>([]);
  const [mentionCandidates, setMentionCandidates] = useState<UserListItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  // 防重复提交本地锁（边界AC③）：全局loading是异步set，双击窗口期内拦不住
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // M分页控件（评审会冻结项pre-built）：服务端分页，store.fetchComments按页替换
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetchComments(taskId, page);
  }, [taskId, page, fetchComments]);

  // v1.0.14：mention候选=users域清单（@Controller('users') GET /），选项值=username
  useEffect(() => {
    let cancelled = false;
    UserService.getUsers({ page: 1, pageSize: 100 })
      .then((res) => {
        if (!cancelled) setMentionCandidates(res.users ?? []);
      })
      .catch(() => {
        // 候选拉取失败不阻塞评论主功能，mention选择器空选项兜底
        if (!cancelled) setMentionCandidates([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreate = async () => {
    const content = newComment.trim();
    // 边界AC①：空评论双路径拦截（保留原行为）
    if (!content) {
      message.warning('请输入评论内容');
      return;
    }
    // 边界AC②：超长拦截（与后端@MaxLength同口径）
    if (content.length > COMMENT_CONTENT_MAX) {
      message.error(`评论内容最多${COMMENT_CONTENT_MAX}个字符`);
      return;
    }
    // 边界AC③：防重复提交本地锁
    if (submitting) return;
    setSubmitting(true);
    try {
      await createComment(taskId, {
        content,
        ...(mentionUsernames.length > 0 ? { mentions: mentionUsernames } : {}),
      });
      // 边界AC④：失败内容保留——仅成功清空输入
      setNewComment('');
      setMentionUsernames([]);
      message.success('评论成功');
    } catch (err) {
      // D2口径：Toast直读后端error.message（details兜底），非泛文案
      const serverMsg = (err as any)?.response?.data?.error?.message
        ?? (err as any)?.response?.data?.message;
      message.error(serverMsg || '评论失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (commentId: string) => {
    const content = editContent.trim();
    if (!content) {
      message.warning('请输入评论内容');
      return;
    }
    if (content.length > COMMENT_CONTENT_MAX) {
      message.error(`评论内容最多${COMMENT_CONTENT_MAX}个字符`);
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      await updateComment(commentId, { content });
      setEditingId(null);
      setEditContent('');
      message.success('更新成功');
    } catch (err) {
      const serverMsg = (err as any)?.response?.data?.error?.message
        ?? (err as any)?.response?.data?.message;
      message.error(serverMsg || '更新失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (deletingId) return; // 防重复删除本地锁
    setDeletingId(commentId);
    try {
      await deleteComment(commentId);
      message.success('删除成功');
      // 当前页删空且非第一页→回退一页重取，避免空页死路
      if (comments.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        fetchComments(taskId, page);
      }
    } catch (err) {
      message.error('删除失败');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && comments.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '40px 0' }}>
        <Spin />
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ textAlign: 'center', padding: '40px 0', color: '#ff4d4f' }}>
        {error}
      </div>
    );
  }

  return (
    <div style={{ marginTop: 16 }}>
      <h3>评论 ({total})</h3>

      {/* 新评论输入框 */}
      <div style={{ marginBottom: 16 }}>
        {/* v1.0.14 P1-recipient：mention选择器（users域，值=username，配对BE单一解析点+400 UNKNOWN_MENTION） */}
        <Select
          mode="multiple"
          allowClear
          value={mentionUsernames}
          onChange={(v) => setMentionUsernames(v)}
          placeholder="@提及用户（可选，多选）"
          style={{ width: '100%', marginBottom: 8 }}
          options={mentionCandidates
            .filter((u) => !!u.username)
            .map((u) => ({
              label: `${u.name}（@${u.username}）`,
              value: u.username as string,
            }))}
          notFoundContent="无可提及用户"
          data-testid="mention-selector"
        />
        <Input.TextArea
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          onKeyDown={handleEnterSubmit(handleCreate)}
          placeholder="写下你的评论...（Enter发送 / Shift+Enter换行，支持 @提及）"
          autoSize={{ minRows: 2, maxRows: 8 }}
          maxLength={COMMENT_CONTENT_MAX}
          showCount={{ formatter: ({ count }) => `${count}/${COMMENT_CONTENT_MAX}` }}
          style={{ marginBottom: 8 }}
        />
        <Button
          type="primary"
          onClick={handleCreate}
          loading={submitting}
          disabled={submitting}
        >
          发表评论
        </Button>
      </div>

      {/* 评论列表 */}
      {comments.length === 0 ? (
        <Empty description="暂无评论" />
      ) : (
        <List
          dataSource={comments}
          renderItem={(comment: Comment) => (
            <List.Item
              key={comment.id}
              id={`comment-${comment.id}`}
              actions={[
                <Button
                  type="link"
                  icon={<EditOutlined />}
                  onClick={() => {
                    setEditingId(comment.id);
                    setEditContent(comment.content);
                  }}
                >
                  编辑
                </Button>,
                <Popconfirm
                  title="确定删除这条评论吗？"
                  onConfirm={() => handleDelete(comment.id)}
                  okText="确定"
                  cancelText="取消"
                >
                  <Button
                    type="link"
                    danger
                    icon={<DeleteOutlined />}
                    loading={deletingId === comment.id}
                  >
                    删除
                  </Button>
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                avatar={
                  <Avatar
                    src={comment.user?.avatar}
                    icon={<UserOutlined />}
                  />
                }
                title={
                  <div>
                    <span style={{ fontWeight: 'bold' }}>
                      {comment.user?.name || '未知用户'}
                    </span>
                    <span style={{ marginLeft: 8, color: '#999', fontSize: 12 }}>
                      {dayjs(comment.createdAt).fromNow()}
                    </span>
                  </div>
                }
                description={
                  editingId === comment.id ? (
                    <div>
                      <Input.TextArea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        onKeyDown={handleEnterSubmit(() => handleUpdate(comment.id))}
                        autoSize={{ minRows: 2, maxRows: 8 }}
                        maxLength={COMMENT_CONTENT_MAX}
                        showCount={{ formatter: ({ count }) => `${count}/${COMMENT_CONTENT_MAX}` }}
                        style={{ marginBottom: 8 }}
                      />
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => handleUpdate(comment.id)}
                        loading={submitting}
                        disabled={submitting}
                        style={{ marginRight: 8 }}
                      >
                        保存
                      </Button>
                      <Button
                        size="small"
                        onClick={() => {
                          setEditingId(null);
                          setEditContent('');
                        }}
                      >
                        取消
                      </Button>
                    </div>
                  ) : (
                    <div style={{ whiteSpace: 'pre-wrap' }}>
                      {renderContentWithMentions(comment.content)}
                    </div>
                  )
                }
              />
            </List.Item>
          )}
        />
      )}
      <Pagination
        style={{ marginTop: 16, textAlign: 'right' }}
        current={page}
        pageSize={COMMENT_PAGE_SIZE}
        total={total}
        onChange={(p) => setPage(p)}
        hideOnSinglePage
        showTotal={(t) => `共 ${t} 条`}
      />
    </div>
  );
};

export { CommentList };
export default CommentList;
