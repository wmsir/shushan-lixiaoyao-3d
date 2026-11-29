export type ElementType = 'metal' | 'wood' | 'water' | 'fire' | 'thunder';

export type ElementalReactionId =
  | 'electro_charged'
  | 'burning_spread'
  | 'vaporize_sunder'
  | 'superconduct_shatter'
  | 'spirit_bloom'
  | 'molten_strike';

export interface ElementMeta {
  id: ElementType;
  name: string;
  icon: string;
  colorHex: string;
  vfxColor: [number, number, number];
}

export const ELEMENT_META: Record<ElementType, ElementMeta> = {
  metal: {
    id: 'metal',
    name: '金',
    icon: '⚔',
    colorHex: '#f6d272',
    vfxColor: [2.5, 2.05, 0.72],
  },
  wood: {
    id: 'wood',
    name: '木',
    icon: '🌿',
    colorHex: '#56e69a',
    vfxColor: [0.55, 2.4, 1.25],
  },
  water: {
    id: 'water',
    name: '水',
    icon: '💧',
    colorHex: '#63cbff',
    vfxColor: [0.45, 1.85, 2.65],
  },
  fire: {
    id: 'fire',
    name: '火',
    icon: '🔥',
    colorHex: '#ff7c4c',
    vfxColor: [2.65, 0.95, 0.4],
  },
  thunder: {
    id: 'thunder',
    name: '雷',
    icon: '⚡',
    colorHex: '#c68cff',
    vfxColor: [1.75, 1.05, 2.65],
  },
};

export interface ElementalReactionOutcome {
  id: ElementalReactionId;
  title: string;
  desc: string;
  colorHex: string;
  vfxColor: [number, number, number];
  /** Direct multiplicative bonus applied to the triggering hit (1.0 = no extra mult) */
  hitDamageMult: number;
  /** Flat bonus reaction damage scaled by attacker base damage */
  bonusDamageRatio: number;
  /** Extra poise damage dealt on reaction */
  bonusPoise: number;
  /** Chain lightning / AoE spread radius (0 if single target) */
  aoeRadius: number;
  /** Apply armor sunder (+25% dmg taken) seconds */
  sunderSec: number;
  /** Apply burning DoT seconds */
  burnSec: number;
  /** Hero heal percentage on Spirit Bloom */
  heroHealPct: number;
}

const REACTION_TABLE: Record<ElementalReactionId, ElementalReactionOutcome> = {
  electro_charged: {
    id: 'electro_charged',
    title: '雷水 · 感电连锁',
    desc: '高压雷弧在 5.8m 内敌群间连锁跳转并附加高额破韧',
    colorHex: '#b89cff',
    vfxColor: [1.55, 1.35, 2.75],
    hitDamageMult: 1.18,
    bonusDamageRatio: 0.58,
    bonusPoise: 42,
    aoeRadius: 5.8,
    sunderSec: 0,
    burnSec: 0,
    heroHealPct: 0,
  },
  burning_spread: {
    id: 'burning_spread',
    title: '火木 · 燃烧蔓延',
    desc: '烈焰引燃草木，持续灼烧 4.5s 并向周围 5m 蔓延火势',
    colorHex: '#ff8a48',
    vfxColor: [2.7, 1.15, 0.35],
    hitDamageMult: 1.15,
    bonusDamageRatio: 0.42,
    bonusPoise: 24,
    aoeRadius: 5.0,
    sunderSec: 0,
    burnSec: 4.5,
    heroHealPct: 0,
  },
  vaporize_sunder: {
    id: 'vaporize_sunder',
    title: '水火 · 蒸腾破甲',
    desc: '炙热蒸汽爆裂，本次伤害 1.55x 并破甲易伤 +25%（6s）',
    colorHex: '#ffbe66',
    vfxColor: [2.5, 1.9, 1.15],
    hitDamageMult: 1.55,
    bonusDamageRatio: 0.32,
    bonusPoise: 36,
    aoeRadius: 3.4,
    sunderSec: 6.0,
    burnSec: 0,
    heroHealPct: 0,
  },
  superconduct_shatter: {
    id: 'superconduct_shatter',
    title: '金雷 · 磁暴碎韧',
    desc: '金雷共振引发磁暴震波，造成巨额破势（+65）与破甲',
    colorHex: '#ffe078',
    vfxColor: [2.45, 2.1, 1.1],
    hitDamageMult: 1.22,
    bonusDamageRatio: 0.46,
    bonusPoise: 65,
    aoeRadius: 4.8,
    sunderSec: 4.5,
    burnSec: 0,
    heroHealPct: 0,
  },
  spirit_bloom: {
    id: 'spirit_bloom',
    title: '木水 · 灵生绽放',
    desc: '水木相生绽放青莲爆裂伤害，并为主角回复 6% 气血',
    colorHex: '#5ef2bd',
    vfxColor: [0.45, 2.55, 1.85],
    hitDamageMult: 1.15,
    bonusDamageRatio: 0.52,
    bonusPoise: 28,
    aoeRadius: 4.8,
    sunderSec: 0,
    burnSec: 0,
    heroHealPct: 0.06,
  },
  molten_strike: {
    id: 'molten_strike',
    title: '火金 · 熔金破罡',
    desc: '烈火熔金洞穿玄甲，造成无视防御的 1.32x 穿透爆发',
    colorHex: '#ffaa58',
    vfxColor: [2.7, 1.45, 0.45],
    hitDamageMult: 1.32,
    bonusDamageRatio: 0.44,
    bonusPoise: 46,
    aoeRadius: 3.2,
    sunderSec: 4.0,
    burnSec: 2.5,
    heroHealPct: 0,
  },
};

export const ELEMENTAL_REACTION_LIST: ElementalReactionOutcome[] = Object.values(REACTION_TABLE);

/**
 * Checks whether applying `incoming` onto `existing` triggers a Five-Element Reaction.
 * Returns the reaction definition (consuming both auras) or null (refresh/apply `incoming`).
 */
export function resolveElementalReaction(
  existing: ElementType | null | undefined,
  incoming: ElementType,
): ElementalReactionOutcome | null {
  if (!existing || existing === incoming) return null;
  const pair = [existing, incoming].sort().join('+');
  if (pair === 'thunder+water') return REACTION_TABLE.electro_charged;
  if (pair === 'fire+wood') return REACTION_TABLE.burning_spread;
  if (pair === 'fire+water') return REACTION_TABLE.vaporize_sunder;
  if (pair === 'metal+thunder') return REACTION_TABLE.superconduct_shatter;
  if (pair === 'water+wood') return REACTION_TABLE.spirit_bloom;
  if (pair === 'fire+metal') return REACTION_TABLE.molten_strike;
  return null;
}

/** Maps enemy affixes / stage hazards to natural elemental sources. */
export function getAffixNaturalElement(affix?: string): ElementType | null {
  if (affix === 'storm') return 'thunder';
  if (affix === 'vampiric') return 'wood';
  if (affix === 'ironclad') return 'metal';
  if (affix === 'swift') return 'water';
  return null;
}
