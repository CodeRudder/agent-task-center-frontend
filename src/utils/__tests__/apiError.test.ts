/**
 * BUG-03（V6.2 B池）：apiError工具单测——三形态提取优先级 + 429判定 + 空结构兜底
 */
import { describe, it, expect } from 'vitest';
import { extractBackendMessage, isRateLimitError, RATE_LIMIT_TOAST } from '../apiError';

describe('extractBackendMessage - should_extract_readable_copy_per_bug03', () => {
  it('should_prefer_error_details_first_entry', () => {
    const error = {
      response: {
        status: 400,
        data: {
          message: ['generic-array-form'],
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Validation failed',
            details: [
              { field: 'progress', message: 'progress不得超过100' },
              { field: 'title', message: '标题非法' },
            ],
          },
        },
      },
    };
    expect(extractBackendMessage(error)).toBe('progress不得超过100');
  });

  it('should_fall_back_to_message_array_first_entry', () => {
    const error = {
      response: { status: 400, data: { message: ['progress must not be greater than 100'] } },
    };
    expect(extractBackendMessage(error)).toBe('progress must not be greater than 100');
  });

  it('should_fall_back_to_message_string_then_error_message', () => {
    expect(extractBackendMessage({ response: { status: 400, data: { message: '单条文案' } } })).toBe('单条文案');
    expect(
      extractBackendMessage({ response: { status: 400, data: { error: { message: '业务错误文案' } } } })
    ).toBe('业务错误文案');
  });

  it('should_skip_blank_entries_and_return_undefined_for_unstructured_body', () => {
    expect(extractBackendMessage({ response: { status: 400, data: {} } })).toBeUndefined();
    expect(
      extractBackendMessage({
        response: { status: 400, data: { error: { details: [{ field: 'x', message: '  ' }] } } },
      })
    ).toBeUndefined();
    expect(extractBackendMessage(new Error('network'))).toBeUndefined();
  });

  it('should_identify_rate_limit_errors_and_expose_dedicated_copy', () => {
    expect(isRateLimitError({ response: { status: 429 } })).toBe(true);
    expect(isRateLimitError({ response: { status: 400 } })).toBe(false);
    expect(RATE_LIMIT_TOAST).toBe('请求过于频繁，请稍后重试');
  });
});
