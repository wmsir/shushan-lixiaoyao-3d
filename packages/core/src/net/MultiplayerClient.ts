/**
 * Real-time WebSocket Multiplayer Client for 《仙剑 · 锁妖剑台》 (v1.71)
 * Supports:
 * - 4-Player Co-op (至多 4 人组队刷怪): Host runs authoritative enemies, up to 3 guests sync in real time
 * - Solo 1v1 Ladder Duel (双人联网天梯单挑)
 * - 30-second Auto-Reconnect (断线 30 秒自动重连恢复对局) + Velocity Dead-Reckoning Packet Fields
 */

export type MpMode = 'offline' | 'coop' | 'solo';
export type MpRole = 'host' | 'guest';

export interface MpRoomMember {
  id: string;
  name: string;
  role: MpRole;
  heroId?: string;
}

export interface PeerTransformPacket {
  t: 'state';
  fromId?: string;
  senderName?: string;
  heroId?: string;
  x: number;
  z: number;
  vx?: number;
  vz?: number;
  yaw: number;
  hp: number;
  maxHp: number;
  spirit: number;
  ult: number;
  state: string;
  pose: string;
  combo: number;
  blocking: boolean;
  dead: boolean;
}

export interface EnemyNetSnapshot {
  id: number;
  kind: string;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  poise: number;
  maxPoise: number;
  aiState: string;
  phase: 1 | 2;
  moveKind: string;
}

export interface MpCallbacks {
  onStatus: (text: string, connected: boolean) => void;
  onRoomCreated: (code: string, mode: 'coop' | 'solo', stage: number, quickMatch?: boolean) => void;
  onRoomReady: (info: {
    code: string;
    mode: 'coop' | 'solo';
    stage: number;
    role: MpRole;
    hostName: string;
    guestName: string;
    members?: MpRoomMember[];
    memberId?: string;
  }) => void;
  onPeerState: (pkt: PeerTransformPacket) => void;
  onPeerAction: (pkt: Record<string, unknown>) => void;
  onEnemySync: (enemies: EnemyNetSnapshot[], stageNum: number) => void;
  onEnemyHitFromGuest: (pkt: { enemyId: number; damage: number; poise: number; heavy: boolean; skill?: string }) => void;
  onPvpHit: (pkt: { damage: number; poise: number; heavy: boolean; knockX: number; knockZ: number; skill?: string }) => void;
  onStageSync: (stageNum: number, bossIntro: boolean) => void;
  onPeerRevive: () => void;
  onRematch: () => void;
  onPeerChat?: (pkt: { id: string; emoji: string; text: string; senderName: string; fromId?: string }) => void;
  onPeerReconnecting?: (info: { id: string; name: string; timeoutSec: number }) => void;
  onPeerLeft: (reason: string, peerId?: string, members?: MpRoomMember[]) => void;
  onError: (msg: string) => void;
}

