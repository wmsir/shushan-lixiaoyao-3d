import { resolveApiBaseUrl } from '../net/CloudSaveClient';

export interface StageTelemetryStat {
  starts: number;
  clears: number;
  deaths: number;
  bestSec: number;
}

export interface DeathSample {
  stageId: number;
  x: number;
  z: number;
  heroId: string;
  at: number;
}

export interface TelemetryData {
  sessionCount: number;
  stageStats: Record<number, StageTelemetryStat>;
  skillUses: Record<string, number>;
  heroPicks: Record<string, number>;
  reactionCounts: Record<string, number>;
  recentDeaths: DeathSample[];
  lastFlushedAt: number;
}

const STORAGE_KEY = 'shushan_telemetry_v1';

function createEmptyTelemetry(): TelemetryData {
  return {
    sessionCount: 0,
    stageStats: {},
    skillUses: {},
    heroPicks: {},
    reactionCounts: {},
    recentDeaths: [],
    lastFlushedAt: 0,
  };
}

/**
 * Lightweight local-first Gameplay Telemetry system:
 * tracks stage start/clear/death rates, death coordinates, skill usage & elemental reactions,
 * and best-effort syncs batched summaries to mp-server /api/telemetry without blocking play.
 */
export class TelemetrySystem {
  readonly data: TelemetryData;
  private dirtyEvents = 0;

  constructor() {
    this.data = this.load();
    this.data.sessionCount += 1;
    this.save();
  }

  private load(): TelemetryData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyTelemetry();
      const parsed = JSON.parse(raw) as Partial<TelemetryData>;
      return {
        sessionCount: parsed.sessionCount ?? 0,
        stageStats: parsed.stageStats ?? {},
        skillUses: parsed.skillUses ?? {},
        heroPicks: parsed.heroPicks ?? {},
        reactionCounts: parsed.reactionCounts ?? {},
        recentDeaths: Array.isArray(parsed.recentDeaths) ? parsed.recentDeaths.slice(-30) : [],
        lastFlushedAt: parsed.lastFlushedAt ?? 0,
      };
    } catch {
      return createEmptyTelemetry();
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore storage quota errors
    }
  }

  private ensureStage(stageId: number): StageTelemetryStat {
    if (!this.data.stageStats[stageId]) {
      this.data.stageStats[stageId] = { starts: 0, clears: 0, deaths: 0, bestSec: 0 };
    }
    return this.data.stageStats[stageId];
  }

  recordStageStart(stageId: number, heroId: string): void {
    this.ensureStage(stageId).starts += 1;
    this.data.heroPicks[heroId] = (this.data.heroPicks[heroId] ?? 0) + 1;
    this.dirtyEvents += 1;
    this.save();
  }

  recordStageClear(stageId: number, elapsedSec: number): void {
    const s = this.ensureStage(stageId);
    s.clears += 1;
    if (elapsedSec > 0 && (s.bestSec === 0 || elapsedSec < s.bestSec)) {
      s.bestSec = Number(elapsedSec.toFixed(1));
    }
    this.dirtyEvents += 1;
    this.save();
    void this.flushToServerIfDue();
  }

  recordPlayerDeath(stageId: number, x: number, z: number, heroId: string): void {
    this.ensureStage(stageId).deaths += 1;
    this.data.recentDeaths.push({
      stageId,
      x: Number(x.toFixed(1)),
      z: Number(z.toFixed(1)),
      heroId,
      at: Date.now(),
    });
    if (this.data.recentDeaths.length > 30) {
      this.data.recentDeaths = this.data.recentDeaths.slice(-30);
    }
    this.dirtyEvents += 1;
    this.save();
    void this.flushToServerIfDue();
  }

  recordSkillUse(skillKey: string): void {
    this.data.skillUses[skillKey] = (this.data.skillUses[skillKey] ?? 0) + 1;
    this.dirtyEvents += 1;
    if (this.dirtyEvents % 10 === 0) this.save();
  }

  recordReaction(reactionId: string): void {
    this.data.reactionCounts[reactionId] = (this.data.reactionCounts[reactionId] ?? 0) + 1;
    this.dirtyEvents += 1;
    if (this.dirtyEvents % 5 === 0) this.save();
  }

  getSummary(): {
    sessions: number;
    totalClears: number;
    totalDeaths: number;
    hardestStageId: number | null;
    topSkill: string;
    totalReactions: number;
  } {
    let totalClears = 0;
    let totalDeaths = 0;
    let hardestStageId: number | null = null;
    let maxDeaths = 0;
    for (const [k, v] of Object.entries(this.data.stageStats)) {
      totalClears += v.clears;
      totalDeaths += v.deaths;
      if (v.deaths > maxDeaths) {
        maxDeaths = v.deaths;
        hardestStageId = Number(k);
      }
    }
    let topSkill = '普攻';
    let topCount = 0;
    for (const [sk, cnt] of Object.entries(this.data.skillUses)) {
      if (cnt > topCount) {
        topCount = cnt;
        topSkill = sk;
      }
    }
    const totalReactions = Object.values(this.data.reactionCounts).reduce((a, b) => a + b, 0);
    return { sessions: this.data.sessionCount, totalClears, totalDeaths, hardestStageId, topSkill, totalReactions };
  }

  async flushToServerIfDue(accountId?: string): Promise<boolean> {
    if (this.dirtyEvents < 3 && Date.now() - this.data.lastFlushedAt < 60_000) return false;
    try {
      const base = resolveApiBaseUrl();
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(`${base}/api/telemetry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: accountId || 'anon',
          summary: this.getSummary(),
          skillUses: this.data.skillUses,
          reactionCounts: this.data.reactionCounts,
          recentDeaths: this.data.recentDeaths.slice(-5),
        }),
        signal: ctrl.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) {
        this.dirtyEvents = 0;
        this.data.lastFlushedAt = Date.now();
        this.save();
        return true;
      }
    } catch {
      // Offline / unreachable server: keep local telemetry cleanly
    }
    return false;
  }
}
