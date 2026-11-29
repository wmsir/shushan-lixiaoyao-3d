import { formatPlatformCopy, getActivePlatformProfile } from '../platform/PlatformProfile';

export interface TutorialStepDef {
  id: string;
  stageId: number;
  title: string;
  prompt: string;
  rewardJade: number;
}

export const CONTEXTUAL_TUTORIAL_STEPS: TutorialStepDef[] = [
  // Stage 1: Core movement, combo & dodge
  {
    id: 'tut_s1_combo',
    stageId: 1,
    title: '初试锋芒 · 连续普攻',
    prompt: '按 [J / 鼠标左键] 或右侧攻击键连续出剑，打出 3 连击压制妖兵！',
    rewardJade: 25,
  },
  {
    id: 'tut_s1_dodge',
    stageId: 1,
    title: '凌波微步 · 闪避追击',
    prompt: '敌方红圈预警时按 [Space / Shift] 凌波闪避，躲避伤害并触发破影追击！',
    rewardJade: 25,
  },
  {
    id: 'tut_s1_skillq',
    stageId: 1,
    title: '御剑破敌 · 释放一技能',
    prompt: '按 [Q] 释放招牌一技能，高额伤害并附着五行元素印记！',
    rewardJade: 30,
  },
  // Stage 2: Perfect Parry & E AoE
  {
    id: 'tut_s2_parry',
    stageId: 2,
    title: '以静制动 · 完美弹反',
    prompt: '妖魔挥刃瞬间按 [K / 右键] 招架格挡，触发金光弹反大幅削韧！',
    rewardJade: 35,
  },
  {
    id: 'tut_s2_skille',
    stageId: 2,
    title: '剑阵镇岳 · 范围清场',
    prompt: '被妖众围攻时按 [E] 释放大范围群攻绝学，触发元素反应威力倍增！',
    rewardJade: 35,
  },
  // Stage 3: Talisman, Five-Element Reaction & Ultimate
  {
    id: 'tut_s3_talisman',
    stageId: 3,
    title: '随身法宝 · 危机奇招',
    prompt: '按 [T] 催动随身法宝（缩地成寸 / 清心咒 / 天雷符 / 护体金光）！',
    rewardJade: 40,
  },
  {
    id: 'tut_s3_reaction',
    stageId: 3,
    title: '五行生克 · 触发元素反应',
    prompt: '交替使用不同元素招式（如 金+雷 磁暴 / 水+雷 感电 / 火+木 燃烧）引爆五行反应！',
    rewardJade: 45,
  },
  {
    id: 'tut_s3_ult',
    stageId: 3,
    title: '绝巅奥义 · 释放终极大招',
    prompt: '剑意满 100 时按 [R] 释放英雄终极奥义一剑定乾坤！',
    rewardJade: 45,
  },
];

export class TutorialDirector {
  private completed: Set<string>;
  private activeStageId = 0;

  constructor(initialCompleted: string[] = []) {
    this.completed = new Set(initialCompleted);
  }

  syncCompleted(ids: string[]): void {
    this.completed = new Set(ids);
  }

  setStage(stageId: number): TutorialStepDef | null {
    this.activeStageId = stageId;
    return this.getCurrentStep();
  }

  getCurrentStep(): TutorialStepDef | null {
    if (this.activeStageId < 1 || this.activeStageId > 3) return null;
    const profile = getActivePlatformProfile();
    for (const s of CONTEXTUAL_TUTORIAL_STEPS) {
      if (s.stageId === this.activeStageId && !this.completed.has(s.id)) {
        return {
          ...s,
          prompt: profile.tutorialPrompts[s.id] ?? formatPlatformCopy(s.prompt),
        };
      }
    }
    return null;
  }

  /** Marks a matching tutorial trigger complete; returns the newly completed step if any. */
  notifyEvent(event: 'combo3' | 'dodge' | 'skillQ' | 'parry' | 'skillE' | 'talisman' | 'reaction' | 'skillR'): TutorialStepDef | null {
    const cur = this.getCurrentStep();
    if (!cur) return null;
    const matchMap: Record<string, typeof event> = {
      tut_s1_combo: 'combo3',
      tut_s1_dodge: 'dodge',
      tut_s1_skillq: 'skillQ',
      tut_s2_parry: 'parry',
      tut_s2_skille: 'skillE',
      tut_s3_talisman: 'talisman',
      tut_s3_reaction: 'reaction',
      tut_s3_ult: 'skillR',
    };
    if (matchMap[cur.id] !== event) return null;
    this.completed.add(cur.id);
    return cur;
  }

  getCompletedIds(): string[] {
    return Array.from(this.completed);
  }
}
