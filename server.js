/* 怪盗疯人院 · 单词大冒险
 * server.js —— 零依赖 HTTP 静态站 + RFC 6455 多人房间服务器
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const MAX_PLAYERS = 4;
const MAX_ROOMS = 200;
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOCK_TTL_MS = 90000;
const LOCK_SWEEP_MS = 10000;
const RATE_WINDOW_MS = 1000;
const RATE_MAX_PER_SEC = 150;
const DEFAULT_RECONNECT_GRACE_MS = 25000;
const VALID_SKINS = ['yellow', 'teal', 'pink', 'purple'];
const VALID_MODES = ['coop', 'rescue', 'versus'];
const VALID_LEVELS = ['asylum', 'manor', 'clockwork', 'random'];
const VALID_MUTATORS = ['standard', 'treasure', 'stealth', 'blitz'];
const VALID_MINION_STATES = ['spotted', 'lost', 'ambush'];
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 1024 * 1024;
const HEARTBEAT_MS = 25000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function createServer(options) {
  const rootDir = path.resolve((options && options.root) || __dirname);
  let rootReal = rootDir;
  try { rootReal = fs.realpathSync(rootDir); } catch (e) { /* 保持 rootDir */ }

  const rawGrace = options && options.reconnectGraceMs;
  const graceMs = (rawGrace != null && Number.isFinite(Number(rawGrace)) && Number(rawGrace) >= 0)
    ? Math.trunc(Number(rawGrace))
    : DEFAULT_RECONNECT_GRACE_MS;

  const rooms = new Map();
  const clients = new Set();
  const booted = Date.now();

  function uptimeSec() {
    return Math.floor((Date.now() - booted) / 1000);
  }

  function counts() {
    let players = 0;
    for (const room of rooms.values()) players += room.players.size;
    return { rooms: rooms.size, players: players };
  }

  function newId() {
    return 'p_' + crypto.randomBytes(4).toString('hex');
  }

  function makeCode() {
    const bytes = crypto.randomBytes(4);
    let s = '';
    for (let i = 0; i < 4; i++) s += ROOM_CODE_CHARS[bytes[i] & 31];
    return s;
  }

  function cleanName(name) {
    const s = String(name == null ? '' : name).trim().slice(0, 12);
    return s || '蛋仔';
  }

  function cleanBooks(books) {
    if (!Array.isArray(books)) return ['4a'];
    const out = [];
    for (let i = 0; i < books.length && out.length < 32; i++) {
      const s = String(books[i] == null ? '' : books[i]).trim().slice(0, 32);
      if (s) out.push(s);
    }
    return out;
  }

  function cleanSeed(seed, fallback) {
    const n = Number(seed);
    if (!Number.isFinite(n)) return fallback;
    return Math.trunc(n);
  }

  function cleanBossNeed(v, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(9999, Math.trunc(n)));
  }

  function cleanCombo(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(999, Math.trunc(n)));
  }

  function cleanBossDamage(v, crit) {
    if (v != null && v !== '') {
      const n = Number(v);
      if (!Number.isFinite(n)) return 1;
      return Math.max(1, Math.min(2, Math.trunc(n)));
    }
    return crit ? 2 : 1;
  }

  function bossMaxFor(n) {
    return 6 + Math.max(0, n - 1) * 2;
  }

  function cleanSpawns(spawns) {
    if (!Array.isArray(spawns)) return [];
    const out = [];
    for (let i = 0; i < spawns.length && out.length < MAX_PLAYERS; i++) {
      const sp = spawns[i];
      if (!sp || typeof sp !== 'object') { out.push(null); continue; }
      const x = Number(sp.x);
      const y = Number(sp.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) { out.push(null); continue; }
      out.push({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
    }
    return out;
  }

  function cleanBuffs(buffs) {
    if (!buffs || typeof buffs !== 'object' || Array.isArray(buffs)) return null;
    const shield = Number(buffs.shield);
    return {
      shield: Number.isFinite(shield) ? Math.max(0, Math.min(2, Math.trunc(shield))) : 0,
      fever: !!buffs.fever,
      boots: !!buffs.boots,
      flare: !!buffs.flare,
      dash: !!buffs.dash,
    };
  }

  function makePlayer(o) {
    return {
      id: o.id,
      name: o.name,
      skin: o.skin,
      isHost: !!o.isHost,
      ready: !!o.ready,
      slot: o.slot,
      x: 5.5,
      y: 24.5,
      flip: false,
      back: false,
      moving: false,
      walk: 0,
      mood: '',
      zone: 0,
      status: 'idle',
      statusText: '',
      gems: 0,
      hints: 0,
      right: 0,
      wrong: 0,
      bossHits: 0,
      maxCombo: 0,
      minionsBeaten: 0,
      hasMoved: false,
      offline: false,
      supportsReconnect: !!o.supportsReconnect,
      reconnectToken: crypto.randomBytes(12).toString('hex'),
      _graceTimer: null,
    };
  }

  function initialWorld() {
    return {
      startedAt: 0,
      gems: 0,
      hints: 0,
      bossHp: 8,
      bossMaxHp: 8,
      bossPhase: 1,
      taken: [],
      opened: [],
      beaten: [],
      gave: [],
      gates: [],
      takenPowerups: [],
      exitOpen: false,
      locks: {},
      spawns: [],
    };
  }

  function serializePlayer(p, hostId) {
    return {
      id: p.id,
      name: p.name,
      skin: p.skin,
      isHost: p.id === hostId,
      ready: !!p.ready,
      slot: p.slot,
      x: p.x,
      y: p.y,
      flip: !!p.flip,
      back: !!p.back,
      moving: !!p.moving,
      walk: p.walk,
      mood: p.mood,
      zone: p.zone,
      status: p.status,
      statusText: p.statusText,
      gems: p.gems,
      hints: p.hints,
      right: p.right,
      wrong: p.wrong,
      bossHits: p.bossHits,
      maxCombo: p.maxCombo,
      minionsBeaten: p.minionsBeaten || 0,
      hasMoved: !!p.hasMoved,
      offline: !!p.offline,
    };
  }

  function serializeRoom(room) {
    const players = [...room.players.values()]
      .sort((a, b) => a.slot - b.slot)
      .map((p) => serializePlayer(p, room.hostId));
    const locks = {};
    for (const eid of Object.keys(room.world.locks)) {
      const lock = room.world.locks[eid];
      locks[eid] = {
        playerId: lock.playerId,
        name: lock.name,
        kind: lock.kind,
        since: lock.since,
      };
    }
    const w = room.world;
    return {
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      config: {
        levelId: room.config.levelId,
        seed: room.config.seed,
        mode: room.config.mode,
        mutator: room.config.mutator,
        sharedBooks: !!room.config.sharedBooks,
        books: room.config.books.slice(),
        bossNeed: room.config.bossNeed,
        locked: !!room.config.locked,
      },
      players: players,
      world: {
        startedAt: w.startedAt,
        gems: w.gems,
        hints: w.hints,
        bossHp: w.bossHp,
        bossMaxHp: w.bossMaxHp,
        bossPhase: w.bossPhase,
        taken: w.taken.slice(),
        opened: w.opened.slice(),
        beaten: w.beaten.slice(),
        gave: w.gave.slice(),
        gates: w.gates.slice(),
        takenPowerups: w.takenPowerups.slice(),
        exitOpen: !!w.exitOpen,
        rescue: w.rescue,
        locks: locks,
        explored: Array.from(room.exploredSet),
      },
    };
  }

  function summaryStats(room) {
    return [...room.players.values()]
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({
        id: p.id,
        name: p.name,
        skin: p.skin,
        gems: p.gems,
        hints: p.hints,
        right: p.right,
        wrong: p.wrong,
        bossHits: p.bossHits,
        maxCombo: p.maxCombo,
        status: p.status,
      }));
  }

  function lowestSlot(room) {
    const used = new Set();
    for (const p of room.players.values()) used.add(p.slot);
    for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i;
    return 0;
  }

  function pickSkin(room, requested) {
    const used = new Set();
    for (const p of room.players.values()) used.add(p.skin);
    if (VALID_SKINS.includes(requested) && !used.has(requested)) return requested;
    for (const s of VALID_SKINS) if (!used.has(s)) return s;
    return VALID_SKINS[0];
  }

  function roomOf(client) {
    if (!client || !client.roomCode || !client.playerId) return null;
    const room = rooms.get(client.roomCode);
    if (!room || !room.players.has(client.playerId)) return null;
    return room;
  }

  function encodeFrame(opcode, payload) {
    const data = payload || Buffer.alloc(0);
    const len = data.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = len;
    } else if (len <= 0xffff) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 127;
      header.writeUInt32BE(0, 2);
      header.writeUInt32BE(len >>> 0, 6);
    }
    return Buffer.concat([header, data]);
  }

  function closePayload(code, reason) {
    const r = Buffer.from(String(reason || '').slice(0, 80), 'utf8');
    const buf = Buffer.alloc(2 + r.length);
    buf.writeUInt16BE((code || 1000) & 0xffff, 0);
    r.copy(buf, 2);
    return buf;
  }

  function sendFrame(client, opcode, payload) {
    if (!client || client.closed || client.finalized) return false;
    try {
      if (!client.socket || !client.socket.writable) return false;
      client.socket.write(encodeFrame(opcode, payload));
      return true;
    } catch (e) {
      return false;
    }
  }

  function send(client, msg) {
    if (!client || client.closed || client.finalized) return;
    let payload;
    try { payload = Buffer.from(JSON.stringify(msg), 'utf8'); } catch (e) { return; }
    sendFrame(client, 0x1, payload);
  }

  function broadcast(room, msg, exceptId) {
    if (!room) return;
    let frame;
    try { frame = encodeFrame(0x1, Buffer.from(JSON.stringify(msg), 'utf8')); } catch (e) { return; }
    for (const [id, c] of room.clients) {
      if (exceptId && id === exceptId) continue;
      if (!c || c.closed || c.finalized) continue;
      try {
        if (c.socket && c.socket.writable) c.socket.write(frame);
      } catch (e) { /* 单个连接失败不影响房间 */ }
    }
  }

  function clearGrace(p) {
    if (p && p._graceTimer) {
      clearTimeout(p._graceTimer);
      p._graceTimer = null;
    }
  }

  function releaseLocksOf(room, pid) {
    const rescue = room.world.rescue;
    if (rescue) {
      dropCarry(rescue.lives, pid);
      for (const [id, life] of Object.entries(rescue.lives)) {
        if (life.aid && (id === pid || life.aid.id === pid)) delete life.aid;
      }
    }
    const released = [];
    for (const eid of Object.keys(room.world.locks)) {
      const lock = room.world.locks[eid];
      if (lock && lock.playerId === pid) {
        delete room.world.locks[eid];
        released.push(eid);
      }
    }
    for (const eid of released) {
      broadcast(room, { type: 'entity_unlock', entityId: eid, playerId: pid });
    }
    return released;
  }

  function removePlayerFromRoom(room, pid, notice) {
    const player = room.players.get(pid);
    const name = player ? player.name : '玩家';
    if (player) clearGrace(player);
    releaseLocksOf(room, pid);
    room.players.delete(pid);
    if (room.world.rescue) delete room.world.rescue.lives[pid];
    room.clients.delete(pid);
    room.joinOrder = room.joinOrder.filter((x) => x !== pid);
    if (room.players.size === 0) {
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === pid || !room.players.has(room.hostId)) {
      let next = '';
      for (const id of room.joinOrder) {
        const pl = room.players.get(id);
        if (pl && !pl.offline) { next = id; break; }
      }
      if (!next) next = room.joinOrder[0] || room.players.keys().next().value;
      room.hostId = next;
    }
    for (const pl of room.players.values()) pl.isHost = pl.id === room.hostId;
    broadcast(room, {
      type: 'room_state',
      room: serializeRoom(room),
      notice: notice || name + ' 离开了房间',
    });
  }

  function detachPlayer(client) {
    const code = client.roomCode;
    const pid = client.playerId;
    client.roomCode = null;
    client.playerId = null;
    if (!code || !pid) return;
    const room = rooms.get(code);
    if (!room) return;
    removePlayerFromRoom(room, pid);
  }

  function statusEvent(id, status, text) {
    return {
      type: 'player_status',
      id: id,
      playerId: id,
      status: status,
      text: text,
      statusText: text,
    };
  }

  function markOffline(room, p) {
    releaseLocksOf(room, p.id);
    if (p.status !== 'idle' || p.statusText !== '') {
      p.status = 'idle';
      p.statusText = '';
      broadcast(room, statusEvent(p.id, 'idle', ''));
    }
    p.offline = true;
    room.clients.delete(p.id);
    clearGrace(p);
    p._graceTimer = setTimeout(() => {
      p._graceTimer = null;
      if (rooms.get(room.code) !== room) return;
      if (room.players.get(p.id) !== p) return;
      removePlayerFromRoom(room, p.id, p.name + ' 离开了房间');
    }, graceMs);
    if (p._graceTimer && typeof p._graceTimer.unref === 'function') p._graceTimer.unref();
    broadcast(room, {
      type: 'player_connection',
      playerId: p.id,
      name: p.name,
      offline: true,
      graceMs: graceMs,
    });
    broadcast(room, {
      type: 'room_state',
      room: serializeRoom(room),
      notice: p.name + ' 暂时掉线了',
    });
  }

  /* 意外掉线（socket 关闭而非主动 leave_room）：支持重连的客户端进入宽限期，其余立即离场 */
  function handleUnexpectedClose(client) {
    const code = client.roomCode;
    const pid = client.playerId;
    client.roomCode = null;
    client.playerId = null;
    if (!code || !pid) return;
    const room = rooms.get(code);
    if (!room) return;
    const p = room.players.get(pid);
    if (!p) {
      room.clients.delete(pid);
      return;
    }
    if (p.supportsReconnect && graceMs > 0 && (room.phase === 'lobby' || room.phase === 'playing')) {
      markOffline(room, p);
      return;
    }
    removePlayerFromRoom(room, pid);
  }

  function destroyClient(client, code, reason) {
    if (!client || client.finalized) return;
    client.finalized = true;
    clients.delete(client);
    if (code && !client.closeSent && client.socket && !client.socket.destroyed) {
      client.closeSent = true;
      try {
        if (client.socket.writable) client.socket.write(encodeFrame(0x8, closePayload(code, reason)));
      } catch (e) { /* 忽略 */ }
    }
    client.closed = true;
    try { if (client.socket && !client.socket.destroyed) client.socket.destroy(); } catch (e) { /* 忽略 */ }
    try { handleUnexpectedClose(client); } catch (e) { /* 忽略 */ }
  }

  function includesId(arr, id) {
    return arr.indexOf(id) !== -1;
  }

  function pruneLocks(room) {
    const now = Date.now();
    const w = room.world;
    const idle = [];
    for (const eid of Object.keys(w.locks)) {
      const lock = w.locks[eid];
      if (lock && (now - lock.since) < LOCK_TTL_MS) continue;
      const pid = lock ? lock.playerId : '';
      delete w.locks[eid];
      broadcast(room, { type: 'entity_unlock', entityId: eid, playerId: pid });
      if (pid) idle.push(pid);
    }
    for (const pid of idle) {
      const pl = room.players.get(pid);
      if (!pl || pl.status !== 'quiz') continue;
      let still = false;
      for (const lock of Object.values(w.locks)) {
        if (lock.playerId === pid) { still = true; break; }
      }
      if (!still) {
        pl.status = 'idle';
        pl.statusText = '';
        broadcast(room, statusEvent(pl.id, 'idle', ''));
      }
    }
  }

  function setIdle(room, p) {
    p.status = 'idle';
    p.statusText = '';
    broadcast(room, statusEvent(p.id, 'idle', ''));
  }

  function releaseLock(room, entityId, playerId) {
    const lock = room.world.locks[entityId];
    if (!lock) return false;
    if (playerId && lock.playerId !== playerId) return false;
    delete room.world.locks[entityId];
    broadcast(room, { type: 'entity_unlock', entityId: entityId, playerId: lock.playerId });
    return true;
  }

  function onCreate(client, msg) {
    if (client.playerId) detachPlayer(client);
    if (rooms.size >= MAX_ROOMS) {
      send(client, { type: 'error', code: 'server_busy', message: '创建房间失败，请再试一次' });
      return;
    }
    let code = '';
    for (let i = 0; i < 32; i++) {
      const c = makeCode();
      if (!rooms.has(c)) { code = c; break; }
    }
    if (!code) {
      send(client, { type: 'error', code: 'server_busy', message: '创建房间失败，请再试一次' });
      return;
    }
    const id = newId();
    const skin = VALID_SKINS.includes(msg.skin) ? msg.skin : VALID_SKINS[0];
    const player = makePlayer({
      id: id,
      name: cleanName(msg.name),
      skin: skin,
      isHost: true,
      ready: true,
      slot: 0,
      supportsReconnect: msg.supportsReconnect,
    });
    const room = {
      code: code,
      phase: 'lobby',
      hostId: id,
      config: {
        levelId: VALID_LEVELS.includes(msg.levelId) ? msg.levelId : 'asylum',
        seed: cleanSeed(msg.seed, 1001),
        mode: VALID_MODES.includes(msg.mode) ? msg.mode : 'coop',
        mutator: VALID_MUTATORS.includes(msg.mutator) ? msg.mutator : 'standard',
        sharedBooks: !!msg.sharedBooks,
        books: cleanBooks(msg.books),
        bossNeed: cleanBossNeed(msg.bossNeed, 20),
        locked: !!msg.locked,
      },
      players: new Map([[id, player]]),
      clients: new Map([[id, client]]),
      joinOrder: [id],
      world: initialWorld(),
      exploredSet: new Set(),
    };
    rooms.set(code, room);
    client.playerId = id;
    client.roomCode = code;
    send(client, {
      type: 'room_joined',
      selfId: id,
      room: serializeRoom(room),
      reconnectToken: player.reconnectToken,
      serverNow: Date.now(),
    });
  }

  function onJoin(client, msg) {
    const code = String(msg.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      send(client, {
        type: 'error',
        code: 'room_not_found',
        message: '找不到这个房间，检查一下房间号吧',
      });
      return;
    }
    if (client.roomCode === code && client.playerId && room.players.has(client.playerId)) {
      const self = room.players.get(client.playerId);
      send(client, {
        type: 'room_joined',
        selfId: client.playerId,
        room: serializeRoom(room),
        reconnectToken: self.reconnectToken,
        serverNow: Date.now(),
      });
      return;
    }
    if (room.players.size >= MAX_PLAYERS) {
      send(client, {
        type: 'error',
        code: 'room_full',
        message: '房间已经满员了（最多 4 人）',
      });
      return;
    }
    if (room.config.mode === 'rescue' && room.phase === 'playing') {
      send(client, { type: 'error', code: 'rescue_started', message: '营救已经开始，等下一局再加入吧' });
      return;
    }
    if (room.config.locked) {
      send(client, {
        type: 'error',
        code: 'room_locked',
        message: '房主已锁定房间，暂不接受新成员加入',
      });
      return;
    }
    if (room.phase === 'finished') {
      send(client, {
        type: 'error',
        code: 'game_finished',
        message: '这局冒险刚刚结束，等房主返回大厅再加入吧',
      });
      return;
    }
    if (client.playerId) detachPlayer(client);
    const id = newId();
    const skin = pickSkin(room, msg.skin);
    const slot = lowestSlot(room);
    const player = makePlayer({
      id: id,
      name: cleanName(msg.name),
      skin: skin,
      isHost: false,
      ready: false,
      slot: slot,
      supportsReconnect: msg.supportsReconnect,
    });
    if (room.phase === 'playing' && room.world.spawns && room.world.spawns[slot]) {
      player.x = room.world.spawns[slot].x;
      player.y = room.world.spawns[slot].y;
    }
    room.players.set(id, player);
    room.clients.set(id, client);
    room.joinOrder.push(id);
    client.playerId = id;
    client.roomCode = code;
    if (room.phase === 'playing') {
      const newMax = bossMaxFor(room.players.size);
      room.world.bossMaxHp = newMax;
      if (room.world.bossHp > newMax) room.world.bossHp = newMax;
    }
    send(client, {
      type: 'room_joined',
      selfId: id,
      room: serializeRoom(room),
      reconnectToken: player.reconnectToken,
      serverNow: Date.now(),
    });
    broadcast(room, {
      type: 'room_state',
      room: serializeRoom(room),
      notice: player.name + ' 加入了房间',
    }, id);
  }

  function onLeave(client) {
    detachPlayer(client);
  }

  function onUpdateRoom(client, msg) {
    const room = roomOf(client);
    if (!room || room.phase !== 'lobby' || room.hostId !== client.playerId) return;
    const cfg = room.config;
    if (msg.levelId != null && VALID_LEVELS.includes(msg.levelId)) cfg.levelId = msg.levelId;
    if (msg.seed != null) cfg.seed = cleanSeed(msg.seed, cfg.seed);
    if (msg.mode != null && VALID_MODES.includes(msg.mode)) cfg.mode = msg.mode;
    if (msg.mutator != null && VALID_MUTATORS.includes(msg.mutator)) cfg.mutator = msg.mutator;
    if (msg.sharedBooks != null) cfg.sharedBooks = !!msg.sharedBooks;
    if (msg.books != null) cfg.books = cleanBooks(msg.books);
    if (msg.bossNeed != null) cfg.bossNeed = cleanBossNeed(msg.bossNeed, cfg.bossNeed);
    if (msg.locked != null) cfg.locked = !!msg.locked;
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
  }

  function onUpdateProfile(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const player = room.players.get(client.playerId);
    if (!player) return;
    if (msg.name != null) player.name = cleanName(msg.name);
    if (msg.skin != null && VALID_SKINS.includes(msg.skin)) {
      let taken = false;
      for (const p of room.players.values()) {
        if (p !== player && p.skin === msg.skin) { taken = true; break; }
      }
      if (!taken) player.skin = msg.skin;
    }
    if (msg.ready != null) player.ready = !!msg.ready;
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
  }

  function onStart(client, msg) {
    const room = roomOf(client);
    if (!room || room.hostId !== client.playerId) return;
    if (room.phase !== 'lobby' && room.phase !== 'finished') return;
    if (msg.bossNeed != null) room.config.bossNeed = cleanBossNeed(msg.bossNeed, room.config.bossNeed || 20);
    const bossMax = bossMaxFor(room.players.size);
    room.world = {
      startedAt: Date.now(),
      gems: 0,
      hints: 0,
      bossHp: bossMax,
      bossMaxHp: bossMax,
      bossPhase: 1,
      taken: [],
      opened: [],
      beaten: [],
      gave: [],
      gates: [],
      takenPowerups: [],
      exitOpen: false,
      locks: {},
      spawns: cleanSpawns(msg.spawns),
    };
    if (room.config.mode === 'rescue') {
      const cfg = room.config;
      const map = require('./js/map.js').parseMap(cfg.levelId, cfg.seed || 1001, { mutator: cfg.mutator });
      room.world.spawns = map.spawns;
      room.world.rescue = { lives: {}, left: 2, deadline: 0 };
      room.world.boss = map.ents.find(e => e.type === 'boss');
      room.world.exit = map.ents.find(e => e.type === 'exit');
      room.world.supplies = map.ents.filter(e => e.type === 'chest' || e.type === 'powerup');
    }
    room.exploredSet = new Set();
    const spawns = room.world.spawns;
    for (const p of room.players.values()) {
      if (room.world.rescue) {
        room.world.rescue.lives[p.id] = { hp: 5, shield: 0, downs: 0, downUntil: 0, protectedUntil: 0, rescues: 0, safe: false };
      }
      p.gems = 0;
      p.hints = 0;
      p.right = 0;
      p.wrong = 0;
      p.bossHits = 0;
      p.maxCombo = 0;
      p.minionsBeaten = 0;
      p.hasMoved = false;
      p.status = 'idle';
      p.statusText = '';
      if (spawns.length) {
        const sp = spawns[p.slot];
        if (sp && Number.isFinite(Number(sp.x)) && Number.isFinite(Number(sp.y))) {
          p.x = Number(sp.x);
          p.y = Number(sp.y);
        }
      }
    }
    room.phase = 'playing';
    broadcast(room, { type: 'game_start', room: serializeRoom(room), serverNow: Date.now() });
  }

  function onReturnLobby(client) {
    const room = roomOf(client);
    if (!room || room.hostId !== client.playerId) return;
    room.phase = 'lobby';
    delete room.world.rescue;
    delete room.result;
    const old = Object.entries(room.world.locks);
    room.world.locks = {};
    for (const [eid, lock] of old) {
      broadcast(room, { type: 'entity_unlock', entityId: eid, playerId: lock.playerId });
    }
    for (const p of room.players.values()) {
      if (p.id !== room.hostId) p.ready = false;
    }
    broadcast(room, {
      type: 'room_state',
      room: serializeRoom(room),
      notice: '房主返回了房间大厅',
    });
  }

  function onMove(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    const x = Number(msg.x);
    const y = Number(msg.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const r = room.world.rescue;
    if (r && r.lives[p.id].carriedBy) return;
    if (r && r.attack && Date.now() >= r.attack.at) advanceRescue(room);
    p.x = x;
    p.y = y;
    if (r && room.phase === 'playing') {
      const life = r.lives[p.id];
      if (life.safe && !near(p, room.world.exit)) {
        life.safe = false;
        publishRescue(room);
      }
      if (life.aid || life.downUntil) advanceRescue(room);
    }
    p.hasMoved = true;
    p.flip = !!msg.flip;
    p.back = !!msg.back;
    p.moving = !!msg.moving;
    p.walk = Number.isFinite(Number(msg.walk)) ? Number(msg.walk) : 0;
    p.mood = String(msg.mood || '').slice(0, 24);
    p.zone = Number.isFinite(Number(msg.zone)) ? Number(msg.zone) : p.zone;
    const out = {
      type: 'player_move',
      id: p.id,
      x: p.x,
      y: p.y,
      flip: p.flip,
      back: p.back,
      moving: p.moving,
      walk: p.walk,
      mood: p.mood,
      zone: p.zone,
    };
    const buffs = cleanBuffs(msg.buffs);
    if (buffs) out.buffs = buffs;
    broadcast(room, out, p.id);
    if (r && r.lives[p.id].carrying) moveRider(room, p);
  }

  function onExplore(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    if (!Array.isArray(msg.tiles)) return;
    const added = [];
    for (let i = 0; i < msg.tiles.length; i++) {
      const t = msg.tiles[i];
      const idx = typeof t === 'number' ? t : (typeof t === 'string' && /^-?\d+$/.test(t) ? Number(t) : NaN);
      if (!Number.isInteger(idx) || idx < 0 || idx >= 2000) continue;
      if (room.exploredSet.has(idx)) continue;
      room.exploredSet.add(idx);
      added.push(idx);
    }
    if (!added.length) return;
    broadcast(room, { type: 'fog_delta', tiles: added }, client.playerId);
  }

  function onEmote(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    broadcast(room, {
      type: 'player_emote',
      id: p.id,
      name: p.name,
      text: String(msg.text || '').slice(0, 24),
      icon: String(msg.icon || '').slice(0, 8),
    });
  }

  function onPing(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    const x = (msg.x != null && msg.x !== '' && Number.isFinite(Number(msg.x))) ? Number(msg.x) : p.x;
    const y = (msg.y != null && msg.y !== '' && Number.isFinite(Number(msg.y))) ? Number(msg.y) : p.y;
    let zone = p.zone;
    if (typeof msg.zone === 'number' && Number.isFinite(msg.zone)) {
      zone = msg.zone;
    } else if (typeof msg.zone === 'string') {
      const zt = msg.zone.trim();
      if (/^-?\d+$/.test(zt)) zone = Number(zt);
      else if (zt) zone = zt.slice(0, 24);
    }
    broadcast(room, {
      type: 'player_ping',
      id: p.id,
      name: p.name,
      skin: p.skin,
      x: x,
      y: y,
      zone: zone,
      icon: String(msg.icon == null ? '' : msg.icon).slice(0, 12),
      text: String(msg.text == null ? '' : msg.text).slice(0, 32),
      ts: Date.now(),
    });
  }

  function onCheer(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const sender = room.players.get(client.playerId);
    if (!sender) return;
    const toId = msg.toId != null ? String(msg.toId) : '';
    const target = room.players.get(toId);
    if (!target || target.id === sender.id) return;
    let gifted = false;
    if (msg.giftHint) {
      if (room.phase === 'playing' && room.config.mode === 'versus' && sender.hints > 0) {
        sender.hints -= 1;
        target.hints += 1;
        gifted = true;
      }
    }
    broadcast(room, {
      type: 'player_cheer',
      fromId: sender.id,
      fromName: sender.name,
      toId: target.id,
      toName: target.name,
      giftHint: gifted,
      morale: room.config.mode !== 'versus',
      fromHints: sender.hints,
      toHints: target.hints,
      players: summaryStats(room),
    });
    if (gifted) {
      broadcast(room, { type: 'stats_update', players: summaryStats(room) });
    }
  }

  function onStatus(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    p.status = String(msg.status == null ? '' : msg.status).slice(0, 16);
    p.statusText = String(msg.text == null ? '' : msg.text).slice(0, 24);
    broadcast(room, statusEvent(p.id, p.status, p.statusText));
  }

  function onTryLock(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    const entityId = msg.entityId != null ? String(msg.entityId).slice(0, 64) : '';
    const kind = msg.kind != null ? String(msg.kind).slice(0, 16) : '';
    const reqId = msg.reqId;
    if (!entityId) {
      send(client, { type: 'lock_result', ok: false, reason: 'bad_request', entityId: entityId, reqId: reqId });
      return;
    }
    pruneLocks(room);
    const r = room.world.rescue;
    if (room.phase !== 'playing' || (r && (!r.lives[p.id].hp || r.lives[p.id].safe ||
        (r.lives[p.id].carrying && !(kind === 'minion' && msg.caught)) ||
        (r.attack && (kind === 'boss' || inArena(room.world, p)))))) {
      send(client, { type: 'lock_result', ok: false, reason: 'not_playing', entityId: entityId, reqId: reqId });
      return;
    }
    const w = room.world;
    if (kind === 'altar' && !canRevive(room, p, entityId)) {
      send(client, { type: 'lock_result', ok: false, reason: 'already_done', entityId, reqId });
      return;
    }
    const done = includesId(w.taken, entityId) || includesId(w.opened, entityId)
      || includesId(w.beaten, entityId) || includesId(w.gave, entityId)
      || includesId(w.gates, entityId) || includesId(w.takenPowerups, entityId)
      || (kind === 'boss' && (w.bossHp <= 0 || w.exitOpen));
    if (done) {
      send(client, { type: 'lock_result', ok: false, reason: 'already_done', entityId: entityId, reqId: reqId });
      return;
    }
    if (kind === 'boss') {
      if (r && !w.attackAt && inArena(w, p)) w.attackAt = Date.now() + 10000;
      p.status = 'boss';
      p.statusText = '激战怪盗 🎩';
      broadcast(room, statusEvent(p.id, p.status, p.statusText));
      send(client, {
        type: 'lock_result',
        ok: true,
        entityId: entityId,
        reqId: reqId,
        bossHp: w.bossHp,
        bossMaxHp: w.bossMaxHp,
        bossPhase: w.bossPhase,
      });
      return;
    }
    const lock = w.locks[entityId];
    if (lock && lock.playerId !== p.id) {
      send(client, {
        type: 'lock_result',
        ok: false,
        reason: 'locked',
        byId: lock.playerId,
        byName: lock.name,
        entityId: entityId,
        reqId: reqId,
      });
      return;
    }
    const useKind = kind || 'gem';
    if (r && kind === 'minion' && msg.caught && !lock) {
      if (r.lives[p.id].carrying) {
        dropCarry(r.lives, p.id);
        publishRescue(room);
      }
      hurt(room, p);
      if (!r.lives[p.id].hp) {
        send(client, { type: 'lock_result', ok: false, reason: 'down', entityId, reqId });
        return;
      }
    }
    w.locks[entityId] = { playerId: p.id, name: p.name, kind: useKind, since: Date.now() };
    p.status = 'quiz';
    p.statusText = '答题中 💭';
    send(client, { type: 'lock_result', ok: true, entityId: entityId, reqId: reqId });
    broadcast(room, {
      type: 'entity_lock',
      entityId: entityId,
      playerId: p.id,
      name: p.name,
      kind: useKind,
    });
    broadcast(room, statusEvent(p.id, p.status, p.statusText));
  }

  function onUnlock(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    if (room.phase !== 'playing') return;
    const entityId = msg.entityId != null ? String(msg.entityId) : '';
    const lock = room.world.locks[entityId];
    if (lock && lock.playerId === p.id) {
      delete room.world.locks[entityId];
      broadcast(room, { type: 'entity_unlock', entityId: entityId, playerId: p.id });
    }
    for (const other of Object.values(room.world.locks)) {
      if (other && other.playerId === p.id) return;
    }
    p.status = 'idle';
    p.statusText = '';
    broadcast(room, statusEvent(p.id, 'idle', ''));
  }

  function onAnswer(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    if (msg.ok) {
      p.right += 1;
      if (msg.combo != null) {
        const c = cleanCombo(msg.combo);
        if (c > p.maxCombo) p.maxCombo = c;
      }
    } else {
      p.wrong += 1;
    }
    broadcast(room, { type: 'stats_update', players: summaryStats(room) });
    if (room.world.rescue) {
      const lock = Object.values(room.world.locks).find(l => l.playerId === p.id);
      if (msg.ok && lock && lock.kind === 'altar') lock.right = (lock.right || 0) + 1;
      if (!msg.ok && (p.status === 'boss' || (lock && lock.kind === 'minion'))) hurt(room, p);
    }
  }

  function onBossHit(client, msg) {
    const room = roomOf(client);
    if (!room || room.phase !== 'playing') return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    const w = room.world;
    const bossId = msg.entityId ? String(msg.entityId) : 'boss';
    if (w.bossHp <= 0 || w.exitOpen || includesId(w.beaten, bossId) || (w.rescue && w.rescue.attack)) return;
    const crit = !!msg.crit;
    const damage = cleanBossDamage(msg.damage, crit);
    const combo = msg.combo != null ? cleanCombo(msg.combo) : 0;
    if (combo > p.maxCombo) p.maxCombo = combo;
    w.bossHp = Math.max(0, w.bossHp - damage);
    // 每损失两点血提前出招，暴击也可能越过偶数血线。
    if (w.attackAt && (damage === 2 || w.bossHp % 2 === 0)) {
      w.attackAt = Math.min(w.attackAt, Date.now() + 900);
    }
    p.bossHits += 1;
    let phaseChanged = false;
    if (w.bossPhase < 2 && w.bossHp > 0 && w.bossHp <= Math.ceil(w.bossMaxHp / 2)) {
      w.bossPhase = 2;
      phaseChanged = true;
    }
    const defeated = w.bossHp <= 0;
    if (room.config.mode === 'versus') {
      p.gems += 1;
      if (defeated) p.gems += 2;
    }
    if (defeated) {
      if (!includesId(w.beaten, bossId)) w.beaten.push(bossId);
      w.exitOpen = true;
      if (w.rescue) {
        delete w.attackAt;
        w.rescue.deadline = Date.now() + 120000;
        publishRescue(room);
      }
      for (const pl of room.players.values()) {
        if (pl.status === 'boss') {
          pl.status = 'idle';
          pl.statusText = '';
          broadcast(room, statusEvent(pl.id, 'idle', ''));
        }
      }
    }
    broadcast(room, {
      type: 'boss_update',
      entityId: bossId,
      bossHp: w.bossHp,
      bossMaxHp: w.bossMaxHp,
      bossPhase: w.bossPhase,
      phaseChanged: phaseChanged,
      damage: damage,
      crit: crit,
      combo: combo,
      byId: p.id,
      byName: p.name,
      defeated: defeated,
      exitOpen: w.exitOpen,
      players: summaryStats(room),
    });
  }

  function onComplete(client, msg) {
    const room = roomOf(client);
    if (!room || room.phase !== 'playing') return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    const entityId = msg.entityId != null ? String(msg.entityId) : '';
    const kind = msg.kind != null ? String(msg.kind) : '';
    if (!entityId || !kind) return;
    const w = room.world;
    const lock = w.locks[entityId];
    if (lock && lock.playerId !== p.id) {
      send(client, { type: 'error', code: 'locked', message: '这个目标正被其他人占用' });
      return;
    }

    let changed = false;
    let gateId = null;

    if (kind === 'altar') {
      releaseLock(room, entityId, p.id);
      setIdle(room, p);
      if (lock && lock.kind === 'altar' && lock.right >= 3 && canRevive(room, p, entityId)) {
        const target = room.players.get(entityId.slice(6));
        w.rescue.left--;
        target.x = w.spawns[0].x;
        target.y = w.spawns[0].y;
        target.hasMoved = true;
        revive(room, p, target, 3);
        publishRescue(room, target.id);
      } else send(client, { type: 'error', message: '复活未完成，请回到祭坛查看队伍状态' });
      return;
    }
    if (w.rescue && (kind === 'chest' || kind === 'powerup')) {
      const item = w.supplies.find(e => e.type === kind && e.id === entityId);
      if (!item) return;
      if (kind === 'powerup') msg.power = item.power;
    }
    if (kind === 'gem') {
      if (!includesId(w.taken, entityId)) {
        w.taken.push(entityId);
        w.gems += 1;
        p.gems += 1;
        changed = true;
      }
    } else if (kind === 'chest') {
      if (!includesId(w.opened, entityId)) {
        w.opened.push(entityId);
        w.gems += 2;
        w.hints += 1;
        p.gems += 2;
        p.hints += 1;
        changed = true;
      }
    } else if (kind === 'minion') {
      if (!includesId(w.beaten, entityId)) {
        w.beaten.push(entityId);
        p.minionsBeaten = (p.minionsBeaten || 0) + 1;
        changed = true;
      }
    } else if (kind === 'gate') {
      gateId = msg.gateId != null ? String(msg.gateId) : entityId;
      if (!includesId(w.gates, gateId)) {
        let need = 0;
        if (msg.gateNeed != null && msg.gateNeed !== '') {
          const n = Number(msg.gateNeed);
          need = Number.isFinite(n) ? n : 0;
        } else if (gateId === '8') {
          need = room.config.bossNeed || 20;
        }
        if (gateId === '8') {
          /* 终局宝石门的门槛以服务端配置为准，客户端不能下调 */
          need = Math.max(Number(msg.gateNeed) || 0, Number(room.config.bossNeed) || 0);
        }
        if (need && w.gems < need) {
          releaseLock(room, entityId, p.id);
          setIdle(room, p);
          send(client, { type: 'error', code: 'not_enough_gems', message: '宝石还不够，先去收集吧' });
          return;
        }
        w.gates.push(gateId);
        changed = true;
      }
    } else if (kind === 'patient') {
      if (!includesId(w.gave, entityId)) {
        w.gave.push(entityId);
        w.hints += 1;
        p.hints += 1;
        changed = true;
      }
    } else if (kind === 'powerup') {
      if (!includesId(w.takenPowerups, entityId)) {
        w.takenPowerups.push(entityId);
        changed = true;
      }
    } else {
      return;
    }

    releaseLock(room, entityId, p.id);
    setIdle(room, p);
    if (!changed) return;
    const ev = {
      type: 'world_event',
      entityId: entityId,
      kind: kind,
      gateId: gateId,
      byId: p.id,
      byName: p.name,
      gems: w.gems,
      hints: w.hints,
      taken: w.taken.slice(),
      opened: w.opened.slice(),
      beaten: w.beaten.slice(),
      gave: w.gave.slice(),
      gates: w.gates.slice(),
      takenPowerups: w.takenPowerups.slice(),
      exitOpen: !!w.exitOpen,
      players: summaryStats(room),
    };
    if (msg.power != null) ev.power = String(msg.power).slice(0, 16);
    broadcast(room, ev);
    if (w.rescue && (kind === 'chest' || (kind === 'powerup' && msg.power === 'shield'))) {
      const life = w.rescue.lives[p.id];
      if (kind === 'chest') life.hp = Math.min(5, life.hp + 2);
      else life.shield = Math.min(2, life.shield + 1);
      publishRescue(room);
    }
  }

  function onUseHint(client, msg) {
    const room = roomOf(client);
    if (!room) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    const reqId = msg.reqId;
    if (room.config.mode === 'versus') {
      if (p.hints > 0) {
        p.hints -= 1;
        send(client, { type: 'hint_result', ok: true, hints: p.hints, reqId: reqId });
        broadcast(room, { type: 'stats_update', players: summaryStats(room) });
      } else {
        send(client, { type: 'hint_result', ok: false, hints: 0, reqId: reqId });
      }
      return;
    }
    if (room.world.hints > 0) {
      room.world.hints -= 1;
      send(client, { type: 'hint_result', ok: true, hints: room.world.hints, reqId: reqId });
      broadcast(room, { type: 'hints_update', hints: room.world.hints, byId: p.id, byName: p.name });
    } else {
      send(client, { type: 'hint_result', ok: false, hints: 0, reqId: reqId });
    }
  }

  function near(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y) <= (b.type === 'exit' ? 0.75 : 1.55);
  }

  function publishRescue(room, respawnId) {
    broadcast(room, { type: 'rescue_state', rescue: room.world.rescue, respawnId });
  }

  function hurt(room, p, batch) {
    const life = room.world.rescue.lives[p.id];
    const now = Date.now();
    if (!life.hp || now < life.protectedUntil) return;
    dropCarry(room.world.rescue.lives, p.id);
    delete life.aid;
    if (life.shield > 0) life.shield--;
    else life.hp--;
    if (!life.hp) {
      life.downUntil = now + Math.max(1, 3 - life.downs) * 10000;
      life.downs++;
      releaseLocksOf(room, p.id);
      setIdle(room, p);
    }
    if (!batch) {
      publishRescue(room);
      advanceRescue(room);
    }
  }

  function canRevive(room, p, id) {
    const w = room.world, r = w.rescue;
    if (!r || !r.left || !id.startsWith('altar:') || !near(p, w.spawns[0])) return false;
    const target = room.players.get(id.slice(6));
    if (!target || target.offline) return false;
    const life = r.lives[target.id];
    return !life.hp && !life.downUntil;
  }

  function revive(room, p, target, hp) {
    const lives = room.world.rescue.lives;
    lives[p.id].rescues++;
    Object.assign(lives[target.id], { hp, downUntil: 0, protectedUntil: Date.now() + 3000 });
  }

  function canAid(room, p, target, now) {
    const lives = room.world.rescue.lives;
    return target && !target.offline && !p.offline && p.status === 'idle' &&
      lives[p.id].hp && !lives[p.id].safe && !lives[p.id].carrying && !lives[target.id].carriedBy &&
      lives[target.id].downUntil > now && near(p, target);
  }

  function moveRider(room, p) {
    const rider = room.players.get(room.world.rescue.lives[p.id].carrying);
    Object.assign(rider, { x: p.x, y: p.y, zone: p.zone, moving: false, hasMoved: true });
    broadcast(room, { type: 'player_move', id: rider.id, x: p.x, y: p.y, zone: p.zone, moving: false });
  }

  function dropCarry(lives, id) {
    const carrier = lives[lives[id].carriedBy || id];
    if (!carrier.carrying) return;
    delete lives[carrier.carrying].carriedBy;
    delete carrier.carrying;
  }

  function onAid(client, msg) {
    const room = roomOf(client);
    if (!room || room.phase !== 'playing' || !room.world.rescue) return;
    const p = room.players.get(client.playerId), target = room.players.get(msg.targetId);
    const lives = room.world.rescue.lives, now = Date.now();
    if (msg.type === 'drop' && lives[p.id].carrying) {
      dropCarry(lives, p.id);
      return publishRescue(room);
    }
    if (!canAid(room, p, target, now) || lives[p.id].aid ||
        Object.values(lives).some(l => l.aid && l.aid.id === target.id)) return;
    if (msg.type === 'carry') {
      lives[p.id].carrying = target.id;
      lives[target.id].carriedBy = p.id;
      publishRescue(room);
      return moveRider(room, p);
    }
    if (msg.type !== 'aid') return;
    lives[p.id].aid = { id: target.id, until: now + 3000 };
    publishRescue(room);
  }

  function inArena(w, p) {
    return Math.hypot(p.x - w.boss.x, p.y - w.boss.y) <= 5;
  }

  function advanceAttack(room, now) {
    const w = room.world, r = w.rescue, attack = r.attack;
    if (attack ? now < attack.at : !w.attackAt || now < w.attackAt) return;
    const players = [...room.players.values()].filter(p =>
      !p.offline && p.status !== 'quiz' && r.lives[p.id].hp && !r.lives[p.id].safe);
    if (attack) {
      delete r.attack;
      for (const p of players) {
        if (attack.marks.some(m => Math.hypot(p.x - m.x, p.y - m.y) <= attack.radius)) hurt(room, p, true);
      }
      w.attackAt = now + 10000;
      if (!attack.follow) return publishRescue(room);
    }
    const targets = players.filter(p => r.lives[p.id].hp && inArena(w, p));
    if (!targets.length) {
      delete w.attackAt;
      if (attack) publishRescue(room);
      return;
    }
    for (const p of targets) if (p.status === 'boss') setIdle(room, p);
    const shock = !attack && !!w.nextShock;
    if (!attack) w.nextShock = !shock;
    const duration = attack ? 2200 : 3000;
    r.attack = {
      kind: shock ? 'shock' : 'marks', radius: shock ? 2.4 : 1.35,
      marks: (shock ? [w.boss] : targets).map(({ x, y }) => ({ x, y })),
      at: now + duration, duration, follow: !attack && w.bossPhase === 2,
    };
    publishRescue(room);
  }

  function advanceRescue(room) {
    const r = room.world.rescue;
    if (!r || room.phase !== 'playing') return;
    const now = Date.now(), lives = Object.values(r.lives);
    advanceAttack(room, now);
    if (r.deadline && now >= r.deadline) return finishMatch(room, null, 'timeout');
    if (lives.every(l => !l.hp)) return finishMatch(room, null, 'wipe');
    if (lives.every(l => l.safe)) return finishMatch(room, null, 'all');
    if (!r.left && lives.some(l => l.safe) && lives.every(l => l.safe || (!l.hp && !l.downUntil))) {
      return finishMatch(room, null, 'partial');
    }
    let changed = false;
    for (const p of room.players.values()) {
      const life = r.lives[p.id];
      if (life.downUntil && now >= life.downUntil) {
        dropCarry(r.lives, p.id);
        life.downUntil = 0;
        changed = true;
      }
      if (!life.aid) continue;
      const target = room.players.get(life.aid.id);
      if (canAid(room, p, target, now)) {
        if (now < life.aid.until) continue;
        revive(room, p, target, 1);
      }
      delete life.aid;
      changed = true;
    }
    if (changed) publishRescue(room);
  }

  function buildAwards(rows, exitById) {
    const awards = [];
    const topOf = function (key, min, id, icon, title) {
      let best = null;
      for (const r of rows) {
        const v = r[key];
        if (v == null || v < min) continue;
        if (!best || v > best[key]) best = r;
      }
      if (best) awards.push({ id: id, icon: icon, title: title, playerId: best.id, name: best.name, value: best[key] });
    };
    topOf('gems', 1, 'gem_king', '💎', '寻宝王');
    topOf('bossHits', 1, 'boss_slayer', '🎩', '怪盗克星');
    topOf('maxCombo', 2, 'combo_master', '🔥', '连击大师');
    let sharp = null;
    for (const r of rows) {
      if (!r.right && !r.wrong) continue;
      if (!sharp || r.acc > sharp.acc) sharp = r;
    }
    if (sharp && (exitById || sharp.right)) {
      awards.push({ id: 'sharpshooter', icon: '🎯', title: '神射手', playerId: sharp.id, name: sharp.name, value: sharp.acc });
    }
    topOf('rescues', 1, 'medic', '💗', '救援之星');
    if (!exitById) return awards;
    const exiter = rows.find((r) => r.id === exitById);
    awards.push({
      id: 'first_exit',
      icon: '🚪',
      title: '率先突围',
      playerId: exitById,
      name: exiter ? exiter.name : '玩家',
      value: 1,
    });
    return awards;
  }

  function onTriggerExit(client) {
    const room = roomOf(client);
    if (!room || room.phase !== 'playing' || !room.world.exitOpen) return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    const r = room.world.rescue;
    if (r) {
      if (Date.now() >= r.deadline) return advanceRescue(room);
      if (p.status !== 'idle' || r.lives[p.id].aid || !near(p, room.world.exit)) return;
      r.lives[p.id].safe = true;
      publishRescue(room);
      return advanceRescue(room);
    }
    finishMatch(room, p);
  }

  function finishMatch(room, p, outcome) {
    const r = room.world.rescue;
    room.phase = 'finished';
    const staleLocks = Object.entries(room.world.locks);
    room.world.locks = {};
    for (const [eid, lock] of staleLocks) {
      broadcast(room, { type: 'entity_unlock', entityId: eid, playerId: lock.playerId });
    }
    for (const pl of room.players.values()) {
      if (pl.status === 'idle' && pl.statusText === '') continue;
      pl.status = 'idle';
      pl.statusText = '';
      broadcast(room, statusEvent(pl.id, 'idle', ''));
    }
    const elapsedSec = Math.max(1, Math.round((Date.now() - room.world.startedAt) / 1000));
    const rows = [...room.players.values()].map((pl) => {
      const total = pl.right + pl.wrong;
      return {
        id: pl.id,
        name: pl.name,
        skin: pl.skin,
        gems: pl.gems,
        bossHits: pl.bossHits,
        right: pl.right,
        wrong: pl.wrong,
        maxCombo: pl.maxCombo,
        acc: total ? Math.round((pl.right / total) * 100) : 0,
        score: pl.gems + pl.bossHits * 2,
        rescues: r && r.lives[pl.id].rescues,
        safe: r && r.lives[pl.id].safe,
        slot: pl.slot,
      };
    });
    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.right !== a.right) return b.right - a.right;
      if (a.wrong !== b.wrong) return a.wrong - b.wrong;
      return a.slot - b.slot;
    });
    const leaderboard = rows.map((r, i) => ({
      id: r.id,
      name: r.name,
      skin: r.skin,
      gems: r.gems,
      bossHits: r.bossHits,
      right: r.right,
      wrong: r.wrong,
      maxCombo: r.maxCombo,
      acc: r.acc,
      rescues: r.rescues,
      safe: r.safe,
      rank: i + 1,
    }));
    const result = {
      type: 'game_win',
      outcome,
      byId: p && p.id,
      byName: p && p.name,
      mode: room.config.mode,
      elapsedSec: elapsedSec,
      teamGems: room.world.gems,
      leaderboard: leaderboard,
      awards: buildAwards(rows, p && p.id),
    };
    if (r) room.result = result;
    broadcast(room, result);
  }

  function onKickPlayer(client, msg) {
    const room = roomOf(client);
    if (!room || room.hostId !== client.playerId || room.phase !== 'lobby') return;
    const targetId = msg.targetId != null ? String(msg.targetId) : '';
    if (!targetId || targetId === client.playerId) return;
    const target = room.players.get(targetId);
    if (!target) return;
    clearGrace(target);
    const tc = room.clients.get(targetId);
    if (tc) {
      send(tc, { type: 'kicked', message: '你已被房主请出房间' });
      tc.roomCode = null;
      tc.playerId = null;
    }
    removePlayerFromRoom(room, targetId, target.name + ' 已被请出房间');
  }

  function onTransferHost(client, msg) {
    const room = roomOf(client);
    if (!room || room.hostId !== client.playerId) return;
    if (room.phase !== 'lobby' && room.phase !== 'finished') return;
    const targetId = msg.targetId != null ? String(msg.targetId) : '';
    if (!targetId || targetId === client.playerId) return;
    const target = room.players.get(targetId);
    if (!target || target.offline) return;
    room.hostId = target.id;
    for (const pl of room.players.values()) pl.isHost = pl.id === room.hostId;
    broadcast(room, {
      type: 'room_state',
      room: serializeRoom(room),
      notice: '房主已移交给 ' + target.name,
    });
  }

  function onPingRtt(client, msg) {
    send(client, { type: 'pong_rtt', t: msg.t, serverNow: Date.now() });
  }

  function onMinionAlert(client, msg) {
    const room = roomOf(client);
    if (!room || room.phase !== 'playing') return;
    const p = room.players.get(client.playerId);
    if (!p) return;
    const entityId = msg.entityId != null ? String(msg.entityId).slice(0, 64) : '';
    const state = msg.state != null ? String(msg.state) : '';
    if (!entityId || !VALID_MINION_STATES.includes(state)) return;
    const x = Number(msg.x);
    const y = Number(msg.y);
    broadcast(room, {
      type: 'peer_minion_alert',
      playerId: p.id,
      name: p.name,
      skin: p.skin,
      entityId: entityId,
      state: state,
      x: Number.isFinite(x) ? x : p.x,
      y: Number.isFinite(y) ? y : p.y,
      ts: Date.now(),
    }, p.id);
  }

  function onReconnect(client, msg) {
    const code = String(msg.code || '').trim().toUpperCase();
    const pid = msg.playerId != null ? String(msg.playerId) : '';
    const token = msg.token != null ? String(msg.token) : '';
    const room = rooms.get(code);
    const p = room ? room.players.get(pid) : null;
    if (!room || !p || !p.reconnectToken || !token || p.reconnectToken !== token) {
      send(client, { type: 'error', code: 'reconnect_failed', message: '重连已过期或房间已关闭' });
      return;
    }
    clearGrace(p);
    const old = room.clients.get(pid);
    if (old && old !== client) {
      old.roomCode = null;
      old.playerId = null;
      try { destroyClient(old, 4000, 'replaced'); } catch (e) { /* 忽略 */ }
    }
    /* 同一条连接重复重连时 playerId 就是本人，不能 detach，否则会把玩家从房间删掉 */
    if (client.playerId && client.playerId !== pid) detachPlayer(client);
    room.clients.set(pid, client);
    client.roomCode = code;
    client.playerId = pid;
    p.offline = false;
    send(client, {
      type: 'room_joined',
      selfId: pid,
      room: serializeRoom(room),
      reconnectToken: p.reconnectToken,
      serverNow: Date.now(),
      reconnected: true,
    });
    if (room.phase === 'finished' && room.result) send(client, room.result);
    broadcast(room, { type: 'player_connection', playerId: p.id, name: p.name, offline: false }, pid);
    broadcast(room, {
      type: 'room_state',
      room: serializeRoom(room),
      notice: p.name + ' 重新连上了',
    }, pid);
  }

  const handlers = {
    create_room: onCreate,
    join_room: onJoin,
    leave_room: onLeave,
    update_room: onUpdateRoom,
    update_profile: onUpdateProfile,
    start_game: onStart,
    return_lobby: onReturnLobby,
    move: onMove,
    explore: onExplore,
    emote: onEmote,
    ping: onPing,
    cheer: onCheer,
    status: onStatus,
    try_lock: onTryLock,
    unlock: onUnlock,
    answer_stat: onAnswer,
    boss_hit: onBossHit,
    complete_entity: onComplete,
    use_hint: onUseHint,
    trigger_exit: onTriggerExit,
    aid: onAid,
    carry: onAid,
    drop: onAid,
    kick_player: onKickPlayer,
    transfer_host: onTransferHost,
    ping_rtt: onPingRtt,
    minion_alert: onMinionAlert,
    reconnect_room: onReconnect,
  };

  function deliver(client, opcode, payload) {
    if (client.finalized || opcode !== 0x1) return;
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(payload);
    } catch (e) {
      destroyClient(client, 1007, 'utf8');
      return;
    }
    let msg;
    try { msg = JSON.parse(text); } catch (e) { return; }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.type !== 'string') return;
    const fn = handlers[msg.type];
    if (!fn) return;
    const now = Date.now();
    if (!client.rateStart || now - client.rateStart >= RATE_WINDOW_MS) {
      client.rateStart = now;
      client.rateCount = 0;
    }
    client.rateCount += 1;
    if (client.rateCount > RATE_MAX_PER_SEC) return;
    const room = roomOf(client);
    if (room && room.world.rescue) {
      const life = room.world.rescue.lives[client.playerId];
      if (room.phase !== 'playing' || !life.hp || life.safe || life.carrying) {
        if (fn === onUseHint) return send(client, { type: 'hint_result', reqId: msg.reqId, ok: false });
        if ([onAnswer, onBossHit, onComplete, onStatus, onTriggerExit, onMinionAlert].includes(fn)) return;
      }
    }
    try { fn(client, msg); } catch (e) { /* 业务异常不能打垮进程 */ }
  }

  function fragSize(client) {
    let n = 0;
    for (const part of client.frags) n += part.length;
    return n;
  }

  function finishFrag(client) {
    const op = client.fragOp;
    const parts = client.frags;
    client.fragOp = null;
    client.frags = [];
    const payload = parts.length === 1 ? parts[0] : Buffer.concat(parts);
    deliver(client, op, payload);
  }

  function handleFrame(client, frame) {
    if (client.finalized) return;
    if (frame.rsv) return destroyClient(client, 1002, 'rsv');
    if (!frame.masked) return destroyClient(client, 1002, 'mask');
    const op = frame.opcode;
    if (op >= 0x8) {
      if (!frame.fin || frame.payload.length > 125) return destroyClient(client, 1002, 'control');
      if (op === 0x8) {
        let code = 1000;
        if (frame.payload.length >= 2) code = frame.payload.readUInt16BE(0);
        if (code < 1000 || code > 4999) code = 1000;
        return destroyClient(client, code, '');
      }
      if (op === 0x9) {
        client.alive = true;
        client.missed = 0;
        sendFrame(client, 0xA, frame.payload);
        return;
      }
      if (op === 0xA) {
        client.alive = true;
        client.missed = 0;
        return;
      }
      return destroyClient(client, 1002, 'opcode');
    }
    if (op !== 0x0 && op !== 0x1 && op !== 0x2) return destroyClient(client, 1002, 'opcode');
    if (op === 0x0) {
      if (client.fragOp == null) return destroyClient(client, 1002, 'frag');
      client.frags.push(frame.payload);
      if (fragSize(client) > MAX_FRAME) return destroyClient(client, 1009, 'big');
      if (frame.fin) finishFrag(client);
      return;
    }
    if (client.fragOp != null) return destroyClient(client, 1002, 'frag');
    if (!frame.fin) {
      client.fragOp = op;
      client.frags = [frame.payload];
      if (frame.payload.length > MAX_FRAME) return destroyClient(client, 1009, 'big');
      return;
    }
    deliver(client, op, frame.payload);
  }

  function tryParse(buf) {
    if (buf.length < 2) return null;
    const b0 = buf[0];
    const b1 = buf[1];
    const fin = (b0 & 0x80) !== 0;
    const rsv = (b0 & 0x70) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (buf.length < 4) return null;
      len = buf.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (buf.length < 10) return null;
      const hi = buf.readUInt32BE(2);
      const lo = buf.readUInt32BE(6);
      if (hi !== 0 || lo > MAX_FRAME) return { error: 'too_big' };
      len = lo;
      offset = 10;
    }
    if (len > MAX_FRAME) return { error: 'too_big' };
    const maskLen = masked ? 4 : 0;
    const total = offset + maskLen + len;
    if (total > MAX_FRAME + 14) return { error: 'too_big' };
    if (buf.length < total) return null;
    const payload = Buffer.alloc(len);
    if (masked) {
      const m0 = buf[offset];
      const m1 = buf[offset + 1];
      const m2 = buf[offset + 2];
      const m3 = buf[offset + 3];
      const start = offset + 4;
      for (let i = 0; i < len; i++) {
        const m = (i & 3) === 0 ? m0 : (i & 3) === 1 ? m1 : (i & 3) === 2 ? m2 : m3;
        payload[i] = buf[start + i] ^ m;
      }
    } else if (len) {
      buf.copy(payload, 0, offset, offset + len);
    }
    return { fin: fin, rsv: rsv, opcode: opcode, masked: masked, payload: payload, consumed: total };
  }

  function parseLoop(client) {
    while (!client.finalized && client.buf.length) {
      const frame = tryParse(client.buf);
      if (!frame) {
        if (client.buf.length > MAX_FRAME + 14) destroyClient(client, 1009, 'big');
        return;
      }
      if (frame.error) {
        destroyClient(client, frame.error === 'too_big' ? 1009 : 1002, frame.error);
        return;
      }
      client.buf = client.buf.subarray(frame.consumed);
      if (client.buf.length === 0) client.buf = Buffer.alloc(0);
      else if (frame.consumed > 4096) client.buf = Buffer.from(client.buf);
      try { handleFrame(client, frame); } catch (e) { destroyClient(client, 1002, 'frame'); return; }
    }
  }

  function onData(client, chunk) {
    if (!client || client.finalized) return;
    try {
      client.buf = client.buf.length ? Buffer.concat([client.buf, chunk]) : Buffer.from(chunk);
      parseLoop(client);
    } catch (e) {
      destroyClient(client, 1002, 'parse');
    }
  }

  function setupSocket(socket) {
    const client = {
      socket: socket,
      buf: Buffer.alloc(0),
      playerId: null,
      roomCode: null,
      alive: true,
      missed: 0,
      frags: [],
      fragOp: null,
      closed: false,
      finalized: false,
      closeSent: false,
      rateStart: 0,
      rateCount: 0,
    };
    clients.add(client);
    try { socket.setNoDelay(true); } catch (e) { /* 忽略 */ }
    socket.on('data', (chunk) => onData(client, chunk));
    socket.on('error', () => destroyClient(client, 0));
    socket.on('close', () => destroyClient(client, 0));
    socket.on('end', () => destroyClient(client, 0));
    return client;
  }

  function wsPathOk(url) {
    const pathOnly = String(url || '/').split('?')[0].split('#')[0];
    let decoded;
    try { decoded = decodeURIComponent(pathOnly); } catch (e) { return false; }
    if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('\0')) return false;
    return /\/ws$/i.test(decoded);
  }

  function handleUpgrade(req, socket, head) {
    socket.on('error', () => { try { socket.destroy(); } catch (e) { /* 忽略 */ } });
    if (req.method !== 'GET' || !wsPathOk(req.url)) {
      try { socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'); } catch (e) { try { socket.destroy(); } catch (err) { /* 忽略 */ } }
      return;
    }
    const upgrade = String(req.headers.upgrade || '');
    const connection = String(req.headers.connection || '');
    const key = req.headers['sec-websocket-key'];
    const ver = String(req.headers['sec-websocket-version'] || '');
    if (!/websocket/i.test(upgrade) || !/upgrade/i.test(connection) || !key || ver !== '13') {
      try { socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); } catch (e) { try { socket.destroy(); } catch (err) { /* 忽略 */ } }
      return;
    }
    const accept = crypto.createHash('sha1').update(String(key) + WS_GUID).digest('base64');
    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      'Sec-WebSocket-Accept: ' + accept,
      '\r\n',
    ].join('\r\n');
    const client = setupSocket(socket);
    try { socket.write(headers); } catch (e) { destroyClient(client, 0); return; }
    if (head && head.length) onData(client, head);
  }

  function heartbeatAll() {
    for (const client of [...clients]) {
      if (!client || client.finalized || client.closed) continue;
      if (!client.alive) {
        client.missed += 1;
        if (client.missed >= 2) {
          destroyClient(client, 1001, 'heartbeat');
          continue;
        }
      } else {
        client.missed = 0;
      }
      client.alive = false;
      sendFrame(client, 0x9, Buffer.alloc(0));
    }
  }

  function isInside(root, target) {
    const rel = path.relative(path.resolve(root), path.resolve(target));
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  }

  function safePathname(rawUrl) {
    const raw = String(rawUrl || '/');
    let end = raw.length;
    const q = raw.indexOf('?');
    const hash = raw.indexOf('#');
    if (q >= 0) end = Math.min(end, q);
    if (hash >= 0) end = Math.min(end, hash);
    let p = raw.slice(0, end);
    if (!p.startsWith('/')) p = '/' + p;
    if (p.includes('\\') || p.includes('\0')) return { blocked: true };
    let decoded;
    try { decoded = decodeURIComponent(p); } catch (e) { return { blocked: true }; }
    if (/%2e/i.test(decoded)) {
      try { decoded = decodeURIComponent(decoded); } catch (e) { return { blocked: true }; }
    }
    if (decoded.includes('\\') || decoded.includes('\0')) return { blocked: true };
    decoded = decoded.replace(/\/+/g, '/');
    if (decoded.split('/').some((s) => s === '..')) return { blocked: true };
    return { pathname: decoded };
  }

  function isAllowedRel(rel) {
    const norm = String(rel || '').replace(/\\/g, '/');
    const lower = norm.toLowerCase();
    if (lower === 'server.js' || lower === 'tests' || lower.startsWith('tests/')) return false;
    const segs = norm.split('/');
    if (segs.some((s) => !s || s === '.' || s === '..' || s.startsWith('.'))) return false;
    if (lower === 'index.html' || lower === 'guide.html') return true;
    if (lower.startsWith('css/') || lower.startsWith('js/') || lower.startsWith('dist/') || lower.startsWith('guide-assets/')) return true;
    return false;
  }

  function text(res, status, body, head) {
    if (!res || res.writableEnded || res.headersSent) return;
    const buf = Buffer.from(String(body));
    res.writeHead(status, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Length': buf.length,
      'Cache-Control': 'no-cache',
    });
    if (head) res.end();
    else res.end(buf);
  }

  function json(res, status, obj, head) {
    if (!res || res.writableEnded || res.headersSent) return;
    const buf = Buffer.from(JSON.stringify(obj));
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': buf.length,
      'Cache-Control': 'no-cache',
    });
    if (head) res.end();
    else res.end(buf);
  }

  function emptyRoomInfo() {
    return {
      ok: true,
      exists: false,
      phase: null,
      playerCount: 0,
      maxPlayers: MAX_PLAYERS,
      levelId: null,
      mode: null,
    };
  }

  async function serveStatic(res, rel, head) {
    const abs = path.resolve(rootDir, rel);
    if (!isInside(rootDir, abs)) return text(res, 403, 'Forbidden', head);
    let real;
    try {
      real = await fs.promises.realpath(abs);
    } catch (e) {
      return text(res, e && e.code === 'ENOENT' ? 404 : 500, e && e.code === 'ENOENT' ? 'Not Found' : 'Error', head);
    }
    if (!isInside(rootReal, real)) return text(res, 403, 'Forbidden', head);
    let st;
    try { st = await fs.promises.stat(real); } catch (e) { return text(res, 404, 'Not Found', head); }
    if (!st.isFile()) return text(res, 404, 'Not Found', head);
    const ext = path.extname(real).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const data = await fs.promises.readFile(real);
    if (res.writableEnded || res.headersSent) return;
    const headers = {
      'Content-Type': mime,
      'Content-Length': data.length,
    };
    if (ext === '.html' || ext === '.js' || ext === '.css') headers['Cache-Control'] = 'no-cache';
    res.writeHead(200, headers);
    if (head) res.end();
    else res.end(data);
  }

  function handleHttp(req, res) {
    res.on('error', () => {});
    const method = req.method || 'GET';
    const head = method === 'HEAD';
    if (method !== 'GET' && method !== 'HEAD') {
      if (!res.headersSent) {
        res.writeHead(405, { Allow: 'GET', 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
      }
      return;
    }
    const parsed = safePathname(req.url || '/');
    if (parsed.blocked) return text(res, 403, 'Forbidden', head);
    const pathname = parsed.pathname;
    if (pathname === '/api/health') {
      const c = counts();
      const body = { ok: true, rooms: c.rooms, players: c.players, uptime: uptimeSec() };
      return json(res, 200, body, head);
    }
    if (pathname.startsWith('/api/room/')) {
      let code = pathname.slice('/api/room/'.length);
      try { code = decodeURIComponent(code); } catch (e) { code = ''; }
      code = String(code || '').trim().toUpperCase();
      if (!code || code.includes('/') || code.includes('..')) return json(res, 200, emptyRoomInfo(), head);
      const room = rooms.get(code);
      if (!room) return json(res, 200, emptyRoomInfo(), head);
      return json(res, 200, {
        ok: true,
        exists: true,
        phase: room.phase,
        playerCount: room.players.size,
        maxPlayers: MAX_PLAYERS,
        levelId: room.config.levelId,
        mode: room.config.mode,
      }, head);
    }
    if (pathname.startsWith('/api/')) return text(res, 404, 'Not Found', head);
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (!isAllowedRel(rel)) return text(res, 403, 'Forbidden', head);
    serveStatic(res, rel, head).catch(() => text(res, 500, 'Error', head));
  }

  const server = http.createServer((req, res) => {
    try { handleHttp(req, res); } catch (e) {
      try { text(res, 500, 'Error'); } catch (err) { /* 忽略 */ }
    }
  });

  server.on('upgrade', (req, socket, head) => {
    try { handleUpgrade(req, socket, head); } catch (e) {
      try { socket.destroy(); } catch (err) { /* 忽略 */ }
    }
  });

  server.on('clientError', (err, socket) => {
    try { socket.destroy(); } catch (e) { /* 忽略 */ }
  });

  const sockets = new Set();
  server.on('connection', (sock) => {
    sockets.add(sock);
    sock.on('error', () => {});
    sock.on('close', () => sockets.delete(sock));
  });

  const timer = setInterval(() => {
    try { heartbeatAll(); } catch (e) { /* 心跳失败不能打垮进程 */ }
  }, HEARTBEAT_MS);
  if (typeof timer.unref === 'function') timer.unref();

  const rescueTimer = setInterval(() => {
    for (const room of rooms.values()) advanceRescue(room);
  }, 150);
  rescueTimer.unref();

  const lockSweep = setInterval(() => {
    try {
      for (const room of [...rooms.values()]) pruneLocks(room);
    } catch (e) { /* 清锁失败不能打垮进程 */ }
  }, LOCK_SWEEP_MS);
  if (typeof lockSweep.unref === 'function') lockSweep.unref();

  function clearAllGrace() {
    clearInterval(rescueTimer);
    for (const room of rooms.values()) {
      for (const p of room.players.values()) clearGrace(p);
    }
  }

  server.on('close', () => {
    clearInterval(timer);
    clearInterval(lockSweep);
    clearAllGrace();
  });
  const origClose = server.close.bind(server);
  server.close = function (cb) {
    clearInterval(timer);
    clearInterval(lockSweep);
    clearAllGrace();
    if (typeof server.closeAllConnections === 'function') {
      try { server.closeAllConnections(); } catch (e) { /* 忽略 */ }
    }
    for (const s of [...sockets]) {
      try { s.destroy(); } catch (e) { /* 忽略 */ }
    }
    return origClose(cb);
  };

  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer();
  server.on('error', (err) => {
    console.error(err && err.message ? err.message : String(err));
    process.exit(1);
  });
  server.listen(port, '0.0.0.0', () => {
    const addr = server.address();
    const p = addr && addr.port ? addr.port : port;
    console.log('http://localhost:' + p);
    const seen = new Set();
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const info of nets[name] || []) {
        const fam = info.family;
        const v4 = fam === 'IPv4' || fam === 4;
        if (!v4 || info.internal) continue;
        if (!info.address || seen.has(info.address)) continue;
        seen.add(info.address);
        console.log('http://' + info.address + ':' + p);
      }
    }
  });
}

module.exports = { createServer };
