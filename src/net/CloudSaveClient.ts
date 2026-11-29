import { resolveDefaultWsUrl } from './MultiplayerClient';
import type { CampaignSaveData } from '../game/CampaignData';

const ACCOUNT_ID_KEY = 'shushan_cloud_account_id_v1';
const ACCOUNT_LABEL_KEY = 'shushan_cloud_account_label_v1';

/** Resolves HTTP(S) REST API base URL matching the live multiplayer server. */
export function resolveApiBaseUrl(): string {
  const ws = resolveDefaultWsUrl();
  const http = ws.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
  return http.replace(/\/ws\/?$/i, '');
}

export function getOrCreateCloudAccountId(): string {
  try {
    const existing = localStorage.getItem(ACCOUNT_ID_KEY);
    if (existing && existing.length >= 6) return existing;
    const id = `shushan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(ACCOUNT_ID_KEY, id);
    return id;
  } catch {
    return 'shushan_local_guest';
  }
}

export function setCustomCloudAccountId(rawInput: string): { ok: boolean; accountId: string; msg: string } {
  const clean = rawInput.trim().replace(/[^a-zA-Z0-9_\-@.+]/g, '').slice(0, 32);
  if (clean.length < 4) {
    return { ok: false, accountId: getOrCreateCloudAccountId(), msg: '账号/手机号长度需至少 4 位' };
  }
  try {
    localStorage.setItem(ACCOUNT_ID_KEY, clean);
    localStorage.setItem(ACCOUNT_LABEL_KEY, clean);
  } catch {
    // ignore
  }
  return { ok: true, accountId: clean, msg: `已绑定云端账号：${clean}` };
}

export function getCloudAccountLabel(): string {
  try {
    return localStorage.getItem(ACCOUNT_LABEL_KEY) || getOrCreateCloudAccountId();
  } catch {
    return getOrCreateCloudAccountId();
  }
}

export interface CloudSyncResult {
  ok: boolean;
  msg: string;
  updatedAt?: number;
  data?: CampaignSaveData;
}

export async function uploadCloudSave(saveData: CampaignSaveData): Promise<CloudSyncResult> {
  const accountId = getOrCreateCloudAccountId();
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4500);
    const res = await fetch(`${resolveApiBaseUrl()}/api/cloud-save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        updatedAt: Date.now(),
        save: saveData,
      }),
      signal: ctrl.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, msg: `云端同步暂不可用 (HTTP ${res.status})，本地存档已安全保存` };
    }
    const json = (await res.json()) as { updatedAt?: number };
    return { ok: true, msg: `云存档上传成功（账号 ${accountId}）`, updatedAt: json.updatedAt ?? Date.now() };
  } catch {
    return { ok: false, msg: '当前网络无法连接云存档服，已保留本地存档' };
  }
}

export async function downloadCloudSave(): Promise<CloudSyncResult> {
  const accountId = getOrCreateCloudAccountId();
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4500);
    const res = await fetch(
      `${resolveApiBaseUrl()}/api/cloud-save?accountId=${encodeURIComponent(accountId)}`,
      { signal: ctrl.signal },
    );
    window.clearTimeout(timer);
    if (res.status === 404) {
      return { ok: false, msg: `账号 ${accountId} 尚无云端备份，请先上传存档` };
    }
    if (!res.ok) {
      return { ok: false, msg: `云端拉取失败 (HTTP ${res.status})` };
    }
    const json = (await res.json()) as { save?: CampaignSaveData; updatedAt?: number };
    if (!json.save || typeof json.save !== 'object') {
      return { ok: false, msg: '云端存档格式为空' };
    }
    return { ok: true, msg: '云存档已同步恢复！', data: json.save, updatedAt: json.updatedAt };
  } catch {
    return { ok: false, msg: '无法连接云存档服务器，请稍后再试' };
  }
}

export async function submitLadderScoreToServer(payload: {
  accountId: string;
  name: string;
  elo: number;
  wins: number;
  losses: number;
}): Promise<Array<{ name: string; elo: number; wins: number; losses: number }> | null> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(`${resolveApiBaseUrl()}/api/ladder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const d = (await res.json()) as { top?: Array<{ name: string; elo: number; wins: number; losses: number }> };
    return Array.isArray(d.top) ? d.top : null;
  } catch {
    return null;
  }
}
