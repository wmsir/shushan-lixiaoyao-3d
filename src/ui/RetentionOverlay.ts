import './retention-overlay.css';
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

export type RetentionTabId = 'checkin' | 'daily' | 'achievements' | 'talisman';

export interface RetentionOverlayCallbacks {
  onClose?: () => void;
  onDataChanged: () => void;
  onTrackCommission: (comm: DailyCommissionDef) => void;
  onSelectTalisman: (id: TalismanId) => void;
  onEquipTitle: (titleId: string | null) => void;
}

export class RetentionOverlay {
  private readonly root: HTMLDivElement;
  private readonly toastEl: HTMLElement;
  private readonly tabsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private saveStore: CampaignSaveStore | null = null;
  private activeTab: RetentionTabId = 'checkin';
  private activeAchCategory: AchievementCategory | 'all' = 'all';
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
            <h2 class="ret-title">仙途日志 · 签到 / 委托 / 成就 / 法宝</h2>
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
    this.toastEl.textContent = msg;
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

    const tabs: Array<{ id: RetentionTabId; label: string; dot: number }> = [
      { id: 'checkin', label: '七日签到', dot: checkInReady },
      { id: 'daily', label: '每日委托 & 活跃度', dot: dailyReady },
      { id: 'achievements', label: '成就与称号 (50)', dot: achReady },
      { id: 'talisman', label: '随身法宝', dot: 0 },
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
    else this.renderTalismans(store);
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
    this.bodyEl.innerHTML = `
      <div class="checkin-banner" style="margin-bottom:14px;">
        <div>
          <strong style="color:#ffe29a;font-size:15px;">随身法宝 · 召唤师技能（快捷键 T / 手游轮盘小键）</strong>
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
        this.showToast(`已装备随身法宝【${t.name}】（快捷键 T）`, true);
        this.render();
      });
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);
  }
}
