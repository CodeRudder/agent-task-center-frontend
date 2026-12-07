/**
 * DND时段纯函数单测 (AC-P4: 跨午夜/边界; ADR-017 §4)
 */
import { describe, it, expect } from 'vitest';
import { isInDndWindow, parseHhMm } from '../dnd';

const at = (h: number, m: number) => new Date(2026, 11, 8, h, m);

describe('parseHhMm', () => {
  it('should_parse_valid_hhmm', () => {
    expect(parseHhMm('22:00')).toEqual({ h: 22, m: 0 });
    expect(parseHhMm('7:05')).toEqual({ h: 7, m: 5 });
  });
  it('should_reject_invalid_hhmm', () => {
    expect(parseHhMm('24:00')).toBeNull();
    expect(parseHhMm('12:60')).toBeNull();
    expect(parseHhMm('abc')).toBeNull();
    expect(parseHhMm('')).toBeNull();
    expect(parseHhMm('12')).toBeNull();
  });
});

describe('isInDndWindow should_handle_normal_window_when_within_range', () => {
  // 13:00→14:00
  it('should_return_true_at_start_and_middle', () => {
    expect(isInDndWindow(at(13, 0), '13:00', '14:00')).toBe(true);
    expect(isInDndWindow(at(13, 30), '13:00', '14:00')).toBe(true);
  });
  it('should_return_false_at_end_and_outside', () => {
    expect(isInDndWindow(at(14, 0), '13:00', '14:00')).toBe(false); // 右开区间
    expect(isInDndWindow(at(12, 59), '13:00', '14:00')).toBe(false);
    expect(isInDndWindow(at(15, 0), '13:00', '14:00')).toBe(false);
  });
});

describe('isInDndWindow should_handle_cross_midnight_when_overnight_range', () => {
  // 22:00→07:00 (AC-P4: 22:00-07:00边界)
  it('should_return_true_during_overnight_window', () => {
    expect(isInDndWindow(at(22, 0), '22:00', '07:00')).toBe(true);
    expect(isInDndWindow(at(23, 30), '22:00', '07:00')).toBe(true);
    expect(isInDndWindow(at(3, 15), '22:00', '07:00')).toBe(true);
    expect(isInDndWindow(at(6, 59), '22:00', '07:00')).toBe(true);
  });
  it('should_return_false_at_window_end_and_daytime', () => {
    expect(isInDndWindow(at(7, 0), '22:00', '07:00')).toBe(false);
    expect(isInDndWindow(at(12, 0), '22:00', '07:00')).toBe(false);
    expect(isInDndWindow(at(21, 59), '22:00', '07:00')).toBe(false);
  });
});

describe('isInDndWindow should_return_false_when_degenerate_range', () => {
  it('should_reject_start_equal_end', () => {
    expect(isInDndWindow(at(10, 0), '10:00', '10:00')).toBe(false); // BE校验拒绝态
  });
  it('should_reject_invalid_format', () => {
    expect(isInDndWindow(at(10, 0), 'abc', '07:00')).toBe(false);
    expect(isInDndWindow(at(10, 0), '22:00', '25:00')).toBe(false);
  });
});
