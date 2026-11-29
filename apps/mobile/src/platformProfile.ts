import type { PlatformProfile } from '@shushan/core/platform/PlatformProfile';

/**
 * 100% Pure Mobile Platform Profile (Android APK + iOS IPA).
 * Strictly zero keyboard, mouse, or desktop shortcut hints anywhere in UI or gameplay.
 */
export const MOBILE_PLATFORM_PROFILE: PlatformProfile = {
  id: 'mobile',
  isMobile: true,
  enableTouchControls: true,
  enableKeyboardMouse: false,
  titleTagline: '写实 3D 仙侠五章二十五关闯关 · 装备神兵与侠客养成 · 采药炼丹与九州大世界 · 跨端实时联机。',
  campWelcomeBanner: '云来剑庐：滑动摇杆走近师尊酒剑仙、玄影师兄、蒲团或篝火后，点击下方「互动」按钮',
  worldWelcomeBanner: '九州仙域已开启：点击右侧「骑马 / 御剑」飞渡九州六境，探索传送锚点、宝箱与野外首领！',
  lavaFlyHint: '赤焰灼体！点击右侧「御剑」凌空飞渡！',
  worldGuideKillHint: '点击「出剑」斩杀必爆神兵',
  worldGuideWaypointHint: '靠近后点击下方「互动」激活传送',
  worldGuideChestHint: '靠近后点击下方「互动」开启宝箱',
  worldGuideOrbHint: '点击右侧「御剑」靠近自动吸收',
  talismanSectionTitle: '随身法宝 · 战斗特技（右侧轮盘小键释放）',
  dlgTalismanLabel: '随身法宝：',
  talismanEquippedToast: (name) => `已装备随身法宝【${name}】，战斗时点击右侧法宝键即可释放`,
  talismanSlotTitle: (name, desc) => `${name}：${desc}`,
  orbOfferHint: (availOrbs) => `可献灵珠：${availOrbs} 颗（亦可在传送锚点旁点击「互动」供奉）`,
  inRunToggleTooltip: '开启后每关击杀妖魔可升至 Lv.8，每级三选一强化一/二技能与终极大招',
  tutorialPrompts: {
    tut_s1_combo: '连点右下角【出剑】大键挥剑进攻，打出 3 连击压制妖兵！',
    tut_s1_dodge: '敌方红圈预警时点击【闪避】键凌波闪避，躲开伤害并触发破影追击！',
    tut_s1_skillq: '点击轮盘【一技能】释放招牌绝学，造成高额伤害并附着五行印记！',
    tut_s2_parry: '妖魔挥刃瞬间点击【弹反】键格挡反击，触发金光弹反大幅削韧！',
    tut_s2_skille: '被妖众围攻时点击轮盘【二技能】大范围清场，触发五行反应威力倍增！',
    tut_s3_talisman: '点击轮盘【法宝】小键催动随身法宝（缩地成寸 / 清心咒 / 天雷符 / 护体金光）！',
    tut_s3_reaction: '交替释放不同元素技能（如 金+雷 磁暴 / 水+雷 感电 / 火+木 燃烧）引爆五行反应！',
    tut_s3_ult: '剑意蓄满 100 时点击【大招】键释放英雄终极奥义一剑定乾坤！',
  },
  comboCodex: [
    { num: '1', name: '普攻四连', descHtml: '连点「出剑」×4 触发剑气破霸体' },
    { num: '2', name: '踏剑追影', descHtml: '点「御剑」挂印 → 再点「踏剑」瞬身追斩（<b>+20剑意 · -1.5s冷却</b>）' },
    { num: '3', name: '剑印引雷', descHtml: '「御剑」挂印 → 「万剑」齐发（额外 <b>+4</b> 追踪天剑 <b>+25%</b> 伤）' },
    { num: '4', name: '流云破势', descHtml: '极限「闪避」/「弹反」→ 立刻点「出剑」（<b>流云拔刀斩</b> / <b>破势处决</b>）' },
    { num: '5', name: '万剑归宗', descHtml: '6秒内打满 <b>3种招印</b>（斩/御/万/身）→ 点金色 <b>万剑归宗</b> <b>免费双大招</b>', isUlt: true },
  ],
};
