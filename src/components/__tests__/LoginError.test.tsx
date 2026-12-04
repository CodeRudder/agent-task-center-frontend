/**
 * LoginError 组件测试
 * v1.0.10 BUG-01死调用摘除后：错误态渲染不依赖attempt数据源（死端点已摘除）
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
import LoginError from '@/components/LoginError';

describe('LoginError (v1.0.10 BUG-01死调用摘除后)', () => {
  it('should_render_generic_invalid_credentials_when_no_attempt_data', () => {
    render(<LoginError type="invalid_credentials" />);
    expect(screen.getByText('❌ 用户名或密码错误')).toBeInTheDocument();
    expect(screen.getByText('请检查用户名和密码后重试')).toBeInTheDocument();
    // 不再渲染"剩余尝试次数"文案（数据源已死）
    expect(screen.queryByText(/次尝试机会/)).not.toBeInTheDocument();
  });

  it('should_render_generic_locked_when_no_attempt_data', () => {
    render(<LoginError type="account_locked" onForgotPassword={() => {}} />);
    expect(screen.getByText('🔒 账户已暂时锁定')).toBeInTheDocument();
    // 不再渲染锁定倒计时（数据源已死）
    expect(screen.queryByText(/锁定时间：剩余/)).not.toBeInTheDocument();
  });

  it('should_render_unknown_fallback_for_unknown_type', () => {
    render(<LoginError type="unknown" />);
    expect(screen.getByText('❌ 登录失败')).toBeInTheDocument();
  });

  it('should_fire_onRetry_callback', () => {
    const onRetry = vi.fn();
    render(<LoginError type="invalid_credentials" onRetry={onRetry} />);
    fireEvent.click(screen.getByText('重试'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
