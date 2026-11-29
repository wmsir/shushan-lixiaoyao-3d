/**
 * 50 Xianxia Achievements & 16 Wearable Overhead Titles
 * Event-driven evaluation against CampaignSaveStore + live run stats.
 */

export type AchievementCategory = 'combat' | 'campaign' | 'world' | 'gear' | 'endgame' | 'daily';

export const ACHIEVEMENT_CATEGORY_LABELS: Record<AchievementCategory, string> = {
  combat: '剑道试锋',
  campaign: '主线剑录',
  world: '九州探索',
  gear: '神兵丹道',
  endgame: '秘境联机',
  daily: '仙途留存',
};

export interface TitleBonusStats {
  atkPct?: number;
  hpBonus?: number;
  critRate?: number;
  speedPct?: number;
  spiritRegenPct?: number;
}

export interface TitleDef {
  id: string;
  name: string;
  colorHex: string;
  borderHex: string;
  desc: string;
  bonusDesc: string;
  stats: TitleBonusStats;
}

export const TITLES: TitleDef[] = [
  {
    id: 'title_novice',
    name: '蜀山剑徒',
    colorHex: '#a8f0dc',
    borderHex: '#4bc8a8',
    desc: '初登锁妖剑台，斩下首名妖魔。',
    bonusDesc: '气血 +15',
    stats: { hpBonus: 15 },
  },
  {
    id: 'title_slayer',
    name: '斩妖百夫长',
    colorHex: '#7ad8ff',
    borderHex: '#3ba2dc',
    desc: '累计斩杀 100 名妖魔。',
    bonusDesc: '剑伤 +3%',
    stats: { atkPct: 0.03 },
  },
  {
    id: 'title_breaker',
    name: '一剑破军',
    colorHex: '#ffd864',
    borderHex: '#e6a022',
    desc: '战斗中达成五连斩「一剑破军」。',
    bonusDesc: '剑伤 +5% · 暴击 +3%',
    stats: { atkPct: 0.05, critRate: 0.03 },
  },
  {
    id: 'title_parry_god',
    name: '弹反宗师',
    colorHex: '#ffe694',
    borderHex: '#d89b30',
    desc: '累计完成 50 次完美弹反。',
    bonusDesc: '回气 +10%',
    stats: { spiritRegenPct: 0.1 },
  },
  {
    id: 'title_sss',
    name: '无双剑意',
    colorHex: '#ff96c8',
    borderHex: '#d84c96',
    desc: '战斗评分达到 SSS 级。',
    bonusDesc: '暴击 +4%',
    stats: { critRate: 0.04 },
  },
  {
    id: 'title_flawless',
    name: '无伤剑圣',
    colorHex: '#ffdf78',
    borderHex: '#f0b232',
    desc: '无伤通关任意关卡。',
    bonusDesc: '剑伤 +4% · 移速 +4%',
    stats: { atkPct: 0.04, speedPct: 0.04 },
  },
  {
    id: 'title_taixu',
    name: '太虚剑尊',
    colorHex: '#92d8ff',
    borderHex: '#5698f0',
    desc: '通关第五章全部 25 关。',
    bonusDesc: '剑伤 +6% · 气血 +45',
    stats: { atkPct: 0.06, hpBonus: 45 },
  },
  {
    id: 'title_fullstar',
    name: '七十五星宗师',
    colorHex: '#ffe582',
    borderHex: '#f5b828',
    desc: '主线剑录集齐 75 颗满星。',
    bonusDesc: '剑伤 +8% · 暴击 +5%',
    stats: { atkPct: 0.08, critRate: 0.05 },
  },
  {
    id: 'title_explorer',
    name: '九州行者',
    colorHex: '#7ef2c8',
    borderHex: '#38c89c',
    desc: '点亮九州仙域全部 5 处传送锚点。',
    bonusDesc: '移速 +5%',
    stats: { speedPct: 0.05 },
  },
  {
    id: 'title_shrine',
    name: '剑庭飞升者',
    colorHex: '#6cf6ff',
    borderHex: '#28c6e0',
    desc: '将全部 8 颗九州灵珠供奉至剑庭满级。',
    bonusDesc: '气血 +40 · 回气 +12%',
    stats: { hpBonus: 40, spiritRegenPct: 0.12 },
  },
  {
    id: 'title_kyushu_master',
    name: '九州巡游使',
    colorHex: '#ffc870',
    borderHex: '#df8c28',
    desc: '至少 3 个九州区域达到 100% 探索度。',
    bonusDesc: '移速 +6% · 气血 +35',
    stats: { speedPct: 0.06, hpBonus: 35 },
  },
  {
    id: 'title_lucky',
    name: '天降欧皇',
    colorHex: '#ffb838',
    borderHex: '#e67e10',
    desc: '累计获得 5 件仙品（传说）装备。',
    bonusDesc: '暴击 +4% · 剑伤 +3%',
    stats: { critRate: 0.04, atkPct: 0.03 },
  },
  {
    id: 'title_set_master',
    name: '神兵合璧',
    colorHex: '#d49cff',
    borderHex: '#9c52ec',
    desc: '集齐并激活任意一套 3 件神兵套装。',
    bonusDesc: '剑伤 +5% · 气血 +30',
    stats: { atkPct: 0.05, hpBonus: 30 },
  },
  {
    id: 'title_tower_lord',
    name: '锁妖塔主',
    colorHex: '#ff7b7b',
    borderHex: '#d63232',
    desc: '通关锁妖九重塔第 9 层。',
    bonusDesc: '剑伤 +6% · 暴击 +4%',
    stats: { atkPct: 0.06, critRate: 0.04 },
  },
  {
    id: 'title_diligent',
    name: '问道勤修',
    colorHex: '#8ef5a8',
    borderHex: '#3ec268',
    desc: '累计签到 7 天，剑心弥坚。',
    bonusDesc: '气血 +25 · 回气 +8%',
    stats: { hpBonus: 25, spiritRegenPct: 0.08 },
  },
  {
    id: 'title_social',
    name: '逍遥传音客',
    colorHex: '#84e4ff',
    borderHex: '#42aad6',
    desc: '发送 5 次仙侠快捷语与表情。',
    bonusDesc: '移速 +3%',
    stats: { speedPct: 0.03 },
  },
];

