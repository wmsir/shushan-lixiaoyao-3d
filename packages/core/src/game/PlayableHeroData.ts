import type { HeroSkinVisual, WeaponVisual } from './EquipmentData';
import type { ElementType } from './ElementalSystem';

export type PlayableHeroId = 'xiaoyao' | 'linger' | 'yueru' | 'xuanying';

export interface HeroSkillSpec {
  key: 'Q' | 'E' | 'R';
  name: string;
  shortName: string;
  desc: string;
  cost: number;
  cd: number;
  element: ElementType;
  damageMult: number;
  radius: number;
  vfxColor: [number, number, number];
  behavior:
    | 'flying_sword'
    | 'frost_barrage'
    | 'seven_blade_fan'
    | 'shadow_blink_strike'
    | 'myriad_swords'
    | 'thunder_storm'
    | 'dragon_pierce'
    | 'shadow_whirl'
    | 'heaven_sword'
    | 'nuwa_tempest'
    | 'fortune_nova'
    | 'phantom_omnislash';
}

export interface PlayableHeroDef {
  id: PlayableHeroId;
  name: string;
  title: string;
  roleTag: string;
  monogram: string;
  weaponTitle: string;
  accentHex: string;
  isRanged: boolean;
  basicElement: ElementType;
  hpMult: number;
  atkMult: number;
  speedMult: number;
  critRateBonus: number;
  critDmgBonus: number;
  spiritRegenMult: number;
  attackRange: number;
  passiveName: string;
  passiveDesc: string;
  summary: string;
  qSkill: HeroSkillSpec;
  eSkill: HeroSkillSpec;
  rSkill: HeroSkillSpec;
  defaultSkinVisual: HeroSkinVisual;
  defaultWeaponVisual: WeaponVisual;
}

