import type { ElementType } from './ElementalSystem';
import { getActivePlatformProfile } from '../platform/PlatformProfile';

export type InRunSkillSlot = 'Q' | 'E' | 'R' | 'A';

export interface InRunUpgradeCard {
  id: string;
  slot: InRunSkillSlot;
  title: string;
  badge: string;
  desc: string;
  mobileTitle?: string;
  mobileBadge?: string;
  mobileDesc?: string;
  accentHex: string;
  apply: (state: InRunUpgradeState) => void;
}

export interface InRunUpgradeState {
  level: number;
  xp: number;
  nextLevelXp: number;
  pickedIds: string[];
  qDmgMult: number;
  qAreaMult: number;
  qCdMult: number;
  eDmgMult: number;
  eAreaMult: number;
  eCdMult: number;
  rDmgMult: number;
  rAreaMult: number;
  rCdMult: number;
  basicDmgMult: number;
  bonusElement: ElementType | null;
}

export const MAX_INRUN_LEVEL = 8;

export function createInitialInRunState(): InRunUpgradeState {
  return {
    level: 1,
    xp: 0,
    nextLevelXp: 90,
    pickedIds: [],
    qDmgMult: 1.0,
    qAreaMult: 1.0,
    qCdMult: 1.0,
    eDmgMult: 1.0,
    eAreaMult: 1.0,
    eCdMult: 1.0,
    rDmgMult: 1.0,
    rAreaMult: 1.0,
    rCdMult: 1.0,
    basicDmgMult: 1.0,
    bonusElement: null,
  };
}

export const INRUN_UPGRADE_POOL: InRunUpgradeCard[] = [
  {
    id: 'lv_q_dmg',
    slot: 'Q',
    title: 'Q 技 · 锋芒淬炼',
    badge: 'Q 伤害 +26%',
    desc: '一技能[Q]基础伤害提高 26%，并额外提升破势压制力。',
    mobileTitle: '一技能 · 锋芒淬炼',
    mobileBadge: '一技能伤害 +26%',
    mobileDesc: '一技能基础伤害提高 26%，并额外提升破势压制力。',
    accentHex: '#5ce8d8',
    apply: (s) => { s.qDmgMult = Number((s.qDmgMult + 0.26).toFixed(2)); },
  },
  {
    id: 'lv_q_cd',
    slot: 'Q',
    title: 'Q 技 · 瞬息流转',
    badge: 'Q 冷却 -22%',
    desc: '一技能[Q]冷却时间缩减 22%，更频繁衔接连印追击。',
    mobileTitle: '一技能 · 瞬息流转',
    mobileBadge: '一技能冷却 -22%',
    mobileDesc: '一技能冷却时间缩减 22%，更频繁衔接连印追击。',
    accentHex: '#5ce8d8',
    apply: (s) => { s.qCdMult = Math.max(0.45, Number((s.qCdMult * 0.78).toFixed(2))); },
  },
  {
    id: 'lv_q_area',
    slot: 'Q',
    title: 'Q 技 · 剑气拓界',
    badge: 'Q 范围 +28%',
    desc: '一技能[Q]作用范围扩大 28%，横扫更广敌阵。',
    mobileTitle: '一技能 · 剑气拓界',
    mobileBadge: '一技能范围 +28%',
    mobileDesc: '一技能作用范围扩大 28%，横扫更广敌阵。',
    accentHex: '#5ce8d8',
    apply: (s) => { s.qAreaMult = Number((s.qAreaMult + 0.28).toFixed(2)); },
  },
  {
    id: 'lv_e_dmg',
    slot: 'E',
    title: 'E 技 · 镇岳重击',
    badge: 'E 伤害 +28%',
    desc: '二技能[E]爆发伤害提高 28%，清场与群控威力倍增。',
    mobileTitle: '二技能 · 镇岳重击',
    mobileBadge: '二技能伤害 +28%',
    mobileDesc: '二技能爆发伤害提高 28%，清场与群控威力倍增。',
    accentHex: '#b88cff',
    apply: (s) => { s.eDmgMult = Number((s.eDmgMult + 0.28).toFixed(2)); },
  },
  {
    id: 'lv_e_area',
    slot: 'E',
    title: 'E 技 · 剑阵扩张',
    badge: 'E 范围 +30%',
    desc: '二技能[E]阵法覆盖范围扩大 30%，轻松囊括全场妖众。',
    mobileTitle: '二技能 · 剑阵扩张',
    mobileBadge: '二技能范围 +30%',
    mobileDesc: '二技能阵法覆盖范围扩大 30%，轻松囊括全场妖众。',
    accentHex: '#b88cff',
    apply: (s) => { s.eAreaMult = Number((s.eAreaMult + 0.30).toFixed(2)); },
  },
  {
    id: 'lv_e_cd',
    slot: 'E',
    title: 'E 技 · 灵脉疾涌',
    badge: 'E 冷却 -22%',
    desc: '二技能[E]冷却缩减 22%，大幅加快范围技能循环。',
    mobileTitle: '二技能 · 灵脉疾涌',
    mobileBadge: '二技能冷却 -22%',
    mobileDesc: '二技能冷却缩减 22%，大幅加快范围技能循环。',
    accentHex: '#b88cff',
    apply: (s) => { s.eCdMult = Math.max(0.45, Number((s.eCdMult * 0.78).toFixed(2))); },
  },
  {
    id: 'lv_r_dmg',
    slot: 'R',
    title: 'R 技 · 绝巅奥义',
    badge: 'R 伤害 +34%',
    desc: '终极奥义[R]爆发伤害提高 34%，对首领一锤定音。',
    mobileTitle: '终极奥义 · 绝巅威能',
    mobileBadge: '奥义伤害 +34%',
    mobileDesc: '终极奥义爆发伤害提高 34%，对首领一锤定音。',
    accentHex: '#f6c860',
    apply: (s) => { s.rDmgMult = Number((s.rDmgMult + 0.34).toFixed(2)); },
  },
  {
    id: 'lv_r_cd',
    slot: 'R',
    title: 'R 技 · 天威再临',
    badge: 'R 冷却 -24% · 范围+20%',
    desc: '终极奥义[R]冷却缩减 24%，作用半径额外扩大 20%。',
    mobileTitle: '终极奥义 · 天威再临',
    mobileBadge: '奥义冷却 -24% · 范围+20%',
    mobileDesc: '终极奥义冷却缩减 24%，作用半径额外扩大 20%。',
    accentHex: '#f6c860',
    apply: (s) => {
      s.rCdMult = Math.max(0.45, Number((s.rCdMult * 0.76).toFixed(2)));
      s.rAreaMult = Number((s.rAreaMult + 0.2).toFixed(2));
    },
  },
  {
    id: 'lv_elem_fire',
    slot: 'A',
    title: '普攻 · 烈火附魔',
    badge: '普攻 +18% · 附【火】',
    desc: '普攻伤害 +18%，并附带【火】灵气，易与水/木触发蒸腾与燃烧。',
    mobileTitle: '普攻 · 烈火附魔',
    mobileBadge: '普攻 +18% · 附【火】',
    mobileDesc: '普攻伤害 +18%，并附带【火】灵气，易与水/木触发蒸腾与燃烧。',
    accentHex: '#ff8a4c',
    apply: (s) => {
      s.basicDmgMult = Number((s.basicDmgMult + 0.18).toFixed(2));
      s.bonusElement = 'fire';
    },
  },
  {
    id: 'lv_elem_thunder',
    slot: 'A',
    title: '普攻 · 惊雷附魔',
    badge: '普攻 +18% · 附【雷】',
    desc: '普攻伤害 +18%，并附带【雷】灵气，易与水/金触发感电与磁暴。',
    mobileTitle: '普攻 · 惊雷附魔',
    mobileBadge: '普攻 +18% · 附【雷】',
    mobileDesc: '普攻伤害 +18%，并附带【雷】灵气，易与水/金触发感电与磁暴。',
    accentHex: '#c68cff',
    apply: (s) => {
      s.basicDmgMult = Number((s.basicDmgMult + 0.18).toFixed(2));
      s.bonusElement = 'thunder';
    },
  },
];