export const TITLE_MAP: Record<string, TitleDef> = Object.fromEntries(
  TITLES.map((t) => [t.id, t]),
);

export interface AchievementEvalContext {
  totalKills: number;
  totalParries: number;
  totalDungeons: number;
  totalForges: number;
  totalTowerClears: number;
  totalRoguelikeClears: number;
  totalWorldBosses: number;
  totalStoryChoices: number;
  maxKillStreak: number;
  maxCombo: number;
  sssCount: number;
  flawlessClears: number;
  clearedStageIds: number[];
  totalStars: number;
  litWaypoints: number;
  openedChests: number;
  collectedOrbs: number;
  orbOfferLevel: number;
  maxRegionExplorationPct: number;
  fullExploredRegions: number;
  legendaryObtained: number;
  maxActiveSetPieces: number;
  ownedSkins: number;
  totalCrafts: number;
  towerMaxFloorCleared: number;
  quickChatsSent: number;
  totalCheckInDays: number;
  totalCommissionsCompleted: number;
  talismanUses: number;
  escortsCompleted: number;
  herbsHarvested: number;
  worldCampsCleared: number;
  cultivationLevel: number;
}

export interface AchievementDef {
  id: string;
  category: AchievementCategory;
  name: string;
  desc: string;
  target: number;
  rewardJade: number;
  rewardTitleId?: string;
  progress: (ctx: AchievementEvalContext) => number;
}

function chapterClearedCount(clearedIds: number[], ch: number): number {
  const start = (ch - 1) * 5 + 1;
  const end = ch * 5;
  let n = 0;
  for (let s = start; s <= end; s++) {
    if (clearedIds.includes(s)) n += 1;
  }
  return n;
}

/**
 * Complete catalog of 50 Xianxia Achievements
 */
