export type AppPlatformId = 'mobile' | 'desktop';

export interface PlatformComboCodexEntry {
  num: string;
  name: string;
  descHtml: string;
  isUlt?: boolean;
}

export interface PlatformProfile {
  readonly id: AppPlatformId;
  readonly isMobile: boolean;
  readonly enableTouchControls: boolean;
  readonly enableKeyboardMouse: boolean;
  readonly titleTagline: string;
  readonly campWelcomeBanner: string;
  readonly worldWelcomeBanner: string;
  readonly lavaFlyHint: string;
  readonly worldGuideKillHint: string;
  readonly worldGuideWaypointHint: string;
  readonly worldGuideChestHint: string;
  readonly worldGuideOrbHint: string;
  readonly talismanSectionTitle: string;
  readonly talismanEquippedToast: (name: string) => string;
  readonly talismanSlotTitle: (name: string, desc: string) => string;
  readonly orbOfferHint: (availOrbs: number) => string;
  readonly inRunToggleTooltip: string;
  readonly tutorialPrompts: Readonly<Record<string, string>>;
  readonly comboCodex: readonly PlatformComboCodexEntry[];
}

const FALLBACK_DESKTOP_PROFILE: PlatformProfile = {
  id: 'desktop',
  isMobile: false,
  enableTouchControls: false,
  enableKeyboardMouse: true,
  titleTagline: '写实 3D 仙侠五章二十五关闯关 · 装备神兵与侠客养成 · 采药炼丹与九州大世界 · 跨端实时联机。',
  campWelcomeBanner: '云来剑庐：走近师尊酒剑仙、玄影师兄、蒲团或篝火茶席后按 G 键互动',
  worldWelcomeBanner: '九州仙域已开启：按 V 唤战马、按 B 御剑飞渡，探索九州六境锚点、宝箱与野外首领！',
  lavaFlyHint: '赤焰灼体！按 B 御剑飞渡！',
  worldGuideKillHint: '左键 / J 斩杀必爆神兵',
  worldGuideWaypointHint: '靠近按 G 激活传送',
  worldGuideChestHint: '靠近按 G 开启宝箱',
  worldGuideOrbHint: '按 B 御剑靠近自动吸收',
  talismanSectionTitle: '随身法宝 · 召唤师技能（快捷键 T）',
  talismanEquippedToast: (name) => `已装备随身法宝【${name}】（快捷键 T）`,
  talismanSlotTitle: (name, desc) => `${name}：${desc}（快捷键 T）`,
  orbOfferHint: (availOrbs) => `可献灵珠：${availOrbs} 颗（亦可在传送锚点旁按 G 供奉）`,
  inRunToggleTooltip: '开启后每关击杀妖魔可升至 Lv.8，每级三选一强化 Q/E/R 技能',
  tutorialPrompts: {
    tut_s1_combo: '按 [J / 鼠标左键] 连续出剑，打出 3 连击压制妖兵！',
    tut_s1_dodge: '敌方红圈预警时按 [Space / Shift] 凌波闪避，躲避伤害并触发破影追击！',
    tut_s1_skillq: '按 [Q] 释放招牌一技能，造成高额伤害并附着五行元素印记！',
    tut_s2_parry: '妖魔挥刃瞬间按 [K / 右键] 招架格挡，触发金光弹反大幅削韧！',
    tut_s2_skille: '被妖众围攻时按 [E] 释放大范围群攻绝学，触发元素反应威力倍增！',
    tut_s3_talisman: '按 [T] 催动随身法宝（缩地成寸 / 清心咒 / 天雷符 / 护体金光）！',
    tut_s3_reaction: '交替使用不同元素招式（如 金+雷 磁暴 / 水+雷 感电 / 火+木 燃烧）引爆五行反应！',
    tut_s3_ult: '剑意满 100 时按 [R] 释放英雄终极奥义一剑定乾坤！',
  },
  comboCodex: [
    { num: '1', name: '普攻四连', descHtml: '左键 / J ×4 连续挥剑破霸体' },
    { num: '2', name: '踏剑追影', descHtml: 'Q 命中挂印 → 再按 Q 瞬身追斩（<b>+20剑意 · -1.5s万剑CD</b>）' },
    { num: '3', name: '剑印引雷', descHtml: 'Q 挂印 → E 万剑诀（额外 <b>+4</b> 追踪天剑 <b>+25%</b> 伤）' },
    { num: '4', name: '流云破势', descHtml: 'Space 极限闪避 / K 弹反 → 普攻（<b>流云拔刀斩</b> / <b>破势处决</b>）' },
    { num: '5', name: '万剑归宗', descHtml: '6秒内打满 <b>3种不同招印</b>（斩/御/万/身）→ 按 <b>R</b> 触发 <b>免费双大招</b>', isUlt: true },
  ],
};

let activeProfile: PlatformProfile = FALLBACK_DESKTOP_PROFILE;

export function setActivePlatformProfile(profile: PlatformProfile): void {
  activeProfile = profile;
}

export function getActivePlatformProfile(): PlatformProfile {
  return activeProfile;
}
