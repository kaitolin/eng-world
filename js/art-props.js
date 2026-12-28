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
    } },
    candelabra: { h: 150, ay: 118, draw: function (g) {
      box(g, -0.16, -0.16, 0.16, 0.16, 0, 4, { top: '#3a3548', left: '#2e2a3c', right: '#241f30', seed: 201, blots: 1 });
      ln(g, [0, -4], [0, -52], { ink: '#2b2438', width: 2.6, seed: 202, passes: 1 });
      ln(g, [-16, -46], [16, -48], { ink: '#2b2438', width: 2.2, seed: 203, passes: 1 });
      ln(g, [0, -50], [0, -62], { ink: '#2b2438', width: 2, seed: 204, passes: 1 });
      [[-16, -46], [16, -48], [0, -62]].forEach(function (c, i) {
        ln(g, [c[0], c[1]], [c[0], c[1] - 10], { ink: '#f4efe4', width: 3.2, seed: 210 + i, passes: 1 });
        S.shape(g, [[c[0] - 3, c[1] - 10], [c[0], c[1] - 22], [c[0] + 3, c[1] - 10]], { fill: '#ffe08a', seed: 220 + i, smooth: true, width: 1, passes: 1, wash: false });
        S.ellipse(g, c[0], c[1] - 18, 2.2, 3.2, { fill: '#fff6d0', ink: false, wash: false, seed: 230 + i });
      });
    } },
    armor: { h: 150, ay: 116, draw: function (g) {
      box(g, -0.2, -0.16, 0.2, 0.16, 0, 6, { top: '#6a5438', left: '#5a4630', right: '#463828', seed: 241, blots: 1 });
      ln(g, [0, -6], [0, -58], { ink: '#4a4030', width: 2, seed: 242, passes: 1 });
      S.shape(g, [[-12, -18], [-14, -40], [0, -48], [14, -40], [12, -18], [0, -12]], { fill: '#c5ccd6', seed: 243, smooth: true, width: 1.4, blots: 2 });
      S.shape(g, [[-6, -22], [0, -36], [6, -22], [0, -16]], { fill: '#e8eef6', ink: false, wash: false, alpha: 0.7, seed: 244 });
      S.ellipse(g, 0, -52, 8, 9, { fill: '#b7c0cc', seed: 245, smooth: true, width: 1.3, blots: 1 });
      S.shape(g, [[-10, -58], [-6, -70], [8, -68], [11, -54]], { fill: '#8a7048', seed: 246, width: 1.2, blots: 1 });
      ln(g, [-18, -28], [-12, -22], { ink: '#9aa3b0', width: 3, seed: 247, passes: 1 });
      ln(g, [18, -30], [12, -22], { ink: '#9aa3b0', width: 3, seed: 248, passes: 1 });
      S.ellipse(g, 0, -34, 2.4, 2.4, { fill: '#e6b84a', ink: false, wash: false, seed: 249 });
    } },
    cauldron: { h: 110, ay: 82, draw: function (g) {
      ln(g, [-16, 2], [-8, -10], { ink: '#3a3548', width: 2.4, seed: 251, passes: 1 });
      ln(g, [16, 2], [8, -10], { ink: '#3a3548', width: 2.4, seed: 252, passes: 1 });
      ln(g, [0, 4], [0, -8], { ink: '#3a3548', width: 2.4, seed: 253, passes: 1 });
      S.shape(g, [[-18, -8], [-16, -28], [-8, -34], [0, -36], [10, -34], [18, -26], [16, -8], [0, -2]], { fill: '#3c4658', seed: 254, smooth: true, width: 1.4, blots: 2 });
      S.ellipse(g, 0, -30, 14, 6, { fill: '#2a3144', seed: 255, smooth: true, width: 1.2, blots: 1 });
      S.ellipse(g, -2, -34, 10, 4.5, { fill: '#7a4ea8', seed: 256, smooth: true, ink: false, alpha: 0.9 });
      S.ellipse(g, 4, -36, 5, 2.4, { fill: '#5ec8c0', ink: false, wash: false, alpha: 0.85, seed: 257 });
      [[-4, -42], [3, -48], [-1, -54], [6, -44]].forEach(function (p, i) {
        S.ellipse(g, p[0], p[1], 2.2, 2.6, { fill: i % 2 ? '#c9a0e8' : '#8ee0d8', ink: false, wash: false, seed: 260 + i });
      });
    } },
    organ: { h: 160, ay: 128, draw: function (g) {
      var b = box(g, -0.42, -0.22, 0.42, 0.22, 0, 28, { top: '#5c3a32', left: '#4a2e28', right: '#3a241f', seed: 271 });
      var pipes = [-14, -8, -2, 4, 10, 15];
      pipes.forEach(function (px, i) {
        var ph = 34 + (i % 3) * 12;
        ln(g, [px, -28], [px, -28 - ph], { ink: i % 2 ? '#f0d78a' : '#e6c56a', width: 3.4, seed: 280 + i, passes: 1 });
        S.ellipse(g, px, -30 - ph, 3.2, 2, { fill: '#fff1c2', ink: false, wash: false, seed: 290 + i });
      });
      ln(g, b.L(0.08, 0.35), b.L(0.92, 0.35), { ink: '#f4efe4', width: 1.2, seed: 274, passes: 1 });
      ln(g, b.L(0.15, 0.55), b.L(0.85, 0.55), { ink: '#2b2238', width: 1.4, seed: 275, passes: 1 });
      for (var k = 0; k < 6; k++) {
        ln(g, b.L(0.18 + k * 0.1, 0.48), b.L(0.18 + k * 0.1, 0.62), { ink: '#fbfaf5', width: 1, seed: 276 + k, passes: 1 });
      }
    } },
    gear: { h: 120, ay: 90, draw: function (g) {
      box(g, -0.22, -0.18, 0.22, 0.18, 0, 10, { top: '#8a6840', left: '#6e5234', right: '#5a422c', seed: 301, blots: 1 });
      S.ellipse(g, -6, -28, 16, 16, { fill: '#e0a84a', seed: 302, smooth: true, width: 1.4, blots: 2 });
      S.ellipse(g, -6, -28, 6, 6, { fill: '#5a4632', seed: 303, smooth: true, width: 1.1, blots: 1 });
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * 6.2832;
        S.shape(g, [
          [-6 + Math.cos(a) * 12, -28 + Math.sin(a) * 12],
          [-6 + Math.cos(a + 0.18) * 20, -28 + Math.sin(a + 0.18) * 20],
          [-6 + Math.cos(a - 0.18) * 20, -28 + Math.sin(a - 0.18) * 20]
        ], { fill: i % 2 ? '#c9843a' : '#f0c56a', seed: 310 + i, width: 0.8, passes: 1, wash: false });
      }
      S.ellipse(g, 12, -18, 10, 10, { fill: '#b87333', seed: 320, smooth: true, width: 1.3, blots: 1 });
      S.ellipse(g, 12, -18, 3.5, 3.5, { fill: '#4a3828', ink: false, wash: false, seed: 321 });
    } },
    clock: { h: 160, ay: 126, draw: function (g) {
      box(g, -0.2, -0.16, 0.2, 0.16, 0, 8, { top: '#4a3828', left: '#3a2c20', right: '#2c2218', seed: 331, blots: 1 });
      var b = box(g, -0.2, -0.14, 0.2, 0.14, 8, 78, { top: '#6b4a32', left: '#5a3c2a', right: '#463022', seed: 332 });
      S.ellipse(g, 0, -58, 13, 13, { fill: '#f6edd4', seed: 333, smooth: true, width: 1.4, blots: 1 });
      S.ellipse(g, 0, -58, 11, 11, { fill: '#fffaf0', ink: false, wash: false, seed: 334 });
      ln(g, [0, -58], [0, -66], { ink: '#2b2238', width: 1.6, seed: 335, passes: 1 });
      ln(g, [0, -58], [6, -54], { ink: '#2b2238', width: 1.6, seed: 336, passes: 1 });
      S.ellipse(g, 0, -58, 1.6, 1.6, { fill: '#e6b84a', ink: false, wash: false, seed: 337 });
      S.shape(g, [[-8, -86], [0, -98], [8, -86], [0, -80]], { fill: '#e6b84a', seed: 338, width: 1.2, blots: 1 });
      quadOn(g, b, 0, 0.35, 0.15, 0.65, 0.42, '#f2d48a', 0.9);
    } },
    pendulum: { h: 160, ay: 124, draw: function (g) {
      box(g, -0.28, -0.12, -0.16, 0.12, 0, 70, { top: '#8a7048', left: '#6e5838', right: '#5a4630', seed: 341, blots: 1 });
      box(g, 0.16, -0.12, 0.28, 0.12, 0, 70, { top: '#8a7048', left: '#6e5838', right: '#5a4630', seed: 342, blots: 1 });
      S.shape(g, [[-16, -62], [-12, -78], [0, -88], [12, -78], [16, -62], [0, -70]], { fill: '#c4a15a', seed: 343, smooth: true, width: 1.4, blots: 2 });
      ln(g, [0, -78], [8, -36], { ink: '#e6c56a', width: 1.8, seed: 344, passes: 1 });
      S.ellipse(g, 8, -30, 7, 9, { fill: '#d7a441', seed: 345, smooth: true, width: 1.3, blots: 1 });
      S.ellipse(g, 6, -33, 2.2, 2.6, { fill: '#fff1c2', ink: false, wash: false, seed: 346 });
      S.ellipse(g, 0, 2, 18, 6, { fill: '#5a4634', seed: 347, smooth: true, width: 1.2, blots: 1 });
    } },
    workbench: { h: 110, ay: 84, draw: function (g) {
      box(g, -0.46, -0.28, -0.34, -0.16, 0, 20, { top: '#6b4a32', left: '#5a3c2a', right: '#463022', seed: 351, blots: 1 });
      box(g, 0.34, -0.28, 0.46, -0.16, 0, 20, { top: '#6b4a32', left: '#5a3c2a', right: '#463022', seed: 352, blots: 1 });
      box(g, -0.46, 0.16, -0.34, 0.28, 0, 20, { top: '#6b4a32', left: '#5a3c2a', right: '#463022', seed: 353, blots: 1 });
      var top = box(g, -0.48, -0.32, 0.48, 0.32, 20, 26, { top: '#a67c4a', left: '#8a6238', right: '#6e4e2c', seed: 354 });
      S.shape(g, [P(-0.3, -0.15, 26), P(0.05, -0.18, 26), P(0.08, 0.05, 26), P(-0.28, 0.08, 26)], { fill: '#d5e4ef', seed: 355, width: 1, passes: 1, blots: 1 });
      ln(g, P(-0.22, -0.08, 26), P(-0.05, -0.02, 26), { ink: '#2a4a62', width: 1, seed: 356, passes: 1 });
      S.ellipse(g, 12, -30, 5, 3, { fill: '#e0a84a', seed: 357, smooth: true, width: 1, passes: 1, blots: 1 });
      S.ellipse(g, 16, -24, 3.5, 3.5, { fill: '#c9843a', seed: 358, smooth: true, width: 1, passes: 1, wash: false });
      ln(g, [8, -22], [18, -34], { ink: '#4a4038', width: 1.4, seed: 359, passes: 1 });
      quadOn(g, top, 0, 0.15, 0.2, 0.4, 0.85, '#6e5234', 0.35);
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
  function paintGate(g, dir, open, seed, variant) {
    variant = variant || 'normal';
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
      if (variant === 'boss') {
        S.shape(g, [[c0[0], c0[1] - 22], [c0[0] + 10, c0[1] - 8], [c0[0], c0[1] + 4], [c0[0] - 10, c0[1] - 8]], { fill: '#f2c84b', seed: seed + 30, width: 1.5, blots: 1 });
        S.shape(g, [[c0[0], c0[1] - 16], [c0[0] + 6, c0[1] - 8], [c0[0], c0[1] - 1], [c0[0] - 6, c0[1] - 8]], { fill: '#9b6ad6', seed: seed + 31, width: 1.2, blots: 1 });
        star(g, c0[0], c0[1] - 24, 4, '#fff6d0', seed + 32);
      } else if (variant === 'garden') {
        S.ellipse(g, c0[0], c0[1] - 2, 9, 10, { fill: '#6f9f55', seed: seed + 30, smooth: true, width: 1.3, blots: 1 });
        leaf(g, c0[0] - 2, c0[1] - 6, -50, 12, 4, '#8fc46a', seed + 31);
        leaf(g, c0[0] + 2, c0[1] - 4, 30, 11, 4, '#5f8f45', seed + 32);
      } else if (variant === 'secret') {
        S.shape(g, [[c0[0] - 9, c0[1] + 8], [c0[0] + 9, c0[1] + 8], [c0[0] + 9, c0[1] - 16], [c0[0] - 9, c0[1] - 16]], { fill: '#8a6238', seed: seed + 30, width: 1.3, blots: 1 });
        S.ellipse(g, c0[0], c0[1] - 4, 4, 4.5, { fill: '#e6c56a', seed: seed + 31, smooth: true, width: 1.1, blots: 1 });
        ln(g, [c0[0] - 7, c0[1] - 14], [c0[0] + 7, c0[1] - 14], { ink: '#e6c56a', width: 1.6, seed: seed + 32, passes: 1 });
      } else {
        S.line(g, [[c0[0] - 4, c0[1] - 8], [c0[0] - 4, c0[1] - 13], [c0[0], c0[1] - 16], [c0[0] + 4, c0[1] - 13], [c0[0] + 4, c0[1] - 8]], { width: 2, seed: seed + 31, passes: 1 });
        S.ellipse(g, c0[0], c0[1], 8, 9, { fill: '#f2b84b', seed: seed + 30, smooth: true, width: 1.4, blots: 1 });
        S.text(g, '?', c0[0], c0[1] + 1, { size: 11, color: '#2b2238' });
      }
      if (variant === 'boss') {
        var crest = P(0, 0, 50);
        S.shape(g, [[crest[0] - 16, crest[1] + 4], [crest[0], crest[1] - 10], [crest[0] + 16, crest[1] + 4]], { fill: '#6a48b8', seed: seed + 33, width: 1.3, blots: 1 });
        ln(g, P(far, 0, 46), P(near, 0, 50), { ink: '#f2c84b', width: 2.2, seed: seed + 34, passes: 1 });
      } else if (variant === 'garden') {
        leaf(g, -18, -36, -120, 14, 5, '#6fae58', seed + 35);
        leaf(g, 16, -34, -40, 13, 5, '#558f45', seed + 36);
      }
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
  function gateSprite(dir, open, variant) {
    var v = (variant === 'boss' || variant === 'garden' || variant === 'secret') ? variant : 'normal';
    return cached('gate|' + dir + '|' + (open ? 1 : 0) + '|' + v, 100, 130, 50, 100, function (g) {
      paintGate(g, dir, open, 700 + (open ? 50 : 0) + v.length * 3, v);
    });
  }

  /* ---------- 宝箱 ---------- */
  function paintChest(g, open, seed, golden) {
    var body = golden ? '#e6b23a' : '#b98a55';
    var side = golden ? '#c9922a' : '#a8754a';
    var dark = golden ? '#a87420' : '#8c6240';
    var lid = golden ? '#f6d56a' : '#c9905c';
    var trim = golden ? '#fff1c2' : '#f2b84b';
    var b = box(g, -0.3, -0.2, 0.3, 0.2, 0, 15, { top: body, left: side, right: dark, seed: seed });
    quadOn(g, b, 0, 0.42, 0, 0.58, 1, trim, 0.9);
    quadOn(g, b, 1, 0.42, 0, 0.58, 1, golden ? '#e6c56a' : '#e0a53a', 0.9);
    if (golden) {
      star(g, -16, -6, 3, '#fff6d0', seed + 14);
      star(g, 15, -4, 2.6, '#9b8cd6', seed + 16);
      S.ellipse(g, 0, -2, 2.2, 2.2, { fill: '#7fd0c8', ink: false, wash: false, seed: seed + 18 });
    }
    if (!open) {
      var l = box(g, -0.31, -0.21, 0.31, 0.21, 15, 26, { top: lid, left: side, right: dark, seed: seed + 3 });
      quadOn(g, l, 0, 0.42, 0, 0.58, 1, trim, 0.9);
      quadOn(g, l, 1, 0.42, 0, 0.58, 1, golden ? '#e6c56a' : '#e0a53a', 0.9);
      S.shape(g, [b.L(0.42, 0.02), b.L(0.58, 0.02), b.L(0.58, 0.42), b.L(0.42, 0.42)], { fill: trim, seed: seed + 4, width: 1, passes: 1, wash: false });
      if (golden) star(g, 0, -22, 3.4, '#ffffff', seed + 19);
    } else {
      S.shape(g, [P(-0.31, -0.21, 15), P(0.31, -0.21, 15), P(0.31, -0.34, 42), P(-0.31, -0.34, 42)], { fill: '#8c6240', seed: seed + 5, width: 1.4, blots: 1 });
      S.ellipse(g, 0, -17, 14, 6, { fill: '#ffe08a', seed: seed + 6, smooth: true, ink: false, blots: 1 });
      star(g, -7, -24, 3.5, '#ffffff', seed + 7);
      star(g, 6, -28, 4.5, '#ffffff', seed + 9);
      star(g, 1, -19, 2.5, '#ffffff', seed + 11);
    }
  }
  function chestSprite(open, golden) {
    return cached('chest|' + (open ? 1 : 0) + '|' + (golden ? 1 : 0), 90, 96, 45, 66, function (g) {
      paintChest(g, open, 800, !!golden);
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

  /* ---------- 传送门（3 帧手绘魔法拱门） ---------- */
  var PORTAL_PAL = {
    A: { core: '#5fd0c0', deep: '#2b8a84', glow: '#ffe08a', trim: '#f2b84b', stone: '#9a94b0', stoneD: '#736d8a', spark: '#fff7d6' },
    B: { core: '#a88de8', deep: '#6a48b8', glow: '#f7a6c8', trim: '#f29bb5', stone: '#8c83a6', stoneD: '#645b80', spark: '#ffe3f1' }
  };
  function paintPortal(g, pairId, frame, seed) {
    var key = pairId === 'B' ? 'B' : 'A';
    var pal = PORTAL_PAL[key];
    var ph = (frame / 3) * Math.PI * 2;
    /* 地面等距符文光环 */
    var gr = g.createRadialGradient(0, 2, 2, 0, 2, 30);
    gr.addColorStop(0, S.rgba(pal.glow, 0.42));
    gr.addColorStop(0.6, S.rgba(pal.core, 0.24));
    gr.addColorStop(1, S.rgba(pal.core, 0));
    g.save();
    g.translate(0, 2);
    g.scale(1, 0.5);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 30, 0, 6.2832);
    g.fill();
    g.restore();

    S.ellipse(g, 0, 2, 24, 11, { fill: pal.deep, alpha: 0.35, ink: pal.trim, width: 1.4, seed: seed + 1, passes: 1, wash: false });
    S.ellipse(g, 0, 2, 17, 7.5, { fill: null, ink: pal.glow, width: 1.1, seed: seed + 2, passes: 1, alpha: 0.85 });
    for (var rk = 0; rk < 6; rk++) {
      var ra = ph + (rk / 6) * Math.PI * 2;
      var rx = Math.cos(ra) * 20.5, ry = 2 + Math.sin(ra) * 9.2;
      S.ellipse(g, rx, ry, 1.8, 1.1, { fill: pal.glow, ink: false, wash: false, seed: seed + 10 + rk });
    }

    /* 两侧石柱与拱门底座（沿屏幕水平轴对称落位，与拱顶严丝合缝） */
    box(g, -0.34, 0.19, -0.19, 0.34, 0, 44, { top: pal.stone, left: pal.stone, right: pal.stoneD, seed: seed + 20, blots: 1 });
    box(g, 0.19, -0.34, 0.34, -0.19, 0, 44, { top: pal.stone, left: pal.stone, right: pal.stoneD, seed: seed + 21, blots: 1 });

    /* 漩涡能量内腔 */
    S.shape(g, [[-14, -2], [-15, -42], [-9, -56], [0, -61], [9, -56], [15, -42], [14, -2], [0, 3]], {
      fill: pal.deep, seed: seed + 22, smooth: true, width: 1.3, blots: 2
    });
    S.ellipse(g, 0, -29, 11.5, 22, { fill: pal.core, seed: seed + 23, smooth: true, ink: false, blots: 2, alpha: 0.88 });
    S.ellipse(g, 0, -30, 6.2 + (frame === 1 ? 1 : 0), 13.5, { fill: pal.glow, seed: seed + 24, smooth: true, ink: false, wash: false, alpha: 0.65 });

    /* 旋转魔法漩涡线条 */
    for (var sw = 0; sw < 3; sw++) {
      var sa = ph + sw * 2.094;
      var pts = [];
      for (var k = 0; k < 5; k++) {
        var frac = k / 4;
        var ang = sa + frac * 2.2;
        var radX = 3 + frac * 9;
        var radY = 5 + frac * 17;
        pts.push([Math.cos(ang) * radX, -30 + Math.sin(ang) * radY]);
      }
      S.line(g, pts, { ink: sw === 0 ? '#ffffff' : pal.glow, width: sw === 0 ? 1.5 : 1.1, smooth: true, passes: 1, seed: seed + 30 + sw, alpha: 0.88 });
    }

    /* 拱顶石雕与符文拱心石 */
    S.shape(g, [[-21, -43], [-16, -59], [0, -69], [16, -59], [21, -43], [13, -43], [9, -54], [0, -59], [-9, -54], [-13, -43]], {
      fill: pal.stone, seed: seed + 40, smooth: true, width: 1.4, blots: 2
    });
    S.shape(g, [[0, -72], [7, -64], [0, -56], [-7, -64]], { fill: pal.trim, seed: seed + 41, width: 1.3, blots: 1 });
    S.ellipse(g, 0, -64, 2.5, 2.5, { fill: pal.spark, ink: false, wash: false, seed: seed + 42 });

    /* 柱身符文刻痕 */
    ln(g, [-17, -12], [-17, -34], { ink: pal.glow, width: 1.4, seed: seed + 45, passes: 1, alpha: 0.85 });
    ln(g, [17, -12], [17, -34], { ink: pal.glow, width: 1.4, seed: seed + 46, passes: 1, alpha: 0.85 });

    /* 飘浮星芒粒子（随帧上飘闪烁） */
    var dy = frame * 4;
    star(g, -11, -18 - dy, 3.2, pal.spark, seed + 50);
    star(g, 10, -44 + (frame === 2 ? -3 : frame * 2), 3.6, '#ffffff', seed + 52);
    star(g, 2 - frame * 2, -26 - ((frame + 1) % 3) * 5, 2.6, pal.glow, seed + 54);
  }
  function portalSprite(pairId, frame) {
    var key = pairId === 'B' ? 'B' : 'A';
    var f = ((frame | 0) % 3 + 3) % 3;
    return cached('portal|' + key + '|' + f, 96, 114, 48, 86, function (g) {
      paintPortal(g, key, f, 950 + (key === 'B' ? 120 : 0) + f * 17);
    });
  }

  /* ---------- 强化道具（3 帧漂浮手绘图标） ---------- */
  function paintPowerup(g, power, frame, seed) {
    var p = (power === 'radar' || power === 'boots') ? power : 'shield';
    var lift = frame === 1 ? -1.8 : (frame === 2 ? 0.9 : 0);
    var glowCol = p === 'shield' ? '#6ec4ff' : (p === 'radar' ? '#56d49b' : '#ffd95a');

    /* 柔和背景水彩光晕 */
    var gr = g.createRadialGradient(0, lift, 2, 0, lift, 24);
    gr.addColorStop(0, S.rgba(glowCol, 0.48));
    gr.addColorStop(0.65, S.rgba(glowCol, 0.16));
    gr.addColorStop(1, S.rgba(glowCol, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, lift, 24, 0, 6.2832);
    g.fill();

    g.save();
    g.translate(0, lift);
    if (p === 'shield') {
      /* 蓝金纹章护盾 */
      var outer = [[0, -17], [14, -12], [12, 3], [0, 17], [-12, 3], [-14, -12]];
      var inner = [[0, -13], [10, -9], [8.5, 2], [0, 12.5], [-8.5, 2], [-10, -9]];
      S.shape(g, outer, { fill: '#f2b84b', seed: seed + 1, width: 1.5, blots: 1 });
      S.shape(g, inner, { fill: '#4c9ce8', seed: seed + 2, width: 1.1, blots: 2 });
      /* 左上明亮反光切面 */
      S.shape(g, [[0, -13], [-10, -9], [-8.5, 2], [0, 0]], { fill: '#9fd7ff', ink: false, wash: false, alpha: 0.72, seed: seed + 3 });
      /* 中心金色十字徽记 */
      ln(g, [0, -9], [0, 8], { ink: '#ffe08a', width: 2.6, seed: seed + 4, passes: 1 });
      ln(g, [-6.5, -2], [6.5, -2], { ink: '#ffe08a', width: 2.6, seed: seed + 5, passes: 1 });
      S.ellipse(g, 0, -2, 2.5, 2.5, { fill: '#ffffff', ink: false, wash: false, seed: seed + 6 });
    } else if (p === 'radar') {
      /* 发光翡翠罗盘 / 侦探雷达镜 */
      ln(g, [7, 7], [16, 16], { ink: '#8a5a34', width: 4.5, seed: seed + 1, passes: 1 });
      ln(g, [7, 7], [16, 16], { ink: '#2b2238', width: 1.4, seed: seed + 2, passes: 1 });
      S.ellipse(g, -2, -2, 14.5, 14.5, { fill: '#f2b84b', seed: seed + 3, width: 1.5, blots: 1 });
      S.ellipse(g, -2, -2, 11.2, 11.2, { fill: '#45c78e', seed: seed + 4, width: 1.1, blots: 2 });
      /* 雷达同心弧与随帧旋转扫描指针 */
      S.ellipse(g, -2, -2, 7.2, 7.2, { fill: null, ink: '#c4ffe0', width: 1, seed: seed + 5, passes: 1, alpha: 0.78 });
      S.ellipse(g, -2, -2, 3.6, 3.6, { fill: null, ink: '#c4ffe0', width: 0.9, seed: seed + 6, passes: 1, alpha: 0.7 });
      var ang = -1.1 + frame * 1.15;
      var sx = -2 + Math.cos(ang) * 9.5, sy = -2 + Math.sin(ang) * 9.5;
      S.shape(g, [[-2, -2], [sx, sy], [-2 + Math.cos(ang - 0.55) * 9.5, -2 + Math.sin(ang - 0.55) * 9.5]], {
        fill: '#d8ffec', ink: false, wash: false, alpha: 0.52, seed: seed + 7
      });
      ln(g, [-2, -2], [sx, sy], { ink: '#ffffff', width: 1.6, seed: seed + 8, passes: 1 });
      S.ellipse(g, -2, -2, 2.2, 2.2, { fill: '#ffe08a', ink: false, wash: false, seed: seed + 9 });
      S.ellipse(g, -6, -6, 2.4, 1.5, { fill: '#ffffff', ink: false, wash: false, alpha: 0.85, seed: seed + 10 });
    } else {
      /* 飞翼黄金运动鞋 */
      var flap = frame === 1 ? -4 : (frame === 2 ? 2.5 : 0);
      /* 后方羽毛小翅膀 */
      S.shape(g, [[-4, -2], [-18, -13 + flap], [-14, -4 + flap * 0.6], [-19, -1 + flap * 0.5], [-11, 3], [-5, 3]], {
        fill: '#fbf5e6', seed: seed + 1, smooth: true, width: 1.3, blots: 1
      });
      ln(g, [-7, -1], [-14, -6 + flap * 0.7], { width: 0.9, seed: seed + 2, passes: 1, alpha: 0.55 });
      /* 金色鞋身 */
      S.shape(g, [[-10, -8], [-2, -8], [2, -1], [15, 2], [17, 8], [13, 12], [-11, 12], [-13, 6]], {
        fill: '#f2c84b', seed: seed + 3, smooth: true, width: 1.5, blots: 2
      });
      /* 奶油色鞋底与鞋头 */
      S.shape(g, [[-12, 9], [16, 9], [14, 13], [-11, 13]], { fill: '#fbf5e6', seed: seed + 4, width: 1.2, blots: 1 });
      S.shape(g, [[9, 2], [16, 4], [16, 9], [9, 9]], { fill: '#fff8e6', ink: false, wash: false, alpha: 0.85, seed: seed + 5 });
      /* 红色能量条纹与鞋带 */
      ln(g, [-5, 4], [5, 5], { ink: '#e8705a', width: 2.2, seed: seed + 6, passes: 1 });
      ln(g, [-1, -4], [4, -2], { ink: '#ffffff', width: 1.5, seed: seed + 7, passes: 1 });
      ln(g, [1, -1], [6, 1], { ink: '#ffffff', width: 1.5, seed: seed + 8, passes: 1 });
    }
    /* 三帧变化星芒 */
    var sp = [[15, -14], [-15, -10], [13, 13]][frame];
    star(g, sp[0], sp[1], 3.8, '#ffffff', seed + 20);
    star(g, -sp[0] * 0.8, -sp[1] * 0.65, 2.5, '#ffe08a', seed + 22);
    g.restore();
  }
  function powerupSprite(power, frame) {
    var p = (power === 'radar' || power === 'boots') ? power : 'shield';
    var f = ((frame | 0) % 3 + 3) % 3;
    return cached('pw|' + p + '|' + f, 56, 58, 28, 30, function (g) {
      paintPowerup(g, p, f, 1100 + p.length * 41 + f * 19);
    });
  }

  /* ---------- 守卫手绘视野光锥（等距屏幕/世界空间） ---------- */
  function drawVisionCone(g, px, py, screenAngle, radiusPx, alertRatio) {
    if (!g || !(radiusPx > 1)) return;
    var ar = alertRatio == null ? 0 : Math.max(0, Math.min(1, Number(alertRatio) || 0));
    /* 平滑插值配色：巡逻柔黄 -> 警觉琥珀 -> 发现鲜红 */
    var coreHex, rimHex;
    if (ar < 0.5) {
      var u = ar * 2;
      coreHex = S.mix('#ffe68a', '#ffaa44', u);
      rimHex = S.mix('#e6b13c', '#e66c1f', u);
    } else {
      var v = (ar - 0.5) * 2;
      coreHex = S.mix('#ffaa44', '#ff4d5a', v);
      rimHex = S.mix('#e66c1f', '#d41e36', v);
    }

    var halfAng = 0.44 - ar * 0.04;
    var a0 = screenAngle - halfAng;
    var a1 = screenAngle + halfAng;
    var baseAlpha = 0.24 + ar * 0.20;
    var ox = px, oy = py - 8;

    g.save();
    /* 主光锥水彩渐变扇形 */
    var gr = g.createRadialGradient(ox, oy, 4, ox, oy, radiusPx);
    gr.addColorStop(0, S.rgba(coreHex, baseAlpha * 1.25));
    gr.addColorStop(0.55, S.rgba(coreHex, baseAlpha * 0.72));
    gr.addColorStop(1, S.rgba(coreHex, 0.04));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(ox, oy);
    g.arc(ox, oy, radiusPx, a0, a1);
    g.closePath();
    g.fill();

    /* 内核强光束（增强手电立体感） */
    var gr2 = g.createRadialGradient(ox, oy, 2, ox, oy, radiusPx * 0.78);
    gr2.addColorStop(0, S.rgba('#ffffff', 0.22 + ar * 0.14));
    gr2.addColorStop(0.6, S.rgba(coreHex, 0.16 + ar * 0.12));
    gr2.addColorStop(1, S.rgba(coreHex, 0));
    g.fillStyle = gr2;
    g.beginPath();
    g.moveTo(ox, oy);
    g.arc(ox, oy, radiusPx * 0.78, screenAngle - halfAng * 0.52, screenAngle + halfAng * 0.52);
    g.closePath();
    g.fill();

    /* 警戒度推进弧（suspicious / alerted 时可见的填充警戒波） */
    if (ar > 0.08) {
      var progR = radiusPx * (0.24 + ar * 0.72);
      g.strokeStyle = S.rgba(rimHex, 0.45 + ar * 0.4);
      g.lineWidth = 2.0 + ar * 1.2;
      g.beginPath();
      g.arc(ox, oy, progR, a0 + 0.04, a1 - 0.04);
      g.stroke();
    }

    /* 手绘墨感边线与虚线弧（轻量多段微抖，60fps 友好） */
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = S.rgba(rimHex, 0.55 + ar * 0.35);
    g.lineWidth = 1.6;
    g.setLineDash([7, 5]);
    g.beginPath();
    g.moveTo(ox, oy);
    g.lineTo(ox + Math.cos(a0) * radiusPx, oy + Math.sin(a0) * radiusPx);
    g.moveTo(ox, oy);
    g.lineTo(ox + Math.cos(a1) * radiusPx, oy + Math.sin(a1) * radiusPx);
    g.stroke();

    /* 外缘手抖弧线 */
    g.setLineDash([]);
    g.beginPath();
    var segs = 12;
    for (var i = 0; i <= segs; i++) {
      var frac = i / segs;
      var ang = a0 + (a1 - a0) * frac;
      var wob = Math.sin(i * 3.7 + ar * 10) * 1.4;
      var rx = ox + Math.cos(ang) * (radiusPx + wob);
      var ry = oy + Math.sin(ang) * (radiusPx + wob);
      if (i === 0) g.moveTo(rx, ry); else g.lineTo(rx, ry);
    }
    g.stroke();

    /* 手电光源暖点 */
    g.fillStyle = S.rgba('#fff6cc', 0.6 + ar * 0.3);
    g.beginPath();
    g.arc(ox + Math.cos(screenAngle) * 5, oy + Math.sin(screenAngle) * 5, 3.2, 0, 6.2832);
    g.fill();
    g.restore();
  }

  /* ---------- 角色与地面动态光环特效 ---------- */
  function drawStar4(g, x, y, r) {
    g.beginPath();
    g.moveTo(x, y - r);
    g.lineTo(x + r * 0.28, y - r * 0.28);
    g.lineTo(x + r, y);
    g.lineTo(x + r * 0.28, y + r * 0.28);
    g.lineTo(x, y + r);
    g.lineTo(x - r * 0.28, y + r * 0.28);
    g.lineTo(x - r, y);
    g.lineTo(x - r * 0.28, y - r * 0.28);
    g.closePath();
    g.fill();
  }
  function drawAura(g, px, py, kind, T) {
    if (!g) return;
    var t = Number(T) || 0;
    g.save();
    if (kind === 'fever') {
      /* 灵感连击：暖金地面光环 + 环绕金星粒子 */
      var pulse = 0.88 + 0.12 * Math.sin(t * 5.2);
      var gr = g.createRadialGradient(px, py, 2, px, py, 30 * pulse);
      gr.addColorStop(0, 'rgba(255,224,110,0.42)');
      gr.addColorStop(0.65, 'rgba(242,184,75,0.18)');
      gr.addColorStop(1, 'rgba(242,184,75,0)');
      g.save();
      g.translate(px, py);
      g.scale(1, 0.5);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, 30 * pulse, 0, 6.2832);
      g.fill();
      g.restore();

      /* 两条轻盈流转金色轨迹弧 */
      g.strokeStyle = 'rgba(255,217,90,0.68)';
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      for (var r = 0; r < 2; r++) {
        var sa = t * 2.6 + r * Math.PI;
        g.beginPath();
        g.ellipse(px, py - 18 + r * 7, 24, 11, r ? -0.18 : 0.18, sa, sa + 1.55);
        g.stroke();
      }
      /* 7 颗环绕闪烁星芒 */
      for (var i = 0; i < 7; i++) {
        var a = t * 2.4 + (i / 7) * 6.2832;
        var sx = px + Math.cos(a) * (22 + (i % 2) * 5);
        var sy = py - 22 + Math.sin(a) * 11 - Math.abs(Math.sin(t * 3 + i)) * 9;
        var sr = (2.6 + (i % 3) * 1.1) * (0.7 + 0.3 * Math.sin(t * 7 + i * 1.7));
        g.fillStyle = i % 2 === 0 ? '#ffe08a' : '#ffffff';
        g.globalAlpha = 0.72 + 0.28 * Math.sin(t * 6 + i);
        drawStar4(g, sx, sy, sr);
      }
    } else if (kind === 'shield') {
      /* 蓝金手绘半透明护盾泡泡 */
      var cy = py - 24;
      var breathe = 1 + 0.03 * Math.sin(t * 3.8);
      var rx = 25 * breathe, ry = 29 * breathe;
      var sg = g.createRadialGradient(px - 6, cy - 8, 3, px, cy, ry);
      sg.addColorStop(0, 'rgba(225,246,255,0.12)');
      sg.addColorStop(0.68, 'rgba(110,196,255,0.16)');
      sg.addColorStop(1, 'rgba(76,164,242,0.42)');
      g.fillStyle = sg;
      g.beginPath();
      g.ellipse(px, cy, rx, ry, 0, 0, 6.2832);
      g.fill();

      /* 双层手绘微抖泡泡轮廓 */
      g.lineCap = 'round';
      for (var pass = 0; pass < 2; pass++) {
        g.strokeStyle = pass === 0 ? 'rgba(135,216,255,0.88)' : 'rgba(242,184,75,0.52)';
        g.lineWidth = pass === 0 ? 1.8 : 1.1;
        g.beginPath();
        var n = 20;
        for (var k = 0; k <= n; k++) {
          var ka = (k / n) * 6.2832;
          var kw = 1 + Math.sin(ka * 3 + t * 2.5 + pass * 2.1) * 0.03;
          var bx = px + Math.cos(ka) * rx * kw;
          var by = cy + Math.sin(ka) * ry * kw;
          if (k === 0) g.moveTo(bx, by); else g.lineTo(bx, by);
        }
        g.closePath();
        g.stroke();
      }
      /* 左上高光月牙 */
      g.strokeStyle = 'rgba(255,255,255,0.78)';
      g.lineWidth = 2.4;
      g.beginPath();
      g.ellipse(px - 2, cy - 2, rx * 0.74, ry * 0.74, 0, -2.55, -1.75);
      g.stroke();
    } else if (kind === 'bossRage') {
      /* Boss 狂暴：紫红暗影符阵 + 疾旋火花与电弧 */
      var bcy = py - 34;
      var bp = 0.9 + 0.1 * Math.sin(t * 7.5);
      var bg = g.createRadialGradient(px, py, 4, px, py, 38 * bp);
      bg.addColorStop(0, 'rgba(235,52,96,0.46)');
      bg.addColorStop(0.55, 'rgba(136,68,214,0.28)');
      bg.addColorStop(1, 'rgba(92,36,160,0)');
      g.save();
      g.translate(px, py);
      g.scale(1, 0.5);
      g.fillStyle = bg;
      g.beginPath();
      g.arc(0, 0, 38 * bp, 0, 6.2832);
      g.fill();
      g.restore();

      /* 紫红高速漩涡带 */
      g.lineCap = 'round';
      for (var w = 0; w < 3; w++) {
        var wa = -t * 4.4 + w * 2.094;
        g.strokeStyle = w % 2 === 0 ? 'rgba(255,66,104,0.78)' : 'rgba(176,112,255,0.78)';
        g.lineWidth = 2.1;
        g.beginPath();
        g.ellipse(px, bcy + w * 6 - 6, 33, 15, (w - 1) * 0.22, wa, wa + 1.45);
        g.stroke();
      }
      /* 上升的紫红火星 */
      for (var s = 0; s < 10; s++) {
        var lift = ((t * 1.4 + s * 0.17) % 1);
        var sa2 = t * 4.2 + s * 1.9;
        var spx = px + Math.cos(sa2) * (24 + (1 - lift) * 14);
        var spy = py - 8 - lift * 64;
        g.fillStyle = s % 2 === 0 ? '#ff476c' : '#c084ff';
        g.globalAlpha = Math.sin(lift * Math.PI) * 0.95;
        drawStar4(g, spx, spy, 2.8 + (1 - lift) * 2.8);
      }
    } else if (kind === 'ping') {
      /* 声呐雷达扩散波纹（兼容全局时钟 T 或局部耗时） */
      for (var wave = 0; wave < 2; wave++) {
        var p = ((t * 0.85 + wave * 0.5) % 1 + 1) % 1;
        var prx = 9 + p * 44;
        var pry = prx * 0.5;
        var pa = (1 - p) * (1 - p * 0.25);
        g.strokeStyle = S.rgba('#5fd0c0', pa * 0.95);
        g.lineWidth = 2.6 - p * 1.4;
        g.beginPath();
        g.ellipse(px, py, prx, pry, 0, 0, 6.2832);
        g.stroke();

        g.strokeStyle = S.rgba('#d8fff5', pa * 0.6);
        g.lineWidth = 1.0;
        g.beginPath();
        g.ellipse(px, py, prx * 0.88, pry * 0.88, 0, 0, 6.2832);
        g.stroke();
      }
      /* 中心罗盘菱形亮点 */
      var cp = 0.8 + 0.25 * Math.sin(t * 7);
      g.fillStyle = 'rgba(130,255,226,0.85)';
      drawStar4(g, px, py, 6.5 * cp);
    } else if (kind === 'dest') {
      /* 点击寻路落点水波纹 */
      var dp = ((t * 1.35) % 1 + 1) % 1;
      var drx = 8 + dp * 16;
      var dry = drx * 0.5;
      var da = 1 - dp;
      g.strokeStyle = S.rgba('#ffe08a', da * 0.9);
      g.lineWidth = 2.0;
      g.beginPath();
      g.ellipse(px, py, drx, dry, 0, 0, 6.2832);
      g.stroke();

      /* 内部稳固落点小菱环 */
      var pulse2 = 0.9 + 0.14 * Math.sin(t * 6.5);
      g.strokeStyle = 'rgba(251,245,230,0.88)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(px, py, 7.5 * pulse2, 3.8 * pulse2, 0, 0, 6.2832);
      g.stroke();

      g.fillStyle = '#ffe08a';
      g.strokeStyle = '#2b2238';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(px, py, 2.4, 0, 6.2832);
      g.fill();
      g.stroke();
    }
    g.restore();
  }

  A.propSprite = propSprite;
  A.gemSprite = gemSprite;
  A.gateSprite = gateSprite;
  A.chestSprite = chestSprite;
  A.exitSprite = exitSprite;
  A.drawEgg = drawEgg;
  A.portalSprite = portalSprite;
  A.powerupSprite = powerupSprite;
  A.drawVisionCone = drawVisionCone;
  A.drawAura = drawAura;
})();
