/**
 * 管理员路由守卫（v1.0.9，BUG-V108-01守卫面FE半边）
 * - admin：放行子路由
 * - 非admin：渲染显式403面板（PM裁决"403显式提示"），不重定向不闪烁（避V108-04类路由弹回面）
 * - 上游ProtectedRoute已处理未登录跳转，此处只做角色维度的显式拒绝
 */
import React from 'react';
import { Result, Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { UserRole } from '@/types/auth';

interface AdminRouteProps {
  children: React.ReactNode;
}

export const AdminRoute: React.FC<AdminRouteProps> = ({ children }) => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === UserRole.ADMIN;

  if (!isAdmin) {
    return (
      <Result
        status="403"
        title="需要管理员权限"
        subTitle="此页面仅管理员可见（403）。如需访问请联系管理员，或返回任务列表继续工作。"
        extra={
          <Button type="primary" onClick={() => navigate('/tasks')}>
            返回任务列表
          </Button>
        }
      />
    );
  }
  return <>{children}</>;
};

export default AdminRoute;
