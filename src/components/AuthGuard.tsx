import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

// 路由守卫组件：未登录→/login并携带redirect回跳参数（V5登录规格1.4）
const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const token = localStorage.getItem('accessToken');
  const location = useLocation();

  if (!token) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  return <>{children}</>;
};

export default AuthGuard;
