import './retention-overlay.css';
import {
  formatPlatformCopy,
  formatTelemetrySkillLabel,
  getActivePlatformProfile,
} from '../platform/PlatformProfile';
import type { CampaignSaveStore } from '../game/CampaignData';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORY_LABELS,
  TITLES,
  TITLE_MAP,
  type AchievementCategory,
} from '../game/AchievementsData';
import {
  ACTIVITY_CHESTS,
  CHECKIN_REWARDS,
  DAILY_ALL_CLEAR_BONUS,
  TALISMAN_DEFS,
  type DailyCommissionDef,
  type TalismanId,
} from '../game/RetentionAndTalismanData';
import {
  BATTLE_PASS_SEASON,
  BATTLE_PASS_TIERS,
  BESTIARY_ENTRIES,
  getBattlePassLevel,
} from '../game/CodexAndPassData';
import {
  MAX_PET_LEVEL,
  PET_FEED_XP_MAP,
  SPIRIT_PETS,
  getPetXpForNextLevel,
} from '../game/SpiritPetData';
import { ALCHEMY_ELIXIRS, CRAFT_MATERIALS, type MaterialId } from '../game/AlchemyCraftData';
import { SHOP_ITEMS } from '../game/EquipmentData';
import { getActiveWeeklyRealm, type WeeklyRealmDef } from '../game/EndgameData';
import { resolveLadderRank } from '../game/LadderAndSocialData';
import { ELEMENT_META } from '../game/ElementalSystem';
import {
  downloadCloudSave,
  getCloudAccountLabel,
  setCustomCloudAccountId,
  uploadCloudSave,
} from '../net/CloudSaveClient';

export type RetentionTabId =
  | 'checkin'
  | 'daily'
  | 'achievements'
  | 'talisman'
  | 'pass'
  | 'pet'
  | 'codex'
  | 'weekly'
  | 'cloud';

export interface RetentionOverlayCallbacks {
  onClose?: () => void;
  onDataChanged: () => void;
  onTrackCommission: (comm: DailyCommissionDef) => void;
  onSelectTalisman: (id: TalismanId) => void;
  onEquipTitle: (titleId: string | null) => void;
  onLaunchWeeklyRealm?: (realm: WeeklyRealmDef) => void;
  onStartLadderMatch?: () => void;
  onJoinFriendRoom?: (code: string) => void;
  onPetChanged?: () => void;
  onCloudRestored?: () => void;
  getTelemetrySummary?: () => {
    sessions: number;
    totalClears: number;
    totalDeaths: number;
    hardestStageId: number | null;
    topSkill: string;
    totalReactions: number;
  };
  getQualitySummary?: () => string;
}

export class RetentionOverlay {
  private readonly root: HTMLDivElement;
  private readonly toastEl: HTMLElement;
  private readonly tabsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private saveStore: CampaignSaveStore | null = null;
  private activeTab: RetentionTabId = 'checkin';
  private activeAchCategory: AchievementCategory | 'all' = 'all';
  private activeCodexVol: 'bestiary' | 'weapon' | 'herbal' = 'bestiary';
  private openState = false;
  private toastTimer = 0;

  constructor(
    mountParent: HTMLElement,
    private readonly callbacks: RetentionOverlayCallbacks,
  ) {
    const root = document.createElement('div');
    root.id = 'retention-overlay';
    root.className = 'retention-overlay';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <div class="ret-modal">
        <div class="ret-head">
          <div class="ret-head-left">
            <h2 class="ret-title">仙途总录 · 签到 / 仙缘令 / 灵宠 / 图鉴 / 云档</h2>
            <span id="ret-toast" class="ret-toast" role="status" aria-live="polite"></span>
          </div>
          <button id="btn-close-retention" class="util-btn" type="button">返回</button>
        </div>
        <div id="ret-tabs" class="ret-tabs" role="tablist"></div>
        <div id="ret-body" class="ret-body"></div>
      </div>
    `;
    mountParent.appendChild(root);
    this.root = root;
    this.toastEl = root.querySelector('#ret-toast') as HTMLElement;
    this.tabsEl = root.querySelector('#ret-tabs') as HTMLElement;
    this.bodyEl = root.querySelector('#ret-body') as HTMLElement;

    root.querySelector('#btn-close-retention')?.addEventListener('click', () => this.close());
    root.addEventListener('click', (e) => {
      if (e.target === root) this.close();
    });
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(saveStore: CampaignSaveStore, tab?: RetentionTabId): void {
    this.saveStore = saveStore;
    saveStore.syncAchievements();
    if (tab) {
      this.activeTab = tab;
    } else if (saveStore.canCheckInToday()) {
      this.activeTab = 'checkin';
    }
    this.openState = true;
    this.root.classList.add('open');
    this.root.setAttribute('aria-hidden', 'false');
    this.render();
  }

  close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.root.classList.remove('open');
    this.root.setAttribute('aria-hidden', 'true');
    this.callbacks.onClose?.();
  }

  refresh(saveStore: CampaignSaveStore): void {
    this.saveStore = saveStore;
    if (this.openState) this.render();
  }

  private showToast(msg: string, ok: boolean): void {
    this.toastEl.textContent = formatPlatformCopy(msg);
    this.toastEl.className = `ret-toast show ${ok ? 'ok' : 'err'}`;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, 3000);
  }

  private render(): void {
    const store = this.saveStore;
    if (!store) return;

    const checkInReady = store.canCheckInToday() ? 1 : 0;
    const daily = store.getDailyState();
    const comms = store.getTodayCommissions();
    let dailyReady = 0;
    for (const c of comms) {
      if ((daily.commissionProgress[c.id] ?? 0) >= c.target && !daily.claimedCommissions.includes(c.id)) dailyReady++;
    }
    if (!daily.claimedAllClearBonus && comms.every((c) => daily.claimedCommissions.includes(c.id))) dailyReady++;
    for (const ch of ACTIVITY_CHESTS) {
      if (daily.activity >= ch.threshold && !daily.claimedActivityChests.includes(ch.threshold)) dailyReady++;
    }
    let achReady = 0;
    for (const a of ACHIEVEMENTS) {
      if (store.isAchievementUnlocked(a.id) && !store.isAchievementClaimed(a.id)) achReady++;
    }
    const bp = store.getBattlePassState();
    const bpLv = getBattlePassLevel(bp.xp).level;
    let bpReady = 0;
    for (let lv = 1; lv <= bpLv; lv++) {
      if (!bp.claimedLevels.includes(lv)) bpReady++;
    }
    const weeklyReady = store.isWeeklyRealmClearedThisWeek() ? 0 : 1;

    const tabs: Array<{ id: RetentionTabId; label: string; dot: number }> = [
      { id: 'checkin', label: '七日签到', dot: checkInReady },
      { id: 'daily', label: '每日委托', dot: dailyReady },
      { id: 'pass', label: `仙缘令 Lv.${bpLv}`, dot: bpReady },
      { id: 'pet', label: '灵宠同行', dot: 0 },
      { id: 'codex', label: '三卷图鉴', dot: 0 },
      { id: 'weekly', label: '周常 & 天梯', dot: weeklyReady },
      { id: 'achievements', label: '成就称号(50)', dot: achReady },
      { id: 'talisman', label: '随身法宝', dot: 0 },
      { id: 'cloud', label: '云档 & 埋点', dot: 0 },
    ];

    this.tabsEl.innerHTML = '';
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ret-tab${this.activeTab === t.id ? ' active' : ''}`;
      btn.textContent = t.label;
      if (t.dot > 0) {
        const dot = document.createElement('span');
        dot.className = 'ret-tab-dot';
        dot.textContent = String(t.dot);
        btn.appendChild(dot);
      }
      btn.addEventListener('click', () => {
        this.activeTab = t.id;
        this.render();
      });
      this.tabsEl.appendChild(btn);
    }

