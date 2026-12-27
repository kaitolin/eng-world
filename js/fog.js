/* 怪盗疯人院 · 单词大冒险
 * fog.js —— 战争迷雾（未探索不透明 / 已探索半透明 / 视野内清晰）、夜色光照、漂移雾团 */
(function () {
  'use strict';
  var EG = window.EG, S = EG.sketch;
  var TW = EG.ISO.TW, TH = EG.ISO.TH;

  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  /* 可水平无缝平铺的云纹 */
  function makeCloud(pw, ph) {
    var cw = pw * 2, c = mk(cw, ph), g = c.getContext('2d');
    var r = S.rng(4242), i, k;
    for (i = 0; i < 80; i++) {
      var x = r() * cw, y = r() * ph, rx = 18 + r() * 36, ry = 8 + r() * 14;
      var a = 0.1 + r() * 0.14;
      for (k = -1; k <= 1; k++) {
        var cx = x + k * cw;
        if (cx + rx < 0 || cx - rx > cw) continue;
        var gr = g.createRadialGradient(cx, y, 0, cx, y, rx);
        gr.addColorStop(0, 'rgba(190,184,236,' + a + ')');
        gr.addColorStop(1, 'rgba(190,184,236,0)');
        g.save();
        g.translate(cx, y); g.scale(1, ry / rx); g.translate(-cx, -y);
        g.fillStyle = gr;
        g.beginPath(); g.arc(cx, y, rx, 0, 6.2832); g.fill();
        g.restore();
      }
    }
    for (i = 0; i < 54; i++) {
      var px = r() * cw, py = r() * ph, w = 14 + r() * 24, n = 2 + ((r() * 3) | 0), pts = [];
      for (k = 0; k <= n; k++) pts.push([px + w * k / n, py + (k % 2 ? -1 : 1) * (2 + r() * 3)]);
      for (k = -1; k <= 1; k++) {
        S.line(g, pts.map(function (p) { return [p[0] + k * cw, p[1]]; }), { ink: '#c9c3f0', width: 1.1, amp: 0.8, seed: 900 + i, passes: 1, smooth: true, alpha: 0.34 });
      }
    }
    return c;
  }

  /* ---------- 迷雾 ---------- */
  function Fog(map) {
    var W = map.w, H = map.h, i;
    this.map = map;
    this.sc = 4;
    this.minX = -H * TW / 2;
    this.minY = 0;
    this.ww = (W + H) * TW / 2;
    this.wh = (W + H) * TH / 2;
    this.pw = Math.ceil(this.ww / this.sc);
    this.ph = Math.ceil(this.wh / this.sc);
    this.explored = new Uint8Array(W * H);
    this.vis = new Uint8Array(W * H);
    this.target = new Float32Array(W * H);
    this.field = new Float32Array(W * H);
    this.heavy = new Uint8Array(W * H);
    for (i = 0; i < W * H; i++) {
      this.target[i] = this.field[i] = 1;
      var z = map.zoneOf[i];
      if (z >= 0 && map.zones[z].heavy) this.heavy[i] = 1;
    }
    this.mask = mk(this.pw, this.ph);
    this.mg = this.mask.getContext('2d');
    this.img = this.mg.createImageData(this.pw, this.ph);
    var d = this.img.data;
    for (i = 0; i < d.length; i += 4) { d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = 255; }
    this.out = mk(this.pw, this.ph);
    this.og = this.out.getContext('2d');
    this.cloud = makeCloud(this.pw, this.ph);
    this.clearAll = false;
    this.t = 0;
    this.dirty = true;
    this.buildLut();
  }

  /* 每个雾像素 → 瓦片空间的采样位置 */
  Fog.prototype.buildLut = function () {
    var W = this.map.w, H = this.map.h, pw = this.pw, ph = this.ph, sc = this.sc;
    var n = pw * ph, i0 = new Int32Array(n), fx = new Float32Array(n), fy = new Float32Array(n);
    var k = 0;
    for (var j = 0; j < ph; j++) {
      for (var i = 0; i < pw; i++, k++) {
        var X = this.minX + (i + 0.5) * sc, Y = this.minY + (j + 0.5) * sc;
        var u = (X / (TW / 2) + Y / (TH / 2)) / 2 - 0.5;
        var v = (Y / (TH / 2) - X / (TW / 2)) / 2 - 0.5;
        u = u < 0 ? 0 : (u > W - 1 ? W - 1 : u);
        v = v < 0 ? 0 : (v > H - 1 ? H - 1 : v);
        var x0 = Math.min(W - 2, Math.floor(u)), y0 = Math.min(H - 2, Math.floor(v));
        i0[k] = y0 * W + x0;
        fx[k] = u - x0;
        fy[k] = v - y0;
      }
    }
    this.i0 = i0; this.fx = fx; this.fy = fy;
  };

  Fog.prototype.bake = function () {
    var f = this.field, i0 = this.i0, fx = this.fx, fy = this.fy, W = this.map.w;
    var d = this.img.data, n = this.pw * this.ph;
    for (var k = 0, p = 3; k < n; k++, p += 4) {
      var a = i0[k], tx = fx[k], ty = fy[k];
      var v = (f[a] * (1 - tx) + f[a + 1] * tx) * (1 - ty) + (f[a + W] * (1 - tx) + f[a + W + 1] * tx) * ty;
      d[p] = v >= 1 ? 255 : (v <= 0 ? 0 : (v * 255) | 0);
    }
    this.mg.putImageData(this.img, 0, 0);
  };

  /* 视线：到目标瓦片之间没有不透明瓦片 */
  Fog.prototype.clear = function (px, py, tx, ty, sight) {
    var W = this.map.w, H = this.map.h;
    var dx = tx + 0.5 - px, dy = ty + 0.5 - py;
    var n = Math.ceil(Math.sqrt(dx * dx + dy * dy) * 4);
    for (var i = 1; i < n; i++) {
      var t = i / n, x = Math.floor(px + dx * t), y = Math.floor(py + dy * t);
      if (x === tx && y === ty) break;
      if (x < 0 || y < 0 || x >= W || y >= H || sight[y * W + x]) return false;
    }
    return true;
  };

  Fog.prototype.look = function (px, py, sight) {
    var W = this.map.w, H = this.map.h, vis = this.vis, ex = this.explored, tg = this.target;
    var cx = Math.floor(px), cy = Math.floor(py);
    var R = this.heavy[cy * W + cx] ? 3.6 : 5.8, Ri = Math.ceil(R);
    var x, y, i;
    for (i = 0; i < vis.length; i++) vis[i] = 0;
    for (y = cy - Ri; y <= cy + Ri; y++) {
      for (x = cx - Ri; x <= cx + Ri; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        var dx = x + 0.5 - px, dy = y + 0.5 - py;
        if (dx * dx + dy * dy > R * R) continue;
        if (!this.clear(px, py, x, y, sight)) continue;
        i = y * W + x;
        vis[i] = 1;
        ex[i] = 1;
      }
    }
    for (i = 0; i < tg.length; i++) {
      if (this.clearAll) tg[i] = this.heavy[i] ? 0.3 : 0.16;
      else tg[i] = vis[i] ? 0 : (ex[i] ? (this.heavy[i] ? 0.68 : 0.52) : 1);
    }
  };

  Fog.prototype.update = function (dt, px, py, sight) {
    this.t += dt;
    this.look(px, py, sight);
    var f = this.field, tg = this.target, k = Math.min(1, dt * 5.5), changed = false;
    for (var i = 0; i < f.length; i++) {
      var d = tg[i] - f[i];
      if (d > 0.004 || d < -0.004) { f[i] += d * k; changed = true; }
      else if (d !== 0) { f[i] = tg[i]; changed = true; }
    }
    if (changed || this.dirty) { this.bake(); this.dirty = false; }
  };

  /* 把迷雾画在地面之上（世界坐标） */
  Fog.prototype.draw = function (g) {
    var o = this.og, pw = this.pw, ph = this.ph, cw = this.cloud.width;
    o.globalCompositeOperation = 'source-over';
    o.globalAlpha = 1;
    o.fillStyle = '#2a2450';
    o.fillRect(0, 0, pw, ph);
    var off = (this.t * 4) % cw;
    o.globalAlpha = 0.95;
    o.drawImage(this.cloud, -off, 0);
    o.drawImage(this.cloud, cw - off, 0);
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'destination-in';
    o.drawImage(this.mask, 0, 0);
    o.globalCompositeOperation = 'source-over';
    g.drawImage(this.out, this.minX, this.minY, pw * this.sc, ph * this.sc);
  };

  Fog.prototype.revealAll = function () {
    this.clearAll = true;
    for (var i = 0; i < this.explored.length; i++) this.explored[i] = 1;
  };
  Fog.prototype.reset = function () {
    this.clearAll = false;
    for (var i = 0; i < this.explored.length; i++) {
      this.explored[i] = 0; this.vis[i] = 0; this.target[i] = 1; this.field[i] = 1;
    }
    this.dirty = true;
  };
  /* 精灵透明度：视野内 1，已探索略淡 */
  Fog.prototype.alpha = function (idx) {
    return 1 - this.field[idx] * 0.55;
  };

  /* ---------- 夜色光照（正片叠底） ---------- */
  function Light() {
    this.c = mk(4, 4);
    this.g = this.c.getContext('2d');
  }
  Light.prototype.resize = function (vw, vh) {
    this.c.width = Math.ceil(vw / 4);
    this.c.height = Math.ceil(vh / 4);
  };
  Light.prototype.draw = function (g, vw, vh, lights, ambient) {
    var c = this.g, k = 0.25;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = ambient;
    c.fillRect(0, 0, this.c.width, this.c.height);
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < lights.length; i++) {
      var L = lights[i], x = L.x * k, y = L.y * k, r = L.r * k;
      if (x + r < 0 || y + r < 0 || x - r > this.c.width || y - r > this.c.height) continue;
      var gr = c.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,238,196,' + L.a + ')');
      gr.addColorStop(0.55, 'rgba(255,224,170,' + (L.a * 0.5) + ')');
      gr.addColorStop(1, 'rgba(255,224,170,0)');
      c.fillStyle = gr;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.globalCompositeOperation = 'source-over';
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.drawImage(this.c, 0, 0, vw, vh);
    g.restore();
  };

  /* ---------- 漂移雾团 ---------- */
  function makePuff() {
    var c = mk(256, 128), g = c.getContext('2d'), r = S.rng(31), i;
    for (i = 0; i < 9; i++) {
      var x = 50 + r() * 156, y = 44 + r() * 40, rad = 26 + r() * 34;
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(236,232,255,0.5)');
      gr.addColorStop(1, 'rgba(236,232,255,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (i = 0; i < 5; i++) {
      var px = 40 + r() * 150, py = 40 + r() * 48, w = 30 + r() * 40;
      S.line(g, [[px, py], [px + w * 0.3, py - 7], [px + w * 0.65, py - 3], [px + w, py - 9]], { ink: '#ffffff', width: 1.6, amp: 1, seed: 40 + i, passes: 1, smooth: true, alpha: 0.5 });
    }
    return c;
  }
  function Puffs(n) {
    var r = S.rng(77);
    this.n = n || 12;
    this.list = [];
    this.spr = makePuff();
    this.t = 0;
    for (var i = 0; i < this.n; i++) {
      this.list.push({ x: r() * 1600 - 800, y: r() * 900, r: 80 + r() * 100, vx: 6 + r() * 14, a: 0.1 + r() * 0.14, ph: r() * 6.28 });
    }
  }
  Puffs.prototype.update = function (dt, cam, hw, hh) {
    this.t += dt;
    var bx = cam.x - hw - 300, by = cam.y - hh - 220, wx = hw * 2 + 600, wy = hh * 2 + 440;
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i];
      p.x += p.vx * dt;
      p.y += Math.sin(this.t * 0.3 + p.ph) * 4 * dt;
      if (p.x > bx + wx) p.x -= wx;
      if (p.x < bx) p.x += wx;
      if (p.y > by + wy) p.y -= wy;
      if (p.y < by) p.y += wy;
    }
  };
  Puffs.prototype.draw = function (g, heavy) {
    g.save();
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i];
      g.globalAlpha = Math.min(0.5, p.a * (heavy ? 1.9 : 1) * (0.75 + 0.25 * Math.sin(this.t * 0.7 + p.ph)));
      g.drawImage(this.spr, p.x - p.r, p.y - p.r * 0.5, p.r * 2, p.r);
    }
    g.restore();
  };

  EG.Fog = Fog;
  EG.Light = Light;
  EG.Puffs = Puffs;
})();
