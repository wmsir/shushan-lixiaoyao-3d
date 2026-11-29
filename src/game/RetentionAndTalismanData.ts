/**
 * v1.70 Gameplay & Retention Systems Data:
 * - Summoner Skills / 随身法宝 (4 talismans: 缩地成寸 / 清心咒 / 天雷符 / 护体金光)
 * - Kill-Streak Announcer / 击杀播报 (首血斩妖 / 双杀 / 三连斩 / 四方诛邪 / 一剑破军)
 * - Quick Chat & Emotes / 快捷语与表情 (8 Xianxia quick messages synced across online rooms)
 * - 7-Day Looping Check-In / 七日循环签到
 * - Daily Commissions / 每日委托 (4 date-seeded tasks: 采药 / 清剿怪营 / 护送商队 / 寻物伏魔)
 * - Daily Activity Milestone Chests / 活跃度宝箱 (20 / 50 / 100)
 */

import type { EquipRarity } from './EquipmentData';
import type { MaterialId, WorldRegionId } from './OpenWorldData';

// =========================================================================
// 1. 随身法宝（召唤师技能）
// =========================================================================
export type TalismanId = 'blink' | 'cleanse' | 'thunder' | 'aegis';

export interface TalismanDef {
  id: TalismanId;
  name: string;
  shortName: string;
  glyph: string;
  tag: string;
  cooldownSec: number;
  accentHex: string;
  desc: string;
  detail: string;
}

export const TALISMAN_DEFS: TalismanDef[] = [
  {
    id: 'blink',
    name: '缩地成寸',
    shortName: '闪现',
    glyph: '瞬',
    tag: '位移逃生 · 突进追击',
    cooldownSec: 16,
    accentHex: '#48f0dc',
    desc: '瞬移 7.5m + 0.28s 无敌帧',
    detail: '沿当前移动或剑锋方向瞬间掠出 7.5 米，留下青霄剑影并获得 0.28 秒无敌，自动避让地形障碍。',
  },
  {
    id: 'cleanse',
    name: '清心咒',
    shortName: '解控',
    glyph: '清',
    tag: '解控霸体 · 应急回春',
    cooldownSec: 20,
    accentHex: '#7ef8a8',
    desc: '立即解控 + 2.6s 霸体 + 回血18%',
    detail: '即刻驱散受击硬直与控制状态，获得 2.6 秒免疫击退霸体，并立即回复 18% 最大气血与 20 点真气。',
  },
  {
    id: 'thunder',
    name: '天雷符',
    shortName: '天雷',
    glyph: '雷',
    tag: '精英斩杀 · 破盾真伤',
    cooldownSec: 18,
    accentHex: '#ffd864',
    desc: '锁定精英/首领降下真伤天雷',
    detail: '召请九天玄雷自动劈击最近精英或首领（无则锁最近妖魔），造成高额无视防御真伤，对精英与首领额外+50%伤害与破势。',
  },
  {
    id: 'aegis',
    name: '护体金光',
    shortName: '金盾',
    glyph: '盾',
    tag: '厚盾承伤 · 震退群魔',
    cooldownSec: 22,
    accentHex: '#ffbe55',
    desc: '35% 气血金盾 (6s) + 震退周围敌人',
    detail: '以蜀山金光凝结相当于最大生命 35% 的护盾（持续 6 秒），同时震退周围 4.2 米内妖魔并打断普通攻势。',
  },
];

export const TALISMAN_MAP: Record<TalismanId, TalismanDef> = Object.fromEntries(
  TALISMAN_DEFS.map((t) => [t.id, t]),
) as Record<TalismanId, TalismanDef>;

export const DEFAULT_TALISMAN_ID: TalismanId = 'blink';

// =========================================================================
// 2. 击杀播报（连杀计时窗口）
// =========================================================================
export interface KillStreakInfo {
  tier: 'firstBlood' | 'double' | 'triple' | 'quadra' | 'penta';
  title: string;
  subtitle: string;
  voiceLine: string;
  accentHex: string;
  streakCount: number;
}

