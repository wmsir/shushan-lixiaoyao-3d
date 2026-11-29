import type { PlayableHeroId } from './PlayableHeroData';

// ==================== 1v1 天梯段位（仙门品阶：外门→内门→真传→长老→掌门，每段3星） ====================

export interface LadderTierDef {
  tierIndex: number; // 0..4
  id: 'waimen' | 'neimen' | 'zhenchuan' | 'zhanglao' | 'zhangmen';
  name: string;
  minElo: number;
  accentHex: string;
  frameName: string;
  badge: string;
}

export const LADDER_TIERS: LadderTierDef[] = [
  { tierIndex: 0, id: 'waimen', name: '外门弟子', minElo: 0, accentHex: '#94a3b8', frameName: '青竹外门框', badge: '竹' },
  { tierIndex: 1, id: 'neimen', name: '内门弟子', minElo: 1120, accentHex: '#56d8c8', frameName: '青云内门框', badge: '云' },
  { tierIndex: 2, id: 'zhenchuan', name: '真传弟子', minElo: 1320, accentHex: '#68b8ff', frameName: '凌霄真传框', badge: '剑' },
  { tierIndex: 3, id: 'zhanglao', name: '蜀山长老', minElo: 1560, accentHex: '#c88cff', frameName: '紫霄长老框', badge: '尊' },
  { tierIndex: 4, id: 'zhangmen', name: '蜀山掌门', minElo: 1820, accentHex: '#ffd866', frameName: '太虚掌门框', badge: '圣' },
];

export interface LadderSaveState {
  elo: number;
  peakElo: number;
  wins: number;
  losses: number;
  streak: number;
  seasonId: string;
  claimedSeasonFrame?: string;
}

export function createDefaultLadderState(): LadderSaveState {
  return {
    elo: 1000,
    peakElo: 1000,
    wins: 0,
    losses: 0,
    streak: 0,
    seasonId: 'S1_TAIXU',
  };
}

export function resolveLadderRank(elo: number): {
  tier: LadderTierDef;
  stars: 1 | 2 | 3;
  fullLabel: string;
  nextTierElo: number | null;
} {
  let tier = LADDER_TIERS[0];
  for (const t of LADDER_TIERS) {
    if (elo >= t.minElo) tier = t;
  }
  const next = LADDER_TIERS[tier.tierIndex + 1] ?? null;
  let stars: 1 | 2 | 3 = 1;
  if (next) {
    const span = Math.max(60, next.minElo - tier.minElo);
    const pct = (elo - tier.minElo) / span;
    stars = pct >= 0.66 ? 3 : pct >= 0.33 ? 2 : 1;
  } else {
    stars = elo >= 2100 ? 3 : elo >= 1950 ? 2 : 1;
  }
  const starStr = '★'.repeat(stars);
  return {
    tier,
    stars,
    fullLabel: `${tier.name} ${starStr}`,
    nextTierElo: next?.minElo ?? null,
  };
}

export function applyLadderMatchResult(
  state: LadderSaveState,
  won: boolean,
  opponentElo = state.elo,
): { delta: number; newRankLabel: string; promoted: boolean } {
  const prevRank = resolveLadderRank(state.elo);
  const expected = 1 / (1 + Math.pow(10, (opponentElo - state.elo) / 400));
  const k = 36;
  const streakBonus = won && state.streak >= 2 ? 6 : 0;
  const rawDelta = Math.round(k * ((won ? 1 : 0) - expected)) + streakBonus;
  const delta = won ? Math.max(18, rawDelta) : Math.min(-12, rawDelta);

  state.elo = Math.max(800, state.elo + delta);
  if (state.elo > state.peakElo) state.peakElo = state.elo;
  if (won) {
    state.wins += 1;
    state.streak += 1;
  } else {
    state.losses += 1;
    state.streak = 0;
  }
  const nextRank = resolveLadderRank(state.elo);
  state.claimedSeasonFrame = nextRank.tier.frameName;
  return {
    delta,
    newRankLabel: nextRank.fullLabel,
    promoted: nextRank.tier.tierIndex > prevRank.tier.tierIndex,
  };
}

// ==================== 好友与最近同玩 ====================

export interface SocialPlayerEntry {
  id: string;
  name: string;
  heroId: PlayableHeroId;
  mode: 'coop' | 'solo';
  lastRoomCode: string;
  lastPlayedAt: number;
  isFriend: boolean;
  gamesTogether: number;
}
