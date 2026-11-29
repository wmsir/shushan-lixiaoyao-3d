#!/usr/bin/env node
/**
 * 《仙剑 · 锁妖剑台》轻量 Node.js 实时联机与云端服务 (v1.71)
 * - 零第三方依赖：纯 Node.js 原生 http + crypto RFC 6455 WebSocket + REST API
 * - 4 人组队 Co-op 房间 + 2 人 Solo 1v1 天梯对决（完全兼容旧版 2 人协议）
 * - 30 秒断线重连保护窗（reconnect_room），避免短暂弱网中断对局
 * - HTTP REST API：/health、/api/cloud-save、/api/telemetry、/api/ladder、/api/world-boss-clock
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const HOST = process.env.MP_HOST || '0.0.0.0';
const PORT = Number(process.env.MP_PORT || '18099');
const DATA_DIR = process.env.MP_DATA_DIR || path.join(process.cwd(), '.mp-data');
const RECONNECT_GRACE_MS = 30_000;

const RELAY_TYPES = new Set([
  'state',
  'action',
  'enemy_sync',
  'enemy_hit',
  'pvp_hit',
  'stage_sync',
  'rematch',
  'revive',
  'chat',
]);

let seq = 0;
let totalMatches = 0;
const startedAt = Date.now();
const rooms = new Map();
const conns = new Set();
const reconnectTickets = new Map(); // `${code}:${memberId}` -> { roomCode, memberId, role, name, heroId, expiresAt }

// Lightweight JSON-backed persistent stores (cloud saves, telemetry, 1v1 ladder)
const cloudSaves = new Map();
const ladderBoard = new Map();
const telemetryAggregate = { reports: 0, totalClears: 0, totalDeaths: 0, skillUses: {}, reactionCounts: {}, recentDeaths: [] };

function ensureDataDir() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch {
    // ignore read-only fs
  }
}

function loadPersistentJson(file, fallback) {
  try {
    const p = path.join(DATA_DIR, file);
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    // ignore
  }
  return fallback;
}

function savePersistentJson(file, obj) {
  try {
    ensureDataDir();
    fs.writeFileSync(path.join(DATA_DIR, file), JSON.stringify(obj), 'utf8');
  } catch {
    // ignore
  }
}

// Hydrate saved data on boot
for (const [k, v] of Object.entries(loadPersistentJson('cloud-saves.json', {}))) {
  cloudSaves.set(k, v);
}
for (const [k, v] of Object.entries(loadPersistentJson('ladder.json', {}))) {
  ladderBoard.set(k, v);
}

function sendWsFrame(conn, opcode, payloadBuf) {
  if (conn.closed || conn.socket.destroyed) return;
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  try {
    conn.socket.write(Buffer.concat([header, payloadBuf]));
  } catch {
    closeConn(conn, true);
  }
}

function sendJson(conn, obj) {
  sendWsFrame(conn, 0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
}

function getRoomMemberList(room) {
  const list = [];
  for (const m of room.members.values()) {
    list.push({
      id: m.id,
      name: m.name,
      role: m.id === room.hostId ? 'host' : 'guest',
      heroId: m.heroId || 'xiaoyao',
    });
  }
  return list;
}

function broadcastRoom(room, payload, excludeId = null) {
  for (const m of room.members.values()) {
    if (excludeId && m.id === excludeId) continue;
    if (!m.closed) sendJson(m, payload);
  }
}

function allocCode() {
  for (let i = 0; i < 200; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(10000 + Math.random() * 90000));
}

function leaveRoom(conn, allowReconnectGrace = false) {
  const code = conn.roomCode;
  if (!code) return;
  conn.roomCode = null;
  const room = rooms.get(code);
  if (!room) return;

  room.members.delete(conn.id);
  const remaining = Array.from(room.members.values()).filter((m) => !m.closed);

  if (allowReconnectGrace && remaining.length > 0) {
    const ticketKey = `${code}:${conn.id}`;
    reconnectTickets.set(ticketKey, {
      roomCode: code,
      memberId: conn.id,
      role: conn.id === room.hostId ? 'host' : 'guest',
      name: conn.name,
      heroId: conn.heroId || 'xiaoyao',
      expiresAt: Date.now() + RECONNECT_GRACE_MS,
    });
    broadcastRoom(room, {
      t: 'peer_reconnecting',
      id: conn.id,
      name: conn.name,
      timeoutSec: Math.round(RECONNECT_GRACE_MS / 1000),
      members: getRoomMemberList(room),
    });
    return;
  }

  if (remaining.length === 0) {
    rooms.delete(code);
    return;
  }

  // Promote a surviving member if host left voluntarily
  if (conn.id === room.hostId) {
    const nextHost = remaining[0];
    room.hostId = nextHost.id;
    nextHost.role = 'host';
    broadcastRoom(room, {
      t: 'peer_left',
      id: conn.id,
      reason: `${conn.name} 已离开房间，已由 ${nextHost.name} 接任房主`,
      members: getRoomMemberList(room),
      newHostId: nextHost.id,
    });
  } else {
    broadcastRoom(room, {
      t: 'peer_left',
      id: conn.id,
      reason: `${conn.name} 已离开房间`,
      members: getRoomMemberList(room),
    });
  }
}

function closeConn(conn, unexpected = false) {
  if (conn.closed) return;
  conn.closed = true;
  conns.delete(conn);
  leaveRoom(conn, unexpected);
  try {
    sendWsFrame(conn, 0x8, Buffer.alloc(0));
  } catch {
    // ignore
  }
  try {
    conn.socket.end();
    conn.socket.destroy();
  } catch {
    // ignore
  }
}

function joinIntoRoom(room, joiner) {
  room.members.set(joiner.id, joiner);
  room.started = room.members.size >= 2;
  joiner.roomCode = room.code;
  joiner.role = joiner.id === room.hostId ? 'host' : 'guest';
  if (room.members.size === 2) totalMatches += 1;

  const members = getRoomMemberList(room);
  const host = room.members.get(room.hostId) || members[0];
  const firstGuest = members.find((m) => m.id !== room.hostId) || members[0];

  for (const m of room.members.values()) {
    sendJson(m, {
      t: 'room_ready',
      code: room.code,
      mode: room.mode,
      stage: room.stage,
      role: m.id === room.hostId ? 'host' : 'guest',
      memberId: m.id,
      hostName: host?.name || '李逍遥',
      guestName: firstGuest?.name || joiner.name,
      members,
      maxMembers: room.maxMembers,
    });
  }
}

function handleMessage(conn, msg) {
  const t = msg.t;
  if (t === 'ping') {
    sendJson(conn, { t: 'pong', ts: msg.ts || 0 });
    return;
  }

  if (t === 'create_room') {
    leaveRoom(conn, false);
    const mode = msg.mode === 'solo' ? 'solo' : 'coop';
    const stage = Math.max(1, Math.min(25, Number(msg.stage || 1) | 0));
    const maxMembers = mode === 'solo' ? 2 : Math.max(2, Math.min(4, Number(msg.maxMembers || 4) | 0));
    conn.name = String(msg.name || '李逍遥').slice(0, 16);
    conn.heroId = String(msg.heroId || 'xiaoyao').slice(0, 16);
    const code = allocCode();
    const room = {
      code,
      mode,
      stage,
      maxMembers,
      hostId: conn.id,
      members: new Map([[conn.id, conn]]),
      started: false,
      createdAt: Date.now(),
    };
    rooms.set(code, room);
    conn.roomCode = code;
    conn.role = 'host';
    sendJson(conn, {
      t: 'room_created',
      code,
      mode,
      stage,
      role: 'host',
      memberId: conn.id,
      maxMembers,
      members: getRoomMemberList(room),
    });
    return;
  }

  if (t === 'join_room') {
    leaveRoom(conn, false);
    const code = String(msg.code || '').trim();
    const room = rooms.get(code);
    if (!room) {
      sendJson(conn, { t: 'error', msg: `房间 ${code} 不存在或已解散` });
      return;
    }
    if (room.members.size >= room.maxMembers) {
      sendJson(conn, { t: 'error', msg: `房间 ${code} 已满（${room.members.size}/${room.maxMembers}）` });
      return;
    }
    conn.name = String(msg.name || '蜀山同门').slice(0, 16);
    conn.heroId = String(msg.heroId || 'xiaoyao').slice(0, 16);
    joinIntoRoom(room, conn);
    return;
  }

  if (t === 'reconnect_room') {
    const code = String(msg.code || '').trim();
    const prevId = String(msg.memberId || '').trim();
    const room = rooms.get(code);
    const ticketKey = `${code}:${prevId}`;
    const ticket = reconnectTickets.get(ticketKey);
    if (!room || (!ticket && room.members.size >= room.maxMembers)) {
      sendJson(conn, { t: 'error', msg: '重连窗口已过期或房间已解散' });
      return;
    }
    if (ticket) {
      reconnectTickets.delete(ticketKey);
      conn.id = prevId;
      conn.name = ticket.name;
      conn.heroId = ticket.heroId;
      if (ticket.role === 'host') room.hostId = conn.id;
    } else {
      conn.name = String(msg.name || '蜀山同门').slice(0, 16);
    }
    joinIntoRoom(room, conn);
    broadcastRoom(room, { t: 'peer_reconnected', id: conn.id, name: conn.name, members: getRoomMemberList(room) }, conn.id);
    return;
  }

  if (t === 'quick_match') {
    leaveRoom(conn, false);
    const mode = msg.mode === 'solo' ? 'solo' : 'coop';
    const stage = Math.max(1, Math.min(25, Number(msg.stage || 1) | 0));
    conn.name = String(msg.name || '蜀山侠客').slice(0, 16);
    conn.heroId = String(msg.heroId || 'xiaoyao').slice(0, 16);
    for (const r of rooms.values()) {
      if (r.mode === mode && r.members.size < r.maxMembers && r.members.size > 0) {
        joinIntoRoom(r, conn);
        return;
      }
    }
    const maxMembers = mode === 'solo' ? 2 : 4;
    const code = allocCode();
    const room = {
      code,
      mode,
      stage,
      maxMembers,
      hostId: conn.id,
      members: new Map([[conn.id, conn]]),
      started: false,
      createdAt: Date.now(),
    };
    rooms.set(code, room);
    conn.roomCode = code;
    conn.role = 'host';
    sendJson(conn, {
      t: 'room_created',
      code,
      mode,
      stage,
      role: 'host',
      memberId: conn.id,
      maxMembers,
      quickMatch: true,
      members: getRoomMemberList(room),
    });
    return;
  }

  if (t === 'leave_room') {
    leaveRoom(conn, false);
    sendJson(conn, { t: 'left_room' });
    return;
  }

  if (!conn.roomCode) return;
  const room = rooms.get(conn.roomCode);
  if (!room) return;

  if (RELAY_TYPES.has(t)) {
    msg.from = conn.id === room.hostId ? 'host' : 'guest';
    msg.fromId = conn.id;
    msg.senderName = msg.senderName || conn.name;
    broadcastRoom(room, msg, conn.id);
  }
}

function drainFrames(conn) {
  while (conn.buffer.length >= 2 && !conn.closed) {
    const b1 = conn.buffer[0];
    const b2 = conn.buffer[1];
    const opcode = b1 & 0x0f;
    const masked = (b2 & 0x80) !== 0;
    let length = b2 & 0x7f;
    let offset = 2;

    if (length === 126) {
      if (conn.buffer.length < 4) return;
      length = conn.buffer.readUInt16BE(2);
      offset = 4;
    } else if (length === 127) {
      if (conn.buffer.length < 10) return;
      const bigLen = conn.buffer.readBigUInt64BE(2);
      if (bigLen > 262144n) {
        closeConn(conn, true);
        return;
      }
      length = Number(bigLen);
      offset = 10;
    }

    if (length > 262144) {
      closeConn(conn, true);
      return;
    }

    const maskOffset = offset;
    if (masked) offset += 4;
    if (conn.buffer.length < offset + length) return;

    let payload = conn.buffer.subarray(offset, offset + length);
    if (masked && length > 0) {
      const mask = conn.buffer.subarray(maskOffset, maskOffset + 4);
      const unmasked = Buffer.allocUnsafe(length);
      for (let i = 0; i < length; i++) {
        unmasked[i] = payload[i] ^ mask[i & 3];
      }
      payload = unmasked;
    }
    conn.buffer = conn.buffer.subarray(offset + length);
    conn.lastSeen = Date.now();

    if (opcode === 0x8) {
      closeConn(conn, false);
      return;
    }
    if (opcode === 0x9) {
      sendWsFrame(conn, 0x0a, payload);
      continue;
    }
    if (opcode === 0x0a) continue;
    if (opcode === 0x1 || opcode === 0x2) {
      try {
        const msg = JSON.parse(payload.toString('utf8'));
        if (msg && typeof msg === 'object') {
          handleMessage(conn, msg);
        }
      } catch {
        // ignore malformed json
      }
    }
  }
}

function readJsonBody(req, maxBytes = 512 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const txt = Buffer.concat(chunks).toString('utf8');
        resolve(txt ? JSON.parse(txt) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendHttpJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (pathname.endsWith('/api/cloud-save')) {
    if (req.method === 'GET') {
      const accountId = String(url.searchParams.get('accountId') || '').trim();
      const rec = cloudSaves.get(accountId);
      if (!rec) return sendHttpJson(res, 404, { ok: false, msg: 'Not found' });
      return sendHttpJson(res, 200, { ok: true, ...rec });
    }
    if (req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const accountId = String(body.accountId || '').trim().slice(0, 48);
        if (!accountId || !body.save) return sendHttpJson(res, 400, { ok: false, msg: 'Missing accountId/save' });
        const rec = { accountId, updatedAt: Date.now(), save: body.save };
        cloudSaves.set(accountId, rec);
        savePersistentJson('cloud-saves.json', Object.fromEntries(cloudSaves.entries()));
        return sendHttpJson(res, 200, { ok: true, updatedAt: rec.updatedAt });
      } catch {
        return sendHttpJson(res, 400, { ok: false, msg: 'Invalid JSON' });
      }
    }
  }

  if (pathname.endsWith('/api/ladder')) {
    if (req.method === 'POST') {
      try {
        const body = await readJsonBody(req, 16 * 1024);
        const accountId = String(body.accountId || '').trim().slice(0, 48);
        if (accountId) {
          ladderBoard.set(accountId, {
            accountId,
            name: String(body.name || '蜀山侠客').slice(0, 16),
            elo: Number(body.elo || 1000),
            wins: Number(body.wins || 0),
            losses: Number(body.losses || 0),
            updatedAt: Date.now(),
          });
          savePersistentJson('ladder.json', Object.fromEntries(ladderBoard.entries()));
        }
      } catch {
        // ignore
      }
    }
    const top = Array.from(ladderBoard.values())
      .sort((a, b) => b.elo - a.elo)
      .slice(0, 20);
    return sendHttpJson(res, 200, { ok: true, top });
  }

  if (pathname.endsWith('/api/telemetry')) {
    if (req.method === 'POST') {
      try {
        const body = await readJsonBody(req, 64 * 1024);
        telemetryAggregate.reports += 1;
        if (body.summary) {
          telemetryAggregate.totalClears += Number(body.summary.totalClears || 0);
          telemetryAggregate.totalDeaths += Number(body.summary.totalDeaths || 0);
        }
        if (body.skillUses && typeof body.skillUses === 'object') {
          for (const [k, v] of Object.entries(body.skillUses)) {
            telemetryAggregate.skillUses[k] = (telemetryAggregate.skillUses[k] || 0) + Number(v || 0);
          }
        }
        if (Array.isArray(body.recentDeaths)) {
          telemetryAggregate.recentDeaths.push(...body.recentDeaths.slice(-5));
          if (telemetryAggregate.recentDeaths.length > 80) {
            telemetryAggregate.recentDeaths = telemetryAggregate.recentDeaths.slice(-80);
          }
        }
        return sendHttpJson(res, 200, { ok: true, reports: telemetryAggregate.reports });
      } catch {
        return sendHttpJson(res, 400, { ok: false });
      }
    }
    return sendHttpJson(res, 200, { ok: true, telemetry: telemetryAggregate });
  }

  if (pathname.endsWith('/api/world-boss-clock')) {
    const nowMs = Date.now();
    const cycleMs = 20 * 60 * 1000;
    return sendHttpJson(res, 200, {
      ok: true,
      serverNowMs: nowMs,
      slotIndex: Math.floor(nowMs / cycleMs),
      nextRotationSec: Math.max(1, Math.floor((cycleMs - (nowMs % cycleMs)) / 1000)),
    });
  }

  return sendHttpJson(res, 200, {
    status: 'ok',
    service: 'lixiaoyao-mp-ws',
    version: '1.71',
    runtime: 'nodejs',
    uptimeSec: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
    connections: conns.size,
    activeRooms: rooms.size,
    maxCoopPlayers: 4,
    reconnectGraceSec: RECONNECT_GRACE_MS / 1000,
    cloudSavesCount: cloudSaves.size,
    ladderPlayers: ladderBoard.size,
    totalMatches,
  });
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  const accept = crypto.createHash('sha1').update(`${key}${WS_GUID}`).digest('base64');
  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n'),
  );
  socket.setNoDelay(true);

  const conn = {
    id: `p${++seq}`,
    socket,
    buffer: Buffer.alloc(0),
    closed: false,
    roomCode: null,
    role: 'host',
    name: '剑客',
    heroId: 'xiaoyao',
    lastSeen: Date.now(),
  };
  conns.add(conn);
  sendJson(conn, { t: 'welcome', id: conn.id, rooms: rooms.size, maxCoopPlayers: 4 });

  socket.on('data', (chunk) => {
    conn.buffer = Buffer.concat([conn.buffer, chunk]);
    drainFrames(conn);
  });
  socket.on('close', () => closeConn(conn, true));
  socket.on('error', () => closeConn(conn, true));
});

setInterval(() => {
  const now = Date.now();
  // Expire 30s reconnect tickets
  for (const [k, tk] of reconnectTickets.entries()) {
    if (now > tk.expiresAt) {
      reconnectTickets.delete(k);
      const room = rooms.get(tk.roomCode);
      if (room) {
        broadcastRoom(room, {
          t: 'peer_left',
          id: tk.memberId,
          reason: `${tk.name} 重连超时（30秒）已退出房间`,
          members: getRoomMemberList(room),
        });
      }
    }
  }
  // Clean empty / stale solo-waiting rooms
  for (const [code, room] of rooms.entries()) {
    if (room.members.size === 0) {
      rooms.delete(code);
      continue;
    }
    if (room.members.size === 1) {
      const only = Array.from(room.members.values())[0];
      if (only.closed || now - only.lastSeen > 180_000) {
        rooms.delete(code);
      }
    }
  }
}, 5_000).unref();

server.listen(PORT, HOST, () => {
  console.log(`[lixiaoyao-mp-ws v1.71] 4P Co-op + 30s Reconnect + Cloud API listening on ${HOST}:${PORT}`);
});
