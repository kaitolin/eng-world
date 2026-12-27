/* 怪盗疯人院 · 单词大冒险
 * sketch.js —— 手绘风格绘图基础库
 * 提供：可复现随机数、手抖墨线、水彩晕染、排线、纸纹、精灵缓存 */
(function () {
  'use strict';
  var EG = (window.EG = window.EG || {});
  var INK = '#2b2238';
  EG.INK = INK;
  EG.FONT = '"Comic Sans MS","Chalkboard SE","Marker Felt","Kaiti SC","STKaiti","KaiTi","楷体",cursive,sans-serif';

  /* ---------- 随机与颜色 ---------- */
  function rng(seed) {
    var a = (seed | 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, s) {
    var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((s | 0) + 1, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function hexToRgb(hex) {
    var h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function toHex(r, g, b) {
    function c(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + c(r) + c(g) + c(b);
  }
  function rgba(hex, a) {
    if (hex.charAt(0) !== '#') return hex;
    var c = hexToRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function mix(a, b, t) {
    var x = hexToRgb(a), y = hexToRgb(b);
    return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  }
  /* k<0 变暗（偏向墨色），k>0 变亮（偏向白色） */
  function shade(hex, k) {
    return k < 0 ? mix(hex, '#1a1030', -k) : mix(hex, '#ffffff', k);
  }

  /* ---------- 路径 ---------- */
  function path(g, pts, closed) {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    if (closed) g.closePath();
  }
  /* 过点的平滑曲线（Catmull-Rom → 贝塞尔） */
  function smoothPath(g, pts, closed) {
    var n = pts.length;
    function at(i) { return closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]; }
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    var last = closed ? n : n - 1;
    for (var i = 0; i < last; i++) {
      var p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      g.bezierCurveTo(
        p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
        p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
        p2[0], p2[1]);
    }
    if (closed) g.closePath();
  }
  /* 把折线细分并加入手抖 */
  function roughPts(pts, amp, rand, step) {
    var out = [];
    step = step || 9;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      var dx = b[0] - a[0], dy = b[1] - a[1];
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var n = Math.max(1, Math.round(len / step));
      var nx = -dy / len, ny = dx / len;
      for (var j = 0; j < n; j++) {
        var t = j / n;
        var k = j === 0 ? 0.4 : 1;
        var o1 = (rand() - 0.5) * 2 * amp * k;
        var o2 = (rand() - 0.5) * amp * 0.6 * k;
        out.push([a[0] + dx * t + nx * o1 + (dx / len) * o2, a[1] + dy * t + ny * o1 + (dy / len) * o2]);
      }
    }
    out.push([pts[pts.length - 1][0], pts[pts.length - 1][1]]);
    return out;
  }
  function wob(pts, amp, rand) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      out.push([pts[i][0] + (rand() - 0.5) * 2 * amp, pts[i][1] + (rand() - 0.5) * 2 * amp]);
    }
    return out;
  }
  /* 不规则圆/椭圆轮廓点 */
  function blob(cx, cy, rx, ry, o) {
    o = o || {};
    var rand = rng(o.seed || 11);
    var n = o.n || 12;
    var irr = o.irr == null ? 0.06 : o.irr;
    var ph = rand() * Math.PI * 2;
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = ph + (i / n) * Math.PI * 2;
      var k = 1 + (rand() - 0.5) * 2 * irr;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return pts;
  }
  function bbox(pts) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < pts.length; i++) {
      if (pts[i][0] < x0) x0 = pts[i][0];
      if (pts[i][0] > x1) x1 = pts[i][0];
      if (pts[i][1] < y0) y0 = pts[i][1];
      if (pts[i][1] > y1) y1 = pts[i][1];
    }
    return [x0, y0, x1 - x0, y1 - y0];
  }

  /* ---------- 排线 ---------- */
  function hatchLines(g, bb, rand, o) {
    var ang = o.angle == null ? -0.9 : o.angle;
    var gap = o.gap || 5;
    var cx = bb[0] + bb[2] / 2, cy = bb[1] + bb[3] / 2;
    var R = Math.sqrt(bb[2] * bb[2] + bb[3] * bb[3]) / 2 + 2;
    var dx = Math.cos(ang), dy = Math.sin(ang);
    for (var t = -R; t <= R; t += gap * (0.7 + rand() * 0.6)) {
      var px = cx - dy * t, py = cy + dx * t;
      var len = R * (0.55 + rand() * 0.45);
      var rp = roughPts([[px - dx * len, py - dy * len], [px + dx * len, py + dy * len]], 0.7, rand, 14);
      path(g, rp, false);
      g.stroke();
    }
  }
  /* 在多边形内排线 */
  function hatch(g, pts, o) {
    o = o || {};
    var rand = rng(o.seed || 3);
    g.save();
    path(g, pts, true);
    g.clip();
    g.strokeStyle = o.color || INK;
    g.globalAlpha = o.alpha == null ? 0.22 : o.alpha;
    g.lineWidth = o.width || 0.9;
    g.lineCap = 'round';
    hatchLines(g, bbox(pts), rand, o);
    g.restore();
  }

  /* ---------- 形状：水彩填充 + 手绘墨线 ---------- */
  /* o: fill, ink(颜色|false), width, amp, seed, smooth, blots, passes, inkAlpha, alpha, hatch{} */
  function shape(g, pts, o) {
    o = o || {};
    var seed = o.seed || 1;
    var rand = rng(seed);
    var closed = o.closed !== false;
    var amp = o.amp == null ? 1.0 : o.amp;
    if (o.fill) {
      g.save();
      if (o.smooth) smoothPath(g, pts, closed); else path(g, pts, closed);
      g.globalAlpha = o.alpha == null ? 1 : o.alpha;
      g.fillStyle = o.fill;
      g.fill();
      if (o.wash !== false) {
        g.save();
        g.clip();
        var bb = bbox(pts);
        var n = o.blots == null ? 3 : o.blots;
        var big = Math.max(bb[2], bb[3]) || 1;
        for (var i = 0; i < n; i++) {
          var cx = bb[0] + rand() * bb[2], cy = bb[1] + rand() * bb[3];
          var r = (0.22 + rand() * 0.4) * big;
          var dark = rand() < 0.55;
          var col = dark ? (o.shade || '#2a1f4a') : (o.tint || '#ffffff');
          var a = dark ? (o.shadeA == null ? 0.14 : o.shadeA) : (o.tintA == null ? 0.2 : o.tintA);
          var gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
          gr.addColorStop(0, rgba(col, a));
          gr.addColorStop(1, rgba(col, 0));
          g.fillStyle = gr;
          g.fillRect(bb[0], bb[1], bb[2], bb[3]);
        }
        if (o.hatch) {
          g.strokeStyle = o.hatch.color || INK;
          g.globalAlpha = o.hatch.alpha == null ? 0.2 : o.hatch.alpha;
          g.lineWidth = o.hatch.width || 0.9;
          g.lineCap = 'round';
          hatchLines(g, bb, rand, o.hatch);
        }
        g.restore();
      }
      g.restore();
    }
    if (o.ink !== false) {
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = (typeof o.ink === 'string') ? o.ink : INK;
      var passes = o.passes || 2;
      var base = o.inkAlpha == null ? 0.9 : o.inkAlpha;
      for (var p = 0; p < passes; p++) {
        var rp;
        if (o.smooth) {
          rp = wob(pts, amp * (p ? 1.5 : 0.8), rand);
          smoothPath(g, rp, closed);
        } else {
          var loop = closed ? pts.concat([pts[0]]) : pts;
          rp = roughPts(loop, amp * (p ? 1.4 : 1), rand, o.step || 10);
          path(g, rp, closed);
        }
        g.globalAlpha = base * (p ? 0.42 : 1);
        g.lineWidth = (o.width || 1.5) * (p ? 0.7 : 1) * (0.9 + rand() * 0.25);
        g.stroke();
      }
      g.restore();
    }
  }
  function line(g, pts, o) {
    o = o || {};
    if (o.closed) { shape(g, pts, o); return; }
    shape(g, pts, { ink: o.ink, width: o.width, amp: o.amp, seed: o.seed, passes: o.passes, inkAlpha: o.alpha == null ? o.inkAlpha : o.alpha, closed: false, smooth: o.smooth });
  }
  function ellipse(g, cx, cy, rx, ry, o) {
    o = o || {};
    var pts = blob(cx, cy, rx, ry, { seed: o.seed, n: o.n || 10, irr: o.irr == null ? 0.04 : o.irr });
    var o2 = {};
    for (var k in o) o2[k] = o[k];
    o2.smooth = true;
    shape(g, pts, o2);
  }

  /* ---------- 文字 ---------- */
  function text(g, str, x, y, o) {
    o = o || {};
    g.save();
    g.translate(x, y);
    if (o.rot) g.rotate(o.rot);
    g.font = (o.weight || 'bold') + ' ' + (o.size || 14) + 'px ' + (o.font || EG.FONT);
    g.textAlign = o.align || 'center';
    g.textBaseline = o.baseline || 'middle';
    if (o.stroke) {
      g.lineJoin = 'round';
      g.lineWidth = o.strokeWidth || 3;
      g.strokeStyle = o.stroke;
      g.strokeText(str, 0, 0);
    }
    g.fillStyle = o.color || INK;
    g.fillText(str, 0, 0);
    g.restore();
  }

  /* ---------- 纸纹 ---------- */
  function paperTexture(size, seed, base) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var rand = rng(seed || 5);
    if (base) { g.fillStyle = base; g.fillRect(0, 0, size, size); }
    for (var i = 0; i < size * size / 26; i++) {
      var x = rand() * size, y = rand() * size, r = rand() * 1.3 + 0.3;
      g.fillStyle = rand() < 0.55 ? 'rgba(70,50,40,0.055)' : 'rgba(255,255,255,0.09)';
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    g.lineCap = 'round';
    for (var j = 0; j < size / 2; j++) {
      var fx = rand() * size, fy = rand() * size, a = rand() * 6.2832, l = 4 + rand() * 12;
      g.strokeStyle = rand() < 0.5 ? 'rgba(90,70,50,0.07)' : 'rgba(255,255,255,0.10)';
      g.lineWidth = 0.5 + rand() * 0.6;
      g.beginPath();
      g.moveTo(fx, fy);
      g.quadraticCurveTo(fx + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 4, fy + Math.sin(a) * l * 0.5 + (rand() - 0.5) * 4, fx + Math.cos(a) * l, fy + Math.sin(a) * l);
      g.stroke();
    }
    return c;
  }

  /* ---------- 精灵缓存 ---------- */
  function makeSprite(w, h, ax, ay, draw, scale) {
    scale = scale || 2;
    var c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    var g = c.getContext('2d');
    g.scale(scale, scale);
    g.translate(ax, ay);
    draw(g);
    return { c: c, ax: ax, ay: ay, w: w, h: h };
  }
  function drawSprite(g, spr, x, y, alpha) {
    if (alpha != null && alpha < 0.999) {
      g.save();
      g.globalAlpha = alpha;
      g.drawImage(spr.c, x - spr.ax, y - spr.ay, spr.w, spr.h);
      g.restore();
    } else {
      g.drawImage(spr.c, x - spr.ax, y - spr.ay, spr.w, spr.h);
    }
  }

  EG.sketch = {
    rng: rng, hash2: hash2, rgba: rgba, mix: mix, shade: shade, hexToRgb: hexToRgb,
    path: path, smoothPath: smoothPath, roughPts: roughPts, wob: wob, blob: blob, bbox: bbox,
    shape: shape, line: line, ellipse: ellipse, hatch: hatch, text: text,
    paperTexture: paperTexture, makeSprite: makeSprite, drawSprite: drawSprite
  };
})();
