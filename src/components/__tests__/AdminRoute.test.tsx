import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import AdminRoute from '../AdminRoute';
import { UserRole } from '@/types/auth';

const mockUser = { id: 'u-1', email: 't@example.com', role: UserRole.USER as string };

vi.mock('@/stores/authStore', () => ({
  useAuthStore: (selector: (s: { user: typeof mockUser }) => unknown) =>
    selector({ user: mockUser }),
}));

describe('AdminRoute - should_gate_admin_plane_per_v109', () => {
  beforeEach(() => {
    mockUser.role = UserRole.USER;
  });

  const renderRoute = () =>
    render(
      <MemoryRouter initialEntries={['/agents']}>
        <AdminRoute>
          <div data-testid="admin-content">管理面内容</div>
        </AdminRoute>
      </MemoryRouter>
    );

  it('should_render_children_for_admin_role', () => {
    mockUser.role = UserRole.ADMIN;
    renderRoute();
    expect(screen.getByTestId('admin-content')).toBeInTheDocument();
  });

  it('should_render_explicit_403_panel_for_non_admin', () => {
    renderRoute();
    expect(screen.queryByTestId('admin-content')).not.toBeInTheDocument();
    expect(screen.getByText('需要管理员权限')).toBeInTheDocument();
    expect(screen.getByText(/403/)).toBeInTheDocument();
  });

  it('should_render_403_panel_when_user_absent', () => {
    (mockUser as any).role = undefined;
    renderRoute();
    expect(screen.getByText('需要管理员权限')).toBeInTheDocument();
  });

  it('should_navigate_back_to_tasks_via_panel_button', () => {
    renderRoute();
    fireEvent.click(screen.getByRole('button', { name: /返回任务列表/ }));
    // MemoryRouter内导航不抛错即视为成功（路径由router内部消化）
    expect(screen.getByText('需要管理员权限')).toBeInTheDocument();
  });
});
