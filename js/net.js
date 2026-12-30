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

  /* 意外掉线后的重连退避序列（毫秒），最多 4 次 */
  var RECONNECT_DELAYS = [1000, 2000, 4000, 6000];
  var PING_INTERVAL_MS = 5000;

  var ws = null;
  var listeners = [];
  var pending = {};
  var reqSeq = 0;
  var moveLast = 0;
  var exploreBuf = [];
  var exploreTimer = 0;
  var intentionalClose = false;
  var session = null;
  var reconnectTimer = 0;
  var reconnectAttempt = 0;
  var reconnectSock = null;
  var reconnectGen = 0;
  var dropNotified = false;
  var pingTimer = 0;

  var Net = {
    SKINS: SKINS,
    SKIN_MAP: SKIN_MAP,
    connected: false,
    connecting: false,
    selfId: null,
    room: null,
    pingMs: null,
    reconnecting: false,
    serverOffsetMs: 0,
    reconnectToken: null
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
    var def = { name: '蛋仔' + String(10 + ((Math.random() * 89) | 0)), skin: 'yellow' };
    try {
      var raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (raw.name) def.name = String(raw.name).slice(0, 12);
        if (raw.skin && SKIN_MAP[raw.skin]) def.skin = raw.skin;
      }
    } catch (e) { /* 忽略 */ }
    return def;
  }

  function saveProfile(p) {
    try {
      var cur = loadProfile();
      if (p.name != null) cur.name = String(p.name).trim().slice(0, 12) || cur.name;
      if (p.skin && SKIN_MAP[p.skin]) cur.skin = p.skin;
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
    var u = (customUrl != null ? String(customUrl).trim() : '') || defaultWsUrl();
    if (/^https?:\/\//i.test(u)) u = u.replace(/^http/i, 'ws');
    if (!/^wss?:\/\//i.test(u)) u = 'ws://' + u;
    if (!/\/ws(\?.*)?$/i.test(u)) u = u.replace(/\/+$/, '') + '/ws';
    return u;
  }

  /* ---------- 会话、RTT 与重连状态 ---------- */

  function saveSession() {
    if (!Net.room || !Net.selfId || !Net.reconnectToken || !Net.serverUrl) return;
    session = {
      code: Net.room.code,
      selfId: Net.selfId,
      token: Net.reconnectToken,
      serverUrl: Net.serverUrl
    };
  }

  function clearSession() {
    session = null;
    Net.reconnectToken = null;
  }

  function cancelReconnect() {
    reconnectGen++;
    if (reconnectTimer) {
      try { clearTimeout(reconnectTimer); } catch (e) { /* 忽略 */ }
      reconnectTimer = 0;
    }
    if (reconnectSock) {
      var stray = reconnectSock;
      reconnectSock = null;
      stray.onopen = null;
      stray.onmessage = null;
      stray.onerror = null;
      stray.onclose = null;
      try { stray.close(); } catch (e) { /* 忽略 */ }
    }
    reconnectAttempt = 0;
    Net.reconnecting = false;
  }

  function stopPing() {
    if (!pingTimer) return;
    try { clearInterval(pingTimer); } catch (e) { /* 忽略 */ }
    pingTimer = 0;
  }

  function startPing() {
    stopPing();
    if (typeof setInterval !== 'function') return;
    pingTimer = setInterval(function () {
      if (!ws || ws.readyState !== 1) return;
      Net.send({ type: 'ping_rtt', t: Date.now() });
    }, PING_INTERVAL_MS);
  }

  function handleMessage(msg) {
    if (msg.type === 'room_joined') {
      Net.selfId = msg.selfId;
      Net.room = msg.room;
      if (msg.reconnectToken) Net.reconnectToken = msg.reconnectToken;
      if (typeof msg.serverNow === 'number') Net.serverOffsetMs = msg.serverNow - Date.now();
      saveSession();
    } else if (msg.type === 'room_state' || msg.type === 'game_start') {
      if (msg.room) Net.room = msg.room;
      if (typeof msg.serverNow === 'number') Net.serverOffsetMs = msg.serverNow - Date.now();
      saveSession();
    } else if (msg.type === 'pong_rtt') {
      Net.pingMs = Math.max(0, Date.now() - (Number(msg.t) || 0));
    } else if (msg.type === 'kicked') {
      dropNotified = true;
      cancelReconnect();
      clearSession();
      Net.room = null;
      Net.selfId = null;
    }

    if (msg.reqId && pending[msg.reqId]) {
      var p = pending[msg.reqId];
      delete pending[msg.reqId];
      clearTimeout(p.timer);
      p.resolve(msg);
    }
    emit(msg);
    if (msg.type === 'pong_rtt') emit({ type: '_rtt', ms: Net.pingMs });
    else if (msg.type === 'kicked') emit({ type: '_disconnected', wasInRoom: true });
  }

  function failReconnect() {
    cancelReconnect();
    clearSession();
    stopPing();
    Net.connected = false;
    Net.connecting = false;
    Net.room = null;
    Net.selfId = null;
    emit({ type: '_disconnected', wasInRoom: true });
  }

  function scheduleReconnect(saved) {
    if (reconnectAttempt >= RECONNECT_DELAYS.length) {
      failReconnect();
      return;
    }
    var attempt = reconnectAttempt + 1;
    var gen = reconnectGen;
    reconnectAttempt = attempt;
    emit({ type: '_reconnecting', attempt: attempt, maxAttempts: RECONNECT_DELAYS.length });
    reconnectTimer = setTimeout(function () {
      reconnectTimer = 0;
      if (gen !== reconnectGen) return;
      attemptReconnect(saved);
    }, RECONNECT_DELAYS[attempt - 1]);
  }

  function startReconnect(saved) {
    if (Net.reconnecting) return;
    Net.reconnecting = true;
    reconnectAttempt = 0;
    scheduleReconnect(saved);
  }

  function attemptReconnect(saved) {
    var gen = reconnectGen;
    var sock;
    try {
      sock = new WebSocket(saved.serverUrl);
    } catch (e) {
      scheduleReconnect(saved);
      return;
    }
    if (gen !== reconnectGen) {
      try { sock.close(); } catch (e2) { /* 忽略 */ }
      return;
    }
    reconnectSock = sock;
    var done = false;
    var guard = setTimeout(function () {
      if (done || gen !== reconnectGen) return;
      done = true;
      if (reconnectSock === sock) reconnectSock = null;
      unbind();
      try { sock.close(); } catch (e) { /* 忽略 */ }
      scheduleReconnect(saved);
    }, 5000);

    function unbind() {
      clearTimeout(guard);
      sock.onopen = null;
      sock.onmessage = null;
      sock.onerror = null;
      sock.onclose = null;
    }

    sock.onopen = function () {
      if (done || gen !== reconnectGen) return;
      try {
        sock.send(JSON.stringify({
          type: 'reconnect_room',
          code: saved.code,
          playerId: saved.selfId,
          token: saved.token
        }));
      } catch (e) { /* 交给 onclose 继续退避重试 */ }
    };

    sock.onmessage = function (ev) {
      if (done || gen !== reconnectGen) return;
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'room_joined') {
        done = true;
        clearTimeout(guard);
        if (reconnectSock === sock) reconnectSock = null;
        ws = sock;
        Net.serverUrl = saved.serverUrl;
        Net.connected = true;
        Net.connecting = false;
        intentionalClose = false;
        bindMainHandlers(sock);
        cancelReconnect();
        handleMessage(msg);
        startPing();
        emit({ type: '_reconnected', room: Net.room });
        return;
      }
      if ((msg.type === 'error' && msg.code === 'reconnect_failed') || msg.type === 'kicked') {
        done = true;
        if (reconnectSock === sock) reconnectSock = null;
        unbind();
        try { sock.close(); } catch (e) { /* 忽略 */ }
        failReconnect();
      }
    };

    sock.onerror = function () { /* 统一由 onclose 处理 */ };

    sock.onclose = function () {
      if (done || gen !== reconnectGen) return;
      done = true;
      if (reconnectSock === sock) reconnectSock = null;
      unbind();
      scheduleReconnect(saved);
    };
  }

  function onMainClose() {
    var wasInRoom = !!Net.room;
    var wasIntentional = intentionalClose;
    var saved = session;
    var suppress = dropNotified;
    dropNotified = false;
    ws = null;
    Net.connected = false;
    Net.connecting = false;
    Net.room = null;
    Net.selfId = null;
    stopPing();
    clearTimeout(exploreTimer);
    exploreTimer = 0;
    exploreBuf = [];
    rejectAllPending('disconnected');
    if (!wasIntentional && wasInRoom && saved && !Net.reconnecting) {
      startReconnect(saved);
      return;
    }
    if (!wasIntentional && !suppress) emit({ type: '_disconnected', wasInRoom: wasInRoom });
  }

  function bindMainHandlers(sock) {
    sock.onmessage = function (ev) {
      if (sock !== ws) return;
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (!msg || typeof msg !== 'object') return;
      handleMessage(msg);
    };
    sock.onerror = function () { /* 关闭流程由 onclose 负责 */ };
    sock.onclose = function () {
      if (sock !== ws) return;
      onMainClose();
    };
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

  Net.getPingMs = function () { return Net.pingMs; };
  Net.serverNow = function () { return Date.now() + (Net.serverOffsetMs || 0); };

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
        startPing();
        if (!settled) { settled = true; resolve(true); }
        emit({ type: '_connected', url: url });
      };

      sock.onmessage = function (ev) {
        if (sock !== ws) return;
        var msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (!msg || typeof msg !== 'object') return;
        handleMessage(msg);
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
        if (!settled) {
          settled = true;
          reject(new Error('联机连接已关闭'));
        }
        onMainClose();
      };
    });
  };

  Net.disconnect = function (silent) {
    intentionalClose = true;
    cancelReconnect();
    clearSession();
    stopPing();
    clearTimeout(exploreTimer);
    exploreTimer = 0;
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
      bossNeed: o.bossNeed || 20,
      supportsReconnect: true
    });
  };
  Net.joinRoom = function (code, opts) {
    var o = opts || {};
    return Net.send({
      type: 'join_room',
      code: String(code || '').trim().toUpperCase(),
      name: o.name,
      skin: o.skin,
      supportsReconnect: true
    });
  };
  Net.leaveRoom = function () {
    cancelReconnect();
    clearSession();
    Net.send({ type: 'leave_room' });
    Net.room = null;
    Net.selfId = null;
    clearTimeout(exploreTimer);
    exploreTimer = 0;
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
  /* 再来一局：与 start_game 同协议，供结算界面复用 */
  Net.rematch = function (opts) {
    return Net.send({
      type: 'start_game',
      bossNeed: opts && opts.bossNeed,
      spawns: opts && opts.spawns
    });
  };
  Net.returnLobby = function () { return Net.send({ type: 'return_lobby' }); };

  Net.kickPlayer = function (targetId) { return Net.send({ type: 'kick_player', targetId: targetId }); };
  Net.transferHost = function (targetId) { return Net.send({ type: 'transfer_host', targetId: targetId }); };

  Net.sendMove = function (d, force) {
    var now = performance.now ? performance.now() : Date.now();
    if (!force && now - moveLast < 62) return;
    moveLast = now;
    var msg = {
      type: 'move',
      x: Math.round(d.x * 100) / 100,
      y: Math.round(d.y * 100) / 100,
      flip: !!d.flip,
      back: !!d.back,
      moving: !!d.moving,
      walk: Math.round((d.walk || 0) * 10) / 10,
      mood: d.mood || '',
      zone: d.zone == null ? -1 : d.zone
    };
    if (d && d.buffs) msg.buffs = d.buffs;
    Net.send(msg);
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
  Net.tryLock = function (entityId, kind, caught) { return request({ type: 'try_lock', entityId: entityId, kind: kind, caught: caught }); };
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

  /* 队友发现/跟丢/伏击小怪时同步给房间其他人 */
  Net.sendMinionAlert = function (entityId, state, x, y) {
    var msg = { type: 'minion_alert', entityId: entityId, state: state };
    var nx = Number(x), ny = Number(y);
    if (x != null && isFinite(nx)) msg.x = Math.round(nx * 100) / 100;
    if (y != null && isFinite(ny)) msg.y = Math.round(ny * 100) / 100;
    return Net.send(msg);
  };

  EG.Net = Net;
})();
