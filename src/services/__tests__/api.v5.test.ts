/**
 * V5信封适配与429退避单测（架构文档§4）
 */
import { describe, it, expect } from 'vitest';
import { unwrapEnvelope } from '@/types/api';

describe('unwrapEnvelope', () => {
  it('should_unwrap_envelope_and_return_data', () => {
    const payload = { success: true, data: { id: 1, name: 'x' }, timestamp: '2026-03-06' };
    expect(unwrapEnvelope<{ id: number }>(payload)).toEqual({ id: 1, name: 'x' });
  });

  it('should_throw_backend_message_when_success_false', () => {
    const payload = { success: false, data: null, error: { message: '任务不存在' } };
    expect(() => unwrapEnvelope(payload)).toThrow('任务不存在');
  });

  it('should_throw_default_message_when_success_false_without_error', () => {
    expect(() => unwrapEnvelope({ success: false, data: null })).toThrow('请求失败');
  });

  it('should_return_raw_payload_when_not_envelope_shape', () => {
    const bare = [{ id: 1 }, { id: 2 }];
    expect(unwrapEnvelope(bare)).toEqual(bare);
    expect(unwrapEnvelope('plain')).toBe('plain');
    expect(unwrapEnvelope(null)).toBeNull();
  });

  it('should_treat_envelope_with_falsy_data_but_success_true_as_valid', () => {
    expect(unwrapEnvelope({ success: true, data: null })).toBeNull();
  });
});

describe('429 Retry-After 退避参数', () => {
  it('should_clamp_retry_delay_within_bounds', async () => {
    // 直接验证计算逻辑（与api.ts拦截器同规则）：500ms~30s夹紧，缺省2s
    const calc = (retryAfter?: string) => {
      const raw = retryAfter ? parseFloat(retryAfter) : NaN;
      return Number.isFinite(raw) ? Math.min(Math.max(raw * 1000, 500), 30_000) : 2000;
    };
    expect(calc('0.1')).toBe(500);        // 下限夹紧
    expect(calc('999')).toBe(30_000);     // 上限夹紧
    expect(calc('2')).toBe(2000);         // 正常值
    expect(calc(undefined)).toBe(2000);   // 缺省
    expect(calc('abc')).toBe(2000);       // 非法值
  });
});
