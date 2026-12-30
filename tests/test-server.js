/* 怪盗疯人院 · server.js 自动化测试（仅用 Node 内置模块） */
'use strict';

const assert = require('node:assert/strict');
const crypto = require('crypto');
const net = require('net');
const { createServer } = require('../server.js');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asText(data) {
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('utf8');
  return String(data);
}

function describeQueue(q) {
  return q.map((m) => {
    let s = m.type || '?';
    if (m.notice) s += '(' + m.notice + ')';
    if (m.reason) s += ':' + m.reason;
    if (m.ok != null && m.type === 'lock_result') s += m.ok ? ':ok' : ':no';
    return s;
  }).join(', ');
}

function openClient(port, path) {
  const url = 'ws://127.0.0.1:' + port + (path || '/ws');
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];
    let opened = false;
    const timer = setTimeout(() => {
      if (!opened) {
        try { ws.close(); } catch (e) { /* 忽略 */ }
        reject(new Error('WebSocket 打开超时 ' + url));
      }
    }, 3000);

    const client = {
      ws: ws,
      queue: queue,
      send: function (obj) { ws.send(JSON.stringify(obj)); },
      waitFor: function (pred, timeout) {
        const limit = timeout == null ? 4000 : timeout;
        const idx = queue.findIndex(pred);
        if (idx >= 0) return Promise.resolve(queue.splice(idx, 1)[0]);
        return new Promise((res, rej) => {
          const t = setTimeout(() => {
            const at = waiters.indexOf(waiter);
            if (at >= 0) waiters.splice(at, 1);
            rej(new Error('等待消息超时，队列=[' + describeQueue(queue) + ']'));
          }, limit);
          const waiter = {
            check: function (msg) {
              let ok = false;
              try { ok = !!pred(msg); } catch (e) { ok = false; }
              if (!ok) return false;
              clearTimeout(t);
              res(msg);
              return true;
            },
          };
          waiters.push(waiter);
        });
      },
      close: function () {
        try { ws.close(); } catch (e) { /* 忽略 */ }
      },
    };

    ws.onopen = function () {
      opened = true;
      clearTimeout(timer);
      resolve(client);
    };
    ws.onerror = function () {
      if (!opened) {
        clearTimeout(timer);
        reject(new Error('WebSocket 连接失败 ' + url));
      }
    };
    ws.onmessage = function (ev) {
      let msg;
      try { msg = JSON.parse(asText(ev.data)); } catch (e) { return; }
      for (let i = 0; i < waiters.length; i++) {
        if (waiters[i].check(msg)) {
          waiters.splice(i, 1);
          return;
        }
      }
      queue.push(msg);
    };
  });
}

function maskEncode(opcode, payload, fin, lengthMode) {
  const body = Buffer.isBuffer(payload) ? Buffer.from(payload) : Buffer.from(payload);
  const mask = crypto.randomBytes(4);
  for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
  const len = body.length;
  let header;
  const mode = lengthMode || (len < 126 ? 7 : (len <= 0xffff ? 16 : 64));
  const b0 = (fin === false ? 0 : 0x80) | (opcode & 0x0f);
  if (mode === 64) {
    header = Buffer.alloc(10);
    header[0] = b0;
    header[1] = 0x80 | 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(len, 6);
  } else if (mode === 16 || len >= 126) {
    header = Buffer.alloc(4);
    header[0] = b0;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(2);
    header[0] = b0;
    header[1] = 0x80 | len;
  }
  return Buffer.concat([header, mask, body]);
}

function parseServerFrames(buf) {
  const frames = [];
  let offset = 0;
  while (buf.length - offset >= 2) {
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let pos = offset + 2;
    if (len === 126) {
      if (buf.length - offset < 4) break;
      len = buf.readUInt16BE(pos);
      pos += 2;
    } else if (len === 127) {
      if (buf.length - offset < 10) break;
      const hi = buf.readUInt32BE(pos);
      const lo = buf.readUInt32BE(pos + 4);
      if (hi !== 0) throw new Error('测试解析遇到超大帧');
      len = lo;
      pos += 8;
    }
    if (masked) pos += 4;
    if (buf.length < pos + len) break;
    const payload = Buffer.from(buf.subarray(pos, pos + len));
    frames.push({ fin: fin, opcode: opcode, payload: payload });
    offset = pos + len;
  }
  return { frames: frames, rest: buf.subarray(offset) };
}

function connectRaw(port, path, key) {
  const wsKey = key || crypto.randomBytes(16).toString('base64');
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1');
    let buf = Buffer.alloc(0);
    let handshake = null;
    const timer = setTimeout(() => {
      try { sock.destroy(); } catch (e) { /* 忽略 */ }
      reject(new Error('原始握手超时'));
    }, 3000);
    sock.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!handshake) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx < 0) return;
        handshake = buf.subarray(0, idx).toString('utf8');
        buf = buf.subarray(idx + 4);
        clearTimeout(timer);
        const api = {
          sock: sock,
          header: handshake,
          frames: [],
          _buf: buf,
          _waiters: [],
          take: function (pred, timeout) {
            const self = api;
            function consume() {
              self._pull();
              const i = self.frames.findIndex(pred);
              if (i < 0) return null;
              return self.frames.splice(i, 1)[0];
            }
            const found = consume();
            if (found) return Promise.resolve(found);
            return new Promise((res, rej) => {
              const t = setTimeout(() => {
                const at = self._waiters.indexOf(w);
                if (at >= 0) self._waiters.splice(at, 1);
                rej(new Error('原始帧超时，已有 ' + self.frames.length + ' 帧'));
              }, timeout || 3000);
              const w = {
                check: function () {
                  const frame = consume();
                  if (!frame) return false;
                  clearTimeout(t);
                  res(frame);
                  return true;
                },
              };
              self._waiters.push(w);
            });
          },
          _pull: function () {
            const parsed = parseServerFrames(api._buf);
            api._buf = Buffer.from(parsed.rest);
            for (const f of parsed.frames) api.frames.push(f);
          },
        };
        sock.removeAllListeners('data');
        sock.on('data', (c) => {
          api._buf = Buffer.concat([api._buf, c]);
          api._pull();
          for (let i = 0; i < api._waiters.length;) {
            if (api._waiters[i].check()) api._waiters.splice(i, 1);
            else i++;
          }
        });
        api._pull();
        resolve(api);
      }
    });
    sock.on('connect', () => {
      sock.write(
        'GET ' + (path || '/ws') + ' HTTP/1.1\r\n' +
        'Host: 127.0.0.1:' + port + '\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + wsKey + '\r\n' +
        'Sec-WebSocket-Version: 13\r\n\r\n'
      );
    });
  });
}

