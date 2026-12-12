/**
 * 主应用组件
 */
import React, { Suspense } from 'react';
import RouteSkeleton from '@/components/RouteSkeleton';
import ChunkErrorBoundary from '@/components/ChunkErrorBoundary';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import AdminRoute from '@/components/AdminRoute';
import LoginPage from '@/pages/LoginPage';
// P-1路由级代码分割（docs/ops/f3f4-dead-code-inventory.md）：业务页lazy拆chunk，
// 登录页保留同步导入保首屏；Layout为壳组件不拆
const Dashboard = React.lazy(() => import('@/pages/Dashboard'));
const TokenManagementPage = React.lazy(() => import('@/pages/TokenManagement'));
const TaskListPage = React.lazy(() => import('@/pages/TaskListPage'));
const TaskDetailPage = React.lazy(() => import('@/pages/TaskDetail'));
const TaskTemplates = React.lazy(() => import('@/pages/TaskTemplates'));
const UserManagementPage = React.lazy(() => import('@/pages/user/UserManagementPage'));
const AgentLoadSummary = React.lazy(() => import('@/pages/AgentLoadSummary'));
const NotificationsPage = React.lazy(() => import('@/pages/Notifications'));
const NotificationPreferencesPage = React.lazy(() => import('@/pages/Settings'));
import ToastContainer from '@/components/Toast';
import Layout from '@/components/Layout';

// 受保护的路由组件
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, getCurrentUser } = useAuthStore();
  const hasToken = !!localStorage.getItem('accessToken');
  const [isChecking, setIsChecking] = React.useState(true);


  React.useEffect(() => {
    // 如果localStorage有accessToken但isAuthenticated为false，自动获取用户信息
    if (hasToken && !isAuthenticated) {
      getCurrentUser()
        .then(() => {
          setIsChecking(false);
        })
        .catch((error) => {
          console.error('🔍 ProtectedRoute - Failed to fetch user info:', error);
          // 获取用户信息失败，清除localStorage
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          setIsChecking(false);
        });
    } else {
      setIsChecking(false);
    }
  }, [hasToken, isAuthenticated, getCurrentUser]);

  // 如果isAuthenticated为true但没有accessToken，说明状态不一致，需要清除状态
  if (isAuthenticated && !hasToken) {
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      error: null,
    });
    return <Navigate to="/login" replace />;
  }

  // 正在检查认证状态
  if (isChecking) {
    return <div>Loading...</div>;
  }

  if (!isAuthenticated || !hasToken) {
    return <Navigate to="/login" replace />;
  }

  return <Layout>{children}</Layout>;
};

// 公共路由组件
const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  const hasToken = !!localStorage.getItem('accessToken');


  // 如果isAuthenticated为true但没有accessToken，说明状态不一致，需要清除状态
  if (isAuthenticated && !hasToken) {
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      error: null,
    });
    return <>{children}</>;
  }

  if (isAuthenticated && hasToken) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

function App() {

  return (
    <BrowserRouter>
      <ToastContainer
        toasts={[]}
        onRemove={() => {}}
      />

      <ChunkErrorBoundary>
    <Suspense fallback={<RouteSkeleton />}>
    <Routes>
        {/* 公共路由 */}
        <Route
          path="/login"
          element={
            <PublicRoute>
              <LoginPage />
            </PublicRoute>
          }
        />

        {/* 受保护的路由 */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/tokens"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <TokenManagementPage />
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        {/* 任务管理路由 */}
        <Route
          path="/tasks"
          element={
            <ProtectedRoute>
              <TaskListPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/tasks/:id"
          element={
            <ProtectedRoute>
              <TaskDetailPage />
            </ProtectedRoute>
          }
        />

        {/* 任务模板路由 */}
        <Route
          path="/templates"
          element={
            <ProtectedRoute>
              <TaskTemplates />
            </ProtectedRoute>
          }
        />

                {/* 通知中心 (个人数据, 全角色) */}
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />

        {/* 通知偏好设置 (v1.0.15; 全角色, JWT鉴权) */}
        <Route
          path="/settings/notifications"
          element={
            <ProtectedRoute>
              <NotificationPreferencesPage />
            </ProtectedRoute>
          }
        />

        {/* Agent管理路由 */}
        <Route
          path="/agents"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AgentLoadSummary />
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        {/* 用户管理路由 - V5.6 P0用户管理RBAC权限系统 */}
        <Route
          path="/users"
          element={
            <ProtectedRoute>
              <UserManagementPage />
            </ProtectedRoute>
          }
        />

        {/* 默认重定向 */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
    </ChunkErrorBoundary>
    </BrowserRouter>
  );
}

export default App;