export const KILL_STREAK_WINDOW_SEC = 7.5;

export function resolveKillStreakInfo(streakCount: number, isFirstKillInRun: boolean): KillStreakInfo | null {
  if (streakCount >= 5) {
    return {
      tier: 'penta',
      title: streakCount === 5 ? '一 剑 破 军' : `一 剑 破 军 · ${streakCount} 连 斩`,
      subtitle: '五杀超神 · 剑威震九州',
      voiceLine: '剑气贯长虹，一剑破千军！',
      accentHex: '#ffd862',
      streakCount,
    };
  }
  if (streakCount === 4) {
    return {
      tier: 'quadra',
      title: '四 方 诛 邪',
      subtitle: '四连斩 · 剑势如潮',
      voiceLine: '四方妖邪，尽伏我剑下！',
      accentHex: '#ff9654',
      streakCount,
    };
  }
  if (streakCount === 3) {
    return {
      tier: 'triple',
      title: '三 连 斩',
      subtitle: '三才伏魔 · 势不可挡',
      voiceLine: '三连斩！剑意正盛！',
      accentHex: '#c884ff',
      streakCount,
    };
  }
  if (streakCount === 2) {
    return {
      tier: 'double',
      title: '双 杀',
      subtitle: '双剑合璧 · 斩妖除魔',
      voiceLine: '双杀！再来几个也不怕！',
      accentHex: '#56e6ff',
      streakCount,
    };
  }
  if (isFirstKillInRun && streakCount === 1) {
    return {
      tier: 'firstBlood',
      title: '首 血 斩 妖',
      subtitle: '一剑开锋 · 旗开得胜',
      voiceLine: '首血斩妖，好戏才刚开始！',
      accentHex: '#66f0b4',
      streakCount: 1,
    };
  }
  return null;
}

// =========================================================================
// 3. 快捷语与表情（8 条，支持联机气泡同步）
// =========================================================================
export interface QuickChatPreset {
  id: string;
  emoji: string;
  text: string;
  tone: 'gold' | 'jade' | 'crimson' | 'cyan';
}

export const QUICK_CHAT_PRESETS: QuickChatPreset[] = [
  { id: 'gather', emoji: '⚔', text: '集合！', tone: 'gold' },
  { id: 'help', emoji: '🆘', text: '救我！', tone: 'crimson' },
  { id: 'nice', emoji: '👏', text: '好剑法！', tone: 'jade' },
  { id: 'careful', emoji: '⚠', text: '小心大招！', tone: 'crimson' },
  { id: 'focus', emoji: '🎯', text: '集火首领！', tone: 'gold' },
  { id: 'thanks', emoji: '🙏', text: '谢了道友！', tone: 'cyan' },
  { id: 'steady', emoji: '🛡', text: '稳住别浪！', tone: 'cyan' },
  { id: 'break', emoji: '🔥', text: '一剑破军！', tone: 'gold' },
];

export const QUICK_CHAT_MAP: Record<string, QuickChatPreset> = Object.fromEntries(
  QUICK_CHAT_PRESETS.map((p) => [p.id, p]),
);

// =========================================================================
// 4. 本地日期键与七日循环签到
// =========================================================================
export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface CheckInDayReward {
  day: number; // 1..7
  title: string;
  jade: number;
  materials?: Partial<Record<MaterialId, number>>;
  gearBoxRarity?: EquipRarity;
  desc: string;
}