export function resolveInRunUpgradeCardForPlatform(card: InRunUpgradeCard): InRunUpgradeCard {
  if (!getActivePlatformProfile().isMobile) return card;
  return {
    ...card,
    title: card.mobileTitle ?? card.title,
    badge: card.mobileBadge ?? card.badge,
    desc: card.mobileDesc ?? card.desc,
  };
}

export function grantInRunXp(state: InRunUpgradeState, amount: number): boolean {
  if (state.level >= MAX_INRUN_LEVEL || amount <= 0) return false;
  state.xp += amount;
  if (state.xp >= state.nextLevelXp) {
    state.xp -= state.nextLevelXp;
    state.level += 1;
    state.nextLevelXp = Math.round(90 + (state.level - 1) * 55);
    return true;
  }
  return false;
}

/** Picks 3 distinct Q/E/R/A choices for an in-run level up, formatted for the active platform. */
export function rollInRunUpgradeChoices(rng: () => number): InRunUpgradeCard[] {
  const bySlot: Record<InRunSkillSlot, InRunUpgradeCard[]> = { Q: [], E: [], R: [], A: [] };
  for (const c of INRUN_UPGRADE_POOL) bySlot[c.slot].push(c);
  const pickOne = (list: InRunUpgradeCard[]) => list[Math.floor(rng() * list.length) % list.length];
  const choices: InRunUpgradeCard[] = [
    resolveInRunUpgradeCardForPlatform(pickOne(bySlot.Q)),
    resolveInRunUpgradeCardForPlatform(pickOne(bySlot.E)),
    resolveInRunUpgradeCardForPlatform(pickOne(rng() < 0.65 ? bySlot.R : bySlot.A)),
  ];
  return choices;
}
