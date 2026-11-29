import { SHOP_ITEMS, type EquipRarity } from './EquipmentData';
import { CRAFT_MATERIALS, ALCHEMY_ELIXIRS, type MaterialId } from './AlchemyCraftData';
import type { ElementType } from './ElementalSystem';

// ==================== 三卷仙域图鉴（妖物志 / 兵器谱 / 本草纲目） ====================

export interface BestiaryEntryDef {
  id: string;
  name: string;
  category: 'mob' | 'elite' | 'boss' | 'world_boss';
  element: ElementType;
  region: string;
  weakness: string;
  dropHint: string;
  matchTokens: string[];
}

export const BESTIARY_ENTRIES: BestiaryEntryDef[] = [
  { id: 'bst_blade', name: '玄铁魔兵', category: 'mob', element: 'metal', region: '翠竹峡谷 / 锁妖塔', weakness: '重劈前摇明显，完美弹反可直接破势处决', dropHint: '妖兽内丹 · 凡/灵品装备', matchTokens: ['魔兵', '刀妖', '剑傀', '山贼'] },
  { id: 'bst_caster', name: '幽冥玄道', category: 'mob', element: 'thunder', region: '剑冢 / 古地窟', weakness: '血量偏脆，用玄影【踏雪寻影】或飞剑先手打断', dropHint: '幽冥玄晶 · 灵石', matchTokens: ['玄道', '咒灵', '术士', '灵巫', '符师'] },
  { id: 'bst_elite', name: '血甲剑魔', category: 'elite', element: 'fire', region: '锁妖塔 / 九州怪营', weakness: '水系法术触发【蒸腾破甲】可大幅降低其减伤', dropHint: '赤炎玄铁 · 玄品神兵', matchTokens: ['剑魔', '魔将', '剑将', '护卫', '狱卒'] },
  { id: 'bst_boss1', name: '青竹山魈王', category: 'boss', element: 'wood', region: '第一章 · 翠竹峡谷', weakness: '火系剑气可引燃【火木·燃烧蔓延】快速破盾', dropHint: '青云剑意套 · 九叶灵芝', matchTokens: ['山魈', '竹林', '青云镇岳'] },
  { id: 'bst_boss2', name: '剑冢残魂尊', category: 'boss', element: 'metal', region: '第二章 · 古剑冢', weakness: '雷系技能触发【金雷·磁暴碎韧】迅速打满破势条', dropHint: '剑冢残锋套 · 赤炎玄铁', matchTokens: ['残魂', '残锋', '剑冢'] },
  { id: 'bst_boss3', name: '镇狱妖王', category: 'boss', element: 'thunder', region: '第三章 · 锁妖血塔', weakness: '连线聚灵柱阶段优先斩断灵柱即可令其陷入虚弱', dropHint: '锁妖玄武套 · 幽冥玄晶', matchTokens: ['镇狱', '锁妖', '玄煞'] },
  { id: 'bst_boss4', name: '赤焰炎魔尊', category: 'boss', element: 'fire', region: '第四章 · 熔火深渊', weakness: '赵灵儿水系【风雪冰天】克制极强，触发蒸腾破甲', dropHint: '赤焰焚天套 · 真龙逆鳞', matchTokens: ['炎魔', '焚天', '熔火'] },
  { id: 'bst_boss5', name: '太虚剑煞帝', category: 'boss', element: 'thunder', region: '第五章 · 太虚星海', weakness: '幻阵分身阶段识破金色真身一击破阵', dropHint: '太虚剑仙套 · 仙品神兵', matchTokens: ['太虚', '星穹', '雷帝', '剑祖'] },
  { id: 'bst_wb_peach', name: '翠崖古妖王', category: 'world_boss', element: 'wood', region: '九州 · 翠竹山间', weakness: '林月如火系七诀剑气轻松灼烧破甲', dropHint: '真龙逆鳞 · 祥云羊脂', matchTokens: ['wb_peach', '翠崖', '古妖'] },
  { id: 'bst_wb_grave', name: '黑风寨霸王', category: 'world_boss', element: 'metal', region: '九州 · 黑风古山寨', weakness: '闪避蓄力重击后反打，金雷磁暴破韧奇快', dropHint: '真龙逆鳞 · 赤炎玄铁', matchTokens: ['wb_grave', '黑风', '霸王'] },
  { id: 'bst_wb_lava', name: '熔谷赤龙王', category: 'world_boss', element: 'fire', region: '九州 · 赤焰熔谷', weakness: '水系法球高频触发蒸腾破甲，避开熔岩地火圈', dropHint: '真龙逆鳞 · 仙品宝匣', matchTokens: ['wb_lava', '赤龙', '熔谷'] },
  { id: 'bst_wb_crypt', name: '北溟幽冥帝', category: 'world_boss', element: 'water', region: '九州 · 幽冥古地窟', weakness: '雷系【雷动九天】触发感电连锁与天雷符克制', dropHint: '真龙逆鳞 · 幽冥玄晶', matchTokens: ['wb_crypt', '幽冥帝', '北溟'] },
];