export const CHECKIN_REWARDS: CheckInDayReward[] = [
  {
    day: 1,
    title: '初入山门礼',
    jade: 120,
    materials: { mat_lingzhi: 2 },
    desc: '灵石 +120 · 九叶灵芝 ×2',
  },
  {
    day: 2,
    title: '炼丹备战礼',
    jade: 160,
    materials: { mat_yaodan: 3 },
    desc: '灵石 +160 · 妖兽内丹 ×3',
  },
  {
    day: 3,
    title: '锻剑玄铁礼',
    jade: 200,
    materials: { mat_xuantie: 3 },
    desc: '灵石 +200 · 赤炎玄铁 ×3',
  },
  {
    day: 4,
    title: '天山冰莲礼',
    jade: 240,
    materials: { mat_xuelian: 2 },
    desc: '灵石 +240 · 天山雪莲 ×2',
  },
  {
    day: 5,
    title: '幽冥秘晶礼',
    jade: 280,
    materials: { mat_yinhun: 2 },
    desc: '灵石 +280 · 幽冥玄晶 ×2',
  },
  {
    day: 6,
    title: '真龙逆鳞礼',
    jade: 360,
    materials: { mat_longlin: 2 },
    desc: '灵石 +360 · 真龙逆鳞 ×2',
  },
  {
    day: 7,
    title: '七日仙品宝匣',
    jade: 500,
    gearBoxRarity: 'legendary',
    desc: '灵石 +500 · 必得仙品神兵宝匣 ×1',
  },
];

// =========================================================================
// 5. 每日活跃度宝箱（20 / 50 / 100）
// =========================================================================
export interface ActivityChestDef {
  threshold: 20 | 50 | 100;
  label: string;
  jade: number;
  materials?: Partial<Record<MaterialId, number>>;
  gearBoxRarity?: EquipRarity;
  desc: string;
}

export const ACTIVITY_CHESTS: ActivityChestDef[] = [
  {
    threshold: 20,
    label: '初阶活跃匣',
    jade: 100,
    materials: { mat_lingzhi: 2, mat_yaodan: 1 },
    desc: '灵石 +100 · 九叶灵芝 ×2 · 妖兽内丹 ×1',
  },
  {
    threshold: 50,
    label: '进阶活跃匣',
    jade: 200,
    materials: { mat_xuantie: 3, mat_xuelian: 2 },
    desc: '灵石 +200 · 赤炎玄铁 ×3 · 天山雪莲 ×2',
  },
  {
    threshold: 100,
    label: '圆满仙缘匣',
    jade: 360,
    materials: { mat_longlin: 1 },
    gearBoxRarity: 'epic',
    desc: '灵石 +360 · 真龙逆鳞 ×1 · 玄品/仙品神兵 ×1',
  },
];

// =========================================================================
// 6. 每日委托（每日 4 个，按日期种子确定性随机生成）
// =========================================================================
export type DailyCommissionKind = 'harvest' | 'camp' | 'escort' | 'hunt';

export interface DailyCommissionDef {
  id: string;
  kind: DailyCommissionKind;
  title: string;
  desc: string;
  target: number;
  rewardJade: number;
  activityPoints: number;
  materials?: Partial<Record<MaterialId, number>>;
  regionId?: WorldRegionId;
  targetId?: string;
  navX?: number;
  navZ?: number;
  navLabel?: string;
  escortEndX?: number;
  escortEndZ?: number;
  escortEndLabel?: string;
}

function hashDateSeed(dateKey: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 0x100000000;
  };
}

const HARVEST_POOL: Array<{
  title: string;
  desc: string;
  regionId: WorldRegionId;
  navX: number;
  navZ: number;
  navLabel: string;
  mat: MaterialId;
}> = [
  {
    title: '山间采药 · 采摘灵芝',
    desc: '前往九州仙域采集任意仙草或灵矿 2 次（推荐翠竹山间桃谷）。',
    regionId: 'peach',
    navX: 35,
    navZ: -36,
    navLabel: '溪桥碧涧九叶灵芝',
    mat: 'mat_lingzhi',
  },
  {
    title: '南冥采矿 · 赤炎玄铁',
    desc: '前往九州仙域采集任意仙草或矿脉 2 次（推荐赤焰炼器熔谷）。',
    regionId: 'lava',
    navX: -28,
    navZ: 36,
    navLabel: '熔谷渡口赤炎玄铁',
    mat: 'mat_xuantie',
  },
  {
    title: '九霄采莲 · 天山雪莲',
    desc: '前往九州仙域采集任意仙草或灵矿 2 次（推荐凌霄天庭云阶）。',
    regionId: 'star',
    navX: 27,
    navZ: 36,
    navLabel: '云阶玉露天山雪莲',
    mat: 'mat_xuelian',
  },
  {
    title: '北溟探晶 · 幽冥玄晶',
    desc: '前往九州仙域采集任意仙草或灵矿 2 次（推荐幽冥古地窟）。',
    regionId: 'crypt',
    navX: -10,
    navZ: -42,
    navLabel: '北溟古道幽冥玄晶',
    mat: 'mat_yinhun',
  },
];

