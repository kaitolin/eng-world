/* 怪盗疯人院 · 单词大冒险
 * art-tiles.js —— 等距 2.5D 瓦片：地面、墙体、地面装饰（手绘风格） */
(function () {
  'use strict';
  var EG = window.EG, S = EG.sketch;
  var TW = 64, TH = 32, WALL_H = 46, SS = 2;
  EG.ISO = { TW: TW, TH: TH, WALL_H: WALL_H, SS: SS };

  /* 瓦片局部坐标 → 像素（原点=瓦片中心地面；lx/ly∈[-0.5,0.5]；lz 为像素高度） */
  function P(lx, ly, lz) { return [(lx - ly) * TW / 2, (lx + ly) * TH / 2 - (lz || 0)]; }
  /* 世界坐标（格）→ 像素 */
  function WP(x, y, z) { return [(x - y) * TW / 2, (x + y) * TH / 2 - (z || 0)]; }

  /* ---------- 长方体 ---------- */
  function Box(x0, y0, x1, y1, z0, z1) {
    this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1; this.z0 = z0; this.z1 = z1;
  }
  Box.prototype.top = function () {
    return [P(this.x0, this.y0, this.z1), P(this.x1, this.y0, this.z1), P(this.x1, this.y1, this.z1), P(this.x0, this.y1, this.z1)];
  };
  /* 朝左下的面（y = y1） */
  Box.prototype.left = function () {
    return [P(this.x0, this.y1, this.z1), P(this.x1, this.y1, this.z1), P(this.x1, this.y1, this.z0), P(this.x0, this.y1, this.z0)];
  };
  /* 朝右下的面（x = x1） */
  Box.prototype.right = function () {
    return [P(this.x1, this.y1, this.z1), P(this.x1, this.y0, this.z1), P(this.x1, this.y0, this.z0), P(this.x1, this.y1, this.z0)];
  };
  /* 面内取点：u 沿面的水平方向 0..1，v 从顶到底 0..1 */
  Box.prototype.L = function (u, v) { return P(this.x0 + (this.x1 - this.x0) * u, this.y1, this.z1 + (this.z0 - this.z1) * v); };
  Box.prototype.R = function (u, v) { return P(this.x1, this.y1 + (this.y0 - this.y1) * u, this.z1 + (this.z0 - this.z1) * v); };
  Box.prototype.F = function (side, u, v) { return side ? this.R(u, v) : this.L(u, v); };

  function box(g, x0, y0, x1, y1, z0, z1, o) {
    var b = new Box(x0, y0, x1, y1, z0, z1);
    o = o || {};
    var sd = o.seed || 1, w = o.width || 1.4, amp = o.amp == null ? 0.8 : o.amp;
    var base = { width: w, amp: amp, blots: o.blots, passes: o.passes, inkAlpha: o.inkAlpha };
    function opt(fill, k) {
      var r = { fill: fill, seed: sd + k, width: w, amp: amp, blots: o.blots, passes: o.passes, inkAlpha: o.inkAlpha };
      return r;
    }
    if (o.left) S.shape(g, b.left(), opt(o.left, 1));
    if (o.right) S.shape(g, b.right(), opt(o.right, 2));
    if (o.top) S.shape(g, b.top(), opt(o.top, 3));
    return b;
  }

  /* ---------- 区域风格（疯人院为默认；古堡 / 钟楼在此基础上换色） ---------- */
  var STYLES = {
    lobby:    { floor: 'checker', checker: true, floorA: '#efe2c6', floorB: '#9fcfc4', wallTop: '#4a4263', wallL: '#eadfc8', wallR: '#cdbf9f', deco: 'wainscot', accent: '#6fb0a4', window: true },
    ward:     { floor: 'tiles', floorA: '#dcebd9', floorB: '#cfe2cf', wallTop: '#3f4a55', wallL: '#d6e6d6', wallR: '#b9cfbb', deco: 'stripe', accent: '#7fae9a', window: true },
    pharmacy: { floor: 'tiles', floorA: '#eef3f6', floorB: '#d7e6ef', wallTop: '#444b63', wallL: '#f1f4f6', wallR: '#d3dbe2', deco: 'tiles', accent: '#6aa7d8' },
    library:  { floor: 'plank', floorA: '#c89b6a', floorB: '#b98a5b', wallTop: '#4b3a3a', wallL: '#b07f52', wallR: '#94663f', deco: 'panel', accent: '#8a5a34' },
    kitchen:  { floor: 'checker', checker: true, floorA: '#f5e6c8', floorB: '#f0b98a', wallTop: '#4d4458', wallL: '#f3dfae', wallR: '#d9c08c', deco: 'tiles', accent: '#e39a62' },
    basement: { floor: 'stone', floorA: '#6f6a7d', floorB: '#625d70', wallTop: '#2c2a3c', wallL: '#6a6578', wallR: '#55505f', deco: 'brick', accent: '#4d4859' },
    garden:   { floor: 'grass', floorA: '#8fbf6a', floorB: '#84b561', wallTop: '#5f8f4a', wallL: '#6f9f55', wallR: '#5c8a47', deco: 'hedge', accent: '#f2d36b', h: 30 },
    director: { floor: 'carpet', floorA: '#7a5c9e', floorB: '#6d5190', wallTop: '#3b2f55', wallL: '#8d6fb3', wallR: '#74589a', deco: 'wallpaper', accent: '#f2b84b', window: true },
    archive:  { floor: 'plank', floorA: '#b98a5b', floorB: '#ab7d50', wallTop: '#4b3a3a', wallL: '#a97a50', wallR: '#8c6240', deco: 'panel', accent: '#8a5a34' },
    corridor: { floor: 'stone', floorA: '#9aa3b8', floorB: '#8c95ab', wallTop: '#353a52', wallL: '#8a93ab', wallR: '#737c96', deco: 'brick', accent: '#6f9f7a' }
  };

  /* 只覆盖颜色与点缀，地板画法（checker / plank / grass…）沿用 STYLES */
  var THEME_PALETTES = {
    manor: {
      lobby:    { floorA: '#6a3a52', floorB: '#2e2744', wallTop: '#241c30', wallL: '#6d5a78', wallR: '#4a3c58', accent: '#e7b15c' },
      ward:     { floorA: '#4a3d62', floorB: '#3a3154', wallTop: '#221a30', wallL: '#6b5878', wallR: '#4c4060', accent: '#c47a8a' },
      pharmacy: { floorA: '#3d3a58', floorB: '#2c2944', wallTop: '#1e1a2e', wallL: '#5c5678', wallR: '#433e5c', accent: '#d7a15a' },
      library:  { floorA: '#6b3a42', floorB: '#4e2a36', wallTop: '#2a1c24', wallL: '#7a4a52', wallR: '#5c343e', accent: '#e6b56a' },
      kitchen:  { floorA: '#5c3344', floorB: '#3d2838', wallTop: '#261820', wallL: '#7a5348', wallR: '#5c3c38', accent: '#e09a55' },
      basement: { floorA: '#3a354c', floorB: '#2a2638', wallTop: '#16141f', wallL: '#4a455c', wallR: '#353044', accent: '#8a7048' },
      garden:   { floorA: '#3d5a48', floorB: '#2f4a3c', wallTop: '#1e3328', wallL: '#4d6a52', wallR: '#3a5244', accent: '#e6c56a', h: 30 },
      director: { floorA: '#5a2a48', floorB: '#3e1e38', wallTop: '#1c1020', wallL: '#6e3a58', wallR: '#522844', accent: '#f0c56a' },
      archive:  { floorA: '#4a3048', floorB: '#352438', wallTop: '#1c1420', wallL: '#5c3c50', wallR: '#442c3c', accent: '#d7a86a' },
      corridor: { floorA: '#3a3650', floorB: '#2c2840', wallTop: '#16141f', wallL: '#4e4868', wallR: '#3a3450', accent: '#e0b060' }
    },
    clockwork: {
      lobby:    { floorA: '#c4a15a', floorB: '#1e3a55', wallTop: '#102028', wallL: '#3d5c68', wallR: '#2a4450', accent: '#e6b04a' },
      ward:     { floorA: '#245868', floorB: '#1a4050', wallTop: '#0e242c', wallL: '#3a6870', wallR: '#2a5058', accent: '#d7a04a' },
      pharmacy: { floorA: '#1e4a58', floorB: '#163844', wallTop: '#0c2028', wallL: '#3a6878', wallR: '#285060', accent: '#e0b050' },
      library:  { floorA: '#2a4a62', floorB: '#1c384c', wallTop: '#101c28', wallL: '#3d5c70', wallR: '#2c4458', accent: '#e6b45a' },
      kitchen:  { floorA: '#3a5870', floorB: '#c4924a', wallTop: '#142028', wallL: '#4a6870', wallR: '#345058', accent: '#f0c060' },
      basement: { floorA: '#1a3040', floorB: '#122430', wallTop: '#0a141c', wallL: '#2c4450', wallR: '#1e343e', accent: '#b88840' },
      garden:   { floorA: '#1e5048', floorB: '#163c38', wallTop: '#0e2420', wallL: '#2a6058', wallR: '#1e4840', accent: '#e6c05a', h: 30 },
      director: { floorA: '#1a3060', floorB: '#c9a04a', wallTop: '#0c1428', wallL: '#2a4068', wallR: '#1e3050', accent: '#f0c86a' },
      archive:  { floorA: '#243848', floorB: '#1a2c38', wallTop: '#101820', wallL: '#3a5060', wallR: '#2a3c48', accent: '#d7a44a' },
      corridor: { floorA: '#1c3a48', floorB: '#142c38', wallTop: '#0c1820', wallL: '#2e4c58', wallR: '#203844', accent: '#e0a848' }
    }
  };

  function getStyle(styleId, theme) {
    var base = STYLES[styleId] || STYLES.corridor;
    if (!theme || theme === 'asylum') return base;
    var pack = THEME_PALETTES[theme];
    var over = pack && pack[styleId];
    if (!over) return base;
    var out = {}, k;
    for (k in base) out[k] = base[k];
    for (k in over) out[k] = over[k];
    return out;
  }

  /* ---------- 地面 ---------- */
  function corner(cx, cy) {
    return [
      (cx - cy) * TW / 2 + (S.hash2(cx, cy, 1) - 0.5) * 2.4,
      (cx + cy) * TH / 2 + (S.hash2(cx, cy, 2) - 0.5) * 1.6
    ];
  }
  function tileQuad(tx, ty, inset) {
    inset = inset || 0;
    return [
      WP(tx + inset, ty + inset), WP(tx + 1 - inset, ty + inset),
      WP(tx + 1 - inset, ty + 1 - inset), WP(tx + inset, ty + 1 - inset)
    ];
  }

  function paintFloor(g, tx, ty, st, tile) {
    var c = [corner(tx, ty), corner(tx + 1, ty), corner(tx + 1, ty + 1), corner(tx, ty + 1)];
    var h = S.hash2(tx, ty, 5);
    var col = tile === 4
      ? S.mix('#c4a574', '#a88b62', h)
      : (st.checker ? (((tx + ty) & 1) ? st.floorA : st.floorB) : S.mix(st.floorA, st.floorB, h));
    S.shape(g, c, { fill: col, seed: tx * 73 + ty * 151 + 3, width: 1, amp: 0.6, inkAlpha: 0.3, passes: 1, blots: 2, shadeA: 0.1, tintA: 0.14 });
    var r = S.rng(tx * 977 + ty * 131 + 9);
    var kind = tile === 4 ? 'path' : st.floor;
    var i, p, q;
    if (kind === 'grass') {
      for (i = 0; i < 4; i++) {
        p = WP(tx + 0.15 + r() * 0.7, ty + 0.15 + r() * 0.7);
        S.line(g, [[p[0] - 2.5, p[1] - 1], [p[0] - 0.5, p[1] - 5], [p[0] + 0.5, p[1] - 1], [p[0] + 2.5, p[1] - 4.5]], { ink: '#3f6b33', width: 1, amp: 0.4, seed: i + 3 + tx, passes: 1, alpha: 0.75 });
      }
      if (h > 0.7) {
        p = WP(tx + 0.2 + r() * 0.6, ty + 0.2 + r() * 0.6);
        S.ellipse(g, p[0], p[1] - 2, 2.4, 1.8, { fill: ['#f6e58d', '#f7a8b8', '#ffffff'][(h * 97 | 0) % 3], seed: tx + ty, smooth: true, width: 0.8, passes: 1, wash: false });
      }
    } else if (kind === 'path') {
      for (i = 0; i < 5; i++) {
        p = WP(tx + 0.15 + r() * 0.7, ty + 0.15 + r() * 0.7);
        S.ellipse(g, p[0], p[1], 2.2 + r(), 1.3, { fill: i % 2 ? '#8d7350' : '#d9c4a2', seed: i + tx * 3, smooth: true, width: 0.8, passes: 1, inkAlpha: 0.45, wash: false });
      }
    } else if (kind === 'plank') {
      S.line(g, [WP(tx, ty + 0.33), WP(tx + 1, ty + 0.33)], { width: 0.9, amp: 0.5, seed: tx * 7 + ty, passes: 1, alpha: 0.4 });
      S.line(g, [WP(tx, ty + 0.66), WP(tx + 1, ty + 0.66)], { width: 0.9, amp: 0.5, seed: tx * 7 + ty + 1, passes: 1, alpha: 0.4 });
      q = 0.2 + r() * 0.6;
      S.line(g, [WP(tx + q, ty + 0.33), WP(tx + q, ty + 0.66)], { width: 0.9, amp: 0.3, seed: tx * 7 + ty + 2, passes: 1, alpha: 0.4 });
    } else if (kind === 'carpet') {
      if ((tx + ty) & 1) {
        S.shape(g, [WP(tx + 0.5, ty + 0.28), WP(tx + 0.72, ty + 0.5), WP(tx + 0.5, ty + 0.72), WP(tx + 0.28, ty + 0.5)], { fill: '#f2b84b', ink: false, wash: false, alpha: 0.5 });
      }
    } else if (kind === 'tiles') {
      S.line(g, [WP(tx + 0.5, ty), WP(tx + 0.5, ty + 1)], { width: 0.8, amp: 0.4, seed: tx + ty * 5, passes: 1, alpha: 0.22 });
      S.line(g, [WP(tx, ty + 0.5), WP(tx + 1, ty + 0.5)], { width: 0.8, amp: 0.4, seed: tx + ty * 5 + 1, passes: 1, alpha: 0.22 });
      if (h < 0.1) {
        p = WP(tx + 0.5, ty + 0.5);
        S.ellipse(g, p[0], p[1], 9, 4.5, { fill: '#8fae9a', ink: false, wash: false, alpha: 0.28, smooth: true, seed: tx });
      }
    } else if (kind === 'stone') {
      if (h < 0.16) {
        p = WP(tx + 0.25, ty + 0.3); q = WP(tx + 0.75, ty + 0.7);
        S.line(g, [p, [(p[0] + q[0]) / 2 + 3, (p[1] + q[1]) / 2 - 3], q], { width: 0.9, amp: 0.9, seed: tx * 3 + ty, passes: 1, alpha: 0.5 });
      } else if (h > 0.88) {
        p = WP(tx + 0.5, ty + 0.5);
        S.ellipse(g, p[0], p[1], 10, 5, { fill: '#6f9f7a', ink: false, wash: false, alpha: 0.25, smooth: true, seed: tx + ty });
      }
    } else if (kind === 'checker') {
      if (st.checker && st.window && h > 0.8) {
        S.shape(g, [WP(tx + 0.5, ty + 0.3), WP(tx + 0.7, ty + 0.5), WP(tx + 0.5, ty + 0.7), WP(tx + 0.3, ty + 0.5)], { fill: '#e9c46a', ink: false, wash: false, alpha: 0.55 });
      }
    }
  }

  /* 地面装饰：地毯、徽章、脚印、门垫等 */
  function paintDecal(g, d) {
    var r = S.rng((d.seed || 1) * 31 + 7);
    var i, p;
    if (d.t === 'rug') {
      var q = [WP(d.x0, d.y0), WP(d.x1, d.y0), WP(d.x1, d.y1), WP(d.x0, d.y1)];
      S.shape(g, q, { fill: '#9c3d4f', seed: d.seed, width: 1.4, amp: 0.8, blots: 3, alpha: 0.92 });
      var ins = 0.22;
      S.line(g, [WP(d.x0 + ins, d.y0 + ins), WP(d.x1 - ins, d.y0 + ins), WP(d.x1 - ins, d.y1 - ins), WP(d.x0 + ins, d.y1 - ins)], { closed: true, ink: '#f2b84b', width: 1.6, amp: 0.6, seed: d.seed + 1, passes: 1, alpha: 0.9 });
    } else if (d.t === 'medallion') {
      var R = d.r;
      S.shape(g, [WP(d.x, d.y - R), WP(d.x + R, d.y), WP(d.x, d.y + R), WP(d.x - R, d.y)], { fill: '#e9c46a', seed: d.seed, width: 1.4, amp: 0.8, blots: 2, alpha: 0.9 });
      R *= 0.6;
      S.shape(g, [WP(d.x, d.y - R), WP(d.x + R, d.y), WP(d.x, d.y + R), WP(d.x - R, d.y)], { fill: '#6fb0a4', seed: d.seed + 1, width: 1.2, amp: 0.6, blots: 2, alpha: 0.9 });
      p = WP(d.x, d.y);
      S.text(g, '★', p[0], p[1], { size: 18, color: '#f6e7c1' });
    } else if (d.t === 'mat') {
      S.shape(g, tileQuad(d.x, d.y, 0.2), { fill: '#8a5a3c', seed: d.seed, width: 1.1, amp: 0.6, blots: 1, alpha: 0.85 });
    } else if (d.t === 'prints') {
      var stepN = d.n > 1 ? d.n - 1 : 1;
      for (i = 0; i < d.n; i++) {
        var t = i / stepN;
        var x = d.x + (d.x1 - d.x) * t + (i % 2 ? 0.14 : -0.14) * (d.dy ? 1 : 0);
        var y = d.y + (d.y1 - d.y) * t + (i % 2 ? 0.14 : -0.14) * (d.dx ? 1 : 0);
        p = WP(x, y);
        S.ellipse(g, p[0], p[1], 2.6, 1.6, { fill: '#3a3350', ink: false, wash: false, alpha: 0.45, smooth: true, seed: d.seed + i });
        S.ellipse(g, p[0] + (d.dx ? 3 : 0), p[1] - (d.dy ? 3 : 0) + 2.2, 1.2, 0.9, { fill: '#3a3350', ink: false, wash: false, alpha: 0.4, smooth: true, seed: d.seed + i + 20 });
      }
    } else if (d.t === 'stain') {
      p = WP(d.x, d.y);
      S.ellipse(g, p[0], p[1], d.r * 32, d.r * 16, { fill: '#3a3350', ink: false, wash: false, alpha: 0.16, smooth: true, seed: d.seed, irr: 0.2 });
    }
  }

  /* 地面分块缓存：每块 CH×CH 格，按需渲染 */
  var CH = 6;
  function renderChunk(map, cx, cy) {
    var x0 = cx * CH, y0 = cy * CH, x1 = Math.min(map.w, x0 + CH), y1 = Math.min(map.h, y0 + CH);
    var minX = (x0 - y1) * TW / 2 - 10, maxX = (x1 - y0) * TW / 2 + 10;
    var minY = (x0 + y0) * TH / 2 - 10, maxY = (x1 + y1) * TH / 2 + 10;
    var w = maxX - minX, h = maxY - minY;
    var c = document.createElement('canvas');
    c.width = Math.ceil(w * SS);
    c.height = Math.ceil(h * SS);
    var g = c.getContext('2d');
    g.scale(SS, SS);
    g.translate(-minX, -minY);
    var theme = (map && map.levelTheme) || 'asylum';
    var tx, ty, idx, t;
    for (ty = y0; ty < y1; ty++) {
      for (tx = x0; tx < x1; tx++) {
        idx = ty * map.w + tx;
        t = map.tiles[idx];
        if (t === 0 || t === 2) continue;
        paintFloor(g, tx, ty, getStyle(map.floorStyle[idx], theme), t);
      }
    }
    for (var i = 0; i < map.decals.length; i++) {
      var d = map.decals[i];
      if (d.bx1 > x0 && d.bx0 < x1 && d.by1 > y0 && d.by0 < y1) paintDecal(g, d);
    }
    return { c: c, x: minX, y: minY, w: w, h: h };
  }

  /* ---------- 墙体 ---------- */
  function wallDeco(g, b, side, st, r, seed) {
    function F(u, v) { return b.F(side, u, v); }
    function ln(u0, v0, u1, v1, a) {
      S.line(g, [F(u0, v0), F(u1, v1)], { width: 1, amp: 0.5, seed: seed + ((u0 * 10 + v0 * 100) | 0), passes: 1, alpha: a == null ? 0.35 : a });
    }
    function quad(u0, v0, u1, v1, col, a) {
      S.shape(g, [F(u0, v0), F(u1, v0), F(u1, v1), F(u0, v1)], { fill: col, ink: false, wash: false, alpha: a, seed: seed + 7 });
    }
    var d = st.deco, k, i;
    if (d === 'wainscot') { quad(0, 0.58, 1, 1, st.accent, 0.85); ln(0, 0.58, 1, 0.58, 0.6); }
    else if (d === 'stripe') { quad(0, 0.42, 1, 0.56, st.accent, 0.8); }
    else if (d === 'tiles') { ln(0, 0.33, 1, 0.33); ln(0, 0.66, 1, 0.66); ln(0.5, 0, 0.5, 1); }
    else if (d === 'panel') { ln(0.33, 0.08, 0.33, 1); ln(0.66, 0.08, 0.66, 1); ln(0, 0.08, 1, 0.08, 0.5); }
    else if (d === 'brick') {
      ln(0, 0.25, 1, 0.25); ln(0, 0.5, 1, 0.5); ln(0, 0.75, 1, 0.75);
      ln(0.5, 0, 0.5, 0.25); ln(0.25, 0.25, 0.25, 0.5); ln(0.75, 0.25, 0.75, 0.5);
      ln(0.5, 0.5, 0.5, 0.75); ln(0.25, 0.75, 0.25, 1); ln(0.75, 0.75, 0.75, 1);
    } else if (d === 'wallpaper') {
      quad(0, 0, 0.5, 1, st.accent, 0.13); quad(0.5, 0, 1, 1, st.accent, 0.13);
      for (i = 0; i < 3; i++) {
        var u = 0.25 + (i % 2) * 0.5, v = 0.2 + i * 0.25;
        S.shape(g, [F(u - 0.07, v), F(u, v - 0.07), F(u + 0.07, v), F(u, v + 0.07)], { fill: st.accent, ink: false, wash: false, alpha: 0.7 });
      }
    }
    ln(0, 0.93, 1, 0.93, 0.5);
    k = r();
    if (k < 0.16 && st.window) {
      quad(0.24, 0.12, 0.76, 0.6, '#2f3a66', 0.92);
      S.line(g, [F(0.5, 0.12), F(0.5, 0.6)], { ink: '#f1e7d0', width: 1.6, seed: seed + 31, passes: 1 });
      S.line(g, [F(0.24, 0.36), F(0.76, 0.36)], { ink: '#f1e7d0', width: 1.6, seed: seed + 32, passes: 1 });
      S.shape(g, [F(0.24, 0.12), F(0.76, 0.12), F(0.76, 0.6), F(0.24, 0.6)], { width: 1.4, amp: 0.6, seed: seed + 33, passes: 1 });
    } else if (k < 0.27) {
      quad(0.3, 0.18, 0.7, 0.6, '#f1e7d0', 0.92);
      S.shape(g, [F(0.3, 0.18), F(0.7, 0.18), F(0.7, 0.6), F(0.3, 0.6)], { width: 1.1, amp: 0.5, seed: seed + 34, passes: 1 });
      S.line(g, [F(0.38, 0.3), F(0.62, 0.3)], { width: 1, seed: seed + 35, passes: 1, alpha: 0.7 });
      S.line(g, [F(0.38, 0.42), F(0.58, 0.42)], { width: 1, seed: seed + 36, passes: 1, alpha: 0.7 });
    } else if (k < 0.37) {
      S.line(g, [F(0.3, 0.05), F(0.42, 0.3), F(0.36, 0.5), F(0.5, 0.75)], { width: 0.9, amp: 0.9, seed: seed + 37, passes: 1, alpha: 0.5 });
    }
  }

  /* mask: 1=x-1  2=x+1  4=y+1  8=y-1 ；相邻树篱不再描出分界粗线 */
  function paintHedge(g, x, y, seed, mask) {
    mask = mask || 0;
    var H = 30;
    var b = new Box(-0.5, -0.5, 0.5, 0.5, 0, H);
    var showL = !(mask & 4), showR = !(mask & 2);
    if (showL) S.shape(g, b.left(), { fill: '#6f9f55', seed: seed + 1, ink: false, blots: 2 });
    if (showR) S.shape(g, b.right(), { fill: '#5c8a47', seed: seed + 2, ink: false, blots: 2 });
    S.shape(g, b.top(), { fill: '#7fb060', seed: seed + 3, ink: false, blots: 2 });
    var r = S.rng(seed + 5 + ((x * 3 + y) | 0));
    var i, j;
    for (i = 0; i < 7; i++) {
      if (i % 2 === 0 && !showL) continue;
      if (i % 2 === 1 && !showR) continue;
      var u = r(), v = r();
      var p = b.F(i % 2, u, 0.15 + v * 0.7);
      S.ellipse(g, p[0], p[1], 6.5, 4.5, { fill: (i % 3) ? '#8fc46a' : '#6fa352', seed: seed + 10 + i, smooth: true, width: 1, passes: 1, blots: 1, inkAlpha: 0.6 });
    }
    for (j = 0; j < 4; j++) {
      var q = P(-0.35 + r() * 0.7, -0.35 + r() * 0.7, H);
      S.ellipse(g, q[0], q[1], 7, 4, { fill: '#8fc46a', seed: seed + 30 + j, smooth: true, width: 1, passes: 1, blots: 1, inkAlpha: 0.6 });
    }
    var t = b.top();
    function edge(a, c, bit, sd) {
      if (mask & bit) return;
      S.line(g, [a, c], { width: 1.4, amp: 1.0, seed: sd });
    }
    edge(t[0], t[1], 8, seed + 40);
    edge(t[1], t[2], 2, seed + 41);
    edge(t[2], t[3], 4, seed + 42);
    edge(t[3], t[0], 1, seed + 43);
    if (showL) {
      S.line(g, [t[3], b.left()[3], b.left()[2]], { width: 1.3, amp: 0.9, seed: seed + 44 });
    }
    if (showR) {
      S.line(g, [t[1], b.right()[3], b.right()[2]], { width: 1.3, amp: 0.9, seed: seed + 45 });
    }
    if (showL && showR) S.line(g, [t[2], b.left()[2]], { width: 1.2, amp: 0.8, seed: seed + 46, passes: 1 });
  }

  /* mask: 1=N(x-1) 2=E(x+1) 4=S(y+1) 8=W(y-1) 邻居是否为墙 */
  function paintWall(g, st, mask, seed) {
    var H = st.h || WALL_H;
    if (st.deco === 'hedge') { paintHedge(g, 0, 0, seed, mask); return; }
    var r = S.rng(seed);
    var showL = !(mask & 4), showR = !(mask & 2);
    var b = new Box(-0.5, -0.5, 0.5, 0.5, 0, H);
    var t = b.top();
    if (showL) { S.shape(g, b.left(), { fill: st.wallL, seed: seed + 1, ink: false, blots: 2 }); wallDeco(g, b, 0, st, r, seed + 3); }
    if (showR) { S.shape(g, b.right(), { fill: st.wallR, seed: seed + 2, ink: false, blots: 2 }); wallDeco(g, b, 1, st, r, seed + 60); }
    S.shape(g, t, { fill: st.wallTop, seed: seed + 4, ink: false, blots: 2 });
    S.hatch(g, t, { seed: seed + 5, angle: 0.3, gap: 7, alpha: 0.16, width: 0.8 });
    function L(a, c, sd) { S.line(g, [a, c], { width: 1.5, amp: 0.7, seed: sd }); }
    if (!(mask & 8)) L(t[0], t[1], seed + 10);
    if (!(mask & 2)) L(t[1], t[2], seed + 11);
    if (!(mask & 4)) L(t[2], t[3], seed + 12);
    if (!(mask & 1)) L(t[3], t[0], seed + 13);
    if (showL) { L(t[3], b.left()[3], seed + 14); L(b.left()[3], b.left()[2], seed + 15); }
    if (showR) { L(t[1], b.right()[3], seed + 16); L(b.left()[2], b.right()[3], seed + 17); }
    if (showL && showR) L(t[2], b.left()[2], seed + 18);
  }

  var wallCache = {};
  function wallSprite(styleId, mask, variant, theme) {
    theme = theme || 'asylum';
    var key = theme + '|' + styleId + '|' + mask + '|' + variant;
    var spr = wallCache[key];
    if (spr) return spr;
    var st = getStyle(styleId, theme);
    var H = st.h || WALL_H;
    var w = TW + 12, h = TH + H + 12, ax = TW / 2 + 6, ay = TH / 2 + H + 6;
    spr = S.makeSprite(w, h, ax, ay, function (g) {
      paintWall(g, st, mask, 1000 + mask * 37 + variant * 911 + styleId.length * 13);
    }, SS);
    wallCache[key] = spr;
    return spr;
  }

  EG.ART = EG.ART || {};
  EG.ART.P = P;
  EG.ART.WP = WP;
  EG.ART.Box = Box;
  EG.ART.box = box;
  EG.ART.STYLES = STYLES;
  EG.ART.THEME_PALETTES = THEME_PALETTES;
  EG.ART.getStyle = getStyle;
  EG.ART.CH = CH;
  EG.ART.renderChunk = renderChunk;
  EG.ART.wallSprite = wallSprite;
  EG.ART.tileQuad = tileQuad;
})();