    if (this.activeTab === 'checkin') this.renderCheckIn(store);
    else if (this.activeTab === 'daily') this.renderDaily(store);
    else if (this.activeTab === 'achievements') this.renderAchievements(store);
    else if (this.activeTab === 'talisman') this.renderTalismans(store);
    else if (this.activeTab === 'pass') this.renderBattlePass(store);
    else if (this.activeTab === 'pet') this.renderSpiritPet(store);
    else if (this.activeTab === 'codex') this.renderCodex(store);
    else if (this.activeTab === 'weekly') this.renderWeeklyAndLadder(store);
    else this.renderCloudAndTelemetry(store);
  }

  private renderCheckIn(store: CampaignSaveStore): void {
    const st = store.getCheckInState();
    const canClaim = store.canCheckInToday();
    const nextDay = st.cycleDay >= 7 ? 1 : st.cycleDay + 1;

    this.bodyEl.innerHTML = '';
    const banner = document.createElement('div');
    banner.className = 'checkin-banner';
    banner.innerHTML = `
      <div>
        <strong style="color:#ffe29a;font-size:15px;">七日循环签到 · 累计签到 ${st.totalDays} 天</strong>
        <div style="font-size:12px;color:#c2d4e4;margin-top:3px;">每日签到额外增加 +20 活跃度，第 7 日必得【仙品神兵宝匣】！</div>
      </div>
    `;
    const claimBtn = document.createElement('button');
    claimBtn.type = 'button';
    claimBtn.className = 'xianxia-btn primary';
    claimBtn.textContent = canClaim ? `立即签到 · 领第 ${nextDay} 日好礼` : '今日已签到';
    claimBtn.disabled = !canClaim;
    claimBtn.addEventListener('click', () => {
      const res = store.performDailyCheckIn();
      store.syncAchievements();
      this.showToast(res.reason, res.ok);
      this.callbacks.onDataChanged();
      this.render();
    });
    banner.appendChild(claimBtn);
    this.bodyEl.appendChild(banner);

    const grid = document.createElement('div');
    grid.className = 'checkin-grid';
    for (const r of CHECKIN_REWARDS) {
      const claimed = r.day <= st.cycleDay && !(canClaim && st.cycleDay >= 7);
      const isToday = canClaim && r.day === nextDay;
      const card = document.createElement('div');
      card.className = `checkin-card${r.day === 7 ? ' day7' : ''}${claimed ? ' claimed' : ''}${isToday ? ' today' : ''}`;
      card.innerHTML = `
        <div class="checkin-day">第 ${r.day} 日</div>
        <div class="checkin-name">${r.title}</div>
        <div class="checkin-desc">${r.desc}</div>
        <div class="checkin-tag">${claimed ? '✓ 已领取' : isToday ? '★ 今日可领' : '待解锁'}</div>
      `;
      if (isToday) {
        card.style.cursor = 'pointer';
        card.addEventListener('click', () => claimBtn.click());
      }
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);
  }

  private renderDaily(store: CampaignSaveStore): void {
    const daily = store.getDailyState();
    const comms = store.getTodayCommissions();
    this.bodyEl.innerHTML = '';

    // 1. Activity Chests bar (20 / 50 / 100)
    const actBox = document.createElement('div');
    actBox.className = 'act-box';
    const pct = Math.min(100, daily.activity);
    actBox.innerHTML = `
      <div class="act-head">
        <strong style="color:#8cf6e4;">今日活跃度：${daily.activity} / 100</strong>
        <span style="color:#b8ccdc;font-size:12px;">签到(+20) · 委托(+25) · 通关(+15) · 采药/炼丹(+10)</span>
      </div>
      <div class="act-bar-track"><div class="act-bar-fill" style="width:${pct}%"></div></div>
    `;
    const chestsRow = document.createElement('div');
    chestsRow.className = 'act-chests-row';
    for (const ch of ACTIVITY_CHESTS) {
      const claimed = daily.claimedActivityChests.includes(ch.threshold);
      const ready = daily.activity >= ch.threshold && !claimed;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `act-chest-btn${ready ? ' ready' : ''}${claimed ? ' claimed' : ''}`;
      btn.disabled = !ready;
      btn.innerHTML = `
        <div class="act-chest-top">
          <span>${ch.label} (${ch.threshold} 活跃)</span>
          <span>${claimed ? '✓ 已领' : ready ? '✦ 可领取' : `${daily.activity}/${ch.threshold}`}</span>
        </div>
        <div class="act-chest-desc">${ch.desc}</div>
      `;
      if (ready) {
        btn.addEventListener('click', () => {
          const res = store.claimActivityChest(ch.threshold);
          store.syncAchievements();
          this.showToast(res.reason, res.ok);
          this.callbacks.onDataChanged();
          this.render();
        });
      }
      chestsRow.appendChild(btn);
    }
    actBox.appendChild(chestsRow);
    this.bodyEl.appendChild(actBox);

    // 2. Four Daily Commissions
    const listEl = document.createElement('div');
    listEl.className = 'comm-list';
    for (const c of comms) {
      const prog = Math.min(c.target, daily.commissionProgress[c.id] ?? 0);
      const done = prog >= c.target;
      const claimed = daily.claimedCommissions.includes(c.id);
      const card = document.createElement('div');
      card.className = `comm-card${done && !claimed ? ' done' : ''}${claimed ? ' claimed' : ''}`;
      card.innerHTML = `
        <div class="comm-top">
          <span class="comm-title">${c.title}</span>
          <span class="comm-prog">${claimed ? '已完成' : `${prog} / ${c.target}`}</span>
        </div>
        <div class="comm-desc">${c.desc}</div>
        <div class="comm-foot">
          <span class="comm-reward">奖励：◆${c.rewardJade} 灵石 · 活跃+${c.activityPoints}</span>
          <div class="comm-actions"></div>
        </div>
      `;
      const actions = card.querySelector('.comm-actions') as HTMLElement;
      if (!done && !claimed) {
        const navBtn = document.createElement('button');
        navBtn.type = 'button';
        navBtn.className = 'ret-mini-btn';
        navBtn.textContent = c.kind === 'escort' ? '前往护送' : '自动寻路';
        navBtn.addEventListener('click', () => {
          this.close();
          this.callbacks.onTrackCommission(c);
        });
        actions.appendChild(navBtn);
      }
      const claimBtn = document.createElement('button');
      claimBtn.type = 'button';
      claimBtn.className = `ret-mini-btn${done && !claimed ? ' primary' : ''}`;
      claimBtn.textContent = claimed ? '已领取' : done ? '领取奖励' : '进行中';
      claimBtn.disabled = !done || claimed;
      claimBtn.addEventListener('click', () => {
        const res = store.claimDailyCommission(c.id);
        store.syncAchievements();
        this.showToast(res.reason, res.ok);
        this.callbacks.onDataChanged();
        this.render();
      });
      actions.appendChild(claimBtn);
      listEl.appendChild(card);
    }
    this.bodyEl.appendChild(listEl);

    // 3. 4/4 All-Clear Bonus
    const allClaimed = comms.every((c) => daily.claimedCommissions.includes(c.id));
    const bonusReady = allClaimed && !daily.claimedAllClearBonus;
    const bonusBar = document.createElement('div');
    bonusBar.className = 'comm-allclear-bar';
    bonusBar.innerHTML = `
      <div>
        <strong style="color:#ffe29a;">每日委托全勤总赏 (${daily.claimedCommissions.length}/4)</strong>
        <div style="font-size:12px;color:#c8dae8;margin-top:2px;">${DAILY_ALL_CLEAR_BONUS.desc}</div>
      </div>
    `;
    const bonusBtn = document.createElement('button');
    bonusBtn.type = 'button';
    bonusBtn.className = 'xianxia-btn primary';
    bonusBtn.textContent = daily.claimedAllClearBonus ? '今日总赏已领' : bonusReady ? '领取全勤总赏' : '完成全部4项可领';
    bonusBtn.disabled = !bonusReady;
    bonusBtn.addEventListener('click', () => {
      const res = store.claimDailyAllClearBonus();
      store.syncAchievements();
      this.showToast(res.reason, res.ok);
      this.callbacks.onDataChanged();
      this.render();
    });
    bonusBar.appendChild(bonusBtn);
    this.bodyEl.appendChild(bonusBar);
  }

  private renderAchievements(store: CampaignSaveStore): void {
    this.bodyEl.innerHTML = '';
    const ctx = store.getAchievementEvalContext();
    const unlockedTitles = store.getUnlockedTitles();
    const equippedTitle = store.getEquippedTitle();

    // 1. Overhead Titles Selector
    const titlesBox = document.createElement('div');
    titlesBox.className = 'titles-strip';
    titlesBox.innerHTML = `
      <div class="titles-strip-head">
        <span>头顶称号 (${unlockedTitles.length} / ${TITLES.length}) · 佩戴后实时显示于李逍遥头顶</span>
        <span style="font-size:12px;color:#8ef0dc;">${
          equippedTitle ? `当前佩戴：【${equippedTitle.name}】(${equippedTitle.bonusDesc})` : '未佩戴称号'
        }</span>
      </div>
    `;
    const chipList = document.createElement('div');
    chipList.className = 'titles-chip-list';

    const noneBtn = document.createElement('button');
    noneBtn.type = 'button';
    noneBtn.className = `title-chip-btn${!equippedTitle ? ' equipped' : ''}`;
    noneBtn.textContent = '隐藏称号';
    noneBtn.addEventListener('click', () => {
      this.callbacks.onEquipTitle(null);
      this.showToast('已隐藏头顶称号', true);
      this.render();
    });
    chipList.appendChild(noneBtn);

    for (const t of TITLES) {
      const unlocked = unlockedTitles.includes(t.id);
      const isEq = equippedTitle?.id === t.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `title-chip-btn${unlocked ? '' : ' locked'}${isEq ? ' equipped' : ''}`;
      btn.style.color = unlocked ? t.colorHex : '';
      btn.style.borderColor = unlocked ? t.borderHex : '';
      btn.title = `${t.desc} · 永久加成：${t.bonusDesc}`;
      btn.textContent = unlocked ? `${isEq ? '✦ ' : ''}${t.name} (${t.bonusDesc})` : `🔒 ${t.name}`;
      if (unlocked) {
        btn.addEventListener('click', () => {
          this.callbacks.onEquipTitle(t.id);
          this.showToast(`已佩戴头顶称号【${t.name}】（${t.bonusDesc}）`, true);
          this.render();
        });
      }
      chipList.appendChild(btn);
    }
    titlesBox.appendChild(chipList);
    this.bodyEl.appendChild(titlesBox);

    // 2. Category Filter Pills
    const catBar = document.createElement('div');
    catBar.className = 'ach-cat-bar';
    const unlockedCount = ACHIEVEMENTS.filter((a) => store.isAchievementUnlocked(a.id)).length;
    const cats: Array<{ id: AchievementCategory | 'all'; label: string }> = [
      { id: 'all', label: `全部 (${unlockedCount}/${ACHIEVEMENTS.length})` },
      ...(Object.entries(ACHIEVEMENT_CATEGORY_LABELS) as Array<[AchievementCategory, string]>).map(([id, label]) => ({
        id,
        label,
      })),
    ];
    for (const c of cats) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `ach-cat-pill${this.activeAchCategory === c.id ? ' active' : ''}`;
      pill.textContent = c.label;
      pill.addEventListener('click', () => {
        this.activeAchCategory = c.id;
        this.render();
      });
      catBar.appendChild(pill);
    }
    this.bodyEl.appendChild(catBar);

    // 3. Achievement Cards (claimable first, then unlocked, then in-progress)
    const filtered = ACHIEVEMENTS.filter((a) => this.activeAchCategory === 'all' || a.category === this.activeAchCategory)
      .slice()
      .sort((a, b) => {
        const aClaimable = store.isAchievementUnlocked(a.id) && !store.isAchievementClaimed(a.id) ? 2 : 0;
        const bClaimable = store.isAchievementUnlocked(b.id) && !store.isAchievementClaimed(b.id) ? 2 : 0;
        if (aClaimable !== bClaimable) return bClaimable - aClaimable;
        const aClaimed = store.isAchievementClaimed(a.id) ? -1 : 0;
        const bClaimed = store.isAchievementClaimed(b.id) ? -1 : 0;
        return bClaimed - aClaimed;
      });

    const grid = document.createElement('div');
    grid.className = 'ach-grid';
    for (const a of filtered) {
      const val = Math.min(a.target, a.progress(ctx));
      const pct = Math.min(100, Math.round((val / Math.max(1, a.target)) * 100));
      const unlocked = store.isAchievementUnlocked(a.id);
      const claimed = store.isAchievementClaimed(a.id);
      const titleReward = a.rewardTitleId ? TITLE_MAP[a.rewardTitleId] : null;
      const card = document.createElement('div');
      card.className = `ach-card${unlocked && !claimed ? ' claimable' : ''}${claimed ? ' claimed' : ''}`;
      card.innerHTML = `
        <div class="ach-card-top">
          <span class="ach-name">${a.name}</span>
          <span class="ach-pct">${val}/${a.target}</span>
        </div>
        <div class="ach-desc">${a.desc}</div>
        <div class="ach-bar"><span style="width:${pct}%"></span></div>
        <div class="ach-foot">
          <span>◆${a.rewardJade}${titleReward ? ` · 称号【${titleReward.name}】` : ''}</span>
        </div>
      `;
      const foot = card.querySelector('.ach-foot') as HTMLElement;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ret-mini-btn${unlocked && !claimed ? ' primary' : ''}`;
      btn.textContent = claimed ? '已领' : unlocked ? '领取' : `${pct}%`;
      btn.disabled = !unlocked || claimed;
      btn.addEventListener('click', () => {
        const res = store.claimAchievement(a.id);
        this.showToast(res.reason, res.ok);
        this.callbacks.onDataChanged();
        this.render();
      });
      foot.appendChild(btn);
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);
  }

  private renderTalismans(store: CampaignSaveStore): void {
    const equippedId = store.getEquippedTalisman();
    const plat = getActivePlatformProfile();
    this.bodyEl.innerHTML = `
      <div class="checkin-banner" style="margin-bottom:14px;">
        <div>
          <strong style="color:#ffe29a;font-size:15px;">${plat.talismanSectionTitle}</strong>
          <div style="font-size:12px;color:#c2d4e4;margin-top:3px;">择一随身法宝入阵，战前备战弹窗亦可随时二选一或切换！</div>
        </div>
      </div>
    `;
    const grid = document.createElement('div');
    grid.className = 'talisman-grid';
    for (const t of TALISMAN_DEFS) {
      const isEq = t.id === equippedId;
      const card = document.createElement('div');
      card.className = `talisman-card${isEq ? ' equipped' : ''}`;
      card.innerHTML = `
        <div class="talisman-head">
          <span class="talisman-glyph" style="background:${t.accentHex}">${t.glyph}</span>
          <div>
            <div class="talisman-name">${t.name}</div>
            <div class="talisman-tag">${t.tag}</div>
          </div>
        </div>
        <div class="talisman-detail">${t.detail}</div>
        <div class="talisman-foot">
          <span>冷却 ${t.cooldownSec}s</span>
          <strong style="color:${isEq ? '#ffe48a' : '#8fd4e4'}">${isEq ? '✦ 已装备' : '点击装备'}</strong>
        </div>
      `;
      card.addEventListener('click', () => {
        this.callbacks.onSelectTalisman(t.id);
        this.showToast(plat.talismanEquippedToast(t.name), true);
        this.render();
      });
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);
  }

  private renderBattlePass(store: CampaignSaveStore): void {
    const bp = store.getBattlePassState();
    const prog = getBattlePassLevel(bp.xp);
    this.bodyEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'p1-hero-banner';
    head.innerHTML = `
      <div>
        <strong style="color:#ffe28a;font-size:15px;">✦ ${BATTLE_PASS_SEASON.name} · 免费 50 级全额畅领</strong>
        <div style="font-size:12px;color:#c8dff2;margin-top:4px;">
          当前等级 <b>Lv.${prog.level} / ${BATTLE_PASS_SEASON.maxLevel}</b>（经验 ${prog.currentXp}/${prog.nextXp}）· 满级送赛季限定皮肤【${BATTLE_PASS_SEASON.finalSkinName}】！
        </div>
      </div>
      <div style="font-size:12px;color:#8ef2e0;">通关 / 委托 / 秘境 / 机关解谜均获仙缘经验</div>
    `;
    this.bodyEl.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'p1-bp-grid';
    for (const tier of BATTLE_PASS_TIERS) {
      const unlocked = prog.level >= tier.level;
      const claimed = bp.claimedLevels.includes(tier.level);
      const card = document.createElement('div');
      card.className = `p1-bp-card${tier.highlight ? ' highlight' : ''}${claimed ? ' claimed' : ''}`;
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="color:${tier.highlight ? '#ffe078' : '#8cd8f2'}">Lv.${tier.level}</strong>
          <span style="font-size:11px;color:${claimed ? '#6fe0b8' : unlocked ? '#ffe078' : '#8094a8'}">
            ${claimed ? '已领取' : unlocked ? '可领取' : '未达成'}
          </span>
        </div>
        <div style="font-size:12px;color:#e6f0fa;">${tier.label}</div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'util-btn';
      btn.disabled = !unlocked || claimed;
      btn.textContent = claimed ? '✓ 已收' : unlocked ? '领取奖励' : `需 Lv.${tier.level}`;
      btn.addEventListener('click', () => {
        const res = store.claimBattlePassLevel(tier.level);
        this.showToast(res.reason, res.ok);
        if (res.ok) this.callbacks.onDataChanged();
        this.render();
      });
      card.appendChild(btn);
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);
  }

  private renderSpiritPet(store: CampaignSaveStore): void {
    const st = store.getSpiritPetState();
    const activeBonus = store.getSpiritPetBonuses();
    this.bodyEl.innerHTML = '';

    const banner = document.createElement('div');
    banner.className = 'p1-hero-banner';
    const nextXp = getPetXpForNextLevel(activeBonus.level);
    const curXp = st.xp[activeBonus.pet.id] ?? 0;
    banner.innerHTML = `
      <div>
        <strong style="color:#8cf6e4;font-size:15px;">${activeBonus.pet.icon} 当前随行灵宠：${activeBonus.pet.name} Lv.${activeBonus.level}/${MAX_PET_LEVEL}</strong>
        <div style="font-size:12px;color:#cde0ee;margin-top:4px;">
          自动拾取半径 <b>${activeBonus.lootRadius}m</b> · 灵气经验 ${curXp}/${nextXp} · 永久加成：剑伤 +${Math.round(activeBonus.atkPct * 100)}% / 气血 +${activeBonus.hpBonus} / 暴击 +${Math.round(activeBonus.critRate * 100)}%
        </div>
      </div>
    `;
    this.bodyEl.appendChild(banner);

    const grid = document.createElement('div');
    grid.className = 'p1-pet-grid';
    for (const pet of SPIRIT_PETS) {
      const unlocked = st.unlockedIds.includes(pet.id);
      const isEq = st.activePetId === pet.id;
      const lv = st.levels[pet.id] ?? 1;
      const elemMeta = ELEMENT_META[pet.element];
      const card = document.createElement('div');
      card.className = `p1-card${isEq ? ' active' : ''}`;
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="color:${pet.accentHex};font-size:15px;">${pet.icon} ${pet.name}</strong>
          <span style="font-size:11px;color:${elemMeta.colorHex}">${elemMeta.icon}${elemMeta.name} · Lv.${lv}</span>
        </div>
        <div style="font-size:11px;color:#b8d0e2;">${pet.title}</div>
        <div style="font-size:12px;color:#dbeaf6;line-height:1.45;">${pet.desc}</div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'xianxia-btn primary';
      btn.style.marginTop = '6px';
      btn.disabled = isEq;
      btn.textContent = isEq ? '✦ 正在随行' : unlocked ? '切换随行' : `结契解锁（◆${pet.unlockCostJade}）`;
      btn.addEventListener('click', () => {
        const res = store.unlockOrEquipSpiritPet(pet.id);
        this.showToast(res.reason, res.ok);
        if (res.ok) {
          this.callbacks.onPetChanged?.();
          this.callbacks.onDataChanged();
        }
        this.render();
      });
      card.appendChild(btn);
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);

    // Feed active pet using Alchemy Materials
    const feedBox = document.createElement('div');
    feedBox.className = 'p1-section-box';
    feedBox.style.marginTop = '12px';
    feedBox.innerHTML = `<h3 class="p1-section-title">喂养当前灵宠（消耗炼丹药材/灵石矿提升灵宠等级）</h3>`;
    const row = document.createElement('div');
    row.className = 'p1-feed-row';
    for (const mat of CRAFT_MATERIALS) {
      const xpVal = PET_FEED_XP_MAP[mat.id];
      if (!xpVal) continue;
      const qty = store.getMaterialCount(mat.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'util-btn';
      btn.disabled = qty < 1 || activeBonus.level >= MAX_PET_LEVEL;
      btn.textContent = `${mat.icon} ${mat.shortName} (余${qty}) → +${xpVal}经验`;
      btn.addEventListener('click', () => {
        const res = store.feedSpiritPet(mat.id as MaterialId);
        this.showToast(res.reason, res.ok);
        if (res.ok) {
          this.callbacks.onPetChanged?.();
          this.callbacks.onDataChanged();
        }
        this.render();
      });
      row.appendChild(btn);
    }
    feedBox.appendChild(row);
    this.bodyEl.appendChild(feedBox);
  }

  private renderCodex(store: CampaignSaveStore): void {
    const summary = store.getCodexSummary();
    this.bodyEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'p1-hero-banner';
    head.innerHTML = `
      <div>
        <strong style="color:#ffe292;font-size:15px;">三卷仙域图鉴 · 集齐图录永久提升全队属性</strong>
        <div style="font-size:12px;color:#cde0ee;margin-top:4px;">
          图鉴永久加护：剑伤 <b>+${Math.round(summary.atkPctBonus * 100)}%</b> · 气血 <b>+${summary.hpBonus}</b> · 暴击 <b>+${(summary.critRateBonus * 100).toFixed(1)}%</b> · 回气 <b>+${Math.round(summary.spiritRegenBonus * 100)}%</b>
        </div>
      </div>
    `;
    this.bodyEl.appendChild(head);

    const subBar = document.createElement('div');
    subBar.className = 'ach-cat-bar';
    const vols: Array<{ id: 'bestiary' | 'weapon' | 'herbal'; label: string }> = [
      { id: 'bestiary', label: `妖物志 (${summary.bestiaryUnlocked.length}/${summary.bestiaryTotal})` },
      { id: 'weapon', label: `兵器谱 (${summary.weaponUnlocked.length}/${summary.weaponTotal})` },
      { id: 'herbal', label: `本草纲目 (${summary.herbalUnlocked.length}/${summary.herbalTotal})` },
    ];
    for (const v of vols) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ach-cat-pill${this.activeCodexVol === v.id ? ' active' : ''}`;
      b.textContent = v.label;
      b.addEventListener('click', () => {
        this.activeCodexVol = v.id;
        this.render();
      });
      subBar.appendChild(b);
    }
    this.bodyEl.appendChild(subBar);

    const grid = document.createElement('div');
    grid.className = 'p1-codex-grid';

    if (this.activeCodexVol === 'bestiary') {
      for (const b of BESTIARY_ENTRIES) {
        const ok = summary.bestiaryUnlocked.includes(b.id);
        const elem = ELEMENT_META[b.element];
        const card = document.createElement('div');
        card.className = `p1-card${ok ? ' active' : ''}`;
        card.style.opacity = ok ? '1' : '0.58';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;">
            <strong style="color:${ok ? '#ffe088' : '#8ea2b4'}">${ok ? b.name : '？？？(未遭遇)'}</strong>
            <span style="font-size:11px;color:${elem.colorHex}">${elem.icon}${elem.name}</span>
          </div>
          <div style="font-size:11px;color:#9cc0d6;">出没：${b.region}</div>
          <div style="font-size:12px;color:#e4f0fa;">弱点：${ok ? b.weakness : '击败后解锁详尽弱点情报'}</div>
          <div style="font-size:11px;color:#8de8d0;">掉落：${b.dropHint}</div>
        `;
        grid.appendChild(card);
      }
    } else if (this.activeCodexVol === 'weapon') {
      for (const item of SHOP_ITEMS.filter((i) => i.category !== 'skin')) {
        const ok = summary.weaponUnlocked.includes(item.id);
        const card = document.createElement('div');
        card.className = `p1-card${ok ? ' active' : ''}`;
        card.style.opacity = ok ? '1' : '0.55';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;">
            <strong style="color:${ok ? '#7df2e0' : '#8ea2b4'}">${item.name}</strong>
            <span style="font-size:11px;color:#ffd87a">${ok ? '已收录' : '未收录'}</span>
          </div>
          <div style="font-size:11px;color:#9cc0d6;">${item.badge}</div>
          <div style="font-size:12px;color:#dbe8f5;">${item.desc}</div>
        `;
        grid.appendChild(card);
      }
    } else {
      for (const m of CRAFT_MATERIALS) {
        const ok = summary.herbalUnlocked.includes(m.id);
        const card = document.createElement('div');
        card.className = `p1-card${ok ? ' active' : ''}`;
        card.style.opacity = ok ? '1' : '0.6';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;">
            <strong style="color:${m.accentHex}">${m.icon} ${m.name}</strong>
            <span style="font-size:11px;color:#8ef2d8">存量 ${store.getMaterialCount(m.id)}</span>
          </div>
          <div style="font-size:11px;color:#9cc0d6;">来源：${m.source}</div>
          <div style="font-size:12px;color:#dbe8f5;">${m.desc}</div>
        `;
        grid.appendChild(card);
      }
      for (const ex of ALCHEMY_ELIXIRS) {
        const ok = summary.herbalUnlocked.includes(ex.id);
        const card = document.createElement('div');
        card.className = `p1-card${ok ? ' active' : ''}`;
        card.style.opacity = ok ? '1' : '0.6';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;">
            <strong style="color:#ffd87a">${ex.icon} ${ex.name}</strong>
            <span style="font-size:11px;color:#8ef2d8">${ok ? '已炼制' : '未炼制'}</span>
          </div>
          <div style="font-size:12px;color:#dbe8f5;">${ex.effectSummary} · ${ex.desc}</div>
        `;
        grid.appendChild(card);
      }
    }

    this.bodyEl.appendChild(grid);
  }

  private renderWeeklyAndLadder(store: CampaignSaveStore): void {
    this.bodyEl.innerHTML = '';
    const realm = getActiveWeeklyRealm();
    const clearedThisWeek = store.isWeeklyRealmClearedThisWeek();

    // 1. Weekly Rotating Set Realm
    const wkBox = document.createElement('div');
    wkBox.className = 'p1-section-box';
    wkBox.innerHTML = `
      <h3 class="p1-section-title">⚔ 本周周常秘境（每周首通必掉指定套装部件 + 祥云羊脂）</h3>
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
        <div>
          <strong style="color:#7cf2e2;font-size:15px;">${realm.name}</strong>
          <div style="font-size:12px;color:#cde0ee;margin-top:3px;">${realm.subtitle} · 推荐战力 ${realm.recommendedPower}</div>
          <div style="font-size:12px;color:${clearedThisWeek ? '#70e8b8' : '#ffe284'};margin-top:4px;">
            ${clearedThisWeek ? '✓ 本周首通套装已领取（仍可重复挑战赚取灵石）' : `✦ 本周首通未领：必掉【${realm.setName}】玄/仙品部件 + ◆${realm.firstClearJade} + 祥云羊脂×${realm.firstClearYangzhi}`}
          </div>
        </div>
      </div>
    `;
    const launchBtn = document.createElement('button');
    launchBtn.type = 'button';
    launchBtn.className = 'xianxia-btn primary';
    launchBtn.style.marginTop = '8px';
    launchBtn.textContent = clearedThisWeek ? '再次挑战本周秘境' : '立即挑战周常秘境';
    launchBtn.addEventListener('click', () => {
      this.close();
      this.callbacks.onLaunchWeeklyRealm?.(realm);
    });
    wkBox.appendChild(launchBtn);
    this.bodyEl.appendChild(wkBox);

    // 2. 1v1 Ladder Rank
    const ladder = store.getLadderState();
    const rank = resolveLadderRank(ladder.elo);
    const ladBox = document.createElement('div');
    ladBox.className = 'p1-section-box';
    ladBox.innerHTML = `
      <h3 class="p1-section-title">🏆 1v1 仙门天梯段位（外门 → 内门 → 真传 → 长老 → 掌门）</h3>
      <div class="p1-kpi-grid">
        <div class="p1-kpi"><div class="p1-kpi-label">当前仙门品阶</div><div class="p1-kpi-val" style="color:${rank.tier.accentHex}">${rank.fullLabel}</div></div>
        <div class="p1-kpi"><div class="p1-kpi-label">天梯积分 Elo</div><div class="p1-kpi-val">${ladder.elo}（峰值 ${ladder.peakElo}）</div></div>
        <div class="p1-kpi"><div class="p1-kpi-label">赛季战绩</div><div class="p1-kpi-val">${ladder.wins}胜 ${ladder.losses}负</div></div>
        <div class="p1-kpi"><div class="p1-kpi-label">赛季头像框</div><div class="p1-kpi-val" style="font-size:13px">${rank.tier.frameName}</div></div>
      </div>
    `;
    const matchBtn = document.createElement('button');
    matchBtn.type = 'button';
    matchBtn.className = 'xianxia-btn primary';
    matchBtn.style.marginTop = '10px';
    matchBtn.textContent = '1v1 天梯快速匹配';
    matchBtn.addEventListener('click', () => {
      this.close();
      this.callbacks.onStartLadderMatch?.();
    });
    ladBox.appendChild(matchBtn);
    this.bodyEl.appendChild(ladBox);

    // 3. Friends & Recent Co-op / 1v1 Players
    const social = store.getSocialPlayers();
    const socBox = document.createElement('div');
    socBox.className = 'p1-section-box';
    socBox.innerHTML = `<h3 class="p1-section-title">🤝 好友与最近同玩（支持至多 4 人组队闯关）</h3>`;
    if (social.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:12px;color:#9eb6c8;';
      empty.textContent = '尚未有联机同玩记录。完成任意双人/四人组队或 1v1 对局后，同门将自动记录在此支持一键加好友与跟房！';
      socBox.appendChild(empty);
    } else {
      for (const p of social) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.08);font-size:12px;';
        row.innerHTML = `
          <div>
            <strong style="color:${p.isFriend ? '#ffe07a' : '#dbeaf5'}">${p.isFriend ? '★ ' : ''}${p.name}</strong>
            <span style="color:#96b0c4;margin-left:6px;">同游 ${p.gamesTogether} 局 · 最近房间 ${p.lastRoomCode || '--'}</span>
          </div>
        `;
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:6px;';
        const fBtn = document.createElement('button');
        fBtn.type = 'button';
        fBtn.className = 'util-btn';
        fBtn.textContent = p.isFriend ? '已为好友' : '加好友';
        fBtn.addEventListener('click', () => {
          store.toggleFriend(p.id);
          this.render();
        });
        actions.appendChild(fBtn);
        if (p.lastRoomCode) {
          const jBtn = document.createElement('button');
          jBtn.type = 'button';
          jBtn.className = 'util-btn';
          jBtn.textContent = `进房 ${p.lastRoomCode}`;
          jBtn.addEventListener('click', () => {
            this.close();
            this.callbacks.onJoinFriendRoom?.(p.lastRoomCode);
          });
          actions.appendChild(jBtn);
        }
        row.appendChild(actions);
        socBox.appendChild(row);
      }
    }
    this.bodyEl.appendChild(socBox);
  }

  private renderCloudAndTelemetry(store: CampaignSaveStore): void {
    this.bodyEl.innerHTML = '';

    // 1. Cloud Save Account & Sync
    const cloudBox = document.createElement('div');
    cloudBox.className = 'p1-section-box';
    const curAcct = getCloudAccountLabel();
    const lastSync = store.data.cloudUpdatedAt ? new Date(store.data.cloudUpdatedAt).toLocaleString() : '尚未同步';
    cloudBox.innerHTML = `
      <h3 class="p1-section-title">☁ 云存档账号绑定与跨端同步</h3>
      <div style="font-size:12px;color:#c2d6e8;">当前绑定账号：<b>${curAcct}</b> · 上次云端同步：${lastSync}</div>
    `;
    const row = document.createElement('div');
    row.className = 'p1-cloud-row';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'p1-input';
    input.placeholder = '输入手机号或自定义账号ID';
    input.value = curAcct;

    const bindBtn = document.createElement('button');
    bindBtn.type = 'button';
    bindBtn.className = 'util-btn';
    bindBtn.textContent = '绑定账号';
    bindBtn.addEventListener('click', () => {
      const r = setCustomCloudAccountId(input.value);
      this.showToast(r.msg, r.ok);
      this.render();
    });

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'xianxia-btn primary';
    upBtn.textContent = '上传云存档';
    upBtn.addEventListener('click', async () => {
      upBtn.disabled = true;
      const r = await uploadCloudSave(store.data);
      if (r.ok && r.updatedAt) {
        store.data.cloudUpdatedAt = r.updatedAt;
      }
      this.showToast(r.msg, r.ok);
      upBtn.disabled = false;
      this.render();
    });

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'xianxia-btn';
    dlBtn.textContent = '从云端恢复';
    dlBtn.addEventListener('click', async () => {
      dlBtn.disabled = true;
      const r = await downloadCloudSave();
      if (r.ok && r.data && store.importCloudSave(r.data)) {
        this.showToast('云存档恢复成功！角色进度已更新', true);
        this.callbacks.onCloudRestored?.();
        this.callbacks.onDataChanged();
      } else {
        this.showToast(r.msg, false);
      }
      dlBtn.disabled = false;
      this.render();
    });

    row.append(input, bindBtn, upBtn, dlBtn);
    cloudBox.appendChild(row);
    this.bodyEl.appendChild(cloudBox);

    // 2. Offline Idle Rewards Status
    const offBox = document.createElement('div');
    offBox.className = 'p1-section-box';
    const off = store.computePendingOfflineRewards();
    offBox.innerHTML = `
      <h3 class="p1-section-title">🌙 离线挂机吐纳收益（按境界每小时结算，上限 8 小时）</h3>
      <div style="font-size:12px;color:#cde0ee;">
        ${off.eligible ? `已离线 ${off.cappedMinutes} 分钟，可领取 ◆${off.jade} 灵石 + 炼丹药材！` : `当前在线历练中，离开游戏满 5 分钟后再次上线即可自动弹窗结算挂机收益。`}
      </div>
    `;
    if (off.eligible) {
      const claimOff = document.createElement('button');
      claimOff.type = 'button';
      claimOff.className = 'xianxia-btn primary';
      claimOff.style.marginTop = '8px';
      claimOff.textContent = '立即领取挂机收益';
      claimOff.addEventListener('click', () => {
        const res = store.claimOfflineRewards();
        this.showToast(res.summary, res.ok);
        if (res.ok) this.callbacks.onDataChanged();
        this.render();
      });
      offBox.appendChild(claimOff);
    }
    this.bodyEl.appendChild(offBox);

    // 3. Gameplay Telemetry & Quality Benchmark Insights
    const tel = this.callbacks.getTelemetrySummary?.() ?? {
      sessions: 1,
      totalClears: 0,
      totalDeaths: 0,
      hardestStageId: null,
      topSkill: '普攻',
      totalReactions: 0,
    };
    const qualTxt = this.callbacks.getQualitySummary?.() ?? '自动画质已就绪';
    const telBox = document.createElement('div');
    telBox.className = 'p1-section-box';
    telBox.innerHTML = `
      <h3 class="p1-section-title">📊 实战数据埋点与设备画质跑分</h3>
      <div style="font-size:12px;color:#a8c8e0;margin-bottom:6px;">设备画质诊断：${qualTxt}</div>
      <div class="p1-kpi-grid">
        <div class="p1-kpi"><div class="p1-kpi-label">累计登剑会话</div><div class="p1-kpi-val">${tel.sessions}</div></div>
        <div class="p1-kpi"><div class="p1-kpi-label">通关总场次</div><div class="p1-kpi-val">${tel.totalClears}</div></div>
        <div class="p1-kpi"><div class="p1-kpi-label">阵亡次数</div><div class="p1-kpi-val">${tel.totalDeaths}</div></div>
        <div class="p1-kpi"><div class="p1-kpi-label">最高难卡点关</div><div class="p1-kpi-val">${tel.hardestStageId ? `第 ${tel.hardestStageId} 关` : '无'}</div></div>
        <div class="p1-kpi"><div class="p1-kpi-label">最常用招式</div><div class="p1-kpi-val">${formatTelemetrySkillLabel(tel.topSkill)}</div></div>
        <div class="p1-kpi"><div class="p1-kpi-label">五行反应触发</div><div class="p1-kpi-val">${tel.totalReactions}</div></div>
      </div>
    `;
    this.bodyEl.appendChild(telBox);
  }
}
