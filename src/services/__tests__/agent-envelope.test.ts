/**
 * BUG-V107-FE-01 信封防御化解包单测
 * 覆盖：双层信封（现网形态）/单层信封（TD-005后端撕内包装后目标形态）/无data键/null安全
 */
import { describe, it, expect } from 'vitest';
import { unwrapEnvelopeDeep } from '../agent.service';

describe('unwrapEnvelopeDeep - FE-01', () => {
  it('should_peel_double_envelope_to_business_payload', () => {
    const double = { success: true, timestamp: 't', data: { success: true, data: { items: [1, 2], total: 2 } } };
    expect(unwrapEnvelopeDeep(double)).toEqual({ items: [1, 2], total: 2 });
  });

  it('should_peel_single_envelope_td005_target_shape', () => {
    const single = { success: true, data: { items: [1] } };
    expect(unwrapEnvelopeDeep(single)).toEqual({ items: [1] });
  });

  it('should_return_raw_when_no_data_key_present', () => {
    expect(unwrapEnvelopeDeep({ items: [1] })).toEqual({ items: [1] });
  });

  it('should_return_null_for_null_or_undefined_input', () => {
    expect(unwrapEnvelopeDeep(null)).toBeNull();
    expect(unwrapEnvelopeDeep(undefined)).toBeNull();
  });

  it('should_pass_through_arrays_untouched', () => {
    const arr = [{ id: 1 }];
    expect(unwrapEnvelopeDeep(arr)).toBe(arr);
  });

  it('should_stop_peeling_when_inner_data_is_primitive', () => {
    expect(unwrapEnvelopeDeep({ data: 'plain-string' })).toBe('plain-string');
  });
});