export interface CodexSummary {
  bestiaryUnlocked: string[];
  bestiaryTotal: number;
  weaponUnlocked: string[];
  weaponTotal: number;
  herbalUnlocked: string[];
  herbalTotal: number;
  atkPctBonus: number;
  hpBonus: number;
  critRateBonus: number;
  spiritRegenBonus: number;
}

export function computeCodexSummary(opts: {
  defeatedBestiaryIds: string[];
  ownedItems: string[];
  inventoryTemplateIds: string[];
  materials: Record<string, number>;
  elixirsTaken: Record<string, number>;
  clearedStagesCount: number;
}): CodexSummary {
  const bestiarySet = new Set(opts.defeatedBestiaryIds);
  // Auto-sync chapter bosses already cleared in legacy saves
  if (opts.clearedStagesCount >= 1) bestiarySet.add('bst_blade');
  if (opts.clearedStagesCount >= 2) bestiarySet.add('bst_caster');
  if (opts.clearedStagesCount >= 4) bestiarySet.add('bst_elite');
  if (opts.clearedStagesCount >= 5) bestiarySet.add('bst_boss1');
  if (opts.clearedStagesCount >= 10) bestiarySet.add('bst_boss2');
  if (opts.clearedStagesCount >= 15) bestiarySet.add('bst_boss3');
  if (opts.clearedStagesCount >= 20) bestiarySet.add('bst_boss4');
  if (opts.clearedStagesCount >= 25) bestiarySet.add('bst_boss5');

  const gearPool = SHOP_ITEMS.filter((i) => i.category !== 'skin');
  const ownedSet = new Set([...opts.ownedItems, ...opts.inventoryTemplateIds]);
  const weaponUnlocked = gearPool.filter((i) => ownedSet.has(i.id)).map((i) => i.id);

  const herbalTotal = CRAFT_MATERIALS.length + ALCHEMY_ELIXIRS.length;
  const herbalUnlocked: string[] = [];
  for (const m of CRAFT_MATERIALS) {
    if ((opts.materials[m.id] ?? 0) > 0) herbalUnlocked.push(m.id);
  }
  for (const ex of ALCHEMY_ELIXIRS) {
    if ((opts.elixirsTaken[ex.id] ?? 0) > 0) herbalUnlocked.push(ex.id);
  }

  const bestiaryUnlocked = BESTIARY_ENTRIES.filter((b) => bestiarySet.has(b.id)).map((b) => b.id);

  // Page/volume mastery stat bonuses
  const atkPctBonus = Number((Math.floor(bestiaryUnlocked.length / 2) * 0.02 + (bestiaryUnlocked.length >= BESTIARY_ENTRIES.length ? 0.06 : 0)).toFixed(3));
  const critRateBonus = Number((Math.floor(weaponUnlocked.length / 4) * 0.015 + (weaponUnlocked.length >= gearPool.length ? 0.04 : 0)).toFixed(3));
  const hpBonus = Math.floor(weaponUnlocked.length / 3) * 12 + herbalUnlocked.length * 8 + (herbalUnlocked.length >= herbalTotal ? 45 : 0);
  const spiritRegenBonus = Number((Math.floor(herbalUnlocked.length / 3) * 0.03).toFixed(3));

  return {
    bestiaryUnlocked,
    bestiaryTotal: BESTIARY_ENTRIES.length,
    weaponUnlocked,
    weaponTotal: gearPool.length,
    herbalUnlocked,
    herbalTotal,
    atkPctBonus,
    hpBonus,
    critRateBonus,
    spiritRegenBonus,
  };
}

