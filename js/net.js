/* 怪盗疯人院 · 单词大冒险
 * net.js —— 多人联机 WebSocket 客户端适配层（支持自动重连、邀请链接、实体锁与离线降级） */
(function () {
  'use strict';
  var EG = (window.EG = window.EG || {});
  var PROFILE_KEY = 'egg-detective-mp-v1';

  var SKINS = [
    { id: 'yellow', name: '经典奶黄', body: '#ffd95a', scarf: '#e8705a', pack: '#b07a4a', foot: '#e0a53a', dot: '#ffd95a' },
    { id: 'teal',   name: '薄荷青蛋', body: '#6fd4c4', scarf: '#f2b84b', pack: '#588c82', foot: '#4aa89a', dot: '#5fd0c0' },
    { id: 'pink',   name: '蜜桃粉蛋', body: '#f7a8be', scarf: '#6a4fa0', pack: '#c46a84', foot: '#e07d9b', dot: '#f29bb5' },
    { id: 'purple', name: '星夜紫蛋', body: '#b8a9f0', scarf: '#ffd95a', pack: '#6a589c', foot: '#8d7bc4', dot: '#9b8cd6' }
  ];
  var SKIN_MAP = {};
  SKINS.forEach(function (s) { SKIN_MAP[s.id] = s; });

  var ws = null;
  var listeners = [];
  var pending = {};
  var reqSeq = 0;
  var moveLast = 0;
  var exploreBuf = [];
  var exploreTimer = 0;
  var intentionalClose = false;

  var Net = {
    SKINS: SKINS,
    SKIN_MAP: SKIN_MAP,
    connected: false,
    connecting: false,
    selfId: null,
    room: null,
    serverUrl: ''
  };

  function defaultWsUrl() {
    try {
      var loc = window.location;
      if (loc && (loc.protocol === 'http:' || loc.protocol === 'https:')) {
        var proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
        var dir = loc.pathname.replace(/[^/]*$/, '');
        if (dir.charAt(dir.length - 1) !== '/') dir += '/';
        return proto + '//' + loc.host + dir + 'ws';
      }
    } catch (e) { /* 忽略 */ }
    return 'ws://localhost:3000/ws';
  }

  function loadProfile() {
    var def = { name: '蛋仔' + String(10 + ((Math.random() * 89) | 0)), skin: 'yellow', serverUrl: '' };
    try {
      var raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (raw.name) def.name = String(raw.name).slice(0, 12);
        if (raw.skin && SKIN_MAP[raw.skin]) def.skin = raw.skin;
        if (raw.serverUrl) def.serverUrl = String(raw.serverUrl).trim();
      }
    } catch (e) { /* 忽略 */ }
    return def;
  }

  function saveProfile(p) {
    try {
      var cur = loadProfile();
      if (p.name != null) cur.name = String(p.name).trim().slice(0, 12) || cur.name;
      if (p.skin && SKIN_MAP[p.skin]) cur.skin = p.skin;
      if (p.serverUrl != null) cur.serverUrl = String(p.serverUrl).trim();
      localStorage.setItem(PROFILE_KEY, JSON.stringify(cur));
      return cur;
    } catch (e) { return loadProfile(); }
  }

  function emit(msg) {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](msg); } catch (e) { console.error('[Net] listener error', e); }
    }
  }

  function rejectAllPending(reason) {
    Object.keys(pending).forEach(function (k) {
      var p = pending[k];
      clearTimeout(p.timer);
      p.resolve({ ok: false, reason: reason || 'disconnected' });
    });
    pending = {};
  }

  function resolveWsUrl(customUrl) {
    var u = (customUrl != null ? String(customUrl).trim() : '') || loadProfile().serverUrl || defaultWsUrl();
    if (/^https?:\/\//i.test(u)) u = u.replace(/^http/i, 'ws');
    if (!/^wss?:\/\//i.test(u)) u = 'ws://' + u;
    if (!/\/ws(\?.*)?$/i.test(u)) u = u.replace(/\/+$/, '') + '/ws';
    return u;
  }

  Net.defaultWsUrl = defaultWsUrl;
  Net.loadProfile = loadProfile;
  Net.saveProfile = saveProfile;
  Net.skinOf = function (id) { return SKIN_MAP[id] || SKINS[0]; };

  Net.on = function (fn) {
    if (listeners.indexOf(fn) < 0) listeners.push(fn);
  };

  Net.inRoom = function () { return !!(Net.connected && Net.room && Net.selfId); };
  Net.isHost = function () { return !!(Net.room && Net.selfId && Net.room.hostId === Net.selfId); };
  Net.self = function () {
    if (!Net.room || !Net.selfId) return null;
    var ps = Net.room.players || [];
    for (var i = 0; i < ps.length; i++) if (ps[i].id === Net.selfId) return ps[i];
    return null;
  };
  Net.inviteUrl = function () {
    if (!Net.room || !Net.room.code) return '';
    try {
      var loc = window.location;
      if (loc && (loc.protocol === 'http:' || loc.protocol === 'https:')) {
        return loc.origin + loc.pathname + '?room=' + encodeURIComponent(Net.room.code);
      }
    } catch (e) { /* 忽略 */ }
    return Net.room.code;
  };
  Net.queryRoomCode = function () {
    try {
      var m = String(window.location.search || '').match(/[?&]room=([A-Za-z0-9]{4,8})/);
      return m ? m[1].toUpperCase() : '';
    } catch (e) { return ''; }
  };

  Net.connect = function (customUrl) {
    var url = resolveWsUrl(customUrl);
    if (ws && Net.connected && Net.serverUrl === url) return Promise.resolve(true);
    Net.disconnect(true);
    Net.serverUrl = url;
    Net.connecting = true;
    intentionalClose = false;

    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        Net.connecting = false;
        try { if (ws) ws.close(); } catch (e) { /* 忽略 */ }
        ws = null;
        reject(new Error('连接联机服务器超时，请确认已启动 server.js'));
      }, 5000);

      var sock;
      try {
        sock = new WebSocket(url);
      } catch (e) {
        clearTimeout(timer);
        Net.connecting = false;
        reject(new Error('联机地址格式不正确：' + url));
        return;
      }
      ws = sock;

      sock.onopen = function () {
        if (sock !== ws) return;
        clearTimeout(timer);
        Net.connected = true;
        Net.connecting = false;
        if (!settled) { settled = true; resolve(true); }
        emit({ type: '_connected', url: url });
      };

      sock.onmessage = function (ev) {
        if (sock !== ws) return;
        var msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'room_joined') {
          Net.selfId = msg.selfId;
          Net.room = msg.room;
        } else if (msg.type === 'room_state' || msg.type === 'game_start') {
          if (msg.room) Net.room = msg.room;
        }

        if (msg.reqId && pending[msg.reqId]) {
          var p = pending[msg.reqId];
          delete pending[msg.reqId];
          clearTimeout(p.timer);
          p.resolve(msg);
        }
        emit(msg);
      };

      sock.onerror = function () {
        if (sock !== ws) return;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          Net.connecting = false;
          reject(new Error('无法连接到联机服务器（' + url + '），请确认已运行 node server.js'));
        }
      };

      sock.onclose = function () {
        if (sock !== ws) return;
        clearTimeout(timer);
        var wasInRoom = !!Net.room;
        var wasIntentional = intentionalClose;
        ws = null;
        Net.connected = false;
        Net.connecting = false;
        Net.room = null;
        Net.selfId = null;
        clearTimeout(exploreTimer);
        exploreBuf = [];
        rejectAllPending('disconnected');
        if (!settled) {
          settled = true;
          reject(new Error('联机连接已关闭'));
        }
        if (!wasIntentional) emit({ type: '_disconnected', wasInRoom: wasInRoom });
      };
    });
  };

  Net.disconnect = function (silent) {
    intentionalClose = true;
    clearTimeout(exploreTimer);
    exploreBuf = [];
    if (ws) {
      var s = ws;
      ws = null;
      try { s.close(); } catch (e) { /* 忽略 */ }
    }
    Net.connected = false;
    Net.connecting = false;
    Net.room = null;
    Net.selfId = null;
    rejectAllPending('closed');
    if (!silent) emit({ type: '_left' });
  };

  Net.send = function (obj) {
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(JSON.stringify(obj));
      return true;
    } catch (e) { return false; }
  };

  function request(payload) {
    var id = 'r_' + (++reqSeq);
    payload.reqId = id;
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        if (pending[id]) {
          delete pending[id];
          resolve({ ok: false, reason: 'timeout' });
        }
      }, 4000);
      pending[id] = { resolve: resolve, timer: timer };
      if (!Net.send(payload)) {
        delete pending[id];
        clearTimeout(timer);
        resolve({ ok: false, reason: 'not_connected' });
      }
    });
  }

  Net.createRoom = function (opts) {
    var o = opts || {};
    return Net.send({
      type: 'create_room',
      name: o.name,
      skin: o.skin,
      levelId: o.levelId || 'asylum',
      seed: o.seed || 1001,
      mode: o.mode || 'coop',
      mutator: o.mutator || 'standard',
      sharedBooks: !!o.sharedBooks,
      books: o.books || ['4a'],
      bossNeed: o.bossNeed || 20
    });
  };
  Net.joinRoom = function (code, opts) {
    return Net.send({
      type: 'join_room',
      code: String(code || '').trim().toUpperCase(),
      name: opts.name,
      skin: opts.skin
    });
  };
  Net.leaveRoom = function () {
    Net.send({ type: 'leave_room' });
    Net.room = null;
    Net.selfId = null;
    clearTimeout(exploreTimer);
    exploreBuf = [];
  };
  Net.updateRoom = function (cfg) {
    var msg = { type: 'update_room' };
    for (var k in cfg) if (Object.prototype.hasOwnProperty.call(cfg, k)) msg[k] = cfg[k];
    return Net.send(msg);
  };
  Net.updateProfile = function (prof) {
    var msg = { type: 'update_profile' };
    for (var k in prof) if (Object.prototype.hasOwnProperty.call(prof, k)) msg[k] = prof[k];
    return Net.send(msg);
  };
  Net.startGame = function (opts) {
    return Net.send({
      type: 'start_game',
      bossNeed: opts && opts.bossNeed,
      spawns: opts && opts.spawns
    });
  };
  Net.returnLobby = function () { return Net.send({ type: 'return_lobby' }); };

  Net.sendMove = function (d, force) {
    var now = performance.now ? performance.now() : Date.now();
    if (!force && now - moveLast < 62) return;
    moveLast = now;
    Net.send({
      type: 'move',
      x: Math.round(d.x * 100) / 100,
      y: Math.round(d.y * 100) / 100,
      flip: !!d.flip,
      back: !!d.back,
      moving: !!d.moving,
      walk: Math.round((d.walk || 0) * 10) / 10,
      mood: d.mood || '',
      zone: d.zone == null ? -1 : d.zone
    });
  };

  Net.sendExplore = function (tiles) {
    if (!tiles || !tiles.length) return;
    for (var i = 0; i < tiles.length; i++) exploreBuf.push(tiles[i]);
    if (!exploreTimer) {
      exploreTimer = setTimeout(function () {
        exploreTimer = 0;
        if (!exploreBuf.length) return;
        var batch = exploreBuf;
        exploreBuf = [];
        Net.send({ type: 'explore', tiles: batch });
      }, 150);
    }
  };

  Net.sendEmote = function (icon, text) { return Net.send({ type: 'emote', icon: icon, text: text }); };
  Net.sendPing = function (x, y, zone, icon, text) {
    var msg = {
      type: 'ping',
      zone: zone == null ? -1 : zone,
      icon: icon || '',
      text: text || ''
    };
    var nx = Number(x), ny = Number(y);
    if (x != null && isFinite(nx)) msg.x = Math.round(nx * 100) / 100;
    if (y != null && isFinite(ny)) msg.y = Math.round(ny * 100) / 100;
    return Net.send(msg);
  };
  Net.sendCheer = function (toId, giftHint) {
    return Net.send({
      type: 'cheer',
      toId: toId,
      giftHint: !!giftHint
    });
  };
  Net.sendStatus = function (status, text) { return Net.send({ type: 'status', status: status, text: text || '' }); };
  Net.tryLock = function (entityId, kind) { return request({ type: 'try_lock', entityId: entityId, kind: kind }); };
  Net.unlock = function (entityId) { return Net.send({ type: 'unlock', entityId: entityId }); };
  Net.sendAnswerStat = function (ok, combo) {
    var msg = { type: 'answer_stat', ok: !!ok };
    if (combo != null) msg.combo = combo;
    return Net.send(msg);
  };
  Net.sendBossHit = function (entityId, opts) {
    var msg = { type: 'boss_hit', entityId: entityId };
    if (opts && typeof opts === 'object') {
      if (opts.damage != null) msg.damage = opts.damage;
      if (opts.crit != null) msg.crit = !!opts.crit;
      if (opts.combo != null) msg.combo = opts.combo;
    }
    return Net.send(msg);
  };
  Net.completeEntity = function (p) {
    var msg = {
      type: 'complete_entity',
      entityId: p.entityId,
      kind: p.kind,
      gateId: p.gateId,
      gateNeed: p.gateNeed
    };
    if (p.power != null) msg.power = p.power;
    return Net.send(msg);
  };
  Net.useHint = function () { return request({ type: 'use_hint' }); };
  Net.triggerExit = function () { return Net.send({ type: 'trigger_exit' }); };

  EG.Net = Net;
})();
