/* 怪盗疯人院 · 单词大冒险
 * art-props.js —— 道具、宝石、铁门、宝箱与角色（手绘风格） */
(function () {
  'use strict';
  var EG = window.EG, S = EG.sketch, A = EG.ART;
  var P = A.P, box = A.box;
  var SS = EG.ISO.SS;

  var BOOK = ['#e8705a', '#5fb3a8', '#f2b84b', '#9b8cd6', '#8fc3e8', '#f29bb5', '#8fbf6a', '#f1e7d0'];
  var BOTTLE = ['#e8705a', '#5fb3a8', '#f2b84b', '#9b8cd6', '#8fc3e8'];

  function leaf(g, bx, by, ang, len, wid, col, seed) {
    var a = ang * Math.PI / 180;
    var tx = bx + Math.cos(a) * len, ty = by + Math.sin(a) * len;
    var mx = (bx + tx) / 2, my = (by + ty) / 2;
    var nx = -Math.sin(a) * wid, ny = Math.cos(a) * wid;
    S.shape(g, [[bx, by], [mx + nx, my + ny], [tx, ty], [mx - nx, my - ny]], { fill: col, seed: seed, smooth: true, width: 1.1, passes: 1, blots: 1, amp: 0.6 });
  }
  function star(g, x, y, r, col, seed) {
    S.line(g, [[x - r, y], [x + r, y]], { ink: col, width: 1.2, seed: seed, passes: 1, amp: 0.2 });
    S.line(g, [[x, y - r], [x, y + r]], { ink: col, width: 1.2, seed: seed + 1, passes: 1, amp: 0.2 });
  }
  function ln(g, a, b, o) { S.line(g, [a, b], o); }
  function quadOn(g, b, side, u0, v0, u1, v1, fill, alpha) {
    S.shape(g, [b.F(side, u0, v0), b.F(side, u1, v0), b.F(side, u1, v1), b.F(side, u0, v1)], { fill: fill, ink: false, wash: false, alpha: alpha == null ? 1 : alpha });
  }

  /* ---------- 静态道具 ---------- */
  var PROPS = {
    bed: { h: 96, ay: 72, draw: function (g) {
      box(g, -0.42, -0.36, 0.42, -0.30, 0, 36, { top: '#d9b98f', left: '#b98f63', right: '#a07a52', seed: 11, blots: 1 });
      box(g, -0.40, -0.30, 0.40, 0.44, 0, 11, { top: '#e9eef0', left: '#b8c4cc', right: '#9aa8b2', seed: 12, blots: 1 });
      box(g, -0.38, -0.28, 0.38, 0.42, 11, 18, { top: '#fbfaf5', left: '#e2e0d8', right: '#cfcdc4', seed: 13, blots: 1 });
      box(g, -0.27, -0.26, 0.27, -0.06, 18, 23, { top: '#ffffff', left: '#e6e6e6', right: '#d5d5d5', seed: 14, blots: 1 });
      box(g, -0.39, -0.02, 0.39, 0.43, 11, 20, { top: '#9fd3c7', left: '#7fb8ab', right: '#6aa396', seed: 15 });
    } },
    cabinet: { h: 130, ay: 100, draw: function (g, r) {
      var b = box(g, -0.42, -0.30, 0.42, 0.30, 0, 60, { top: '#f4f6f6', left: '#e6ecf0', right: '#cdd6dc', seed: 21 });
      for (var s = 0; s < 2; s++) {
        for (var row = 0; row < 3; row++) {
          var v = 0.30 + row * 0.23;
          ln(g, b.F(s, 0.08, v), b.F(s, 0.92, v), { width: 1, amp: 0.4, seed: 30 + row + s * 5, passes: 1, alpha: 0.55 });
          for (var k = 0; k < 5; k++) {
            var u = 0.12 + k * 0.16, hh = 0.09 + r() * 0.05;
            quadOn(g, b, s, u, v - hh, u + 0.1, v - 0.015, BOTTLE[(r() * BOTTLE.length) | 0], 0.9);
          }
        }
        ln(g, b.F(s, 0.5, 0.04), b.F(s, 0.5, 0.96), { width: 1, amp: 0.4, seed: 41 + s, passes: 1, alpha: 0.5 });
      }
      ln(g, [-6, -60], [6, -60], { ink: '#4caf7a', width: 4, seed: 43, passes: 1, amp: 0.2 });
      ln(g, [0, -63.5], [0, -56.5], { ink: '#4caf7a', width: 4, seed: 44, passes: 1, amp: 0.2 });
    } },
    bookshelf: { h: 130, ay: 100, draw: function (g, r) {
      var b = box(g, -0.45, -0.26, 0.45, 0.26, 0, 62, { top: '#8a5a34', left: '#a8754a', right: '#8c6240', seed: 31 });
      for (var s = 0; s < 2; s++) {
        for (var row = 0; row < 4; row++) {
          var v = 0.24 * (row + 1);
          ln(g, b.F(s, 0.04, v), b.F(s, 0.96, v), { width: 1.2, amp: 0.4, seed: 50 + row, passes: 1, alpha: 0.7 });
          var u = 0.06;
          while (u < 0.86) {
            var w = 0.05 + r() * 0.06, hh = 0.12 + r() * 0.07;
            quadOn(g, b, s, u, v - hh, u + w, v - 0.02, BOOK[(r() * BOOK.length) | 0]);
            u += w + 0.008;
          }
        }
      }
    } },
    table: { h: 96, ay: 72, draw: function (g) {
      var leg = { top: '#b98f63', left: '#a07a52', right: '#8c6a45', width: 1, blots: 1 };
      box(g, -0.42, -0.36, -0.34, -0.28, 0, 22, leg);
      box(g, 0.34, -0.36, 0.42, -0.28, 0, 22, leg);
      box(g, -0.42, 0.28, -0.34, 0.36, 0, 22, leg);
      box(g, 0.34, 0.28, 0.42, 0.36, 0, 22, leg);
      box(g, -0.46, -0.40, 0.46, 0.40, 22, 27, { top: '#e6c896', left: '#c29a66', right: '#ab8555', seed: 41 });
      S.ellipse(g, -12, -24, 7, 3.6, { fill: '#fbfaf5', seed: 5, width: 1, passes: 1, blots: 1 });
      S.ellipse(g, 10, -31, 7, 3.6, { fill: '#fbfaf5', seed: 6, width: 1, passes: 1, blots: 1 });
      S.ellipse(g, 2, -21, 3, 1.8, { fill: '#e8705a', seed: 7, width: 0.9, passes: 1, wash: false });
    } },
    fridge: { h: 130, ay: 100, draw: function (g) {
      var b = box(g, -0.36, -0.32, 0.36, 0.32, 0, 62, { top: '#f7f4ea', left: '#ece7d9', right: '#d4cebd', seed: 51 });
      for (var s = 0; s < 2; s++) {
        ln(g, b.F(s, 0, 0.36), b.F(s, 1, 0.36), { width: 1.3, amp: 0.4, seed: 60 + s, passes: 1, alpha: 0.7 });
        ln(g, b.F(s, 0.82, 0.12), b.F(s, 0.82, 0.28), { width: 2.2, amp: 0.2, seed: 62 + s, passes: 1, alpha: 0.8 });
        ln(g, b.F(s, 0.82, 0.44), b.F(s, 0.82, 0.66), { width: 2.2, amp: 0.2, seed: 64 + s, passes: 1, alpha: 0.8 });
      }
      quadOn(g, b, 0, 0.28, 0.14, 0.38, 0.24, '#e8705a');
      quadOn(g, b, 0, 0.46, 0.2, 0.56, 0.3, '#5fb3a8');
      quadOn(g, b, 0, 0.3, 0.5, 0.4, 0.6, '#f2b84b');
    } },
    sofa: { h: 100, ay: 76, draw: function (g) {
      box(g, -0.46, -0.14, -0.34, 0.34, 0, 27, { top: '#e07e6c', left: '#c45a4b', right: '#a84a3d', seed: 61 });
      box(g, -0.46, -0.34, 0.46, -0.14, 0, 38, { top: '#e07e6c', left: '#c45a4b', right: '#a84a3d', seed: 62 });
      box(g, -0.34, -0.14, 0.34, 0.34, 0, 17, { top: '#ea907e', left: '#c45a4b', right: '#a84a3d', seed: 63 });
      box(g, 0.34, -0.14, 0.46, 0.34, 0, 27, { top: '#e07e6c', left: '#c45a4b', right: '#a84a3d', seed: 64 });
    } },
    desk: { h: 100, ay: 76, draw: function (g) {
      box(g, -0.44, -0.36, -0.38, 0.36, 0, 24, { top: '#6b4a3a', left: '#6b4a3a', right: '#5a3d30', seed: 71, blots: 1 });
      var b = box(g, 0.10, -0.34, 0.44, 0.34, 0, 24, { top: '#7d5846', left: '#7d5846', right: '#66483a', seed: 72, blots: 1 });
      box(g, -0.46, -0.38, 0.46, 0.38, 24, 28, { top: '#8a6248', left: '#6b4a3a', right: '#5a3d30', seed: 73 });
      ln(g, b.L(0.1, 0.5), b.L(0.9, 0.5), { width: 1, seed: 74, passes: 1, alpha: 0.6 });
      ln(g, b.R(0.1, 0.5), b.R(0.9, 0.5), { width: 1, seed: 75, passes: 1, alpha: 0.6 });
      ln(g, [-14, -29], [-14, -44], { width: 1.8, seed: 76, passes: 1 });
      S.shape(g, [[-22, -44], [-6, -44], [-9, -53], [-19, -53]], { fill: '#5fb3a8', seed: 77, width: 1.2, blots: 1 });
      S.shape(g, [P(-0.1, -0.22, 28), P(0.2, -0.22, 28), P(0.2, 0.1, 28), P(-0.1, 0.1, 28)], { fill: '#fbfaf5', seed: 78, width: 1, passes: 1, blots: 1 });
    } },
    wheelchair: { h: 100, ay: 76, draw: function (g) {
      S.ellipse(g, -13, -6, 6, 10, { fill: null, seed: 3, width: 2.4, passes: 1 });
      S.ellipse(g, 13, -6, 6, 10, { fill: null, seed: 4, width: 2.4, passes: 1 });
      box(g, -0.2, -0.26, 0.2, -0.2, 17, 40, { top: '#7fb6e0', left: '#4f86b5', right: '#44749d', seed: 82, blots: 1 });
      box(g, -0.2, -0.22, 0.2, 0.2, 12, 17, { top: '#6aa7d8', left: '#4f86b5', right: '#44749d', seed: 81, blots: 1 });
      ln(g, [-6, -2], [-9, 4], { width: 1.6, seed: 5, passes: 1 });
      ln(g, [6, -2], [9, 4], { width: 1.6, seed: 6, passes: 1 });
    } },
    iv: { h: 130, ay: 100, draw: function (g) {
      ln(g, P(-0.2, 0, 0), P(0.2, 0, 0), { width: 1.6, seed: 1, passes: 1 });
      ln(g, P(0, -0.2, 0), P(0, 0.2, 0), { width: 1.6, seed: 2, passes: 1 });
      ln(g, P(0, 0, 0), P(0, 0, 60), { width: 2, seed: 3, passes: 1 });
      ln(g, [0, -60], [8, -62], { width: 1.4, seed: 4, passes: 1 });
      ln(g, [8, -62], [10, -58], { width: 1.4, seed: 5, passes: 1 });
      S.ellipse(g, 10, -50, 5.5, 8.5, { fill: '#bfe3f2', seed: 6, width: 1.1, passes: 1, blots: 1 });
      S.line(g, [[10, -42], [8, -30], [11, -22], [6, -16]], { width: 1, seed: 7, passes: 1, alpha: 0.6 });
    } },
    plant: { h: 110, ay: 84, draw: function (g) {
      box(g, -0.17, -0.17, 0.17, 0.17, 0, 13, { top: '#c9744f', left: '#c9744f', right: '#a85e3f', seed: 91, blots: 1 });
      var ang = [-165, -130, -90, -50, -15];
      for (var i = 0; i < ang.length; i++) leaf(g, 0, -15, ang[i], 24 + (i % 2) * 8, 6, i % 2 ? '#6fae58' : '#558f45', 92 + i);
    } },
    tree: { w: 120, ax: 60, h: 150, ay: 116, draw: function (g, r) {
      box(g, -0.09, -0.09, 0.09, 0.09, 0, 30, { top: '#8a6248', left: '#8a6248', right: '#6b4a3a', seed: 101, blots: 1 });
      var blobs = [[-14, -44, 19, 14, '#5f9a4c'], [14, -46, 19, 14, '#558f45'], [0, -58, 22, 17, '#6fae58'], [-8, -70, 15, 12, '#86c06a'], [9, -66, 13, 10, '#7ab862']];
      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        S.ellipse(g, b[0], b[1], b[2], b[3], { fill: b[4], seed: 110 + i, smooth: true, width: 1.4, blots: 2 });
      }
      for (var j = 0; j < 7; j++) {
        var x = -18 + r() * 36, y = -74 + r() * 34;
        S.line(g, [[x - 4, y], [x, y - 3], [x + 4, y]], { ink: '#3f6b33', width: 1, seed: 120 + j, passes: 1, alpha: 0.6 });
      }
    } },
    bush: { h: 80, ay: 56, draw: function (g) {
      S.ellipse(g, -10, -8, 13, 9, { fill: '#5f9a4c', seed: 121, smooth: true, width: 1.3, blots: 2 });
      S.ellipse(g, 10, -9, 13, 9, { fill: '#558f45', seed: 122, smooth: true, width: 1.3, blots: 2 });
      S.ellipse(g, 0, -15, 14, 10, { fill: '#6fae58', seed: 123, smooth: true, width: 1.3, blots: 2 });
      [[-8, -12], [5, -18], [10, -8], [-2, -6]].forEach(function (p, i) {
        S.ellipse(g, p[0], p[1], 1.8, 1.8, { fill: '#e8705a', seed: 130 + i, smooth: true, width: 0.8, passes: 1, wash: false });
      });
    } },
    fountain: { h: 110, ay: 84, draw: function (g) {
      S.ellipse(g, 0, 3, 29, 14, { fill: '#8f8a9c', seed: 131, smooth: true, width: 1.4, blots: 1 });
      S.ellipse(g, 0, -3, 29, 14, { fill: '#b9b4c4', seed: 132, smooth: true, width: 1.4, blots: 2 });
      S.ellipse(g, 0, -3, 23, 10.5, { fill: '#7fc4e8', seed: 133, smooth: true, width: 1.2, blots: 2 });
      S.line(g, [[-12, -4], [-4, -6], [5, -3]], { ink: '#ffffff', width: 1, passes: 1, alpha: 0.8, seed: 5 });
      box(g, -0.07, -0.07, 0.07, 0.07, 0, 24, { top: '#b9b4c4', left: '#a39eb0', right: '#8f8a9c', seed: 134, blots: 1 });
      S.ellipse(g, 0, -26, 11, 5.5, { fill: '#b9b4c4', seed: 135, smooth: true, width: 1.2, blots: 1 });
      S.ellipse(g, 0, -27, 8, 3.6, { fill: '#7fc4e8', seed: 136, smooth: true, width: 1, blots: 1 });
      [[-7, -20], [7, -18], [-3, -14], [4, -12]].forEach(function (p, i) {
        S.ellipse(g, p[0], p[1], 1.2, 1.8, { fill: '#bfe3f2', seed: 140 + i, smooth: true, width: 0.7, passes: 1, wash: false });
      });
    } },
    crate: { h: 90, ay: 66, draw: function (g) {
      var b = box(g, -0.36, -0.36, 0.36, 0.36, 0, 27, { top: '#d2a56d', left: '#b98a55', right: '#9c7245', seed: 141 });
      for (var s = 0; s < 2; s++) {
        ln(g, b.F(s, 0, 0.5), b.F(s, 1, 0.5), { width: 1, amp: 0.5, seed: 142 + s, passes: 1, alpha: 0.6 });
        ln(g, b.F(s, 0.08, 0.08), b.F(s, 0.92, 0.92), { width: 1.2, amp: 0.5, seed: 144 + s, passes: 1, alpha: 0.6 });
      }
    } },
    barrel: { h: 90, ay: 66, draw: function (g) {
      S.shape(g, [[-13, -28], [13, -28], [15.5, -18], [15, -8], [12, 0], [0, 3], [-12, 0], [-15, -8], [-15.5, -18]], { fill: '#b07a4a', seed: 151, width: 1.4, blots: 2 });
      S.ellipse(g, 0, -28, 13, 6, { fill: '#c9905c', seed: 152, smooth: true, width: 1.3, blots: 1 });
      S.line(g, [[-15.5, -19], [-6, -15.5], [6, -15.5], [15.5, -19]], { width: 1.6, seed: 153, passes: 1, alpha: 0.8 });
      S.line(g, [[-15, -8], [-6, -4.5], [6, -4.5], [15, -8]], { width: 1.6, seed: 154, passes: 1, alpha: 0.8 });
    } },
    grave: { h: 90, ay: 66, draw: function (g) {
      S.shape(g, [[-11, 0], [-11, -20], [-7, -28], [0, -31], [7, -28], [11, -20], [11, 0], [0, 3]], { fill: '#a7a3b5', seed: 161, smooth: true, width: 1.4, blots: 2 });
      ln(g, [0, -24], [0, -12], { width: 1.6, seed: 162, passes: 1, alpha: 0.7 });
      ln(g, [-4, -20], [4, -20], { width: 1.6, seed: 163, passes: 1, alpha: 0.7 });
      ln(g, [-6, -6], [6, -6], { width: 1, seed: 164, passes: 1, alpha: 0.5 });
    } },
    statue: { h: 130, ay: 100, draw: function (g) {
      box(g, -0.26, -0.26, 0.26, 0.26, 0, 16, { top: '#b9b4c4', left: '#a39eb0', right: '#8f8a9c', seed: 171 });
      S.ellipse(g, 0, -33, 12, 15, { fill: '#c9c5d4', seed: 172, smooth: true, width: 1.4, blots: 2 });
      S.ellipse(g, -4, -36, 2, 3, { fill: '#4a4460', seed: 173, smooth: true, ink: false, wash: false });
      S.ellipse(g, 4, -36, 2, 3, { fill: '#4a4460', seed: 174, smooth: true, ink: false, wash: false });
      S.shape(g, [[-8, -46], [8, -46], [7, -55], [-7, -55]], { fill: '#55506a', seed: 175, width: 1.2, blots: 1 });
      ln(g, [-11, -46], [11, -46], { width: 2, seed: 176, passes: 1 });
    } },
    lamp: { h: 140, ay: 108, draw: function (g) {
      box(g, -0.1, -0.1, 0.1, 0.1, 0, 5, { top: '#55506a', left: '#4a4460', right: '#3d3850', seed: 181, blots: 1 });
      ln(g, [0, -5], [0, -50], { width: 2.4, seed: 182, passes: 1 });
      box(g, -0.09, -0.09, 0.09, 0.09, 50, 64, { top: '#55506a', left: '#ffe08a', right: '#f6c95a', seed: 183, blots: 1 });
      S.shape(g, [[-7, -64], [7, -64], [0, -71]], { fill: '#4a4460', seed: 184, width: 1.2, blots: 1 });
    } },
    sign: { h: 120, ay: 92, draw: function (g) {
      box(g, -0.04, -0.04, 0.04, 0.04, 0, 28, { top: '#8a6248', left: '#8a6248', right: '#6b4a3a', seed: 191, blots: 1 });
      S.shape(g, [[-19, -52], [19, -54], [20, -32], [-18, -30]], { fill: '#e2c08f', seed: 192, width: 1.5, blots: 2 });
      ln(g, [-10, -42], [8, -43], { width: 1.6, seed: 193, passes: 1 });
      S.line(g, [[3, -47], [9, -43], [3, -39]], { width: 1.6, seed: 194, passes: 1 });
    } }
  };

  var cache = {};
  function cached(key, w, h, ax, ay, draw) {
    var spr = cache[key];
    if (!spr) {
      spr = S.makeSprite(w, h, ax, ay, draw, SS);
      cache[key] = spr;
    }
    return spr;
  }
  function propSprite(type, variant) {
    var d = PROPS[type];
    var w = d.w || 100, ax = d.ax || w / 2;
    return cached('p|' + type + '|' + (variant || 0), w, d.h, ax, d.ay, function (g) {
      d.draw(g, S.rng(77 + (variant || 0) * 13 + type.length * 101));
    });
  }

  /* ---------- 宝石（3 帧手抖） ---------- */
  var GEMCOL = ['#5fd0c0', '#f29bb5', '#f2c84b', '#9b8cd6'];
  function paintGem(g, col, seed) {
    var l = S.shade(col, 0.4), d = S.shade(col, -0.25);
    S.shape(g, [[0, -15], [10, -7], [6, 4], [0, 11], [-6, 4], [-10, -7]], { fill: col, seed: seed, width: 1.3, blots: 1 });
    S.shape(g, [[0, -15], [10, -7], [0, -3], [-10, -7]], { fill: l, seed: seed + 1, ink: false, wash: false, alpha: 0.75 });
    S.shape(g, [[0, -3], [10, -7], [6, 4], [0, 11]], { fill: d, seed: seed + 2, ink: false, wash: false, alpha: 0.6 });
    ln(g, [-10, -7], [10, -7], { width: 0.9, seed: seed + 3, passes: 1, alpha: 0.7 });
    ln(g, [0, -15], [0, 11], { width: 0.9, seed: seed + 4, passes: 1, alpha: 0.5 });
    star(g, 11, -15, 3.5, '#ffffff', seed + 5);
    star(g, -11, 6, 2.5, '#ffffff', seed + 7);
  }
  function gemSprite(ci, frame) {
    return cached('g|' + ci + '|' + frame, 44, 48, 22, 24, function (g) {
      paintGem(g, GEMCOL[ci % GEMCOL.length], 500 + frame * 13 + ci * 7);
    });
  }

  /* ---------- 铁门 ---------- */
  /* dir='x'：墙沿 x 方向（通道沿 y）；dir='y'：墙沿 y 方向（通道沿 x） */
  function paintGate(g, dir, open, seed) {
    function post(a) {
      var c = dir === 'x' ? [a, 0] : [0, a];
      box(g, c[0] - 0.06, c[1] - 0.06, c[0] + 0.06, c[1] + 0.06, 0, 52, { top: '#6a6480', left: '#4a4460', right: '#3d3850', seed: seed + (a > 0 ? 1 : 2), blots: 1 });
    }
    function at(a, b) { return dir === 'x' ? [a, b] : [b, a]; }
    var far = -0.46, near = 0.46, t, q;
    post(far);
    if (!open) {
      for (t = -0.36; t <= 0.361; t += 0.12) {
        q = at(t, 0);
        ln(g, P(q[0], q[1], 0), P(q[0], q[1], 46), { width: 2.2, amp: 0.3, seed: seed + Math.round(t * 100), passes: 1 });
      }
      q = at(far, 0);
      var q2 = at(near, 0);
      ln(g, P(q[0], q[1], 46), P(q2[0], q2[1], 46), { width: 2.6, seed: seed + 20, passes: 1 });
      ln(g, P(q[0], q[1], 22), P(q2[0], q2[1], 22), { width: 2, seed: seed + 21, passes: 1 });
      var c0 = P(0, 0, 24);
      S.line(g, [[c0[0] - 4, c0[1] - 8], [c0[0] - 4, c0[1] - 13], [c0[0], c0[1] - 16], [c0[0] + 4, c0[1] - 13], [c0[0] + 4, c0[1] - 8]], { width: 2, seed: seed + 31, passes: 1 });
      S.ellipse(g, c0[0], c0[1], 8, 9, { fill: '#f2b84b', seed: seed + 30, smooth: true, width: 1.4, blots: 1 });
      S.text(g, '?', c0[0], c0[1] + 1, { size: 11, color: '#2b2238' });
    } else {
      for (var si = 0; si < 2; si++) {
        var sd = si ? 1 : -1;
        for (var k = 1; k <= 3; k++) {
          q = at(sd * 0.46, k * 0.14);
          ln(g, P(q[0], q[1], 0), P(q[0], q[1], 44), { width: 2, amp: 0.3, seed: seed + 40 + k + si * 5, passes: 1, alpha: 0.9 });
        }
        var a0 = at(sd * 0.46, 0), a1 = at(sd * 0.46, 0.44);
        ln(g, P(a0[0], a0[1], 44), P(a1[0], a1[1], 44), { width: 2.4, seed: seed + 50 + si, passes: 1 });
      }
    }
    post(near);
  }
  function gateSprite(dir, open) {
    return cached('gate|' + dir + '|' + (open ? 1 : 0), 100, 130, 50, 100, function (g) {
      paintGate(g, dir, open, 700 + (open ? 50 : 0));
    });
  }

  /* ---------- 宝箱 ---------- */
  function paintChest(g, open, seed) {
    var b = box(g, -0.3, -0.2, 0.3, 0.2, 0, 15, { top: '#b98a55', left: '#a8754a', right: '#8c6240', seed: seed });
    quadOn(g, b, 0, 0.42, 0, 0.58, 1, '#f2b84b', 0.9);
    quadOn(g, b, 1, 0.42, 0, 0.58, 1, '#e0a53a', 0.9);
    if (!open) {
      var l = box(g, -0.31, -0.21, 0.31, 0.21, 15, 26, { top: '#c9905c', left: '#a8754a', right: '#8c6240', seed: seed + 3 });
      quadOn(g, l, 0, 0.42, 0, 0.58, 1, '#f2b84b', 0.9);
      quadOn(g, l, 1, 0.42, 0, 0.58, 1, '#e0a53a', 0.9);
      S.shape(g, [b.L(0.42, 0.02), b.L(0.58, 0.02), b.L(0.58, 0.42), b.L(0.42, 0.42)], { fill: '#f2b84b', seed: seed + 4, width: 1, passes: 1, wash: false });
    } else {
      S.shape(g, [P(-0.31, -0.21, 15), P(0.31, -0.21, 15), P(0.31, -0.34, 42), P(-0.31, -0.34, 42)], { fill: '#8c6240', seed: seed + 5, width: 1.4, blots: 1 });
      S.ellipse(g, 0, -17, 14, 6, { fill: '#ffe08a', seed: seed + 6, smooth: true, ink: false, blots: 1 });
      star(g, -7, -24, 3.5, '#ffffff', seed + 7);
      star(g, 6, -28, 4.5, '#ffffff', seed + 9);
      star(g, 1, -19, 2.5, '#ffffff', seed + 11);
    }
  }
  function chestSprite(open) {
    return cached('chest|' + (open ? 1 : 0), 90, 96, 45, 66, function (g) {
      paintChest(g, open, 800);
    });
  }

  /* ---------- 出口大门 ---------- */
  function paintExit(g, open, seed) {
    box(g, -0.46, -0.09, -0.34, 0.09, 0, 54, { top: '#b9b4c4', left: '#a39eb0', right: '#8f8a9c', seed: seed + 1, blots: 1 });
    box(g, 0.34, -0.09, 0.46, 0.09, 0, 54, { top: '#b9b4c4', left: '#a39eb0', right: '#8f8a9c', seed: seed + 2, blots: 1 });
    S.shape(g, [[-15, 0], [-15, -52], [0, -62], [15, -52], [15, 0], [0, 4]], { fill: open ? '#ffe08a' : '#3a3350', seed: seed + 3, width: 1.3, blots: 2 });
    S.shape(g, [[-24, -52], [-19, -66], [0, -75], [19, -66], [24, -52], [0, -62]], { fill: '#8f8a9c', seed: seed + 4, smooth: true, width: 1.4, blots: 2 });
    if (open) {
      S.line(g, [[-8, -12], [0, -30], [8, -44]], { ink: '#ffffff', width: 1.6, seed: seed + 5, passes: 1, alpha: 0.9 });
      S.line(g, [[6, -8], [-2, -24], [-8, -40]], { ink: '#f2b84b', width: 1.4, seed: seed + 6, passes: 1, alpha: 0.9 });
      star(g, -6, -50, 4, '#ffffff', seed + 7);
      star(g, 7, -20, 3, '#ffffff', seed + 9);
    } else {
      ln(g, [-15, -40], [15, -10], { width: 2.2, seed: seed + 11, passes: 1 });
      ln(g, [15, -40], [-15, -10], { width: 2.2, seed: seed + 12, passes: 1 });
      S.ellipse(g, 0, -25, 6, 7, { fill: '#f2b84b', seed: seed + 13, smooth: true, width: 1.3, blots: 1 });
    }
  }
  function exitSprite(open) {
    return cached('exit|' + (open ? 1 : 0), 110, 130, 55, 100, function (g) {
      paintExit(g, open, 900);
    });
  }

  /* ---------- 角色：蛋仔 ---------- */
  /* o: scale, seed, boil, bob, squash, facing('front'|'back'), flip, walk, blink, mood,
   *    body, belly, foot, hat('detective'|'tophat'|'cap'|'beanie'), mask, stripes, cape,
   *    mustache, monocle, scarf, pack, lantern */
  function drawEgg(g, x, y, o) {
    o = o || {};
    var sc = o.scale || 1;
    var seed = (o.seed || 1) + (o.boil || 0) * 7;
    var bob = o.bob || 0, sq = o.squash || 0;
    var front = o.facing !== 'back';
    var ph = o.walk || 0;
    var body = o.body || '#ffd95a';
    var lw = 1.2;
    g.save();
    g.translate(x, y);
    g.scale(sc * (o.flip ? -1 : 1), sc);
    function el(cx, cy, ex, ey, opt) { opt.smooth = true; S.ellipse(g, cx, cy, ex, ey, opt); }
    if (o.shadow !== false) el(0, 1, 15, 6, { fill: '#1a1030', alpha: 0.3, ink: false, wash: false, seed: 3 });
    var by = -24 + bob;
    var rx = 17 * (1 + sq), ry = 21 * (1 - sq);
    var lf = Math.sin(ph) * 3, rf = -lf;
    el(-7, -2 + Math.min(0, lf), 5.5, 3.2, { fill: o.foot || '#e0a53a', seed: seed + 1, width: lw, passes: 1, blots: 1 });
    el(7, -2 + Math.min(0, rf), 5.5, 3.2, { fill: o.foot || '#e0a53a', seed: seed + 2, width: lw, passes: 1, blots: 1 });
    if (o.cape) S.shape(g, [[-15, by - 12], [15, by - 12], [21, by + 16], [0, by + 21], [-21, by + 16]], { fill: o.cape, seed: seed + 3, smooth: true, width: 1.3, blots: 2 });
    var swing = Math.sin(ph) * 4;
    el(-rx - 1, by + 5 - swing * 0.5, 4.5, 7, { fill: body, seed: seed + 4, width: lw, passes: 1, blots: 1 });
    el(rx + 1, by + 5 + swing * 0.5, 4.5, 7, { fill: body, seed: seed + 5, width: lw, passes: 1, blots: 1 });
    var pts = [];
    for (var i = 0; i < 14; i++) {
      var a = (i / 14) * Math.PI * 2;
      var k = 1 - 0.13 * Math.max(0, -Math.sin(a));
      pts.push([Math.cos(a) * rx * k, by + Math.sin(a) * ry]);
    }
    S.shape(g, pts, { fill: body, seed: seed + 6, smooth: true, width: 1.7, blots: 2, amp: 0.7 });
    if (o.stripes) {
      g.save();
      S.smoothPath(g, pts, true);
      g.clip();
      g.fillStyle = o.stripes;
      g.fillRect(-rx - 2, by + 1, rx * 2 + 4, 4);
      g.fillRect(-rx - 2, by + 9, rx * 2 + 4, 4);
      g.restore();
    }
    if (front) el(0, by + 6, rx * 0.62, ry * 0.55, { fill: o.belly || S.shade(body, 0.45), seed: seed + 7, ink: false, blots: 1, alpha: 0.9 });
    var ey = by - 4;
    if (front) {
      if (o.mask) S.shape(g, [[-rx + 1.5, ey - 5], [rx - 1.5, ey - 5], [rx - 2.5, ey + 4.5], [-rx + 2.5, ey + 4.5]], { fill: '#2b2238', seed: seed + 8, width: 1, wash: false });
      if (o.blink) {
        S.line(g, [[-9.5, ey], [-3.5, ey]], { width: 1.5, seed: seed + 9, passes: 1 });
        S.line(g, [[3.5, ey], [9.5, ey]], { width: 1.5, seed: seed + 10, passes: 1 });
      } else {
        if (o.mask) {
          el(-6.5, ey, 4, 3.6, { fill: '#ffffff', seed: seed + 11, ink: false, wash: false });
          el(6.5, ey, 4, 3.6, { fill: '#ffffff', seed: seed + 12, ink: false, wash: false });
        }
        el(-6.5, ey, 3.1, 4.4, { fill: '#2b2238', seed: seed + 13, ink: false, wash: false });
        el(6.5, ey, 3.1, 4.4, { fill: '#2b2238', seed: seed + 14, ink: false, wash: false });
        el(-5.4, ey - 1.7, 1.2, 1.5, { fill: '#ffffff', seed: seed + 15, ink: false, wash: false });
        el(7.6, ey - 1.7, 1.2, 1.5, { fill: '#ffffff', seed: seed + 16, ink: false, wash: false });
      }
      el(-11.5, ey + 7.5, 3, 1.8, { fill: '#f29bb5', seed: seed + 17, ink: false, wash: false, alpha: 0.7 });
      el(11.5, ey + 7.5, 3, 1.8, { fill: '#f29bb5', seed: seed + 18, ink: false, wash: false, alpha: 0.7 });
      var my = ey + 7.5;
      if (o.mood === 'sad') S.line(g, [[-3.5, my + 2], [0, my], [3.5, my + 2]], { width: 1.4, seed: seed + 19, passes: 1 });
      else if (o.mood === 'scared') el(0, my + 1, 2.2, 2.8, { fill: '#2b2238', seed: seed + 20, ink: false, wash: false });
      else if (o.mood === 'happy') S.shape(g, [[-4.5, my - 1], [4.5, my - 1], [0, my + 4.5]], { fill: '#c4504a', seed: seed + 21, smooth: true, width: 1.1, passes: 1, wash: false });
      else S.line(g, [[-3, my], [0, my + 2], [3, my]], { width: 1.4, seed: seed + 22, passes: 1 });
      if (o.mustache) {
        S.shape(g, [[0, my - 3], [-7, my - 5], [-12, my - 1], [-6, my]], { fill: '#2b2238', seed: seed + 23, smooth: true, width: 1, passes: 1, wash: false });
        S.shape(g, [[0, my - 3], [7, my - 5], [12, my - 1], [6, my]], { fill: '#2b2238', seed: seed + 24, smooth: true, width: 1, passes: 1, wash: false });
      }
      if (o.monocle) {
        el(6.5, ey, 5.4, 5.4, { fill: null, seed: seed + 25, width: 1.5, passes: 1, ink: '#f2b84b' });
        S.line(g, [[11, ey + 2], [14, ey + 10], [12, ey + 16]], { ink: '#f2b84b', width: 1, seed: seed + 26, passes: 1 });
      }
      if (o.scarf) {
        S.shape(g, [[-rx + 2, by - 9], [rx - 2, by - 9], [rx - 3, by - 3], [-rx + 3, by - 3]], { fill: o.scarf, seed: seed + 27, width: 1.2, blots: 1 });
        S.shape(g, [[rx - 8, by - 4], [rx - 1, by - 3], [rx + 1, by + 8], [rx - 6, by + 7]], { fill: o.scarf, seed: seed + 28, width: 1.2, blots: 1 });
      }
    } else if (o.pack) {
      S.shape(g, [[-9, by - 3], [9, by - 3], [10, by + 10], [-10, by + 10]], { fill: o.pack, seed: seed + 29, smooth: true, width: 1.2, blots: 1 });
    }
    var ty = by - ry + 3;
    if (o.hat === 'detective') {
      S.shape(g, [[-14, ty + 6], [-12, ty - 4], [0, ty - 9], [12, ty - 4], [14, ty + 6], [0, ty + 3]], { fill: '#b07a4a', seed: seed + 30, smooth: true, width: 1.4, blots: 1 });
      S.line(g, [[-18, ty + 7], [0, ty + 4], [18, ty + 7]], { width: 2.4, seed: seed + 31, passes: 1 });
      S.line(g, [[0, ty - 9], [0, ty + 3]], { width: 1, seed: seed + 32, passes: 1, alpha: 0.6 });
      el(0, ty - 9.5, 2.2, 1.7, { fill: '#8a5a34', seed: seed + 33, width: 1, passes: 1, wash: false });
    } else if (o.hat === 'tophat') {
      S.shape(g, [[-11, ty + 5], [-10, ty - 16], [10, ty - 16], [11, ty + 5]], { fill: '#2b2238', seed: seed + 34, width: 1.4, blots: 1 });
      S.shape(g, [[-10.6, ty + 0.5], [10.6, ty + 0.5], [11, ty + 5], [-11, ty + 5]], { fill: '#9b8cd6', seed: seed + 35, ink: false, wash: false });
      S.line(g, [[-16, ty + 6], [16, ty + 6]], { width: 2.8, seed: seed + 36, passes: 1 });
    } else if (o.hat === 'cap') {
      S.shape(g, [[-12, ty + 5], [-10, ty - 4], [10, ty - 4], [12, ty + 5]], { fill: '#fbfaf5', seed: seed + 37, smooth: true, width: 1.3, blots: 1 });
      S.line(g, [[0, ty - 2.5], [0, ty + 3]], { ink: '#e8705a', width: 2, seed: seed + 38, passes: 1 });
      S.line(g, [[-3, ty + 0.2], [3, ty + 0.2]], { ink: '#e8705a', width: 2, seed: seed + 39, passes: 1 });
    } else if (o.hat === 'beanie') {
      S.shape(g, [[-13, ty + 6], [-11, ty - 4], [0, ty - 8], [11, ty - 4], [13, ty + 6], [0, ty + 3]], { fill: '#2b2238', seed: seed + 30, smooth: true, width: 1.3, blots: 1 });
      el(0, ty - 9, 2.6, 2.6, { fill: '#9b8cd6', seed: seed + 31, width: 1, passes: 1, wash: false });
    }
    if (o.lantern) {
      var lx = rx + 5, ly = by + 10;
      S.line(g, [[rx + 1, by + 6], [lx, ly - 9]], { width: 1.2, seed: seed + 40, passes: 1 });
      S.shape(g, [[lx - 4, ly - 8], [lx + 4, ly - 8], [lx + 4, ly], [lx - 4, ly]], { fill: '#ffe08a', seed: seed + 41, width: 1.2, blots: 1 });
      S.line(g, [[lx - 5, ly - 8], [lx + 5, ly - 8]], { width: 1.8, seed: seed + 42, passes: 1 });
    }
    g.restore();
  }

  A.propSprite = propSprite;
  A.gemSprite = gemSprite;
  A.gateSprite = gateSprite;
  A.chestSprite = chestSprite;
  A.exitSprite = exitSprite;
  A.drawEgg = drawEgg;
})();
