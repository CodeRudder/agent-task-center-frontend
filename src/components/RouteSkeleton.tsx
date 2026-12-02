/**
 * P-1路由级代码分割加载占位（designer裁决V1：skeleton占位条，禁止纯文字）
 * 3条灰底圆角条+pulse动画，全局复用（裁决：team-docs/design/v5/p1-route-fallback-ruling.md）
 */
import React from 'react';

const bar = (width: string): React.CSSProperties => ({
  height: 16,
  width,
  borderRadius: 8,
  background: '#e5e7eb',
  marginBottom: 12,
  animation: 'routeSkeletonPulse 1.4s ease-in-out infinite',
});

const RouteSkeleton: React.FC = () => (
  <div data-testid="route-skeleton" style={{ padding: 24 }} role="status" aria-label="加载中">
    <style>{`@keyframes routeSkeletonPulse { 0%,100%{opacity:1} 50%{opacity:.45} }`}</style>
    <div style={bar('33%')} />
    <div style={bar('66%')} />
    <div style={{ ...bar('50%'), marginBottom: 0 }} />
  </div>
);

export default RouteSkeleton;
