/**
 * V5.6 Tab2角色 / Tab3权限 / Tab4角色权限映射（只读，规格§3-§5）
 */
import React, { useMemo, useState } from 'react';
import { Alert, Button, Input, Modal, Select, Space, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Role, Permission } from '@/types/user';

const ACTION_TAG: Record<string, string> = {
  GET: 'success',
  POST: 'processing',
  PATCH: 'warning',
  PUT: 'warning',
  DELETE: 'error',
};

// ---------- Tab2 角色 ----------
export const RoleTable: React.FC<{ roles: Role[]; permissions: Permission[]; loading?: boolean }> = ({
  roles,
  permissions,
  loading,
}) => {
  const [viewing, setViewing] = useState<Role | null>(null);

  // 角色的权限数：按权限资源/操作聚合（后端roles端点无权限关联时的前端聚合兜底）
  const permCountOf = (role: Role): number => {
    const code = String((role as unknown as Record<string, unknown>).code ?? role.name ?? '');
    if (!code) return 0;
    return permissions.filter((p) => String((p as unknown as Record<string, unknown>).resource ?? '').includes(code)).length;
  };

  const columns: ColumnsType<Role> = [
    {
      title: '名称',
      dataIndex: 'name',
      render: (_, r) => {
        const code = String((r as unknown as Record<string, unknown>).code ?? r.name);
        const color = code === 'admin' ? 'red' : code === 'project_manager' ? 'blue' : 'default';
        return <Tag color={color}>{String(r.name ?? code)}</Tag>;
      },
    },
    { title: '描述', dataIndex: 'description', render: (v?: string) => v || '—' },
    {
      title: (
        <Tooltip title="后端roles端点暂无权限关联，此数为前端启发式聚合（名称匹配），非权威数据">
          权限数*
        </Tooltip>
      ),
      key: 'permCount',
      render: (_, r) => permCountOf(r) || '—',
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, r) => (
        <Button type="link" size="small" onClick={() => setViewing(r)}>
          查看权限
        </Button>
      ),
    },
  ];

  return (
    <>
      <Table rowKey="id" size="middle" columns={columns} dataSource={roles} loading={loading} pagination={false} />
      <Modal
        open={viewing !== null}
        title={`角色权限 — ${viewing?.name ?? ''}`}
        footer={null}
        destroyOnHidden
        onCancel={() => setViewing(null)}
      >
        <div>
          <Typography.Text type="warning" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
            非权威数据：角色-权限映射端点未上线，以下为前端名称启发式聚合
          </Typography.Text>
          {permissions.map((p) => (
            <Tag key={p.id}>{String(p.name ?? p.id)}</Tag>
          ))}
          {permissions.length === 0 && '暂无权限数据'}
        </div>
      </Modal>
    </>
  );
};

// ---------- Tab3 权限（资源rowSpan合并单元格，规格§4） ----------
export const PermissionTable: React.FC<{
  permissions: Permission[];
  loading?: boolean;
}> = ({ permissions, loading }) => {
  const [keyword, setKeyword] = useState('');
  const [resource, setResource] = useState<string | undefined>();

  const resources = useMemo(
    () => Array.from(new Set(permissions.map((p) => String((p as unknown as Record<string, unknown>).resource ?? '')))).filter(Boolean),
    [permissions],
  );

  const filtered = permissions.filter(
    (p) =>
      (!resource || String((p as unknown as Record<string, unknown>).resource ?? '') === resource) &&
      (!keyword || String(p.name ?? '').toLowerCase().includes(keyword.toLowerCase())),
  );

  // 资源列rowSpan计算：同资源首行span=该资源行数
  const rowSpans = useMemo(() => {
    const counts = new Map<string, number>();
    filtered.forEach((p) => {
      const key = String((p as unknown as Record<string, unknown>).resource ?? '');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    const seen = new Set<string>();
    return filtered.map((p) => {
      const key = String((p as unknown as Record<string, unknown>).resource ?? '');
      if (seen.has(key)) return 0;
      seen.add(key);
      return counts.get(key) ?? 1;
    });
  }, [filtered]);

  const columns: ColumnsType<Permission> = [
    {
      title: '资源',
      key: 'resource',
      onCell: (_, idx) => ({ rowSpan: rowSpans[idx ?? 0] }),
      render: (_, r) => String((r as unknown as Record<string, unknown>).resource ?? ''),
    },
    {
      title: '操作类型',
      key: 'action',
      render: (_, r) => {
        const action = String((r as unknown as Record<string, unknown>).action ?? r.name ?? '');
        return <Tag color={ACTION_TAG[action.toUpperCase()] ?? 'default'}>{action}</Tag>;
      },
    },
    { title: '名称', dataIndex: 'name' },
    { title: '描述', dataIndex: 'description', render: (v?: string) => v || '—' },
  ];

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <Input
          allowClear
          placeholder="搜索权限"
          style={{ width: 200 }}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <Select
          allowClear
          placeholder="资源"
          style={{ width: 160 }}
          value={resource}
          onChange={(v) => setResource(v)}
          options={resources.map((r) => ({ value: r, label: r }))}
        />
      </Space>
      <Table rowKey="id" size="middle" columns={columns} dataSource={filtered} loading={loading} pagination={false} />
    </div>
  );
};

// ---------- Tab4 角色权限映射（expandable Tag流，规格§5） ----------
export const RolePermissionMatrix: React.FC<{
  roles: Role[];
  permissions: Permission[];
  loading?: boolean;
}> = ({ roles, permissions, loading }) => {
  const columns: ColumnsType<Role> = [
    { title: '角色', dataIndex: 'name', render: (v) => <Tag color="blue">{String(v)}</Tag> },
    { title: '描述', dataIndex: 'description', render: (v?: string) => v || '—' },
  ];

  return (
    <div>
      <Alert
        type="info"
        showIcon
        message="映射编辑待后端支持"
        style={{ marginBottom: 12 }}
      />
      <Table
        rowKey="id"
        size="middle"
        columns={columns}
        dataSource={roles}
        loading={loading}
        pagination={false}
        expandable={{
          expandedRowRender: (r) => {
            const code = String((r as unknown as Record<string, unknown>).code ?? r.name ?? '');
            const tags = permissions.filter((p) =>
              String(p.name ?? '').toLowerCase().includes(code.split('_')[0] ?? ''),
            );
            return (
              <div>
                {tags.length > 0
                  ? tags.map((p) => <Tag key={p.id}>{String(p.name)}</Tag>)
                  : '暂无权限关联（后端映射端点未上线，以下为名称启发式匹配）'}
              </div>
            );
          },
        }}
      />
    </div>
  );
};
