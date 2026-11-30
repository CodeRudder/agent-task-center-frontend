/**
 * V5 Token管理页测试（designer v1.1 AC覆盖）
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { deriveTokenState, TokenStatus } from '@/types/agent';
import OneTimeTokenModal from '@/components/TokenManagement/OneTimeTokenModal';
import GenerateTokenModal from '@/components/TokenManagement/GenerateTokenModal';
import RevokeConfirmDialog from '@/components/TokenManagement/RevokeConfirmDialog';
import type { Agent } from '@/services/agent.service';

// ============ deriveTokenState（前端判定规则§5） ============
describe('deriveTokenState', () => {
  it('should_return_NONE_when_no_tokenKeyId', () => {
    expect(deriveTokenState(null, null)).toBe(TokenStatus.NONE);
    expect(deriveTokenState(undefined, undefined)).toBe(TokenStatus.NONE);
  });

  it('should_return_ACTIVE_when_permanent', () => {
    // expires_at=null = 永久
    expect(deriveTokenState('k_1', null)).toBe(TokenStatus.ACTIVE);
  });

  it('should_return_ACTIVE_when_not_expired', () => {
    const future = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    expect(deriveTokenState('k_1', future)).toBe(TokenStatus.ACTIVE);
  });

  it('should_return_EXPIRED_when_past_expiry', () => {
    expect(deriveTokenState('k_1', '2020-01-01T00:00:00Z')).toBe(TokenStatus.EXPIRED);
  });
});

// ============ OneTimeTokenModal（T2-AC1/2/3，Architect硬性要求） ============
const renderGenerateModal = async (
  props: Partial<Parameters<typeof GenerateTokenModal>[0]> = {},
) => {
  const onGenerate = vi.fn();
  const onCancel = vi.fn();
  const utils = render(
    <GenerateTokenModal open agents={[buildAgent()]} onCancel={onCancel} onGenerate={onGenerate} {...props} />,
  );
  // destroyOnHidden下Modal内容延迟挂载，等待form就绪
  await waitFor(() => {
    expect(document.body.querySelector('form')).toBeTruthy();
  });
  return { ...utils, onGenerate, onCancel };
};

const renderTokenModal = (props: Partial<Parameters<typeof OneTimeTokenModal>[0]> = {}) => {
  const onClose = vi.fn();
  render(
    <OneTimeTokenModal
      open
      token={{ token: 'at_k1_secretvalue', keyId: 'k1', expiresAt: null }}
      agentName="dev1"
      onClose={onClose}
      {...props}
    />,
  );
  return { onClose };
};

describe('OneTimeTokenModal', () => {
  it('should_render_plaintext_once_with_mandatory_warnings', () => {
    renderTokenModal();
    expect(screen.getByDisplayValue('at_k1_secretvalue')).toBeInTheDocument();
    expect(screen.getByText(/关闭后无法再次查看/)).toBeInTheDocument(); // T2-AC2原文
    expect(screen.getByText(/仅存SHA-256哈希/)).toBeInTheDocument();
    expect(screen.getByText(/所属: dev1/)).toBeInTheDocument();
    expect(screen.getByText(/永久有效/)).toBeInTheDocument(); // expiresAt=null
  });

  it('should_show_expiry_date_when_token_has_expiry', () => {
    renderTokenModal({
      token: { token: 'at_k2_s', keyId: 'k2', expiresAt: '2030-01-01T00:00:00Z' },
    });
    expect(screen.getByText(/2030\/1\/1/)).toBeInTheDocument();
  });

  it('should_copy_to_clipboard_and_show_copied_state', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderTokenModal();
    fireEvent.click(screen.getByRole('button', { name: /复制/ }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('at_k1_secretvalue'); // T2-AC1
      expect(screen.getByText(/已复制/)).toBeInTheDocument();
    });
  });

  it('should_close_only_via_safe_save_button', () => {
    const { onClose } = renderTokenModal();
    fireEvent.click(screen.getByRole('button', { name: '我已安全保存' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should_require_confirmation_on_esc_attempt_then_close', async () => {
    const { onClose } = renderTokenModal();
    // ESC触发onCancel → 防误关二次确认（T2-AC2），不再直接关闭
    fireEvent.keyDown(document.body, { key: 'Escape', keyCode: 27, which: 27 });
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByText(/确认已保存？/)).toBeInTheDocument();
    });

    // 再看看 → 保持明文可见
    fireEvent.click(screen.getByRole('button', { name: '再看看' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('at_k1_secretvalue')).toBeInTheDocument();

    // 确认关闭 → onClose
    fireEvent.keyDown(document.body, { key: 'Escape', keyCode: 27, which: 27 });
    fireEvent.click(screen.getByRole('button', { name: '确认关闭' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should_not_write_token_to_localStorage_or_sessionStorage', async () => {
    const lsSpy = vi.spyOn(Storage.prototype, 'setItem');
    renderTokenModal();
    fireEvent.click(screen.getByRole('button', { name: '我已安全保存' }));
    await waitFor(() => expect(lsSpy).not.toHaveBeenCalled()); // T2-AC3
    lsSpy.mockRestore();
  });
});

// ============ GenerateTokenModal（T2-AC4轮换 + T4-AC1默认永久） ============
const buildAgent = (overrides: Partial<Agent> = {}): Agent =>
  ({
    id: 'uuid-a',
    name: 'dev1',
    type: 'DEVELOPER',
    status: 'ONLINE',
    capabilities: [],
    maxConcurrentTasks: 3,
    currentTaskCount: 0,
    lastHeartbeatAt: '2026-11-30T00:00:00Z',
    createdAt: '2026-11-30T00:00:00Z',
    ...overrides,
  }) as Agent;

describe('GenerateTokenModal', () => {
  it('should_default_expiry_to_permanent', async () => {
    await renderGenerateModal();
    const permanent = screen.getByRole('radio', { name: /永久/ }) as HTMLInputElement;
    expect(permanent.checked).toBe(true); // T4-AC1
  });

  it('should_pass_undefined_expiryDays_for_permanent_on_generate', async () => {
    const { onGenerate } = await renderGenerateModal({ initialAgentId: 'uuid-a' });
    fireEvent.click(screen.getByRole('button', { name: /生\s*成/ }));
    await waitFor(() => {
      expect(onGenerate).toHaveBeenCalledWith('uuid-a', undefined, '');
    });
  });

  it('should_map_expiry_days_and_pass_body_for_limited_expiry', async () => {
    const { onGenerate } = await renderGenerateModal({ initialAgentId: 'uuid-a' });
    fireEvent.click(screen.getByRole('radio', { name: /30天/ }));
    fireEvent.click(screen.getByRole('button', { name: /生\s*成/ }));
    await waitFor(() => {
      expect(onGenerate).toHaveBeenCalledWith('uuid-a', 30, '');
    });
  });

  it('should_require_rotation_confirm_when_agent_already_has_token', async () => {
    const { onGenerate } = await renderGenerateModal({
      agents: [buildAgent({ id: 'uuid-b', name: 'qa1', tokenKeyId: 'k_existing' })],
      initialAgentId: 'uuid-b',
    });
    fireEvent.click(screen.getByRole('button', { name: /生\s*成/ }));
    // T2-AC4：先二次确认，不直接生成
    expect(onGenerate).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByText(/旧Token立即失效/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '确认生成' }));
    await waitFor(() => {
      expect(onGenerate).toHaveBeenCalledWith('uuid-b', undefined, '');
    });
  });

  it('should_generate_directly_when_agent_has_no_token', async () => {
    const { onGenerate } = await renderGenerateModal({ initialAgentId: 'uuid-a' });
    fireEvent.click(screen.getByRole('button', { name: /生\s*成/ }));
    await waitFor(() => {
      expect(onGenerate).toHaveBeenCalledTimes(1);
    });
  });
});

// ============ RevokeConfirmDialog（T3-AC2原文文案） ============
describe('RevokeConfirmDialog', () => {
  it('should_show_exact_revoke_warning_copy', () => {
    render(
      <RevokeConfirmDialog
        open
        agentName="dev1"
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText(/立即失去API访问能力/)).toBeInTheDocument();
    expect(screen.getByText(/API调用立即401/)).toBeInTheDocument();
    expect(screen.getByText(/所属: dev1/)).toBeInTheDocument();
  });

  it('should_call_onConfirm_and_onCancel', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <RevokeConfirmDialog
        open
        agentName="dev1"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '确认撤销' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /取\s*消/ }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
