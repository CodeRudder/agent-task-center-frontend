import { describe, it, expect } from 'vitest';
import { isValidUuid } from '../uuid';

describe('isValidUuid - should_gate_assigneeId_payload_per_E2', () => {
  it('should_accept_standard_uuid_v4', () => {
    expect(isValidUuid('f8cf8ee6-8877-4497-b3a4-ea25aa277e47')).toBe(true);
  });
  it('should_accept_uuid_any_version_nibble', () => {
    expect(isValidUuid('A1B2C3D4-E5F6-1904-8ABC-DEF012345678')).toBe(true); // 大写+非常规版本位仍为合法形态
  });
  it('should_reject_legacy_jwt_sub_payload', () => {
    expect(isValidUuid('auth0|123456789')).toBe(false);
    expect(isValidUuid('1234567890')).toBe(false);
  });
  it('should_reject_empty_and_non_string', () => {
    expect(isValidUuid('')).toBe(false);
    expect(isValidUuid(null)).toBe(false);
    expect(isValidUuid(undefined)).toBe(false);
    expect(isValidUuid(123)).toBe(false);
  });
  it('should_reject_almost_uuid_shapes', () => {
    expect(isValidUuid('f8cf8ee6-8877-4497-b3a4-ea25aa277e4')).toBe(false);   // 31位
    expect(isValidUuid('f8cf8ee6_8877_4497_b3a4_ea25aa277e47')).toBe(false);  // 分隔符错
    expect(isValidUuid('zzcf8ee6-8877-4497-b3a4-ea25aa277e47')).toBe(false);  // 非hex字符
  });
});
