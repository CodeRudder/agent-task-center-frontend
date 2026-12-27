/**
 * FE#9-P3-05 QA锚4（稿§四.4·矩阵v-r2.1）：匿名访问→login重定向（既有ProtectedRoute守卫·回归钉）
 * 行为本体=src/App.tsx ProtectedRoute（无accessToken→<Navigate to="/login" replace>），
 * 属路由级守卫非TaskDetail页内职责；本文件按实施令锚4口径补断言留证（行为已在码，零新增逻辑）。
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import App from '@/App';

describe('App - 匿名访问任务详情→login重定向（ProtectedRoute既有守卫回归）', () => {
  beforeEach(() => {
    localStorage.clear(); // 匿名=无accessToken
  });

  afterEach(() => {
    window.history.pushState({}, '', '/');
  });

  it('should_redirect_anonymous_visitor_to_login_when_opening_task_detail', async () => {
    // 无token直开详情深链：isChecking→Navigate /login→LoginPage渲染
    window.history.pushState({}, '', '/tasks/uuid-1');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/登录以管理您的Agent和任务/)).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText('admin@example.com')).toBeInTheDocument();
    // 守卫拦截后任务详情内容不可达（无token不渲染业务页）
    expect(screen.queryByTestId('task-detail-skeleton')).not.toBeInTheDocument();
  });
});
