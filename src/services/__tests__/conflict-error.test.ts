import { describe, it, expect } from 'vitest';
import { isConflictError, getServerVersion, getServerUpdatedAt } from '../task.service';

// 对齐 team-docs/api/v5-task-edit-api.md §3.3 错误体契约
const conflict409 = {
  response: {
    status: 409,
    data: {
      success: false,
      error: {
        code: 'VERSION_CONFLICT',
        message: '任务已被他人修改，请刷新后重试',
        details: [
          { field: 'currentVersion', message: '9' },
          { field: 'serverUpdatedAt', message: '2026-12-01T03:20:11Z' },
        ],
      },
    },
  },
};

describe('conflict error parsing - should_parse_409_body_per_v5_contract', () => {
  it('should_detect_conflict_when_status_409', () => {
    expect(isConflictError(conflict409)).toBe(true);
  });

  it('should_detect_conflict_by_VERSION_CONFLICT_code_even_without_status', () => {
    const codeOnly = { response: { status: 500, data: conflict409.response.data } };
    expect(isConflictError(codeOnly)).toBe(true);
  });

  it('should_not_treat_normal_errors_as_conflict', () => {
    expect(isConflictError(new Error('network'))).toBe(false);
    expect(isConflictError({ response: { status: 400, data: {} } })).toBe(false);
    expect(isConflictError(null)).toBe(false);
  });

  it('should_extract_currentVersion_from_details_array', () => {
    expect(getServerVersion(conflict409)).toBe(9);
  });

  it('should_extract_serverUpdatedAt_from_details_array', () => {
    expect(getServerUpdatedAt(conflict409)).toBe('2026-12-01T03:20:11Z');
  });

  it('should_return_undefined_when_details_missing_or_non_numeric', () => {
    expect(getServerVersion({ response: { status: 409, data: { error: {} } } })).toBeUndefined();
    expect(getServerVersion({ response: { status: 409, data: { error: { details: [{ field: 'currentVersion', message: 'abc' }] } } } })).toBeUndefined();
  });
});