async function main() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port;
  const opened = [];
  const opened2 = [];
  let server2 = null;
  let port2 = 0;
  let passed = 0;

  function pass(name) {
    passed += 1;
    console.log('PASS ' + name);
  }

  async function track(path) {
    const c = await openClient(port, path);
    opened.push(c);
    return c;
  }

  async function track2(path) {
    const c = await openClient(port2, path);
    opened2.push(c);
    return c;
  }

  try {
    const home = await fetch(base + '/');
    const homeText = await home.text();
    assert.equal(home.status, 200);
    assert.match(String(home.headers.get('content-type') || ''), /text\/html/);
    assert.equal(home.headers.get('cache-control'), 'no-cache');
    assert.match(homeText, /<html/i);
    pass('GET / 返回 index.html 且 no-cache');

    const css = await fetch(base + '/css/style.css');
    assert.equal(css.status, 200);
    assert.match(String(css.headers.get('content-type') || ''), /text\/css/);
    assert.equal(css.headers.get('cache-control'), 'no-cache');
    assert.ok((await css.text()).length > 0);
    pass('GET /css/style.css');

    const js = await fetch(base + '/js/net.js');
    assert.equal(js.status, 200);
    assert.match(String(js.headers.get('content-type') || ''), /javascript/);
    assert.equal(js.headers.get('cache-control'), 'no-cache');
    pass('GET /js/net.js');

    const healthRes = await fetch(base + '/api/health');
    const health = await healthRes.json();
    assert.equal(healthRes.status, 200);
    assert.equal(health.ok, true);
    assert.equal(health.rooms, 0);
    assert.equal(health.players, 0);
    assert.equal(typeof health.uptime, 'number');
    assert.ok(health.uptime >= 0);
    pass('GET /api/health');

    const missingRoom = await (await fetch(base + '/api/room/ZZZZ')).json();
    assert.deepEqual(missingRoom, {
      ok: true, exists: false, phase: null, playerCount: 0, maxPlayers: 4, levelId: null, mode: null,
    });
    pass('GET /api/room 不存在');

    for (const bad of ['/server.js', '/../server.js', '/..%2Fserver.js', '/%2e%2e/server.js', '/tests/test-server.js', '/css/../../server.js', '/.env', '/js/.secret.js']) {
      const res = await fetch(base + bad);
      const body = await res.text();
      assert.ok(res.status === 403 || res.status === 404, bad + ' -> ' + res.status);
      assert.equal(body.includes('Sec-WebSocket-Accept'), false, bad + ' 泄漏了服务端源码');
      assert.equal(body.includes('LOCK_TTL_MS'), false, bad + ' 泄漏了服务端源码');
    }
    pass('路径穿越、server.js、tests 与点文件均被拒绝');

    const nope = await fetch(base + '/js/no-such-file.js');
    assert.equal(nope.status, 404);
    pass('允许目录下缺失文件返回 404');

    const A = await track('/ws');
    A.ws.send('{');
    A.ws.send('null');
    A.send({ type: 'create_room', name: '  小黄  ', skin: 'yellow', levelId: 'asylum', seed: 1001, mode: 'coop', sharedBooks: false, books: ['4a'], bossNeed: 20 });
    const joinedA = await A.waitFor((m) => m.type === 'room_joined');
    assert.ok(/^p_[0-9a-f]{8}$/.test(joinedA.selfId));
    assert.match(joinedA.room.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
    assert.equal(joinedA.room.phase, 'lobby');
    assert.equal(joinedA.room.hostId, joinedA.selfId);
    assert.equal(joinedA.room.players.length, 1);
    assert.equal(joinedA.room.players[0].name, '小黄');
    assert.equal(joinedA.room.players[0].skin, 'yellow');
    assert.equal(joinedA.room.players[0].isHost, true);
    assert.equal(joinedA.room.players[0].ready, true);
    assert.equal(joinedA.room.players[0].slot, 0);
    assert.equal(joinedA.room.config.levelId, 'asylum');
    assert.equal(joinedA.room.config.mode, 'coop');
    pass('create_room 忽略坏 JSON 并创建房间');

    const code = joinedA.room.code;
    const roomInfo = await (await fetch(base + '/api/room/' + code.toLowerCase())).json();
    assert.equal(roomInfo.ok, true);
    assert.equal(roomInfo.exists, true);
    assert.equal(roomInfo.phase, 'lobby');
    assert.equal(roomInfo.playerCount, 1);
    assert.equal(roomInfo.maxPlayers, 4);
    assert.equal(roomInfo.levelId, 'asylum');
    assert.equal(roomInfo.mode, 'coop');
    assert.equal(roomInfo.hostId, undefined);
    pass('GET /api/room/:code 不泄漏内部字段');

    const ghost = await track('/ws');
    ghost.send({ type: 'join_room', code: 'nope', name: '路人', skin: 'pink' });
    const missing = await ghost.waitFor((m) => m.type === 'error');
    assert.equal(missing.code, 'room_not_found');
    assert.equal(missing.message, '找不到这个房间，检查一下房间号吧');
    pass('join_room 房间不存在');

    const B = await track('/zt/ws');
    B.send({ type: 'join_room', code: '  ' + code.toLowerCase() + ' ', name: '小青', skin: 'yellow' });
    const joinedB = await B.waitFor((m) => m.type === 'room_joined');
    const noticeJoin = await A.waitFor((m) => m.type === 'room_state' && m.notice === '小青 加入了房间');
    assert.equal(joinedB.room.players.length, 2);
    assert.equal(noticeJoin.room.players.length, 2);
    const pb = joinedB.room.players.find((p) => p.id === joinedB.selfId);
    assert.equal(pb.skin, 'teal');
    assert.equal(pb.slot, 1);
    assert.equal(pb.isHost, false);
    assert.equal(pb.ready, false);
    assert.equal(joinedB.room.hostId, joinedA.selfId);
    pass('join_room 规范化房间号、避开已用皮肤、/zt/ws 可用');

    A.send({
      type: 'update_room',
      levelId: 'manor',
      seed: 42,
      mode: 'coop',
      sharedBooks: true,
      books: ['4a', '5b'],
      bossNeed: 12,
    });
    const updated = await B.waitFor((m) => m.type === 'room_state' && m.room && m.room.config && m.room.config.levelId === 'manor');
    await A.waitFor((m) => m.type === 'room_state' && m.room && m.room.config && m.room.config.seed === 42);
    assert.equal(updated.room.config.mode, 'coop');
    assert.equal(updated.room.config.sharedBooks, true);
    assert.deepEqual(updated.room.config.books, ['4a', '5b']);
    assert.equal(updated.room.config.bossNeed, 12);
    pass('update_room 房主同步配置');

    B.send({ type: 'update_profile', name: '  1234567890ABCDEF ', skin: 'pink', ready: true });
    const prof = await A.waitFor((m) => m.type === 'room_state' && m.room.players.some((p) => p.skin === 'pink'));
    await B.waitFor((m) => m.type === 'room_state' && m.room.players.some((p) => p.ready === true && p.skin === 'pink'));
    const pb2 = prof.room.players.find((p) => p.id === joinedB.selfId);
    assert.equal(pb2.name, '1234567890AB');
    assert.equal(pb2.skin, 'pink');
    assert.equal(pb2.ready, true);
    pass('update_profile 裁剪名字并同步准备状态');

    A.send({
      type: 'start_game',
      bossNeed: 15,
      spawns: [{ x: 1.25, y: 2.5 }, { x: 8, y: 9 }],
    });
    const startA = await A.waitFor((m) => m.type === 'game_start');
    const startB = await B.waitFor((m) => m.type === 'game_start');
    assert.equal(startA.room.phase, 'playing');
    assert.equal(startA.room.world.bossMaxHp, 8);
    assert.equal(startA.room.world.bossHp, 8);
    assert.equal(startA.room.world.exitOpen, false);
    assert.equal(startA.room.config.bossNeed, 15);
    assert.equal(startA.room.world.gems, 0);
    const sa = startA.room.players.find((p) => p.id === joinedA.selfId);
    const sb = startB.room.players.find((p) => p.id === joinedB.selfId);
    assert.equal(sa.x, 1.25);
    assert.equal(sa.y, 2.5);
    assert.equal(sb.x, 8);
    assert.equal(sb.y, 9);
    assert.equal(sa.gems, 0);
    assert.equal(sa.right, 0);
    pass('start_game 按人数设 Boss 血量并按槽位落点');

    A.send({ type: 'move', x: 3.5, y: 6.25, flip: true, back: false, moving: true, walk: 1.5, mood: 'run', zone: 2 });
    const moved = await B.waitFor((m) => m.type === 'player_move');
    assert.equal(moved.id, joinedA.selfId);
    assert.equal(moved.x, 3.5);
    assert.equal(moved.y, 6.25);
    assert.equal(moved.flip, true);
    assert.equal(moved.moving, true);
    assert.equal(moved.walk, 1.5);
    assert.equal(moved.mood, 'run');
    assert.equal(moved.zone, 2);
    assert.equal(A.queue.some((m) => m.type === 'player_move'), false);
    pass('move 只同步给其他玩家');

    A.send({ type: 'explore', tiles: [1, 2, 1, 3, 2000, -1, 1999] });
    const fog = await B.waitFor((m) => m.type === 'fog_delta');
    assert.deepEqual(fog.tiles, [1, 2, 3, 1999]);
    assert.equal(A.queue.some((m) => m.type === 'fog_delta'), false);
    A.send({ type: 'explore', tiles: [1, 2, 3, 1999] });
    A.send({ type: 'emote', text: 'fog-check', icon: 'z' });
    await B.waitFor((m) => m.type === 'player_emote' && m.text === 'fog-check');
    await A.waitFor((m) => m.type === 'player_emote' && m.text === 'fog-check');
    assert.equal(B.queue.some((m) => m.type === 'fog_delta'), false);
    pass('explore 去重后以 fog_delta 同步，越界格被丢弃');

    const longText = '这是一条超过二十四个字的表情文案内容';
    A.send({ type: 'emote', text: longText, icon: '123456789' });
    const emA = await A.waitFor((m) => m.type === 'player_emote');
    const emB = await B.waitFor((m) => m.type === 'player_emote');
    assert.equal(emA.id, joinedA.selfId);
    assert.equal(emA.name, '小黄');
    assert.equal(emA.text, longText.slice(0, 24));
    assert.equal(emA.icon, '12345678');
    assert.equal(emB.text, emA.text);
    pass('emote 广播给房间内所有人并截断');

    A.send({ type: 'answer_stat', ok: true });
    const statA = await A.waitFor((m) => m.type === 'stats_update');
    await B.waitFor((m) => m.type === 'stats_update');
    assert.equal(statA.players.find((p) => p.id === joinedA.selfId).right, 1);
    pass('answer_stat 广播 stats_update');

    A.send({ type: 'try_lock', entityId: 'gem-1', kind: 'gem', reqId: 'ra1' });
    const lockA = await A.waitFor((m) => m.type === 'lock_result' && m.reqId === 'ra1');
    const entA = await A.waitFor((m) => m.type === 'entity_lock' && m.entityId === 'gem-1');
    const entB = await B.waitFor((m) => m.type === 'entity_lock' && m.entityId === 'gem-1');
    const quiz = await B.waitFor((m) => m.type === 'player_status' && m.status === 'quiz');
    assert.equal(lockA.ok, true);
    assert.equal(entA.playerId, joinedA.selfId);
    assert.equal(entA.name, '小黄');
    assert.equal(entA.kind, 'gem');
    assert.equal(entB.playerId, joinedA.selfId);
    assert.equal(quiz.text, '答题中 💭');
    pass('try_lock 宝石上锁并广播 entity_lock');

    B.send({ type: 'try_lock', entityId: 'gem-1', kind: 'gem', reqId: 'rb1' });
    const lockB = await B.waitFor((m) => m.type === 'lock_result' && m.reqId === 'rb1');
    assert.equal(lockB.ok, false);
    assert.equal(lockB.reason, 'locked');
    assert.equal(lockB.byId, joinedA.selfId);
    assert.equal(lockB.byName, '小黄');
    pass('try_lock 争用时后来者得到 locked');

    A.send({ type: 'complete_entity', entityId: 'gem-1', kind: 'gem' });
    const evA = await A.waitFor((m) => m.type === 'world_event' && m.entityId === 'gem-1');
    const evB = await B.waitFor((m) => m.type === 'world_event' && m.entityId === 'gem-1');
    assert.equal(evA.gems, 1);
    assert.equal(evB.gems, 1);
    assert.deepEqual(evA.taken, ['gem-1']);
    assert.equal(evA.byId, joinedA.selfId);
    assert.equal(evA.players.find((p) => p.id === joinedA.selfId).gems, 1);
    await A.waitFor((m) => m.type === 'entity_unlock' && m.entityId === 'gem-1');
    await B.waitFor((m) => m.type === 'entity_unlock' && m.entityId === 'gem-1');
    pass('complete_entity 宝石入账并通知双方');

    A.send({ type: 'complete_entity', entityId: 'gem-1', kind: 'gem' });
    B.send({ type: 'try_lock', entityId: 'gem-1', kind: 'gem', reqId: 'rb2' });
    const again = await B.waitFor((m) => m.type === 'lock_result' && m.reqId === 'rb2');
    assert.equal(again.ok, false);
    assert.equal(again.reason, 'already_done');
    await delay(60);
    const extraGem = A.queue.filter((m) => m.type === 'world_event' && m.entityId === 'gem-1');
    assert.equal(extraGem.length, 0);
    pass('重复完成不重复发奖，再锁得到 already_done');

    A.send({ type: 'trigger_exit' });
    A.send({ type: 'try_lock', entityId: 'boss', kind: 'boss', reqId: 'ba' });
    B.send({ type: 'try_lock', entityId: 'boss', kind: 'boss', reqId: 'bb' });
    const bossA = await A.waitFor((m) => m.type === 'lock_result' && m.reqId === 'ba');
    const bossB = await B.waitFor((m) => m.type === 'lock_result' && m.reqId === 'bb');
    assert.equal(bossA.ok, true);
    assert.equal(bossB.ok, true);
    assert.equal(bossA.bossHp, 8);
    assert.equal(bossA.bossMaxHp, 8);
    assert.equal(bossB.bossHp, 8);
    const stBoss = await B.waitFor((m) => m.type === 'player_status' && m.id === joinedA.selfId && m.status === 'boss');
    assert.equal(stBoss.text, '激战怪盗 🎩');
    await A.waitFor((m) => m.type === 'player_status' && m.id === joinedB.selfId && m.status === 'boss');
    pass('Boss 允许双方同时锁定，出口未开时 trigger_exit 无效');

    let hp = 8;
    let finalA = null;
    let finalB = null;
    for (let i = 0; i < 8; i++) {
      const hitter = i < 5 ? A : B;
      const id = i < 5 ? joinedA.selfId : joinedB.selfId;
      hitter.send({ type: 'boss_hit', entityId: 'boss' });
      finalA = await A.waitFor((m) => m.type === 'boss_update' && m.bossHp === hp - 1);
      finalB = await B.waitFor((m) => m.type === 'boss_update' && m.bossHp === hp - 1);
      assert.equal(finalA.byId, id);
      assert.equal(finalB.bossMaxHp, 8);
      hp -= 1;
    }
    assert.equal(hp, 0);
    assert.equal(finalA.defeated, true);
    assert.equal(finalA.exitOpen, true);
    assert.equal(finalB.defeated, true);
    assert.equal(finalA.players.find((p) => p.id === joinedA.selfId).bossHits, 5);
    assert.equal(finalB.players.find((p) => p.id === joinedB.selfId).bossHits, 3);
    pass('交替 boss_hit 直到击败并打开出口');

    A.send({ type: 'trigger_exit' });
    const winA = await A.waitFor((m) => m.type === 'game_win');
    const winB = await B.waitFor((m) => m.type === 'game_win');
    assert.equal(winA.byId, joinedA.selfId);
    assert.equal(winA.byName, '小黄');
    assert.equal(winA.mode, 'coop');
    assert.equal(winA.teamGems, 1);
    assert.ok(winA.elapsedSec >= 1);
    assert.equal(winA.leaderboard.length, 2);
    assert.equal(winB.leaderboard.length, 2);
    assert.equal(winA.leaderboard[0].id, joinedA.selfId);
    assert.equal(winA.leaderboard[0].rank, 1);
    assert.equal(winA.leaderboard[0].gems, 1);
    assert.equal(winA.leaderboard[0].bossHits, 5);
    assert.equal(winA.leaderboard[0].right, 1);
    assert.equal(winA.leaderboard[0].acc, 100);
    assert.equal(winA.leaderboard[1].id, joinedB.selfId);
    assert.equal(winA.leaderboard[1].rank, 2);
    assert.equal(winA.leaderboard[1].bossHits, 3);
    assert.deepEqual(winA.leaderboard, winB.leaderboard);
    pass('trigger_exit 双方收到按分数排序的 game_win');

    A.send({ type: 'return_lobby' });
    const back = await B.waitFor((m) => m.type === 'room_state' && m.notice === '房主返回了房间大厅');
    await A.waitFor((m) => m.type === 'room_state' && m.room.phase === 'lobby' && m.notice === '房主返回了房间大厅');
    assert.equal(back.room.phase, 'lobby');
    assert.equal(back.room.players.find((p) => p.id === joinedB.selfId).ready, false);
    assert.equal(back.room.players.find((p) => p.id === joinedA.selfId).ready, true);
    pass('return_lobby 清掉非房主准备状态');

    const healthMid = await (await fetch(base + '/api/health')).json();
    assert.equal(healthMid.ok, true);
    assert.ok(healthMid.rooms >= 1);
    assert.ok(healthMid.players >= 2);
    pass('对局后 /api/health 仍可用');

    const H = await track('/ws');
    H.send({ type: 'create_room', name: '房主', skin: 'yellow', levelId: 'asylum', mode: 'coop', seed: 7, books: ['4a'], bossNeed: 20 });
    const hj = await H.waitFor((m) => m.type === 'room_joined');
    const P2 = await track('/foo/ws');
    P2.send({ type: 'join_room', code: hj.room.code, name: '二号', skin: 'teal' });
    const p2j = await P2.waitFor((m) => m.type === 'room_joined');
    await H.waitFor((m) => m.type === 'room_state' && m.notice === '二号 加入了房间');
    const P3 = await track('/ws');
    P3.send({ type: 'join_room', code: hj.room.code, name: '三号', skin: 'pink' });
    const p3j = await P3.waitFor((m) => m.type === 'room_joined');
    assert.equal(p3j.selfId !== hj.selfId, true);
    await H.waitFor((m) => m.type === 'room_state' && m.room.players.length === 3);
    H.send({ type: 'start_game' });
    await H.waitFor((m) => m.type === 'game_start' && m.room.world.bossMaxHp === 10);
    await P2.waitFor((m) => m.type === 'game_start');
    await P3.waitFor((m) => m.type === 'game_start');
    H.send({ type: 'boss_hit', entityId: 'boss' });
    await P2.waitFor((m) => m.type === 'boss_update' && m.bossHp === 9);
    const Late = await track('/ws');
    Late.send({ type: 'join_room', code: hj.room.code, name: '迟到', skin: 'purple' });
    const lateJoin = await Late.waitFor((m) => m.type === 'room_joined');
    assert.equal(lateJoin.room.phase, 'playing');
    assert.equal(lateJoin.room.world.bossHp, 9);
    assert.equal(lateJoin.room.world.bossMaxHp, 12);
    assert.equal(lateJoin.room.players.length, 4);
    pass('中途加入不回血，Boss 上限按新人数提高');

    const Full = await track('/ws');
    Full.send({ type: 'join_room', code: hj.room.code, name: '满员', skin: 'yellow' });
    const full = await Full.waitFor((m) => m.type === 'error');
    assert.equal(full.code, 'room_full');
    assert.equal(full.message, '房间已经满员了（最多 4 人）');
    pass('第五人加入得到 room_full');

    H.send({ type: 'try_lock', entityId: 'mig-gem', kind: 'gem', reqId: 'hm' });
    const hm = await H.waitFor((m) => m.type === 'lock_result' && m.reqId === 'hm');
    assert.equal(hm.ok, true);
    await P2.waitFor((m) => m.type === 'entity_lock' && m.entityId === 'mig-gem');
    H.close();
    const unlocked = await P2.waitFor((m) => m.type === 'entity_unlock' && m.entityId === 'mig-gem');
    assert.equal(unlocked.playerId, hj.selfId);
    const migrated = await P2.waitFor((m) => m.type === 'room_state' && m.room.hostId === p2j.selfId);
    assert.equal(migrated.room.players.some((p) => p.id === hj.selfId), false);
    assert.notEqual(migrated.room.hostId, p3j.selfId);
    const newHost = migrated.room.players.find((p) => p.id === migrated.room.hostId);
    assert.equal(newHost.name, '二号');
    assert.equal(newHost.isHost, true);
    assert.equal(Object.keys(migrated.room.world.locks).length, 0);
    assert.match(migrated.notice, /离开了房间/);
    pass('房主断开后主机转给最早的玩家并释放其锁');

    const V = await track('/ws');
    V.send({ type: 'create_room', name: '对战', skin: 'purple', levelId: 'random', mode: 'versus', seed: 9, books: ['4a'], bossNeed: 4 });
    const vj = await V.waitFor((m) => m.type === 'room_joined');
    assert.equal(vj.room.config.mode, 'versus');
    assert.equal(vj.room.config.levelId, 'random');
    V.send({ type: 'start_game' });
    const vs = await V.waitFor((m) => m.type === 'game_start');
    assert.equal(vs.room.world.bossMaxHp, 6);
    V.send({ type: 'complete_entity', entityId: 'chest-1', kind: 'chest' });
    const chest = await V.waitFor((m) => m.type === 'world_event' && m.kind === 'chest');
    assert.equal(chest.gems, 2);
    assert.equal(chest.hints, 1);
    assert.deepEqual(chest.opened, ['chest-1']);
    V.send({ type: 'complete_entity', entityId: 'chest-1', kind: 'chest' });
    V.send({ type: 'use_hint', reqId: 'hint1' });
    const hint = await V.waitFor((m) => m.type === 'hint_result' && m.reqId === 'hint1');
    assert.equal(hint.ok, true);
    assert.equal(hint.hints, 0);
    V.send({ type: 'use_hint', reqId: 'hint2' });
    const hintNo = await V.waitFor((m) => m.type === 'hint_result' && m.reqId === 'hint2');
    assert.equal(hintNo.ok, false);
    assert.equal(hintNo.hints, 0);
    let versusLast = null;
    for (let i = 0; i < 6; i++) {
      V.send({ type: 'boss_hit', entityId: 'boss' });
      versusLast = await V.waitFor((m) => m.type === 'boss_update' && m.bossHp === 5 - i);
    }
    assert.equal(versusLast.defeated, true);
    const vp = versusLast.players.find((p) => p.id === vj.selfId);
    assert.equal(vp.bossHits, 6);
    assert.equal(vp.gems, 2 + 6 + 2);
    pass('合作宝箱提示与对战 Boss 击破加分、重复开箱不加倍');

    const C = await track('/ws');
    C.send({ type: 'create_room', name: '合作', skin: 'teal', mode: 'coop', levelId: 'asylum', seed: 3, books: ['4a'] });
    await C.waitFor((m) => m.type === 'room_joined');
    C.send({ type: 'start_game', bossNeed: 1 });
    await C.waitFor((m) => m.type === 'game_start');
    C.send({ type: 'complete_entity', entityId: 'pat-1', kind: 'patient' });
    const patient = await C.waitFor((m) => m.type === 'world_event' && m.kind === 'patient');
    assert.equal(patient.hints, 1);
    assert.deepEqual(patient.gave, ['pat-1']);
    C.send({ type: 'use_hint', reqId: 'ch' });
    const coopHint = await C.waitFor((m) => m.type === 'hint_result' && m.reqId === 'ch');
    const hintsUp = await C.waitFor((m) => m.type === 'hints_update');
    assert.equal(coopHint.ok, true);
    assert.equal(coopHint.hints, 0);
    assert.equal(hintsUp.hints, 0);
    assert.equal(hintsUp.byName, '合作');
    C.send({ type: 'complete_entity', entityId: 'gate-8', kind: 'gate', gateId: '8', gateNeed: 1 });
    const denied = await C.waitFor((m) => m.type === 'error' && m.code === 'not_enough_gems');
    assert.ok(denied.message);
    C.send({ type: 'complete_entity', entityId: 'gem-x', kind: 'gem' });
    await C.waitFor((m) => m.type === 'world_event' && m.gems === 1);
    C.send({ type: 'complete_entity', entityId: 'gate-8', kind: 'gate', gateId: '8', gateNeed: 1 });
    const gate = await C.waitFor((m) => m.type === 'world_event' && m.kind === 'gate');
    assert.deepEqual(gate.gates, ['8']);
    pass('合作提示、病人与宝石门门槛');

    const rawKey = 'dGhlIHNhbXBsZSBub25jZQ==';
    const raw = await connectRaw(port, '/ws', rawKey);
    assert.match(raw.header, /101/);
    assert.ok(raw.header.indexOf('s3pPLMBiTxaQ9kYGzzhZRbK+xOo=') >= 0);
    const pad = 'y'.repeat(180);
    const big = Buffer.from(JSON.stringify({
      type: 'create_room', name: '原始', skin: 'yellow', levelId: 'asylum', mode: 'coop', seed: 11, books: ['4a'], pad: pad,
    }));
    const frag = Buffer.from(JSON.stringify({
      type: 'update_profile', name: '片', ready: true,
    }));
    const part1 = frag.subarray(0, 5);
    const part2 = frag.subarray(5);
    const two = Buffer.concat([
      maskEncode(0x1, big, true, 16),
      maskEncode(0x9, Buffer.from('hi'), true, 7),
    ]);
    raw.sock.write(two);
    const created = await raw.take((f) => f.opcode === 0x1 && f.payload.toString('utf8').indexOf('room_joined') >= 0);
    const createdMsg = JSON.parse(created.payload.toString('utf8'));
    assert.equal(createdMsg.room.players[0].name, '原始');
    const pong = await raw.take((f) => f.opcode === 0xA);
    assert.equal(pong.payload.toString('utf8'), 'hi');
    const splitFrame = maskEncode(0x1, Buffer.from(JSON.stringify({ type: 'status', status: 'idle', text: '半包' })), true, 7);
    raw.sock.write(splitFrame.subarray(0, 1));
    await delay(40);
    raw.sock.write(splitFrame.subarray(1));
    const statusFrame = await raw.take((f) => f.opcode === 0x1 && f.payload.toString('utf8').indexOf('player_status') >= 0);
    assert.ok(statusFrame.payload.toString('utf8').indexOf('半包') >= 0);
    raw.sock.write(Buffer.concat([
      maskEncode(0x1, part1, false, 7),
      maskEncode(0x0, part2, true, 7),
    ]));
    const fragMsgFrame = await raw.take((f) => f.opcode === 0x1 && f.payload.toString('utf8').indexOf('room_state') >= 0);
    const fragMsg = JSON.parse(fragMsgFrame.payload.toString('utf8'));
    assert.equal(fragMsg.room.players[0].name, '片');
    const tiny = Buffer.from(JSON.stringify({ type: 'emote', text: '六十四', icon: 'ok' }));
    raw.sock.write(maskEncode(0x1, tiny, true, 64));
    const emoteFrame = await raw.take((f) => f.opcode === 0x1 && f.payload.toString('utf8').indexOf('player_emote') >= 0);
    assert.ok(emoteFrame.payload.toString('utf8').indexOf('六十四') >= 0);
    pass('原始帧：RFC 握手、单包多帧、半包、分片、16/64 位长度、ping/pong');

    const bomb = net.connect(port, '127.0.0.1');
    bomb.on('error', () => {});
    const bombKey = crypto.randomBytes(16).toString('base64');
    const handshake = await new Promise((resolve, reject) => {
      const chunks = [];
      const t = setTimeout(() => reject(new Error('超大帧握手超时')), 2000);
      bomb.on('data', (c) => {
        chunks.push(c);
        if (Buffer.concat(chunks).includes('\r\n\r\n')) {
          clearTimeout(t);
          resolve(Buffer.concat(chunks).toString('utf8'));
        }
      });
      bomb.on('connect', () => {
        bomb.write(
          'GET /ws HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
          'Sec-WebSocket-Key: ' + bombKey + '\r\nSec-WebSocket-Version: 13\r\n\r\n'
        );
      });
    });
    assert.match(handshake, /101/);
    const huge = Buffer.alloc(14);
    huge[0] = 0x81;
    huge[1] = 0x80 | 127;
    huge.writeUInt32BE(0, 2);
    huge.writeUInt32BE(2 * 1024 * 1024, 6);
    crypto.randomBytes(4).copy(huge, 10);
    const closed = new Promise((resolve) => {
      bomb.once('close', () => resolve(true));
    });
    bomb.write(huge);
    const didClose = await Promise.race([
      closed,
      delay(1000).then(() => false),
    ]);
    assert.equal(didClose, true);
    const still = await fetch(base + '/api/health');
    assert.equal(still.status, 200);
    try { bomb.destroy(); } catch (e) { /* 忽略 */ }
    try { raw.sock.destroy(); } catch (e) { /* 忽略 */ }
    pass('超过 1MB 的帧被拒绝且进程仍提供 /api/health');

    /* ---------- 新增商业级联机协议测试 ---------- */

    /* 1. clockwork 关卡与 mutator 同步 */
    const M1 = await track('/ws');
    M1.send({
      type: 'create_room',
      name: '钟楼侦探',
      skin: 'yellow',
      levelId: 'clockwork',
      mutator: 'treasure',
      mode: 'coop',
      seed: 2026,
      books: ['4a'],
      bossNeed: 18,
    });
    const m1j = await M1.waitFor((m) => m.type === 'room_joined');
    assert.equal(m1j.room.config.levelId, 'clockwork');
    assert.equal(m1j.room.config.mutator, 'treasure');
    assert.equal(m1j.room.world.bossPhase, 1);
    assert.deepEqual(m1j.room.world.takenPowerups, []);

    const M2 = await track('/ws');
    M2.send({ type: 'join_room', code: m1j.room.code, name: '暗影搭档', skin: 'teal' });
    const m2j = await M2.waitFor((m) => m.type === 'room_joined');
    await M1.waitFor((m) => m.type === 'room_state' && m.notice === '暗影搭档 加入了房间');
    assert.equal(m2j.room.config.levelId, 'clockwork');
    assert.equal(m2j.room.config.mutator, 'treasure');

    /* 非法 mutator 被忽略，合法 mutator（stealth / blitz / standard）正确同步 */
    M1.send({ type: 'update_room', mutator: 'invalid_mutator' });
    M1.send({ type: 'update_room', mutator: 'stealth' });
    const mutStealth = await M2.waitFor((m) => m.type === 'room_state' && m.room.config.mutator === 'stealth');
    await M1.waitFor((m) => m.type === 'room_state' && m.room.config.mutator === 'stealth');
    assert.equal(mutStealth.room.config.mutator, 'stealth');
    assert.equal(mutStealth.room.config.levelId, 'clockwork');

    M1.send({ type: 'update_room', mutator: 'blitz', levelId: 'clockwork' });
    await M2.waitFor((m) => m.type === 'room_state' && m.room.config.mutator === 'blitz');
    await M1.waitFor((m) => m.type === 'room_state' && m.room.config.mutator === 'blitz');

    /* 默认 mutator 为 standard */
    const DefM = await track('/ws');
    DefM.send({ type: 'create_room', name: '默认图', skin: 'pink', levelId: 'clockwork', mutator: 'bogus' });
    const defj = await DefM.waitFor((m) => m.type === 'room_joined');
    assert.equal(defj.room.config.levelId, 'clockwork');
    assert.equal(defj.room.config.mutator, 'standard');
    pass('clockwork 关卡与 mutator（standard/treasure/stealth/blitz）创建及更新同步');

    /* 启动对局 */
    M1.send({ type: 'start_game', bossNeed: 14 });
    const m1Start = await M1.waitFor((m) => m.type === 'game_start');
    const m2Start = await M2.waitFor((m) => m.type === 'game_start');
    assert.equal(m1Start.room.config.levelId, 'clockwork');
    assert.equal(m1Start.room.config.mutator, 'blitz');
    assert.equal(m1Start.room.world.bossHp, 8);
    assert.equal(m1Start.room.world.bossMaxHp, 8);
    assert.equal(m1Start.room.world.bossPhase, 1);
    assert.deepEqual(m1Start.room.world.takenPowerups, []);
    assert.equal(m2Start.room.players[0].maxCombo, 0);

    /* 2. 战术标记信标 player_ping */
    const longPingText = '这里有隐藏宝箱和传送门快来帮忙开启啊超过三十二字会被截断哦哦哦';
    M1.send({ type: 'ping', x: 14.25, y: 9.75, zone: 3, icon: '📍', text: longPingText });
    const ping1 = await M1.waitFor((m) => m.type === 'player_ping');
    const ping2 = await M2.waitFor((m) => m.type === 'player_ping');
    assert.equal(ping1.id, m1j.selfId);
    assert.equal(ping1.name, '钟楼侦探');
    assert.equal(ping1.skin, 'yellow');
    assert.equal(ping1.x, 14.25);
    assert.equal(ping1.y, 9.75);
    assert.equal(ping1.zone, 3);
    assert.equal(ping1.icon, '📍');
    assert.equal(ping1.text, longPingText.slice(0, 32));
    assert.equal(typeof ping1.ts, 'number');
    assert.ok(ping1.ts > 0);
    assert.deepEqual(ping2, ping1);
    pass('tactical ping 广播 player_ping（含皮肤/坐标/区域/时间戳/截断）给全房间');

    /* 3. 合作模式鼓劲 cheer（0 提示卡也作为免费士气加油广播，不凭空增减提示卡） */
    M1.send({ type: 'cheer', toId: m2j.selfId, giftHint: true });
    const chCoop1 = await M1.waitFor((m) => m.type === 'player_cheer');
    const chCoop2 = await M2.waitFor((m) => m.type === 'player_cheer');
    assert.equal(chCoop1.fromId, m1j.selfId);
    assert.equal(chCoop1.fromName, '钟楼侦探');
    assert.equal(chCoop1.toId, m2j.selfId);
    assert.equal(chCoop1.toName, '暗影搭档');
    assert.equal(chCoop1.giftHint, false);
    assert.equal(chCoop2.fromId, m1j.selfId);
    assert.equal(chCoop2.giftHint, false);

    /* 自己给自己加油或无效目标应忽略 */
    M1.send({ type: 'cheer', toId: m1j.selfId, giftHint: false });
    M1.send({ type: 'cheer', toId: 'p_00000000', giftHint: false });
    M1.send({ type: 'emote', text: 'cheer-barrier', icon: 'ok' });
    await M2.waitFor((m) => m.type === 'player_emote' && m.text === 'cheer-barrier');
    await M1.waitFor((m) => m.type === 'player_emote' && m.text === 'cheer-barrier');
    assert.equal(M2.queue.some((m) => m.type === 'player_cheer'), false);
    pass('合作模式 cheer 始终作为免费鼓劲广播且过滤自身/无效目标');

    /* 4. 道具拾取幂等同步 powerup + 迟到加入者同步 takenPowerups */
    M1.send({ type: 'complete_entity', entityId: 'powerup_12_8', kind: 'powerup', power: 'shield' });
    const pw1 = await M1.waitFor((m) => m.type === 'world_event' && m.kind === 'powerup');
    const pw2 = await M2.waitFor((m) => m.type === 'world_event' && m.kind === 'powerup');
    assert.equal(pw1.entityId, 'powerup_12_8');
    assert.equal(pw1.byId, m1j.selfId);
    assert.equal(pw1.power, 'shield');
    assert.deepEqual(pw1.takenPowerups, ['powerup_12_8']);
    assert.deepEqual(pw2.takenPowerups, ['powerup_12_8']);

    /* 重复拾取同一道具（队友和本人）不重复广播，try_lock 返回 already_done */
    M2.send({ type: 'complete_entity', entityId: 'powerup_12_8', kind: 'powerup' });
    M1.send({ type: 'complete_entity', entityId: 'powerup_12_8', kind: 'powerup' });
    M2.send({ type: 'try_lock', entityId: 'powerup_12_8', kind: 'powerup', reqId: 'pw_lock' });
    const pwLock = await M2.waitFor((m) => m.type === 'lock_result' && m.reqId === 'pw_lock');
    assert.equal(pwLock.ok, false);
    assert.equal(pwLock.reason, 'already_done');
    await delay(50);
    assert.equal(M1.queue.filter((m) => m.type === 'world_event' && m.entityId === 'powerup_12_8').length, 0);
    assert.equal(M2.queue.filter((m) => m.type === 'world_event' && m.entityId === 'powerup_12_8').length, 0);
    pass('powerup 拾取广播 takenPowerups 且严格幂等防重复发放');

    /* 5. maxCombo 记录与 answer_stat 同步 */
    M1.send({ type: 'answer_stat', ok: true, combo: 3 });
    const st1 = await M1.waitFor((m) => m.type === 'stats_update');
    await M2.waitFor((m) => m.type === 'stats_update');
    assert.equal(st1.players.find((p) => p.id === m1j.selfId).maxCombo, 3);

    M1.send({ type: 'answer_stat', ok: true, combo: 7 });
    const st2 = await M1.waitFor((m) => m.type === 'stats_update');
    await M2.waitFor((m) => m.type === 'stats_update');
    assert.equal(st2.players.find((p) => p.id === m1j.selfId).maxCombo, 7);

    /* 答错或后续更低连击不能覆盖已达成的最高连击 */
    M1.send({ type: 'answer_stat', ok: false, combo: 0 });
    const st3 = await M1.waitFor((m) => m.type === 'stats_update');
    await M2.waitFor((m) => m.type === 'stats_update');
    assert.equal(st3.players.find((p) => p.id === m1j.selfId).maxCombo, 7);

    M1.send({ type: 'answer_stat', ok: true, combo: 2 });
    const st4 = await M1.waitFor((m) => m.type === 'stats_update');
    await M2.waitFor((m) => m.type === 'stats_update');
    assert.equal(st4.players.find((p) => p.id === m1j.selfId).maxCombo, 7);

    M2.send({ type: 'answer_stat', ok: true, combo: 4 });
    const st5 = await M2.waitFor((m) => m.type === 'stats_update');
    await M1.waitFor((m) => m.type === 'stats_update');
    assert.equal(st5.players.find((p) => p.id === m2j.selfId).maxCombo, 4);
    pass('answer_stat 更新 maxCombo 并同步到 summaryStats（单调取最大值）');

    /* 6. Boss 连击暴击（damage=2）、服务端伤害钳制（>2 钳制为 2，<1 钳制为 1）与 Phase 2 转换 */
    /* 当前 2 人房间 bossMaxHp = 8，Math.ceil(8 / 2) = 4 */
    M1.send({ type: 'try_lock', entityId: 'boss', kind: 'boss', reqId: 'mb1' });
    const mbLock = await M1.waitFor((m) => m.type === 'lock_result' && m.reqId === 'mb1');
    assert.equal(mbLock.ok, true);
    assert.equal(mbLock.bossHp, 8);
    assert.equal(mbLock.bossPhase, 1);

    /* Hit 1: 暴击 damage=2 -> 8 -> 6, phase 1, phaseChanged=false */
    M1.send({ type: 'boss_hit', entityId: 'boss', damage: 2, crit: true, combo: 3 });
    const bh1 = await M1.waitFor((m) => m.type === 'boss_update' && m.bossHp === 6);
    await M2.waitFor((m) => m.type === 'boss_update' && m.bossHp === 6);
    assert.equal(bh1.damage, 2);
    assert.equal(bh1.crit, true);
    assert.equal(bh1.bossPhase, 1);
    assert.equal(bh1.phaseChanged, false);
    assert.equal(bh1.defeated, false);

    /* Hit 2: 客户端恶意传 damage=99 -> 服务端严格钳制为 2 -> 6 -> 4, 触发 Phase 2! */
    M2.send({ type: 'boss_hit', entityId: 'boss', damage: 99, crit: true, combo: 6 });
    const bh2 = await M1.waitFor((m) => m.type === 'boss_update' && m.bossHp === 4);
    const bh2b = await M2.waitFor((m) => m.type === 'boss_update' && m.bossHp === 4);
    assert.equal(bh2.damage, 2);
    assert.equal(bh2.crit, true);
    assert.equal(bh2.bossPhase, 2);
    assert.equal(bh2.phaseChanged, true);
    assert.equal(bh2b.bossPhase, 2);
    assert.equal(bh2b.phaseChanged, true);
    /* combo=6 同步刷新 M2 的 maxCombo */
    assert.equal(bh2.players.find((p) => p.id === m2j.selfId).maxCombo, 6);

    /* 验证中途加入者同步到 bossPhase=2 和 takenPowerups */
    const M3 = await track('/ws');
    M3.send({ type: 'join_room', code: m1j.room.code, name: '援军', skin: 'purple' });
    const m3j = await M3.waitFor((m) => m.type === 'room_joined');
    assert.equal(m3j.room.world.bossPhase, 2);
    assert.deepEqual(m3j.room.world.takenPowerups, ['powerup_12_8']);
    assert.equal(m3j.room.config.mutator, 'blitz');

    /* Hit 3: damage=0 钳制为 1 -> 4 -> 3, 已在 Phase 2 故 phaseChanged=false */
    M1.send({ type: 'boss_hit', entityId: 'boss', damage: 0, crit: false });
    const bh3 = await M1.waitFor((m) => m.type === 'boss_update' && m.bossHp === 3);
    assert.equal(bh3.damage, 1);
    assert.equal(bh3.crit, false);
    assert.equal(bh3.bossPhase, 2);
    assert.equal(bh3.phaseChanged, false);

    /* Hit 4: damage=5 钳制为 2 -> 3 -> 1 */
    M1.send({ type: 'boss_hit', entityId: 'boss', damage: 5, crit: false });
    const bh4 = await M1.waitFor((m) => m.type === 'boss_update' && m.bossHp === 1);
    assert.equal(bh4.damage, 2);
    assert.equal(bh4.bossPhase, 2);
    assert.equal(bh4.phaseChanged, false);

    /* Hit 5: 暴击终结 1 -> 0 */
    M2.send({ type: 'boss_hit', entityId: 'boss', damage: 2, crit: true, combo: 5 });
    const bh5 = await M1.waitFor((m) => m.type === 'boss_update' && m.bossHp === 0);
    assert.equal(bh5.damage, 2);
    assert.equal(bh5.crit, true);
    assert.equal(bh5.bossPhase, 2);
    assert.equal(bh5.phaseChanged, false);
    assert.equal(bh5.defeated, true);
    assert.equal(bh5.exitOpen, true);
    pass('Boss 暴击伤害=2、伤害钳制(>2→2, <1→1) 与 Phase 2 阶段转换精确触发一次');

    /* 7. game_win 排行榜包含 maxCombo */
    M1.send({ type: 'trigger_exit' });
    const mWin1 = await M1.waitFor((m) => m.type === 'game_win');
    const mWin2 = await M2.waitFor((m) => m.type === 'game_win');
    const rowM1 = mWin1.leaderboard.find((r) => r.id === m1j.selfId);
    const rowM2 = mWin1.leaderboard.find((r) => r.id === m2j.selfId);
    assert.equal(rowM1.maxCombo, 7);
    assert.equal(rowM2.maxCombo, 6);
    assert.deepEqual(mWin1.leaderboard, mWin2.leaderboard);
    pass('game_win 排行榜包含准确的 maxCombo');

    /* 返回大厅再开一局，验证 bossPhase / takenPowerups / maxCombo 重置 */
    M1.send({ type: 'return_lobby' });
    await M1.waitFor((m) => m.type === 'room_state' && m.room.phase === 'lobby');
    M1.send({ type: 'start_game' });
    const reStart = await M1.waitFor((m) => m.type === 'game_start');
    assert.equal(reStart.room.world.bossPhase, 1);
    assert.deepEqual(reStart.room.world.takenPowerups, []);
    assert.equal(reStart.room.players.find((p) => p.id === m1j.selfId).maxCombo, 0);
    pass('重新开局正确重置 bossPhase、takenPowerups 与 maxCombo');

    /* 8. 对战模式 cheer 赠送提示卡转移测试 */
    const VA = await track('/ws');
    VA.send({ type: 'create_room', name: '对战甲', skin: 'yellow', levelId: 'clockwork', mode: 'versus', mutator: 'standard' });
    const vaj = await VA.waitFor((m) => m.type === 'room_joined');
    const VB = await track('/ws');
    VB.send({ type: 'join_room', code: vaj.room.code, name: '对战乙', skin: 'teal' });
    const vbj = await VB.waitFor((m) => m.type === 'room_joined');
    await VA.waitFor((m) => m.type === 'room_state' && m.room.players.length === 2);
    VA.send({ type: 'start_game' });
    await VA.waitFor((m) => m.type === 'game_start');
    await VB.waitFor((m) => m.type === 'game_start');

    /* VA 开宝箱获得 1 张提示卡 */
    VA.send({ type: 'complete_entity', entityId: 'v-chest-1', kind: 'chest' });
    await VA.waitFor((m) => m.type === 'world_event' && m.entityId === 'v-chest-1');
    await VB.waitFor((m) => m.type === 'world_event' && m.entityId === 'v-chest-1');

    /* VA 赠送 1 张提示卡给 VB */
    VA.send({ type: 'cheer', toId: vbj.selfId, giftHint: true });
    const giftA = await VA.waitFor((m) => m.type === 'player_cheer');
    const giftB = await VB.waitFor((m) => m.type === 'player_cheer');
    assert.equal(giftA.fromId, vaj.selfId);
    assert.equal(giftA.toId, vbj.selfId);
    assert.equal(giftA.giftHint, true);
    assert.equal(giftA.fromHints, 0);
    assert.equal(giftA.toHints, 1);
    assert.equal(giftB.giftHint, true);
    assert.equal(giftB.players.find((p) => p.id === vaj.selfId).hints, 0);
    assert.equal(giftB.players.find((p) => p.id === vbj.selfId).hints, 1);

    /* VA 已经没有提示卡，再用 use_hint 应失败；再次 giftHint 应降级为 giftHint: false 且不变负数 */
    VA.send({ type: 'use_hint', reqId: 'va_h0' });
    const vaNo = await VA.waitFor((m) => m.type === 'hint_result' && m.reqId === 'va_h0');
    assert.equal(vaNo.ok, false);
    assert.equal(vaNo.hints, 0);

    VA.send({ type: 'cheer', toId: vbj.selfId, giftHint: true });
    const noGift = await VB.waitFor((m) => m.type === 'player_cheer');
    assert.equal(noGift.giftHint, false);
    assert.equal(noGift.fromHints, 0);
    assert.equal(noGift.toHints, 1);

    /* VB 可以使用收到的提示卡 */
    VB.send({ type: 'use_hint', reqId: 'vb_h1' });
    const vbOk = await VB.waitFor((m) => m.type === 'hint_result' && m.reqId === 'vb_h1');
    assert.equal(vbOk.ok, true);
    assert.equal(vbOk.hints, 0);
    pass('对战模式 cheer 提示卡转移、余额校验与降级鼓劲');

    /* 9. 验证 js/net.js 客户端适配器新增方法发送的协议载荷 */
    const fs = require('fs');
    const pathMod = require('path');
    const vm = require('vm');
    const netSrc = fs.readFileSync(pathMod.join(__dirname, '..', 'js', 'net.js'), 'utf8');
    const sentPayloads = [];
    const fakeWs = {
      readyState: 1,
      send: function (txt) { sentPayloads.push(JSON.parse(txt)); },
      close: function () {},
    };
    const sandbox = {
      window: { location: { protocol: 'http:', host: '127.0.0.1:' + port, pathname: '/' } },
      localStorage: { getItem: () => null, setItem: () => {} },
      performance: { now: () => Date.now() },
      console: console,
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      WebSocket: function () {
        setTimeout(() => { if (fakeWs.onopen) fakeWs.onopen(); }, 0);
        return fakeWs;
      },
    };
    vm.runInNewContext(netSrc, sandbox);
    const Net = sandbox.window.EG.Net;
    await Net.connect('ws://127.0.0.1:' + port + '/ws');
    Net.createRoom({ name: '测', skin: 'yellow', levelId: 'clockwork', mutator: 'stealth', mode: 'coop', seed: 99, books: ['4a'], bossNeed: 16 });
    Net.updateRoom({ mutator: 'blitz' });
    Net.sendPing(10.556, 20.123, 4, '📍', '集合');
    Net.sendCheer('p_deadbeef', true);
    Net.sendBossHit('boss', { damage: 2, crit: true, combo: 6 });
    Net.sendBossHit('boss');
    Net.sendAnswerStat(true, 5);
    Net.sendAnswerStat(false);
    Net.completeEntity({ entityId: 'powerup_5_6', kind: 'powerup', power: 'boots' });
    assert.equal(sentPayloads[0].type, 'create_room');
    assert.equal(sentPayloads[0].levelId, 'clockwork');
    assert.equal(sentPayloads[0].mutator, 'stealth');
    assert.deepEqual(sentPayloads[1], { type: 'update_room', mutator: 'blitz' });
    assert.deepEqual(sentPayloads[2], { type: 'ping', zone: 4, icon: '📍', text: '集合', x: 10.56, y: 20.12 });
    assert.deepEqual(sentPayloads[3], { type: 'cheer', toId: 'p_deadbeef', giftHint: true });
    assert.deepEqual(sentPayloads[4], { type: 'boss_hit', entityId: 'boss', damage: 2, crit: true, combo: 6 });
    assert.deepEqual(sentPayloads[5], { type: 'boss_hit', entityId: 'boss' });
    assert.deepEqual(sentPayloads[6], { type: 'answer_stat', ok: true, combo: 5 });
    assert.deepEqual(sentPayloads[7], { type: 'answer_stat', ok: false });
    assert.equal(sentPayloads[8].type, 'complete_entity');
    assert.equal(sentPayloads[8].kind, 'powerup');
    assert.equal(sentPayloads[8].entityId, 'powerup_5_6');
    assert.equal(sentPayloads[8].power, 'boots');
    Net.disconnect(true);
    pass('js/net.js 新增适配器方法（ping/cheer/boss_hit/answer_stat/mutator/powerup）载荷校验');

    /* ---------- Wave 1：落点、状态清理、门槛、房主控制与重连 ---------- */

    /* 10. 迟到玩家按 world.spawns[slot] 落点，hasMoved 随 move 翻转 */
    const S1 = await track('/ws');
    S1.send({ type: 'create_room', name: '落点房主', skin: 'yellow', levelId: 'manor', mode: 'coop', seed: 5, books: ['4a'], bossNeed: 3 });
    const s1j = await S1.waitFor((m) => m.type === 'room_joined');
    assert.match(s1j.reconnectToken, /^[0-9a-f]{24}$/);
    assert.equal(typeof s1j.serverNow, 'number');
    assert.equal(s1j.room.players[0].hasMoved, false);
    assert.equal(s1j.room.players[0].offline, false);

    S1.send({
      type: 'start_game',
      bossNeed: 3,
      spawns: [{ x: 2.5, y: 3.5 }, { x: 11.25, y: 7.75 }],
    });
    const s1Start = await S1.waitFor((m) => m.type === 'game_start');
    assert.equal(typeof s1Start.serverNow, 'number');
    assert.equal(s1Start.room.players[0].x, 2.5);
    assert.equal(s1Start.room.players[0].y, 3.5);

    const S2 = await track('/ws');
    S2.send({ type: 'join_room', code: s1j.room.code, name: '迟到蛋', skin: 'teal' });
    const s2j = await S2.waitFor((m) => m.type === 'room_joined');
    const lateP = s2j.room.players.find((p) => p.id === s2j.selfId);
    assert.equal(lateP.slot, 1);
    assert.equal(lateP.x, 11.25);
    assert.equal(lateP.y, 7.75);
    assert.equal(lateP.hasMoved, false);
    assert.notEqual(lateP.x, 5.5);
    assert.notEqual(lateP.y, 24.5);

    S2.send({ type: 'move', x: 20, y: 21, moving: true });
    const lateMove = await S1.waitFor((m) => m.type === 'player_move' && m.id === s2j.selfId);
    assert.equal(lateMove.x, 20);
    S2.send({ type: 'update_profile', ready: true });
    const movedState = await S1.waitFor((m) => m.type === 'room_state'
      && m.room.players.some((p) => p.id === s2j.selfId && p.hasMoved === true));
    assert.equal(movedState.room.players.find((p) => p.id === s1j.selfId).hasMoved, false);
    assert.equal(JSON.stringify(movedState.room).indexOf(s2j.reconnectToken), -1);
    pass('迟到玩家按 world.spawns[slot] 落点且 hasMoved 随 move 翻转，重连令牌不外泄');

    /* 11. Boss 被击败后广播 player_status 清掉「激战怪盗」状态标签 */
    S1.send({ type: 'try_lock', entityId: 'boss', kind: 'boss', reqId: 'sb1' });
    assert.equal((await S1.waitFor((m) => m.type === 'lock_result' && m.reqId === 'sb1')).ok, true);
    S2.send({ type: 'try_lock', entityId: 'boss', kind: 'boss', reqId: 'sb2' });
    assert.equal((await S2.waitFor((m) => m.type === 'lock_result' && m.reqId === 'sb2')).ok, true);
    await S1.waitFor((m) => m.type === 'player_status' && m.playerId === s2j.selfId && m.status === 'boss');
    S2.send({ type: 'answer_stat', ok: true, combo: 5 });
    await S1.waitFor((m) => m.type === 'stats_update');

    let sHp = s2j.room.world.bossHp;
    let sLast = null;
    while (sHp > 0) {
      S1.send({ type: 'boss_hit', entityId: 'boss', damage: 2, crit: true });
      const expectHp = Math.max(0, sHp - 2);
      sLast = await S2.waitFor((m) => m.type === 'boss_update' && m.bossHp === expectHp);
      sHp = expectHp;
    }
    assert.equal(sLast.defeated, true);
    const clearA = await S1.waitFor((m) => m.type === 'player_status'
      && m.playerId === s1j.selfId && m.status === 'idle' && m.statusText === '');
    const clearB = await S2.waitFor((m) => m.type === 'player_status'
      && m.playerId === s2j.selfId && m.status === 'idle' && m.statusText === '');
    assert.equal(clearA.id, s1j.selfId);
    assert.equal(clearA.text, '');
    assert.equal(clearB.id, s2j.selfId);
    pass('击败 Boss 后向全房间广播 player_status(idle) 清除残留的激战标签');

    /* 12. minion_alert 中继与 move 携带 buffs 光环 */
    S1.send({ type: 'minion_alert', entityId: 'minion-3', state: 'spotted', x: 4.5, y: 6.5 });
    const alert = await S2.waitFor((m) => m.type === 'peer_minion_alert');
    assert.equal(alert.playerId, s1j.selfId);
    assert.equal(alert.name, '落点房主');
    assert.equal(alert.skin, 'yellow');
    assert.equal(alert.entityId, 'minion-3');
    assert.equal(alert.state, 'spotted');
    assert.equal(alert.x, 4.5);
    assert.equal(alert.y, 6.5);
    assert.equal(typeof alert.ts, 'number');
    assert.equal(S1.queue.some((m) => m.type === 'peer_minion_alert'), false);
    S1.send({ type: 'minion_alert', entityId: 'minion-3', state: 'bogus' });
    S1.send({ type: 'emote', text: 'alert-barrier', icon: 'ok' });
    await S2.waitFor((m) => m.type === 'player_emote' && m.text === 'alert-barrier');
    await S1.waitFor((m) => m.type === 'player_emote' && m.text === 'alert-barrier');
    assert.equal(S2.queue.some((m) => m.type === 'peer_minion_alert'), false);

    S1.send({
      type: 'move', x: 1, y: 2, moving: true, walk: 0.5, zone: 0,
      buffs: { shield: 5, fever: 1, boots: 0, flare: true, dash: 'yes' },
    });
    const buffMove = await S2.waitFor((m) => m.type === 'player_move' && m.buffs);
    assert.deepEqual(buffMove.buffs, { shield: 2, fever: true, boots: false, flare: true, dash: true });
    S1.send({ type: 'move', x: 3, y: 4 });
    const plainMove = await S2.waitFor((m) => m.type === 'player_move' && m.x === 3);
    assert.equal('buffs' in plainMove, false);
    pass('minion_alert 只中继合法状态给队友，move 仅在携带 buffs 时透传净化后的光环');

    /* 13. 终局宝石门 gate '8' 门槛不能被客户端下调 */
    S1.send({ type: 'complete_entity', entityId: 'gate-8', kind: 'gate', gateId: '8', gateNeed: 0 });
    const gateDenied = await S1.waitFor((m) => m.type === 'error' && m.code === 'not_enough_gems');
    assert.ok(gateDenied.message);
    for (const gid of ['s-gem-1', 's-gem-2', 's-gem-3']) {
      S1.send({ type: 'complete_entity', entityId: gid, kind: 'gem' });
      await S2.waitFor((m) => m.type === 'world_event' && m.entityId === gid);
    }
    S1.send({ type: 'complete_entity', entityId: 'gate-8', kind: 'gate', gateId: '8', gateNeed: 0 });
    const gateOk = await S1.waitFor((m) => m.type === 'world_event' && m.kind === 'gate');
    assert.deepEqual(gateOk.gates, ['8']);
    pass('gate 8 门槛以服务端 bossNeed 为准，客户端下调 gateNeed 无效');

    /* 14. 合作模式 cheer 带 morale 士气标记，且不凭空赠送提示卡 */
    S1.send({ type: 'cheer', toId: s2j.selfId, giftHint: true });
    const morale = await S2.waitFor((m) => m.type === 'player_cheer');
    assert.equal(morale.fromId, s1j.selfId);
    assert.equal(morale.toId, s2j.selfId);
    assert.equal(morale.morale, true);
    assert.equal(morale.giftHint, false);
    pass('合作模式 cheer 广播 morale: true 且 giftHint 保持 false');

    /* 15. trigger_exit 清理残留锁与状态、game_win 附带 awards、结算期拒绝加入 */
    S1.send({ type: 'try_lock', entityId: 'exit-lock', kind: 'gem', reqId: 'xl1' });
    assert.equal((await S1.waitFor((m) => m.type === 'lock_result' && m.reqId === 'xl1')).ok, true);
    await S2.waitFor((m) => m.type === 'entity_lock' && m.entityId === 'exit-lock');
    S1.send({ type: 'trigger_exit' });
    const sWin = await S1.waitFor((m) => m.type === 'game_win');
    await S2.waitFor((m) => m.type === 'entity_unlock' && m.entityId === 'exit-lock');
    assert.equal(sWin.leaderboard.length, 2);
    assert.ok(Array.isArray(sWin.awards));
    assert.ok(sWin.awards.every((a) => a.id && a.icon && a.title && a.playerId && a.name && typeof a.value === 'number'));
    const firstExit = sWin.awards.find((a) => a.id === 'first_exit');
    assert.equal(firstExit.playerId, s1j.selfId);
    assert.equal(firstExit.name, '落点房主');
    const slayer = sWin.awards.find((a) => a.id === 'boss_slayer');
    assert.equal(slayer.playerId, s1j.selfId);
    assert.ok(slayer.value > 0);
    const gemKing = sWin.awards.find((a) => a.id === 'gem_king');
    assert.equal(gemKing.icon, '💎');
    assert.equal(gemKing.title, '寻宝王');
    assert.equal(gemKing.playerId, s1j.selfId);
    assert.equal(gemKing.value, 3);
    const comboMaster = sWin.awards.find((a) => a.id === 'combo_master');
    assert.equal(comboMaster.icon, '🔥');
    assert.equal(comboMaster.playerId, s2j.selfId);
    assert.equal(comboMaster.value, 5);
    assert.equal(sWin.awards.some((a) => a.id === 'sharpshooter'), true);

    const F = await track('/ws');
    F.send({ type: 'join_room', code: s1j.room.code, name: '结算期加入', skin: 'pink' });
    const finErr = await F.waitFor((m) => m.type === 'error');
    assert.equal(finErr.code, 'game_finished');
    assert.equal(finErr.message, '这局冒险刚刚结束，等房主返回大厅再加入吧');

    S1.send({ type: 'return_lobby' });
    const lobbyAgain = await S2.waitFor((m) => m.type === 'room_state' && m.room.phase === 'lobby');
    assert.equal(Object.keys(lobbyAgain.room.world.locks).length, 0);
    assert.equal(lobbyAgain.room.players.every((p) => p.status === 'idle' && p.statusText === ''), true);
    pass('trigger_exit 清空锁与状态、game_win 附带 awards，结算期加入得到 game_finished');

    /* 16. 房主锁房：room_locked 拒绝加入，解锁后恢复 */
    S1.send({ type: 'update_room', locked: true });
    const lockedState = await S2.waitFor((m) => m.type === 'room_state' && m.room.config.locked === true);
    assert.equal(lockedState.room.config.locked, true);
    F.send({ type: 'join_room', code: s1j.room.code, name: '锁房测试', skin: 'pink' });
    const lockErr = await F.waitFor((m) => m.type === 'error');
    assert.equal(lockErr.code, 'room_locked');
    assert.equal(lockErr.message, '房主已锁定房间，暂不接受新成员加入');
    S1.send({ type: 'update_room', locked: false });
    await S2.waitFor((m) => m.type === 'room_state' && m.room.config.locked === false);
    F.send({ type: 'join_room', code: s1j.room.code, name: '解锁加入', skin: 'pink' });
    const fj = await F.waitFor((m) => m.type === 'room_joined');
    assert.equal(fj.room.players.length, 3);
    assert.equal(fj.room.config.locked, false);
    pass('房主锁定房间后新成员得到 room_locked，解锁后可正常加入');

    /* 17. 踢人与移交房主 */
    const K1 = await track('/ws');
    K1.send({ type: 'create_room', name: '一号', skin: 'yellow', mode: 'coop', books: ['4a'] });
    const k1j = await K1.waitFor((m) => m.type === 'room_joined');
    const K2 = await track('/ws');
    K2.send({ type: 'join_room', code: k1j.room.code, name: '二号', skin: 'teal' });
    const k2j = await K2.waitFor((m) => m.type === 'room_joined');
    const K3 = await track('/ws');
    K3.send({ type: 'join_room', code: k1j.room.code, name: '三号', skin: 'pink' });
    const k3j = await K3.waitFor((m) => m.type === 'room_joined');
    await K1.waitFor((m) => m.type === 'room_state' && m.room.players.length === 3);

    K2.send({ type: 'kick_player', targetId: k3j.selfId });
    K2.send({ type: 'emote', text: 'kick-barrier', icon: 'ok' });
    await K3.waitFor((m) => m.type === 'player_emote' && m.text === 'kick-barrier');
    await K1.waitFor((m) => m.type === 'player_emote' && m.text === 'kick-barrier');
    assert.equal(K3.queue.some((m) => m.type === 'kicked'), false);

    K1.send({ type: 'transfer_host', targetId: k2j.selfId });
    const handed = await K3.waitFor((m) => m.type === 'room_state' && m.notice === '房主已移交给 二号');
    assert.equal(handed.room.hostId, k2j.selfId);
    assert.equal(handed.room.players.find((p) => p.id === k2j.selfId).isHost, true);
    assert.equal(handed.room.players.find((p) => p.id === k1j.selfId).isHost, false);

    K2.send({ type: 'kick_player', targetId: k3j.selfId });
    const kicked = await K3.waitFor((m) => m.type === 'kicked');
    assert.equal(kicked.message, '你已被房主请出房间');
    const kickNotice = await K1.waitFor((m) => m.type === 'room_state' && m.notice === '三号 已被请出房间');
    assert.equal(kickNotice.room.players.some((p) => p.id === k3j.selfId), false);
    assert.equal(kickNotice.room.players.length, 2);
    pass('非房主不能踢人；transfer_host 移交后新房主可 kick_player');

    /* 18. ping_rtt 在房间外也可用 */
    const PR = await track('/ws');
    PR.send({ type: 'ping_rtt', t: 12345 });
    const pongRtt = await PR.waitFor((m) => m.type === 'pong_rtt');
    assert.equal(pongRtt.t, 12345);
    assert.equal(typeof pongRtt.serverNow, 'number');
    pass('ping_rtt 立即回 pong_rtt（房间外同样可用）');

    /* 19. 对战 use_hint 广播 stats_update */
    const VH = await track('/ws');
    VH.send({ type: 'create_room', name: '提示对战', skin: 'purple', mode: 'versus', books: ['4a'] });
    const vhj = await VH.waitFor((m) => m.type === 'room_joined');
    VH.send({ type: 'start_game' });
    await VH.waitFor((m) => m.type === 'game_start');
    VH.send({ type: 'complete_entity', entityId: 'vh-chest', kind: 'chest' });
    await VH.waitFor((m) => m.type === 'world_event' && m.entityId === 'vh-chest');
    VH.send({ type: 'use_hint', reqId: 'vh1' });
    const vhOk = await VH.waitFor((m) => m.type === 'hint_result' && m.reqId === 'vh1');
    assert.equal(vhOk.ok, true);
    assert.equal(vhOk.hints, 0);
    const vhStats = await VH.waitFor((m) => m.type === 'stats_update');
    assert.equal(vhStats.players.find((p) => p.id === vhj.selfId).hints, 0);
    pass('对战模式 use_hint 扣卡后广播 stats_update');

    /* 20. HEAD 请求不返回响应体 */
    const headApi = await fetch(base + '/api/health', { method: 'HEAD' });
    assert.equal(headApi.status, 200);
    assert.equal(await headApi.text(), '');
    const headStatic = await fetch(base + '/js/net.js', { method: 'HEAD' });
    assert.equal(headStatic.status, 200);
    assert.equal(await headStatic.text(), '');
    assert.ok(Number(headStatic.headers.get('content-length')) > 0);
    const headRoom = await fetch(base + '/api/room/' + s1j.room.code, { method: 'HEAD' });
    assert.equal(headRoom.status, 200);
    assert.equal(await headRoom.text(), '');
    pass('HEAD 请求只回响应头，不返回响应体');

    /* 21. 选择性重连宽限期（reconnectGraceMs=600） */
    server2 = createServer({ reconnectGraceMs: 600 });
    await new Promise((resolve, reject) => {
      server2.once('error', reject);
      server2.listen(0, '127.0.0.1', resolve);
    });
    port2 = server2.address().port;

    const R1 = await track2('/ws');
    R1.send({ type: 'create_room', name: '重连房主', skin: 'yellow', mode: 'coop', books: ['4a'], supportsReconnect: true });
    const r1j = await R1.waitFor((m) => m.type === 'room_joined');
    assert.match(r1j.reconnectToken, /^[0-9a-f]{24}$/);
    const R2 = await track2('/ws');
    R2.send({ type: 'join_room', code: r1j.room.code, name: '重连队友', skin: 'teal', supportsReconnect: true });
    const r2j = await R2.waitFor((m) => m.type === 'room_joined');
    await R1.waitFor((m) => m.type === 'room_state' && m.notice === '重连队友 加入了房间');
    R1.send({ type: 'start_game' });
    await R1.waitFor((m) => m.type === 'game_start');
    await R2.waitFor((m) => m.type === 'game_start');

    R2.send({ type: 'try_lock', entityId: 'rc-gem', kind: 'gem', reqId: 'rc1' });
    assert.equal((await R2.waitFor((m) => m.type === 'lock_result' && m.reqId === 'rc1')).ok, true);
    await R1.waitFor((m) => m.type === 'entity_lock' && m.entityId === 'rc-gem');
    R2.send({ type: 'answer_stat', ok: true, combo: 4 });
    await R1.waitFor((m) => m.type === 'stats_update');

    R2.close();
    const offMsg = await R1.waitFor((m) => m.type === 'player_connection' && m.playerId === r2j.selfId && m.offline === true);
    assert.equal(offMsg.name, '重连队友');
    assert.equal(offMsg.graceMs, 600);
    await R1.waitFor((m) => m.type === 'entity_unlock' && m.entityId === 'rc-gem');
    const offState = await R1.waitFor((m) => m.type === 'room_state'
      && m.room.players.some((p) => p.id === r2j.selfId && p.offline === true));
    assert.equal(Object.keys(offState.room.world.locks).length, 0);
    assert.equal(JSON.stringify(offState.room).indexOf(r2j.reconnectToken), -1);

    const R3 = await track2('/ws');
    R3.send({ type: 'reconnect_room', code: r1j.room.code, playerId: r2j.selfId, token: 'deadbeef' });
    const badToken = await R3.waitFor((m) => m.type === 'error');
    assert.equal(badToken.code, 'reconnect_failed');
    assert.equal(badToken.message, '重连已过期或房间已关闭');

    R3.send({ type: 'reconnect_room', code: r1j.room.code, playerId: r2j.selfId, token: r2j.reconnectToken });
    const reJoined = await R3.waitFor((m) => m.type === 'room_joined');
    assert.equal(reJoined.selfId, r2j.selfId);
    assert.equal(reJoined.reconnected, true);
    assert.equal(reJoined.reconnectToken, r2j.reconnectToken);
    const backMe = reJoined.room.players.find((p) => p.id === r2j.selfId);
    assert.equal(backMe.offline, false);
    assert.equal(backMe.slot, 1);
    assert.equal(backMe.right, 1);
    assert.equal(backMe.maxCombo, 4);
    await R1.waitFor((m) => m.type === 'player_connection' && m.playerId === r2j.selfId && m.offline === false);
    R3.send({ type: 'emote', text: 'reconnected-ok', icon: 'ok' });
    await R1.waitFor((m) => m.type === 'player_emote' && m.text === 'reconnected-ok');

    /* 同一条仍在线的连接再次携带令牌重连，不能把玩家从房间里摘掉 */
    R3.send({ type: 'reconnect_room', code: r1j.room.code, playerId: r2j.selfId, token: r2j.reconnectToken });
    const sameSock = await R3.waitFor((m) => m.type === 'room_joined' && m.reconnected === true);
    const sameMe = sameSock.room.players.find((p) => p.id === r2j.selfId);
    assert.ok(sameMe, '同一连接重连后玩家必须仍在房间里');
    assert.equal(sameMe.offline, false);
    assert.equal(sameMe.slot, 1);
    assert.equal(sameMe.right, 1);
    assert.equal(sameSock.room.players.length, 2);
    R3.send({ type: 'emote', text: 'same-sock', icon: 'ok' });
    await R1.waitFor((m) => m.type === 'player_emote' && m.text === 'same-sock');
    pass('支持重连的客户端掉线进入宽限期：标记 offline、释放锁，凭令牌恢复玩家与战绩');

    R1.close();
    await R3.waitFor((m) => m.type === 'player_connection' && m.playerId === r1j.selfId && m.offline === true);
    const expired = await R3.waitFor((m) => m.type === 'room_state'
      && !m.room.players.some((p) => p.id === r1j.selfId), 3000);
    assert.equal(expired.room.hostId, r2j.selfId);
    assert.match(expired.notice, /离开了房间/);

    const L1 = await track2('/ws');
    L1.send({ type: 'create_room', name: '旧版房主', skin: 'yellow', mode: 'coop', books: ['4a'] });
    const l1j = await L1.waitFor((m) => m.type === 'room_joined');
    const L2 = await track2('/ws');
    L2.send({ type: 'join_room', code: l1j.room.code, name: '旧版队友', skin: 'teal' });
    const l2j = await L2.waitFor((m) => m.type === 'room_joined');
    L1.close();
    const legacy = await Promise.race([
      L2.waitFor((m) => m.type === 'room_state' && m.room.hostId === l2j.selfId),
      delay(400).then(() => null),
    ]);
    assert.ok(legacy, '未声明 supportsReconnect 的客户端必须立即离场，不能等宽限期');
    assert.equal(legacy.room.players.some((p) => p.id === l1j.selfId), false);
    pass('宽限期到期移除玩家并迁移房主；未声明 supportsReconnect 的旧客户端立即离场');

    /* 22. js/net.js 重连、RTT 与房主控制方法 */
    const sent2 = [];
    const sockets = [];
    function FakeSocket(url) {
      this.url = url;
      this.readyState = 1;
      this.sent = [];
      sockets.push(this);
    }
    FakeSocket.prototype.send = function (txt) {
      const parsed = JSON.parse(txt);
      this.sent.push(parsed);
      sent2.push(parsed);
    };
    FakeSocket.prototype.close = function () { this.readyState = 3; };

    const events2 = [];
    const sandbox2 = {
      window: { location: { protocol: 'http:', host: '127.0.0.1:1234', pathname: '/' } },
      localStorage: { getItem: () => null, setItem: () => {} },
      performance: { now: () => Date.now() },
      console: console,
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      setInterval: setInterval,
      clearInterval: clearInterval,
      WebSocket: function (url) {
        const s = new FakeSocket(url);
        setTimeout(() => { if (s.onopen) s.onopen(); }, 0);
        return s;
      },
    };
    vm.runInNewContext(netSrc, sandbox2);
    const N2 = sandbox2.window.EG.Net;
    N2.on((m) => events2.push(m));
    await N2.connect('ws://127.0.0.1:1234/ws');
    const mainSock = sockets[0];

    N2.createRoom({ name: '测', skin: 'yellow' });
    N2.joinRoom('abcd', { name: '测2', skin: 'teal' });
    N2.kickPlayer('p_1');
    N2.transferHost('p_2');
    N2.rematch({ bossNeed: 12, spawns: [{ x: 1, y: 2 }] });
    N2.sendMinionAlert('m-1', 'spotted', 3.456, 7.891);
    N2.sendMove({ x: 1.234, y: 2.345, flip: true, back: false, moving: true, walk: 1.25, mood: 'run', zone: 2, buffs: { shield: 1, fever: true } }, true);
    N2.sendMove({ x: 5, y: 6 }, true);
    const snap = sent2.slice();
    assert.equal(snap[0].type, 'create_room');
    assert.equal(snap[0].supportsReconnect, true);
    assert.equal(snap[1].type, 'join_room');
    assert.equal(snap[1].supportsReconnect, true);
    assert.equal(snap[1].code, 'ABCD');
    assert.deepEqual(snap[2], { type: 'kick_player', targetId: 'p_1' });
    assert.deepEqual(snap[3], { type: 'transfer_host', targetId: 'p_2' });
    assert.equal(snap[4].type, 'start_game');
    assert.equal(snap[4].bossNeed, 12);
    assert.deepEqual(snap[5], { type: 'minion_alert', entityId: 'm-1', state: 'spotted', x: 3.46, y: 7.89 });
    assert.equal(snap[6].type, 'move');
    assert.deepEqual(snap[6].buffs, { shield: 1, fever: true });
    assert.equal(snap[7].type, 'move');
    assert.equal('buffs' in snap[7], false);

    mainSock.onmessage({
      data: JSON.stringify({
        type: 'room_joined',
        selfId: 'p_me',
        room: { code: 'WXYZ', hostId: 'p_me', players: [{ id: 'p_me' }] },
        reconnectToken: 'tok123',
        serverNow: Date.now() + 500,
      }),
    });
    assert.equal(N2.selfId, 'p_me');
    assert.equal(N2.room.code, 'WXYZ');
    assert.equal(N2.reconnectToken, 'tok123');
    assert.ok(Math.abs(N2.serverOffsetMs - 500) < 300);
    assert.ok(Math.abs(N2.serverNow() - (Date.now() + N2.serverOffsetMs)) < 100);

    const t0 = Date.now();
    mainSock.onmessage({ data: JSON.stringify({ type: 'pong_rtt', t: t0 - 42, serverNow: t0 }) });
    assert.ok(N2.getPingMs() >= 42);
    assert.equal(events2.some((e) => e.type === '_rtt' && e.ms === N2.getPingMs()), true);

    mainSock.onclose();
    const rcEvent = events2.find((e) => e.type === '_reconnecting');
    assert.equal(rcEvent.attempt, 1);
    assert.equal(rcEvent.maxAttempts, 4);
    assert.equal(N2.reconnecting, true);
    assert.equal(events2.some((e) => e.type === '_disconnected'), false);
    await delay(1200);
    assert.equal(sockets.length, 2);
    const rcSock = sockets[1];
    assert.deepEqual(rcSock.sent[0], { type: 'reconnect_room', code: 'WXYZ', playerId: 'p_me', token: 'tok123' });
    rcSock.onmessage({
      data: JSON.stringify({
        type: 'room_joined',
        selfId: 'p_me',
        room: { code: 'WXYZ', hostId: 'p_me', players: [{ id: 'p_me' }] },
        reconnectToken: 'tok123',
        serverNow: Date.now(),
        reconnected: true,
      }),
    });
    assert.equal(N2.reconnecting, false);
    assert.equal(N2.connected, true);
    assert.equal(N2.room.code, 'WXYZ');
    assert.equal(events2.some((e) => e.type === '_reconnected' && e.room && e.room.code === 'WXYZ'), true);

    rcSock.onclose();
    await delay(1200);
    assert.equal(sockets.length, 3);
    sockets[2].onmessage({ data: JSON.stringify({ type: 'error', code: 'reconnect_failed', message: 'x' }) });
    const disc = events2.filter((e) => e.type === '_disconnected');
    assert.equal(disc.length, 1);
    assert.equal(disc[0].wasInRoom, true);
    assert.equal(N2.reconnecting, false);
    assert.equal(N2.room, null);

    await N2.connect('ws://127.0.0.1:1234/ws');
    const live = sockets[sockets.length - 1];
    live.onmessage({
      data: JSON.stringify({
        type: 'room_joined',
        selfId: 'p_me2',
        room: { code: 'ZZZZ', hostId: 'p_me2', players: [{ id: 'p_me2' }] },
        reconnectToken: 'tok999',
        serverNow: Date.now(),
      }),
    });
    const discBeforeKick = events2.filter((e) => e.type === '_disconnected').length;
    live.onmessage({ data: JSON.stringify({ type: 'kicked', message: '你已被房主请出房间' }) });
    assert.equal(N2.room, null);
    assert.equal(N2.selfId, null);
    assert.equal(N2.reconnectToken, null);
    const kickedDisc = events2.filter((e) => e.type === '_disconnected');
    assert.equal(kickedDisc.length, discBeforeKick + 1);
    assert.equal(kickedDisc[kickedDisc.length - 1].wasInRoom, true);
    live.onclose();
    assert.equal(events2.filter((e) => e.type === '_disconnected').length, discBeforeKick + 1);
    assert.equal(N2.reconnecting, false);

    await N2.connect('ws://127.0.0.1:1234/ws');
    const live2 = sockets[sockets.length - 1];
    live2.onmessage({
      data: JSON.stringify({
        type: 'room_joined',
        selfId: 'p_me3',
        room: { code: 'YYYY', hostId: 'p_me3', players: [{ id: 'p_me3' }] },
        reconnectToken: 'tok777',
        serverNow: Date.now(),
      }),
    });
    const sockCount = sockets.length;
    live2.onclose();
    assert.equal(N2.reconnecting, true);
    N2.disconnect(true);
    assert.equal(N2.reconnecting, false);
    assert.equal(N2.room, null);
    await delay(1200);
    assert.equal(sockets.length, sockCount);
    pass('js/net.js 自动退避重连、RTT 延迟与房主控制/小怪警报方法载荷校验');

    let medic = await track('/ws');
    let buddy = await track('/ws');
    medic.send({ type: 'create_room', mode: 'rescue', supportsReconnect: true });
    const host = await medic.waitFor(m => m.type === 'room_joined');
    buddy.send({ type: 'join_room', code: host.room.code, supportsReconnect: true });
    const joined = await buddy.waitFor(m => m.type === 'room_joined');
    const me = host.selfId, other = joined.selfId;
    const lifeEvent = check => medic.waitFor(m => m.type === 'rescue_state' && check(m.rescue.lives[other], m.rescue.lives[me]));
    const fight = { type: 'try_lock', kind: 'boss', entityId: 'boss' };
    const miss = { type: 'answer_stat', ok: false };
    const exit = { type: 'move', x: 7.5, y: 28.5 };
    const altar = { kind: 'altar', entityId: 'altar:' + other };
    const startRescue = async () => {
      medic.send({ type: 'start_game' });
      const start = await medic.waitFor(m => m.type === 'game_start');
      assert.equal(start.room.world.rescue.lives[other].hp, 5);
      assert.equal(start.room.world.rescue.deadline, 0);
      assert.equal(start.room.world.rescue.left, 2);
    };
    await startRescue();
    const realNow = Date.now;
    let now = realNow();
    try {
      Date.now = () => now;
      buddy.send(miss);
      buddy.send({ type: 'complete_entity', entityId: 'powerup_14_9', kind: 'powerup' });
      await lifeEvent(l => l.shield === 1 && l.hp === 5);
      buddy.send({ type: 'try_lock', kind: 'minion', entityId: 'minion_8_20', caught: true });
      await lifeEvent(l => !l.shield && l.hp === 5);
      buddy.send(miss);
      await lifeEvent(l => l.hp === 4);
      buddy.send({ type: 'unlock', entityId: 'minion_8_20' });
      buddy.send(fight);
      for (let i = 0; i < 4; i++) buddy.send(miss);
      const down = await lifeEvent(l => !l.hp);
      assert.equal(down.rescue.lives[other].downUntil, now + 30000);
      buddy.send({ type: 'boss_hit', damage: 2 });
      buddy.send({ type: 'complete_entity', kind: 'gem', entityId: 'gem' });
      buddy.send(fight);
      const denied = await buddy.waitFor(m => m.type === 'lock_result' && !m.ok);
      assert.equal(denied.entityId, 'boss');
      pass('营救：练习无伤、护盾抗追击、跨挑战扣血、倒地无法继续战斗');

      buddy.close();
      await medic.waitFor(m => m.type === 'player_connection' && m.offline);
      buddy = await track('/ws');
      buddy.send({ type: 'reconnect_room', code: host.room.code, playerId: other, token: joined.reconnectToken });
      const restored = await buddy.waitFor(m => m.type === 'room_joined');
      assert.deepEqual(restored.room.world.rescue, down.rescue);
      pass('营救：重连保留倒地状态、倒计时和队伍复活次数');

      const aid = { type: 'aid', targetId: other };
      const carry = { type: 'carry', targetId: other };
      medic.send(carry);
      const picked = await lifeEvent((l, h) => h.carrying === other && l.carriedBy === me);
      assert.equal(picked.rescue.lives[other].downUntil, now + 30000);
      medic.send(fight);
      assert.equal((await medic.waitFor(m => m.type === 'lock_result' && m.entityId === 'boss')).ok, false);
      medic.send({ type: 'move', x: 5.5, y: 25.5 });
      await buddy.waitFor(m => m.type === 'player_move' && m.id === other && m.y === 25.5);
      buddy.send(exit);
      buddy.send({ type: 'ping_rtt', t: 41 });
      await buddy.waitFor(m => m.type === 'pong_rtt' && m.t === 41);
      medic.send({ type: 'drop' });
      await lifeEvent((l, h) => !l.carriedBy && !h.carrying && l.downUntil === now + 30000);
      pass('营救：背起同步位置、禁止战斗和伤员独自移动、放下保留倒计时');
      medic.send(aid);
      await lifeEvent((l, h) => h.aid && h.aid.until === now + 3000);
      medic.close();
      const offlineMedic = await buddy.waitFor(m => m.type === 'room_state' && m.room.players.some(p => p.id === me && p.offline));
      assert.equal(offlineMedic.room.world.rescue.lives[me].aid, undefined);
      medic = await track('/ws');
      medic.send({ type: 'reconnect_room', code: host.room.code, playerId: me, token: host.reconnectToken });
      const backMedic = await medic.waitFor(m => m.type === 'room_joined');
      assert.equal(backMedic.room.world.rescue.lives[me].aid, undefined);
      medic.send(aid);
      await lifeEvent((l, h) => h.aid);
      pass('营救：施救者掉线立即解除占用，重连需重新施救');
      medic.send(exit);
      await lifeEvent((l, h) => !h.aid && !l.hp);
      medic.send(aid);
      medic.send({ type: 'move', x: 5.5, y: 24.5 });
      medic.send(aid);
      medic.send(aid);
      await lifeEvent((l, h) => h.aid);
      now += 3010;
      await lifeEvent((l, h) => l.hp === 1 && h.rescues === 1);
      buddy.send(fight);
      buddy.send(miss);
      buddy.send({ type: 'ping_rtt', t: 42 });
      await buddy.waitFor(m => m.type === 'pong_rtt' && m.t === 42);
      now += 3010;
      buddy.send(miss);
      await lifeEvent(l => l.downUntil === now + 20000);
      pass('营救：走远中断、救援计时、重复点击、保护期和二次倒地');

      medic.send(carry);
      await lifeEvent((l, h) => h.carrying === other);
      now += 20010;
      await lifeEvent((l, h) => l.downs === 2 && !l.hp && !l.downUntil && !l.carriedBy && !h.carrying);
      medic.send({ type: 'try_lock', ...altar });
      for (let i = 0; i < 3; i++) medic.send({ type: 'answer_stat', ok: true });
      medic.send({ type: 'complete_entity', ...altar });
      const revived = await lifeEvent((l, h) => l.hp === 3 && h.rescues === 2);
      assert.equal(revived.rescue.left, 1);
      assert.equal(revived.respawnId, other);
      pass('营救：超时变幽灵，祭坛答对三题消耗一次复活');

      const defeat = async () => {
        medic.send(fight);
        for (let i = 0; i < 4; i++) medic.send({ type: 'boss_hit', damage: 2 });
        const end = await medic.waitFor(m => m.type === 'boss_update' && m.defeated);
        assert.equal(end.players.find(p => p.id === other).bossHits, 0);
        assert.equal(end.players.find(p => p.id === other).gems, 0);
      };
      await defeat();
      medic.send(exit);
      medic.send({ type: 'trigger_exit' });
      await lifeEvent((l, h) => h.safe && !l.safe);
      medic.send({ type: 'move', x: 5.5, y: 24.5 });
      await lifeEvent((l, h) => !h.safe && h.rescues === 2);
      now += 120001;
      assert.equal((await medic.waitFor(m => m.type === 'game_win')).outcome, 'timeout');
      await startRescue();
      for (const c of [medic, buddy]) {
        c.send(fight);
        for (let i = 0; i < 5; i++) c.send(miss);
      }
      assert.equal((await medic.waitFor(m => m.type === 'game_win')).outcome, 'wipe');
      await startRescue();
      medic.queue.length = 0;
      const arena = { type: 'move', x: 21.5, y: 2.5 };
      buddy.send(arena);
      await medic.waitFor(m => m.type === 'player_move' && m.id === other && m.x === arena.x);
      medic.send(arena);
      medic.send(fight);
      await medic.waitFor(m => m.type === 'lock_result' && m.ok);
      now += 10001;
      const warning = await medic.waitFor(m => m.type === 'rescue_state' && m.rescue.attack);
      assert.equal(warning.rescue.attack.kind, 'marks');
      assert.equal(warning.rescue.attack.at, now + 3000);
      medic.send(fight);
      medic.send({ type: 'boss_hit', damage: 2 });
      medic.send({ ...arena, x: 19.5 });
      await medic.waitFor(m => m.type === 'lock_result' && !m.ok);
      await buddy.waitFor(m => m.type === 'player_move' && m.id === me && m.x === 19.5);
      now += 3001;
      await lifeEvent((l, h) => l.hp === 4 && h.hp === 5);
      medic.send(arena);
      medic.send(fight);
      const reenter = await medic.waitFor(m => m.type === 'lock_result' && m.ok);
      assert.equal(reenter.bossHp, reenter.bossMaxHp);
      for (let i = 0; i < 2; i++) medic.send({ type: 'boss_hit', damage: 2 });
      await medic.waitFor(m => m.type === 'boss_update' && m.bossPhase === 2);
      now += 1001;
      const shock = await medic.waitFor(m => m.type === 'rescue_state' && m.rescue.attack?.kind === 'shock');
      assert.deepEqual(shock.rescue.attack.marks, [{ x: 22.5, y: 2.5 }]);
      now = shock.rescue.attack.at + 1;
      const second = await medic.waitFor(m => m.type === 'rescue_state' && m.rescue.attack?.kind === 'marks');
      assert.equal(second.rescue.lives[other].hp, 3);
      now = second.rescue.attack.at + 1;
      await lifeEvent((l, h) => l.hp === 2 && h.hp === 3);
      pass('营救：怪盗主动预警、重叠只伤一次、走位免伤、暂停攻击、半血冲击接点名');
      buddy.send(fight);
      buddy.send(miss);
      buddy.send(miss);
      await lifeEvent(l => l.downUntil === now + 30000);
      medic.send(carry);
      await lifeEvent((l, h) => l.carriedBy === me && h.carrying === other);
      now += 10001;
      const danger = await medic.waitFor(m => m.type === 'rescue_state' && m.rescue.attack);
      now = danger.rescue.attack.at + 1;
      await lifeEvent((l, h) => !l.carriedBy && !h.carrying && h.hp === 2);
      medic.send({ ...arena, x: 19.5 });
      await buddy.waitFor(m => m.type === 'player_move' && m.id === me && m.x === 19.5);
      now += 2201;
      await medic.waitFor(m => m.type === 'rescue_state' && !m.rescue.attack && m.rescue.lives[me].hp === 2);
      pass('营救：背人被击中原地放下，伤员不重复扣血，可独自躲开追击');
      await defeat();
      now += 120001;
      await medic.waitFor(m => m.type === 'game_win');
      await startRescue();
      await defeat();
      for (const c of [medic, buddy]) {
        c.send(exit);
        c.send({ type: 'trigger_exit' });
      }
      assert.equal((await medic.waitFor(m => m.type === 'game_win')).outcome, 'all');
      pass('营救：出口可折返、超时、团灭、重开重置、全员撤离');
      medic.send({ type: 'return_lobby' });
      medic.send({ type: 'update_room', levelId: 'random', seed: 20261230 });
      await startRescue();
      medic.queue.length = 0;
      await defeat();
      medic.send(exit);
      medic.send({ type: 'trigger_exit' });
      medic.send({ type: 'ping_rtt', t: 43 });
      await medic.waitFor(m => m.type === 'pong_rtt' && m.t === 43);
      assert.ok(!medic.queue.some(m => m.type === 'rescue_state' && m.rescue.lives[me].safe));
      medic.send({ ...exit, x: 6.5 });
      medic.send({ type: 'trigger_exit' });
      await lifeEvent((l, h) => h.safe);
      pass('营救：随机图出口旁一格不能撤离，抵达真实出口后生效');
    } finally {
      Date.now = realNow;
    }
    console.log('ALL PASSED (' + passed + ')');
  } finally {
    for (const c of opened) {
      try { c.close(); } catch (e) { /* 忽略 */ }
    }
    for (const c of opened2) {
      try { c.close(); } catch (e) { /* 忽略 */ }
    }
    if (server2) {
      try { server2.close(); } catch (e) { /* 忽略 */ }
    }
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 800);
      try {
        server.close(() => { clearTimeout(t); resolve(); });
      } catch (e) {
        clearTimeout(t);
        resolve();
      }
    });
  }
}

main().then(() => {
  process.exit(0);
}).catch((err) => {
  console.error('FAILED');
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