// ==================== 仙缘令 · 50 级赛季通行证 ====================

export const BATTLE_PASS_SEASON = {
  id: 'S1_TAIXU',
  name: 'S1 赛季 · 太虚问道令',
  durationWeeks: 6,
  maxLevel: 50,
  xpPerLevel: 100,
  finalSkinId: 'skin_taixu_xian',
  finalSkinName: '太虚仙尊袍',
};

export interface BattlePassTierReward {
  level: number;
  label: string;
  jade?: number;
  materialId?: MaterialId;
  materialQty?: number;
  gearRarity?: EquipRarity;
  skinId?: string;
  highlight?: boolean;
}

export const BATTLE_PASS_TIERS: BattlePassTierReward[] = Array.from({ length: 50 }, (_, idx) => {
  const level = idx + 1;
  if (level === 50) {
    return {
      level,
      label: '赛季限定皮肤【太虚仙尊袍】+ 600灵石',
      jade: 600,
      skinId: 'skin_taixu_xian',
      highlight: true,
    };
  }
  if (level === 40) {
    return { level, label: '仙品神兵宝匣 + 3 祥云羊脂', jade: 260, materialId: 'mat_yangzhi', materialQty: 3, gearRarity: 'legendary', highlight: true };
  }
  if (level === 30) {
    return { level, label: '玄品神装匣 + 2 真龙逆鳞', jade: 220, materialId: 'mat_longlin', materialQty: 2, gearRarity: 'epic', highlight: true };
  }
  if (level === 20) {
    return { level, label: '玄品装备匣 + 2 祥云羊脂', jade: 180, materialId: 'mat_yangzhi', materialQty: 2, gearRarity: 'epic', highlight: true };
  }
  if (level === 10) {
    return { level, label: '灵品装备匣 + 2 祥云羊脂', jade: 160, materialId: 'mat_yangzhi', materialQty: 2, gearRarity: 'rare', highlight: true };
  }
  if (level % 5 === 0) {
    return { level, label: `祥云羊脂 ×1 + ${110 + level * 2} 灵石`, jade: 110 + level * 2, materialId: 'mat_yangzhi', materialQty: 1, highlight: true };
  }
  const mats: MaterialId[] = ['mat_lingzhi', 'mat_yaodan', 'mat_xuelian', 'mat_xuantie', 'mat_yinhun'];
  const mat = mats[idx % mats.length];
  const matLabel = CRAFT_MATERIALS.find((m) => m.id === mat)?.shortName ?? '灵材';
  const jade = 65 + Math.floor(level / 5) * 12;
  return {
    level,
    label: `${jade} 灵石 + ${matLabel} ×2`,
    jade,
    materialId: mat,
    materialQty: 2,
  };
});

export interface BattlePassSaveState {
  seasonId: string;
  xp: number;
  claimedLevels: number[];
}

export function createDefaultBattlePassState(): BattlePassSaveState {
  return {
    seasonId: BATTLE_PASS_SEASON.id,
    xp: 0,
    claimedLevels: [],
  };
}

export function getBattlePassLevel(xp: number): { level: number; currentXp: number; nextXp: number } {
  const rawLv = Math.floor(Math.max(0, xp) / BATTLE_PASS_SEASON.xpPerLevel) + 1;
  const level = Math.min(BATTLE_PASS_SEASON.maxLevel, rawLv);
  const currentXp = level >= BATTLE_PASS_SEASON.maxLevel ? BATTLE_PASS_SEASON.xpPerLevel : Math.max(0, xp) % BATTLE_PASS_SEASON.xpPerLevel;
  return { level, currentXp, nextXp: BATTLE_PASS_SEASON.xpPerLevel };
}
