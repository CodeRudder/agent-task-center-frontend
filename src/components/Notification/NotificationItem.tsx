/**
 * 单条通知项 (designer稿§3.3/§3.4-2/3/4)
 * 未读: 4px primary色条+标题加粗; 已读: 整体置灰
 * 点击整行: 未读→乐观已读(角标-1) + relatedTaskId深链(relatedCommentId追加锚点)
 */
import React from 'react';
import { Button, Popconfirm, Tooltip } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { Notification } from '@/types';
import NotificationTypeIcon from './NotificationTypeIcon';
import RelativeTimeText from './RelativeTimeText';

export interface NotificationItemProps {
  notification: Notification;
  onMarkRead: (id: string) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
}

const NotificationItem: React.FC<NotificationItemProps> = ({ notification, onMarkRead, onDelete }) => {
  const navigate = useNavigate();
  const { id, type, title, content, relatedTaskId, relatedCommentId, isRead, createdAt } = notification;

  const handleClick = async () => {
    if (!isRead) {
      try {
        await onMarkRead(id);
      } catch {
        // 乐观失败已由store回滚; 错误Toast由调用方错误通道处理, 跳转不因此阻断
      }
    }
    if (relatedTaskId) {
      navigate(relatedCommentId ? `/tasks/${relatedTaskId}#comment-${relatedCommentId}` : `/tasks/${relatedTaskId}`);
    }
  };

  const handleDelete = () => onDelete(id);

  return (
    <div
      role="button"
      tabIndex={0}
      data-testid={`notification-item-${id}`}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter') handleClick();
      }}
      style={{
        display: 'flex',
        gap: 12,
        padding: '12px 16px 12px 12px',
        borderBottom: '1px solid #F3F4F6',
        borderLeft: isRead ? '4px solid transparent' : '4px solid #3B82F6',
        background: isRead ? '#FAFAFA' : '#fff',
        opacity: isRead ? 0.55 : 1,
        cursor: 'pointer',
        alignItems: 'flex-start',
      }}
      title={content ?? undefined}
    >
      <NotificationTypeIcon type={type} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
          <span
            style={{
              fontWeight: isRead ? 400 : 600,
              color: '#1F2937',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              flex: 1,
            }}
          >
            {title}
          </span>
          <RelativeTimeText iso={createdAt} />
        </div>
        {content && (
          <div
            style={{
              color: '#6B7280',
              fontSize: 13,
              marginTop: 2,
              overflow: 'hidden',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
            }}
          >
            {content}
          </div>
        )}
      </div>
      <Popconfirm title="删除后将从通知列表移除，不可恢复" onConfirm={handleDelete} okButtonProps={{ danger: true }}>
        <Tooltip title="删除">
          <Button
            type="text"
            size="small"
            icon={<DeleteOutlined />}
            onClick={(e) => e.stopPropagation()}
            aria-label={`删除通知${title}`}
            style={{ opacity: 0, transition: 'opacity .15s', flexShrink: 0 }}
            className="notification-item-delete"
            data-testid={`notification-delete-${id}`}
          />
        </Tooltip>
      </Popconfirm>
    </div>
  );
};

export default NotificationItem;
