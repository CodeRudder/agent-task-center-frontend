import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Login from '../index';
import { authService } from '../../../services/auth.service';

// 部分mock react-router-dom：仅替换 useNavigate，保留 BrowserRouter/Link 等
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockNavigate = vi.fn();

vi.mock('../../../services/auth.service', () => ({
  authService: {
    login: vi.fn(() =>
      Promise.resolve({
        accessToken: 'test-token',
        user: { id: 1, email: 'test@example.com', name: 'Test User', role: 'admin' },
      }),
    ),
  },
}));

const mockAuthLogin = vi.fn();
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: vi.fn(() => ({ login: mockAuthLogin })),
}));

const renderLogin = () =>
  render(
    <BrowserRouter>
      <Login />
    </BrowserRouter>,
  );

const fillValidCredentials = () => {
  fireEvent.change(screen.getByLabelText('邮箱'), {
    target: { value: 'test@example.com' },
  });
  fireEvent.change(screen.getByLabelText(/密码/i), {
    target: { value: '123456' },
  });
};

beforeEach(() => {
  // 仅清除调用记录，保留 factory 中设定的默认实现
  vi.clearAllMocks();
  localStorage.clear();
});

describe('Login Component - Rendering', () => {
  it('should_render_login_form_correctly', () => {
    renderLogin();

    expect(screen.getByText('Agent任务管理系统')).toBeInTheDocument();
    expect(screen.getByLabelText('邮箱')).toBeInTheDocument();
    expect(screen.getByLabelText(/密码/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /登\s*录/ })).toBeInTheDocument();
    expect(screen.getByText(/记住邮箱/i)).toBeInTheDocument();
    expect(screen.getByText(/立即注册/i)).toBeInTheDocument();
  });

  it('should_restore_remembered_email_on_mount', () => {
    localStorage.setItem('rememberedEmail', 'saved@example.com');
    renderLogin();

    expect(screen.getByLabelText('邮箱')).toHaveValue('saved@example.com');
  });
});

describe('Login Component - Form Submission', () => {
  it('should_prevent_native_page_reload_and_submit_via_onFinish_when_onSubmit_prop_removed', async () => {
    // 热修复 a5adef9 移除了 antd Form 上无效的 onSubmit prop，
    // 阻止原生页面刷新的行为由 rc-field-form 内部 preventDefault 保证
    const { container } = renderLogin();
    fillValidCredentials();

    const form = container.querySelector('form');
    expect(form).toBeInTheDocument();

    const submitEvent = new Event('submit', { bubbles: true, cancelable: true });
    const preventDefaultSpy = vi.spyOn(submitEvent, 'preventDefault');
    fireEvent(form!, submitEvent);

    expect(preventDefaultSpy).toHaveBeenCalled();
    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: '123456',
      });
    });
  });

  it('should_call_authStore_login_and_navigate_to_dashboard_on_valid_submission', async () => {
    renderLogin();
    fillValidCredentials();
    fireEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: '123456',
      });
    });
    await waitFor(() => {
      expect(mockAuthLogin).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1, email: 'test@example.com' }),
        'test-token',
      );
    });
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard');
    });
  });

  it('should_show_backend_error_message_when_login_fails', async () => {
    vi.mocked(authService.login).mockRejectedValueOnce({
      response: { data: { message: '邮箱或密码错误' } },
    });
    renderLogin();
    fillValidCredentials();
    fireEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    await waitFor(() => {
      expect(screen.getByText(/邮箱或密码错误/)).toBeInTheDocument();
    });
    expect(mockNavigate).not.toHaveBeenCalledWith('/dashboard');
  });

  it('should_save_email_to_localStorage_when_remember_me_checked', async () => {
    renderLogin();
    fireEvent.change(screen.getByLabelText('邮箱'), {
      target: { value: 'saved@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/密码/i), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    await waitFor(() => {
      expect(localStorage.getItem('rememberedEmail')).toBe('saved@example.com');
    });
  });
});

describe('Login Component - Field Validation', () => {
  it('should_validate_required_email_field', async () => {
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    await waitFor(() => {
      expect(screen.getByText(/请输入邮箱地址/)).toBeInTheDocument();
    });
  });

  it('should_validate_required_password_field', async () => {
    renderLogin();
    fireEvent.change(screen.getByLabelText('邮箱'), {
      target: { value: 'test@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    await waitFor(() => {
      expect(screen.getByText(/请输入密码/)).toBeInTheDocument();
    });
  });

  it('should_validate_minimum_password_length', async () => {
    renderLogin();
    fireEvent.change(screen.getByLabelText('邮箱'), {
      target: { value: 'test@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/密码/i), {
      target: { value: '123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    await waitFor(() => {
      expect(screen.getByText(/密码至少6位/)).toBeInTheDocument();
    });
  });
});

describe('Login - Hotfix a5adef9 Regression Guards', () => {
  const fs = require('fs');
  const path = require('path');

  it('should_not_use_invalid_onSubmit_prop_on_ant_design_Form', () => {
    // antd Form 不支持 onSubmit prop（导致 tsc -b 构建失败），
    // 表单提交统一走 onFinish，防止回归
    const content = fs.readFileSync(path.join(__dirname, '..', 'index.tsx'), 'utf-8');
    expect(content).not.toMatch(/onSubmit\s*=/);
    expect(content).toMatch(/onFinish=\{onFinish\}/);
  });

  it('should_exclude_test_files_from_tsc_build_in_tsconfig_app', () => {
    // tsc -b 误编译测试文件会阻塞生产构建（a5adef9 修复项）
    // tsconfig 含注释（JSONC），直接断言原始文本
    const content = fs.readFileSync(
      path.join(__dirname, '..', '..', '..', '..', 'tsconfig.app.json'),
      'utf-8',
    );
    // 兼容不同exclude写法，只要排除规则覆盖 __tests__ 即可
    expect(content).toMatch(/"exclude"\s*:\s*\[[^\]]*__tests__[^\]]*\]/);
  });

  it('should_use_POST_method_for_login_api', () => {
    const content = fs.readFileSync(
      path.join(__dirname, '..', '..', '..', 'services', 'auth.service.ts'),
      'utf-8',
    );
    expect(content).toMatch(/api\.post.*auth\/login/);
    expect(content).not.toMatch(/api\.get.*auth\/login/);
  });
});
