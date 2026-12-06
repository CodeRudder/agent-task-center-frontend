/**
 * /notifications 全页 (designer稿§2/§3.4-4/5): 状态Tab + 类型Select + 分页器 + 批量操作(复选+确认)
 */
import React, { useEffect, useState } from 'react';
import { Tabs, Select, Button, Checkbox, Popconfirm, Table, Tooltip, message } from 'antd';
import { CheckOutlined, DeleteOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { Notification, NotificationStatus, NotificationType } from '@/types';
import { useNotificationStore } from '@/stores/notification.store';
import { getTypeMeta } from '@/components/Notification/NotificationTypeIcon';
import RelativeTimeText from '@/components/Notification/RelativeTimeText';
import NotificationTypeIcon from '@/components/Notification/NotificationTypeIcon';

const TYPE_OPTIONS: { value: NotificationType; label: string }[] = [
  { value: 'task_assigned', label: '指派给我' },
  { value: 'comment_mention', label: '@提及' },
  { value: 'task_created', label: '新任务' },
  { value: 'task_updated', label: '任务变更' },
  { value: 'task_completed', label: '任务完成' },
  { value: 'comment_added', label: '新评论' },
  { value: 'comment_reply', label: '回复' },
  { value: 'agent_message', label: 'Agent消息' },
  { value: 'system_message', label: '系统通知' },
];

const NotificationsPage: React.FC = () => {
  const {
    items, total, page, pageSize, status, type, loading, error, unreadCount,
    loadList, loadUnreadCount, setStatus, setType, setPage,
    markRead, markReadBatch, readAll, remove, removeBatch,
  } = useNotificationStore();
  const [selected, setSelected] = useState<React.Key[]>([]);
  const [msg, contextHolder] = message.useMessage();

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, type, page]);

  const reloadUnread = () => loadUnreadCount();

  const rowSelection = {
    selectedRowKeys: selected,
    onChange: (keys: React.Key[]) => setSelected(keys),
  };

  const handleMarkReadBatch = async () => {
    try {
      const count = await markReadBatch(selected as string[]);
      msg.success(`已读${count}条`);
      setSelected([]);
      reloadUnread();
    } catch {
      msg.error('批量已读失败');
    }
  };

  const handleRemoveBatch = async () => {
    try {
      const count = await removeBatch(selected as string[]);
      // v1.0.13幂等回显(设计稿§3.1): count<选中数=部分条目已被删(幂等命中) → 提示列表已刷新
      if (count < selected.length) {
        msg.success(`已删除${count}条，列表已刷新`);
      } else {
        msg.success(`已删除${count}条`);
      }
      setSelected([]);
      reloadUnread();
    } catch {
      msg.error('批量删除失败');
    }
  };

  const handleReadAll = async () => {
    try {
      const count = await readAll();
      msg.success(`已全部读完（${count}条）`);
      reloadUnread();
    } catch {
      msg.error('操作失败');
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markRead(id);
      reloadUnread();
    } catch {
      msg.error('标记已读失败');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await remove(id);
      msg.success('已删除');
      reloadUnread();
    } catch {
      msg.error('删除失败');
    }
  };

  const columns: ColumnsType<Notification> = [
    {
      title: '通知',
      dataIndex: 'title',
      render: (_, record: Notification) => {
        const meta = getTypeMeta(record.type);
        return (
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', opacity: record.isRead ? 0.55 : 1 }}>
            <NotificationTypeIcon type={record.type} size={28} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: record.isRead ? 400 : 600 }}>
                <span style={{ color: meta.color, fontSize: 12, marginRight: 6 }}>[{meta.label}]</span>
                {record.title}
              </div>
              {record.content && (
                <div style={{ color: '#6B7280', fontSize: 12, marginTop: 2 }} title={record.content}>
                  {record.content.length > 60 ? `${record.content.slice(0, 60)}…` : record.content}
                </div>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: '时间',
      dataIndex: 'createdAt',
      width: 100,
      render: (iso: string) => <RelativeTimeText iso={iso} />,
    },
    {
      title: '操作',
      width: 90,
      render: (_, record: Notification) => (
        <span>
          {!record.isRead && (
            <Tooltip title="标记已读">
              <Button type="text" size="small" icon={<CheckOutlined />} onClick={() => handleMarkRead(record.id)} />
            </Tooltip>
          )}
          <Popconfirm title="删除后将从通知列表移除，不可恢复" onConfirm={() => handleDelete(record.id)} okButtonProps={{ danger: true }}>
            <Tooltip title="删除">
              <Button type="text" size="small" icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </span>
      ),
    },
  ];

  return (
    <div style={{ padding: 24, maxWidth: 960, margin: '0 auto' }} data-testid="notifications-page">
      {contextHolder}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>通知中心</h2>
        <Button icon={<CheckOutlined />} onClick={handleReadAll} disabled={unreadCount === 0}>
          全部已读
        </Button>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 12, alignItems: 'center' }}>
        <Tabs
          activeKey={status}
          onChange={(k) => setStatus(k as NotificationStatus)}
          items={[
            { key: 'all', label: '全部' },
            { key: 'unread', label: `未读${unreadCount > 0 ? `(${unreadCount})` : ''}` },
            { key: 'read', label: '已读' },
          ]}
          style={{ flex: 1, marginBottom: 0 }}
          size="small"
        />
        <Select
          allowClear
          placeholder="全部类型"
          style={{ minWidth: 140 }}
          value={type}
          onChange={(v) => setType(v)}
          options={TYPE_OPTIONS}
        />
        {selected.length > 0 && (
          <>
            <Popconfirm title={`将${selected.length}条标记为已读？`} onConfirm={handleMarkReadBatch}>
              <Button icon={<CheckOutlined />} data-testid="batch-mark-read">批量已读</Button>
            </Popconfirm>
            <Popconfirm title="删除后将从通知列表移除，不可恢复" onConfirm={handleRemoveBatch} okButtonProps={{ danger: true }}>
              <Button danger icon={<DeleteOutlined />} data-testid="batch-delete">批量删除</Button>
            </Popconfirm>
          </>
        )}
      </div>

      {error && (
        <div style={{ padding: '8px 12px', background: '#FEF2F2', borderRadius: 8, color: '#B91C1C', marginBottom: 12 }}>
          {error}
          <Button type="link" size="small" onClick={() => loadList()}>重试</Button>
        </div>
      )}

      <Table
        rowKey="id"
        columns={columns}
        dataSource={items}
        loading={loading && items.length === 0}
        rowSelection={rowSelection}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: false,
          onChange: (p) => setPage(p),
        }}
        locale={{ emptyText: '🔔 暂无通知，保持专注' }}
        size="small"
      />
    </div>
  );
};

export default NotificationsPage;
