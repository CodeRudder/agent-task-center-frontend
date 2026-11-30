/**
 * V5.6 用户管理页antd重写（designer V5.6-user-management-antd-spec）
 * 4-Tab只读+用户Tab筛选分页；写操作端点过门前disabled+Tooltip（零死链接）
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Tabs, Typography } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { UserService, userManagementService } from '@/services/userService';
import type { UserRow } from '@/services/userService';
import type { Role, Permission } from '@/types/user';
import { UserTable, UserDetailDrawer } from './components/UserTable';
import { RoleTable, PermissionTable, RolePermissionMatrix } from './components/RolePermissionTabs';

const PAGE_SIZE = 20;

const UserManagementPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  // Tab状态保留在URL（admin直达）与组件态
  const [activeTab, setActiveTab] = useState('users');

  // 用户Tab状态
  const [users, setUsers] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [filters, setFilters] = useState<{ role?: string; status?: string; search?: string }>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<UserRow | null>(null);

  // 角色/权限Tab
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);

  const loadUsers = useCallback(
    async (q: { role?: string; status?: string; search?: string }, p: number, ps: number) => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await userManagementService.getUsersPaged({ ...q, page: p, pageSize: ps });
        // 后端分页在途兜底：无分页参数语义时前端slice（规格§0降级注记）
        const serverPaged = typeof data.total === 'number' && data.users.length <= ps;
        const sliced = serverPaged ? data.users : data.users.slice((p - 1) * ps, p * ps);
        setUsers(sliced);
        setTotal(serverPaged ? data.total : data.users.length);
      } catch (error) {
        const status = (error as { response?: { status?: number } }).response?.status;
        setLoadError(status === 403 ? '仅管理员可访问用户管理' : '加载失败，请稍后重试');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    loadUsers(filters, page, pageSize);
    // 角色/权限一次性加载（只读Tab数据源）
    UserService.getRoles()
      .then(setRoles)
      .catch(() => setRoles([]));
    UserService.getPermissions()
      .then(setPermissions)
      .catch(() => setPermissions([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilters = (next: { role?: string; status?: string; search?: string }) => {
    setFilters(next);
    setPage(1); // 筛选变化重置页码（规格§2）
    loadUsers(next, 1, pageSize);
  };

  const handlePageChange = (p: number, ps: number) => {
    setPage(p);
    setPageSize(ps);
    loadUsers(filters, p, ps);
  };

  const tabs = useMemo(
    () => [
      {
        key: 'users',
        label: '用户管理',
        children: loadError ? (
          <Alert
            type={loadError.includes('管理员') ? 'warning' : 'error'}
            showIcon
            message={loadError}
          />
        ) : (
          <UserTable
            users={users}
            total={total}
            page={page}
            pageSize={pageSize}
            loading={loading}
            filters={filters}
            onFiltersChange={handleFilters}
            onPageChange={handlePageChange}
            onRowClick={setSelected}
          />
        ),
      },
      {
        key: 'roles',
        label: '角色',
        children: <RoleTable roles={roles} permissions={permissions} loading={loading && roles.length === 0} />,
      },
      {
        key: 'permissions',
        label: '权限',
        children: <PermissionTable permissions={permissions} loading={loading && permissions.length === 0} />,
      },
      {
        key: 'matrix',
        label: '角色权限映射',
        children: <RolePermissionMatrix roles={roles} permissions={permissions} />,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users, total, page, pageSize, loading, filters, loadError, roles, permissions],
  );

  return (
    <div style={{ padding: 24 }} data-testid="user-management-page">
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        用户管理
      </Typography.Title>
      <Tabs activeKey={searchParams.get('tab') ?? activeTab} items={tabs} onChange={setActiveTab} />
      <UserDetailDrawer open={selected !== null} user={selected} onClose={() => setSelected(null)} />
    </div>
  );
};

export default UserManagementPage;
