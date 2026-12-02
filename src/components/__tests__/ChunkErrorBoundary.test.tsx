/**
 * P-1失败路径测试（PM指令）：chunk加载失败→ErrorBoundary兜底渲染+刷新按钮，弥补探针只盖成功路径
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ChunkErrorBoundary from '../ChunkErrorBoundary';
import RouteSkeleton from '../RouteSkeleton';

const Boom: React.FC = () => {
  throw new Error('Failed to fetch dynamically imported module: stale hash');
};

describe('ChunkErrorBoundary', () => {
  it('should_render_refresh_fallback_when_child_chunk_load_rejects', () => {
    render(
      <ChunkErrorBoundary>
        <Boom />
      </ChunkErrorBoundary>,
    );
    expect(screen.getByTestId('chunk-error')).toBeInTheDocument();
    expect(screen.getByText('页面资源已更新，请刷新后重试')).toBeInTheDocument();
    expect(screen.getByTestId('chunk-error-reload')).toBeInTheDocument();
  });

  it('should_call_window_reload_when_refresh_clicked', () => {
    const reloadSpy = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, reload: reloadSpy }, writable: true });
    render(
      <ChunkErrorBoundary>
        <Boom />
      </ChunkErrorBoundary>,
    );
    fireEvent.click(screen.getByTestId('chunk-error-reload'));
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('should_render_children_when_no_error', () => {
    render(
      <ChunkErrorBoundary>
        <div>正常内容</div>
      </ChunkErrorBoundary>,
    );
    expect(screen.getByText('正常内容')).toBeInTheDocument();
    expect(screen.queryByTestId('chunk-error')).not.toBeInTheDocument();
  });
});

describe('RouteSkeleton', () => {
  it('should_render_three_skeleton_bars_instead_of_plain_text', () => {
    render(<RouteSkeleton />);
    expect(screen.getByTestId('route-skeleton')).toBeInTheDocument();
    // designer V1：3条占位条（灰底圆角），非纯文字
    const bars = screen.getByTestId('route-skeleton').querySelectorAll('div[style]');
    expect(bars.length).toBeGreaterThanOrEqual(3);
  });
});
