/* 怪盗疯人院 · 单词大冒险
 * game.js —— 主循环：输入、移动、互动、渲染、存档 */
(function () {
  'use strict';
  var EG = window.EG, S = EG.sketch, A = EG.ART, ISO = EG.ISO, UI = EG.UI, Q = EG.Quiz;
  var TW = ISO.TW, TH = ISO.TH, WP = A.WP;
  var SAVE_KEY = 'egg-detective-save-v1', CFG_KEY = 'egg-detective-cfg-v1';
  var NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  var cv, g, vw = 0, vh = 0, dpr = 1, zoom = 1;
  var cam = { x: 0, y: 0 };
  var map, fog, light, puffs, frameCv, paperPat, mini, mg;
  var chunks = {};
  var dyn, sight;
  var player, ents = [], entAt = {};
  var keys = {}, path = null, goal = null, bumpT = 0, stepT = 0, stuckT = 0;
  var state = 'loading';
  var T = 0, lastT = 0, clock = 0;
  var gems = 0, hints = 0, gemTotal = 0;
  var bubbles = [], sparks = [], zoneNow = -1;
  var obj = { text: '', icon: '', tx: 0, ty: 0, on: false };
  var lights = [], drawList = [];
  var cfg = { sound: true };
  var saveT = 0, miniT = 0, objT = 0, moodT = 0;
  var touch = false, audio = null, camLock = false;
  var frameN = 0, frameMs = 0, renderN = 0, renderMs = 0;

  /* ---------- 音效（WebAudio 合成） ---------- */
  var SFX = {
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
  function sfx(name) {
    if (!cfg.sound) return;
    try {
      if (!audio) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC();
      }
      if (audio.state === 'suspended') audio.resume();
      var t = audio.currentTime, d = SFX[name] || SFX.click;
      for (var i = 0; i < d.length; i++) {
        var f = d[i], o = audio.createOscillator(), gn = audio.createGain();
        o.type = f[3];
        o.frequency.value = f[0];
        gn.gain.setValueAtTime(0.0001, t + f[1]);
        gn.gain.exponentialRampToValueAtTime(f[4], t + f[1] + 0.012);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + f[1] + f[2]);
        o.connect(gn);
        gn.connect(audio.destination);
        o.start(t + f[1]);
        o.stop(t + f[1] + f[2] + 0.03);
      }
    } catch (e) { /* 没有声音也没关系 */ }
  }

  /* ---------- 设置与存档 ---------- */
  function loadCfg() {
    try {
      var c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (c) cfg.sound = c.sound !== false;
    } catch (e) { /* 忽略 */ }
  }
  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { /* 忽略 */ }
  }
  function snapshot() {
    var ids = { taken: [], opened: [], beaten: [], gave: [] }, gates = [], exp = '', i;
    ents.forEach(function (e) {
      if (e.type === 'gem' && e.taken) ids.taken.push(e.id);
      if (e.type === 'chest' && e.opened) ids.opened.push(e.id);
      if ((e.type === 'minion' || e.type === 'boss') && e.beaten) ids.beaten.push(e.id);
      if (e.type === 'patient' && e.gave) ids.gave.push(e.id);
    });
    for (var id in map.gates) if (map.gates[id].open) gates.push(id);
    for (i = 0; i < fog.explored.length; i++) exp += fog.explored[i] ? '1' : '0';
    return {
      v: 1, gems: gems, hints: hints, clock: clock, x: player.x, y: player.y, ids: ids, gates: gates,
      exit: exitEnt().open, explored: exp, clear: fog.clearAll
    };
  }
  function writeSave() {
    if (state === 'loading' || state === 'title' || state === 'win') return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) { /* 忽略 */ }
  }
  function readSave() {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      return s && s.v === 1 && s.ids ? s : null;
    } catch (e) { return null; }
  }
  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 忽略 */ }
  }
  function applySave(s) {
    resetWorld();
    var set = {};
    ['taken', 'opened', 'beaten', 'gave'].forEach(function (k) { s.ids[k].forEach(function (id) { set[id] = 1; }); });
    ents.forEach(function (e) {
      if (!set[e.id]) return;
      if (e.type === 'gem') e.taken = true;
      else if (e.type === 'chest') e.opened = true;
      else if (e.type === 'minion' || e.type === 'boss') e.beaten = true;
      else if (e.type === 'patient') e.gave = true;
    });
    s.gates.forEach(function (id) { if (map.gates[id]) map.gates[id].open = true; });
    exitEnt().open = !!s.exit;
    gems = s.gems || 0;
    hints = s.hints || 0;
    clock = s.clock || 0;
    player.x = s.x;
    player.y = s.y;
    for (var i = 0; i < fog.explored.length && i < s.explored.length; i++) fog.explored[i] = s.explored.charAt(i) === '1' ? 1 : 0;
    if (s.clear) fog.revealAll();
    rebuild();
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
  function resetWorld() {
    ents = [];
    entAt = {};
    dyn = new Uint8Array(map.w * map.h);
    sight = new Uint8Array(map.w * map.h);
    var i, e, ng = 0, nc = 0;
    for (i = 0; i < map.ents.length; i++) {
      e = map.ents[i];
      e.taken = false; e.opened = false; e.beaten = false; e.gave = false; e.talk = 0;
      if (e.type === 'gem') { e.ci = (e.tx * 3 + e.ty * 5) % 4; e.seed = e.tx * 31 + e.ty; ng++; }
      if (e.type === 'chest') nc++;
      ents.push(e);
      entAt[e.ty * map.w + e.tx] = e;
    }
    for (var id in map.gates) map.gates[id].open = false;
    player = { x: map.start.x, y: map.start.y, flip: false, back: false, walk: 0, moving: false, mood: '' };
    gems = 0; hints = 0; clock = 0;
    gemTotal = ng + nc * 2;
    bubbles = [];
    sparks = [];
    zoneNow = -1;
    path = null; goal = null; bumpT = 0; stuckT = 0;
    rebuild();
  }
  /* 动态阻挡与视线阻挡（铁门、宝箱、小兵、Boss、出口） */
  function rebuild() {
    var W = map.w, i;
    dyn.fill(0);
    for (i = 0; i < W * map.h; i++) sight[i] = (map.tiles[i] === 0 || map.tiles[i] === 2) ? 1 : 0;
    ents.forEach(function (e) {
      var idx = e.ty * W + e.tx, t = e.type;
      if (t === 'gate') { if (!e.gate.open) { dyn[idx] = 1; sight[idx] = 1; } }
      else if (t === 'chest') { if (!e.opened) dyn[idx] = 1; }
      else if (t === 'minion' || t === 'boss') { if (!e.beaten) dyn[idx] = 1; }
      else if (t === 'patient') dyn[idx] = 1;
      else if (t === 'exit') { if (!e.open) { dyn[idx] = 1; sight[idx] = 1; } }
    });
  }

  /* ---------- 碰撞与寻路 ---------- */
  function hits(x, y) {
    var r = 0.27, W = map.w, H = map.h;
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
  function lineFree(x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.15);
    for (var i = 1; i <= n; i++) {
      var t = i / n;
      if (hits(x0 + dx * t, y0 + dy * t)) return false;
    }
    return true;
  }
  function walkable(i) { return !map.solid[i] && !dyn[i]; }
  /* 广度优先寻路；铁门算可通行（走到门前会被拦下并触发开门） */
  function findPath(goals) {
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
          var e = entAt[n];
          if (!(e && e.type === 'gate' && !e.gate.open)) continue;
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
    if (!path && e) trigger(e);
  }
  function goToTile(tx, ty) {
    var W = map.w, H = map.h, goals = [], r, x, y, i;
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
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
  function goToEnt(e) {
    var W = map.w, goals = [], i = e.ty * W + e.tx;
    if (walkable(i)) goals.push(i);
    for (var k = 0; k < 4; k++) {
      var x = e.tx + NB[k][0], y = e.ty + NB[k][1];
      if (x < 0 || y < 0 || x >= W || y >= map.h) continue;
      i = y * W + x;
      if (walkable(i)) goals.push(i);
    }
    setPath(findPath(goals), e);
  }

  /* ---------- 互动 ---------- */
  function reach(e) {
    if (e.type === 'boss') return 1.6;
    if (e.type === 'gem') return 0.62;
    if (e.type === 'exit') return 0.75;
    if (e.type === 'gate' || e.type === 'minion') return 1.02;
    return 1.2;
  }
  function canUse(e) {
    switch (e.type) {
      case 'gem': return !e.taken;
      case 'chest': return !e.opened;
      case 'minion': case 'boss': return !e.beaten;
      case 'gate': return !e.gate.open;
      case 'exit': return e.open;
      case 'patient': case 'sign': return true;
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
    }
    return 60;
  }
  var ENC = {
    gem:    { icon: '💎', title: '单词宝石', need: 1, hearts: 0, kinds: ['en2zh', 'en2zh', 'zh2en', 'zh2en', 'pic', 'listen'], winText: '宝石到手！', reward: '' },
    chest:  { icon: '📦', title: '宝箱', need: 2, hearts: 3, kinds: ['spell', 'spell', 'en2zh', 'zh2en'], winText: '宝箱打开了！', reward: '获得 2 颗宝石和 1 张提示卡' },
    minion: { icon: '🕵️', title: '怪盗小兵', need: 3, hearts: 3, kinds: ['spell', 'en2zh', 'listen', 'zh2en', 'fill', 'pic'], winText: '小兵逃跑了！', reward: '路让开了，继续前进吧' },
    gate:   { icon: '🚪', title: '铁门', need: 3, hearts: 3, kinds: ['en2zh', 'zh2en', 'spell', 'listen', 'pic'], winText: '咔哒——门开了！', reward: '' },
    boss:   { icon: '🎩', title: '怪盗', need: 6, hearts: 3, boss: true, kinds: ['sort', 'sort', 'spell', 'en2zh', 'zh2en', 'listen'], winText: '怪盗被抓住了！', reward: '大宝石到手！出口已经打开，回门厅离开吧' }
  };
  function encounter(e, kind) {
    var c = ENC[kind], title = c.title, need = c.need, reward = c.reward;
    if (kind === 'gate') { title = e.gate.cfg.name; need = e.gate.cfg.q; reward = e.gate.cfg.tip || ''; }
    state = 'quiz';
    keys = {};
    path = null; goal = null;
    sfx('click');
    UI.encounter({
      icon: c.icon, title: title, need: need, hearts: c.hearts, kinds: c.kinds, boss: c.boss, winText: c.winText, reward: reward,
      onEnd: function (r) {
        state = 'play';
        if (r.win) win(e, kind);
        else {
          player.mood = 'sad';
          moodT = 1.6;
          if (r.left) UI.toast('先离开一会儿，等会儿再来');
        }
        writeSave();
      }
    });
  }
  function burst(x, y, ci) {
    var p = WP(x, y, 24), cols = ['#5fd0c0', '#f29bb5', '#f2c84b', '#9b8cd6'];
    for (var i = 0; i < 12; i++) {
      var a = Math.random() * 6.2832, v = 40 + Math.random() * 90;
      sparks.push({ x: p[0], y: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.7, max: 0.7, r: 3 + Math.random() * 4, col: cols[(ci + i) % 4] });
    }
  }
  function openGate(gt) {
    gt.open = true;
    sfx('gate');
    burst(gt.x, gt.y, 1);
    UI.toast(gt.cfg.name + '打开了！');
    rebuild();
    refreshObjective();
  }
  function win(e, kind) {
    player.mood = 'happy';
    moodT = 1.8;
    if (kind === 'gem') {
      e.taken = true; gems++;
      sfx('gem'); burst(e.x, e.y, e.ci);
      UI.toast('💎 宝石 +1');
    } else if (kind === 'chest') {
      e.opened = true; gems += 2; hints++;
      sfx('chest'); burst(e.x, e.y, 2);
      UI.toast('💎 宝石 +2　💡 提示卡 +1');
    } else if (kind === 'minion') {
      e.beaten = true;
      sfx('gate'); burst(e.x, e.y, 3);
    } else if (kind === 'gate') {
      openGate(e.gate);
    } else if (kind === 'boss') {
      e.beaten = true;
      exitEnt().open = true;
      fog.revealAll();
      sfx('win'); burst(e.x, e.y, 2);
      UI.banner('出口已打开');
    }
    rebuild();
    refreshObjective();
  }
  var PATIENT_LINES = ['I feel scared!', 'Where is my cap?', 'Thank you!', 'Be careful!'];
  function trigger(e) {
    if (!e || state !== 'play') return;
    var t = e.type;
    if (t === 'gem' || t === 'chest' || t === 'minion' || t === 'boss') { encounter(e, t); return; }
    if (t === 'gate') {
      var gt = e.gate, c = gt.cfg;
      if (c.need && gems < c.need) {
        UI.toast('还差 ' + (c.need - gems) + ' 颗宝石才能打开' + c.name);
        sfx('bad');
        return;
      }
      if (!c.q) { openGate(gt); return; }
      encounter(e, 'gate');
      return;
    }
    if (t === 'exit') { if (e.open) finish(); return; }
    if (t === 'patient') {
      e.talk = 3;
      sfx('hint');
      if (!e.gave) { e.gave = true; hints++; UI.toast('病人：Thank you! 给你 1 张提示卡 💡'); }
      else UI.toast('病人：' + PATIENT_LINES[(Math.random() * PATIENT_LINES.length) | 0]);
      refreshObjective();
      return;
    }
    if (t === 'sign') {
      sfx('click');
      var need = map.gates['8'].cfg.need;
      UI.toast(e.ty < 15 ? '路牌：北边是院长室，需要 ' + need + ' 颗宝石' : '路牌：储藏室在东边，花园在西北边');
    }
  }
  function arrive() {
    var e = goal;
    goal = null;
    if (e && canUse(e) && dist(e) < 1.5) trigger(e);
  }

  /* ---------- 目标提示 ---------- */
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
  function refreshObjective() {
    var g8 = map.gates['8'], need = g8.cfg.need, text, icon = '💎', tx = 0, ty = 0, on = false;
    if (bossEnt().beaten) {
      var ex = exitEnt();
      text = '大宝石到手！回门厅，从出口离开';
      icon = '🚪'; tx = ex.x; ty = ex.y; on = true;
    } else if (gems >= need) {
      text = '宝石集齐了！去院长室大门挑战怪盗';
      icon = '🎩'; tx = g8.x; ty = g8.y; on = true;
    } else {
      text = '收集单词宝石：还差 ' + (need - gems) + ' 颗';
      var t = scanTargets();
      if (t) { icon = t.icon; tx = t.x; ty = t.y; on = true; }
    }
    obj.text = text; obj.icon = icon; obj.tx = tx; obj.ty = ty; obj.on = on;
    UI.hud({ gems: gems, hints: hints, obj: text });
  }

  /* ---------- 每帧更新 ---------- */
  function inputDir() {
    var sx = 0, sy = 0;
    if (keys.ArrowLeft || keys.KeyA) sx -= 1;
    if (keys.ArrowRight || keys.KeyD) sx += 1;
    if (keys.ArrowUp || keys.KeyW) sy -= 1;
    if (keys.ArrowDown || keys.KeyS) sy += 1;
    if (!sx && !sy) return null;
    var dx = sx + sy, dy = sy - sx, l = Math.sqrt(dx * dx + dy * dy);
    return [dx / l, dy / l];
  }
  /* 帧间隔较长时拆成小步，避免一步跨过墙或铁门 */
  function update(dt) {
    var n = Math.max(1, Math.ceil(dt / 0.034)), h = dt / n;
    for (var s = 0; s < n && state === 'play'; s++) step(h);
  }
  function step(dt) {
    var W = map.w, dir = inputDir(), vx = 0, vy = 0, i;
    clock += dt;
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
    var sp = 3.9 * dt, moved = false, blocked = false;
    if (vx || vy) {
      var ox = player.x, oy = player.y;
      if (!hits(player.x + vx * sp, player.y)) player.x += vx * sp;
      if (!hits(player.x, player.y + vy * sp)) player.y += vy * sp;
      moved = player.x !== ox || player.y !== oy;
      blocked = !moved;
      var sxs = vx - vy;
      if (sxs > 0.2) player.flip = false; else if (sxs < -0.2) player.flip = true;
      player.back = (vx + vy) < -0.2;
      if (moved) {
        player.walk += dt * 13;
        stepT -= dt;
        if (stepT <= 0) { stepT = 0.3; sfx('step'); }
      }
    }
    player.moving = moved;
    if (path && blocked) {
      stuckT += dt;
      if (stuckT > 0.8) { path = null; goal = null; stuckT = 0; }
    } else stuckT = 0;

    /* 互动：宝石 / 小兵 / Boss / 出口自动触发，其余靠按键、点击或顶着走 */
    var near = nearest(), push = 0;
    if (near && (vx || vy)) {
      var px = near.x - player.x, py = near.y - player.y, pl = Math.sqrt(px * px + py * py) || 1;
      push = (px * vx + py * vy) / pl;
    }
    bumpT = 0;
    if (near) {
      var t = near.type;
      if (t === 'gem' || t === 'minion' || t === 'boss' || t === 'exit') { trigger(near); if (state !== 'play') return; }
      else if (goal === near) { goal = null; path = null; trigger(near); if (state !== 'play') return; }
      else if (blocked && push > 0.5) {
        bumpT += dt;
        if (bumpT > 0.2) { bumpT = 0; trigger(near); if (state !== 'play') return; }
      }
    }
    /* 院长室大门：宝石够了走近就开 */
    var g8 = map.gates['8'];
    if (!g8.open && gems >= g8.cfg.need) {
      var dx8 = g8.x - player.x, dy8 = g8.y - player.y;
      if (dx8 * dx8 + dy8 * dy8 < 3.2) { openGate(g8); UI.banner('院长室大门打开了！'); }
    }

    for (i = 0; i < ents.length; i++) if (ents[i].talk > 0) ents[i].talk -= dt;
    if (moodT > 0) { moodT -= dt; if (moodT <= 0) player.mood = ''; }

    var zi = map.zoneOf[Math.floor(player.y) * W + Math.floor(player.x)];
    if (zi >= 0 && zi !== zoneNow) {
      zoneNow = zi;
      UI.banner(map.zones[zi].name);
    }
    objT -= dt;
    if (objT <= 0) { objT = 0.5; refreshObjective(); }
  }

  function updateFx(dt) {
    var i, b, s;
    for (i = bubbles.length - 1; i >= 0; i--) {
      b = bubbles[i];
      b.t += dt;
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
  function fadeFor(tx, ty, ptx, pty) {
    var dx = tx - ptx, dy = ty - pty;
    if (dx < 0 || dy < 0 || dx > 1 || dy > 1 || (dx === 0 && dy === 0)) return 1;
    return (dx === 1 && dy === 1) ? 0.3 : 0.5;
  }
  function drawWall(o, ptx, pty) {
    var W = map.w, x = o.x, y = o.y, i = o.i;
    var mask = (x > 0 && map.tiles[i - 1] === 2 ? 1 : 0) | (x < W - 1 && map.tiles[i + 1] === 2 ? 2 : 0) |
               (y < map.h - 1 && map.tiles[i + W] === 2 ? 4 : 0) | (y > 0 && map.tiles[i - W] === 2 ? 8 : 0);
    var spr = A.wallSprite(map.wallStyle[i] || 'corridor', mask, S.hash2(x, y, 7) < 0.5 ? 0 : 1);
    S.drawSprite(g, spr, o.p + TW / 2, o.py + TH / 2, fog.alpha(i) * fadeFor(x, y, ptx, pty));
  }
  function drawEnt(e, px, py, ptx, pty) {
    var t = e.type, al = fog.alpha(e.ty * map.w + e.tx), f = fadeFor(e.tx, e.ty, ptx, pty);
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
    } else if (t === 'chest') {
      S.drawSprite(g, A.chestSprite(e.opened), px, py, al * f);
    } else if (t === 'gate') {
      S.drawSprite(g, A.gateSprite(e.dir, e.gate.open), px, py, al);
    } else if (t === 'exit') {
      S.drawSprite(g, A.exitSprite(e.open), px, py, al);
    } else if (t === 'lamp' || t === 'sign') {
      S.drawSprite(g, A.propSprite(t, (e.tx + e.ty) % 2), px, py, al * f);
    } else if (t === 'minion') {
      if (e.beaten) return;
      A.drawEgg(g, px, py - Math.abs(Math.sin(T * 3 + e.tx)) * 3, {
        scale: 0.92, seed: 11 + e.tx, boil: boil, hat: 'beanie', mask: true, stripes: '#6a4fa0', body: '#b9aee6',
        flip: player.x < e.x, walk: T * 3, mood: 'happy'
      });
    } else if (t === 'boss') {
      if (e.beaten) return;
      A.drawEgg(g, px, py - Math.abs(Math.sin(T * 2)) * 2, {
        scale: 1.5, seed: 21, boil: boil, hat: 'tophat', mask: true, cape: '#6a4fa0', mustache: true, monocle: true,
        body: '#c9c2e8', flip: player.x < e.x, mood: 'happy'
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
  function drawPlayer(px, py) {
    A.drawEgg(g, px, py - (player.moving ? Math.abs(Math.sin(player.walk)) * 2.5 : 0), {
      scale: 1, seed: 7, boil: Math.floor(T * 5.5), hat: 'detective', scarf: '#e8705a', lantern: true, pack: '#b07a4a',
      flip: player.flip, facing: player.back ? 'back' : 'front', walk: player.moving ? player.walk : 0,
      blink: (T % 3.1) < 0.12, mood: player.mood
    });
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
      if (!fog.explored[e.ty * W + e.tx]) continue;
      var q = WP(e.x, e.y);
      if (q[0] < vx0 - 70 || q[0] > vx1 + 70 || q[1] < vy0 - 20 || q[1] > vy1 + 170) continue;
      list.push({ d: e.x + e.y, k: 1, e: e, p: q[0], py: q[1] });
    }
    var pp = WP(player.x, player.y);
    list.push({ d: player.x + player.y, k: 2, p: pp[0], py: pp[1] });
    list.sort(function (m, n) { return m.d - n.d; });
    for (i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.k === 0) drawWall(o, ptx, pty);
      else if (o.k === 1) drawEnt(o.e, o.p, o.py, ptx, pty);
      else drawPlayer(o.p, o.py);
    }
  }
  function collectLights(vx0, vy0, vx1, vy1) {
    lights.length = 0;
    function add(wx, wy, r, a) {
      lights.push({ x: (wx - cam.x) * zoom + vw / 2, y: (wy - cam.y) * zoom + vh / 2, r: r * zoom, a: a });
    }
    var p = WP(player.x, player.y);
    add(p[0], p[1] - 24, 190, 0.95 * (0.93 + 0.07 * Math.sin(T * 9) * Math.sin(T * 5.3)));
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i], t = e.type;
      if (!fog.explored[e.ty * map.w + e.tx]) continue;
      var q = WP(e.x, e.y);
      if (q[0] < vx0 - 140 || q[0] > vx1 + 140 || q[1] < vy0 - 60 || q[1] > vy1 + 200) continue;
      if (t === 'lamp') add(q[0], q[1] - 62, 125, 0.85);
      else if (t === 'gem' && !e.taken) add(q[0], q[1] - 16, 46, 0.6);
      else if (t === 'exit') add(q[0], q[1] - 30, e.open ? 130 : 84, e.open ? 0.95 : 0.5);
      else if (t === 'boss' && !e.beaten) add(q[0], q[1] - 30, 110, 0.6);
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
    c.font = 'bold 15px ' + EG.FONT;
    var w = Math.min(280, c.measureText(text).width + 24), h = 30, x0 = x - w / 2, y0 = y - h;
    S.shape(c, [[x0 + 10, y0], [x0 + w - 10, y0], [x0 + w, y0 + h / 2], [x0 + w - 10, y0 + h], [x + 8, y0 + h],
      [x, y0 + h + 9], [x - 8, y0 + h], [x0 + 10, y0 + h], [x0, y0 + h / 2]],
      { fill: '#fbf5e6', seed: 5 + text.length, width: 1.6, amp: 0.6, blots: 0, passes: 1 });
    S.text(c, text, x, y0 + h / 2 + 1, { size: 15, color: EG.INK });
    c.restore();
  }
  function drawWorldUI() {
    var i;
    for (i = 0; i < sparks.length; i++) {
      var s = sparks[i];
      g.globalAlpha = Math.max(0, s.life / s.max);
      g.fillStyle = s.col;
      star4(g, s.x, s.y, s.r);
    }
    g.globalAlpha = 1;
    for (i = 0; i < bubbles.length; i++) {
      var b = bubbles[i];
      bubble(g, b.x, b.y, b.text, Math.min(1, (b.ttl - b.t) * 3, b.t * 8));
    }
    var n = state === 'play' ? nearest() : null;
    if (n && (n.type === 'gate' || n.type === 'chest' || n.type === 'patient' || n.type === 'sign')) {
      var q = WP(n.x, n.y);
      bubble(g, q[0], q[1] - entH(n) - 14 + Math.sin(T * 5) * 2, touch ? '点「互动」' : '空格 / E', 1);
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
  function heavyNow() {
    return !!fog.heavy[Math.floor(player.y) * map.w + Math.floor(player.x)];
  }
  function render() {
    var k = dpr * zoom, ox = dpr * (vw / 2 - cam.x * zoom), oy = dpr * (vh / 2 - cam.y * zoom);
    var hw = vw / 2 / zoom, hh = vh / 2 / zoom;
    var vx0 = cam.x - hw, vx1 = cam.x + hw, vy0 = cam.y - hh, vy1 = cam.y + hh;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#1d1836';
    g.fillRect(0, 0, vw, vh);
    g.setTransform(k, 0, 0, k, ox, oy);
    drawGround(vx0, vy0, vx1, vy1);
    fog.draw(g);
    drawSprites(vx0, vy0, vx1, vy1);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    collectLights(vx0, vy0, vx1, vy1);
    light.draw(g, vw, vh, lights, heavyNow() ? '#8d8ac6' : '#a9a6dc');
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
    ents.forEach(function (e) {
      if (!fog.explored[e.ty * map.w + e.tx]) return;
      var col = null;
      if (e.type === 'gem') { if (!e.taken) col = '#2fb8a6'; }
      else if (e.type === 'chest') { if (!e.opened) col = '#a8754a'; }
      else if (e.type === 'gate') { if (!e.gate.open) col = '#e8705a'; }
      else if (e.type === 'minion') { if (!e.beaten) col = '#6a4fa0'; }
      else if (e.type === 'boss') { if (!e.beaten) col = '#2b2238'; }
      else if (e.type === 'exit') col = e.open ? '#5fa53a' : '#8f8a9c';
      if (!col) return;
      c.fillStyle = col;
      c.beginPath();
      c.arc(ox + (e.x - e.y) * k, oy + (e.x + e.y) * k / 2, 3.4, 0, 6.2832);
      c.fill();
    });
    c.fillStyle = '#ffd95a';
    c.strokeStyle = '#2b2238';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(ox + (player.x - player.y) * k, oy + (player.x + player.y) * k / 2, 5.5, 0, 6.2832);
    c.fill();
    c.stroke();
  }

  /* ---------- 流程 ---------- */
  function startGame(fresh) {
    if (fresh) { resetWorld(); fog.reset(); }
    else { applySave(readSave()); fog.dirty = true; }
    var p = WP(player.x, player.y);
    cam.x = p[0];
    cam.y = p[1] - 22;
    state = 'play';
    objT = 0;
    UI.hideTitle();
    refreshObjective();
    writeSave();
  }
  function finish() {
    state = 'win';
    keys = {};
    sfx('win');
    var sum = Q.summary(), mm = Math.floor(clock / 60), ss = Math.floor(clock % 60);
    var acc = (sum.right + sum.bad) ? Math.round(sum.right * 100 / (sum.right + sum.bad)) : 100;
    clearSave();
    UI.openWin({
      time: mm + ' 分 ' + (ss < 10 ? '0' : '') + ss + ' 秒',
      gems: gems, gemTotal: gemTotal, acc: acc, mastered: sum.mastered, total: sum.total,
      wrong: Q.mistakes().slice(0, 24)
    });
  }
  var api = {
    sfx: sfx,
    hints: function () { return hints; },
    useHint: function () {
      if (hints <= 0) return false;
      hints--;
      UI.hud({ gems: gems, hints: hints, obj: obj.text });
      return true;
    },
    modal: function (open) {
      if (open) { if (state === 'play') state = 'modal'; }
      else if (state === 'modal') state = 'play';
    },
    newGame: function () {
      if (readSave()) UI.confirm('开始新的冒险会覆盖现在的进度，确定吗？', '重新开始', function () { startGame(true); });
      else startGame(true);
    },
    continueGame: function () { startGame(!readSave()); },
    resetGame: function () { clearSave(); startGame(true); },
    toTitle: function () { state = 'title'; UI.showTitle(!!readSave()); },
    soundOn: function () { return cfg.sound; },
    setSound: function (on) { cfg.sound = !!on; saveCfg(); UI.sound(cfg.sound); },
    toggleSound: function () { api.setSound(!cfg.sound); sfx('click'); },
    cfgChanged: function () { saveCfg(); objT = 0; },
    act: function () { trigger(nearest()); },
    practice: function (words) {
      if (!words.length) { UI.toast('没有错题，太棒了！'); return; }
      var from = state;
      state = 'quiz';
      UI.encounter({
        icon: '📝', title: '错题特训', need: Math.min(5, words.length), hearts: 0, words: words,
        kinds: ['en2zh', 'zh2en', 'spell', 'pic', 'listen'], winText: '特训完成！', reward: '错题又练了一遍，记得更牢了',
        onEnd: function (r) {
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
    var f0 = performance.now();
    if (state === 'play') update(dt);
    var p = WP(player.x, player.y), k = Math.min(1, dt * 7);
    var sway = state === 'title' ? Math.sin(T * 0.25) * 70 : 0;
    if (!camLock) {
      cam.x += (p[0] + sway - cam.x) * k;
      cam.y += (p[1] - 22 - cam.y) * k;
    }
    fog.update(dt, player.x, player.y, sight);
    puffs.update(dt, cam, vw / 2 / zoom, vh / 2 / zoom);
    updateFx(dt);
    var r0 = performance.now();
    render();
    renderN++;
    renderMs += performance.now() - r0;
    frameN++;
    frameMs += performance.now() - f0;
    if (state === 'play') {
      saveT += dt;
      if (saveT > 6) { saveT = 0; writeSave(); }
    }
    miniT -= dt;
    if (miniT <= 0 && state !== 'title' && state !== 'loading') { miniT = 0.5; drawMini(); }
  }

  /* ---------- 启动 ---------- */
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
    var best = null, bd = 1e9;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (!canUse(e) || !fog.explored[e.ty * map.w + e.tx]) continue;
      var p = WP(e.x, e.y), dx = wx - p[0], dy = wy - p[1], h = entH(e);
      if (dx > -28 && dx < 28 && dy > -h && dy < 10) {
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
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var k = e.code || e.key;
      if (state !== 'play' || UI.busy()) return;
      if (k === 'Space' || k === 'Enter' || k === 'KeyE') { trigger(nearest()); e.preventDefault(); return; }
      keys[k] = true;
      if (k.indexOf('Arrow') === 0) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { keys[e.code || e.key] = false; });
    window.addEventListener('blur', function () { keys = {}; });
    cv.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch' && !touch) { touch = true; UI.touch(true); }
      if (state !== 'play') return;
      var r = cv.getBoundingClientRect();
      click(e.clientX - r.left, e.clientY - r.top);
      e.preventDefault();
    });
    window.addEventListener('beforeunload', writeSave);
    document.addEventListener('visibilitychange', function () { if (document.hidden) writeSave(); });
  }
  function loadAll(done) {
    var CH = A.CH, list = [], ncx = Math.ceil(map.w / CH), ncy = Math.ceil(map.h / CH), i = 0;
    for (var cy = 0; cy < ncy; cy++) for (var cx = 0; cx < ncx; cx++) list.push([cx, cy]);
    function step() {
      var t0 = Date.now();
      while (i < list.length && Date.now() - t0 < 30) {
        var c = list[i++];
        chunks[c[0] + ',' + c[1]] = A.renderChunk(map, c[0], c[1]);
      }
      UI.loading(0.1 + 0.85 * i / list.length);
      if (i < list.length) setTimeout(step, 0);
      else setTimeout(function () { UI.loading(1); done(); }, 40);
    }
    step();
  }
  function boot() {
    cv = document.getElementById('stage');
    g = cv.getContext('2d');
    mini = document.getElementById('minimap');
    mg = mini.getContext('2d');
    map = EG.parseMap();
    loadCfg();
    Q.init();
    fog = new EG.Fog(map);
    light = new EG.Light();
    puffs = new EG.Puffs(12);
    paperPat = g.createPattern(S.paperTexture(256, 9, null), 'repeat');
    resetWorld();
    resize();
    bind();
    UI.init(api);
    UI.sound(cfg.sound);
    loadAll(function () {
      state = 'title';
      UI.showTitle(!!readSave());
      var p = WP(player.x, player.y);
      cam.x = p[0];
      cam.y = p[1] - 22;
      lastT = performance.now();
      requestAnimationFrame(frame);
    });
  }
  /* 调试用（控制台里输入 EG.debug） */
  EG.debug = {
    tp: function (x, y) { player.x = x; player.y = y; path = null; goal = null; },
    gems: function (n) { gems = n; refreshObjective(); },
    openAll: function () { for (var id in map.gates) map.gates[id].open = true; rebuild(); },
    reveal: function () { fog.revealAll(); },
    fog: function () { var n = 0; for (var i = 0; i < fog.explored.length; i++) if (fog.explored[i]) n++; return { clearAll: fog.clearAll, explored: n, total: fog.explored.length }; },
    tile: function (tx, ty) { var i = ty * map.w + tx; return { solid: map.solid[i], dyn: dyn[i], explored: fog.explored[i], vis: fog.vis[i] }; },
    info: function () { return { state: state, x: player.x, y: player.y, gems: gems, hints: hints, zone: zoneNow, clock: clock, obj: obj.text, frames: frameN, frameMs: frameN ? Math.round(frameMs / frameN * 10) / 10 : 0, renderMs: renderN ? Math.round(renderMs / renderN * 10) / 10 : 0 }; },
    q: function () { return EG.UI.current(); },
    zoom: function (z) { zoom = z; },
    cam: function (x, y) { if (x == null) { camLock = false; return; } cam.x = x; cam.y = y; camLock = true; },
    screen: function (tx, ty) { var p = WP(tx, ty); return [(p[0] - cam.x) * zoom + vw / 2, (p[1] - cam.y) * zoom + vh / 2, zoom]; },
    bench: function (n) { var t0 = performance.now(); for (var i = 0; i < (n || 20); i++) render(); return (performance.now() - t0) / (n || 20); },
    ents: function () { return ents; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