export const ACHIEVEMENTS: AchievementDef[] = [
  // === Combat (12) ===
  {
    id: 'ach_kill_1',
    category: 'combat',
    name: '初试锋芒',
    desc: '累计斩杀 1 名妖魔。',
    target: 1,
    rewardJade: 50,
    rewardTitleId: 'title_novice',
    progress: (c) => c.totalKills,
  },
  {
    id: 'ach_kill_30',
    category: 'combat',
    name: '剑气如虹',
    desc: '累计斩杀 30 名妖魔。',
    target: 30,
    rewardJade: 90,
    progress: (c) => c.totalKills,
  },
  {
    id: 'ach_kill_100',
    category: 'combat',
    name: '斩妖百人',
    desc: '累计斩杀 100 名妖魔。',
    target: 100,
    rewardJade: 160,
    rewardTitleId: 'title_slayer',
    progress: (c) => c.totalKills,
  },
  {
    id: 'ach_kill_300',
    category: 'combat',
    name: '剑荡千军',
    desc: '累计斩杀 300 名妖魔。',
    target: 300,
    rewardJade: 280,
    progress: (c) => c.totalKills,
  },
  {
    id: 'ach_streak_2',
    category: 'combat',
    name: '一剑双雕',
    desc: '在短时间内连续斩杀 2 名敌人，触发「双杀」。',
    target: 2,
    rewardJade: 70,
    progress: (c) => c.maxKillStreak,
  },
  {
    id: 'ach_streak_3',
    category: 'combat',
    name: '三才连斩',
    desc: '在短时间内连续斩杀 3 名敌人，触发「三连斩」。',
    target: 3,
    rewardJade: 110,
    progress: (c) => c.maxKillStreak,
  },
  {
    id: 'ach_streak_5',
    category: 'combat',
    name: '一剑破军',
    desc: '在短时间内连续斩杀 5 名敌人，触发「一剑破军」。',
    target: 5,
    rewardJade: 220,
    rewardTitleId: 'title_breaker',
    progress: (c) => c.maxKillStreak,
  },
  {
    id: 'ach_parry_10',
    category: 'combat',
    name: '铁壁反击',
    desc: '累计完成 10 次完美弹反。',
    target: 10,
    rewardJade: 90,
    progress: (c) => c.totalParries,
  },
  {
    id: 'ach_parry_50',
    category: 'combat',
    name: '弹反宗师',
    desc: '累计完成 50 次完美弹反。',
    target: 50,
    rewardJade: 220,
    rewardTitleId: 'title_parry_god',
    progress: (c) => c.totalParries,
  },
  {
    id: 'ach_combo_30',
    category: 'combat',
    name: '绝世连招',
    desc: '单场战斗达成 30 连击。',
    target: 30,
    rewardJade: 120,
    progress: (c) => c.maxCombo,
  },
  {
    id: 'ach_rank_sss',
    category: 'combat',
    name: '无双剑意',
    desc: '在战斗结算中获得 1 次 SSS 评级。',
    target: 1,
    rewardJade: 200,
    rewardTitleId: 'title_sss',
    progress: (c) => c.sssCount,
  },
  {
    id: 'ach_flawless_1',
    category: 'combat',
    name: '无伤剑圣',
    desc: '以满血无伤状态通关任意 1 关。',
    target: 1,
    rewardJade: 240,
    rewardTitleId: 'title_flawless',
    progress: (c) => c.flawlessClears,
  },

  // === Campaign (10) ===
  {
    id: 'ach_stage_1',
    category: 'campaign',
    name: '蜀山初捷',
    desc: '通关主线第 1 关「剑启山门」。',
    target: 1,
    rewardJade: 80,
    progress: (c) => (c.clearedStageIds.includes(1) ? 1 : 0),
  },
  {
    id: 'ach_ch1_clear',
    category: 'campaign',
    name: '山门肃清',
    desc: '通关第一章全部 5 关。',
    target: 5,
    rewardJade: 140,
    progress: (c) => chapterClearedCount(c.clearedStageIds, 1),
  },
  {
    id: 'ach_ch2_clear',
    category: 'campaign',
    name: '桃源问道',
    desc: '通关第二章全部 5 关。',
    target: 5,
    rewardJade: 180,
    progress: (c) => chapterClearedCount(c.clearedStageIds, 2),
  },
  {
    id: 'ach_ch3_clear',
    category: 'campaign',
    name: '剑冢破邪',
    desc: '通关第三章全部 5 关。',
    target: 5,
    rewardJade: 220,
    progress: (c) => chapterClearedCount(c.clearedStageIds, 3),
  },
  {
    id: 'ach_ch4_clear',
    category: 'campaign',
    name: '火狱伏魔',
    desc: '通关第四章全部 5 关。',
    target: 5,
    rewardJade: 260,
    progress: (c) => chapterClearedCount(c.clearedStageIds, 4),
  },
  {
    id: 'ach_ch5_clear',
    category: 'campaign',
    name: '太虚登仙',
    desc: '通关第五章全部 5 关（第 21–25 关）。',
    target: 5,
    rewardJade: 380,
    rewardTitleId: 'title_taixu',
    progress: (c) => chapterClearedCount(c.clearedStageIds, 5),
  },
  {
    id: 'ach_stars_15',
    category: 'campaign',
    name: '星辉初聚',
    desc: '主线剑录累计获得 15 颗星。',
    target: 15,
    rewardJade: 120,
    progress: (c) => c.totalStars,
  },
  {
    id: 'ach_stars_45',
    category: 'campaign',
    name: '满天星斗',
    desc: '主线剑录累计获得 45 颗星。',
    target: 45,
    rewardJade: 240,
    progress: (c) => c.totalStars,
  },
  {
    id: 'ach_stars_75',
    category: 'campaign',
    name: '剑录大成',
    desc: '主线剑录集齐全部 75 颗星。',
    target: 75,
    rewardJade: 500,
    rewardTitleId: 'title_fullstar',
    progress: (c) => c.totalStars,
  },
  {
    id: 'ach_story_3',
    category: 'campaign',
    name: '道心明澈',
    desc: '累计在主线剧情中做出 3 次道心抉择。',
    target: 3,
    rewardJade: 100,
    progress: (c) => c.totalStoryChoices,
  },

  // === Open World (11) ===
  {
    id: 'ach_wp_1',
    category: 'world',
    name: '九州初探',
    desc: '在九州仙域点亮第 1 座传送锚点。',
    target: 1,
    rewardJade: 70,
    progress: (c) => c.litWaypoints,
  },
  {
    id: 'ach_wp_5',
    category: 'world',
    name: '驿道尽通',
    desc: '点亮九州仙域全部 5 座传送锚点。',
    target: 5,
    rewardJade: 200,
    rewardTitleId: 'title_explorer',
    progress: (c) => c.litWaypoints,
  },
  {
    id: 'ach_chest_4',
    category: 'world',
    name: '寻宝达人',
    desc: '在九州仙域开启 4 个野外宝箱。',
    target: 4,
    rewardJade: 130,
    progress: (c) => c.openedChests,
  },
  {
    id: 'ach_chest_8',
    category: 'world',
    name: '九州宝鉴',
    desc: '开启九州仙域全部 8 个野外宝箱。',
    target: 8,
    rewardJade: 260,
    progress: (c) => c.openedChests,
  },
  {
    id: 'ach_orb_3',
    category: 'world',
    name: '灵瞳初识',
    desc: '御剑收集 3 颗九州灵珠。',
    target: 3,
    rewardJade: 120,
    progress: (c) => c.collectedOrbs,
  },
  {
    id: 'ach_orb_8',
    category: 'world',
    name: '灵瞳圆满',
    desc: '集齐九州仙域全部 8 颗空中灵珠。',
    target: 8,
    rewardJade: 260,
    progress: (c) => c.collectedOrbs,
  },
  {
    id: 'ach_offer_4',
    category: 'world',
    name: '剑庭供奉',
    desc: '向剑庭供奉灵珠达到 4 级。',
    target: 4,
    rewardJade: 160,
    progress: (c) => c.orbOfferLevel,
  },
  {
    id: 'ach_offer_8',
    category: 'world',
    name: '剑庭飞升',
    desc: '向剑庭供奉全部 8 颗灵珠达至满级。',
    target: 8,
    rewardJade: 360,
    rewardTitleId: 'title_shrine',
    progress: (c) => c.orbOfferLevel,
  },
  {
    id: 'ach_explore_100_1',
    category: 'world',
    name: '一境全明',
    desc: '任意 1 个九州区域的探索度达到 100%。',
    target: 1,
    rewardJade: 180,
    progress: (c) => c.fullExploredRegions,
  },
  {
    id: 'ach_explore_100_3',
    category: 'world',
    name: '九州巡游使',
    desc: '累计 3 个九州区域的探索度达到 100%。',
    target: 3,
    rewardJade: 340,
    rewardTitleId: 'title_kyushu_master',
    progress: (c) => c.fullExploredRegions,
  },
  {
    id: 'ach_herb_10',
    category: 'world',
    name: '采药山人',
    desc: '在九州仙域累计采集 10 次灵草或玄矿。',
    target: 10,
    rewardJade: 120,
    progress: (c) => c.herbsHarvested,
  },

  // === Gear & Sets (7) ===
  {
    id: 'ach_forge_1',
    category: 'gear',
    name: '锻剑初成',
    desc: '在藏宝阁锻造强化任意装备 1 次。',
    target: 1,
    rewardJade: 70,
    progress: (c) => c.totalForges,
  },
  {
    id: 'ach_forge_10',
    category: 'gear',
    name: '百炼神兵',
    desc: '累计锻造强化装备 10 次。',
    target: 10,
    rewardJade: 200,
    progress: (c) => c.totalForges,
  },
  {
    id: 'ach_leg_1',
    category: 'gear',
    name: '仙品临世',
    desc: '首次获得 1 件仙品（传说）品质装备。',
    target: 1,
    rewardJade: 150,
    progress: (c) => c.legendaryObtained,
  },
  {
    id: 'ach_leg_5',
    category: 'gear',
    name: '天降欧皇',
    desc: '累计获得 5 件仙品（传说）品质装备。',
    target: 5,
    rewardJade: 320,
    rewardTitleId: 'title_lucky',
    progress: (c) => c.legendaryObtained,
  },
  {
    id: 'ach_set_2',
    category: 'gear',
    name: '套装初成',
    desc: '穿戴并激活任意一套神兵套装的 2 件效果。',
    target: 2,
    rewardJade: 130,
    progress: (c) => c.maxActiveSetPieces,
  },
  {
    id: 'ach_set_3',
    category: 'gear',
    name: '套装圆满',
    desc: '集齐并激活任意一套神兵套装的 3 件共鸣。',
    target: 3,
    rewardJade: 260,
    rewardTitleId: 'title_set_master',
    progress: (c) => c.maxActiveSetPieces,
  },
  {
    id: 'ach_craft_5',
    category: 'gear',
    name: '丹道宗师',
    desc: '累计完成 5 次炼丹或神兵合成。',
    target: 5,
    rewardJade: 160,
    progress: (c) => c.totalCrafts,
  },

  // === Endgame & Social (5) ===
  {
    id: 'ach_tower_1',
    category: 'endgame',
    name: '九重初阶',
    desc: '通关锁妖九重塔第 1 层。',
    target: 1,
    rewardJade: 100,
    progress: (c) => c.towerMaxFloorCleared,
  },
  {
    id: 'ach_tower_9',
    category: 'endgame',
    name: '锁妖塔主',
    desc: '通关锁妖九重塔第 9 层。',
    target: 9,
    rewardJade: 380,
    rewardTitleId: 'title_tower_lord',
    progress: (c) => c.towerMaxFloorCleared,
  },
  {
    id: 'ach_roguelike_1',
    category: 'endgame',
    name: '幻境行者',
    desc: '通关 1 次六境幻境肉鸽远征。',
    target: 1,
    rewardJade: 220,
    progress: (c) => c.totalRoguelikeClears,
  },
  {
    id: 'ach_wb_5',
    category: 'endgame',
    name: '首领克星',
    desc: '在九州仙域累计击败 5 次野外首领。',
    target: 5,
    rewardJade: 220,
    progress: (c) => c.totalWorldBosses,
  },
  {
    id: 'ach_chat_5',
    category: 'endgame',
    name: '问道传音',
    desc: '在战斗或探索中发送 5 次仙侠快捷语。',
    target: 5,
    rewardJade: 80,
    rewardTitleId: 'title_social',
    progress: (c) => c.quickChatsSent,
  },

  // === Daily & Retention (5) ===
  {
    id: 'ach_checkin_1',
    category: 'daily',
    name: '仙途初启',
    desc: '完成首次每日签到。',
    target: 1,
    rewardJade: 60,
    progress: (c) => c.totalCheckInDays,
  },
  {
    id: 'ach_checkin_7',
    category: 'daily',
    name: '七日勤修',
    desc: '累计完成 7 天签到。',
    target: 7,
    rewardJade: 240,
    rewardTitleId: 'title_diligent',
    progress: (c) => c.totalCheckInDays,
  },
  {
    id: 'ach_comm_4',
    category: 'daily',
    name: '委托达人',
    desc: '累计完成 4 个每日委托任务。',
    target: 4,
    rewardJade: 140,
    progress: (c) => c.totalCommissionsCompleted,
  },
  {
    id: 'ach_escort_1',
    category: 'daily',
    name: '镖行九州',
    desc: '在九州仙域成功护送 1 次蜀山商队抵达目的地。',
    target: 1,
    rewardJade: 150,
    progress: (c) => c.escortsCompleted,
  },
  {
    id: 'ach_talisman_10',
    category: 'daily',
    name: '法宝通玄',
    desc: '在战斗中累计施展 10 次随身法宝。',
    target: 10,
    rewardJade: 120,
    progress: (c) => c.talismanUses,
  },
];

export const ACHIEVEMENT_MAP: Record<string, AchievementDef> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a]),
);