export const PLAYABLE_HEROES: PlayableHeroDef[] = [
  {
    id: 'xiaoyao',
    name: '李逍遥',
    title: '蜀山剑仙 · 逍遥游',
    roleTag: '全能剑修 · 金雷',
    monogram: '李',
    weaponTitle: '蜀山仙剑',
    accentHex: '#4cd9d0',
    isRanged: false,
    basicElement: 'metal',
    hpMult: 1.0,
    atkMult: 1.0,
    speedMult: 1.0,
    critRateBonus: 0,
    critDmgBonus: 0,
    spiritRegenMult: 1.0,
    attackRange: 3.55,
    passiveName: '逍遥剑心',
    passiveDesc: '完美弹反回复额外 18 真气与 10 剑意，三印连携可释放「万剑归宗」。',
    summary: '攻守兼备的蜀山少侠，兼修御剑追影、万剑镇岳与天剑降世，适合全场景开荒与弹反破招。',
    qSkill: {
      key: 'Q',
      name: '御剑术 · 追影',
      shortName: '御剑',
      desc: '祭出穿透飞剑附着【金】并挂印，二段御影突袭高破势。',
      cost: 22,
      cd: 4.5,
      element: 'metal',
      damageMult: 1.0,
      radius: 2.2,
      vfxColor: [0.45, 2.2, 2.1],
      behavior: 'flying_sword',
    },
    eSkill: {
      key: 'E',
      name: '万剑诀 · 镇岳',
      shortName: '万剑',
      desc: '召唤蜀山剑阵倾泻周身剑雨，附着【雷】并大范围压制破韧。',
      cost: 34,
      cd: 7.5,
      element: 'thunder',
      damageMult: 1.0,
      radius: 5.6,
      vfxColor: [0.55, 2.0, 2.4],
      behavior: 'myriad_swords',
    },
    rSkill: {
      key: 'R',
      name: '天剑降世',
      shortName: '天剑',
      desc: '引九霄天剑贯地，附着【金】造成毁天灭地范围斩击。',
      cost: 0,
      cd: 14.0,
      element: 'metal',
      damageMult: 1.0,
      radius: 7.5,
      vfxColor: [2.4, 1.9, 0.55],
      behavior: 'heaven_sword',
    },
    defaultSkinVisual: {
      primaryHex: '#1f4f63',
      robeInnerHex: '#e6eff4',
      secondaryHex: '#172838',
      sheenHex: '#4cd9d0',
      accentHex: '#e2bc6b',
      trimHex: '#d9b56a',
      bronzeHex: '#9d7c43',
    },
    defaultWeaponVisual: {
      steelHex: '#d5e7f2',
      glowHex: '#5be6dc',
      emissiveHex: '#2ca9a2',
      trailCore: [0.7, 2.4, 2.3],
      trailEdge: [0.22, 1.1, 1.55],
    },
  },
  {
    id: 'linger',
    name: '赵灵儿',
    title: '女娲后人 · 圣灵法师',
    roleTag: '远程咒术 · 水雷',
    monogram: '灵',
    weaponTitle: '天蛇灵杖',
    accentHex: '#67c8ff',
    isRanged: true,
    basicElement: 'water',
    hpMult: 0.92,
    atkMult: 1.06,
    speedMult: 0.98,
    critRateBonus: 0.04,
    critDmgBonus: 0.1,
    spiritRegenMult: 1.28,
    attackRange: 9.2,
    passiveName: '女娲圣灵',
    passiveDesc: '普攻释放远程水灵法球；回气速度 +28%，触发五行元素反应伤害额外 +35%。',
    summary: '远程水雷元素大法师，先手【风雪冰天】挂水减速，接【雷动九天】稳定触发全屏感电连锁。',
    qSkill: {
      key: 'Q',
      name: '风雪冰天',
      shortName: '风雪',
      desc: '齐射三道玄冰水灵飞刃，附着【水】并减速命中妖魔。',
      cost: 20,
      cd: 4.0,
      element: 'water',
      damageMult: 1.08,
      radius: 3.4,
      vfxColor: [0.45, 1.85, 2.6],
      behavior: 'frost_barrage',
    },
    eSkill: {
      key: 'E',
      name: '雷动九天',
      shortName: '九雷',
      desc: '唤出五道天穹落雷轰击周围敌阵，附着【雷】强力引爆感电连锁。',
      cost: 32,
      cd: 6.8,
      element: 'thunder',
      damageMult: 1.15,
      radius: 6.8,
      vfxColor: [1.55, 1.05, 2.6],
      behavior: 'thunder_storm',
    },
    rSkill: {
      key: 'R',
      name: '五气朝元 · 梦蛇',
      shortName: '梦蛇',
      desc: '展开圣灵水雷法阵轰碎周身妖邪，同时回复 32% 气血并获 25% 圣灵护盾。',
      cost: 0,
      cd: 13.5,
      element: 'water',
      damageMult: 1.12,
      radius: 8.2,
      vfxColor: [0.55, 2.35, 2.5],
      behavior: 'nuwa_tempest',
    },
    defaultSkinVisual: {
      primaryHex: '#f8fcff',
      robeInnerHex: '#f4f9ff',
      secondaryHex: '#64c8f8',
      sheenHex: '#8ceaff',
      accentHex: '#46e6d4',
      trimHex: '#c8e9ff',
      bronzeHex: '#f6d884',
    },
    defaultWeaponVisual: {
      steelHex: '#cbeeff',
      glowHex: '#7ad8ff',
      emissiveHex: '#2d9be8',
      trailCore: [0.6, 2.0, 2.7],
      trailEdge: [0.35, 1.1, 2.3],
    },
  },
  {
    id: 'yueru',
    name: '林月如',
    title: '林家堡千金 · 烈火剑鞭',
    roleTag: '高爆近战 · 火金',
    monogram: '月',
    weaponTitle: '越女金蛇剑',
    accentHex: '#f082a8',
    isRanged: false,
    basicElement: 'fire',
    hpMult: 0.96,
    atkMult: 1.08,
    speedMult: 1.08,
    critRateBonus: 0.14,
    critDmgBonus: 0.3,
    spiritRegenMult: 1.04,
    attackRange: 3.9,
    passiveName: '侠骨锐锋',
    passiveDesc: '暴击率 +14%、暴击伤害 +30%，普攻附带【火】灼热剑气，破甲极快。',
    summary: '高移速高暴击的江南女侠，善用【七诀剑气】与【斩龙诀】强突破盾，【乾坤一掷】豪气清场。',
    qSkill: {
      key: 'Q',
      name: '七诀剑气',
      shortName: '七诀',
      desc: '向前扇形挥出五道烈焰剑气波，附着【火】且暴击率额外 +20%。',
      cost: 22,
      cd: 4.2,
      element: 'fire',
      damageMult: 1.12,
      radius: 4.6,
      vfxColor: [2.6, 0.85, 0.45],
      behavior: 'seven_blade_fan',
    },
    eSkill: {
      key: 'E',
      name: '斩龙诀',
      shortName: '斩龙',
      desc: '疾闪 6.5m 穿刺贯穿路径敌阵，附着【金】并造成双倍破势破盾。',
      cost: 30,
      cd: 6.5,
      element: 'metal',
      damageMult: 1.24,
      radius: 3.4,
      vfxColor: [2.6, 1.5, 0.45],
      behavior: 'dragon_pierce',
    },
    rSkill: {
      key: 'R',
      name: '乾坤一掷',
      shortName: '乾坤',
      desc: '掷出漫天赤金剑雨与乾坤印轰爆敌阵，附着【火】对破盾/精英斩杀增伤 35%。',
      cost: 0,
      cd: 13.0,
      element: 'fire',
      damageMult: 1.25,
      radius: 7.8,
      vfxColor: [2.7, 1.05, 0.52],
      behavior: 'fortune_nova',
    },
    defaultSkinVisual: {
      primaryHex: '#fff4f6',
      robeInnerHex: '#fff0f4',
      secondaryHex: '#de486c',
      sheenHex: '#ff96b8',
      accentHex: '#ff7490',
      trimHex: '#f8cc64',
      bronzeHex: '#f0bc5e',
    },
    defaultWeaponVisual: {
      steelHex: '#ffd8e4',
      glowHex: '#ff7da4',
      emissiveHex: '#e2406c',
      trailCore: [2.7, 0.9, 1.2],
      trailEdge: [2.1, 0.35, 0.45],
    },
  },
  {
    id: 'xuanying',
    name: '玄影',
    title: '蜀山暗影 · 诡锋刺客',
    roleTag: '高机动刺客 · 木雷',
    monogram: '玄',
    weaponTitle: '玄影青锋',
    accentHex: '#56d6b0',
    isRanged: false,
    basicElement: 'wood',
    hpMult: 0.9,
    atkMult: 1.12,
    speedMult: 1.15,
    critRateBonus: 0.1,
    critDmgBonus: 0.22,
    spiritRegenMult: 1.12,
    attackRange: 3.5,
    passiveName: '暗影踏雪',
    passiveDesc: '移速 +15%，每次闪避后 2.6 秒内下一次攻击或技能必定暴击！',
    summary: '极速切入型蜀山刺客，【踏雪寻影】瞬切敌后挂木蚀，【流云影舞】与【影杀千重】连斩收割。',
    qSkill: {
      key: 'Q',
      name: '踏雪寻影',
      shortName: '寻影',
      desc: '瞬间闪现至最近目标背后斩出必中背刺，附着【木】并重置闪避步态。',
      cost: 20,
      cd: 3.8,
      element: 'wood',
      damageMult: 1.18,
      radius: 3.2,
      vfxColor: [0.45, 2.5, 1.35],
      behavior: 'shadow_blink_strike',
    },
    eSkill: {
      key: 'E',
      name: '流云影舞',
      shortName: '影舞',
      desc: '化作残影高速旋斩周身敌阵 4 段，附着【木】且每次暴击回气 6 点。',
      cost: 30,
      cd: 6.2,
      element: 'wood',
      damageMult: 1.16,
      radius: 4.8,
      vfxColor: [0.4, 2.35, 1.65],
      behavior: 'shadow_whirl',
    },
    rSkill: {
      key: 'R',
      name: '影杀千重',
      shortName: '千重',
      desc: '分出多道青影极速穿梭锁定周身妖魔连续斩杀，附着【雷】并触发 0.9s 无敌。',
      cost: 0,
      cd: 12.5,
      element: 'thunder',
      damageMult: 1.28,
      radius: 8.6,
      vfxColor: [0.45, 2.55, 2.1],
      behavior: 'phantom_omnislash',
    },
    defaultSkinVisual: {
      primaryHex: '#183735',
      robeInnerHex: '#d8f5ec',
      secondaryHex: '#0f1f22',
      sheenHex: '#56e6b8',
      accentHex: '#63f0c8',
      trimHex: '#80e6c4',
      bronzeHex: '#4f8c7a',
    },
    defaultWeaponVisual: {
      steelHex: '#c4f2e6',
      glowHex: '#52f0be',
      emissiveHex: '#1eb987',
      trailCore: [0.55, 2.6, 1.85],
      trailEdge: [0.15, 1.25, 0.95],
    },
  },
];

export const PLAYABLE_HERO_MAP: Record<PlayableHeroId, PlayableHeroDef> = Object.fromEntries(
  PLAYABLE_HEROES.map((h) => [h.id, h]),
) as Record<PlayableHeroId, PlayableHeroDef>;

export function getPlayableHeroDef(id?: string | null): PlayableHeroDef {
  if (id && id in PLAYABLE_HERO_MAP) {
    return PLAYABLE_HERO_MAP[id as PlayableHeroId];
  }
  return PLAYABLE_HERO_MAP.xiaoyao;
}
