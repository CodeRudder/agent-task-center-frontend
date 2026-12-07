/**
 * 通知SSE客户端 (v1.0.13) — 纯传输层, UI零介入(设计稿v113 §4)
 * 事件契约(dev2 FE会签12-05, dev1 BE面会签候):
 *   - 传输: fetch-stream GET {base}/notifications/events (EventSource无法携带Bearer头)
 *   - 事件: notification.created, data={id,type,createdAt}; FE收到后调REST刷角标(事件体不含count)
 *   - 心跳: 服务端20s注释帧; FE 45s无任何字节判死→主动重连
 *   - 重连: 指数退避1s起/封顶30s; 重连成功即由上层全量拉取(无Last-Event-ID续传)
 *   - 降级: 连续失败≥3次→onStatus('fallback'), 由Bell透明切回60s轮询; 恢复live即停轮询
 */
export interface SseEvent {
  event: string;
  data: string;
}

export type SseStatus = 'connecting' | 'live' | 'reconnecting' | 'fallback';

export interface NotificationSseHandlers {
  onEvent: (ev: SseEvent) => void;
  onStatus?: (status: SseStatus) => void;
}

export const HEARTBEAT_TIMEOUT_MS = 45_000; // 心跳20s, 容忍2倍抖动
export const MAX_BACKOFF_MS = 30_000;
export const FALLBACK_AFTER_FAILURES = 3;
// URL契约: BE notification.controller @Sse('stream') → GET /api/v1/notifications/stream
// (P0修复2026-12-06: events→stream, 防漂移断言见__tests__/notification-sse.test.ts)
export const SSE_PATH = '/notifications/stream';

/** 解析单条SSE帧(raw为\n\n切出的块); 纯注释/心跳帧返回null */
export function parseSseFrame(raw: string): SseEvent | null {
  let event = 'message';
  let data = '';
  let hasData = false;
  for (const line of raw.split('\n')) {
    if (line.startsWith(':')) continue; // 注释/心跳
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) {
      data += (hasData ? '\n' : '') + line.slice(5).trimStart();
      hasData = true;
    }
  }
  if (!hasData) return null;
  // hotfix2 (TC-FE-01三层, PM 10:18令): BE wire实况=无`event:`行, 事件名内嵌data JSON
  // envelope {event,data}(NestJS @Sse语义被全局响应序列化吞掉)。仅当未显式声明event且
  // data为合法envelope JSON时解包提升; 显式`event:`行优先(未来BE合规态零改动兼容),
  // 坏JSON/无event字段回退message不抛(容错防坏帧炸流); 内层净荷还原为JSON串供上层解析
  if (event === 'message') {
    try {
      const envelope = JSON.parse(data) as { event?: unknown; data?: unknown };
      if (envelope !== null && typeof envelope === 'object' && typeof envelope.event === 'string' && envelope.event !== '') {
        const payload = envelope.data;
        return {
          event: envelope.event,
          data: payload === undefined ? '' : typeof payload === 'string' ? payload : JSON.stringify(payload),
        };
      }
    } catch {
      // 非JSON帧: 保持message原样 — 容错
    }
  }
  return { event, data };
}

export class NotificationSseClient {
  private controller: AbortController | null = null;
  private watchdog: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private backoffMs = 1_000;
  private closed = false;
  private readonly baseUrl: string;
  private readonly tokenProvider: () => string | null;
  private readonly handlers: NotificationSseHandlers;

  constructor(baseUrl: string, tokenProvider: () => string | null, handlers: NotificationSseHandlers) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.tokenProvider = tokenProvider;
    this.handlers = handlers;
  }

  /** 建立连接(幂等: 已连接/已关闭时忽略) */
  connect(): void {
    if (this.closed || this.controller) return;
    void this.open();
  }

  /** 关闭连接并停止一切重连(AC8语义升级: 卸载清理, 零泄漏) */
  close(): void {
    this.closed = true;
    if (this.controller) this.controller.abort();
    this.controller = null;
    if (this.watchdog) clearTimeout(this.watchdog);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
  }

  private async open(): Promise<void> {
    const token = this.tokenProvider();
    if (!token || this.closed) return;
    this.handlers.onStatus?.(this.failures === 0 ? 'connecting' : 'reconnecting');
    const controller = new AbortController();
    this.controller = controller;
    try {
      const resp = await fetch(`${this.baseUrl}${SSE_PATH}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
        signal: controller.signal,
      });
      if (!resp.ok || !resp.body) throw new Error(`SSE握手失败: ${resp.status}`);
      this.failures = 0;
      this.handlers.onStatus('live'); // live: 上层据此全量拉取一次
      this.armWatchdog();

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        this.armWatchdog(); // 任意字节到达即续命
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf('\n\n')) >= 0) {
          const raw = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const ev = parseSseFrame(raw);
          if (ev) this.handlers.onEvent(ev);
        }
      }
      throw new Error('SSE流被服务端关闭'); // 正常关流也视为断线→重连
    } catch {
      this.controller = null;
      if (this.closed) return;
      this.failures += 1;
      this.handlers.onStatus?.(this.failures >= FALLBACK_AFTER_FAILURES ? 'fallback' : 'reconnecting');
      this.reconnectTimer = setTimeout(() => void this.open(), this.backoffMs);
      this.backoffMs = Math.min(this.backoffMs * 2, MAX_BACKOFF_MS);
    }
  }

  private armWatchdog(): void {
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => this.controller?.abort(), HEARTBEAT_TIMEOUT_MS);
  }
}

export default NotificationSseClient;
