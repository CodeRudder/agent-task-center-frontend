/**
 * NotificationSseClient 单测 (v1.0.13)
 * 覆盖: 帧解析(事件/心跳注释/多data行)/握手失败重连退避/连续3次失败降级fallback/close幂等
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import NotificationSseClient, { parseSseFrame, SSE_PATH } from '@/services/notification-sse';

// URL契约断言(P0修复2026-12-06): BE @Sse('stream') → /api/v1/notifications/stream, 防端点漂移
describe('SSE URL契约', () => {
  it('should_match_be_endpoint_stream_not_events', () => {
    expect(SSE_PATH).toBe('/notifications/stream');
    expect(SSE_PATH).not.toContain('events');
  });
});

describe('parseSseFrame', () => {
  it('should_parse_event_and_data_lines', () => {
    expect(parseSseFrame('event: notification.created\ndata: {"id":"n1"}')).toEqual({
      event: 'notification.created',
      data: '{"id":"n1"}',
    });
  });

  it('should_return_null_for_pure_comment_heartbeat_frame', () => {
    expect(parseSseFrame(': heartbeat')).toBeNull();
    expect(parseSseFrame('')).toBeNull();
  });

  it('should_default_event_to_message_and_join_multi_data', () => {
    expect(parseSseFrame('data: a\ndata: b')).toEqual({ event: 'message', data: 'a\nb' });

  // hotfix2 (TC-FE-01三层): BE wire envelope形状 — 无event:行, 事件名内嵌data JSON
  it('should_unwrap_envelope_when_no_event_line', () => {
    const wire = 'id: 1\ndata: {"event":"notification.created","data":{"id":"n1","type":"agent_message","createdAt":"2026-12-07T02:00:00.000Z"}}';
    expect(parseSseFrame(wire)).toEqual({
      event: 'notification.created',
      data: '{"id":"n1","type":"agent_message","createdAt":"2026-12-07T02:00:00.000Z"}',
    });
  });

  it('should_unwrap_heartbeat_envelope', () => {
    expect(parseSseFrame('id: 2\ndata: {"event":"heartbeat","data":{"ts":"2026-12-07T02:00:20.000Z"}}')).toEqual({
      event: 'heartbeat',
      data: '{"ts":"2026-12-07T02:00:20.000Z"}',
    });
  });

  it('should_keep_standard_event_line_priority_over_envelope', () => {
    // 未来BE合规态(显式event:行): 不得双重解包
    expect(parseSseFrame('event: notification.created\ndata: {"event":"x","data":{"id":"n1"}}')).toEqual({
      event: 'notification.created',
      data: '{"event":"x","data":{"id":"n1"}}',
    });
  });

  it('should_fall_back_to_message_on_bad_json_without_throwing', () => {
    expect(() => parseSseFrame('data: not-json-at-all')).not.toThrow();
    expect(parseSseFrame('data: not-json-at-all')).toEqual({ event: 'message', data: 'not-json-at-all' });
  });

  it('should_keep_message_when_envelope_has_no_event_field', () => {
    expect(parseSseFrame('data: {"foo":1}')).toEqual({ event: 'message', data: '{"foo":1}' });
  });

  });
});

describe('NotificationSseClient', () => {
  const okStream = () => {
    const encoder = new TextEncoder();
    let released = false;
    return {
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: vi.fn(async () => {
            if (released) return { done: true, value: undefined };
            released = true;
            return { done: false, value: encoder.encode(': heartbeat\n\n') };
          }),
        }),
      },
    } as unknown as Response;
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const makeClient = (onEvent = vi.fn(), onStatus = vi.fn()) => {
    return new NotificationSseClient('/api/v1', () => 'tok', { onEvent, onStatus });
  };

  it('should_go_live_on_200_and_emit_parsed_events', async () => {
    const onEvent = vi.fn();
    const onStatus = vi.fn();
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('event: notification.created\ndata: {"id":"n1"}\n\n'),
      encoder.encode(': hb\n\n'),
    ];
    let i = 0;
    const reader = {
      read: async () => {
        if (i < chunks.length) {
          const value = chunks[i];
          i += 1;
          return { done: false, value };
        }
        return { done: true, value: undefined };
      },
    };
    const resp = { ok: true, status: 200, body: { getReader: () => reader } };
    const fetchMock = vi.fn(async () => resp as unknown as Response);
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);
    const client = makeClient(onEvent, onStatus);
    client.connect();
    await vi.advanceTimersByTimeAsync(0);
    expect(onStatus).toHaveBeenCalledWith('live');
    expect(onEvent).toHaveBeenCalledWith({ event: 'notification.created', data: '{"id":"n1"}' });
    // URL契约: 实际请求必须打在 /notifications/stream (BE @Sse('stream'))
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1${SSE_PATH}`,
      expect.objectContaining({ headers: expect.objectContaining({ Accept: 'text/event-stream' }) }),
    );
    client.close();
  });

  it('should_retry_with_backoff_and_fall_back_after_consecutive_failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 }) as unknown as Response));
    const onStatus = vi.fn();
    const client = makeClient(vi.fn(), onStatus);
    client.connect();
    await vi.advanceTimersByTimeAsync(0); // 失败#1 → reconnecting(退避1s)
    expect(onStatus).toHaveBeenLastCalledWith('reconnecting');
    await vi.advanceTimersByTimeAsync(1_000); // 失败#2 → 仍reconnecting(退避2s)
    expect(onStatus).toHaveBeenLastCalledWith('reconnecting');
    await vi.advanceTimersByTimeAsync(2_000); // 失败#3 → 连续3次 → fallback降级
    expect(onStatus).toHaveBeenLastCalledWith('fallback');
    client.close();
  });

  it('should_noop_connect_after_close', async () => {
    const fetchMock = vi.fn(async () => okStream());
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);
    const client = makeClient();
    client.close(); // 先close
    client.connect(); // 应被忽略
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
