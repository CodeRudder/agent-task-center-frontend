/**
 * V5.6 用户管理Tab1核心表格（designer V5.6-user-management-antd-spec §2）
 * 筛选逐字对齐UserQueryDto（role/status/search/page/pageSize）；写操作端点过门前disabled+Tooltip
 */
import React, { useRef, useState } from 'react';
import { message as antdMessage } from 'antd';
import { Avatar, Button, Drawer, Input, Popconfirm, Select, Space, Table, Tag, Tooltip } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type { UserRow } from '@/services/userService';
import { relativeTime, maskFeishuId, applyFilter } from './userDisplay';
import { userManagementService } from '@/services/userService';

const ROLE_TAG: Record<string, { color: string; text: string }> = {
  admin: { color: 'red', text: 'admin' },
  project_manager: { color: 'blue', text: 'project_manager' },
  user: { color: 'default', text: 'user' },
};


/** 用户详情抽屉（V5.6全字段分组只读，规格§2） */
export const UserDetailDrawer: React.FC<{
  open: boolean;
  user: UserRow | null;
  onClose: () => void;
}> = ({ open, user, onClose }) => {
  if (!user) return null;
  const group = (title: string, rows: [string, React.ReactNode][]) => (
    <div style={{ marginBottom: 16 }} data-testid="drawer-group">
      <div style={{ fontWeight: 600, marginBottom: 8, color: '#666' }}>{title}</div>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'flex', marginBottom: 4 }}>
          <span style={{ width: 110, color: '#999' }}>{k}</span>
          <span>{v || '—'}</span>
        </div>
      ))}
    </div>
  );
  return (
    <Drawer open={open} onClose={onClose} title={`用户详情 — ${user.displayName}`} width={480}>
      {group('基本信息', [
        ['username', <code key="u">{user.username}</code>],
        ['email', user.email],
        ['displayName', user.displayName],
        ['phone', user.phone],
      ])}
      {group('组织', [
        ['department', user.department],
        ['position', user.position],
      ])}
      {group('其他', [
        ['bio', user.bio],
        ['preferences', user.preferences ? <code key="p">{JSON.stringify(user.preferences)}</code> : null],
        ['feishuOpenId', maskFeishuId(user.feishuOpenId)],
      ])}
      {group('统计', [
        ['最后登录', user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString('zh-CN') : '—（未登录）'],
        ['登录次数', user.loginCount ?? 0],
      ])}
    </Drawer>
  );
};

interface UserTableProps {
  users: UserRow[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  filters: { role?: string; status?: string; search?: string };
  onFiltersChange: (next: { role?: string; status?: string; search?: string }) => void;
  onPageChange: (page: number, pageSize: number) => void;
  onRowClick: (user: UserRow) => void;
  /** 后端user模块过门激活开关：false=disabled+Tooltip（gated），true=Popconfirm+loading */
  writeOpsEnabled?: boolean;
}

export const UserTable: React.FC<UserTableProps> = ({
  users,
  total,
  page,
  pageSize,
  loading,
  filters,
  onFiltersChange,
  onPageChange,
  onRowClick,
  writeOpsEnabled = false, // 后端user模块过门激活开关（Designer激活清单）
}) => {
  const [searchDraft, setSearchDraft] = useState(filters.search ?? '');
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const debounceRef = useRef<number>();

  // 禁用/启用（激活清单①：loading+error处理）
  const handleStatusChange = async (record: UserRow) => {
    const next = record.status === 'active' ? 'disabled' : 'active';
    setStatusUpdatingId(record.id);
    try {
      await userManagementService.updateUserStatusV56(record.id, next);
      antdMessage.success(`已${next === 'active' ? '启用' : '禁用'} ${record.displayName}`);
    } catch {
      antdMessage.error('状态变更失败，请稍后重试（以后端确认为准）');
    } finally {
      setStatusUpdatingId(null);
    }
  };

  // 搜索防抖300ms（规格§2）
  const handleSearch = (value: string) => {
    setSearchDraft(value);
    window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      onFiltersChange(applyFilter(filters, 'search', value || undefined));
    }, 300);
  };

  const columns: ColumnsType<UserRow> = [
    {
      title: '用户',
      dataIndex: 'displayName',
      render: (_, record) => (
        <Space>
          <Avatar size={32} src={record.avatarUrl}>
            {(record.displayName || record.username)[0]?.toUpperCase()}
          </Avatar>
          <div>
            <div>{record.displayName}</div>
            <code style={{ fontSize: 12, color: '#999' }}>{record.username}</code>
          </div>
        </Space>
      ),
    },
    { title: '邮箱', dataIndex: 'email', ellipsis: true },
    {
      title: '角色',
      dataIndex: 'role',
      render: (role: string) => {
        const cfg = ROLE_TAG[role] ?? { color: 'default', text: role };
        return <Tag color={cfg.color}>{cfg.text}</Tag>;
      },
    },
    { title: '部门', dataIndex: 'department', render: (v: string) => v || '—' },
    {
      title: '状态',
      dataIndex: 'status',
      render: (status: string) =>
        status === 'active' ? <Tag color="success">活跃</Tag> : <Tag color="default">已禁用</Tag>,
    },
    {
      title: '最后登录',
      dataIndex: 'lastLoginAt',
      render: (v: string) => relativeTime(v),
    },
    { title: '登录次数', dataIndex: 'loginCount', render: (v?: number) => v ?? 0 },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => {
        const label = record.status === 'active' ? '禁用' : '启用';
        // gated：disabled+Tooltip占位，无Popconfirm包裹（激活清单②：死代码不进线）
        if (!writeOpsEnabled) {
          return (
            <Tooltip title="等V5.6后端过门">
              <Button type="link" size="small" disabled>
                {label}
              </Button>
            </Tooltip>
          );
        }
        return (
          <Popconfirm
            title="该用户将立即失去访问能力"
            okText="确认"
            cancelText="取消"
            onConfirm={() => handleStatusChange(record)}
          >
            <Button type="link" size="small" loading={statusUpdatingId === record.id}>
              {label}
            </Button>
          </Popconfirm>
        );
      },
    },
  ];

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <Select
          allowClear
          placeholder="角色"
          style={{ width: 160 }}
          value={filters.role}
          onChange={(v) => onFiltersChange(applyFilter(filters, 'role', v))}
          options={[
            { value: 'admin', label: 'admin' },
            { value: 'project_manager', label: 'project_manager' },
            { value: 'user', label: 'user' },
          ]}
        />
        <Select
          allowClear
          placeholder="状态"
          style={{ width: 120 }}
          value={filters.status}
          onChange={(v) => onFiltersChange(applyFilter(filters, 'status', v))}
          options={[
            { value: 'active', label: '活跃' },
            { value: 'disabled', label: '已禁用' },
          ]}
        />
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="搜索用户名/邮箱"
          style={{ width: 220 }}
          value={searchDraft}
          onChange={(e) => handleSearch(e.target.value)}
        />
        <Tooltip title="等V5.6后端过门">
          <Button type="primary" icon={<PlusOutlined />} disabled>
            创建用户
          </Button>
        </Tooltip>
      </Space>

      <Table
        rowKey="id"
        size="middle"
        columns={columns}
        dataSource={users}
        loading={loading}
        onRow={(record) => ({
          onClick: () => onRowClick(record),
          style: record.status === 'disabled' ? { opacity: 0.5 } : undefined,
        })}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50, 100],
          showTotal: (t: number) => `共 ${t} 条`,
          onChange: onPageChange,
        }}
      />
    </div>
  );
};

export default UserTable;