export function resolveDefaultWsUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const override = params.get('ws');
  if (override) return override;

  const host = window.location.hostname;
  if (host === 'fwpt.cn' || host === 'www.fwpt.cn') {
    return 'wss://fwpt.cn/lixiaoyao/ws';
  }
  if (window.location.protocol === 'file:' || window.location.protocol === 'capacitor:' || host === 'localhost') {
    if (params.has('localws')) return 'ws://127.0.0.1:18099';
    return 'wss://fwpt.cn/lixiaoyao/ws';
  }
  return 'wss://fwpt.cn/lixiaoyao/ws';
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private pingTimer = 0;
  private reconnectTimer = 0;
  private reconnectDeadline = 0;
  private intentionalClose = false;
  private rttMs = 0;
  private url: string;
  private lastJoinName = '李逍遥';

  mode: MpMode = 'offline';
  role: MpRole = 'host';
  roomCode = '';
  memberId = '';
  members: MpRoomMember[] = [];
  peerConnected = false;

  constructor(private readonly cb: MpCallbacks) {
    this.url = resolveDefaultWsUrl();
  }

  getPingMs(): number {
    return this.rttMs;
  }

  getPartySize(): number {
    if (this.mode === 'offline') return 1;
    return Math.max(this.peerConnected ? 2 : 1, this.members.length);
  }

  isOnline(): boolean {
    return this.mode !== 'offline' && this.ws?.readyState === WebSocket.OPEN;
  }

  private ensureConnected(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    this.closeSocketOnly();
    this.intentionalClose = false;

    return new Promise((resolve, reject) => {
      this.cb.onStatus('正在连接蜀山联机阁...', false);
      let settled = false;
      const ws = new WebSocket(this.url);
      this.ws = ws;

      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          const err = new Error('连接联机服务器超时');
          this.cb.onError(err.message);
          reject(err);
        }
      }, 8000);

      ws.onopen = () => {
        window.clearTimeout(timer);
        this.clearReconnectTimer();
        if (!settled) {
          settled = true;
          this.cb.onStatus('已连通联机阁', true);
          this.startHeartbeat();
          resolve();
        }
      };

      ws.onerror = () => {
        window.clearTimeout(timer);
        if (!settled) {
          settled = true;
          const err = new Error('无法连接联机服务器，请检查网络');
          this.cb.onError(err.message);
          reject(err);
        }
      };

      ws.onclose = () => {
        window.clearTimeout(timer);
        this.stopHeartbeat();
        if (!this.intentionalClose && this.mode !== 'offline' && this.roomCode) {
          this.beginAutoReconnect();
        } else if (this.mode !== 'offline') {
          this.peerConnected = false;
          this.cb.onStatus('联机连接已断开', false);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          this.handleMessage(msg);
        } catch {
          // ignore malformed frame
        }
      };
    });
  }

  /** Automatically attempts to rejoin the active room within a 30-second grace window on drop. */
  private beginAutoReconnect(): void {
    const now = Date.now();
    if (!this.reconnectDeadline || now > this.reconnectDeadline) {
      this.reconnectDeadline = now + 30_000;
    }
    this.clearReconnectTimer();
    const attempt = () => {
      if (this.intentionalClose || this.mode === 'offline' || !this.roomCode) return;
      const remain = Math.max(0, Math.ceil((this.reconnectDeadline - Date.now()) / 1000));
      if (remain <= 0) {
        this.peerConnected = false;
        this.cb.onStatus('断线重连超时（30秒），请重新进入房间', false);
        this.cb.onPeerLeft('网络连接中断超过 30 秒');
        return;
      }
      this.cb.onStatus(`网络波动，自动重连房间 ${this.roomCode}（剩余 ${remain}s）...`, false);
      this.ensureConnected()
        .then(() => {
          this.sendRaw({
            t: 'reconnect_room',
            code: this.roomCode,
            memberId: this.memberId,
            name: this.lastJoinName,
          });
          this.reconnectDeadline = 0;
        })
        .catch(() => {
          this.reconnectTimer = window.setTimeout(attempt, 2800);
        });
    };
    this.reconnectTimer = window.setTimeout(attempt, 1800);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = 0;
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingTimer = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendRaw({ t: 'ping', ts: performance.now() });
      }
    }, 4000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = 0;
    }
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const t = String(msg.t || '');
    if (t === 'welcome') {
      if (typeof msg.id === 'string' && !this.memberId) this.memberId = msg.id;
      return;
    }
    if (t === 'pong') {
      const ts = Number(msg.ts || 0);
      if (ts > 0) this.rttMs = Math.max(1, Math.round(performance.now() - ts));
      return;
    }
    if (t === 'room_created') {
      this.roomCode = String(msg.code || '');
      this.mode = msg.mode === 'solo' ? 'solo' : 'coop';
      this.role = 'host';
      if (typeof msg.memberId === 'string') this.memberId = msg.memberId;
      this.members = Array.isArray(msg.members) ? (msg.members as MpRoomMember[]) : [];
      this.peerConnected = false;
      this.cb.onRoomCreated(this.roomCode, this.mode, Number(msg.stage || 1), Boolean(msg.quickMatch));
      return;
    }
    if (t === 'room_ready') {
      this.roomCode = String(msg.code || '');
      this.mode = msg.mode === 'solo' ? 'solo' : 'coop';
      this.role = msg.role === 'guest' ? 'guest' : 'host';
      if (typeof msg.memberId === 'string') this.memberId = msg.memberId;
      this.members = Array.isArray(msg.members) ? (msg.members as MpRoomMember[]) : [];
      this.peerConnected = true;
      this.cb.onRoomReady({
        code: this.roomCode,
        mode: this.mode,
        stage: Number(msg.stage || 1),
        role: this.role,
        hostName: String(msg.hostName || '李逍遥'),
        guestName: String(msg.guestName || '玄影剑侠'),
        members: this.members,
        memberId: this.memberId,
      });
      return;
    }
    if (t === 'peer_reconnecting') {
      if (Array.isArray(msg.members)) this.members = msg.members as MpRoomMember[];
      this.cb.onPeerReconnecting?.({
        id: String(msg.id || ''),
        name: String(msg.name || '队友'),
        timeoutSec: Number(msg.timeoutSec || 30),
      });
      return;
    }
    if (t === 'peer_reconnected') {
      if (Array.isArray(msg.members)) this.members = msg.members as MpRoomMember[];
      this.peerConnected = true;
      this.cb.onStatus(`${String(msg.name || '队友')} 已重连归队！`, true);
      return;
    }
    if (t === 'state') {
      this.cb.onPeerState(msg as unknown as PeerTransformPacket);
      return;
    }
    if (t === 'action') {
      this.cb.onPeerAction(msg);
      return;
    }
    if (t === 'enemy_sync') {
      this.cb.onEnemySync((msg.enemies as EnemyNetSnapshot[]) || [], Number(msg.stageNum || 1));
      return;
    }
    if (t === 'enemy_hit') {
      this.cb.onEnemyHitFromGuest({
        enemyId: Number(msg.enemyId || 0),
        damage: Number(msg.damage || 0),
        poise: Number(msg.poise || 0),
        heavy: Boolean(msg.heavy),
        skill: typeof msg.skill === 'string' ? msg.skill : undefined,
      });
      return;
    }
    if (t === 'pvp_hit') {
      this.cb.onPvpHit({
        damage: Number(msg.damage || 0),
        poise: Number(msg.poise || 0),
        heavy: Boolean(msg.heavy),
        knockX: Number(msg.knockX || 0),
        knockZ: Number(msg.knockZ || 0),
        skill: typeof msg.skill === 'string' ? msg.skill : undefined,
      });
      return;
    }
    if (t === 'stage_sync') {
      this.cb.onStageSync(Number(msg.stageNum || 1), Boolean(msg.bossIntro));
      return;
    }
    if (t === 'revive') {
      this.cb.onPeerRevive();
      return;
    }
    if (t === 'rematch') {
      this.cb.onRematch();
      return;
    }
    if (t === 'chat') {
      this.cb.onPeerChat?.({
        id: String(msg.id || ''),
        emoji: String(msg.emoji || '💬'),
        text: String(msg.text || '').slice(0, 32),
        senderName: String(msg.senderName || '同门'),
        fromId: typeof msg.fromId === 'string' ? msg.fromId : undefined,
      });
      return;
    }
    if (t === 'peer_left') {
      if (Array.isArray(msg.members)) {
        this.members = msg.members as MpRoomMember[];
        this.peerConnected = this.members.length >= 2;
      } else {
        this.peerConnected = false;
      }
      if (typeof msg.newHostId === 'string' && msg.newHostId === this.memberId) {
        this.role = 'host';
      }
      this.cb.onPeerLeft(
        String(msg.reason || '对方已离开'),
        typeof msg.id === 'string' ? msg.id : undefined,
        this.members,
      );
      return;
    }
    if (t === 'error') {
      this.cb.onError(String(msg.msg || '联机操作失败'));
    }
  }

  async createRoom(mode: 'coop' | 'solo', stage: number, name = '李逍遥', heroId = 'xiaoyao'): Promise<void> {
    this.lastJoinName = name;
    await this.ensureConnected();
    this.sendRaw({ t: 'create_room', mode, stage, name, heroId, maxMembers: mode === 'coop' ? 4 : 2 });
  }

  async joinRoom(code: string, name = '玄影剑侠', heroId = 'xiaoyao'): Promise<void> {
    this.lastJoinName = name;
    await this.ensureConnected();
    this.sendRaw({ t: 'join_room', code: code.trim(), name, heroId });
  }

  async quickMatch(mode: 'coop' | 'solo', stage: number, name = '蜀山侠客', heroId = 'xiaoyao'): Promise<void> {
    this.lastJoinName = name;
    await this.ensureConnected();
    this.sendRaw({ t: 'quick_match', mode, stage, name, heroId });
  }

  leave(): void {
    this.intentionalClose = true;
    this.clearReconnectTimer();
    this.reconnectDeadline = 0;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendRaw({ t: 'leave_room' });
    }
    this.mode = 'offline';
    this.roomCode = '';
    this.members = [];
    this.peerConnected = false;
  }

  sendRaw(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  sendPlayerState(pkt: Omit<PeerTransformPacket, 't'>): void {
    if (!this.peerConnected) return;
    this.sendRaw({ t: 'state', ...pkt });
  }

  sendAction(kind: string, extra: Record<string, unknown> = {}): void {
    if (!this.peerConnected) return;
    this.sendRaw({ t: 'action', kind, ...extra });
  }

  sendEnemySync(enemies: EnemyNetSnapshot[], stageNum: number): void {
    if (!this.peerConnected || this.role !== 'host') return;
    this.sendRaw({ t: 'enemy_sync', enemies, stageNum });
  }

  sendEnemyHit(enemyId: number, damage: number, poise: number, heavy: boolean, skill?: string): void {
    if (!this.peerConnected) return;
    this.sendRaw({ t: 'enemy_hit', enemyId, damage, poise, heavy, skill });
  }

  sendPvpHit(damage: number, poise: number, heavy: boolean, knockX: number, knockZ: number, skill?: string): void {
    if (!this.peerConnected || this.mode !== 'solo') return;
    this.sendRaw({ t: 'pvp_hit', damage, poise, heavy, knockX, knockZ, skill });
  }

  sendStageSync(stageNum: number, bossIntro: boolean): void {
    if (!this.peerConnected || this.role !== 'host') return;
    this.sendRaw({ t: 'stage_sync', stageNum, bossIntro });
  }

  sendRevive(): void {
    if (!this.peerConnected) return;
    this.sendRaw({ t: 'revive' });
  }

  sendRematch(): void {
    if (!this.peerConnected) return;
    this.sendRaw({ t: 'rematch' });
  }

  sendQuickChat(id: string, emoji: string, text: string, senderName: string): void {
    if (!this.peerConnected) return;
    this.sendRaw({ t: 'chat', id, emoji, text, senderName });
  }

  sendLootAnnounce(itemName: string, rarity: string, senderName: string, bossName?: string): void {
    if (!this.peerConnected) return;
    this.sendRaw({ t: 'action', kind: 'loot_announce', itemName, rarity, senderName, bossName: bossName ?? '' });
  }

  private closeSocketOnly(): void {
    this.stopHeartbeat();
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  dispose(): void {
    this.leave();
    this.closeSocketOnly();
  }
}
