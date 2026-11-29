import type { ElementType } from './ElementalSystem';
import type { MaterialId } from './AlchemyCraftData';

export type SpiritPetId = 'pet_qingluan' | 'pet_jiuwei' | 'pet_xuangui';

export interface SpiritPetDef {
  id: SpiritPetId;
  name: string;
  title: string;
  element: ElementType;
  icon: string;
  accentHex: string;
  bodyHex: string;
  glowHex: string;
  unlockCostJade: number;
  lootRadius: number;
  assistIntervalSec: number;
  assistDamageScale: number;
  baseAtkPct: number;
  baseHpBonus: number;
  baseCritRate: number;
  baseSpeedPct: number;
  perLevelAtkPct: number;
  perLevelHpBonus: number;
  desc: string;
}

export const MAX_PET_LEVEL = 15;

export const SPIRIT_PETS: SpiritPetDef[] = [
  {
    id: 'pet_qingluan',
    name: '青鸾灵雏',
    title: '御风雷羽 · 初始灵宠',
    element: 'thunder',
    icon: '🐦',
    accentHex: '#68e6dc',
    bodyHex: '#35c6be',
    glowHex: '#94f7ff',
    unlockCostJade: 0,
    lootRadius: 8.2,
    assistIntervalSec: 4.0,
    assistDamageScale: 0.42,
    baseAtkPct: 0.04,
    baseHpBonus: 18,
    baseCritRate: 0.02,
    baseSpeedPct: 0.05,
    perLevelAtkPct: 0.012,
    perLevelHpBonus: 8,
    desc: '栖于蜀山云松的雷羽灵雏，自动拾取 8.2m 内掉落，每 4 秒发射【雷】灵羽助攻。',
  },
  {
    id: 'pet_jiuwei',
    name: '九尾小狐',
    title: '青丘赤灵 · 暴击助战',
    element: 'fire',
    icon: '🦊',
    accentHex: '#ff8a5c',
    bodyHex: '#f26b44',
    glowHex: '#ffd08a',
    unlockCostJade: 380,
    lootRadius: 9.2,
    assistIntervalSec: 3.4,
    assistDamageScale: 0.52,
    baseAtkPct: 0.07,
    baseHpBonus: 14,
    baseCritRate: 0.06,
    baseSpeedPct: 0.06,
    perLevelAtkPct: 0.015,
    perLevelHpBonus: 7,
    desc: '通灵赤焰小狐，自动拾取 9.2m 掉落并频繁吐出【火】灵球，助主轻松触发蒸腾与燃烧。',
  },
  {
    id: 'pet_xuangui',
    name: '玄霜灵龟',
    title: '北溟镇水 · 护主灵兽',
    element: 'water',
    icon: '🐢',
    accentHex: '#72bfff',
    bodyHex: '#3d82cc',
    glowHex: '#a8e2ff',
    unlockCostJade: 420,
    lootRadius: 8.0,
    assistIntervalSec: 4.4,
    assistDamageScale: 0.38,
    baseAtkPct: 0.04,
    baseHpBonus: 48,
    baseCritRate: 0.02,
    baseSpeedPct: 0.03,
    perLevelAtkPct: 0.01,
    perLevelHpBonus: 16,
    desc: '承载水灵生机的玄霜幼龟，每隔 4.4 秒射出【水】寒玉并为主人回复少量气血护体。',
  },
];

export const SPIRIT_PET_MAP: Record<SpiritPetId, SpiritPetDef> = Object.fromEntries(
  SPIRIT_PETS.map((p) => [p.id, p]),
) as Record<SpiritPetId, SpiritPetDef>;

export const PET_FEED_XP_MAP: Partial<Record<MaterialId, number>> = {
  mat_lingzhi: 30,
  mat_yaodan: 45,
  mat_xuelian: 65,
  mat_xuantie: 40,
  mat_yinhun: 80,
  mat_longlin: 150,
};

export interface SpiritPetSaveState {
  activePetId: SpiritPetId;
  unlockedIds: SpiritPetId[];
  levels: Record<SpiritPetId, number>;
  xp: Record<SpiritPetId, number>;
}

export function createDefaultPetState(): SpiritPetSaveState {
  return {
    activePetId: 'pet_qingluan',
    unlockedIds: ['pet_qingluan'],
    levels: { pet_qingluan: 1, pet_jiuwei: 1, pet_xuangui: 1 },
    xp: { pet_qingluan: 0, pet_jiuwei: 0, pet_xuangui: 0 },
  };
}

export function getPetXpForNextLevel(level: number): number {
  return 60 + Math.max(0, level - 1) * 45;
}

export function computeSpiritPetBonuses(state: SpiritPetSaveState): {
  pet: SpiritPetDef;
  level: number;
  atkPct: number;
  hpBonus: number;
  critRate: number;
  speedPct: number;
  assistDamageScale: number;
  lootRadius: number;
} {
  const pet = SPIRIT_PET_MAP[state.activePetId] ?? SPIRIT_PETS[0];
  const level = Math.max(1, Math.min(MAX_PET_LEVEL, state.levels[pet.id] ?? 1));
  const extra = level - 1;
  return {
    pet,
    level,
    atkPct: Number((pet.baseAtkPct + extra * pet.perLevelAtkPct).toFixed(3)),
    hpBonus: Math.round(pet.baseHpBonus + extra * pet.perLevelHpBonus),
    critRate: Number((pet.baseCritRate + extra * 0.004).toFixed(3)),
    speedPct: Number((pet.baseSpeedPct + extra * 0.004).toFixed(3)),
    assistDamageScale: Number((pet.assistDamageScale + extra * 0.04).toFixed(2)),
    lootRadius: Number((pet.lootRadius + extra * 0.25).toFixed(1)),
  };
}