const CAMP_POOL: Array<{
  campId: string;
  title: string;
  desc: string;
  regionId: WorldRegionId;
  navX: number;
  navZ: number;
  navLabel: string;
}> = [
  {
    campId: 'camp_peach',
    title: '肃清妖营 · 山间哨所',
    desc: '前往九州仙域清剿【山间游妖哨所】或任意 1 处怪营。',
    regionId: 'peach',
    navX: 38,
    navZ: -18,
    navLabel: '山间游妖哨所',
  },
  {
    campId: 'camp_grave',
    title: '破寨伏匪 · 黑风哨营',
    desc: '前往九州仙域清剿【黑风寨巡逻哨营】或任意 1 处怪营。',
    regionId: 'grave',
    navX: -38,
    navZ: -18,
    navLabel: '黑风寨巡逻哨营',
  },
  {
    campId: 'camp_lava',
    title: '涤荡熔谷 · 炼魔营地',
    desc: '前往九州仙域清剿【赤焰炼魔营地】或任意 1 处怪营。',
    regionId: 'lava',
    navX: -24,
    navZ: 46,
    navLabel: '赤焰炼魔营地',
  },
  {
    campId: 'camp_star',
    title: '剑挑天阶 · 御前天卫',
    desc: '前往九州仙域清剿【南天门御前天卫】或任意 1 处怪营。',
    regionId: 'star',
    navX: 34,
    navZ: 52,
    navLabel: '南天门御前天卫',
  },
  {
    campId: 'camp_crypt',
    title: '镇陵除煞 · 地窟阴兵',
    desc: '前往九州仙域清剿【地窟守陵阴兵】或任意 1 处怪营。',
    regionId: 'crypt',
    navX: 0,
    navZ: -47,
    navLabel: '地窟守陵阴兵',
  },
];

const ESCORT_POOL: Array<{
  title: string;
  desc: string;
  regionId: WorldRegionId;
  startX: number;
  startZ: number;
  startLabel: string;
  endX: number;
  endZ: number;
  endLabel: string;
}> = [
  {
    title: '护送商队 · 桃谷药商',
    desc: '前往东岳桃谷驿道接应蜀山药商，沿路击退伏兵护送返回蜀山云台。',
    regionId: 'peach',
    startX: 24,
    startZ: -20,
    startLabel: '蜀山药商车队(东岳)',
    endX: 4,
    endZ: -2,
    endLabel: '蜀山云台安全点',
  },
  {
    title: '护送商队 · 西陲铁商',
    desc: '前往西陲古道接应炼器商队，击退黑风截道妖兵并护送抵达云台。',
    regionId: 'grave',
    startX: -24,
    startZ: -20,
    startLabel: '蜀山炼器商队(西陲)',
    endX: -4,
    endZ: -2,
    endLabel: '蜀山云台安全点',
  },
  {
    title: '护送商队 · 南冥镖车',
    desc: '前往南冥官道护送玄铁镖车，沿途清剿伏击炎魔护送回蜀山云台。',
    regionId: 'lava',
    startX: -22,
    startZ: 22,
    startLabel: '南冥玄铁镖车',
    endX: -3,
    endZ: 5,
    endLabel: '蜀山云台安全点',
  },
];

