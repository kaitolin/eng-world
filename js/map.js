/* 怪盗疯人院 · 单词大冒险
 * map.js —— 地图（ASCII）、区域、铁门与装饰 */
(function () {
  'use strict';
  var EG = (window.EG = window.EG || {});

  /* 图例：
   *  ' ' 空地   '#' 墙   '.' 地板   '~' 草地   ',' 小路
   *  P 出生点  g 单词宝石  c 宝箱  m 怪盗小兵  K 怪盗  z 病人  s 路牌  l 路灯  E 出口
   *  1-9 铁门  其余字母为道具（见 PROPS） */
  function rep(ch, n) { return new Array(n + 1).join(ch); }
  var ROWS = [
    rep(' ', 36),
    '  ' + rep('#', 33) + ' ',
    '  #' + 'T~u~~e~~uT' + '##' + 'hh..v..K..v.hh' + '#' + 'h.cg' + '# ',
    '  #' + '~~g,,,,g~~' + '##' + '......dd......' + '#' + 'h...' + '# ',
    '  #' + 'u~,q,,m~~e' + '##' + '..g........g..' + '#' + '.g.c' + '# ',
    '  #' + '~~,g,,,g~u' + '##' + 'oo...l..l.....' + '9' + '....' + '# ',
    '  #' + 'e~~,l,,~~T' + '##' + '......g.......' + '#' + 'c..g' + '# ',
    '  #' + 'T~u,,,u~~e' + '##' + '............cc' + '#' + '....' + '# ',
    '  ' + rep('#', 6) + '7' + rep('#', 11) + '8' + rep('#', 14) + ' ',
    '  #' + '.....g...l......s......m...l...' + '# ',
    '  #' + '....g...........m........g.....' + '# ',
    '  ' + rep('#', 10) + '..' + rep('#', 10) + '..' + rep('#', 9) + ' ',
    '  #' + 'bb.i.bb.' + '#..' + '#' + 'hhhhhhhh' + '#..' + '#' + 'ff....h' + '# ',
    '  #' + '........' + '#..' + '4' + '.....g..' + '#..' + '#' + '...m...' + '# ',
    '  #' + 'w..g...w' + '#..' + '#' + '.hh..hh.' + '#..' + '#' + '.tt.tt.' + '# ',
    '  #' + '..m...g.' + '3..' + '#' + '.h....h.' + '#..' + '6' + '......g' + '# ',
    '  #' + 'p......z' + '#..' + '#' + 'p..g...c' + '#..' + '#' + '.tt.tt.' + '# ',
    '  #' + 'b..c..b.' + '#..' + '#' + '.m......' + '#..' + '#' + 'c..g..p' + '# ',
    '  ' + rep('#', 10) + '..' + rep('#', 10) + '..' + rep('#', 9) + ' ',
    '  #' + '...g....l.....m........s...g...' + '# ',
    '  #' + '.....m..........l............g.' + '# ',
    '  ' + rep('#', 4) + '1' + rep('#', 11) + '2' + rep('#', 11) + '5' + rep('#', 4) + ' ',
    '  #' + '..l.....' + '####' + '........' + '####' + '.......' + '# ',
    '  #' + '........' + '####' + 'kk.kk.kk' + '####' + 'xy.x.yx' + '# ',
    '  #' + '..P..g..' + '####' + '........' + '####' + '.......' + '# ',
    '  #' + '........' + '####' + 'g..i...g' + '####' + 'x.g..yx' + '# ',
    '  #' + 'oo....l.' + '####' + '........' + '####' + '.......' + '# ',
    '  #' + 'p.......' + '####' + 'k..c...p' + '####' + 'y.c..gx' + '# ',
    '  ' + rep('#', 5) + 'E' + rep('#', 27) + ' ',
    '  ' + rep('#', 33) + ' '
  ];

  var ZONES = [
    { id: 'lobby', name: '门厅', style: 'lobby', rects: [[3, 22, 10, 27]] },
    { id: 'pharmacy', name: '药房', style: 'pharmacy', rects: [[15, 22, 22, 27]] },
    { id: 'basement', name: '储藏室', style: 'basement', rects: [[27, 22, 33, 27]], heavy: true },
    { id: 'ward', name: '病房', style: 'ward', rects: [[3, 12, 10, 17]] },
    { id: 'library', name: '图书室', style: 'library', rects: [[15, 12, 22, 17]] },
    { id: 'kitchen', name: '食堂', style: 'kitchen', rects: [[27, 12, 33, 17]] },
    { id: 'garden', name: '花园', style: 'garden', rects: [[3, 2, 12, 7]], heavy: true },
    { id: 'director', name: '院长室', style: 'director', rects: [[15, 2, 28, 7]] },
    { id: 'archive', name: '档案室', style: 'archive', rects: [[30, 2, 33, 7]] },
    { id: 'corridor', name: '走廊', style: 'corridor', rects: [[3, 9, 33, 10], [3, 19, 33, 20], [12, 9, 13, 20], [24, 9, 25, 20]] }
  ];

  var GATES = {
    '1': { name: '门厅铁门', q: 2, need: 0, tip: '先热热身，答对 2 题就能开门' },
    '2': { name: '药房铁门', q: 3, need: 0 },
    '3': { name: '病房铁门', q: 3, need: 0 },
    '4': { name: '图书室铁门', q: 3, need: 0 },
    '5': { name: '储藏室铁门', q: 3, need: 0 },
    '6': { name: '食堂铁门', q: 3, need: 0 },
    '7': { name: '花园栅栏门', q: 3, need: 0 },
    '8': { name: '院长室大门', q: 0, need: 20, boss: true, tip: '集齐 20 颗单词宝石才能打开' },
    '9': { name: '档案室小门', q: 2, need: 0 }
  };

  var PROPS = {
    b: 'bed', k: 'cabinet', h: 'bookshelf', t: 'table', f: 'fridge', o: 'sofa', d: 'desk',
    w: 'wheelchair', i: 'iv', p: 'plant', T: 'tree', u: 'bush', q: 'fountain', x: 'crate',
    y: 'barrel', e: 'grave', v: 'statue'
  };

  /* 地面装饰（坐标为格） */
  var DECALS = [
    { t: 'medallion', x: 7, y: 24.5, r: 1.5, seed: 3 },
    { t: 'rug', x0: 17.2, y0: 3.1, x1: 26.2, y1: 5.9, seed: 5 },
    { t: 'stain', x: 5.5, y: 14.5, r: 0.8, seed: 7 },
    { t: 'stain', x: 29.5, y: 25.5, r: 0.9, seed: 9 },
    { t: 'stain', x: 16.5, y: 10.2, r: 0.7, seed: 11 },
    { t: 'stain', x: 22.5, y: 19.6, r: 0.8, seed: 13 }
  ];
  /* 怪盗的脚印：从门厅一路通向院长室 */
  var PRINTS = [[6, 20], [7, 20], [8, 20], [9, 20], [10, 20], [11, 20], [12, 20], [12, 19], [12, 18], [12, 17], [12, 16], [12, 15], [12, 14], [12, 13], [12, 12], [12, 11], [12, 10], [13, 10], [14, 10], [15, 10], [16, 10], [17, 10], [18, 10], [19, 10], [20, 10], [20, 9]];

  function parseMap() {
    var h = ROWS.length, w = ROWS[0].length;
    var tiles = new Uint8Array(w * h);      // 0 空地 1 地板 2 墙 3 草地 4 小路
    var zoneOf = new Int8Array(w * h);
    var floorStyle = new Array(w * h);
    var wallStyle = new Array(w * h);
    var solid = new Uint8Array(w * h);
    var ents = [];
    var gates = {};
    var start = null;
    var i, x, y, ch, idx;
    for (i = 0; i < w * h; i++) zoneOf[i] = -1;

    for (y = 0; y < h; y++) {
      if (ROWS[y].length !== w) throw new Error('地图第 ' + y + ' 行长度是 ' + ROWS[y].length + '，应为 ' + w);
      for (x = 0; x < w; x++) {
        ch = ROWS[y].charAt(x);
        idx = y * w + x;
        if (ch === ' ') { tiles[idx] = 0; solid[idx] = 1; continue; }
        if (ch === '#') { tiles[idx] = 2; solid[idx] = 1; continue; }
        tiles[idx] = ch === '~' ? 3 : (ch === ',' ? 4 : 1);
        var e = { tx: x, ty: y, x: x + 0.5, y: y + 0.5 };
        if (ch === '.') continue;
        if (ch === '~' || ch === ',') continue;
        if (ch === 'P') { start = { x: x + 0.5, y: y + 0.5 }; continue; }
        if (ch >= '1' && ch <= '9') {
          e.type = 'gate';
          e.id = ch;
          if (!gates[ch]) gates[ch] = { id: ch, tiles: [], open: false, cfg: GATES[ch] };
          gates[ch].tiles.push(e);
          ents.push(e);
          continue;
        }
        if (ch === 'E') { e.type = 'exit'; e.open = false; ents.push(e); continue; }
        if (ch === 'g') e.type = 'gem';
        else if (ch === 'c') e.type = 'chest';
        else if (ch === 'm') e.type = 'minion';
        else if (ch === 'K') e.type = 'boss';
        else if (ch === 'z') e.type = 'patient';
        else if (ch === 's') e.type = 'sign';
        else if (ch === 'l') e.type = 'lamp';
        else if (PROPS[ch]) e.type = 'prop:' + PROPS[ch];
        else throw new Error('地图里有未知符号 "' + ch + '" (' + x + ',' + y + ')');
        e.solid = e.type !== 'gem';
        if (e.solid) solid[idx] = 1;
        ents.push(e);
      }
    }

    function inRect(r, tx, ty) { return tx >= r[0] && tx <= r[2] && ty >= r[1] && ty <= r[3]; }
    ZONES.forEach(function (z, zi) {
      z.index = zi;
      z.rects.forEach(function (r) {
        for (var ty = r[1]; ty <= r[3]; ty++) for (var tx = r[0]; tx <= r[2]; tx++) {
          idx = ty * w + tx;
          if (tiles[idx] !== 0 && tiles[idx] !== 2 && zoneOf[idx] < 0) zoneOf[idx] = zi;
        }
      });
    });
    var corridorIndex = ZONES.length - 1;
    for (i = 0; i < ents.length; i++) {
      e = ents[i];
      idx = e.ty * w + e.tx;
      if ((e.type === 'gate' || e.type === 'exit') && zoneOf[idx] < 0) zoneOf[idx] = corridorIndex;
    }

    function zoneStyleAt(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return null;
      var z = zoneOf[ty * w + tx];
      return z >= 0 ? ZONES[z].style : null;
    }
    var NB = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      idx = y * w + x;
      if (tiles[idx] === 2) {
        var st = null;
        for (var k = 0; k < NB.length && !st; k++) st = zoneStyleAt(x + NB[k][0], y + NB[k][1]);
        wallStyle[idx] = st || 'corridor';
      } else if (tiles[idx] !== 0) {
        floorStyle[idx] = zoneOf[idx] >= 0 ? ZONES[zoneOf[idx]].style : 'corridor';
      }
    }

    /* 铁门方向：两侧是墙则墙沿 x 方向 */
    Object.keys(gates).forEach(function (id) {
      var g = gates[id];
      g.tiles.forEach(function (t) {
        var a = t.tx > 0 && tiles[t.ty * w + t.tx - 1] === 2;
        var b = t.tx < w - 1 && tiles[t.ty * w + t.tx + 1] === 2;
        t.dir = (a && b) ? 'x' : 'y';
        t.gate = g;
      });
      g.x = g.tiles[0].x; g.y = g.tiles[0].y;
    });

    var decals = DECALS.slice();
    PRINTS.forEach(function (p, n) {
      var dx = (n + 1 < PRINTS.length && PRINTS[n + 1][0] !== p[0]) || (n > 0 && PRINTS[n - 1][0] !== p[0]);
      decals.push({ t: 'prints', x: p[0] + 0.5, y: p[1] + 0.5, n: 2, dx: dx, dy: !dx, seed: 20 + n, bx0: p[0], by0: p[1], bx1: p[0] + 1, by1: p[1] + 1 });
    });
    decals.forEach(function (d) {
      if (d.bx0 == null) {
        if (d.t === 'rug') { d.bx0 = d.x0; d.by0 = d.y0; d.bx1 = d.x1; d.by1 = d.y1; }
        else { d.bx0 = d.x - (d.r || 0.5); d.by0 = d.y - (d.r || 0.5); d.bx1 = d.x + (d.r || 0.5); d.by1 = d.y + (d.r || 0.5); }
      }
    });
    ents.forEach(function (e, n) {
      e.id = e.type + '_' + e.tx + '_' + e.ty;
      if (e.type === 'gate') {
        decals.push({ t: 'mat', x: e.tx, y: e.ty, seed: 60 + n, bx0: e.tx, by0: e.ty, bx1: e.tx + 1, by1: e.ty + 1 });
      }
    });

    return { w: w, h: h, tiles: tiles, zoneOf: zoneOf, zones: ZONES, floorStyle: floorStyle, wallStyle: wallStyle, solid: solid, ents: ents, gates: gates, start: start, decals: decals };
  }

  EG.MAP = { ROWS: ROWS, ZONES: ZONES, GATES: GATES };
  EG.parseMap = parseMap;
})();
