/**
 * P-1 chunk加载失败兜底（designer裁决V1硬要求）：lazy import reject（发版后旧hash
 * 失效等）→显示刷新引导，禁止白屏。探针只盖成功路径，此边界盖失败路径。
 */
import React from 'react';
import { Button } from 'antd';

interface State { failed: boolean }

class ChunkErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          data-testid="chunk-error"
          role="alert"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 64 }}
        >
          <div style={{ fontSize: 16, color: '#595959' }}>页面资源已更新，请刷新后重试</div>
          <Button type="primary" onClick={() => window.location.reload()} data-testid="chunk-error-reload">
            刷新
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ChunkErrorBoundary;