const HUNT_POOL: Array<{
  title: string;
  desc: string;
  target: number;
  navX: number;
  navZ: number;
  navLabel: string;
}> = [
  {
    title: '九州巡剑 · 寻物除妖',
    desc: '在任意模式累计斩杀 6 名妖魔（九州大世界或主线关卡皆可）。',
    target: 6,
    navX: 38,
    navZ: -18,
    navLabel: '东岳巡妖点',
  },
  {
    title: '剑荡群魔 · 试锋斩煞',
    desc: '在任意模式累计斩杀 8 名妖魔，弘扬蜀山正气。',
    target: 8,
    navX: -38,
    navZ: -18,
    navLabel: '西陲巡妖点',
  },
  {
    title: '伏魔令 · 荡平妖邪',
    desc: '在任意模式累计斩杀 6 名妖魔，收集妖魔遗落的剑阁信物。',
    target: 6,
    navX: 0,
    navZ: -47,
    navLabel: '北溟古道',
  },
];

export function generateDailyCommissions(dateKey: string): DailyCommissionDef[] {
  const rng = hashDateSeed(`shushan-comm-${dateKey}`);
  const h = HARVEST_POOL[Math.floor(rng() * HARVEST_POOL.length)];
  const c = CAMP_POOL[Math.floor(rng() * CAMP_POOL.length)];
  const e = ESCORT_POOL[Math.floor(rng() * ESCORT_POOL.length)];
  const u = HUNT_POOL[Math.floor(rng() * HUNT_POOL.length)];

  return [
    {
      id: `dc_${dateKey}_harvest`,
      kind: 'harvest',
      title: h.title,
      desc: h.desc,
      target: 2,
      rewardJade: 90,
      activityPoints: 25,
      materials: { [h.mat]: 2 },
      regionId: h.regionId,
      navX: h.navX,
      navZ: h.navZ,
      navLabel: h.navLabel,
    },
    {
      id: `dc_${dateKey}_camp`,
      kind: 'camp',
      title: c.title,
      desc: c.desc,
      target: 1,
      rewardJade: 110,
      activityPoints: 25,
      materials: { mat_yaodan: 2 },
      regionId: c.regionId,
      targetId: c.campId,
      navX: c.navX,
      navZ: c.navZ,
      navLabel: c.navLabel,
    },
    {
      id: `dc_${dateKey}_escort`,
      kind: 'escort',
      title: e.title,
      desc: e.desc,
      target: 1,
      rewardJade: 140,
      activityPoints: 25,
      materials: { mat_xuantie: 2 },
      regionId: e.regionId,
      navX: e.startX,
      navZ: e.startZ,
      navLabel: e.startLabel,
      escortEndX: e.endX,
      escortEndZ: e.endZ,
      escortEndLabel: e.endLabel,
    },
    {
      id: `dc_${dateKey}_hunt`,
      kind: 'hunt',
      title: u.title,
      desc: u.desc,
      target: u.target,
      rewardJade: 100,
      activityPoints: 25,
      materials: { mat_lingzhi: 1, mat_yaodan: 1 },
      navX: u.navX,
      navZ: u.navZ,
      navLabel: u.navLabel,
    },
  ];
}

export const DAILY_ALL_CLEAR_BONUS = {
  jade: 240,
  materials: { mat_longlin: 1 } as Partial<Record<MaterialId, number>>,
  gearBoxRarity: 'epic' as EquipRarity,
  desc: '灵石 +240 · 真龙逆鳞 ×1 · 玄品/仙品神兵 ×1',
};

export interface DailyProgressState {
  dateKey: string;
  activity: number;
  claimedActivityChests: number[]; // [20, 50, 100]
  commissionProgress: Record<string, number>;
  claimedCommissions: string[];
  claimedAllClearBonus: boolean;
}

export interface CheckInState {
  totalDays: number;
  cycleDay: number; // 0..7 claimed in current 7-day cycle
  lastClaimDate: string | null;
}

export function createFreshDailyState(dateKey: string): DailyProgressState {
  return {
    dateKey,
    activity: 0,
    claimedActivityChests: [],
    commissionProgress: {},
    claimedCommissions: [],
    claimedAllClearBonus: false,
  };
}
