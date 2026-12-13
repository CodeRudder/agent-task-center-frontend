/**
 * PollLeader — v1.0.20 429收窄方案c收窄版（多tab轮询归一，终裁二-4；预研稿4914aa5d §四）
 * ============================================================================
 * 目标: N tab独立fallback轮询定时器 → 单leader单定时器（N×请求/60s → 1×），AC-429-1落点。
 * 协议（BroadcastChannel 'notification-poll'）:
 *   claim  — 新tab参选；在位leader立即回beat+count（压制双主）
 *   beat   — leader心跳（3s）
 *   count  — leader轮询后广播角标值（follower零网络更新badge）
 *   need   — follower SSE降级→need=true（leader代其轮询）；SSE恢复→need=false
 *   bye    — leader卸载让位（follower即时接管，零盲窗）
 * 选举: 无beat超9s（3个心跳窗）→ watcher接管；BroadcastChannel不可用→回落per-tab（c3，不劣化）。
 * 不变量: POLL_INTERVAL 60s不动（architect裁决）；轮询触发时机（SSE降级）语义不变。
 * ============================================================================
 */

const CHANNEL_NAME = 'notification-poll';
export const LEADER_HEARTBEAT_MS = 3_000;
const LEADER_STALE_MS = 9_000; // 3个心跳窗
const ELECTION_WAIT_MS = 800;

type Msg =
  | { t: 'claim'; tab: string }
  | { t: 'beat'; tab: string }
  | { t: 'count'; tab: string; c: number }
  | { t: 'need'; tab: string; on: boolean }
  | { t: 'bye'; tab: string };

export interface PollLeaderCallbacks {
  /** 本tab获得唯一轮询权（仅leader触发） */
  onBecomeLeader: () => void;
  /** 本tab让出轮询权（被接管/stop） */
  onBecomeFollower: () => void;
  /** leader广播的角标值到达（仅follower收到） */
  onRemoteCount: (count: number) => void;
  /** 跨tab轮询需求聚合变化（hasNeed=任一follower需要fallback轮询） */
  onNeedChange: (hasNeed: boolean) => void;
}

export class PollLeader {
  private ch: BroadcastChannel | null = null;
  private tab = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  private leader = false;
  private beatTimer: ReturnType<typeof setInterval> | null = null;
  private watchTimer: ReturnType<typeof setInterval> | null = null;
  private lastBeat = 0;
  private readonly followerNeed = new Map<string, number>();
  private cbs: PollLeaderCallbacks | null = null;
  private stopped = false;

  static get supported(): boolean {
    return typeof BroadcastChannel !== 'undefined';
  }

  start(cbs: PollLeaderCallbacks): void {
    this.cbs = cbs;
    this.stopped = false;
    if (!PollLeader.supported) {
      // c3降级: 无BroadcastChannel → 本tab即leader（per-tab轮询=现状，不劣化）
      this.becomeLeader();
      return;
    }
    this.ch = new BroadcastChannel(CHANNEL_NAME);
    this.ch.onmessage = (ev: MessageEvent<Msg>) => this.onMessage(ev.data);
    // 参选: 通报在场（在位leader会回beat压制）；等待窗口内无beat则自举
    this.post({ t: 'claim', tab: this.tab });
    this.watchTimer = setInterval(() => this.watch(), 1_500);
    setTimeout(() => this.watch(), ELECTION_WAIT_MS + Math.floor(Math.random() * 300));
  }

  /** 本tab的SSE状态变化 → 跨tab轮询需求更新（follower专用；leader自身need走ownSseLive） */
  setFollowerNeed(on: boolean): void {
    if (!this.ch) return; // 降级模式无跨tab
    this.post({ t: 'need', tab: this.tab, on });
  }

  /** leader轮询取数后广播角标（follower免请求更新badge） */
  notifyCount(count: number): void {
    if (this.leader && this.ch) this.post({ t: 'count', tab: this.tab, c: count });
  }

  get isLeader(): boolean {
    return this.leader;
  }

  /** 任一follower是否需要fallback轮询（leader轮询开关的跨tab因子） */
  hasFollowerNeed(): boolean {
    const now = Date.now();
    for (const [tab, ts] of this.followerNeed) {
      if (now - ts > LEADER_STALE_MS) this.followerNeed.delete(tab);
    }
    return this.followerNeed.size > 0;
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    if (this.leader) this.post({ t: 'bye', tab: this.tab });
    if (this.beatTimer) clearInterval(this.beatTimer);
    if (this.watchTimer) clearInterval(this.watchTimer);
    this.beatTimer = null;
    this.watchTimer = null;
    this.ch?.close();
    this.ch = null;
  }

  private post(m: Msg): void {
    try {
      this.ch?.postMessage(m);
    } catch {
      /* channel已关: 静默（stop竞态） */
    }
  }

  private onMessage(m: Msg): void {
    if (m.tab === this.tab) return;
    switch (m.t) {
      case 'beat':
        this.lastBeat = Date.now();
        if (this.leader) this.stepDown(); // 双主压制: 我先成为leader后来者beat → 让位（先到先得）
        break;
      case 'claim':
        if (this.leader) {
          this.post({ t: 'beat', tab: this.tab }); // 立即压制新参选者
          break;
        }
        // follower收到claim: 若leader疑似已死（久无beat），让位信号由claim方watch自举
        break;
      case 'count':
        if (!this.leader) this.cbs?.onRemoteCount(m.c);
        break;
      case 'need':
        if (this.leader) {
          if (m.on) this.followerNeed.set(m.tab, Date.now());
          else this.followerNeed.delete(m.tab);
          this.cbs?.onNeedChange(this.hasFollowerNeed());
        }
        break;
      case 'bye':
        this.lastBeat = 0; // 让位 → watcher即时接管
        break;
    }
  }

  private watch(): void {
    if (this.leader || this.stopped) return;
    const stale = Date.now() - this.lastBeat > LEADER_STALE_MS;
    const noLeader = this.lastBeat === 0;
    if (noLeader || stale) this.becomeLeader();
  }

  private becomeLeader(): void {
    if (this.leader || this.stopped) return;
    this.leader = true;
    this.lastBeat = Date.now();
    this.beatTimer = setInterval(() => {
      this.post({ t: 'beat', tab: this.tab });
      this.lastBeat = Date.now();
    }, LEADER_HEARTBEAT_MS);
    this.post({ t: 'beat', tab: this.tab });
    this.cbs?.onBecomeLeader();
  }

  private stepDown(): void {
    if (!this.leader) return;
    this.leader = false;
    if (this.beatTimer) clearInterval(this.beatTimer);
    this.beatTimer = null;
    this.lastBeat = Date.now();
    this.cbs?.onBecomeFollower();
  }
}
