/**
 * type→图标/语义色矩阵 (designer稿§3.1唯一实现点)
 */
import React from 'react';
import { Avatar } from 'antd';
import {
  UserAddOutlined,
  SendOutlined,
  FileAddOutlined,
  EditOutlined,
  CheckCircleOutlined,
  CommentOutlined,
  MessageOutlined,
  RobotOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { NotificationType } from '@/types';

interface TypeMeta {
  icon: React.ReactNode;
  color: string;
  label: string;
}

const TYPE_MATRIX: Record<NotificationType, TypeMeta> = {
  task_assigned: { icon: <UserAddOutlined />, color: '#3B82F6', label: '指派给我' },
  comment_mention: { icon: <SendOutlined />, color: '#3B82F6', label: '@提及' },
  task_created: { icon: <FileAddOutlined />, color: '#6B7280', label: '新任务' },
  task_updated: { icon: <EditOutlined />, color: '#F59E0B', label: '任务变更' },
  task_completed: { icon: <CheckCircleOutlined />, color: '#10B981', label: '任务完成' },
  comment_added: { icon: <CommentOutlined />, color: '#6B7280', label: '新评论' },
  comment_reply: { icon: <MessageOutlined />, color: '#6B7280', label: '回复' },
  agent_message: { icon: <RobotOutlined />, color: '#8B5CF6', label: 'Agent消息' },
  system_message: { icon: <SettingOutlined />, color: '#9CA3AF', label: '系统通知' },
};

/** 矩阵唯一取数点; 未知type兜底system_message样式 */
export function getTypeMeta(type: NotificationType | string): TypeMeta {
  return TYPE_MATRIX[type as NotificationType] ?? TYPE_MATRIX.system_message;
}

const NotificationTypeIcon: React.FC<{ type: NotificationType | string; size?: number }> = ({ type, size = 36 }) => {
  const meta = getTypeMeta(type);
  return (
    <span title={meta.label}>
      <Avatar
        size={size}
        style={{ backgroundColor: `${meta.color}1A`, color: meta.color, flexShrink: 0 }}
        icon={meta.icon}
      />
    </span>
  );
};

export default NotificationTypeIcon;
