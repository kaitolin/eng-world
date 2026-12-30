/* 怪盗疯人院 · 单词大冒险
 * game.js —— 主循环：丝滑操控、虚拟摇杆、主动技能、巡逻潜行、传送阵/道具、连击暴击、动态音效与多人同步 */
(function () {
  'use strict';
  var EG = window.EG, S = EG.sketch, A = EG.ART, ISO = EG.ISO, UI = EG.UI, Q = EG.Quiz, Net = EG.Net;
  var TW = ISO.TW, TH = ISO.TH, WP = A.WP;
  var SAVE_KEY = 'egg-detective-save-v1';
  var CFG_KEY = 'egg-detective-cfg-v1';
  var ONBOARD_KEY = 'egg-detective-onboard-v1';
  var NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var CONE_RANGE = 3.3;
  var CONE_COS = Math.cos(55 * Math.PI / 180);
  var DASH_DUR = 1.8, DASH_CD = 5.0;
  var FLARE_DUR = 4.0, FLARE_CD = 10.0;
  var RADAR_DUR = 8.0, BOOTS_DUR = 12.0;

  var cv, g, vw = 0, vh = 0, dpr = 1, zoom = 1;
  var cam = { x: 0, y: 0 };
  var map, fog, light, puffs, frameCv, paperPat, mini, mg;
  var chunks = {}, loadedKey = '';
  var dyn, sight;
  var player, ents = [], entAt = {};
  var keys = {}, path = null, goal = null, bumpT = 0, stepT = 0, stuckT = 0;
  var state = 'loading';
  var T = 0, lastT = 0, clock = 0;
  var gems = 0, myGems = 0, hints = 0, gemTotal = 0;
  var bubbles = [], sparks = [], floats = [], pings = [], zoneNow = -1;
  var obj = { text: '', icon: '', tx: 0, ty: 0, on: false };
  var lights = [], drawList = [];
  var cfg = { sound: true, music: true, levelId: 'asylum', seed: 1001, mutator: 'standard' };
  var saveT = 0, miniT = 0, objT = 0, moodT = 0, skillUiT = 0, trailT = 0;
  var touch = false, fallbackAudio = null, camLock = false, camGlideT = 0;
  var frameN = 0, frameMs = 0, renderN = 0, renderMs = 0;

  /* 主动技能、道具增益、连击与镜头震动 */
  var dashT = 0, dashCd = 0;
  var flareT = 0, flareCd = 0;
  var shieldCount = 0, radarT = 0, bootsT = 0;
  var portalCool = 0, portalRestPos = null;
  var combo = 0, maxCombo = 0;
  var runRight = 0, runWrong = 0, runBossHits = 0;
  var spBossHp = 6, spBossMaxHp = 6, spBossPhase = 1, spQuizHearts = 0;
  var inBossQuiz = false;
  var shakeMag = 0;
  var curMusicMode = 'off';
  var lastAnswerSfxMs = -9999;

  /* 首次新手引导（3 步非阻塞） */
  var onboardStep = 0, onboardMoved = 0, onboardStep3T = 0;

  /* 悬浮虚拟摇杆 */
  var joy = {
    pid: null, down: false, active: false, isTouch: false,
    sx: 0, sy: 0, cx: 0, cy: 0, dx: 0, dy: 0, mag: 0, maxR: 54
  };

  /* 多人联机状态 */
  var mpActive = false;
  var peers = {};          /* id -> peer render state */
  var peerList = [];       /* sorted summary for HUD */
  var entityLocks = {};    /* lockKey -> { playerId, name, kind } */
  var locking = false;
  var mpBossHp = 6, mpBossMaxHp = 6, mpBossPhase = 1;
  var gate8Sent = false;
  var gate8SentAt = 0;
  var leaveCool = {};      /* entityId -> expireT，防止离开弹窗瞬间重复触发 */
  var lockToastT = 0;
  var savedBooksBackup = null;
  var moraleT = 0;
  var mpPingMs = null;
  var loadSeq = 0;
  var hitstopT = 0;
  var flashT = 0;
  var camLookX = 0, camLookY = 0;
  var miniPingCd = 0;
  var bossMusicLatched = false;
  var minionRepathT = 0;
  var gateNeedToastT = 0;
  var pendingKickMsg = '';
  var renderDt = 0.016;
  var lastMinionRelay = {};

  /* ---------- 音频封装（优先 EG.Audio，缺省回退至内置 WebAudio） ---------- */
  var FALLBACK_SFX = {
    step:  [[520, 0, 0.03, 'triangle', 0.03]],
    click: [[700, 0, 0.04, 'sine', 0.06]],
    gem:   [[880, 0, 0.08, 'sine', 0.12], [1320, 0.07, 0.14, 'sine', 0.12]],
    ok:    [[660, 0, 0.09, 'triangle', 0.14], [880, 0.08, 0.14, 'triangle', 0.14]],
    bad:   [[220, 0, 0.16, 'sawtooth', 0.07], [175, 0.12, 0.2, 'sawtooth', 0.07]],
    hit:   [[300, 0, 0.06, 'square', 0.09], [900, 0.05, 0.12, 'triangle', 0.12]],
    gate:  [[140, 0, 0.25, 'sawtooth', 0.06], [210, 0.18, 0.3, 'sawtooth', 0.06]],
    chest: [[523, 0, 0.09, 'triangle', 0.13], [659, 0.09, 0.09, 'triangle', 0.13], [784, 0.18, 0.18, 'triangle', 0.13]],
    hint:  [[990, 0, 0.1, 'sine', 0.1]],
    win:   [[523, 0, 0.12, 'triangle', 0.14], [659, 0.12, 0.12, 'triangle', 0.14], [784, 0.24, 0.12, 'triangle', 0.14], [1047, 0.36, 0.3, 'triangle', 0.15]]
  };
  function audioUnlock() {
    try {
      if (EG.Audio && typeof EG.Audio.unlock === 'function') EG.Audio.unlock();
      else if (fallbackAudio && fallbackAudio.state === 'suspended') fallbackAudio.resume();
    } catch (e) { /* 静默降级 */ }
  }
  function audioSyncPrefs() {
    try {
      if (EG.Audio) {
        if (typeof EG.Audio.setSfxEnabled === 'function') EG.Audio.setSfxEnabled(cfg.sound);
        if (typeof EG.Audio.setMusicEnabled === 'function') EG.Audio.setMusicEnabled(cfg.music);
      }
    } catch (e) { /* 静默降级 */ }
  }
  function setMusicMode(nextMode) {
    if (curMusicMode === nextMode) return;
    curMusicMode = nextMode;
    try {
      if (EG.Audio && typeof EG.Audio.setMusicMode === 'function') {
        EG.Audio.setMusicMode(nextMode);
      }
    } catch (e) { /* 静默降级 */ }
  }
  function desiredMusicMode() {
    if (state === 'loading' || state === 'title' || state === 'win') {
      bossMusicLatched = false;
      return 'title';
    }
    var ex = map ? exitEnt() : null;
    if (ex && ex.open) {
      bossMusicLatched = false;
      return 'escape';
    }
    var bs = map ? bossEnt() : null;
    var inDirector = !!(map && zoneNow >= 0 && map.zones[zoneNow] && map.zones[zoneNow].id === 'director');
    var g8 = map && map.gates ? map.gates['8'] : null;
    var wantBoss = false;
    if (inBossQuiz) wantBoss = true;
    else if (bs && !bs.beaten && player) {
      if (inDirector) wantBoss = true;
      else if (g8 && g8.open && sight) {
        var bd = dist(bs);
        var rad = bossMusicLatched ? 6.6 : 5.2;
        if (bd < rad && losClear(player.x, player.y, bs.x, bs.y)) wantBoss = true;
      }
    }
    bossMusicLatched = wantBoss;
    return wantBoss ? 'boss' : 'explore';
  }
  function sfx(name, opts) {
    if (!cfg.sound) return;
    if (EG.Audio && typeof EG.Audio.play === 'function') {
      EG.Audio.play(name, opts);
      return;
    }
    try {
      if (!fallbackAudio) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        fallbackAudio = new AC();
      }
      if (fallbackAudio.state === 'suspended') fallbackAudio.resume();
      var t = fallbackAudio.currentTime, d = FALLBACK_SFX[name] || FALLBACK_SFX.click;
      for (var i = 0; i < d.length; i++) {
        var f = d[i], o = fallbackAudio.createOscillator(), gn = fallbackAudio.createGain();
        o.type = f[3];
        o.frequency.value = f[0];
        gn.gain.setValueAtTime(0.0001, t + f[1]);
        gn.gain.exponentialRampToValueAtTime(f[4], t + f[1] + 0.012);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + f[1] + f[2]);
        o.connect(gn);
        gn.connect(fallbackAudio.destination);
        o.start(t + f[1]);
        o.stop(t + f[1] + f[2] + 0.03);
      }
    } catch (e) { /* 没有声音也没关系 */ }
  }

  /* ---------- 设置与存档 ---------- */
  function validMutator(id) {
    if (!id) return 'standard';
    var list = EG.MUTATORS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return id;
    return (id === 'standard' || id === 'treasure' || id === 'stealth' || id === 'blitz') ? id : 'standard';
  }
  function mutatorName(id) {
    if (!id || id === 'standard') return '';
    var list = EG.MUTATORS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return '';
  }
  function levelNameOf(id) {
    var list = EG.LEVELS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return '经典疯人院';
  }
  function mutatorLabel(id) {
    var mid = validMutator(id);
    var list = EG.MUTATORS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === mid) return list[i].name;
    return '标准冒险';
  }
  function loadCfg() {
    try {
      var c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (c) {
        cfg.sound = c.sound !== false;
        cfg.music = c.music !== false;
        if (c.levelId) cfg.levelId = c.levelId;
        if (c.seed) cfg.seed = c.seed | 0;
        if (c.mutator) cfg.mutator = validMutator(c.mutator);
      }
    } catch (e) { /* 忽略 */ }
  }
  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { /* 忽略 */ }
  }
  function isMp() { return !!(mpActive && Net && Net.inRoom()); }
  function mpMode() { return (Net && Net.room && Net.room.config && Net.room.config.mode) || 'coop'; }
  function rescue() { return isMp() && Net.room.world.rescue; }
  function myLife() { var r = rescue(); return r && r.lives[Net.selfId]; }
  function inBlast(attack) {
    return attack.marks.some(function (m) { return dist(m) <= attack.radius; });
  }
  function dodging() {
    var r = rescue();
    return r && r.attack && (dist(bossEnt()) <= 5 || inBlast(r.attack));
  }
  function inactive() {
    var life = myLife();
    return (mpActive && !isMp()) || (life && (!life.hp || life.safe));
  }
  function lockKey(e) { return e.type === 'gate' ? e.gate.id : e.id; }
  function entTileIdx(e) {
    var tx = e.type === 'minion' ? Math.max(0, Math.min(map.w - 1, Math.floor(e.x))) : e.tx;
    var ty = e.type === 'minion' ? Math.max(0, Math.min(map.h - 1, Math.floor(e.y))) : e.ty;
    return ty * map.w + tx;
  }

  function snapshot() {
    var ids = { taken: [], opened: [], beaten: [], gave: [], powerups: [] }, gates = [], exp = '', i;
    ents.forEach(function (e) {
      if (e.type === 'gem' && e.taken) ids.taken.push(e.id);
      if (e.type === 'chest' && e.opened) ids.opened.push(e.id);
      if ((e.type === 'minion' || e.type === 'boss') && e.beaten) ids.beaten.push(e.id);
      if (e.type === 'patient' && e.gave) ids.gave.push(e.id);
      if (e.type === 'powerup' && e.taken) ids.powerups.push(e.id);
    });
    for (var id in map.gates) if (map.gates[id].open) gates.push(id);
    for (i = 0; i < fog.explored.length; i++) exp += fog.explored[i] ? '1' : '0';
    var g8 = map.gates && map.gates['8'];
    var bossNeed = map.bossNeed != null ? map.bossNeed : (g8 && g8.cfg ? g8.cfg.need : 20);
    return {
      v: 1, levelId: map.levelId || 'asylum', seed: map.seed || 0,
      mutator: map.mutator || cfg.mutator || 'standard',
      bossNeed: bossNeed,
      gems: gems, hints: hints, clock: clock, x: player.x, y: player.y, ids: ids, gates: gates,
      exit: exitEnt().open, explored: exp, clear: fog.clearAll,
      shieldCount: shieldCount, combo: combo, maxCombo: maxCombo,
      runRight: runRight, runWrong: runWrong, runBossHits: runBossHits
    };
  }
  function writeSave() {
    if (mpActive || state === 'loading' || state === 'title' || state === 'win') return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) { /* 忽略 */ }
  }
  function readSave() {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      return s && s.v === 1 && s.ids ? s : null;
    } catch (e) { return null; }
  }
  function getSaveSummary() {
    var s = readSave();
    if (!s) return null;
    var lvId = s.levelId || 'asylum';
    var mutId = validMutator(s.mutator);
    var bNeed = s.bossNeed;
    if (bNeed == null) {
      if (map && map.levelId === lvId && validMutator(map.mutator) === mutId && (lvId !== 'random' || (map.seed | 0) === (s.seed | 0))) {
        bNeed = map.bossNeed;
      } else {
        try {
          var parsed = EG.parseMap(lvId, s.seed || 1001, { mutator: mutId });
          bNeed = parsed && parsed.bossNeed != null ? parsed.bossNeed : 20;
        } catch (e) { bNeed = 20; }
      }
    }
    return {
      levelId: lvId,
      levelName: levelNameOf(lvId),
      mutator: mutId,
      mutatorName: mutatorLabel(mutId),
      gems: s.gems || 0,
      bossNeed: bNeed || 20
    };
  }
  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 忽略 */ }
  }
  function applySave(s) {
    resetWorld();
    var set = {};
    ['taken', 'opened', 'beaten', 'gave', 'powerups'].forEach(function (k) {
      (s.ids[k] || []).forEach(function (id) { set[id] = 1; });
    });
    ents.forEach(function (e) {
      if (!set[e.id]) return;
      if (e.type === 'gem' || e.type === 'powerup') e.taken = true;
      else if (e.type === 'chest') e.opened = true;
      else if (e.type === 'minion' || e.type === 'boss') e.beaten = true;
      else if (e.type === 'patient') e.gave = true;
    });
    (s.gates || []).forEach(function (id) { if (map.gates[id]) map.gates[id].open = true; });
    exitEnt().open = !!s.exit;
    gems = s.gems || 0;
    myGems = gems;
    hints = s.hints || 0;
    clock = s.clock || 0;
    shieldCount = Math.max(0, Math.min(2, s.shieldCount | 0));
    combo = Math.max(0, s.combo | 0);
    maxCombo = Math.max(combo, s.maxCombo | 0);
    runRight = Math.max(0, s.runRight | 0);
    runWrong = Math.max(0, s.runWrong | 0);
    runBossHits = Math.max(0, s.runBossHits | 0);
    player.x = s.x;
    player.y = s.y;
    var ziSave = Math.floor(player.y) * map.w + Math.floor(player.x);
    if (ziSave >= 0 && ziSave < map.zoneOf.length) zoneNow = map.zoneOf[ziSave];
    for (var i = 0; i < fog.explored.length && i < s.explored.length; i++) fog.explored[i] = s.explored.charAt(i) === '1' ? 1 : 0;
    if (s.clear) fog.revealAll();
    rebuild();
    if (fog && fog.invalidate) fog.invalidate();
  }

  /* ---------- 新手引导（3 步自动推进） ---------- */
  function onboardDone() {
    try { return !!localStorage.getItem(ONBOARD_KEY); } catch (e) { return true; }
  }
  function markOnboardDone() {
    onboardStep = 0;
    try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (e) { /* 忽略 */ }
    if (UI.onboard) UI.onboard('');
  }
  function showOnboardStep(stepNum) {
    onboardStep = stepNum;
    if (!UI.onboard) return;
    var isTouchHint = touch || !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (stepNum === 1) {
      UI.onboard(isTouchHint
        ? '1/3 左半屏拖摇杆或点地移动，点 ⚡ 疾跑'
        : '1/3 WASD/方向键或点地移动，Shift 疾跑');
    } else if (stepNum === 2) {
      UI.onboard('2/3 集宝石开铁门，绕背小兵可 🥷 偷袭');
    } else if (stepNum === 3) {
      onboardStep3T = 0;
      var hasPortal = false, pi;
      for (pi = 0; pi < ents.length; pi++) if (ents[pi].type === 'portal') { hasPortal = true; break; }
      if (hasPortal) {
        UI.onboard(isTouchHint
          ? '3/3 点 🔦 探照扩视野，善用 🌀 传送阵与道具'
          : '3/3 按 Q 探照扩视野，善用 🌀 传送阵与道具');
      } else {
        UI.onboard(isTouchHint
          ? '3/3 点 🔦 探照扩视野，路上的护盾、雷达和疾风靴都能捡'
          : '3/3 按 Q 探照扩视野，路上的护盾、雷达和疾风靴都能捡');
      }
    } else {
      UI.onboard('');
    }
  }
  function startOnboardingIfNeeded() {
    onboardMoved = 0;
    onboardStep3T = 0;
    if (onboardDone()) {
      onboardStep = 0;
      if (UI.onboard) UI.onboard('');
      return;
    }
    showOnboardStep(1);
  }
  function advanceOnboard(eventKind) {
    if (!onboardStep) return;
    if (onboardStep === 1 && (eventKind === 'move' || eventKind === 'dash')) {
      showOnboardStep(2);
    } else if (onboardStep === 2 && (eventKind === 'gem' || eventKind === 'gate' || eventKind === 'chest' || eventKind === 'minion')) {
      showOnboardStep(3);
    } else if (onboardStep === 3 && (eventKind === 'flare' || eventKind === 'portal' || eventKind === 'powerup' || eventKind === 'timeout')) {
      markOnboardDone();
    }
  }

  /* ---------- 特效：震屏、飘字、粒子 ---------- */
  function addShake(mag) {
    shakeMag = Math.min(18, Math.max(shakeMag, mag || 4));
  }
  function microHitstop() {
    hitstopT = Math.max(hitstopT, 0.06);
    flashT = Math.max(flashT, 0.06);
    addShake(7);
  }
  function addFloat(wx, wy, text, col, ttl) {
    var p = WP(wx, wy);
    var yOff = isMp() ? 86 : 62;
    floats.push({
      x: p[0], y: p[1] - yOff, vy: -36,
      text: text, col: col || '#ffe08a', t: 0, ttl: ttl || 1.25
    });
  }
  function burst(x, y, ci) {
    var p = WP(x, y, 24), cols = ['#5fd0c0', '#f29bb5', '#f2c84b', '#9b8cd6'];
    for (var i = 0; i < 12; i++) {
      var a = Math.random() * 6.2832, v = 40 + Math.random() * 90;
      sparks.push({ x: p[0], y: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.7, max: 0.7, r: 3 + Math.random() * 4, col: cols[(ci + i) % 4] });
    }
  }
  function spawnTrail(x, y, isBoots) {
    var p = WP(x, y, 8);
    var cols = isBoots ? ['#ffd95a', '#ffffff', '#f29bb5'] : ['#fbf5e6', '#ffe08a', '#8ef2e6'];
    for (var i = 0; i < 2; i++) {
      var ox = (Math.random() - 0.5) * 14, oy = (Math.random() - 0.5) * 7;
      sparks.push({
        x: p[0] + ox, y: p[1] + oy,
        vx: (Math.random() - 0.5) * 24, vy: -18 - Math.random() * 24,
        life: 0.36, max: 0.36, r: 2.2 + Math.random() * 2.2,
        col: cols[(Math.random() * cols.length) | 0]
      });
    }
  }

  /* ---------- 世界 ---------- */
  function exitEnt() {
    for (var i = 0; i < ents.length; i++) if (ents[i].type === 'exit') return ents[i];
    return null;
  }
  function bossEnt() {
    for (var i = 0; i < ents.length; i++) if (ents[i].type === 'boss') return ents[i];
    return null;
  }
  function findEntById(id) {
    for (var i = 0; i < ents.length; i++) if (ents[i].id === id) return ents[i];
    return null;
  }
  function initMinionState(e) {
    e.x = e.tx + 0.5;
    e.y = e.ty + 0.5;
    e.homeX = e.x;
    e.homeY = e.y;
    e.pIdx = (e.patrol && e.patrol.length > 1) ? 1 : 0;
    e.pDir = 1;
    e.pauseT = 0;
    e.alert = 0;
    e.spotted = false;
    e.chasing = false;
    e.walk = (e.tx * 1.7 + e.ty) % 6.28;
    e.dazzleT = 0;
    if (e.patrol && e.patrol.length >= 2) {
      var dx = e.patrol[1].x - e.patrol[0].x, dy = e.patrol[1].y - e.patrol[0].y;
      var l = Math.sqrt(dx * dx + dy * dy) || 1;
      e.fx = dx / l;
      e.fy = dy / l;
    } else {
      e.fx = 1;
      e.fy = 0;
    }
  }
  function resetWorld(spawnPt, skinId, playerName) {
    ents = [];
    entAt = {};
    dyn = new Uint8Array(map.w * map.h);
    sight = new Uint8Array(map.w * map.h);
    var i, e, ng = 0, nc = 0;
    for (i = 0; i < map.ents.length; i++) {
      e = map.ents[i];
      e.x = e.tx + 0.5;
      e.y = e.ty + 0.5;
      e.taken = false; e.opened = false; e.beaten = false; e.gave = false; e.talk = 0;
      if (e.type === 'exit') e.open = false;
      if (e.type === 'gem') { e.ci = (e.tx * 3 + e.ty * 5) % 4; e.seed = e.tx * 31 + e.ty; ng++; }
      if (e.type === 'chest') nc++;
      if (e.type === 'minion') initMinionState(e);
      ents.push(e);
      entAt[e.ty * map.w + e.tx] = e;
    }
    for (var id in map.gates) map.gates[id].open = false;
    var sp = spawnPt || map.start;
    player = {
      x: sp.x, y: sp.y, flip: false, back: false, walk: 0, moving: false, mood: '',
      skin: skinId || 'yellow', name: playerName || ''
    };
    gems = 0; myGems = 0; hints = 0; clock = 0;
    gemTotal = ng + nc * 2;
    bubbles = [];
    sparks = [];
    floats = [];
    pings = [];
    zoneNow = -1;
    path = null; goal = null; bumpT = 0; stuckT = 0;
    dashT = 0; dashCd = 0;
    flareT = 0; flareCd = 0;
    skillUiT = 0; trailT = 0;
    shieldCount = 0; radarT = 0; bootsT = 0;
    portalCool = 0; portalRestPos = null;
    combo = 0; maxCombo = 0;
    runRight = 0; runWrong = 0; runBossHits = 0;
    spBossHp = 6; spBossMaxHp = 6; spBossPhase = 1; spQuizHearts = 0;
    mpBossHp = 6; mpBossMaxHp = 6; mpBossPhase = 1;
    inBossQuiz = false;
    shakeMag = 0; camGlideT = 0;
    entityLocks = {};
    locking = false;
    gate8Sent = false;
    gate8SentAt = 0;
    leaveCool = {};
    moraleT = 0;
    hitstopT = 0;
    flashT = 0;
    camLookX = 0;
    camLookY = 0;
    bossMusicLatched = false;
    minionRepathT = 0;
    lastMinionRelay = {};
    clearJoy();
    rebuild();
    syncSkillsUI();
  }

  /* 动态阻挡与视线阻挡（铁门、宝箱、Boss、病人、出口；小兵动态巡逻不写入 dyn） */
  function rebuild() {
    var W = map.w, i;
    dyn.fill(0);
    for (i = 0; i < W * map.h; i++) sight[i] = (map.tiles[i] === 0 || map.tiles[i] === 2) ? 1 : 0;
    ents.forEach(function (e) {
      var idx = e.ty * W + e.tx, t = e.type;
      if (t === 'gate') { if (!e.gate.open) { dyn[idx] = 1; sight[idx] = 1; } }
      else if (t === 'chest') { if (!e.opened) dyn[idx] = 1; }
      else if (t === 'boss') { if (!e.beaten) dyn[idx] = 1; }
      else if (t === 'patient') dyn[idx] = 1;
      else if (t === 'exit') { if (!e.open) { dyn[idx] = 1; sight[idx] = 1; } }
    });
  }

  /* ---------- 地图加载与分块缓存 ---------- */
  function mapKey(levelId, seed, mutator) {
    return (levelId || 'asylum') + '|' + (levelId === 'random' ? (seed | 0) : 0) + '|' + validMutator(mutator);
  }
  function loadMap(levelId, seed, mutator, done) {
    if (typeof mutator === 'function') {
      done = mutator;
      mutator = cfg.mutator;
    }
    var mut = validMutator(mutator);
    var key = mapKey(levelId, seed, mut);
    if (map && loadedKey === key && Object.keys(chunks).length) {
      if (done) done();
      return;
    }
    var prevState = state;
    state = 'loading';
    var seq = ++loadSeq;
    map = EG.parseMap(levelId, seed, { mutator: mut });
    fog = new EG.Fog(map);
    chunks = {};
    loadedKey = key;
    var CH = A.CH, list = [], ncx = Math.ceil(map.w / CH), ncy = Math.ceil(map.h / CH), i = 0;
    for (var cy = 0; cy < ncy; cy++) for (var cx = 0; cx < ncx; cx++) list.push([cx, cy]);
    UI.loading(0.08);
    function stepChunk() {
      if (seq !== loadSeq) return;
      var t0 = Date.now();
      while (i < list.length && Date.now() - t0 < 30) {
        var c = list[i++];
        chunks[c[0] + ',' + c[1]] = A.renderChunk(map, c[0], c[1]);
      }
      UI.loading(0.1 + 0.85 * i / list.length);
      if (i < list.length) setTimeout(stepChunk, 0);
      else setTimeout(function () {
        if (seq !== loadSeq) return;
        UI.loading(1);
        if (state === 'loading') state = prevState;
        if (done) done();
      }, 30);
    }
    stepChunk();
  }

  /* ---------- 碰撞、视线与寻路 ---------- */
  function circleHits(x, y, r) {
    var W = map.w, H = map.h;
    var x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
        var i = ty * W + tx;
        if (!map.solid[i] && !dyn[i]) continue;
        var cx = x < tx ? tx : (x > tx + 1 ? tx + 1 : x), cy = y < ty ? ty : (y > ty + 1 ? ty + 1 : y);
        var dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy < r * r) return true;
      }
    }
    return false;
  }
  function hits(x, y) {
    var life = myLife();
    if (life && !life.hp && !life.downUntil) return x < 1 || y < 1 || x >= map.w - 1 || y >= map.h - 1;
    return circleHits(x, y, 0.27);
  }
  function minionHits(x, y) { return circleHits(x, y, 0.24); }
  function losClear(x0, y0, x1, y1) {
    var W = map.w, H = map.h;
    var dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy);
    var n = Math.max(1, Math.ceil(d * 5));
    for (var i = 1; i < n; i++) {
      var t = i / n;
      var tx = Math.floor(x0 + dx * t), ty = Math.floor(y0 + dy * t);
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false;
      if (sight[ty * W + tx]) return false;
    }
    return true;
  }
  function lineFree(x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.15);
    for (var i = 1; i <= n; i++) {
      var t = i / n;
      if (hits(x0 + dx * t, y0 + dy * t)) return false;
    }
    return true;
  }
  function walkable(i) { return !map.solid[i] && !dyn[i]; }
  function findPath(goals, targetEnt) {
    var W = map.w, H = map.h, s = Math.floor(player.y) * W + Math.floor(player.x);
    var isGoal = {}, k;
    for (k = 0; k < goals.length; k++) isGoal[goals[k]] = 1;
    var prev = new Int32Array(W * H), q = [s], qi = 0, found = -1;
    for (k = 0; k < prev.length; k++) prev[k] = -1;
    prev[s] = s;
    while (qi < q.length) {
      var c = q[qi++];
      if (isGoal[c]) { found = c; break; }
      var cx = c % W, cy = (c / W) | 0;
      for (k = 0; k < 4; k++) {
        var nx = cx + NB[k][0], ny = cy + NB[k][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        var n = ny * W + nx;
        if (prev[n] >= 0 || map.solid[n]) continue;
        if (dyn[n]) {
          var ge = entAt[n];
          var allowGate = !!(targetEnt && targetEnt.type === 'gate' && targetEnt.tx === nx && targetEnt.ty === ny
            && ge && ge.type === 'gate' && ge.gate && !ge.gate.open);
          if (!allowGate) continue;
        }
        prev[n] = c;
        q.push(n);
      }
    }
    if (found < 0) return null;
    var out = [], c2 = found;
    while (c2 !== s) { out.push(c2); c2 = prev[c2]; }
    out.reverse();
    return out;
  }
  function setPath(p, e) {
    if (!p) { UI.toast('现在过不去，先打开铁门吧'); return; }
    path = p.length ? p : null;
    goal = e;
    if (!path && e) trigger(e, false);
  }
  function goToTile(tx, ty) {
    var W = map.w, H = map.h, goals = [], r, x, y, i;
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
    var life = myLife();
    if (life && !life.hp && !life.downUntil) {
      if (tx && ty && tx < W - 1 && ty < H - 1) setPath([ty * W + tx], null);
      return;
    }
    if (walkable(ty * W + tx)) goals.push(ty * W + tx);
    for (r = 1; r <= 3 && !goals.length; r++) {
      for (y = ty - r; y <= ty + r; y++) {
        for (x = tx - r; x <= tx + r; x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          if (Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r) continue;
          i = y * W + x;
          if (walkable(i)) goals.push(i);
        }
      }
    }
    if (!goals.length) return;
    setPath(findPath(goals), null);
  }
  function goToEnt(e, quiet) {
    var W = map.w, goals = [];
    var etx = Math.max(0, Math.min(W - 1, Math.floor(e.x)));
    var ety = Math.max(0, Math.min(map.h - 1, Math.floor(e.y)));
    var i = ety * W + etx;
    if (e.type === 'exit' && rescue()) return setPath(findPath([i]), e);
    if (e.type === 'gate' && e.gate && !e.gate.open) goals.push(i);
    else if (walkable(i)) goals.push(i);
    for (var k = 0; k < 4; k++) {
      var x = etx + NB[k][0], y = ety + NB[k][1];
      if (x < 0 || y < 0 || x >= W || y >= map.h) continue;
      i = y * W + x;
      if (walkable(i)) goals.push(i);
    }
    var pth = findPath(goals, e);
    if (quiet) {
      if (!pth) { path = null; goal = null; return; }
      path = pth.length ? pth : null;
      goal = e;
      if (e.type === 'minion') { e._aimX = e.x; e._aimY = e.y; }
      if (!path) trigger(e, false);
      return;
    }
    setPath(pth, e);
    if (goal && goal.type === 'minion') { goal._aimX = goal.x; goal._aimY = goal.y; }
  }

  /* ---------- 主动技能 ---------- */
  function cdScale() {
    var meta = map && map.mutatorMeta;
    var s = meta && typeof meta.cdScale === 'number' ? meta.cdScale : 1;
    return (isFinite(s) && s > 0) ? s : 1;
  }
  function scaledDashMax() { return DASH_CD * cdScale(); }
  function scaledFlareMax() { return FLARE_CD * cdScale(); }
  function syncSkillsUI() {
    if (!UI || typeof UI.skills !== 'function') return;
    UI.skills({
      dashCd: Math.max(0, dashCd),
      dashMax: scaledDashMax(),
      dashActive: dashT > 0,
      flareCd: Math.max(0, flareCd),
      flareMax: scaledFlareMax(),
      flareActive: flareT > 0
    });
  }
  function useDash() {
    if (state !== 'play' || UI.busy() || inactive()) return false;
    var life = myLife();
    if (dashCd > 0 || (life && life.carrying)) return false;
    audioUnlock();
    dashT = DASH_DUR;
    dashCd = scaledDashMax();
    sfx('dash');
    spawnTrail(player.x, player.y, false);
    addFloat(player.x, player.y, '⚡ 疾跑！', '#8ef2e6', 0.9);
    advanceOnboard('dash');
    syncSkillsUI();
    return true;
  }
  function useFlare() {
    if (state !== 'play' || UI.busy() || inactive()) return false;
    if (flareCd > 0) return false;
    audioUnlock();
    flareT = FLARE_DUR;
    flareCd = scaledFlareMax();
    sfx('ping');
    burst(player.x, player.y, 2);
    addFloat(player.x, player.y, '🔦 提灯探照！', '#ffe08a', 1.1);
    advanceOnboard('flare');
    syncSkillsUI();
    return true;
  }

  /* ---------- 传送阵与强化道具 ---------- */
  function warpPortal(e) {
    if (!e || portalCool > 0) return false;
    var ci = e.pairId === 'B' ? 3 : 0;
    burst(e.x, e.y, ci);
    player.x = e.targetX;
    player.y = e.targetY;
    path = null;
    goal = null;
    portalCool = 2.4;
    portalRestPos = { x: player.x, y: player.y };
    camGlideT = 0.65;
    burst(player.x, player.y, ci);
    sfx('portal');
    addShake(3.5);
    addFloat(player.x, player.y, '🌀 空间传送！', e.pairId === 'B' ? '#d4b8ff' : '#8ef2e6', 1.3);
    var zi = map.zoneOf[Math.floor(player.y) * map.w + Math.floor(player.x)];
    if (zi >= 0 && zi !== zoneNow) {
      zoneNow = zi;
      UI.banner(map.zones[zi].name);
    }
    if (isMp()) {
      player.mood = 'happy';
      Net.sendMove(movePayload(false), true);
    }
    advanceOnboard('portal');
    refreshObjective();
    return true;
  }

  function applyPowerupEffect(power, wx, wy) {
    var px = wx != null ? wx : player.x, py = wy != null ? wy : player.y;
    player.mood = 'happy';
    moodT = 1.4;
    sfx('powerup');
    if (power === 'shield') {
      if (shieldCount >= 2) {
        hints++;
        burst(px, py, 0);
        addFloat(px, py, '💡 +1', '#ffe08a', 1.35);
        UI.toast('🛡️ 护盾已满，转化为 +1 提示卡！');
      } else {
        shieldCount = Math.min(2, shieldCount + 1);
        burst(px, py, 0);
        addFloat(px, py, '🛡️ 护盾 ×' + shieldCount, '#6ec4ff', 1.35);
        UI.toast('🛡️ 获得护盾！可抵挡一次答错扣血（当前 ×' + shieldCount + '）');
      }
    } else if (power === 'radar') {
      radarT = radarT > 0 ? Math.min(16, radarT + RADAR_DUR) : RADAR_DUR;
      burst(px, py, 0);
      addFloat(px, py, '📡 透视雷达 ' + Math.ceil(radarT) + 's！', '#56d49b', 1.35);
      UI.toast('📡 雷达启动！视野扩大，小地图透视全图宝藏');
    } else {
      bootsT = bootsT > 0 ? Math.min(20, bootsT + BOOTS_DUR) : BOOTS_DUR;
      burst(px, py, 2);
      addFloat(px, py, '⚡ 疾风靴 ' + Math.ceil(bootsT) + 's！', '#ffd95a', 1.35);
      UI.toast('⚡ 疾风靴启动！移速提升 38%');
    }
    advanceOnboard('powerup');
    refreshObjective();
  }

  function collectPowerup(e) {
    if (!e || e.taken) return false;
    if (isMp()) {
      if (e._pwWait && T < e._pwWait) return false;
      e._pwWait = T + 1.2;
      Net.completeEntity({ entityId: e.id, kind: 'powerup', power: e.power });
      return true;
    }
    e.taken = true;
    applyPowerupEffect(e.power, e.x, e.y);
    writeSave();
    return true;
  }

  /* ---------- 巡逻小兵 AI 与潜行偷袭 ---------- */
  function isStealthAmbush(e) {
    if (!e || e.type !== 'minion' || e.beaten) return false;
    if ((e.alert || 0) >= 0.6) return false;
    var dx = player.x - e.x, dy = player.y - e.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.01) return true;
    var dot = (dx * (e.fx || 1) + dy * (e.fy || 0)) / d;
    return dot < CONE_COS;
  }

  function steerFacing(e, tx, ty, rate) {
    var cur = Math.atan2(e.fy || 0, e.fx || 1);
    var dst = Math.atan2(ty, tx);
    var diff = dst - cur;
    while (diff > Math.PI) diff -= 6.283185;
    while (diff < -Math.PI) diff += 6.283185;
    var next = cur + diff * Math.min(1, rate);
    e.fx = Math.cos(next);
    e.fy = Math.sin(next);
  }

  function moveMinionStep(e, dx, dy, stepDist) {
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.001) return false;
    var vx = dx / d, vy = dy / d, mv = Math.min(d, stepDist);
    var ox = e.x, oy = e.y;
    if (!minionHits(e.x + vx * mv, e.y)) e.x += vx * mv;
    if (!minionHits(e.x, e.y + vy * mv)) e.y += vy * mv;
    return (e.x !== ox || e.y !== oy);
  }

  function relayMinion(e, st) {
    if (!isMp() || !Net || typeof Net.sendMinionAlert !== 'function') return;
    if (lastMinionRelay[e.id] === st) return;
    lastMinionRelay[e.id] = st;
    Net.sendMinionAlert(e.id, st, e.x, e.y);
  }

  function updateMinions(dt) {
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.type !== 'minion' || e.beaten) continue;
      if (e.dazzleT > 0) e.dazzleT = Math.max(0, e.dazzleT - dt);
      var inGrace = !!(leaveCool[e.id] && T < leaveCool[e.id]);
      var dx = player.x - e.x, dy = player.y - e.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var dot = d > 0.01 ? ((dx * (e.fx || 1) + dy * (e.fy || 0)) / d) : 1;
      var los = d <= 4.6 ? losClear(e.x, e.y, player.x, player.y) : false;
      if (flareT > 0 && e.dazzleT <= 0 && d <= 4.5 && (e.chasing || (e.alert || 0) >= 0.2)) {
        if (e.spotted || e.chasing) relayMinion(e, 'lost');
        e.dazzleT = 2.2;
        e.alert = 0;
        e.chasing = false;
        e.spotted = false;
        addFloat(e.x, e.y, '✨ 致盲！', '#fff6c8', 1.1);
        sfx('dazzle');
        burst(e.x, e.y, 2);
      }
      if (e.dazzleT > 0) {
        e.alert = 0;
        e.chasing = false;
        e.spotted = false;
      }
      var inCone = e.dazzleT <= 0 && !inGrace && d <= CONE_RANGE && dot >= CONE_COS && los;
      var homeDist = Math.sqrt((e.x - e.homeX) * (e.x - e.homeX) + (e.y - e.homeY) * (e.y - e.homeY));

      if (inCone) {
        var fillRate = d < 1.85 ? 3.2 : 1.75;
        if (dashT > 0) fillRate *= 0.3;
        e.alert = Math.min(1, (e.alert || 0) + dt * fillRate);
        if (e.alert >= 1 && !e.spotted) {
          e.spotted = true;
          e.chasing = true;
          sfx('alert');
          addShake(4);
          addFloat(e.x, e.y, '❗ 发现你了！', '#ff5263', 1.25);
          relayMinion(e, 'spotted');
        }
      } else if (e.dazzleT <= 0) {
        if (!inGrace && e.chasing && d < 4.2 && los && homeDist < 4.5) {
          e.alert = Math.max(0.65, (e.alert || 0) - dt * 0.25);
        } else {
          e.chasing = false;
          e.alert = Math.max(0, (e.alert || 0) - dt * (inGrace ? 1.6 : 0.65));
          if (e.alert < 0.25 && e.spotted) {
            e.spotted = false;
            relayMinion(e, 'lost');
          }
        }
      }

      var baseSpd = e.patrolSpeed || 0.95;
      if (e.chasing && !inGrace && homeDist < 4.5 && d > 0.15) {
        steerFacing(e, dx / d, dy / d, dt * 9);
        if (moveMinionStep(e, dx, dy, baseSpd * 1.55 * dt)) e.walk += dt * 11;
      } else {
        e.chasing = false;
        if (e.patrol && e.patrol.length >= 2) {
          if (e.pauseT > 0) {
            e.pauseT -= dt;
          } else {
            var wp = e.patrol[e.pIdx];
            var pdx = wp.x - e.x, pdy = wp.y - e.y, pd = Math.sqrt(pdx * pdx + pdy * pdy);
            if (pd < 0.08) {
              e.x = wp.x;
              e.y = wp.y;
              if (e.pIdx >= e.patrol.length - 1) { e.pDir = -1; e.pauseT = 0.4; }
              else if (e.pIdx <= 0) { e.pDir = 1; e.pauseT = 0.4; }
              e.pIdx = Math.max(0, Math.min(e.patrol.length - 1, e.pIdx + e.pDir));
            } else {
              steerFacing(e, pdx / pd, pdy / pd, dt * 8);
              var moved = moveMinionStep(e, pdx, pdy, baseSpd * dt);
              if (moved) e.walk += dt * 7;
              else {
                e.pDir = -e.pDir;
                e.pIdx = Math.max(0, Math.min(e.patrol.length - 1, e.pIdx + e.pDir));
                e.pauseT = 0.25;
              }
            }
          }
        }
      }
    }
  }

  /* ---------- 互动 ---------- */
  function reach(e) {
    if (e.type === 'boss') return 1.6;
    if (e.type === 'gem' || e.type === 'powerup') return 0.62;
    if (e.type === 'portal') return 0.85;
    if (e.type === 'exit') return 0.75;
    if (e.type === 'minion') return isStealthAmbush(e) ? 1.25 : 1.02;
    if (e.type === 'gate') return 1.02;
    return 1.2;
  }
  function canUse(e) {
    switch (e.type) {
      case 'gem': case 'powerup': return !e.taken;
      case 'chest': return !e.opened;
      case 'minion': case 'boss': return !e.beaten;
      case 'gate': return !e.gate.open;
      case 'exit': return e.open;
      case 'portal': case 'patient': case 'sign': return true;
    }
    return false;
  }
  function dist(e) {
    var dx = e.x - player.x, dy = e.y - player.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function nearest() {
    var best = null, bd = 1e9;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (!canUse(e)) continue;
      if (e.type === 'portal' && portalCool > 0) continue;
      var d = dist(e);
      if (d < reach(e) && d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function entH(e) {
    switch (e.type) {
      case 'gate': return 70;
      case 'chest': return 48;
      case 'sign': return 86;
      case 'patient': return 62;
      case 'exit': return 84;
      case 'boss': return 96;
      case 'minion': return 60;
      case 'portal': return 78;
      case 'powerup': return 48;
    }
    return 60;
  }
  var ENC = {
    altar:  { icon: '🔮', title: '复活祭坛', need: 3, hearts: 0, tier: 'easy', kinds: ['en2zh', 'pic', 'zh2en'], winText: '点亮祭坛！', reward: '点继续，召回伙伴' },
    gem:    { icon: '💎', title: '单词宝石', need: 1, hearts: 0, tier: 'easy', kinds: ['en2zh', 'en2zh', 'zh2en', 'zh2en', 'pic', 'listen'], winText: '宝石到手！', reward: '', quickWin: true },
    chest:  { icon: '📦', title: '宝箱', need: 2, hearts: 3, tier: 'normal', kinds: ['spell', 'spell', 'en2zh', 'zh2en'], winText: '宝箱打开了！', reward: '获得 2 颗宝石和 1 张提示卡' },
    minion: { icon: '🕵️', title: '怪盗小兵', need: 3, hearts: 3, tier: 'hard', kinds: ['spell', 'en2zh', 'listen', 'zh2en', 'fill', 'pic'], winText: '小兵逃跑了！', reward: '路让开了，继续前进吧' },
    gate:   { icon: '🚪', title: '铁门', need: 3, hearts: 3, tier: 'normal', kinds: ['en2zh', 'zh2en', 'spell', 'listen', 'pic'], winText: '咔哒——门开了！', reward: '' },
    boss:   { icon: '🎩', title: '怪盗', need: 6, hearts: 3, tier: 'boss', boss: true, kinds: ['sort', 'sort', 'spell', 'en2zh', 'zh2en', 'listen'], winText: '怪盗被抓住了！', reward: '大宝石到手！出口已经打开，回门厅离开吧' }
  };

  function startEncounter(e, kind, mpBossInfo, ambush) {
    var c = ENC[kind], title = c.title, need = c.need, reward = c.reward, tier = c.tier || 'normal';
    var icon = c.icon;
    if (kind === 'gate') {
      title = e.gate.cfg.name;
      need = e.gate.cfg.q;
      reward = e.gate.cfg.tip || '';
      tier = e.gate.id === '1' ? 'easy' : 'normal';
    }
    if (kind === 'minion' && ambush) {
      icon = '🥷';
      title = '🥷 潜行偷袭 · 怪盗小兵';
      need = 2;
      tier = 'normal';
      reward = '偷袭得手，小兵落荒而逃！';
      addFloat(e.x, e.y, '🥷 偷袭成功！', '#5fd0c0', 1.35);
      burst(e.x, e.y, 0);
      relayMinion(e, 'ambush');
    }
    if (kind === 'chest' && e.golden) reward = '✨ 黄金宝箱！+3💎 +2💡';
    var coopBoss = !!(isMp() && kind === 'boss');
    if (rescue() && kind === 'chest') reward += '，并恢复 2 心';
    if (kind === 'altar') title += ' · ' + e.name;
    var lk = lockKey(e);
    if (kind === 'boss') {
      inBossQuiz = true;
      if (!isMp()) {
        spBossMaxHp = need;
        spBossHp = need;
        spBossPhase = 1;
        spQuizHearts = c.hearts || 0;
      }
    }
    state = 'quiz';
    keys = {};
    path = null; goal = null;
    clearJoy();
    sfx(ambush ? 'crit' : 'click');
    setMusicMode(desiredMusicMode());
    var bossPhaseInit = isMp()
      ? (mpBossInfo && mpBossInfo.bossPhase ? mpBossInfo.bossPhase : mpBossPhase)
      : spBossPhase;
    UI.encounter({
      icon: icon, title: title, need: need, hearts: rescue() ? 0 : c.hearts, kinds: c.kinds, boss: c.boss,
      combat: !!rescue() && (kind === 'minion' || kind === 'boss'),
      tier: tier,
      ambush: !!ambush,
      quickWin: !!c.quickWin,
      bossPhase: bossPhaseInit,
      coopBoss: coopBoss,
      bossHp: coopBoss ? (mpBossInfo && mpBossInfo.bossHp != null ? mpBossInfo.bossHp : mpBossHp) : spBossHp,
      bossMaxHp: coopBoss ? (mpBossInfo && mpBossInfo.bossMaxHp != null ? mpBossInfo.bossMaxHp : mpBossMaxHp) : spBossMaxHp,
      entityId: e.id,
      winText: c.winText, reward: reward,
      onEnd: function (r) {
        if (kind === 'boss') inBossQuiz = false;
        if (state === 'quiz') state = 'play';
        setMusicMode(desiredMusicMode());
        if (!r.win && (kind === 'minion' || kind === 'boss')) nudgeAway(e);
        if (isMp()) {
          if (kind === 'boss') {
            if (!e.beaten) Net.unlock(e.id);
            if (!r.win) {
              player.mood = 'sad'; moodT = 1.6;
              leaveCool[e.id] = T + 1.8;
              if (r.left) UI.toast('暂时退后休整，随时回来再战怪盗！');
            }
          } else if (r.win) {
            if (kind === 'minion' && ambush) grantAmbushBonus(e, true);
            Net.completeEntity({
              entityId: lk,
              kind: kind,
              gateId: kind === 'gate' ? e.gate.id : undefined,
              gateNeed: kind === 'gate' ? (e.gate.cfg.need || 0) : 0
            });
            advanceOnboard(kind);
          } else {
            Net.unlock(lk);
            player.mood = 'sad'; moodT = 1.6;
            leaveCool[e.id] = T + 1.8;
            if (r.left) UI.toast('先离开一会儿，等会儿再来');
          }
          return;
        }
        if (r.win) {
          win(e, kind, ambush);
        } else {
          if (kind === 'boss') { spBossHp = spBossMaxHp; spBossPhase = 1; }
          player.mood = 'sad';
          moodT = 1.6;
          leaveCool[e.id] = T + 1.8;
          if (r.left) UI.toast('先离开一会儿，等会儿再来');
        }
        writeSave();
      }
    });
  }

  function encounter(e, kind) {
    var ambush = (kind === 'minion') && isStealthAmbush(e);
    if (!isMp()) {
      startEncounter(e, kind, null, ambush);
      return;
    }
    var lk = lockKey(e);
    var existing = entityLocks[lk];
    if (kind !== 'boss' && existing && existing.playerId !== Net.selfId) {
      if (T > lockToastT) {
        lockToastT = T + 1.4;
        UI.toast('🔒 ' + existing.name + ' 正在挑战，先去别处看看吧');
      }
      return;
    }
    if (locking) return;
    locking = true;
    path = null; goal = null;
    if (kind === 'boss' && rescue()) Net.sendMove(movePayload(false), true);
    var caught = !!rescue() && kind === 'minion' && e.chasing && !ambush;
    Net.tryLock(lk, kind, caught || undefined).then(function (res) {
      locking = false;
      if (state !== 'play' || inactive()) {
        if (res && res.ok) Net.unlock(lk);
        return;
      }
      if (!res || !res.ok) {
        if (res && res.reason === 'locked') UI.toast('🔒 ' + (res.byName || '队友') + ' 正在答题中');
        else if (res && res.reason === 'already_done') UI.toast('这个目标已经被队友完成了！');
        else UI.toast('暂时无法互动，请重试');
        return;
      }
      if (kind === 'boss') {
        mpBossHp = res.bossHp != null ? res.bossHp : mpBossHp;
        mpBossMaxHp = res.bossMaxHp != null ? res.bossMaxHp : mpBossMaxHp;
        if (res.bossPhase != null) mpBossPhase = res.bossPhase;
      }
      startEncounter(e, kind, res, ambush);
    });
  }

  function nudgeAway(e) {
    if (!e || !player) return;
    var dx = player.x - e.x, dy = player.y - e.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = dx / len, ny = dy / len;
    var tx = player.x + nx * 0.35, ty = player.y + ny * 0.35;
    if (!hits(tx, ty)) { player.x = tx; player.y = ty; }
    else if (!hits(player.x + nx * 0.35, player.y)) player.x += nx * 0.35;
    else if (!hits(player.x, player.y + ny * 0.35)) player.y += ny * 0.35;
  }
  function grantAmbushBonus(e, mpLocalOnly) {
    dashCd = 0;
    flareCd = 0;
    syncSkillsUI();
    burst(e.x, e.y, 0);
    addFloat(e.x, e.y, '🥷 完美偷袭！技能刷新！', '#5fd0c0', 1.4);
    if (mpLocalOnly) return;
    var stealth = !!(map && (map.mutator === 'stealth' || (map.mutatorMeta && map.mutatorMeta.ambushBonusGems)));
    if (stealth) {
      gems++;
      myGems++;
      addFloat(e.x, e.y - 0.35, '+1 💎', '#5fd0c0', 1.25);
    } else {
      hints++;
      addFloat(e.x, e.y - 0.35, '+1 💡', '#ffe08a', 1.25);
    }
    refreshObjective();
  }
  function openGate(gt) {
    gt.open = true;
    sfx('gate');
    burst(gt.x, gt.y, 1);
    addShake(4);
    addFloat(gt.x, gt.y, '🚪 ' + gt.cfg.name + '开启！', '#ffe08a', 1.3);
    UI.toast(gt.cfg.name + '打开了！');
    advanceOnboard('gate');
    rebuild();
    if (fog && fog.invalidate) fog.invalidate();
    refreshObjective();
  }
  function win(e, kind, wasAmbush) {
    player.mood = 'happy';
    moodT = 1.8;
    if (kind === 'gem') {
      e.taken = true; gems++; myGems++;
      sfx('gem'); burst(e.x, e.y, e.ci);
      addFloat(e.x, e.y, '💎 +1', '#5fd0c0', 1.15);
      UI.toast('💎 宝石 +1');
    } else if (kind === 'chest') {
      e.opened = true;
      if (e.golden) {
        gems += 3; myGems += 3; hints += 2;
        sfx('chest'); burst(e.x, e.y, 2);
        addFloat(e.x, e.y, '✨ 黄金宝箱！+3💎 +2💡', '#ffd95a', 1.45);
        UI.toast('✨ 黄金宝箱！+3💎 +2💡');
      } else {
        gems += 2; myGems += 2; hints++;
        sfx('chest'); burst(e.x, e.y, 2);
        addFloat(e.x, e.y, '💎 +2　💡 +1', '#ffd95a', 1.3);
        UI.toast('💎 宝石 +2　💡 提示卡 +1');
      }
    } else if (kind === 'minion') {
      e.beaten = true;
      sfx('gate'); burst(e.x, e.y, 3);
      if (wasAmbush) grantAmbushBonus(e, false);
      else addFloat(e.x, e.y, '✨ 小兵逃跑了！', '#d4b8ff', 1.2);
    } else if (kind === 'gate') {
      openGate(e.gate);
    } else if (kind === 'boss') {
      e.beaten = true;
      exitEnt().open = true;
      fog.revealAll();
      sfx('win'); burst(e.x, e.y, 2);
      addShake(9);
      addFloat(e.x, e.y, '🎩 怪盗落网！', '#ffd95a', 1.6);
      UI.banner('出口已打开！快回门厅逃离！');
      setMusicMode('escape');
    }
    advanceOnboard(kind);
    rebuild();
    refreshObjective();
  }
  var PATIENT_LINES = ['I feel scared!', 'Where is my cap?', 'Thank you!', 'Be careful!'];
  function rescueTarget() {
    var r = rescue(), closest = null, ghost = null;
    for (var id in peers) {
      var p = peers[id], life = r.lives[id];
      if (!life || life.hp || life.carriedBy || p.offline) continue;
      if (life.downUntil) {
        if (Object.values(r.lives).some(function (l) { return l.aid && l.aid.id === id; })) continue;
        if (!closest || dist(p) < dist(closest)) closest = p;
      } else if (!ghost && r.left && !entityLocks['altar:' + id]) ghost = p;
    }
    if (closest) return { peer: closest, point: closest, action: '救援', icon: '🆘' };
    if (ghost) return { peer: ghost, point: map.start, action: '复活', icon: '🔮' };
    return null;
  }

  function carry() {
    var life = myLife();
    if (state !== 'play' || !life || inactive() || life.aid || locking) return;
    var t = rescueTarget();
    if (!life.carrying && (!t || t.point === map.start || dist(t.point) > 1.55)) return;
    path = null; goal = null;
    Net.sendMove(movePayload(false), true);
    Net.send(life.carrying ? { type: 'drop' } : { type: 'carry', targetId: t.peer.id });
  }

  function interact() {
    if (state !== 'play') return;
    var life = myLife();
    if (life && !life.hp) {
      Net.sendPing(player.x, player.y, zoneNow, '🆘', life.downUntil ? '快来救我' : '请去出生点复活我');
      return;
    }
    if (inactive() || (life && life.aid)) return;
    if (life && life.carrying) {
      carry();
      Net.send({ type: 'aid', targetId: life.carrying });
      return;
    }
    var t = life && rescueTarget();
    if (t && dist(t.point) <= 1.55) {
      path = null; goal = null;
      Net.sendMove(movePayload(false), true);
      if (t.point === map.start) encounter({ id: 'altar:' + t.peer.id, type: 'altar', name: t.peer.name }, 'altar');
      else Net.send({ type: 'aid', targetId: t.peer.id });
      return;
    }
    trigger(nearest(), false);
  }

  function trigger(e, isAuto) {
    if (!e || state !== 'play' || inactive() || dodging()) return;
    var life = myLife();
    if (life && (life.aid || life.carrying) && e.type !== 'minion') return;
    if (life && isAuto && e.type !== 'minion' && e.type !== 'exit') {
      var target = rescueTarget();
      if (target && dist(target.point) <= 1.55) return;
      if (e.type === 'boss' && life.protectedUntil > Net.serverNow()) return;
    }
    if (isAuto && leaveCool[e.id] && T < leaveCool[e.id]) return;
    var t = e.type;
    if (t === 'powerup') { collectPowerup(e); return; }
    if (t === 'portal') {
      if (isAuto && portalRestPos) {
        var rdx = player.x - portalRestPos.x, rdy = player.y - portalRestPos.y;
        if (rdx * rdx + rdy * rdy <= 0.72 * 0.72) return;
      }
      warpPortal(e);
      return;
    }
    if (t === 'gem' || t === 'chest' || t === 'minion' || t === 'boss') { encounter(e, t); return; }
    if (t === 'gate') {
      var gt = e.gate, c = gt.cfg;
      if (c.need && gems < c.need) {
        path = null;
        goal = null;
        bumpT = 0;
        if (!(gateNeedToastT > T)) {
          gateNeedToastT = T + 1.4;
          UI.toast('还差 ' + (c.need - gems) + ' 颗宝石才能打开' + c.name);
          sfx('bad');
          addShake(3);
        }
        return;
      }
      if (!c.q) {
        if (isMp()) {
          Net.completeEntity({ entityId: gt.id, kind: 'gate', gateId: gt.id, gateNeed: c.need || 0 });
        } else {
          openGate(gt);
        }
        return;
      }
      encounter(e, 'gate');
      return;
    }
    if (t === 'exit') {
      if (!e.open) return;
      if (isMp()) {
        if (life) {
          leaveCool[e.id] = T + 0.6;
          Net.sendMove(movePayload(false), true);
        }
        Net.triggerExit();
      }
      else finish();
      return;
    }
    if (t === 'patient') {
      e.talk = 3;
      sfx('hint');
      if (!e.gave) {
        if (isMp()) {
          Net.completeEntity({ entityId: e.id, kind: 'patient' });
        } else {
          e.gave = true; hints++;
          addFloat(e.x, e.y, '💡 提示卡 +1', '#ffe08a', 1.25);
          UI.toast('病人：Thank you! 给你 1 张提示卡 💡');
          refreshObjective();
        }
      } else {
        UI.toast('病人：' + PATIENT_LINES[(Math.random() * PATIENT_LINES.length) | 0]);
      }
      return;
    }
    if (t === 'sign') {
      sfx('click');
      if (e.text) {
        UI.toast(e.text);
      } else {
        var need = map.bossNeed || (map.gates['8'] && map.gates['8'].cfg.need) || 20;
        UI.toast(e.ty < 15 ? '路牌：北边是 Boss 大门，需要 ' + need + ' 颗宝石' : '路牌：探索各房间搜集宝石，注意迷雾里的宝箱、道具和传送阵！');
      }
    }
  }
  function arrive() {
    var e = goal;
    goal = null;
    if (!e || !canUse(e)) return;
    var d = dist(e);
    if (e.type === 'minion') {
      var amb = isStealthAmbush(e);
      if (d < 0.66 || (e.chasing && d < 0.92) || (amb && d < 1.25)) trigger(e, false);
      return;
    }
    if (d < 1.55) trigger(e, false);
  }

  /* ---------- 目标提示与 HUD ---------- */
  function scanTargets() {
    var W = map.w, H = map.h, s = Math.floor(player.y) * W + Math.floor(player.x);
    var dist2 = new Int16Array(W * H), q = [s], qi = 0, k, i;
    for (i = 0; i < dist2.length; i++) dist2[i] = -1;
    dist2[s] = 0;
    var best = null, bd = 1e9, bestGate = null, gd = 1e9;
    while (qi < q.length) {
      var c = q[qi++], cx = c % W, cy = (c / W) | 0, d = dist2[c];
      if (d > bd && d > gd) break;
      for (k = 0; k < 4; k++) {
        var nx = cx + NB[k][0], ny = cy + NB[k][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        var n = ny * W + nx;
        if (dist2[n] >= 0 || map.solid[n]) continue;
        var e = entAt[n];
        if (dyn[n]) {
          if (e && e.type === 'chest' && !e.opened && d + 1 < bd) { bd = d + 1; best = { icon: '📦', x: e.x, y: e.y }; }
          else if (e && e.type === 'gate' && !e.gate.open && d + 1 < gd) { gd = d + 1; bestGate = { icon: '🚪', x: e.x, y: e.y }; }
          continue;
        }
        dist2[n] = d + 1;
        q.push(n);
        if (e && e.type === 'gem' && !e.taken && d + 1 < bd) { bd = d + 1; best = { icon: '💎', x: e.x, y: e.y }; }
      }
    }
    return best || bestGate;
  }
  function currentBuffs() {
    var list = [];
    if (shieldCount > 0) list.push({ kind: 'shield', icon: '🛡️', text: '×' + shieldCount });
    if (radarT > 0) list.push({ kind: 'radar', icon: '📡', text: Math.ceil(radarT) + 's' });
    if (bootsT > 0) list.push({ kind: 'boots', icon: '⚡', text: Math.ceil(bootsT) + 's' });
    if (moraleT > 0) list.push({ kind: 'morale', icon: '💖', text: '💖 鼓舞' });
    return list;
  }
  function mutatorHudText() {
    if (!map || !map.mutator || map.mutator === 'standard') return '';
    if (map.mutator === 'blitz') return '⚡ 极速夺宝';
    return mutatorName(map.mutator) || '';
  }
  function movePayload(moving) {
    return {
      x: player.x, y: player.y, flip: player.flip, back: player.back,
      moving: moving != null ? !!moving : !!player.moving,
      walk: player.walk, mood: player.mood || '', zone: zoneNow,
      buffs: {
        shield: shieldCount,
        fever: combo >= 3,
        boots: bootsT > 0,
        flare: flareT > 0,
        dash: dashT > 0
      }
    };
  }
  function refreshObjective() {
    if (!map || !player) return;
    var g8 = map.gates['8'], need = g8 ? g8.cfg.need : 20, text, icon = '💎', tx = 0, ty = 0, on = false;
    var bs = bossEnt();
    if (bs && bs.beaten) {
      var ex = exitEnt();
      text = '大宝石到手！回门厅，从出口离开';
      icon = '🚪'; tx = ex.x; ty = ex.y; on = true;
    } else if (gems >= need) {
      text = isMp() ? ('宝石集齐！去' + g8.cfg.name + '联手打怪盗（HP ' + mpBossHp + '/' + mpBossMaxHp + '）')
        : ('宝石集齐了！去' + g8.cfg.name + '挑战怪盗');
      icon = '🎩'; tx = g8.x; ty = g8.y; on = true;
    } else {
      text = '收集单词宝石：还差 ' + (need - gems) + ' 颗';
      var t = scanTargets();
      if (t) { icon = t.icon; tx = t.x; ty = t.y; on = true; }
    }
    var r = rescue(), life = myLife(), action = '', urgent = false, danger = false, canCarry = false;
    if (life) {
      var tRes = rescueTarget(), now = Net.serverNow();
      if (!life.hp) {
        on = false;
        action = '求救';
        text = life.downUntil ? (touch ? '爬向同伴，点右下角求救' : '爬向同伴，按 E 求救') :
          (r.left ? '👻 可穿墙探路，等伙伴在出生点复活你' : '👻 复活已用完，帮队友探路吧');
        if (life.carriedBy) text = '🛟 队友正背着你 · 倒计时继续';
      } else if (life.safe) {
        on = false;
        text = '已到出口，离开安全区可折返救人';
      } else if (life.carrying) {
        on = false;
        action = '救援';
        text = touch ? '🛟 背人中 · 减速 30%' : '🛟 减速 30% · R 放下 · E 就地救援';
      } else if (life.aid) {
        text = '🩹 留在身旁 · ' + Math.max(0, (life.aid.until - now) / 1000).toFixed(1) + ' 秒';
        action = '救援中';
        on = false;
      } else if (tRes) {
        var nearby = dist(tRes.point) <= 1.55;
        tx = tRes.point.x; ty = tRes.point.y; on = !nearby; icon = tRes.icon;
        var prompt = nearby ? (touch ? '点右下角' : '按 E ') : (icon === '🔮' ? '回出生点' : '赶去');
        text = icon + ' ' + prompt + tRes.action + ' ' + tRes.peer.name;
        canCarry = nearby && tRes.point !== map.start;
        if (canCarry) text = touch ? '🆘 点救援或背起伙伴' : '🆘 E 救援 · R 背起 ' + tRes.peer.name;
        if (nearby) action = tRes.action;
      }
      if (life.hp && dodging()) {
        danger = inBlast(r.attack);
        text = (r.attack.kind === 'shock' ? '冲击波' : '点名') + (danger ? ' · 快出红圈！' : ' · 圈外安全') +
          (r.attack.follow ? ' 还有一波' : '');
        on = false;
      }
      UI.peers(peerList, Net.selfId, mpMode());
    }
    obj.text = text; obj.icon = icon; obj.tx = tx; obj.ty = ty; obj.on = on;
    var gText = isMp() && mpMode() === 'versus'
      ? ('💎 我的 ' + myGems + ' · 总 ' + gems + '/' + need)
      : ('💎 ' + gems + '/' + need);
    var rText = isMp() && Net.room ? ('👥 ' + Net.room.code + ' · ' + (mpMode() === 'versus' ? '竞速' : '合作')) : null;
    if (r) {
      var remaining = Math.max(0, Math.ceil((r.deadline - now) / 1000));
      urgent = !!r.deadline && remaining <= 30;
      rText = (r.deadline ? '🚪 撤离 ' + remaining + '秒' : '🛟 营救') + ' · 🔮×' + r.left;
    }
    UI.hud({
      life: life, action: action, urgent: urgent, danger: danger, canCarry: canCarry,
      gems: gems,
      gemsText: gText,
      hints: hints,
      obj: text,
      roomText: rText,
      combo: combo,
      fever: combo >= 3,
      buffs: currentBuffs(),
      mutatorText: mutatorHudText(),
      pingMs: isMp() ? mpPingMs : null
    });
  }

  /* ---------- 多人状态同步 ---------- */
  function syncPeersFromRoom(room) {
    if (!room || !Net) return;
    var ps = room.players || [], seen = {};
    peerList = ps.slice();
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (p.id === Net.selfId) {
        if (player) { player.skin = p.skin; player.name = p.name; }
        myGems = p.gems || 0;
        if (mpMode() === 'versus') hints = p.hints || 0;
        continue;
      }
      seen[p.id] = 1;
      var cur = peers[p.id];
      if (!cur) {
        peers[p.id] = {
          id: p.id, name: p.name, skin: p.skin, isHost: !!p.isHost,
          x: p.x, y: p.y, tx: p.x, ty: p.y,
          flip: !!p.flip, back: !!p.back, moving: !!p.moving, walk: p.walk || 0,
          mood: p.mood || '', zone: map.zoneOf[Math.floor(p.y) * map.w + Math.floor(p.x)], status: p.status || 'idle', statusText: p.statusText || '',
          gems: p.gems || 0, offline: !!p.offline, buffs: cur && cur.buffs ? cur.buffs : null
        };
      } else {
        cur.name = p.name; cur.skin = p.skin; cur.isHost = !!p.isHost;
        cur.gems = p.gems || 0; cur.status = p.status || cur.status; cur.statusText = p.statusText || '';
        cur.offline = !!p.offline;
      }
    }
    Object.keys(peers).forEach(function (id) { if (!seen[id]) delete peers[id]; });
    UI.peers(peerList, Net.selfId, mpMode());
  }

  function applyPeerStats(statsList) {
    if (!statsList || !Net) return;
    var mapById = {};
    statsList.forEach(function (s) { mapById[s.id] = s; });
    peerList.forEach(function (p) {
      var s = mapById[p.id];
      if (!s) return;
      p.gems = s.gems; p.hints = s.hints; p.right = s.right; p.wrong = s.wrong;
      p.bossHits = s.bossHits; p.maxCombo = s.maxCombo || 0; p.status = s.status;
      if (p.id === Net.selfId) {
        myGems = s.gems || 0;
        if (mpMode() === 'versus') hints = s.hints || 0;
      } else if (peers[p.id]) {
        peers[p.id].gems = s.gems;
        peers[p.id].status = s.status;
      }
    });
    UI.peers(peerList, Net.selfId, mpMode());
  }

  function applyRemoteWorld(w) {
    if (!w) return;
    var taken = {}, opened = {}, beaten = {}, gave = {}, pwTaken = {};
    (w.taken || []).forEach(function (id) { taken[id] = 1; });
    (w.opened || []).forEach(function (id) { opened[id] = 1; });
    (w.beaten || []).forEach(function (id) { beaten[id] = 1; });
    (w.gave || []).forEach(function (id) { gave[id] = 1; });
    (w.takenPowerups || []).forEach(function (id) { pwTaken[id] = 1; });
    ents.forEach(function (e) {
      if (e.type === 'gem') e.taken = !!taken[e.id];
      else if (e.type === 'powerup') e.taken = !!pwTaken[e.id];
      else if (e.type === 'chest') e.opened = !!opened[e.id];
      else if (e.type === 'minion') e.beaten = !!beaten[e.id];
      else if (e.type === 'boss') e.beaten = !!(beaten[e.id] || beaten.boss || w.exitOpen);
      else if (e.type === 'patient') e.gave = !!gave[e.id];
    });
    for (var gid in map.gates) map.gates[gid].open = (w.gates || []).indexOf(gid) >= 0;
    exitEnt().open = !!w.exitOpen;
    gems = w.gems || 0;
    if (mpMode() !== 'versus') hints = w.hints || 0;
    if (w.rescue) shieldCount = myLife().shield;
    if (w.bossHp != null) mpBossHp = w.bossHp;
    if (w.bossMaxHp != null) mpBossMaxHp = w.bossMaxHp;
    if (w.bossPhase != null) mpBossPhase = w.bossPhase;
    if (w.locks) entityLocks = JSON.parse(JSON.stringify(w.locks));
    if (w.explored && w.explored.length) fog.mergeExplored(w.explored);
    if (w.exitOpen) fog.revealAll();
    rebuild();
    if (fog && fog.invalidate) fog.invalidate();
    refreshObjective();
  }

  function placeMinionOnPatrol(e, elapsed) {
    var pts = e.patrol;
    if (!pts || pts.length < 2 || !isFinite(elapsed) || elapsed <= 0) return;
    var v = e.patrolSpeed || 0.95;
    if (!(v > 0)) return;
    var segs = [], L = 0, i, dx, dy, len;
    for (i = 0; i < pts.length - 1; i++) {
      dx = pts[i + 1].x - pts[i].x;
      dy = pts[i + 1].y - pts[i].y;
      len = Math.sqrt(dx * dx + dy * dy);
      segs.push(len);
      L += len;
    }
    if (L < 0.001) return;
    var forwardT = L / v;
    var cycle = forwardT * 2 + 0.8;
    var phase = elapsed % cycle;
    var goingForward, dist, pausing;
    if (phase < forwardT) {
      goingForward = true; dist = phase * v; pausing = false;
    } else if (phase < forwardT + 0.4) {
      goingForward = true; dist = L; pausing = true;
    } else if (phase < forwardT * 2 + 0.4) {
      goingForward = false; dist = L - (phase - forwardT - 0.4) * v; pausing = false;
    } else {
      goingForward = false; dist = 0; pausing = true;
    }
    if (dist < 0) dist = 0;
    if (dist > L) dist = L;
    var acc = 0, si = 0;
    while (si < segs.length - 1 && acc + segs[si] < dist - 1e-4) { acc += segs[si]; si++; }
    var segLen = segs[si] || 1;
    var t = segLen > 0 ? (dist - acc) / segLen : 0;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    var a = pts[si], b = pts[Math.min(pts.length - 1, si + 1)];
    e.x = a.x + (b.x - a.x) * t;
    e.y = a.y + (b.y - a.y) * t;
    dx = b.x - a.x; dy = b.y - a.y;
    var fl = Math.sqrt(dx * dx + dy * dy) || 1;
    if (goingForward) {
      e.fx = dx / fl; e.fy = dy / fl;
      e.pIdx = Math.min(pts.length - 1, si + 1);
      e.pDir = 1;
    } else {
      e.fx = -dx / fl; e.fy = -dy / fl;
      e.pIdx = si;
      e.pDir = -1;
    }
    if (pausing && dist >= L - 1e-3) {
      e.x = pts[pts.length - 1].x;
      e.y = pts[pts.length - 1].y;
      e.pIdx = Math.max(0, pts.length - 2);
      e.pDir = -1;
      e.pauseT = Math.max(0, (forwardT + 0.4) - phase);
    } else if (pausing) {
      e.x = pts[0].x;
      e.y = pts[0].y;
      e.pIdx = Math.min(pts.length - 1, 1);
      e.pDir = 1;
      e.pauseT = Math.max(0, cycle - phase);
    } else e.pauseT = 0;
  }

  function syncMinionPatrolClock(room) {
    if (!room || !room.world || !Net || typeof Net.serverNow !== 'function') return;
    var started = Number(room.world.startedAt);
    if (!isFinite(started) || started <= 0) return;
    var elapsed = (Net.serverNow() - started) / 1000;
    if (!isFinite(elapsed) || elapsed <= 0.05) return;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.type !== 'minion' || e.beaten) continue;
      if (e.chasing || (e.alert || 0) >= 0.6) continue;
      placeMinionOnPatrol(e, elapsed);
    }
  }

  function restoreBooksIfNeeded() {
    if (savedBooksBackup) {
      Q.setBooks(savedBooksBackup);
      savedBooksBackup = null;
    }
  }

  function startMultiplayerMatch(room) {
    if (!room || !Net) return;
    mpActive = true;
    var rcfg = room.config || {};
    var mut = validMutator(rcfg.mutator);
    if (rcfg.sharedBooks && !Net.isHost() && rcfg.books && rcfg.books.length) {
      if (!savedBooksBackup) savedBooksBackup = Q.books.slice();
      Q.setBooks(rcfg.books);
    } else {
      restoreBooksIfNeeded();
    }
    loadMap(rcfg.levelId || 'asylum', rcfg.seed || 1001, mut, function () {
      var me = Net.self();
      var slot = me ? me.slot : 0;
      var sp = (map.spawns && map.spawns[slot]) || map.start;
      var exploredLen = room.world && room.world.explored ? room.world.explored.length : 0;
      if (me && me.hasMoved && exploredLen > 0 && isFinite(me.x) && isFinite(me.y)) {
        var ti = Math.floor(me.y) * map.w + Math.floor(me.x);
        if (ti >= 0 && ti < map.w * map.h && !map.solid[ti]) sp = { x: me.x, y: me.y };
      }
      resetWorld(sp, me ? me.skin : 'yellow', me ? me.name : '蛋仔');
      zoneNow = map.zoneOf[Math.floor(player.y) * map.w + Math.floor(player.x)];
      fog.reset();
      peers = {};
      syncPeersFromRoom(room);
      applyRemoteWorld(room.world);
      syncMinionPatrolClock(room);
      var p = WP(player.x, player.y);
      cam.x = p[0];
      cam.y = p[1] - 22;
      state = 'play';
      objT = 0;
      UI.hideTitle(true);
      var mLabel = mutatorName(mut);
      UI.banner(map.levelName + (map.levelId === 'random' ? ' #' + map.seed : '') +
        (mLabel ? ' · ' + mLabel : '') + ' · ' + (rcfg.mode === 'versus' ? '竞速夺宝' : rcfg.mode === 'rescue' ? '生死营救' : '合作探险'));
      refreshObjective();
      syncSkillsUI();
      startOnboardingIfNeeded();
      setMusicMode(desiredMusicMode());
      Net.sendMove(movePayload(false), true);
    });
  }

  function addBubble(pid, x, y, text, ttl) {
    bubbles.push({ pid: pid || null, x: x, y: y, text: text, t: 0, ttl: ttl || 3.2 });
  }

  function syncRescue(msg) {
    var before = rescue(), r = msg.rescue, id = Net.selfId;
    Net.room.world.rescue = r;
    var life = r.lives[id], prev = before.lives[id];
    shieldCount = life.shield;
    if (life.carrying) dashT = 0;
    if (prev.carriedBy !== life.carriedBy) {
      path = null; goal = null; keys = {}; clearJoy();
      player.moving = false; player.vx = player.vy = 0;
    }
    if (before.attack && (!r.attack || before.attack.at !== r.attack.at)) {
      before.attack.marks.forEach(function (m) { burst(m.x, m.y, 3); });
      if (dist(bossEnt()) <= 6) {
        sfx('hit');
        if (life.hp && !r.attack && !life.carrying && !life.aid) UI.toast('靠近怪盗继续答题');
      }
    }
    if (r.attack && (!before.attack || before.attack.at !== r.attack.at) && (inBossQuiz || dodging())) {
      if (inBossQuiz) {
        UI.pauseBoss();
        state = 'play'; inBossQuiz = false;
      }
      sfx('alert');
    }
    if (life.shield < prev.shield && state !== 'quiz') addFloat(player.x, player.y, '🛡 抵挡！', '#82eaff', 1.2);
    if (life.hp < prev.hp) {
      addFloat(player.x, player.y, '−1 ❤️', '#ff7888', 1.2);
      addShake(7);
    }
    if (!life.hp && prev.hp) {
      UI.forceCloseQuiz();
      state = 'play'; inBossQuiz = false;
      path = null; goal = null; keys = {}; clearJoy();
      dashT = flareT = 0; combo = 0;
      Net.sendPing(player.x, player.y, zoneNow, '🆘', '我倒下了！');
    }
    if (msg.respawnId === id) {
      player.x = map.start.x; player.y = map.start.y;
      path = null; goal = null;
      Net.sendMove(movePayload(false), true);
    }
    if (life.hp > prev.hp) {
      addFloat(player.x, player.y, '❤️ +' + (life.hp - prev.hp), '#76ffd0', 1.5);
      burst(player.x, player.y, 0);
    }
    peerList.forEach(function (p) {
      var a = before.lives[p.id], b = r.lives[p.id];
      if (!a || !b) return;
      if (a.hp && !b.hp) UI.banner('🆘 ' + p.name + ' 倒地了！');
      else if (!a.hp && b.hp) { sfx('powerup'); UI.banner('💗 ' + p.name + ' 获救！保护 3 秒'); }
      else if (a.downUntil && !b.downUntil) UI.banner('👻 ' + p.name + (r.left ? ' 需要祭坛复活' : ' 变成了幽灵'));
      else if (!a.safe && b.safe) UI.toast('🚪 ' + p.name + ' 已到出口');
    });
    UI.refreshLife();
    refreshObjective();
  }

  function onNetMessage(msg) {
    if (!msg) return;
    if (msg.type === '_reconnecting') {
      if (mpActive && state === 'quiz') {
        UI.forceCloseQuiz();
        state = 'play'; inBossQuiz = false;
      }
      var attempt = msg.attempt || 1, maxA = msg.maxAttempts || 1;
      if (UI.reconnectBanner) UI.reconnectBanner('📡 网络波动，正在自动重连（' + attempt + '/' + maxA + '）…');
      return;
    }
    if (msg.type === '_reconnected') {
      if (UI.reconnectBanner) UI.reconnectBanner('');
      UI.toast('✅ 已重新连接房间！');
      var rr = msg.room || (Net && Net.room);
      if (rr && mpActive && map) {
        syncPeersFromRoom(rr);
        if (rr.world) applyRemoteWorld(rr.world);
        syncMinionPatrolClock(rr);
      }
      return;
    }
    if (msg.type === '_rtt') {
      mpPingMs = (typeof msg.ms === 'number' && isFinite(msg.ms)) ? msg.ms : null;
      return;
    }
    if (msg.type === 'kicked') {
      pendingKickMsg = msg.message || '你已被房主请出房间';
      if (UI.reconnectBanner) UI.reconnectBanner('');
      return;
    }
    if (msg.type === 'error') {
      if (msg.code === 'not_enough_gems') gate8Sent = false;
      UI.mpBusy(false);
      UI.mpError(msg.message || '操作失败');
      UI.toast(msg.message || '联机提示');
      return;
    }
    if (msg.type === '_disconnected') {
      UI.mpBusy(false);
      var kickNote = pendingKickMsg;
      pendingKickMsg = '';
      var wasActive = mpActive;
      mpActive = false;
      inBossQuiz = false;
      peers = {}; peerList = []; entityLocks = {}; locking = false;
      restoreBooksIfNeeded();
      if (UI.reconnectBanner) UI.reconnectBanner('');
      if (wasActive || state === 'play' || state === 'quiz' || kickNote) {
        UI.forceCloseQuiz();
        if (UI.onboard) UI.onboard('');
        state = 'title';
        setMusicMode('title');
        UI.showTitle(getSaveSummary());
        UI.toast(kickNote || '与联机服务器断开连接，已回到标题');
      } else {
        UI.mpError('联机连接已断开');
      }
      return;
    }
    if (msg.type === 'room_joined') {
      UI.mpBusy(false);
      UI.mpError('');
      if (UI.reconnectBanner) UI.reconnectBanner('');
      var r = msg.room;
      if (r.phase === 'playing') {
        if (msg.reconnected && mpActive && map && player) {
          if (r.world.rescue && r.world.rescue.lives[Net.selfId].hp) {
            player.x = Net.self().x; player.y = Net.self().y;
            path = null; goal = null;
          }
          syncPeersFromRoom(r);
          applyRemoteWorld(r.world);
          syncMinionPatrolClock(r);
        } else {
          startMultiplayerMatch(r);
        }
      } else if (r.phase === 'finished' && r.world.rescue && msg.reconnected) {
        mpActive = true;
      } else {
        mpActive = false;
        UI.showMpLobby(r, Net.selfId);
      }
      return;
    }
    if (msg.type === 'room_state') {
      var rm = msg.room;
      if (msg.notice) UI.toast(msg.notice);
      if (rm.phase === 'lobby') {
        if (mpActive || state === 'win' || state === 'play' || state === 'quiz') {
          UI.forceCloseQuiz();
          if (UI.onboard) UI.onboard('');
          mpActive = false;
          inBossQuiz = false;
          peers = {}; entityLocks = {}; locking = false;
          state = 'title';
          setMusicMode('title');
          UI.showTitle(getSaveSummary());
        }
        UI.showMpLobby(rm, Net.selfId);
      } else if (mpActive) {
        syncPeersFromRoom(rm);
        refreshObjective();
        if ((rm.phase === 'finished' || state === 'win') && UI.updateWinHost) {
          UI.updateWinHost(!!(Net && Net.isHost()));
        }
      }
      return;
    }
    if (msg.type === 'game_start') {
      startMultiplayerMatch(msg.room);
      return;
    }
    if (!mpActive) return;

    if (msg.type === 'rescue_state') {
      syncRescue(msg);
    } else if (msg.type === 'player_move') {
      if (msg.id === Net.selfId && myLife() && myLife().carriedBy) {
        player.x = msg.x; player.y = msg.y; zoneNow = msg.zone;
      }
      var pr = peers[msg.id];
      if (pr) {
        pr.tx = msg.x; pr.ty = msg.y;
        pr.flip = !!msg.flip; pr.back = !!msg.back;
        pr.moving = !!msg.moving; pr.mood = msg.mood || ''; pr.zone = msg.zone;
        if (msg.buffs) pr.buffs = msg.buffs;
      }
    } else if (msg.type === 'player_connection') {
      var cid = msg.playerId;
      if (peers[cid]) peers[cid].offline = !!msg.offline;
      peerList.forEach(function (p) { if (p.id === cid) p.offline = !!msg.offline; });
      UI.toast((msg.name || '队友') + (msg.offline ? ' 网络波动，等待重连…' : ' 已回到队伍！'));
      UI.peers(peerList, Net.selfId, mpMode());
    } else if (msg.type === 'peer_minion_alert') {
      var alabel = msg.state === 'ambush'
        ? ('🥷 ' + msg.name + ' 偷袭了小兵！')
        : (msg.state === 'lost' ? ('👀 ' + msg.name + ' 甩掉了小兵') : ('❗ ' + msg.name + ' 被小兵发现了！'));
      UI.toast(alabel, 1800);
      if (isFinite(Number(msg.x)) && isFinite(Number(msg.y))) {
        addBubble(null, 0, 0, alabel, 2.2);
        var lastB = bubbles[bubbles.length - 1];
        if (lastB) {
          var bwp = WP(Number(msg.x), Number(msg.y));
          lastB.x = bwp[0];
          lastB.y = bwp[1] - 70;
          lastB.pid = null;
        }
        pings.push({
          id: msg.playerId, name: msg.name || '队友', skin: msg.skin || 'teal',
          x: Number(msg.x), y: Number(msg.y), zone: -1,
          icon: msg.state === 'ambush' ? '🥷' : '❗',
          text: msg.state === 'ambush' ? '偷袭' : '发现',
          t: 0, ttl: 2.6
        });
        if (pings.length > 8) pings.shift();
      }
    } else if (msg.type === 'fog_delta') {
      if (fog && msg.tiles) fog.mergeExplored(msg.tiles);
    } else if (msg.type === 'player_emote') {
      var label = (msg.icon ? msg.icon + ' ' : '') + (msg.text || '');
      if (msg.id === Net.selfId) {
        var wp = WP(player.x, player.y);
        addBubble('self', wp[0], wp[1] - 84, label, 3.4);
      } else if (peers[msg.id]) {
        var pe = peers[msg.id], pwp = WP(pe.x, pe.y);
        addBubble(msg.id, pwp[0], pwp[1] - 84, label, 3.6);
        var zIdx = (pe.zone >= 0 && map.zones[pe.zone]) ? pe.zone : map.zoneOf[Math.floor(pe.y) * map.w + Math.floor(pe.x)];
        var zName = (zIdx >= 0 && map.zones[zIdx]) ? ('（' + map.zones[zIdx].name + '）') : '';
        UI.toast(msg.name + zName + '：' + label, 2400);
      }
      sfx('click');
    } else if (msg.type === 'player_ping') {
      var px = Number(msg.x), py = Number(msg.y);
      if (isFinite(px) && isFinite(py)) {
        pings.push({
          id: msg.id, name: msg.name || '队友', skin: msg.skin || 'teal',
          x: px, y: py, zone: msg.zone, icon: msg.icon || '📍', text: msg.text || '',
          t: 0, ttl: 7.0
        });
        if (pings.length > 8) pings.shift();
        sfx('ping');
        if (msg.id !== Net.selfId) {
          var pzName = (typeof msg.zone === 'number' && msg.zone >= 0 && map.zones[msg.zone])
            ? ('（' + map.zones[msg.zone].name + '）') : '';
          UI.toast((msg.icon || '📍') + ' ' + msg.name + pzName + ' 发出战术信标：' + (msg.text || '快来看看！'), 2600);
        }
      }
    } else if (msg.type === 'player_cheer') {
      sfx('medal');
      if (msg.players) applyPeerStats(msg.players);
      if (msg.giftHint) {
        if (msg.fromId === Net.selfId && msg.fromHints != null) hints = msg.fromHints;
        if (msg.toId === Net.selfId && msg.toHints != null) hints = msg.toHints;
        refreshObjective();
      }
      var gotMorale = !!(msg.morale && msg.toId === Net.selfId);
      if (gotMorale) moraleT = 3;
      var targetEnt = msg.toId === Net.selfId ? player : peers[msg.toId];
      if (targetEnt) {
        burst(targetEnt.x, targetEnt.y, 1);
        addFloat(targetEnt.x, targetEnt.y,
          gotMorale ? '💖 队友鼓舞！移速提升！' : (msg.giftHint ? '💖💡 收到提示卡！' : '💖 收到应援！'),
          '#f29bb5', gotMorale ? 1.5 : 1.4);
      }
      UI.toast(msg.giftHint
        ? ('💖 ' + msg.fromName + ' 为 ' + msg.toName + ' 应援并赠送 1 张提示卡！')
        : ('💖 ' + msg.fromName + ' 为 ' + msg.toName + ' 加油鼓劲！'), 2400);
    } else if (msg.type === 'player_status') {
      var stNow = msg.status || 'idle';
      var stText = stNow === 'idle' ? '' : (msg.text || '');
      if (peers[msg.id]) {
        peers[msg.id].status = stNow;
        peers[msg.id].statusText = stText;
      }
      peerList.forEach(function (p) {
        if (p.id === msg.id) { p.status = stNow; p.statusText = stText; }
      });
      UI.peers(peerList, Net.selfId, mpMode());
    } else if (msg.type === 'entity_lock') {
      entityLocks[msg.entityId] = { playerId: msg.playerId, name: msg.name, kind: msg.kind };
    } else if (msg.type === 'entity_unlock') {
      delete entityLocks[msg.entityId];
    } else if (msg.type === 'stats_update') {
      applyPeerStats(msg.players);
    } else if (msg.type === 'hints_update') {
      if (mpMode() !== 'versus') {
        hints = msg.hints || 0;
        refreshObjective();
      }
    } else if (msg.type === 'boss_update') {
      mpBossHp = msg.bossHp;
      mpBossMaxHp = msg.bossMaxHp;
      if (msg.bossPhase != null) mpBossPhase = msg.bossPhase;
      applyPeerStats(msg.players);
      var be = bossEnt();
      if (be) {
        burst(be.x, be.y, msg.crit ? 2 : 1);
        if (msg.byId !== Net.selfId) {
          addFloat(be.x, be.y, msg.crit ? ('⚡ ' + msg.byName + ' 暴击 -' + (msg.damage || 2)) : ('-' + (msg.damage || 1)), msg.crit ? '#ffd95a' : '#ff9980', 1.15);
        }
      }
      var note = msg.crit
        ? ('⚡ ' + msg.byName + ' 暴击命中怪盗 (-' + (msg.damage || 2) + ')！剩余 ' + msg.bossHp + '/' + msg.bossMaxHp)
        : ('⚡ ' + msg.byName + ' 命中怪盗！剩余 ' + msg.bossHp + '/' + msg.bossMaxHp);
      UI.syncBossHp(msg.bossHp, msg.bossMaxHp, note, !!msg.defeated, mpBossPhase);
      if (msg.phaseChanged) {
        microHitstop();
        addShake(10);
        sfx('bossPhase');
        if (UI.flashBossPhase) UI.flashBossPhase(mpBossPhase, '💢 怪盗狂暴进入二阶段！连击暴击一举拿下他！');
        if (be) {
          burst(be.x, be.y, 3);
          addFloat(be.x, be.y, '💢 二阶段狂暴！', '#ff4d6d', 1.5);
        }
      }
      if (msg.defeated) {
        if (be) be.beaten = true;
        exitEnt().open = true;
        fog.revealAll();
        rebuild();
        sfx('win');
        addShake(9);
        UI.banner(rescue() ? '🚨 120 秒内全员赶到门厅出口！' : '怪盗被抓住了！快回门厅出口！');
        setMusicMode('escape');
      } else if (!msg.phaseChanged && msg.byId !== Net.selfId) {
        sfx(msg.crit ? 'crit' : 'hit');
        UI.toast(note, 1600);
      }
      refreshObjective();
    } else if (msg.type === 'world_event') {
      var prevOpen = {};
      for (var gk in map.gates) prevOpen[gk] = map.gates[gk].open;
      applyRemoteWorld(msg);
      applyPeerStats(msg.players);
      var isMe = msg.byId === Net.selfId;
      var ent = findEntById(msg.entityId);
      if (msg.kind === 'gem') {
        if (ent) burst(ent.x, ent.y, ent.ci || 0);
        if (isMe) {
          player.mood = 'happy'; moodT = 1.6; sfx('gem');
          if (ent) addFloat(ent.x, ent.y, '💎 +1', '#5fd0c0', 1.1);
          UI.toast('💎 宝石 +1');
        } else UI.toast('💎 ' + msg.byName + ' 拿到 1 颗宝石！', 1500);
      } else if (msg.kind === 'chest') {
        if (ent) burst(ent.x, ent.y, 2);
        if (isMe) {
          player.mood = 'happy'; moodT = 1.8; sfx('chest');
          if (ent && ent.golden) {
            if (ent) addFloat(ent.x, ent.y, '✨ 黄金宝箱！+3💎 +2💡', '#ffd95a', 1.45);
            UI.toast('✨ 黄金宝箱！+3💎 +2💡');
          } else {
            if (ent) addFloat(ent.x, ent.y, '💎 +2　💡 +1', '#ffd95a', 1.25);
            UI.toast('💎 宝石 +2　💡 提示卡 +1');
          }
        } else UI.toast('📦 ' + msg.byName + ' 打开了宝箱！', 1700);
      } else if (msg.kind === 'minion') {
        if (ent) burst(ent.x, ent.y, 3);
        sfx('gate');
        if (!isMe) UI.toast('🕵️ ' + msg.byName + ' 赶跑了怪盗小兵！', 1700);
      } else if (msg.kind === 'gate') {
        var gt = map.gates[msg.gateId];
        if (gt && !prevOpen[msg.gateId]) {
          burst(gt.x, gt.y, 1);
          sfx('gate');
          addShake(4);
          if (msg.gateId === '8') UI.banner(gt.cfg.name + '打开了！');
          else UI.toast('🚪 ' + (isMe ? '' : msg.byName + ' 打开了 ') + gt.cfg.name + (isMe ? '打开了！' : '！'), 2000);
        }
      } else if (msg.kind === 'patient') {
        if (isMe) UI.toast('病人：Thank you! 提示卡 +1 💡');
        else UI.toast('💡 ' + msg.byName + ' 获得了 1 张提示卡！', 1600);
      } else if (msg.kind === 'powerup') {
        if (isMe) {
          applyPowerupEffect(msg.power || (ent && ent.power) || 'shield', ent ? ent.x : player.x, ent ? ent.y : player.y);
        } else if (ent) {
          burst(ent.x, ent.y, 2);
          var pLabel = msg.power === 'shield' ? '🛡️ 护盾' : (msg.power === 'radar' ? '📡 雷达' : '⚡ 疾风靴');
          UI.toast('✨ ' + msg.byName + ' 拾取了 ' + pLabel + '！', 1700);
        }
      }
      refreshObjective();
    } else if (msg.type === 'game_win') {
      if (msg.outcome && state === 'win') return;
      UI.forceCloseQuiz();
      if (UI.onboard) UI.onboard('');
      inBossQuiz = false;
      state = 'win';
      keys = {};
      clearJoy();
      var success = !msg.outcome || msg.outcome === 'all';
      sfx(success ? 'win' : 'bad');
      setMusicMode('title');
      var sec = msg.elapsedSec || Math.max(1, Math.round(clock));
      var mm = Math.floor(sec / 60), ss = sec % 60;
      var sum = Q.summary();
      var myRow = null;
      (msg.leaderboard || []).forEach(function (row) { if (row.id === Net.selfId) myRow = row; });
      var myRight = myRow && myRow.right != null ? myRow.right : runRight;
      var myWrong = myRow && myRow.wrong != null ? myRow.wrong : runWrong;
      var myMaxCombo = myRow && myRow.maxCombo != null ? Math.max(maxCombo, myRow.maxCombo) : maxCombo;
      var myBossHits = myRow && myRow.bossHits != null ? myRow.bossHits : runBossHits;
      var acc = myRow ? myRow.acc : ((myRight + myWrong) ? Math.round(myRight * 100 / (myRight + myWrong)) : 100);
      var evalRes = (Q && typeof Q.evaluateRun === 'function')
        ? Q.evaluateRun({
            elapsedSec: sec,
            gems: msg.teamGems != null ? msg.teamGems : gems,
            gemTotal: gemTotal,
            right: myRight,
            wrong: myWrong,
            maxCombo: myMaxCombo,
            bossHits: myBossHits,
            isMp: true,
            win: success
          })
        : { grade: 'A', gradeTitle: '金牌侦探', newMedals: [] };
      if (evalRes.newMedals && evalRes.newMedals.length) {
        setTimeout(function () { sfx('medal'); }, 420);
      }
      var winner = msg.leaderboard && msg.leaderboard[0];
      var headline = msg.mode === 'versus' && winner
        ? ('🏆 竞速结束！MVP：' + winner.name + '（' + winner.gems + ' 宝石 · ' + winner.bossHits + ' 击）')
        : ('🎉 ' + msg.byName + ' 打开逃生出口，侦探小队全员脱险！');
      var title;
      if (msg.outcome) {
        var escaped = msg.leaderboard.filter(function (row) { return row.safe; }).length;
        title = success ? '🏆 一个都不能少！' : (msg.outcome === 'wipe' ? '💔 小队全员倒地' : (escaped ? '⏳ 部分队员撤离' : '⏳ 撤离超时'));
        headline = '🛟 成功撤离 ' + escaped + '/' + msg.leaderboard.length + ' 人 · ' +
          (success ? '全员平安，营救成功！' : '这次没能一起逃出，再试一次吧！');
      }
      UI.openWin({
        title: title,
        headline: headline,
        time: mm + '分' + (ss < 10 ? '0' : '') + ss + '秒',
        gems: msg.teamGems != null ? msg.teamGems : gems,
        gemTotal: gemTotal,
        acc: acc,
        mastered: sum.mastered,
        total: sum.total,
        wrong: Q.mistakes().slice(0, 24),
        leaderboard: msg.leaderboard,
        selfId: Net.selfId,
        isHost: Net.isHost(),
        grade: success ? evalRes.grade : null,
        gradeTitle: evalRes.gradeTitle,
        newMedals: evalRes.newMedals || [],
        maxCombo: myMaxCombo,
        awards: msg.awards || []
      });
    }
  }

  /* ---------- 操控、转角防卡顿与每帧更新 ---------- */
  function clearJoy() {
    if (joy.pid != null && cv && cv.releasePointerCapture) {
      try { cv.releasePointerCapture(joy.pid); } catch (e) { /* 忽略 */ }
    }
    joy.pid = null;
    joy.down = false;
    joy.active = false;
    joy.dx = 0;
    joy.dy = 0;
    joy.mag = 0;
  }

  function inputDir() {
    var sx = 0, sy = 0;
    if (keys.ArrowLeft || keys.KeyA) sx -= 1;
    if (keys.ArrowRight || keys.KeyD) sx += 1;
    if (keys.ArrowUp || keys.KeyW) sy -= 1;
    if (keys.ArrowDown || keys.KeyS) sy += 1;
    if (sx || sy) {
      var dx = sx + sy, dy = sy - sx, l = Math.sqrt(dx * dx + dy * dy);
      return [dx / l, dy / l];
    }
    if (joy.active && joy.mag > 0.12) {
      /* 将屏幕摇杆方向精确映射到等距世界方向 */
      var wx = joy.dx + joy.dy * 2;
      var wy = joy.dy * 2 - joy.dx;
      var wl = Math.sqrt(wx * wx + wy * wy) || 1;
      var scale = joy.mag >= 0.85 ? 1 : (0.35 + 0.65 * (joy.mag / 0.85));
      return [(wx / wl) * scale, (wy / wl) * scale];
    }
    return null;
  }

  function currentSpeed() {
    var life = myLife();
    if (life && !life.hp) return life.downUntil ? 1.15 : 4.8;
    var sp = 3.9;
    var meta = map && map.mutatorMeta;
    if (meta && typeof meta.speedScale === 'number' && isFinite(meta.speedScale)) sp *= meta.speedScale;
    if (dashT > 0) sp *= 1.55;
    if (bootsT > 0) sp *= 1.38;
    if (combo >= 3) sp *= 1.12;
    if (moraleT > 0) sp *= 1.15;
    if (sp > 7.4) sp = 7.4;
    return life && life.carrying ? sp * 0.7 : sp;
  }

  /* 转角顺滑辅助：单轴被门框/家具角挡住时，向 ±0.35 格内的空隙中心轻柔侧滑 */
  function probeClearAxis(axis, moveDelta, preferSign) {
    var offs = [0.12, 0.24, 0.35];
    var bestSign = 0, bestOff = 1;
    for (var i = 0; i < offs.length; i++) {
      var off = offs[i];
      var okPos = axis === 'x'
        ? !hits(player.x + moveDelta, player.y + off)
        : !hits(player.x + off, player.y + moveDelta);
      var okNeg = axis === 'x'
        ? !hits(player.x + moveDelta, player.y - off)
        : !hits(player.x - off, player.y + moveDelta);
      if (okPos && !okNeg) { bestSign = 1; bestOff = off; break; }
      if (okNeg && !okPos) { bestSign = -1; bestOff = off; break; }
      if (okPos && okNeg) {
        bestSign = preferSign >= 0 ? 1 : -1;
        bestOff = off;
        break;
      }
    }
    return bestSign ? { sign: bestSign, off: bestOff } : null;
  }

  function update(dt) {
    if (mpActive && !isMp()) return;
    var maxSp = currentSpeed();
    var n = Math.max(1, Math.ceil(dt * Math.max(maxSp, 4) / 0.14)), h = dt / n;
    for (var s = 0; s < n && state === 'play'; s++) step(h);
  }

  function step(dt) {
    var W = map.w, dir = inputDir(), vx = 0, vy = 0, i, life = myLife();
    clock += dt;

    /* 技能与增益计时 */
    if (dashT > 0) dashT = Math.max(0, dashT - dt);
    var dashCdWas = dashCd, flareCdWas = flareCd;
    if (dashCd > 0) dashCd = Math.max(0, dashCd - dt);
    if (flareT > 0) flareT = Math.max(0, flareT - dt);
    if (flareCd > 0) flareCd = Math.max(0, flareCd - dt);
    if (dashCdWas > 0 && dashCd <= 0) sfx('ready');
    if (flareCdWas > 0 && flareCd <= 0) sfx('ready');
    if (radarT > 0) radarT = Math.max(0, radarT - dt);
    if (bootsT > 0) bootsT = Math.max(0, bootsT - dt);
    if (moraleT > 0) moraleT = Math.max(0, moraleT - dt);
    if (portalCool > 0) portalCool = Math.max(0, portalCool - dt);
    if (camGlideT > 0) camGlideT = Math.max(0, camGlideT - dt);
    if (gate8Sent && gate8SentAt && T >= gate8SentAt) gate8Sent = false;
    skillUiT -= dt;
    if (skillUiT <= 0) { skillUiT = 0.1; syncSkillsUI(); }
    if (life && life.carriedBy) {
      objT -= dt;
      if (objT <= 0) { objT = 0.25; refreshObjective(); }
      return;
    }

    if (goal && goal.type === 'minion') {
      if (goal.beaten || !canUse(goal)) {
        path = null;
        goal = null;
      } else {
        minionRepathT -= dt;
        var aimDrift = (goal._aimX == null) ? 0 : (Math.abs(goal.x - goal._aimX) + Math.abs(goal.y - goal._aimY));
        if (minionRepathT <= 0 && aimDrift > 0.4) {
          minionRepathT = 0.35;
          goToEnt(goal, true);
          if (state !== 'play') return;
        }
      }
    }

    if (portalRestPos) {
      var pdx0 = player.x - portalRestPos.x, pdy0 = player.y - portalRestPos.y;
      if (pdx0 * pdx0 + pdy0 * pdy0 > 0.72 * 0.72) portalRestPos = null;
    }

    var manual = !!dir;
    if (dir) { vx = dir[0]; vy = dir[1]; path = null; goal = null; }
    else if (path && path.length) {
      var look = Math.min(path.length - 1, 4);
      for (i = look; i >= 1; i--) {
        var c = path[i], cx = (c % W) + 0.5, cy = ((c / W) | 0) + 0.5;
        if (lineFree(player.x, player.y, cx, cy)) { path.splice(0, i); break; }
      }
      var tgt = path[0], tx = (tgt % W) + 0.5, ty = ((tgt / W) | 0) + 0.5;
      var ddx = tx - player.x, ddy = ty - player.y, d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d < 0.12) {
        path.shift();
        if (!path.length) { path = null; arrive(); if (state !== 'play') return; }
      } else { vx = ddx / d; vy = ddy / d; }
    }

    var moveSpd = currentSpeed(), sp = moveSpd * dt, moved = false, blocked = false;
    var wasMoving = player.moving;
    if (vx || vy) {
      var ox = player.x, oy = player.y;
      var wantX = Math.abs(vx) > 0.08, wantY = Math.abs(vy) > 0.08;
      var canX = wantX && !hits(player.x + vx * sp, player.y);
      if (canX) player.x += vx * sp;
      var canY = wantY && !hits(player.x, player.y + vy * sp);
      if (canY) player.y += vy * sp;

      /* 手动移动（键盘/摇杆）遇边角或 1 格门框时自动垂直轻推绕角 */
      if (manual) {
        var nudgeMax = sp * 0.85;
        if (wantX && !canX) {
          var prefY = Math.abs(vy) > 0.1 ? vy : ((Math.floor(player.y) + 0.5) - player.y);
          var pyHelp = probeClearAxis('x', vx * sp, prefY);
          if (pyHelp) {
            var nySlide = player.y + pyHelp.sign * Math.min(pyHelp.off, nudgeMax);
            if (!hits(player.x, nySlide)) {
              player.y = nySlide;
              if (!hits(player.x + vx * sp * 0.5, player.y)) player.x += vx * sp * 0.5;
            }
          }
        }
        if (wantY && !canY) {
          var prefX = Math.abs(vx) > 0.1 ? vx : ((Math.floor(player.x) + 0.5) - player.x);
          var pxHelp = probeClearAxis('y', vy * sp, prefX);
          if (pxHelp) {
            var nxSlide = player.x + pxHelp.sign * Math.min(pxHelp.off, nudgeMax);
            if (!hits(nxSlide, player.y)) {
              player.x = nxSlide;
              if (!hits(player.x, player.y + vy * sp * 0.5)) player.y += vy * sp * 0.5;
            }
          }
        }
      }

      moved = player.x !== ox || player.y !== oy;
      blocked = !moved;
      if (moved) { player.vx = vx; player.vy = vy; }
      var sxs = vx - vy;
      if (sxs > 0.18) player.flip = false; else if (sxs < -0.18) player.flip = true;
      player.back = (vx + vy) < -0.18;
      if (moved) {
        var stepRate = moveSpd / 3.9;
        player.walk += dt * 13 * Math.min(1.5, stepRate);
        stepT -= dt * Math.min(1.45, stepRate);
        if (stepT <= 0) { stepT = 0.3; sfx('step'); }
        if (dashT > 0 || bootsT > 0) {
          trailT -= dt;
          if (trailT <= 0) {
            trailT = 0.055;
            spawnTrail(player.x, player.y, bootsT > 0 && dashT <= 0);
          }
        }
        if (onboardStep === 1) {
          onboardMoved += Math.sqrt((player.x - ox) * (player.x - ox) + (player.y - oy) * (player.y - oy));
          if (onboardMoved >= 1.8) advanceOnboard('move');
        }
      }
    }
    player.moving = moved;
    if (!moved) { player.vx = 0; player.vy = 0; }
    if (path && blocked) {
      stuckT += dt;
      if (stuckT > 0.8) { path = null; goal = null; stuckT = 0; }
    } else stuckT = 0;

    if (isMp() && (moved || wasMoving)) {
      Net.sendMove(movePayload(player.moving), !moved && wasMoving);
    }

    if (inactive()) {
      objT -= dt;
      if (objT <= 0) { objT = 0.25; refreshObjective(); }
      return;
    }

    /* 更新动态巡逻小兵 */
    updateMinions(dt);
    var zi = map.zoneOf[Math.floor(player.y) * W + Math.floor(player.x)];
    if (zi >= 0 && zi !== zoneNow) {
      zoneNow = zi;
      UI.banner(map.zones[zi].name);
    }
    if (life && (life.aid || life.carrying || dodging())) {
      objT -= dt;
      if (objT <= 0) { objT = 0.1; refreshObjective(); }
      if (dodging()) return;
      for (i = 0; i < ents.length; i++) {
        var enemy = ents[i];
        if (enemy.type === 'minion' && !enemy.beaten && enemy.chasing && dist(enemy) < 0.92) {
          trigger(enemy, true); break;
        }
      }
      return;
    }

    /* 自动拾取道具 & 踩踏传送阵 */
    for (i = 0; i < ents.length; i++) {
      var ev = ents[i];
      if (ev.type === 'powerup' && !ev.taken && dist(ev) < 0.62) {
        collectPowerup(ev);
      } else if (ev.type === 'portal' && portalCool <= 0 && dist(ev) < 0.55) {
        trigger(ev, true);
        if (state !== 'play') return;
      }
    }

    var near = nearest(), push = 0;
    if (near && (vx || vy)) {
      var px = near.x - player.x, py = near.y - player.y, pl = Math.sqrt(px * px + py * py) || 1;
      push = (px * vx + py * vy) / pl;
    }
    if (!near || !blocked || push <= 0.5) bumpT = 0;
    if (near) {
      var t = near.type;
      if (t === 'gem' || t === 'boss' || t === 'exit') { trigger(near, true); if (state !== 'play') return; }
      else if (t === 'minion') {
        var md = dist(near);
        if (md < 0.66 || (near.chasing && md < 0.92)) { trigger(near, true); if (state !== 'play') return; }
      }
      else if (goal === near) { goal = null; path = null; trigger(near, false); if (state !== 'play') return; }
      else if (blocked && push > 0.5) {
        bumpT += dt;
        if (bumpT > 0.2) { bumpT = 0; trigger(near, false); if (state !== 'play') return; }
      }
    }

    /* Boss 大门：宝石够了走近自动打开 */
    var g8 = map.gates['8'];
    if (g8 && !g8.open && gems >= g8.cfg.need) {
      var dx8 = g8.x - player.x, dy8 = g8.y - player.y;
      if (dx8 * dx8 + dy8 * dy8 < 3.2) {
        if (isMp()) {
          if (!gate8Sent) {
            gate8Sent = true;
            gate8SentAt = T + 2;
            Net.completeEntity({ entityId: '8', kind: 'gate', gateId: '8', gateNeed: g8.cfg.need });
          }
        } else {
          openGate(g8);
          UI.banner(g8.cfg.name + '打开了！');
        }
      }
    }

    for (i = 0; i < ents.length; i++) if (ents[i].talk > 0) ents[i].talk -= dt;
    if (moodT > 0) { moodT -= dt; if (moodT <= 0) player.mood = ''; }

    if (onboardStep === 3) {
      onboardStep3T += dt;
      if (onboardStep3T >= 14) advanceOnboard('timeout');
    }

    objT -= dt;
    if (objT <= 0) { objT = 0.5; refreshObjective(); }
  }

  function updatePeers(dt) {
    if (!isMp()) return;
    var k = Math.min(1, dt * 12);
    for (var id in peers) {
      var p = peers[id];
      var dx = p.tx - p.x, dy = p.ty - p.y;
      if (dx * dx + dy * dy > 16) { p.x = p.tx; p.y = p.ty; }
      else { p.x += dx * k; p.y += dy * k; }
      if (p.moving || dx * dx + dy * dy > 0.002) p.walk += dt * 13;
    }
  }

  function updateFx(dt) {
    var i, b, s, f, pg;
    for (i = bubbles.length - 1; i >= 0; i--) {
      b = bubbles[i];
      b.t += dt;
      if (b.pid === 'self' && player) {
        var wp = WP(player.x, player.y);
        b.x = wp[0]; b.y = wp[1] - 84;
      } else if (b.pid && peers[b.pid]) {
        var pe = peers[b.pid], pwp = WP(pe.x, pe.y);
        b.x = pwp[0]; b.y = pwp[1] - 84;
      }
      if (b.t >= b.ttl) bubbles.splice(i, 1);
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 160 * dt;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (i = floats.length - 1; i >= 0; i--) {
      f = floats[i];
      f.y += f.vy * dt;
      f.vy *= Math.exp(-dt * 1.5);
      f.t += dt;
      if (f.t >= f.ttl) floats.splice(i, 1);
    }
    for (i = pings.length - 1; i >= 0; i--) {
      pg = pings[i];
      pg.t += dt;
      if (pg.t >= pg.ttl) pings.splice(i, 1);
    }
  }

  /* ---------- 渲染 ---------- */
  function toTile(X, Y) {
    return [(X / (TW / 2) + Y / (TH / 2)) / 2, (Y / (TH / 2) - X / (TW / 2)) / 2];
  }
  function drawGround(vx0, vy0, vx1, vy1) {
    var CH = A.CH, ncx = Math.ceil(map.w / CH), ncy = Math.ceil(map.h / CH);
    for (var cy = 0; cy < ncy; cy++) {
      for (var cx = 0; cx < ncx; cx++) {
        var x0 = cx * CH, y0 = cy * CH, x1 = Math.min(map.w, x0 + CH), y1 = Math.min(map.h, y0 + CH);
        var minX = (x0 - y1) * TW / 2 - 10, maxX = (x1 - y0) * TW / 2 + 10;
        var minY = (x0 + y0) * TH / 2 - 10, maxY = (x1 + y1) * TH / 2 + 10;
        if (maxX < vx0 || minX > vx1 || maxY < vy0 || minY > vy1) continue;
        var c = chunks[cx + ',' + cy];
        if (c) g.drawImage(c.c, c.x, c.y, c.w, c.h);
      }
    }
  }
  function drawFloorOverlays(vx0, vy0, vx1, vy1) {
    var i, W = map.w;
    /* 1. 巡逻小兵视野光锥 */
    if (A.drawVisionCone) {
      for (i = 0; i < ents.length; i++) {
        var e = ents[i];
        if (e.type !== 'minion' || e.beaten) continue;
        var flareSee = flareT > 0 && dist(e) <= 9.5;
        if (!fog.explored[entTileIdx(e)] && !flareSee) continue;
        var p = WP(e.x, e.y);
        if (p[0] < vx0 - 240 || p[0] > vx1 + 240 || p[1] < vy0 - 180 || p[1] > vy1 + 180) continue;
        var p2 = WP(e.x + (e.fx || 1) * CONE_RANGE, e.y + (e.fy || 0) * CONE_RANGE);
        var ang = Math.atan2(p2[1] - p[1], p2[0] - p[0]);
        var rad = Math.sqrt((p2[0] - p[0]) * (p2[0] - p[0]) + (p2[1] - p[1]) * (p2[1] - p[1]));
        A.drawVisionCone(g, p[0], p[1], ang, rad, e.alert || 0);
      }
    }
    /* 2. 点击寻路虚线预览与落点脉冲环 */
    if (state === 'play' && path && path.length) {
      var pts = [WP(player.x, player.y)];
      for (i = 0; i < path.length; i++) {
        var c = path[i];
        pts.push(WP((c % W) + 0.5, ((c / W) | 0) + 0.5));
      }
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.setLineDash([5, 7]);
      g.lineDashOffset = -T * 26;
      g.strokeStyle = 'rgba(43,34,56,0.34)';
      g.lineWidth = 4.2;
      g.beginPath();
      for (i = 0; i < pts.length; i++) { if (i === 0) g.moveTo(pts[i][0], pts[i][1]); else g.lineTo(pts[i][0], pts[i][1]); }
      g.stroke();
      g.strokeStyle = 'rgba(255,232,148,0.82)';
      g.lineWidth = 2.2;
      g.stroke();
      g.restore();

      var destP = goal ? WP(goal.x, goal.y) : pts[pts.length - 1];
      if (A.drawAura) A.drawAura(g, destP[0], destP[1], 'dest', T);
    }
    /* 3. 多人战术信标声呐扩散圈 */
    if (A.drawAura && pings.length) {
      for (i = 0; i < pings.length; i++) {
        var pg = pings[i], pp = WP(pg.x, pg.y);
        A.drawAura(g, pp[0], pp[1], 'ping', pg.t);
      }
    }
  }
  function fadeFor(tx, ty, ptx, pty) {
    var dx = tx - ptx, dy = ty - pty;
    if (dx < 0 || dy < 0 || dx > 1 || dy > 1 || (dx === 0 && dy === 0)) return 1;
    return (dx === 1 && dy === 1) ? 0.3 : 0.5;
  }
  function drawWall(o, ptx, pty) {
    var W = map.w, x = o.x, y = o.y, i = o.i;
    var mask = (x > 0 && map.tiles[i - 1] === 2 && fog.explored[i - 1] ? 1 : 0) |
               (x < W - 1 && map.tiles[i + 1] === 2 && fog.explored[i + 1] ? 2 : 0) |
               (y < map.h - 1 && map.tiles[i + W] === 2 && fog.explored[i + W] ? 4 : 0) |
               (y > 0 && map.tiles[i - W] === 2 && fog.explored[i - W] ? 8 : 0);
    var spr = A.wallSprite(map.wallStyle[i] || 'corridor', mask, S.hash2(x, y, 7) < 0.5 ? 0 : 1, map.levelTheme);
    S.drawSprite(g, spr, o.p + TW / 2, o.py + TH / 2, fog.alpha(i) * fadeFor(x, y, ptx, pty));
  }
  function drawEnt(e, px, py, ptx, pty) {
    var t = e.type, al = fog.alpha(entTileIdx(e)), f = fadeFor(e.tx, e.ty, ptx, pty);
    var boil = Math.floor(T * 5);
    if (t === 'gem') {
      if (e.taken) return;
      var bob = Math.sin(T * 2.6 + e.seed) * 3.5;
      g.save();
      g.globalAlpha = 0.28 * al;
      g.fillStyle = '#1a1030';
      g.beginPath();
      g.ellipse(px, py, 9, 4.5, 0, 0, 6.2832);
      g.fill();
      g.restore();
      S.drawSprite(g, A.gemSprite(e.ci, (Math.floor(T * 6) + e.seed) % 3), px, py - 16 - bob, al);
    } else if (t === 'powerup') {
      if (e.taken) return;
      var pbob = Math.sin(T * 3.1 + e.tx * 7 + e.ty) * 3.5;
      g.save();
      g.globalAlpha = 0.28 * al;
      g.fillStyle = '#1a1030';
      g.beginPath();
      g.ellipse(px, py, 10, 5, 0, 0, 6.2832);
      g.fill();
      g.restore();
      if (A.powerupSprite) {
        S.drawSprite(g, A.powerupSprite(e.power, (Math.floor(T * 6) + e.tx) % 3), px, py - 18 - pbob, al);
      }
    } else if (t === 'portal') {
      if (A.portalSprite) {
        S.drawSprite(g, A.portalSprite(e.pairId, (Math.floor(T * 6) + e.tx) % 3), px, py, al);
      }
    } else if (t === 'chest') {
      S.drawSprite(g, A.chestSprite(e.opened, !!e.golden), px, py, al * f);
    } else if (t === 'gate') {
      var gv = 'normal';
      if (e.gate && e.gate.id === '8') gv = 'boss';
      else if (e.gate && e.gate.id === '7') gv = 'garden';
      else if (e.gate && e.gate.id === '9') gv = 'secret';
      S.drawSprite(g, A.gateSprite(e.dir, e.gate.open, gv), px, py, al);
    } else if (t === 'exit') {
      S.drawSprite(g, A.exitSprite(e.open), px, py, al);
    } else if (t === 'lamp' || t === 'sign') {
      S.drawSprite(g, A.propSprite(t, (e.tx + e.ty) % 2), px, py, al * f);
    } else if (t === 'minion') {
      if (e.beaten) return;
      var mFlip = ((e.fx || 1) - (e.fy || 0)) < -0.1;
      A.drawEgg(g, px, py - Math.abs(Math.sin(e.walk || T * 3)) * 2.6, {
        scale: 0.92, seed: 11 + e.tx, boil: boil, hat: 'beanie', mask: true,
        stripes: (e.alert || 0) >= 0.8 ? '#c43b55' : '#6a4fa0',
        body: '#b9aee6',
        flip: mFlip, walk: e.walk || (T * 3), mood: (e.alert || 0) >= 0.8 ? 'scared' : 'happy'
      });
    } else if (t === 'boss') {
      if (e.beaten) return;
      var activeBossPhase = isMp() ? mpBossPhase : spBossPhase;
      if (activeBossPhase === 2 && A.drawAura) {
        A.drawAura(g, px, py, 'bossRage', T);
      }
      A.drawEgg(g, px, py - Math.abs(Math.sin(T * (activeBossPhase === 2 ? 4 : 2))) * (activeBossPhase === 2 ? 3.5 : 2), {
        scale: 1.5, seed: 21, boil: boil, hat: 'tophat', mask: true,
        cape: activeBossPhase === 2 ? '#a82654' : '#6a4fa0',
        mustache: true, monocle: true,
        body: activeBossPhase === 2 ? '#e2c2ea' : '#c9c2e8',
        flip: player.x < e.x, mood: 'happy'
      });
    } else if (t === 'patient') {
      A.drawEgg(g, px, py, {
        scale: 0.95, seed: 31, boil: boil, hat: 'cap', stripes: '#8fc3e8', body: '#f1e7d0',
        flip: player.x < e.x, mood: e.talk > 0 ? 'happy' : 'scared', blink: (T % 3.4) < 0.12
      });
    } else if (t.indexOf('prop:') === 0) {
      S.drawSprite(g, A.propSprite(t.slice(5), (e.tx * 7 + e.ty * 3) % 3), px, py, al * f);
    }
  }
  function drawNameTag(x, y, name, skinId, statusText) {
    if (!name) return;
    var sk = Net ? Net.skinOf(skinId) : { body: '#ffd95a' };
    g.save();
    g.font = 'bold 12px ' + EG.FONT;
    var label = statusText ? (name + ' · ' + statusText) : name;
    var w = Math.min(180, g.measureText(label).width + 22), h = 20;
    var x0 = x - w / 2, y0 = y - h;
    g.fillStyle = 'rgba(251,245,230,0.92)';
    g.strokeStyle = EG.INK;
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect ? g.roundRect(x0, y0, w, h, 8) : g.rect(x0, y0, w, h);
    g.fill();
    g.stroke();
    g.fillStyle = sk.body;
    g.beginPath();
    g.arc(x0 + 9, y0 + h / 2, 4, 0, 6.2832);
    g.fill();
    g.stroke();
    S.text(g, label, x + 5, y0 + h / 2 + 0.5, { size: 12, color: EG.INK });
    g.restore();
  }
  function drawRescuePlayer(life, p, x, y) {
    if (!life) return false;
    if (life.carriedBy) return true;
    if (life.hp) {
      if (life.protectedUntil > Net.serverNow()) A.drawAura(g, x, y, 'shield', T);
      if (life.carrying) {
        var rider = life.carrying === Net.selfId ? player : peers[life.carrying];
        if (rider) {
          var side = p.flip ? 1 : -1, skin = Net.skinOf(rider.skin);
          g.save();
          g.translate(x + side * 14, y - 26 - (p.moving ? Math.abs(Math.sin(p.walk)) * 3 : 0));
          g.rotate(side * 0.56);
          A.drawEgg(g, 0, 0, { scale: 0.74, seed: 7, hat: 'detective', shadow: false,
            body: skin.body, scarf: skin.scarf, foot: skin.foot, mood: 'sad', blink: true });
          g.restore();
        }
      }
      return false;
    }
    var down = life.downUntil, sk = Net.skinOf(p.skin);
    g.save();
    g.translate(x, y - (down ? 8 : 22 + Math.sin(T * 3) * 5));
    if (down) g.rotate(-1.1);
    else g.globalAlpha = 0.5;
    A.drawEgg(g, 0, 0, { scale: 0.85, seed: 7, boil: Math.floor(T * 5), hat: 'detective',
      body: sk.body, scarf: sk.scarf, foot: sk.foot, mood: 'sad', blink: !!down, walk: 0 });
    g.restore();
    var status = down ? '🆘 ' + Math.max(0, Math.ceil((down - Net.serverNow()) / 1000)) + '秒' : '👻';
    drawNameTag(x, y - (down ? 46 : 76), p.name, p.skin, status);
    return true;
  }
  function drawPlayer(px, py) {
    if (drawRescuePlayer(myLife(), player, px, py)) return;
    if (combo >= 3 && A.drawAura) A.drawAura(g, px, py, 'fever', T);
    var sk = Net ? Net.skinOf(player.skin) : { body: '#ffd95a', scarf: '#e8705a', pack: '#b07a4a', foot: '#e0a53a' };
    A.drawEgg(g, px, py - (player.moving ? Math.abs(Math.sin(player.walk)) * 2.5 : 0), {
      scale: 1, seed: 7, boil: Math.floor(T * 5.5), hat: 'detective',
      body: sk.body, scarf: sk.scarf, foot: sk.foot, lantern: true, pack: sk.pack,
      flip: player.flip, facing: player.back ? 'back' : 'front', walk: player.moving ? player.walk : 0,
      blink: (T % 3.1) < 0.12, mood: player.mood
    });
    if (shieldCount > 0 && A.drawAura) A.drawAura(g, px, py, 'shield', T);
    if (isMp() && player.name) drawNameTag(px, py - 58, player.name, player.skin, myLife() && myLife().carrying ? '🛟' : '');
  }
  function drawPeer(p, px, py) {
    var r = rescue();
    if (r && drawRescuePlayer(r.lives[p.id], p, px, py)) return;
    var bf = p.buffs || {};
    if (bf.fever && A.drawAura) A.drawAura(g, px, py, 'fever', T);
    var sk = Net ? Net.skinOf(p.skin) : { body: '#6fd4c4', scarf: '#f2b84b', pack: '#588c82', foot: '#4aa89a' };
    A.drawEgg(g, px, py - (p.moving ? Math.abs(Math.sin(p.walk)) * 2.5 : 0), {
      scale: 1, seed: 19 + (p.id.charCodeAt(2) || 1), boil: Math.floor(T * 5.5), hat: 'detective',
      body: sk.body, scarf: sk.scarf, foot: sk.foot, lantern: true, pack: sk.pack,
      flip: p.flip, facing: p.back ? 'back' : 'front', walk: p.moving ? p.walk : 0,
      blink: ((T + 1.3) % 3.3) < 0.12, mood: p.mood
    });
    if (bf.shield && A.drawAura) A.drawAura(g, px, py, 'shield', T);
    if (bf.boots && p.moving) {
      p._bootN = (p._bootN || 0) + 1;
      if (p._bootN % 4 === 0) spawnTrail(p.x, p.y, true);
    }
    var tag = p.offline ? '离线' : (p.statusText || (p.status === 'boss' ? '🎩' : (p.status === 'quiz' ? '💭' : '')));
    if (r && r.lives[p.id] && r.lives[p.id].carrying) tag = '🛟';
    drawNameTag(px, py - 58, p.name, p.skin, tag);
  }
  function drawSprites(vx0, vy0, vx1, vy1) {
    var W = map.w, H = map.h, list = drawList, i, x, y, idx;
    list.length = 0;
    var a = toTile(vx0, vy0), b = toTile(vx1, vy0), c = toTile(vx0, vy1), d = toTile(vx1, vy1);
    var tx0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0], d[0])) - 1);
    var tx1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0], d[0])) + 5);
    var ty0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1], d[1])) - 1);
    var ty1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1], d[1])) + 5);
    var ptx = Math.floor(player.x), pty = Math.floor(player.y);
    for (y = ty0; y <= ty1; y++) {
      for (x = tx0; x <= tx1; x++) {
        idx = y * W + x;
        if (map.tiles[idx] !== 2 || !fog.explored[idx]) continue;
        var px = (x - y) * TW / 2, py = (x + y) * TH / 2;
        if (px < vx0 - 60 || px > vx1 + 60 || py < vy0 - 10 || py > vy1 + 130) continue;
        list.push({ d: x + y + 1, k: 0, x: x, y: y, i: idx, p: px, py: py });
      }
    }
    for (i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (!fog.explored[entTileIdx(e)]) continue;
      var q = WP(e.x, e.y);
      if (q[0] < vx0 - 70 || q[0] > vx1 + 70 || q[1] < vy0 - 20 || q[1] > vy1 + 170) continue;
      list.push({ d: e.x + e.y, k: 1, e: e, p: q[0], py: q[1] });
    }
    if (isMp()) {
      for (var pid in peers) {
        var pr = peers[pid];
        var pq = WP(pr.x, pr.y);
        if (pq[0] < vx0 - 90 || pq[0] > vx1 + 90 || pq[1] < vy0 - 40 || pq[1] > vy1 + 160) continue;
        list.push({ d: pr.x + pr.y, k: 3, pr: pr, p: pq[0], py: pq[1] });
      }
    }
    var pp = WP(player.x, player.y);
    list.push({ d: player.x + player.y, k: 2, p: pp[0], py: pp[1] });
    list.sort(function (m, n) { return m.d - n.d; });
    for (i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.k === 0) drawWall(o, ptx, pty);
      else if (o.k === 1) drawEnt(o.e, o.p, o.py, ptx, pty);
      else if (o.k === 3) drawPeer(o.pr, o.p, o.py);
      else drawPlayer(o.p, o.py);
    }
  }
  function collectLights(vx0, vy0, vx1, vy1, shx, shy) {
    lights.length = 0;
    function add(wx, wy, r, a, color, pulse, pulseSpeed) {
      var L = {
        x: (wx - cam.x) * zoom + vw / 2 + shx,
        y: (wy - cam.y) * zoom + vh / 2 + shy,
        r: r * zoom,
        a: a
      };
      if (color) L.color = color;
      if (pulse) L.pulse = pulse;
      if (pulseSpeed) L.pulseSpeed = pulseSpeed;
      lights.push(L);
    }
    var flick = 0.93 + 0.07 * Math.sin(T * 9) * Math.sin(T * 5.3);
    var p = WP(player.x, player.y);
    if (flareT > 0) {
      add(p[0], p[1] - 24, 310, 1.0, '#ffe49e', 0.11, 5.0);
    } else {
      add(p[0], p[1] - 24, combo >= 3 ? 230 : 190, 0.95 * flick, combo >= 3 ? '#ffe08a' : null, combo >= 3 ? 0.07 : 0);
    }
    if (isMp()) {
      for (var pid in peers) {
        var pr = peers[pid], pp = WP(pr.x, pr.y);
        if (pp[0] < vx0 - 200 || pp[0] > vx1 + 200 || pp[1] < vy0 - 200 || pp[1] > vy1 + 200) continue;
        add(pp[0], pp[1] - 24, 175, 0.9 * flick);
      }
    }
    var activeBossPhase = isMp() ? mpBossPhase : spBossPhase;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i], t = e.type;
      if (!fog.explored[entTileIdx(e)]) continue;
      var q = WP(e.x, e.y);
      if (q[0] < vx0 - 140 || q[0] > vx1 + 140 || q[1] < vy0 - 60 || q[1] > vy1 + 200) continue;
      if (t === 'lamp') add(q[0], q[1] - 62, 125, 0.85);
      else if (t === 'gem' && !e.taken) add(q[0], q[1] - 16, 48, 0.62, null, 0.08);
      else if (t === 'portal') add(q[0], q[1] - 28, 96, 0.86, e.pairId === 'B' ? '#a88de8' : '#5fd0c0', 0.11, 3.8);
      else if (t === 'powerup' && !e.taken) {
        var pcol = e.power === 'shield' ? '#6ec4ff' : (e.power === 'radar' ? '#56d49b' : '#ffd95a');
        add(q[0], q[1] - 20, 72, 0.74, pcol, 0.1, 4.2);
      }
      else if (t === 'exit') add(q[0], q[1] - 30, e.open ? 135 : 84, e.open ? 0.95 : 0.5, e.open ? '#ffe08a' : null, e.open ? 0.08 : 0);
      else if (t === 'boss' && !e.beaten) {
        if (activeBossPhase === 2) add(q[0], q[1] - 32, 155, 0.88, '#e8487a', 0.14, 5.5);
        else add(q[0], q[1] - 30, 110, 0.62, '#a88de8', 0.06);
      }
    }
  }
  function star4(c, x, y, r) {
    c.beginPath();
    c.moveTo(x, y - r);
    c.lineTo(x + r * 0.3, y - r * 0.3);
    c.lineTo(x + r, y);
    c.lineTo(x + r * 0.3, y + r * 0.3);
    c.lineTo(x, y + r);
    c.lineTo(x - r * 0.3, y + r * 0.3);
    c.lineTo(x - r, y);
    c.lineTo(x - r * 0.3, y - r * 0.3);
    c.closePath();
    c.fill();
  }
  function bubble(c, x, y, text, alpha) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha = Math.min(1, alpha);
    c.font = 'bold 14px ' + EG.FONT;
    var w = Math.min(280, c.measureText(text).width + 22), h = 28, x0 = x - w / 2, y0 = y - h;
    S.shape(c, [[x0 + 10, y0], [x0 + w - 10, y0], [x0 + w, y0 + h / 2], [x0 + w - 10, y0 + h], [x + 8, y0 + h],
      [x, y0 + h + 8], [x - 8, y0 + h], [x0 + 10, y0 + h], [x0, y0 + h / 2]],
      { fill: '#fbf5e6', seed: 5 + text.length, width: 1.6, amp: 0.6, blots: 0, passes: 1 });
    S.text(c, text, x, y0 + h / 2 + 1, { size: 14, color: EG.INK });
    c.restore();
  }
  function drawTreasureGlints() {
    if (flareT <= 0 && radarT <= 0) return;
    var range = radarT > 0 ? 12.5 : 9.5;
    var r2 = range * range;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i], t = e.type;
      var active = (t === 'gem' && !e.taken) || (t === 'chest' && !e.opened) || (t === 'powerup' && !e.taken);
      if (!active) continue;
      var dx = e.x - player.x, dy = e.y - player.y;
      if (dx * dx + dy * dy > r2) continue;
      /* 重点提示未探索或视野边缘的宝藏与道具 */
      var idx = e.ty * map.w + e.tx;
      if (fog.vis[idx] && radarT <= 0) continue;
      var q = WP(e.x, e.y);
      var pulse = 0.55 + 0.45 * Math.sin(T * 6.5 + e.tx * 2.1 + e.ty);
      var col = t === 'powerup' ? '#6ec4ff' : (t === 'chest' ? '#ffd95a' : '#8ef2e6');
      g.save();
      g.globalAlpha = 0.35 + 0.55 * pulse;
      g.strokeStyle = col;
      g.lineWidth = 1.8;
      g.beginPath();
      g.ellipse(q[0], q[1] - 18, 8 + pulse * 10, 4 + pulse * 5, 0, 0, 6.2832);
      g.stroke();
      g.fillStyle = '#ffffff';
      star4(g, q[0], q[1] - 18, 5 + pulse * 5);
      g.restore();
    }
  }
  function drawStealthArc(e, mq) {
    var ahead = WP(e.x + (e.fx || 1), e.y + (e.fy || 0));
    var ang = Math.atan2(ahead[1] - mq[1], ahead[0] - mq[0]) + Math.PI;
    g.save();
    g.strokeStyle = '#5fd0c0';
    g.lineWidth = 2.2;
    g.setLineDash([4, 3]);
    g.lineDashOffset = -T * 18;
    g.globalAlpha = 0.9;
    g.beginPath();
    g.arc(mq[0], mq[1] - 8, 22, ang - 0.95, ang + 0.95);
    g.stroke();
    g.restore();
  }
  function drawGate8Badge() {
    var g8 = map && map.gates && map.gates['8'];
    if (!g8 || g8.open || !fog) return;
    var idx = Math.floor(g8.y) * map.w + Math.floor(g8.x);
    if (idx < 0 || idx >= fog.explored.length || !fog.explored[idx]) return;
    var need = (g8.cfg && g8.cfg.need) || map.bossNeed || 20;
    var ready = gems >= need;
    var q = WP(g8.x, g8.y);
    var text = ready ? '🔓 走近开启!' : ('💎 ' + gems + '/' + need);
    g.save();
    g.font = 'bold 13px ' + EG.FONT;
    var w = Math.min(168, g.measureText(text).width + 16);
    var x0 = q[0] - w / 2, y0 = q[1] - 92;
    g.fillStyle = ready ? 'rgba(214,242,154,0.94)' : 'rgba(251,245,230,0.92)';
    g.strokeStyle = ready ? '#3d7a32' : '#2b2238';
    g.lineWidth = 1.6;
    g.beginPath();
    if (g.roundRect) g.roundRect(x0, y0, w, 22, 8);
    else g.rect(x0, y0, w, 22);
    g.fill();
    g.stroke();
    S.text(g, text, q[0], y0 + 12, { size: 13, color: ready ? '#2f6a28' : EG.INK });
    g.restore();
  }
  function drawPortalRings() {
    if (portalCool <= 0) return;
    var frac = Math.max(0, Math.min(1, portalCool / 2.4));
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.type !== 'portal') continue;
      if (dist(e) > 7) continue;
      if (!fog.explored[entTileIdx(e)]) continue;
      var q = WP(e.x, e.y);
      g.save();
      g.strokeStyle = e.pairId === 'B' ? 'rgba(168,141,232,0.85)' : 'rgba(95,208,192,0.85)';
      g.lineWidth = 2.4;
      g.globalAlpha = 0.35 + 0.45 * frac;
      g.beginPath();
      g.arc(q[0], q[1] - 16, 26, -1.5708, -1.5708 + 6.2832 * (1 - frac));
      g.stroke();
      g.restore();
    }
  }
  function drawAttack(attack) {
    var remaining = Math.max(0, attack.at - Net.serverNow());
    var scale = attack.radius * Math.SQRT1_2;
    var progress = Math.max(0, 1 - remaining / attack.duration);
    g.save();
    attack.marks.forEach(function (mark) {
      var q = WP(mark.x, mark.y);
      g.beginPath();
      g.ellipse(q[0], q[1], TW * scale, TH * scale, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,16,48,0.46)'; g.fill();
      g.strokeStyle = '#e31935'; g.lineWidth = 7; g.stroke();
      g.strokeStyle = '#fff1bc'; g.lineWidth = 2.5; g.stroke();
      g.beginPath();
      g.ellipse(q[0], q[1], TW * scale * progress, TH * scale * progress, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,51,34,0.32)'; g.fill();
      g.strokeStyle = '#ff704c'; g.lineWidth = 3; g.stroke();
    });
    g.restore();
  }
  function drawWorldUI() {
    var i;
    drawTreasureGlints();
    drawGate8Badge();
    drawPortalRings();
    var r = rescue();
    if (r && r.attack && myLife().hp && dodging()) {
      var pos = WP(player.x, player.y);
      bubble(g, pos[0], pos[1] - 88, (inBlast(r.attack) ? '⚠ 快跑！' : '✓ 安全 ') +
        Math.max(0, (r.attack.at - Net.serverNow()) / 1000).toFixed(1) + 's', 1);
    }
    if (r && r.left && Object.values(r.lives).some(function (l) { return !l.hp && !l.downUntil; })) {
      var altar = WP(map.start.x, map.start.y);
      g.save();
      g.strokeStyle = '#d2aeff'; g.lineWidth = 4;
      g.beginPath(); g.ellipse(altar[0], altar[1], 44 + Math.sin(T * 4) * 4, 21, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
      bubble(g, altar[0], altar[1] - 96, '🔮 复活祭坛 · ' + r.left, 1);
    }
    for (i = 0; i < sparks.length; i++) {
      var s = sparks[i];
      g.globalAlpha = Math.max(0, s.life / s.max);
      g.fillStyle = s.col;
      star4(g, s.x, s.y, s.r);
    }
    g.globalAlpha = 1;

    /* 巡逻小兵警觉度标志 & 潜行绕背提示 */
    for (i = 0; i < ents.length; i++) {
      var em = ents[i];
      if (em.type !== 'minion' || em.beaten) continue;
      if (!fog.explored[entTileIdx(em)]) continue;
      var mq = WP(em.x, em.y);
      if ((em.alert || 0) >= 1) {
        S.text(g, '!', mq[0], mq[1] - 66 + Math.sin(T * 14) * 2, { size: 22, color: '#ff4757', stroke: '#fbf5e6', strokeWidth: 5 });
      } else if ((em.alert || 0) >= 0.25) {
        S.text(g, '?', mq[0], mq[1] - 64, { size: 18, color: '#ffb142', stroke: '#2b2238', strokeWidth: 4 });
      } else if (state === 'play' && dist(em) < 2.4 && isStealthAmbush(em)) {
        drawStealthArc(em, mq);
        if (dist(em) < 2.2) bubble(g, mq[0], mq[1] - 64 + Math.sin(T * 5) * 2, '🥷 绕背偷袭！', 0.92);
      }
    }

    if (isMp()) {
      for (i = 0; i < ents.length; i++) {
        var e = ents[i];
        if (!canUse(e) || !fog.explored[entTileIdx(e)]) continue;
        var lk = lockKey(e), lock = entityLocks[lk];
        if (lock && lock.playerId !== Net.selfId) {
          var lq = WP(e.x, e.y);
          bubble(g, lq[0], lq[1] - entH(e) - 10, '🔒 ' + lock.name + ' 答题中', 0.92);
        }
      }
    }
    for (i = 0; i < pings.length; i++) {
      var pg = pings[i], pgp = WP(pg.x, pg.y);
      var pa = Math.min(1, (pg.ttl - pg.t) * 2, pg.t * 6);
      bubble(g, pgp[0], pgp[1] - 84 + Math.sin(T * 5 + i) * 3, pg.icon + ' ' + pg.name + (pg.text ? '：' + pg.text : ''), pa * 0.95);
    }
    for (i = 0; i < bubbles.length; i++) {
      var b = bubbles[i];
      bubble(g, b.x, b.y, b.text, Math.min(1, (b.ttl - b.t) * 3, b.t * 8));
    }
    for (i = 0; i < floats.length; i++) {
      var f = floats[i];
      var fa = Math.min(1, (f.ttl - f.t) * 2.5, f.t * 10);
      g.save();
      g.globalAlpha = Math.max(0, fa);
      S.text(g, f.text, f.x, f.y, { size: 16, color: f.col, stroke: EG.INK, strokeWidth: 4.5 });
      g.restore();
    }
    var n = state === 'play' && !inactive() ? nearest() : null;
    if (n && (n.type === 'gate' || n.type === 'chest' || n.type === 'patient' || n.type === 'sign' || n.type === 'portal')) {
      var nlk = lockKey(n);
      if (!(isMp() && entityLocks[nlk] && entityLocks[nlk].playerId !== Net.selfId)) {
        var q = WP(n.x, n.y);
        var hintTxt = n.type === 'portal' ? (touch ? '点「互动」传送' : '🌀 空格 / E') : (touch ? '点「互动」' : '空格 / E');
        bubble(g, q[0], q[1] - entH(n) - 14 + Math.sin(T * 5) * 2, hintTxt, 1);
      }
    }
  }
  function drawArrow() {
    if (!obj.on || state !== 'play') return;
    var p = WP(obj.tx, obj.ty), sx = (p[0] - cam.x) * zoom + vw / 2, sy = (p[1] - 30 - cam.y) * zoom + vh / 2;
    var m = 56;
    if (sx > m && sx < vw - m && sy > m + 50 && sy < vh - m) {
      var yy = sy - 44 + Math.sin(T * 5) * 5;
      S.shape(g, [[sx - 11, yy - 14], [sx + 11, yy - 14], [sx, yy + 2]], { fill: '#ffd95a', seed: 3, width: 2, amp: 0.5, passes: 1, blots: 0 });
      return;
    }
    var cx = vw / 2, cy = vh / 2, a = Math.atan2(sy - cy, sx - cx);
    var hw = vw / 2 - m, hh = vh / 2 - m - 24;
    var k = Math.min(hw / Math.abs(Math.cos(a) || 1e-6), hh / Math.abs(Math.sin(a) || 1e-6));
    var ax = cx + Math.cos(a) * k, ay = cy + Math.sin(a) * k;
    g.save();
    g.translate(ax, ay);
    g.rotate(a);
    S.shape(g, [[-14, -12], [16, 0], [-14, 12], [-7, 0]], { fill: '#ffd95a', seed: 4, width: 2, amp: 0.5, passes: 1, blots: 0 });
    g.restore();
    S.text(g, obj.icon, ax - Math.cos(a) * 28, ay - Math.sin(a) * 28, { size: 22 });
  }
  function drawPingArrows() {
    if (!pings.length || state !== 'play') return;
    var m = 56, cx = vw / 2, cy = vh / 2;
    var hw = vw / 2 - m, hh = vh / 2 - m - 24;
    for (var i = 0; i < pings.length; i++) {
      var pg = pings[i], p = WP(pg.x, pg.y);
      var sx = (p[0] - cam.x) * zoom + vw / 2, sy = (p[1] - 20 - cam.y) * zoom + vh / 2;
      if (sx > m && sx < vw - m && sy > m + 40 && sy < vh - m) continue;
      var a = Math.atan2(sy - cy, sx - cx);
      var k = Math.min(hw / Math.abs(Math.cos(a) || 1e-6), hh / Math.abs(Math.sin(a) || 1e-6));
      var ax = cx + Math.cos(a) * k, ay = cy + Math.sin(a) * k;
      var pulse = 0.78 + 0.22 * Math.sin(T * 8 + i);
      g.save();
      g.globalAlpha = Math.min(1, (pg.ttl - pg.t) * 2) * pulse;
      g.translate(ax, ay);
      g.rotate(a);
      S.shape(g, [[-12, -10], [15, 0], [-12, 10], [-6, 0]], { fill: '#5fd0c0', seed: 11 + i, width: 2, amp: 0.4, passes: 1, blots: 0 });
      g.restore();
      S.text(g, pg.icon, ax - Math.cos(a) * 26, ay - Math.sin(a) * 26, { size: 20 });
    }
  }
  function drawJoystick() {
    if (!joy.active || state !== 'play') return;
    var r = joy.maxR;
    g.save();
    /* 柔和手绘半透明底环 */
    g.fillStyle = 'rgba(251,245,230,0.18)';
    g.beginPath();
    g.arc(joy.sx, joy.sy, r, 0, 6.2832);
    g.fill();

    g.strokeStyle = 'rgba(43,34,56,0.45)';
    g.lineWidth = 3.2;
    g.beginPath();
    g.arc(joy.sx, joy.sy, r, 0, 6.2832);
    g.stroke();

    g.strokeStyle = 'rgba(255,236,178,0.8)';
    g.lineWidth = 2;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.arc(joy.sx, joy.sy, r - 3, 0, 6.2832);
    g.stroke();
    g.setLineDash([]);

    /* 四向小刻度点 */
    g.fillStyle = 'rgba(251,245,230,0.68)';
    for (var k = 0; k < 4; k++) {
      var ka = k * Math.PI * 0.5;
      g.beginPath();
      g.arc(joy.sx + Math.cos(ka) * (r - 10), joy.sy + Math.sin(ka) * (r - 10), 2.3, 0, 6.2832);
      g.fill();
    }

    /* 摇杆连线 */
    g.strokeStyle = 'rgba(255,224,138,0.55)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(joy.sx, joy.sy);
    g.lineTo(joy.cx, joy.cy);
    g.stroke();

    /* 拇指球 */
    var kr = 21;
    var gr = g.createRadialGradient(joy.cx - 5, joy.cy - 6, 2, joy.cx, joy.cy, kr);
    gr.addColorStop(0, '#fff4cf');
    gr.addColorStop(0.55, '#ffd95a');
    gr.addColorStop(1, '#e6a638');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(joy.cx, joy.cy, kr, 0, 6.2832);
    g.fill();
    g.strokeStyle = EG.INK;
    g.lineWidth = 2.2;
    g.stroke();

    /* 内高光弧 */
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(joy.cx, joy.cy, kr - 5, -2.5, -1.4);
    g.stroke();
    g.restore();
  }
  function heavyNow() {
    return !!fog.heavy[Math.floor(player.y) * map.w + Math.floor(player.x)];
  }
  function render() {
    var shx = shakeMag > 0.05 ? Math.sin(T * 73) * shakeMag : 0;
    var shy = shakeMag > 0.05 ? Math.cos(T * 61) * shakeMag * 0.85 : 0;
    var k = dpr * zoom;
    var ox = dpr * (vw / 2 - cam.x * zoom + shx), oy = dpr * (vh / 2 - cam.y * zoom + shy);
    var hw = vw / 2 / zoom, hh = vh / 2 / zoom;
    var vx0 = cam.x - hw, vx1 = cam.x + hw, vy0 = cam.y - hh, vy1 = cam.y + hh;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#2a2450';
    g.fillRect(0, 0, vw, vh);
    g.setTransform(k, 0, 0, k, ox, oy);
    drawGround(vx0, vy0, vx1, vy1);
    fog.draw(g);
    drawFloorOverlays(vx0, vy0, vx1, vy1);
    var r = rescue();
    if (r && r.attack) drawAttack(r.attack);
    drawSprites(vx0, vy0, vx1, vy1);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    collectLights(vx0, vy0, vx1, vy1, shx, shy);
    var amb = heavyNow() ? (map.mutator === 'stealth' ? '#7a76b4' : '#8d8ac6') : '#a9a6dc';
    light.draw(g, vw, vh, cam, zoom, lights, amb, renderDt);
    g.setTransform(k, 0, 0, k, ox, oy);
    puffs.draw(g, heavyNow());
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (paperPat) {
      g.save();
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = paperPat;
      g.fillRect(0, 0, vw, vh);
      g.restore();
    }
    if (frameCv) g.drawImage(frameCv, 0, 0, vw, vh);
    g.setTransform(k, 0, 0, k, ox, oy);
    drawWorldUI();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawArrow();
    drawPingArrows();
    drawJoystick();
    if (flashT > 0) {
      g.save();
      g.globalAlpha = Math.min(0.42, (flashT / 0.06) * 0.42);
      g.fillStyle = '#fff6d8';
      g.fillRect(0, 0, vw, vh);
      g.restore();
    }
  }
  function drawMini() {
    var c = mg, W = 420, H = 216, k = 5.4;
    c.clearRect(0, 0, W, H);
    var ox = W / 2 - (map.w - map.h) * k / 2, oy = 12, i, x, y;
    for (y = 0; y < map.h; y++) {
      for (x = 0; x < map.w; x++) {
        i = y * map.w + x;
        if (!fog.explored[i] || map.tiles[i] === 0) continue;
        var st = A.STYLES[(map.tiles[i] === 2 ? map.wallStyle[i] : map.floorStyle[i]) || 'corridor'];
        var px = ox + (x - y) * k, py = oy + (x + y) * k / 2;
        c.fillStyle = map.tiles[i] === 2 ? st.wallTop : st.floorA;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px + k, py + k / 2);
        c.lineTo(px, py + k);
        c.lineTo(px - k, py + k / 2);
        c.closePath();
        c.fill();
      }
    }
    var radarOn = radarT > 0;
    ents.forEach(function (e) {
      var explored = !!fog.explored[entTileIdx(e)];
      var radarReveal = radarOn && (
        (e.type === 'gem' && !e.taken) ||
        (e.type === 'chest' && !e.opened) ||
        (e.type === 'powerup' && !e.taken)
      );
      if (!explored && !radarReveal) return;
      var col = null, rad = 3.4;
      if (e.type === 'gem') { if (!e.taken) col = '#2fb8a6'; }
      else if (e.type === 'chest') { if (!e.opened) col = '#d4903a'; }
      else if (e.type === 'powerup') {
        if (!e.taken) {
          col = e.power === 'shield' ? '#4fa8ff' : (e.power === 'radar' ? '#45c78e' : '#f2c84b');
          rad = 4.0;
        }
      }
      else if (e.type === 'portal') { col = e.pairId === 'B' ? '#a88de8' : '#5fd0c0'; rad = 4.2; }
      else if (e.type === 'gate') {
        if (!e.gate.open) {
          if (e.gate.id === '8') col = 'gate8';
          else col = '#e8705a';
        }
      }
      else if (e.type === 'minion') { if (!e.beaten) col = e.chasing ? '#ff4757' : '#6a4fa0'; }
      else if (e.type === 'boss') { if (!e.beaten) { col = '#2b2238'; rad = 4.6; } }
      else if (e.type === 'exit') col = e.open ? 'exitOpen' : '#8f8a9c';
      if (!col) return;
      var mx = ox + (e.x - e.y) * k, my = oy + (e.x + e.y) * k / 2;
      if (col === 'gate8') {
        var need8 = (e.gate.cfg && e.gate.cfg.need) || 20;
        c.fillStyle = gems >= need8 ? '#b6f27a' : '#ffd95a';
        c.strokeStyle = '#2b2238';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(mx, my - 5.2);
        c.lineTo(mx + 4.4, my);
        c.lineTo(mx, my + 5.2);
        c.lineTo(mx - 4.4, my);
        c.closePath();
        c.fill();
        c.stroke();
        return;
      }
      if (col === 'exitOpen') {
        var pulse = 4.2 + 2.4 * (0.5 + 0.5 * Math.sin(T * 6));
        c.strokeStyle = '#5fa53a';
        c.globalAlpha = 0.85;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(mx, my, pulse, 0, 6.2832);
        c.stroke();
        c.globalAlpha = 1;
        c.fillStyle = '#5fa53a';
        c.beginPath();
        c.arc(mx, my, 3.2, 0, 6.2832);
        c.fill();
        return;
      }
      if (e.type === 'portal') {
        c.strokeStyle = col;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(mx, my, rad, 0, 6.2832);
        c.stroke();
      } else {
        c.fillStyle = col;
        c.beginPath();
        c.arc(mx, my, radarReveal && !explored ? rad + 0.9 * Math.sin(T * 8) : rad, 0, 6.2832);
        c.fill();
        if (radarReveal && !explored) {
          c.strokeStyle = '#ffffff';
          c.lineWidth = 1.2;
          c.stroke();
        }
      }
    });
    /* 多人战术信标脉冲点 */
    for (i = 0; i < pings.length; i++) {
      var pg = pings[i];
      var pmx = ox + (pg.x - pg.y) * k, pmy = oy + (pg.x + pg.y) * k / 2;
      var pr = 4 + ((pg.t * 10) % 10);
      c.strokeStyle = '#5fd0c0';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(pmx, pmy, pr, 0, 6.2832);
      c.stroke();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(pmx, pmy, 3, 0, 6.2832);
      c.fill();
    }
    if (isMp()) {
      for (var pid in peers) {
        var prp = peers[pid], sk = Net.skinOf(prp.skin);
        var r = rescue(), down = r && r.lives[pid] && r.lives[pid].downUntil;
        c.fillStyle = down ? '#ff3549' : sk.dot || sk.body;
        c.strokeStyle = '#2b2238';
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(ox + (prp.x - prp.y) * k, oy + (prp.x + prp.y) * k / 2, down ? 7 + 2 * Math.sin(T * 6) : 4.6, 0, 6.2832);
        c.fill();
        c.stroke();
      }
    }
    var mySk = Net ? Net.skinOf(player.skin) : { dot: '#ffd95a' };
    var ppx = ox + (player.x - player.y) * k, ppy = oy + (player.x + player.y) * k / 2;
    if (combo >= 3 || shieldCount > 0) {
      c.strokeStyle = combo >= 3 ? '#ffd95a' : '#6ec4ff';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(ppx, ppy, 8.2, 0, 6.2832);
      c.stroke();
    }
    c.fillStyle = mySk.dot || '#ffd95a';
    c.strokeStyle = '#2b2238';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(ppx, ppy, 5.5, 0, 6.2832);
    c.fill();
    c.stroke();
  }

  /* ---------- 流程 ---------- */
  function startSingleGame(fresh) {
    mpActive = false;
    peers = {}; peerList = []; entityLocks = {}; locking = false;
    restoreBooksIfNeeded();
    var saved = fresh ? null : readSave();
    var targetLevel = saved ? (saved.levelId || 'asylum') : cfg.levelId;
    var targetSeed = saved ? (saved.seed || 0) : cfg.seed;
    var targetMut = saved ? validMutator(saved.mutator) : validMutator(cfg.mutator);
    loadMap(targetLevel, targetSeed, targetMut, function () {
      if (fresh || !saved) { resetWorld(); fog.reset(); }
      else { applySave(saved); fog.dirty = true; }
      var p = WP(player.x, player.y);
      cam.x = p[0];
      cam.y = p[1] - 22;
      state = 'play';
      objT = 0;
      UI.hideTitle(false);
      var mLabel = mutatorName(targetMut);
      UI.banner(map.levelName + (map.levelId === 'random' ? ' #' + map.seed : '') + (mLabel ? ' · ' + mLabel : ''));
      refreshObjective();
      syncSkillsUI();
      startOnboardingIfNeeded();
      setMusicMode(desiredMusicMode());
      writeSave();
    });
  }
  function finish() {
    state = 'win';
    inBossQuiz = false;
    keys = {};
    clearJoy();
    if (UI.onboard) UI.onboard('');
    sfx('win');
    setMusicMode('title');
    var elapsedSec = Math.max(1, Math.round(clock));
    var sum = Q.summary(), mm = Math.floor(clock / 60), ss = Math.floor(clock % 60);
    var runTot = runRight + runWrong;
    var acc = runTot > 0 ? Math.round(runRight * 100 / runTot)
      : ((sum.right + sum.bad) ? Math.round(sum.right * 100 / (sum.right + sum.bad)) : 100);
    var evalRes = (Q && typeof Q.evaluateRun === 'function')
      ? Q.evaluateRun({
          elapsedSec: elapsedSec,
          gems: gems,
          gemTotal: gemTotal,
          right: runRight,
          wrong: runWrong,
          maxCombo: maxCombo,
          bossHits: runBossHits,
          isMp: false,
          win: true
        })
      : { grade: 'A', gradeTitle: '金牌侦探', newMedals: [] };
    if (evalRes.newMedals && evalRes.newMedals.length) {
      setTimeout(function () { sfx('medal'); }, 420);
    }
    clearSave();
    UI.openWin({
      time: mm + '分' + (ss < 10 ? '0' : '') + ss + '秒',
      gems: gems, gemTotal: gemTotal, acc: acc, mastered: sum.mastered, total: sum.total,
      wrong: Q.mistakes().slice(0, 24),
      grade: evalRes.grade,
      gradeTitle: evalRes.gradeTitle,
      newMedals: evalRes.newMedals || [],
      maxCombo: maxCombo
    });
  }

  var api = {
    sfx: function (name, opts) {
      audioUnlock();
      /* 避免 UI 在 api.onAnswer 之后重复触发同一题的基础答对/答错音效 */
      if ((name === 'ok' || name === 'hit' || name === 'bad') && (performance.now() - lastAnswerSfxMs) < 90) {
        return;
      }
      /* 宝石/门/宝箱走各自音效；只有 Boss 通关与逃脱才播大胜利音 */
      if (name === 'win' && !inBossQuiz && state !== 'win') return;
      sfx(name, opts);
    },
    musicOn: function () { return cfg.music; },
    setMusic: function (on) {
      cfg.music = !!on;
      saveCfg();
      audioSyncPrefs();
      if (cfg.music) {
        audioUnlock();
        setMusicMode(desiredMusicMode());
      }
      if (UI.music) UI.music(cfg.music);
    },
    toggleMusic: function () {
      api.setMusic(!cfg.music);
      sfx('click');
    },
    hints: function () { return hints; },
    useHint: function () {
      if (hints <= 0) return false;
      hints--;
      refreshObjective();
      if (isMp()) {
        Net.useHint().then(function (r) {
          if (r && r.hints != null) { hints = r.hints; refreshObjective(); }
        });
      }
      return true;
    },
    hasShield: function () { return shieldCount > 0; },
    combo: function () { return combo; },
    onAnswer: function (ok, qcfg, elapsedMs, limitMs) {
      if (qcfg && qcfg.practice) {
        sfx(ok ? 'ok' : 'bad');
        return { ok: !!ok, practice: true };
      }
      audioUnlock();
      var isBoss = !!(qcfg && qcfg.boss);
      var res = (Q && typeof Q.scoreAnswer === 'function')
        ? Q.scoreAnswer(ok, elapsedMs, combo, isBoss, limitMs)
        : {
            ok: !!ok,
            combo: ok ? combo + 1 : 0,
            fever: ok && (combo + 1 >= 3),
            speedBonus: false,
            crit: false,
            damage: (ok && isBoss) ? 1 : 0,
            bonusLabel: ''
          };
      var shieldSaved = false;
      lastAnswerSfxMs = performance.now();

      if (ok) {
        runRight++;
        combo = res.combo;
        if (combo > maxCombo) maxCombo = combo;
        if (isBoss) {
          runBossHits++;
          sfx(res.crit ? 'crit' : 'ok', { combo: res.combo });
          addShake(res.crit ? 8 : 4);
          var be0 = bossEnt();
          if (res.crit) microHitstop();
          if (be0) {
            burst(be0.x, be0.y, res.crit ? 2 : 1);
            if (res.crit) addFloat(be0.x, be0.y, '⚡ 暴击 ×2！', '#ffd95a', 1.35);
          }
          if (isMp()) {
            Net.sendBossHit((qcfg && qcfg.entityId) || 'boss', {
              damage: res.damage || 1,
              crit: !!res.crit,
              combo: res.combo
            });
          } else {
            var dmg = res.damage || 1;
            if (spBossHp <= 0) spBossHp = spBossMaxHp;
            spBossHp = Math.max(0, spBossHp - dmg);
            if (spBossPhase < 2 && spBossHp > 0 && spBossHp <= Math.ceil(spBossMaxHp / 2)) {
              spBossPhase = 2;
              microHitstop();
              addShake(10);
              sfx('bossPhase');
              if (UI.flashBossPhase) {
                UI.flashBossPhase(2, '💢 怪盗进入狂暴二阶段！保持连击触发暴击！');
              }
              if (be0) {
                burst(be0.x, be0.y, 3);
                addFloat(be0.x, be0.y, '💢 二阶段狂暴！', '#ff4d6d', 1.5);
              }
            }
          }
        } else {
          sfx(res.crit ? 'crit' : 'ok', { combo: res.combo });
          if (res.combo === 3) {
            addFloat(player.x, player.y, '🔥 灵感连击！', '#ffd95a', 1.3);
          }
        }
        if (res.speedBonus) {
          dashCd = Math.max(0, dashCd - 1.5);
          flareCd = Math.max(0, flareCd - 1.5);
        }
      } else {
        runWrong++;
        if (shieldCount > 0 && qcfg && (qcfg.hearts > 0 || (qcfg.combat && myLife().protectedUntil <= Net.serverNow()))) {
          if (!qcfg.combat) shieldCount--;
          shieldSaved = true;
          sfx('shieldBreak');
          addShake(6);
          addFloat(player.x, player.y, '🛡️ 护盾抵挡！', '#6ec4ff', 1.35);
        } else {
          combo = 0;
          sfx('bad');
          addShake(5);
          if (!isMp() && isBoss && qcfg && qcfg.hearts > 0) {
            spQuizHearts = Math.max(0, spQuizHearts - 1);
          }
        }
      }

      if (isMp()) {
        Net.sendAnswerStat(ok, res.combo);
      }
      refreshObjective();
      var outCombo = shieldSaved ? combo : res.combo;
      return {
        combo: outCombo,
        fever: shieldSaved ? (combo >= 3) : !!res.fever,
        speedBonus: !!res.speedBonus,
        crit: !!res.crit,
        damage: res.damage || 0,
        bonusLabel: res.bonusLabel || '',
        shieldSaved: shieldSaved
      };
    },
    onBossRetry: function (bcfg) {
      spBossHp = spBossMaxHp;
      spBossPhase = 1;
      spQuizHearts = (bcfg && bcfg.hearts) || 3;
    },
    dismissOnboard: function () { markOnboardDone(); },
    mpKick: function (targetId) {
      if (Net && Net.isHost && Net.isHost() && Net.kickPlayer) Net.kickPlayer(targetId);
    },
    mpTransferHost: function (targetId) {
      if (Net && Net.isHost && Net.isHost() && Net.transferHost) Net.transferHost(targetId);
    },
    mpRematch: function () {
      if (!Net || !Net.isHost || !Net.isHost() || !map || !Net.rematch) return;
      Net.rematch({ bossNeed: map.bossNeed, spawns: map.spawns });
    },
    mpToggleLock: function (locked) {
      if (Net && Net.isHost && Net.isHost()) Net.updateRoom({ locked: !!locked });
    },
    useDash: useDash,
    carry: carry,
    useFlare: useFlare,
    modal: function (open) {
      if (open) {
        keys = {};
        clearJoy();
        if (state === 'play') state = 'modal';
      } else if (state === 'modal') {
        state = 'play';
      }
    },
    getLevel: function () { return { levelId: cfg.levelId, seed: cfg.seed, mutator: cfg.mutator }; },
    setLevel: function (levelId, seed, mutator) {
      cfg.levelId = levelId || 'asylum';
      if (seed != null) cfg.seed = seed | 0;
      if (mutator != null) cfg.mutator = validMutator(mutator);
      saveCfg();
    },
    rollSeed: function () {
      cfg.seed = 1000 + ((Math.random() * 8999) | 0);
      saveCfg();
      return cfg.seed;
    },
    newGame: function () {
      audioUnlock();
      if (readSave()) UI.confirm('开始新的单人冒险会覆盖上次单人进度，确定吗？', '重新开始', function () { startSingleGame(true); });
      else startSingleGame(true);
    },
    continueGame: function () {
      audioUnlock();
      startSingleGame(!readSave());
    },
    resetGame: function () {
      if (isMp()) { UI.toast('联机对局中不能重置存档，请退出房间或由房主返回大厅'); return; }
      clearSave();
      startSingleGame(true);
    },
    toTitle: function () {
      if (Net && Net.inRoom()) Net.disconnect(true);
      mpActive = false;
      inBossQuiz = false;
      peers = {}; peerList = []; entityLocks = {}; locking = false;
      clearJoy();
      if (UI.onboard) UI.onboard('');
      restoreBooksIfNeeded();
      state = 'title';
      setMusicMode('title');
      UI.showTitle(getSaveSummary());
    },
    returnToTitle: function () {
      if (isMp()) {
        api.mpLeaveInGame();
        return;
      }
      var wasInGame = (state === 'play' || state === 'quiz' || state === 'modal');
      if (wasInGame) writeSave();
      UI.forceCloseQuiz();
      while (UI.busy && UI.busy()) UI.closeTop();
      inBossQuiz = false;
      keys = {};
      path = null;
      goal = null;
      clearJoy();
      if (UI.onboard) UI.onboard('');
      restoreBooksIfNeeded();
      state = 'title';
      setMusicMode('title');
      UI.showTitle(getSaveSummary());
      if (wasInGame) UI.toast('进度已自动保存');
    },
    soundOn: function () { return cfg.sound; },
    setSound: function (on) {
      cfg.sound = !!on;
      saveCfg();
      audioSyncPrefs();
      UI.sound(cfg.sound);
    },
    toggleSound: function () { api.setSound(!cfg.sound); sfx('click'); },
    cfgChanged: function () {
      saveCfg();
      objT = 0;
      if (Net && Net.inRoom && Net.inRoom() && Net.isHost && Net.isHost() && Net.room && Net.room.config && Net.room.config.sharedBooks && Net.room.phase === 'lobby') {
        Net.updateRoom({ books: Q.books.slice() });
      }
    },
    act: function () { audioUnlock(); interact(); },
    sendEmote: function (icon, text) {
      if (!isMp()) return;
      audioUnlock();
      if (icon === '📍' || icon === '🆘') {
        Net.sendPing(player.x, player.y, zoneNow, icon, text);
      } else {
        Net.sendEmote(icon, text);
      }
    },
    mpCheer: function (toId, giftHint) {
      if (!isMp() || !toId || toId === Net.selfId) return;
      audioUnlock();
      Net.sendCheer(toId, !!giftHint);
      sfx('click');
    },
    mpCreate: function (opts) {
      if (!Net) return;
      audioUnlock();
      UI.mpError('');
      UI.mpBusy(true);
      Net.connect(opts.serverUrl).then(function () {
        var mut = validMutator(cfg.mutator);
        var preview = EG.parseMap(cfg.levelId, cfg.seed, { mutator: mut });
        Net.createRoom({
          name: opts.name,
          skin: opts.skin,
          levelId: cfg.levelId,
          seed: cfg.seed,
          mode: 'coop',
          mutator: mut,
          sharedBooks: false,
          books: Q.books.slice(),
          bossNeed: preview.bossNeed || 20
        });
      }).catch(function (err) {
        UI.mpBusy(false);
        UI.mpError(err && err.message ? err.message : '连接服务器失败');
      });
    },
    mpJoin: function (code, opts) {
      if (!Net) return;
      audioUnlock();
      UI.mpError('');
      UI.mpBusy(true);
      Net.connect(opts.serverUrl).then(function () {
        Net.joinRoom(code, { name: opts.name, skin: opts.skin });
      }).catch(function (err) {
        UI.mpBusy(false);
        UI.mpError(err && err.message ? err.message : '连接服务器失败');
      });
    },
    mpLeave: function () {
      if (Net) Net.disconnect(true);
      mpActive = false;
      inBossQuiz = false;
      peers = {}; peerList = []; entityLocks = {}; locking = false;
      clearJoy();
      if (UI.onboard) UI.onboard('');
      restoreBooksIfNeeded();
      UI.closeMp();
      if (state !== 'title') {
        state = 'title';
        setMusicMode('title');
        UI.showTitle(getSaveSummary());
      }
    },
    mpLeaveInGame: function () {
      UI.confirm('退出当前联机房间并返回标题页？', '退出房间', function () { api.mpLeave(); });
    },
    mpUpdateRoom: function (patch) {
      if (!Net || !Net.isHost()) return;
      var cur = (Net.room && Net.room.config) || {};
      var lv = patch.levelId != null ? patch.levelId : cur.levelId;
      var sd = patch.seed != null ? patch.seed : cur.seed;
      var mt = patch.mutator != null ? validMutator(patch.mutator) : validMutator(cur.mutator);
      if (patch.mutator != null) patch.mutator = mt;
      if (patch.levelId != null || patch.seed != null || patch.mutator != null) {
        var parsed = EG.parseMap(lv, sd, { mutator: mt });
        patch.bossNeed = parsed.bossNeed || 20;
      }
      Net.updateRoom(patch);
    },
    mpUpdateProfile: function (prof) {
      if (Net) Net.updateProfile(prof);
    },
    mpStart: function () {
      if (!Net || !Net.isHost() || !Net.room) return;
      audioUnlock();
      var rcfg = Net.room.config || {};
      var parsed = EG.parseMap(rcfg.levelId || 'asylum', rcfg.seed || 1001, { mutator: validMutator(rcfg.mutator) });
      Net.startGame({ bossNeed: parsed.bossNeed || 20, spawns: parsed.spawns });
    },
    mpReturnLobby: function () {
      if (Net && Net.isHost()) Net.returnLobby();
    },
    practice: function (words, fromWin) {
      if (!words || !words.length) { UI.toast('没有错题，太棒了！'); return; }
      var from = state;
      state = 'quiz';
      keys = {};
      clearJoy();
      UI.encounter({
        icon: '📝', title: '错题特训', need: Math.min(5, words.length), hearts: 0, words: words,
        tier: 'normal',
        practice: true,
        kinds: ['en2zh', 'zh2en', 'spell', 'pic', 'listen'], winText: '特训完成！', reward: '错题又练了一遍，记得更牢了',
        onEnd: function (r) {
          if (fromWin) {
            state = 'win';
            if (UI.reopenWin) UI.reopenWin();
            return;
          }
          if (from === 'play') { state = 'play'; UI.toast(r.win ? '答对 ' + r.right + ' 题，答错 ' + r.wrong + ' 题' : '下次再来'); }
          else api.toTitle();
        }
      });
    }
  };

  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, Math.max(0, (ts - lastT) / 1000));
    lastT = ts;
    T += dt;
    renderDt = dt;
    if (flashT > 0) flashT = Math.max(0, flashT - dt);
    if (miniPingCd > 0) miniPingCd = Math.max(0, miniPingCd - dt);
    var simDt = dt;
    if (hitstopT > 0) {
      hitstopT = Math.max(0, hitstopT - dt);
      simDt = 0;
    }
    var f0 = performance.now();
    if (state === 'play') update(simDt);
    if (isMp() && (state === 'play' || state === 'quiz' || state === 'modal')) updatePeers(dt);
    if (shakeMag > 0.05) shakeMag *= Math.exp(-dt * 11);
    else shakeMag = 0;

    setMusicMode(desiredMusicMode());

    var p = WP(player.x, player.y);
    var lookTx = 0, lookTy = 0;
    if (player && (player.vx || player.vy)) {
      var ahead = WP(player.x + player.vx * 0.45, player.y + player.vy * 0.45);
      lookTx = ahead[0] - p[0];
      lookTy = ahead[1] - p[1];
      var lookLen = Math.sqrt(lookTx * lookTx + lookTy * lookTy) || 1;
      if (lookLen > 16) { lookTx *= 16 / lookLen; lookTy *= 16 / lookLen; }
    }
    var lookK = Math.min(1, dt * 4.5);
    camLookX += (lookTx - camLookX) * lookK;
    camLookY += (lookTy - camLookY) * lookK;
    var camRate = camGlideT > 0 ? 4.5 : 7;
    var k = Math.min(1, dt * camRate);
    var sway = state === 'title' ? Math.sin(T * 0.25) * 70 : 0;
    if (!camLock) {
      cam.x += (p[0] + sway + camLookX - cam.x) * k;
      cam.y += (p[1] - 22 + camLookY - cam.y) * k;
    }

    var visionBoost = (flareT > 0 ? 2.8 : 0) + (radarT > 0 ? 3.5 : 0) + (combo >= 3 ? 1.2 : 0);
    if (fog && typeof fog.setRadiusBoost === 'function') fog.setRadiusBoost(visionBoost);

    var extraVision = null;
    if (isMp()) {
      extraVision = [];
      for (var pid in peers) extraVision.push(peers[pid]);
    }
    fog.update(dt, player.x, player.y, sight, extraVision);
    if (isMp() && state === 'play') {
      var newly = fog.drainNewExplored();
      if (newly && newly.length) Net.sendExplore(newly);
    }
    puffs.update(dt, cam, vw / 2 / zoom, vh / 2 / zoom);
    updateFx(dt);
    var r0 = performance.now();
    render();
    renderN++;
    renderMs += performance.now() - r0;
    frameN++;
    frameMs += performance.now() - f0;
    if (state === 'play' && !mpActive) {
      saveT += dt;
      if (saveT > 6) { saveT = 0; writeSave(); }
    }
    miniT -= dt;
    if (miniT <= 0 && state !== 'title' && state !== 'loading') { miniT = radarT > 0 || pings.length ? 0.16 : 0.45; drawMini(); }
  }

  /* ---------- 启动与输入绑定 ---------- */
  function makeFrame() {
    frameCv = document.createElement('canvas');
    frameCv.width = Math.round(vw * dpr);
    frameCv.height = Math.round(vh * dpr);
    var c = frameCv.getContext('2d'), m = 9;
    c.scale(dpr, dpr);
    var gr = c.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.36, vw / 2, vh / 2, Math.max(vw, vh) * 0.76);
    gr.addColorStop(0, 'rgba(20,14,40,0)');
    gr.addColorStop(1, 'rgba(20,14,40,0.5)');
    c.fillStyle = gr;
    c.fillRect(0, 0, vw, vh);
    S.line(c, [[m, m], [vw - m, m], [vw - m, vh - m], [m, vh - m], [m, m]], { ink: '#f1e7d0', width: 2.2, amp: 1.6, seed: 77, alpha: 0.32, step: 40 });
  }
  function resize() {
    vw = Math.max(200, window.innerWidth);
    vh = Math.max(200, window.innerHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(vw * dpr);
    cv.height = Math.round(vh * dpr);
    zoom = Math.max(0.72, Math.min(1.5, Math.min(vw / 900, vh / 560)));
    light.resize(vw, vh);
    makeFrame();
  }
  function click(sx, sy) {
    var wx = (sx - vw / 2) / zoom + cam.x, wy = (sy - vh / 2) / zoom + cam.y;
    if (inactive()) {
      var tile = toTile(wx, wy);
      goToTile(Math.floor(tile[0]), Math.floor(tile[1]));
      return;
    }
    var best = null, bd = 1e9;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (!canUse(e) || !fog.explored[entTileIdx(e)]) continue;
      var p = WP(e.x, e.y), dx = wx - p[0], dy = wy - p[1], h = entH(e);
      if (dx > -28 && dx < 28 && dy > -h && dy < 12) {
        var d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = e; }
      }
    }
    if (best) { goToEnt(best); return; }
    var t = toTile(wx, wy);
    goToTile(Math.floor(t[0]), Math.floor(t[1]));
  }
  function bind() {
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', function (e) {
      audioUnlock();
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var k = e.code || e.key;
      if (state !== 'play' || UI.busy()) return;
      if (k === 'Space' || k === 'Enter' || k === 'KeyE') { if (!e.repeat) interact(); e.preventDefault(); return; }
      if (k === 'KeyR' && rescue()) { if (!e.repeat) carry(); e.preventDefault(); return; }
      if (k === 'ShiftLeft' || k === 'ShiftRight' || e.key === 'Shift') { useDash(); return; }
      if (k === 'KeyQ') { useFlare(); e.preventDefault(); return; }
      keys[k] = true;
      if (k.indexOf('Arrow') === 0) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { keys[e.code || e.key] = false; });
    window.addEventListener('blur', function () { keys = {}; clearJoy(); });

    cv.addEventListener('pointerdown', function (e) {
      audioUnlock();
      if (e.pointerType === 'touch' && !touch) {
        touch = true;
        UI.touch(true);
        if (onboardStep === 1 || onboardStep === 3) showOnboardStep(onboardStep);
      }
      if (state !== 'play' || UI.busy()) return;
      if (e.pointerType !== 'touch' && e.button !== 0) return;
      if (joy.down) return;
      var r = cv.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      joy.down = true;
      joy.pid = e.pointerId;
      joy.active = false;
      joy.isTouch = e.pointerType === 'touch';
      joy.sx = x; joy.sy = y;
      joy.cx = x; joy.cy = y;
      joy.dx = 0; joy.dy = 0; joy.mag = 0;
      if (cv.setPointerCapture) {
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      }
      e.preventDefault();
    });

    window.addEventListener('pointermove', function (e) {
      if (!joy.down || e.pointerId !== joy.pid) return;
      if (state !== 'play' || UI.busy()) { clearJoy(); return; }
      var r = cv.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var ddx = x - joy.sx, ddy = y - joy.sy;
      var distPx = Math.sqrt(ddx * ddx + ddy * ddy);
      var stickSlop = joy.isTouch ? 16 : 22;
      var canStick = !!joy.isTouch;
      if (!joy.active && distPx > stickSlop && canStick) {
        joy.active = true;
        path = null;
        goal = null;
      }
      if (joy.active) {
        var clamped = Math.min(distPx, joy.maxR);
        var nx = distPx > 0.001 ? ddx / distPx : 0;
        var ny = distPx > 0.001 ? ddy / distPx : 0;
        joy.cx = joy.sx + nx * clamped;
        joy.cy = joy.sy + ny * clamped;
        joy.mag = clamped / joy.maxR;
        joy.dx = nx * joy.mag;
        joy.dy = ny * joy.mag;
      }
    });

    function onPointerEnd(e) {
      if (!joy.down || e.pointerId !== joy.pid) return;
      var wasActive = joy.active;
      var r = cv.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var ddx = x - joy.sx, ddy = y - joy.sy;
      var distPx = Math.sqrt(ddx * ddx + ddy * ddy);
      clearJoy();
      var clickSlop = (e.pointerType === 'touch') ? 16 : 22;
      if (!wasActive && distPx <= clickSlop && state === 'play' && !UI.busy()) {
        click(x, y);
      }
    }
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', function (e) {
      if (joy.down && e.pointerId === joy.pid) clearJoy();
    });

    if (mini) {
      mini.addEventListener('click', function (ev) {
        if (!isMp() || state !== 'play' || !map || miniPingCd > 0) return;
        var rect = mini.getBoundingClientRect();
        var sx = (ev.clientX - rect.left) * (mini.width / Math.max(1, rect.width));
        var sy = (ev.clientY - rect.top) * (mini.height / Math.max(1, rect.height));
        var W = 420, k = 5.4;
        var ox = W / 2 - (map.w - map.h) * k / 2, oy = 12;
        var u = (sx - ox) / k;
        var v = (sy - oy) * 2 / k;
        var tx = (u + v) / 2, ty = (v - u) / 2;
        if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return;
        miniPingCd = 1.5;
        var zi = map.zoneOf[Math.floor(ty) * map.w + Math.floor(tx)];
        Net.sendPing(tx + 0.5, ty + 0.5, zi, '📍', '小地图标记');
      });
    }
    window.addEventListener('beforeunload', writeSave);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        clearJoy();
        writeSave();
      }
    });
  }
  function boot() {
    cv = document.getElementById('stage');
    g = cv.getContext('2d');
    mini = document.getElementById('minimap');
    mg = mini.getContext('2d');
    loadCfg();
    touch = !!((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 0));
    audioSyncPrefs();
    Q.init();
    light = new EG.Light();
    puffs = new EG.Puffs(12);
    paperPat = g.createPattern(S.paperTexture(256, 9, null), 'repeat');
    if (Net) Net.on(onNetMessage);
    UI.init(api);
    if (touch && UI.touch) UI.touch(true);
    UI.sound(cfg.sound);
    if (UI.music) UI.music(cfg.music);
    resize();
    bind();
    loadMap(cfg.levelId || 'asylum', cfg.seed || 1001, cfg.mutator || 'standard', function () {
      resetWorld();
      state = 'title';
      setMusicMode('title');
      UI.showTitle(getSaveSummary());
      var p = WP(player.x, player.y);
      cam.x = p[0];
      cam.y = p[1] - 22;
      lastT = performance.now();
      requestAnimationFrame(frame);
      var inviteCode = Net ? Net.queryRoomCode() : '';
      if (inviteCode) UI.openMp(inviteCode);
    });
  }

  /* 调试与 QA 验证辅助接口（控制台输入 EG.debug） */
  EG.debug = {
    tp: function (x, y) {
      player.x = x; player.y = y; path = null; goal = null;
      if (isMp()) Net.sendMove(movePayload(false), true);
    },
    gems: function (n) { gems = n; refreshObjective(); },
    openAll: function () { for (var id in map.gates) map.gates[id].open = true; rebuild(); if (fog && fog.invalidate) fog.invalidate(); },
    reveal: function () { fog.revealAll(); },
    fog: function () { var n = 0; for (var i = 0; i < fog.explored.length; i++) if (fog.explored[i]) n++; return { clearAll: fog.clearAll, explored: n, total: fog.explored.length, boost: fog.getRadiusBoost ? fog.getRadiusBoost() : 0 }; },
    tile: function (tx, ty) { var i = ty * map.w + tx; return { solid: map.solid[i], dyn: dyn[i], explored: fog.explored[i], vis: fog.vis[i] }; },
    info: function () {
      return {
        state: state, mp: isMp(), room: Net && Net.room ? Net.room.code : null,
        levelId: map && map.levelId, seed: map && map.seed, mutator: map && map.mutator,
        x: player && player.x, y: player && player.y, gems: gems, myGems: myGems, hints: hints,
        combo: combo, maxCombo: maxCombo, shieldCount: shieldCount,
        bossHp: isMp() ? mpBossHp : spBossHp,
        bossMaxHp: isMp() ? mpBossMaxHp : spBossMaxHp,
        bossPhase: isMp() ? mpBossPhase : spBossPhase,
        musicMode: EG.Audio && EG.Audio.getMusicMode ? EG.Audio.getMusicMode() : curMusicMode,
        peers: Object.keys(peers).length,
        zone: zoneNow, clock: clock, obj: obj.text,
        frames: frameN, frameMs: frameN ? Math.round(frameMs / frameN * 10) / 10 : 0,
        renderMs: renderN ? Math.round(renderMs / renderN * 10) / 10 : 0
      };
    },
    q: function () { return EG.UI.current(); },
    zoom: function (z) { zoom = z; },
    cam: function (x, y) { if (x == null) { camLock = false; return; } cam.x = x; cam.y = y; camLock = true; },
    screen: function (tx, ty) { var p = WP(tx, ty); return [(p[0] - cam.x) * zoom + vw / 2, (p[1] - cam.y) * zoom + vh / 2, zoom]; },
    bench: function (n) { var t0 = performance.now(); for (var i = 0; i < (n || 20); i++) render(); return (performance.now() - t0) / (n || 20); },
    ents: function () { return ents; },
    peers: function () { return peers; },
    locks: function () { return entityLocks; },
    triggerPowerup: function (arg) {
      if (arg === 'shield' || arg === 'radar' || arg === 'boots') {
        applyPowerupEffect(arg, player.x, player.y);
        return EG.debug.stats();
      }
      if (typeof arg === 'string') {
        var found = findEntById(arg);
        if (found && found.type === 'powerup') {
          collectPowerup(found);
          return EG.debug.stats();
        }
      }
      for (var i = 0; i < ents.length; i++) {
        if (ents[i].type === 'powerup' && !ents[i].taken) {
          collectPowerup(ents[i]);
          return EG.debug.stats();
        }
      }
      applyPowerupEffect('shield', player.x, player.y);
      return EG.debug.stats();
    },
    dash: function (force) {
      if (force) dashCd = 0;
      return useDash();
    },
    flare: function (force) {
      if (force) flareCd = 0;
      return useFlare();
    },
    stats: function () {
      return {
        combo: combo, maxCombo: maxCombo, fever: combo >= 3,
        shieldCount: shieldCount, radarT: radarT, bootsT: bootsT,
        dashT: dashT, dashCd: dashCd, flareT: flareT, flareCd: flareCd,
        runRight: runRight, runWrong: runWrong, runBossHits: runBossHits,
        bossHp: isMp() ? mpBossHp : spBossHp,
        bossMaxHp: isMp() ? mpBossMaxHp : spBossMaxHp,
        bossPhase: isMp() ? mpBossPhase : spBossPhase,
        mutator: map && map.mutator,
        portalCool: portalCool,
        pings: pings.length,
        floats: floats.length,
        onboardStep: onboardStep
      };
    },
    portals: function () {
      var out = [];
      for (var i = 0; i < ents.length; i++) {
        var e = ents[i];
        if (e.type === 'portal') out.push({ id: e.id, pairId: e.pairId, tx: e.tx, ty: e.ty, x: e.x, y: e.y, targetX: e.targetX, targetY: e.targetY });
      }
      return out;
    },
    powerups: function () {
      var out = [];
      for (var i = 0; i < ents.length; i++) {
        var e = ents[i];
        if (e.type === 'powerup') out.push({ id: e.id, power: e.power, tx: e.tx, ty: e.ty, x: e.x, y: e.y, taken: !!e.taken });
      }
      return out;
    },
    minions: function () {
      var out = [];
      for (var i = 0; i < ents.length; i++) {
        var e = ents[i];
        if (e.type === 'minion') {
          out.push({
            id: e.id, tx: e.tx, ty: e.ty, x: e.x, y: e.y,
            fx: e.fx, fy: e.fy, alert: e.alert || 0, chasing: !!e.chasing,
            beaten: !!e.beaten, patrolLen: e.patrol ? e.patrol.length : 0,
            patrolSpeed: e.patrolSpeed || 0.95
          });
        }
      }
      return out;
    },
    musicMode: function () {
      return EG.Audio && typeof EG.Audio.getMusicMode === 'function' ? EG.Audio.getMusicMode() : curMusicMode;
    },
    saveSummary: function () { return getSaveSummary(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
