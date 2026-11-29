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
  readonly dlgTalismanLabel?: string;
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
  dlgTalismanLabel: '随身法宝 [T]：',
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

/**
 * Strips or translates desktop-only keycaps, shortcuts, and mouse/WASD copy
 * into pure touch/mobile Xianxia terminology. Safe to call on any dynamic UI string.
 */
export function sanitizeMobileCopy(text: string): string {
  if (!text) return text;
  return text
    // Specific composite desktop strings first
    .replace(/随身法宝\s*\[T\]/g, '随身法宝')
    .replace(/（快捷键\s*[A-Z]）|\(快捷键\s*[A-Z]\)/g, '')
    .replace(/\s*[（(][GVBF][)）]/g, '')
    .replace(/\[J\s*\/\s*鼠标左键\]/g, '【出剑】')
    .replace(/\[K\s*\/\s*右键\]/g, '【弹反】')
    .replace(/\[Space\s*\/\s*Shift\]/g, '【闪避】')
    .replace(/按\s*\[Q\]/g, '点击【一技能】')
    .replace(/按\s*\[E\]/g, '点击【二技能】')
    .replace(/按\s*\[R\]/g, '点击【大招】')
    .replace(/按\s*\[T\]/g, '点击【法宝】')
    .replace(/按\s*\[F\]/g, '点击【灵葫】')
    // Skill labels with bracketed/parenthesized keycaps
    .replace(/(一技能|御剑术?)\s*[\[（(]Q[\]）)]/g, '$1')
    .replace(/(二技能|万剑诀?)\s*[\[（(]E[\]）)]/g, '$1')
    .replace(/(终极奥义|天剑)\s*[\[（(]R[\]）)]/g, '$1')
    .replace(/(随身法宝|法宝)\s*[\[（(]T[\]）)]/g, '$1')
    .replace(/(灵葫)\s*[\[（(]F[\]）)]/g, '$1')
    .replace(/[\[（(]Q[\]）)]\s*/g, '')
    .replace(/[\[（(]E[\]）)]\s*/g, '')
    .replace(/[\[（(]R[\]）)]\s*/g, '')
    .replace(/[\[（(]T[\]）)]\s*/g, '')
    .replace(/[\[（(]F[\]）)]\s*/g, '')
    .replace(/\[(?:G|V|B|J|K)\]\s*/g, '')
    // Q/E/R skill phrasing
    .replace(/Q\s*\/\s*E\s*\/\s*R\s*技能/g, '一/二技能与终极大招')
    .replace(/Q\s*\/\s*E/g, '御剑/万剑')
    .replace(/Q\s*→\s*Q\s*追影/g, '踏剑追影')
    .replace(/Q\s*追影/g, '御剑追影')
    .replace(/重置\s*Q/g, '刷新一技能')
    .replace(/林月如\s*E/g, '林月如斩龙诀')
    .replace(/Q\s*技/g, '一技能')
    .replace(/E\s*技/g, '二技能')
    .replace(/R\s*技/g, '终极奥义')
    .replace(/(?<![A-Za-z0-9_])Q\s*(冷却|伤害|范围)/g, '一技能$1')
    .replace(/(?<![A-Za-z0-9_])E\s*(冷却|伤害|范围)/g, '二技能$1')
    .replace(/(?<![A-Za-z0-9_])R\s*(冷却|伤害|范围)/g, '奥义$1')
    // Action key prompts
    .replace(/按\s*G\s*键?/g, '点击「互动」')
    .replace(/按\s*V\s*键?/g, '点击「骑马」')
    .replace(/按\s*B\s*键?/g, '点击「御剑」')
    .replace(/按\s*T\s*键?/g, '点击「法宝」')
    .replace(/按\s*Q\s*键?/g, '点击「一技能」')
    .replace(/按\s*E\s*键?/g, '点击「二技能」')
    .replace(/按\s*R\s*键?/g, '点击「大招」')
    .replace(/按\s*F\s*键?/g, '点击「灵葫」')
    .replace(/左键\s*\/\s*J|鼠标左键/g, '「出剑」')
    .replace(/K\s*\/\s*右键|鼠标右键/g, '「弹反」')
    .replace(/Space\s*\/\s*Shift/g, '「闪避」')
    .replace(/\bSpace\b/g, '「闪避」')
    .replace(/\bShift\b/g, '「闪避」')
    .replace(/经典\s*WASD|WASD/g, '摇杆移动')
    .replace(/联盟鼠标/g, '触控模式')
    .replace(/鼠标滚轮/g, '双指缩放')
    .replace(/鼠标/g, '触控')
    .replace(/左键/g, '轻点')
    .replace(/右键/g, '格挡')
    .replace(/中键/g, '双指')
    .replace(/电脑端/g, '当前端')
    .replace(/快捷键/g, '快捷操作');
}

/** Formats UI copy according to the active platform (pure mobile copy on Mobile, unchanged on Desktop). */
export function formatPlatformCopy(text: string): string {
  return activeProfile.isMobile ? sanitizeMobileCopy(text) : text;
}

const TELEMETRY_HERO_NAMES: Record<string, string> = {
  xiaoyao: '李逍遥',
  linger: '赵灵儿',
  yueru: '林月如',
  xuanying: '玄影',
};

const TELEMETRY_SKILL_NAMES: Record<string, { Q: string; E: string; R: string }> = {
  xiaoyao: { Q: '御剑术', E: '万剑诀', R: '天剑降世' },
  linger: { Q: '风雪冰天', E: '雷动九天', R: '五气朝元' },
  yueru: { Q: '七诀剑气', E: '斩龙诀', R: '乾坤一掷' },
  xuanying: { Q: '踏雪寻影', E: '流云影舞', R: '影杀千重' },
};

const TELEMETRY_TALISMAN_NAMES: Record<string, string> = {
  flash: '缩地成寸',
  cleanse: '清心咒',
  smite: '天雷符',
  aegis: '护体金光',
};

/** Formats internal telemetry skill keys (e.g. `xiaoyao:Q`, `talisman:flash`) into localized platform-safe labels. */
export function formatTelemetrySkillLabel(raw: string): string {
  if (!raw) return '普攻';
  const isMob = activeProfile.isMobile;
  if (raw.startsWith('talisman:')) {
    const tid = raw.slice('talisman:'.length);
    const tName = TELEMETRY_TALISMAN_NAMES[tid] ?? tid;
    return isMob ? `法宝 · ${tName}` : `法宝 · ${tName} [T]`;
  }
  const m = raw.match(/^([a-z_]+):(Q|E|R)$/i);
  if (m) {
    const heroId = m[1];
    const slot = m[2].toUpperCase() as 'Q' | 'E' | 'R';
    const heroName = TELEMETRY_HERO_NAMES[heroId] ?? heroId;
    const skillName = TELEMETRY_SKILL_NAMES[heroId]?.[slot] ?? (slot === 'Q' ? '一技能' : slot === 'E' ? '二技能' : '终极奥义');
    return isMob ? `${heroName} · ${skillName}` : `${heroName} · ${skillName} [${slot}]`;
  }
  return formatPlatformCopy(raw);
}
