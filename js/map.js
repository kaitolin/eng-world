/* 怪盗疯人院 · 单词大冒险
 * map.js —— 地图（ASCII）、区域、铁门、传送阵、道具、巡逻路线与变异规则
 * 四关：经典疯人院 / 迷雾古堡 / 暗夜钟楼 / 怪盗随机迷宫（种子可复现）
 * 浏览器挂到 window.EG，Node 可 require，不依赖 DOM。 */
(function () {
  'use strict';
  var EG = (typeof window !== 'undefined' ? (window.EG = window.EG || {}) : (global.EG = global.EG || {}));

  /* 图例：
   *  ' ' 空地   '#' 墙   '.' 地板   '~' 草地   ',' 小路
   *  P 出生点  g 单词宝石  c 宝箱  m 怪盗小兵  K 怪盗  z 病人  s 路牌  l 路灯  E 出口
   *  1-9 铁门  其余字母为道具（见 PROPS） */
  function rep(ch, n) { return new Array(n + 1).join(ch); }

  var PROPS = {
    b: 'bed', k: 'cabinet', h: 'bookshelf', t: 'table', f: 'fridge', o: 'sofa', d: 'desk',
    w: 'wheelchair', i: 'iv', p: 'plant', T: 'tree', u: 'bush', q: 'fountain', x: 'crate',
    y: 'barrel', e: 'grave', v: 'statue',
    C: 'candelabra', A: 'armor', U: 'cauldron', O: 'organ',
    G: 'gear', W: 'clock', N: 'pendulum', B: 'workbench'
  };

  var POWER_TYPES = ['shield', 'radar', 'boots'];

  var MUTATORS = [
    { id: 'standard', name: '标准冒险', desc: '均衡的宝石、巡逻小兵与道具配置' },
    { id: 'treasure', name: '宝箱狂欢', desc: '更多宝箱与道具，探索收益翻倍' },
    { id: 'stealth', name: '暗影潜行', desc: '迷雾更浓、巡逻小兵更活跃，潜行绕背更刺激' },
    { id: 'blitz', name: '极速夺宝', desc: '大门宝石需求降低，快节奏极速闯关' }
  ];

  /* ---------- 关卡 1：经典疯人院（原版，勿改几何） ---------- */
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
  /* 经典疯人院开阔地板道具（不改几何、不删经典宝石） */
  var ASYLUM_POWERUPS = [
    { tx: 22, ty: 20, power: 'boots' },
    { tx: 19, ty: 16, power: 'radar' },
    { tx: 14, ty: 9, power: 'shield' }
  ];

  /* ---------- 行构造工具 ---------- */
  function joinRow(parts, label) {
    var s = parts.join('');
    if (s.length !== 36) throw new Error((label || '地图') + '行宽 ' + s.length + '：' + s);
    return s;
  }
  function highwayRow() { return (' #' + rep('.', 32) + '# ').split(''); }
  function wallRow() { return (' ' + rep('#', 34) + ' ').split(''); }
  function paintRow(cells, label) {
    var s = cells.join('');
    if (s.length !== 36) throw new Error((label || '地图') + '行宽 ' + s.length + '：' + s);
    return s;
  }

  /* ---------- 关卡 2：迷雾古堡 36×30 ----------
   * 下沉月庭居中，西翼宽、东翼窄；北廊串起温室、密档、城主大厅与东园。
   * 门厅仍在底部中央。哥特道具，不再放病床 / 轮椅 / 输液架。 */
  function blankGrid() {
    var g = [], y, x;
    for (y = 0; y < 30; y++) {
      g[y] = [];
      for (x = 0; x < 36; x++) {
        if (y === 0 || x === 0 || x === 35) g[y][x] = ' ';
        else g[y][x] = '#';
      }
    }
    return g;
  }
  function carve(g, x0, y0, x1, y1, ch) {
    var y, x;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) g[y][x] = ch || '.';
  }
  function stamp(g, list, label) {
    var seen = {}, i, e, k;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      k = e[0] + ',' + e[1];
      if (seen[k]) throw new Error(label + ' 重复放置 ' + k);
      seen[k] = 1;
      if (!g[e[1]] || e[0] < 0 || e[0] >= 36) throw new Error(label + ' 越界 ' + k);
      g[e[1]][e[0]] = e[2];
    }
  }
  function gridRows(g, label) {
    var rows = [], y, s;
    if (g.length !== 30) throw new Error(label + ' 行数 ' + g.length);
    for (y = 0; y < 30; y++) {
      s = g[y].join('');
      if (s.length !== 36) throw new Error(label + ' 第 ' + y + ' 行宽 ' + s.length);
      rows.push(s);
    }
    return rows;
  }
  function buildManorRows() {
    var g = blankGrid(), x, y;
    carve(g, 2, 2, 10, 6, '~');
    carve(g, 12, 2, 17, 6, '.');
    carve(g, 19, 2, 26, 6, '.');
    carve(g, 28, 2, 33, 6, '~');
    carve(g, 2, 8, 33, 9, '.');
    carve(g, 11, 8, 12, 20, '.');
    carve(g, 23, 8, 24, 20, '.');
    carve(g, 14, 11, 21, 17, '~');
    carve(g, 2, 11, 9, 17, '.');
    carve(g, 26, 12, 33, 17, '.');
    carve(g, 17, 10, 18, 10, '.');
    carve(g, 13, 14, 13, 15, '.');
    carve(g, 22, 14, 22, 15, '.');
    carve(g, 17, 18, 18, 18, '.');
    carve(g, 2, 19, 33, 20, '.');
    carve(g, 2, 22, 9, 27, '.');
    carve(g, 13, 22, 22, 27, '.');
    carve(g, 26, 22, 33, 27, '.');
    for (x = 15; x <= 20; x++) { g[12][x] = ','; g[16][x] = ','; }
    for (y = 12; y <= 16; y++) { g[y][15] = ','; g[y][20] = ','; }
    for (x = 14; x <= 21; x++) if (g[14][x] !== '#') g[14][x] = ',';
    for (y = 11; y <= 17; y++) if (g[y][18] !== '#') g[y][18] = ',';
    stamp(g, [
      [5, 7, '7'], [14, 7, '9'], [22, 7, '8'], [30, 7, '5'],
      [10, 14, '3'], [25, 14, '4'],
      [5, 21, '2'], [16, 21, '1'], [19, 21, '1'], [29, 21, '6'],
      [18, 28, 'E'],
      [3, 3, 'T'], [8, 3, 'u'], [9, 5, 'q'], [3, 5, 'e'], [8, 4, 'C'],
      [4, 3, 'g'], [7, 4, 'g'], [9, 3, 'g'], [4, 5, 'g'], [8, 5, 'c'],
      [13, 3, 'h'], [16, 3, 'h'], [13, 5, 'A'], [16, 5, 'C'],
      [13, 4, 'g'], [15, 3, 'g'], [15, 5, 'g'], [17, 4, 'g'], [16, 4, 'c'],
      [20, 3, 'O'], [25, 3, 'v'], [20, 5, 'o'], [25, 5, 'C'],
      [21, 3, 'g'], [24, 5, 'g'], [23, 4, 'K'],
      [29, 3, 'T'], [32, 3, 'u'], [29, 5, 'e'], [32, 5, 'C'],
      [30, 3, 'g'], [32, 4, 'g'], [29, 4, 'g'], [33, 5, 'g'],
      [3, 12, 'h'], [7, 12, 'h'], [3, 16, 'A'], [7, 16, 'U'], [5, 12, 'C'],
      [6, 13, 'g'], [8, 13, 'g'], [5, 16, 'g'], [8, 16, 'g'], [3, 13, 'c'], [8, 12, 'c'],
      [6, 15, 'm'], [7, 15, 'z'],
      [27, 13, 'U'], [32, 13, 'h'], [27, 16, 'C'], [32, 16, 'k'],
      [28, 13, 'g'], [33, 13, 'g'], [28, 16, 'g'], [31, 16, 'g'], [33, 16, 'c'],
      [28, 15, 'm'],
      [18, 14, 'q'], [15, 12, 'T'], [20, 12, 'u'], [15, 16, 'u'], [20, 16, 'T'],
      [16, 13, 'e'], [19, 16, 'C'],
      [16, 14, 'g'], [20, 14, 'g'], [18, 12, 'g'], [18, 16, 'g'], [17, 15, 'g'], [19, 13, 'g'],
      [3, 23, 't'], [7, 23, 'U'], [3, 26, 'f'], [7, 26, 'y'], [8, 24, 'C'],
      [4, 24, 'g'], [6, 25, 'g'], [8, 26, 'g'], [3, 25, 'g'], [8, 23, 'c'],
      [6, 24, 'm'], [4, 26, 'z'],
      [14, 23, 'o'], [21, 23, 'v'], [14, 26, 'C'], [21, 26, 'o'],
      [14, 24, 'l'], [21, 24, 'l'],
      [14, 22, 'g'], [21, 22, 'g'], [15, 22, 'g'], [18, 25, 'P'],
      [27, 23, 'x'], [32, 23, 'A'], [27, 26, 'y'], [32, 26, 'e'], [27, 24, 'C'],
      [28, 24, 'g'], [30, 25, 'g'], [32, 24, 'g'], [33, 25, 'g'], [28, 26, 'g'],
      [30, 26, 'c'], [33, 23, 'c'], [31, 25, 'm'],
      [8, 8, 's'], [26, 8, 's'], [3, 8, 'l'], [33, 8, 'l'],
      [6, 9, 'g'], [10, 9, 'g'], [16, 9, 'g'], [20, 9, 'g'], [27, 9, 'g'], [32, 9, 'g'],
      [7, 9, 'm'], [28, 9, 'm'],
      [6, 19, 'g'], [12, 20, 'g'], [15, 19, 'g'], [21, 20, 'g'], [28, 19, 'g'], [32, 20, 'g'],
      [9, 20, 'm'], [30, 19, 'm'], [14, 19, 'l'],
      [12, 16, 'm'], [11, 13, 'g'], [12, 18, 'g'],
      [23, 12, 'g'], [24, 17, 'g'], [23, 16, 'm']
    ], '古堡');
    return gridRows(g, '古堡');
  }
  var MANOR_ROWS = buildManorRows();
  var MANOR_ZONES = [
    { id: 'lobby', name: '门厅', style: 'lobby', rects: [[13, 22, 22, 27]] },
    { id: 'kitchen', name: '膳房', style: 'kitchen', rects: [[2, 22, 9, 27]] },
    { id: 'basement', name: '地窖', style: 'basement', rects: [[26, 22, 33, 27]], heavy: true },
    { id: 'library', name: '西厢藏书', style: 'library', rects: [[2, 11, 9, 17]] },
    { id: 'pharmacy', name: '东药剂室', style: 'pharmacy', rects: [[26, 12, 33, 17]] },
    { id: 'garden', name: '月庭', style: 'garden', heavy: true, rects: [[2, 2, 10, 6], [28, 2, 33, 6], [14, 11, 21, 17]] },
    { id: 'director', name: '城主大厅', style: 'director', rects: [[19, 2, 26, 6]] },
    { id: 'archive', name: '秘密档案室', style: 'archive', rects: [[12, 2, 17, 6]] },
    { id: 'corridor', name: '环廊', style: 'corridor', rects: [[2, 8, 33, 9], [2, 19, 33, 20], [11, 8, 12, 20], [23, 8, 24, 20]] }
  ];
  var MANOR_GATES = {
    '1': { name: '门厅双扉', q: 2, need: 0, tip: '答对 2 题，左右回廊同时开启' },
    '2': { name: '膳房铁门', q: 2, need: 0 },
    '3': { name: '西厢藏书门', q: 3, need: 0 },
    '4': { name: '东药剂室门', q: 3, need: 0 },
    '5': { name: '东花园栅栏门', q: 3, need: 0 },
    '6': { name: '地窖铁门', q: 3, need: 0 },
    '7': { name: '西温室栅栏门', q: 3, need: 0 },
    '8': { name: '城主大厅大门', q: 0, need: 20, boss: true, tip: '集齐 20 颗单词宝石才能打开' },
    '9': { name: '档案密室小门', q: 2, need: 0 }
  };
  var MANOR_DECALS = [
    { t: 'medallion', x: 18.5, y: 24.2, r: 1.35, seed: 3 },
    { t: 'rug', x0: 19.2, y0: 2.2, x1: 25.8, y1: 5.8, seed: 5 },
    { t: 'stain', x: 5.5, y: 14.5, r: 0.8, seed: 7 },
    { t: 'stain', x: 30.5, y: 24.5, r: 0.75, seed: 9 },
    { t: 'stain', x: 14.5, y: 19.5, r: 0.7, seed: 11 }
  ];
  var MANOR_PRINTS = (function () {
    var p = [], x, y;
    p.push([18, 24], [18, 23], [18, 22], [19, 22], [19, 21], [19, 20], [19, 19], [18, 19], [18, 18]);
    for (y = 17; y >= 15; y--) p.push([18, y]);
    p.push([17, 15], [17, 12], [18, 11], [18, 10], [18, 9], [18, 8]);
    for (x = 19; x <= 22; x++) p.push([x, 8]);
    p.push([22, 7]);
    return p;
  })();
  var MANOR_PORTALS = [
    { pairId: 'A', a: [6, 4], b: [31, 4] },
    { pairId: 'B', a: [4, 15], b: [30, 15] }
  ];
  var MANOR_POWERUPS = [
    { tx: 12, ty: 9, power: 'boots' },
    { tx: 18, ty: 15, power: 'radar' },
    { tx: 18, ty: 20, power: 'shield' },
    { tx: 24, ty: 9, power: 'boots' }
  ];

  /* ---------- 关卡 3：暗夜钟楼 36×30 ----------
   * 四向轮辐加外圈检修竖井，中央钟摆大厅南北各一扇门；
   * 传送阵斜向连接西北档案与东南装配、东北机芯与西南月庭。 */
  function buildClockworkRows() {
    var g = blankGrid(), x, y;
    carve(g, 2, 2, 8, 7, '.');
    carve(g, 27, 2, 33, 7, '.');
    carve(g, 14, 2, 21, 7, '.');
    carve(g, 10, 2, 11, 27, '.');
    carve(g, 24, 2, 25, 27, '.');
    carve(g, 2, 9, 33, 10, '.');
    carve(g, 2, 19, 33, 20, '.');
    carve(g, 13, 12, 22, 17, '.');
    carve(g, 12, 14, 12, 15, '.');
    carve(g, 23, 14, 23, 15, '.');
    carve(g, 2, 12, 8, 17, '.');
    carve(g, 27, 12, 33, 17, '.');
    carve(g, 2, 22, 8, 27, '.');
    carve(g, 27, 22, 33, 27, '.');
    carve(g, 14, 22, 21, 27, '.');
    for (y = 22; y <= 27; y++) for (x = 2; x <= 8; x++) g[y][x] = '~';
    for (x = 3; x <= 7; x++) g[24][x] = ',';
    for (y = 23; y <= 26; y++) g[y][5] = ',';
    stamp(g, [
      [5, 8, '7'], [30, 8, '9'], [17, 8, '8'],
      [17, 11, '4'], [17, 18, '4'],
      [9, 14, '3'], [26, 14, '5'],
      [5, 21, '2'], [16, 21, '1'], [19, 21, '1'], [30, 21, '6'],
      [18, 28, 'E'], [17, 25, 'P'], [18, 4, 'K'],
      [3, 3, 'h'], [7, 3, 'd'], [3, 6, 'k'], [7, 6, 'G'],
      [6, 3, 'g'], [3, 4, 'g'], [7, 4, 'g'], [6, 6, 'g'], [8, 6, 'c'],
      [28, 3, 'W'], [32, 3, 'N'], [28, 6, 'B'], [32, 6, 'k'],
      [29, 3, 'g'], [33, 3, 'g'], [28, 5, 'g'], [32, 5, 'g'], [33, 6, 'c'],
      [15, 3, 'v'], [20, 3, 'O'], [15, 6, 'd'], [20, 6, 'C'],
      [16, 3, 'g'], [19, 5, 'g'],
      [3, 13, 'B'], [7, 13, 'G'], [3, 16, 'x'], [6, 16, 'y'],
      [4, 13, 'g'], [8, 16, 'g'], [3, 14, 'c'], [5, 15, 'm'],
      [28, 13, 'B'], [32, 13, 'G'], [28, 16, 'W'], [32, 16, 'N'],
      [29, 13, 'g'], [33, 16, 'g'], [33, 13, 'c'], [30, 15, 'm'],
      [14, 13, 'N'], [21, 13, 'W'], [14, 16, 'G'], [21, 16, 'B'],
      [15, 13, 'g'], [20, 16, 'g'], [16, 16, 'g'], [19, 13, 'c'],
      [3, 23, 'T'], [7, 23, 'u'], [7, 26, 'q'], [3, 26, 'e'], [8, 23, 'C'],
      [5, 23, 'g'], [7, 24, 'g'], [3, 25, 'g'], [8, 26, 'g'], [8, 25, 'c'],
      [4, 26, 'z'],
      [28, 23, 'W'], [32, 23, 'G'], [28, 26, 'N'], [32, 26, 'B'],
      [29, 23, 'g'], [33, 23, 'g'], [29, 26, 'g'], [32, 25, 'g'], [33, 26, 'c'],
      [28, 25, 'z'],
      [14, 23, 'o'], [21, 23, 'p'], [14, 26, 'C'], [21, 26, 'o'],
      [14, 24, 'l'], [21, 24, 'l'], [14, 22, 'g'], [21, 22, 'g'],
      [7, 9, 's'], [28, 9, 's'], [3, 9, 'l'], [33, 9, 'l'], [3, 19, 'l'], [33, 19, 'l'],
      [4, 9, 'g'], [8, 9, 'g'], [15, 9, 'g'], [20, 9, 'g'], [27, 9, 'g'], [32, 9, 'g'],
      [4, 19, 'g'], [12, 19, 'g'], [16, 19, 'g'], [21, 19, 'g'], [27, 19, 'g'], [32, 19, 'g'],
      [10, 4, 'g'], [10, 12, 'g'], [10, 22, 'g'], [25, 4, 'g'], [25, 12, 'g'], [25, 22, 'g'],
      [11, 5, 'm'], [11, 16, 'm'], [24, 5, 'm'], [24, 16, 'm'],
      [6, 10, 'm'], [29, 10, 'm'], [6, 20, 'm'], [29, 20, 'm']
    ], '钟楼');
    return gridRows(g, '钟楼');
  }
  var CLOCKWORK_ROWS = buildClockworkRows();
  var CLOCKWORK_ZONES = [
    { id: 'lobby', name: '钟楼前厅', style: 'lobby', rects: [[14, 22, 21, 27]] },
    { id: 'basement', name: '西侧齿轮坊', style: 'basement', rects: [[2, 12, 8, 17]], heavy: true },
    { id: 'pharmacy', name: '东侧工坊', style: 'pharmacy', rects: [[27, 12, 33, 17]] },
    { id: 'archive', name: '西北档案廊', style: 'archive', rects: [[2, 2, 8, 7]] },
    { id: 'library', name: '钟摆大厅', style: 'library', rects: [[13, 12, 22, 17]] },
    { id: 'kitchen', name: '东北机芯室', style: 'kitchen', rects: [[27, 2, 33, 7]] },
    { id: 'garden', name: '西南月庭', style: 'garden', rects: [[2, 22, 8, 27]], heavy: true },
    { id: 'ward', name: '东南装配间', style: 'ward', rects: [[27, 22, 33, 27]] },
    { id: 'director', name: '钟楼圣坛', style: 'director', rects: [[14, 2, 21, 7]] },
    { id: 'corridor', name: '四向回廊', style: 'corridor', rects: [[2, 9, 33, 10], [2, 19, 33, 20], [10, 2, 11, 27], [24, 2, 25, 27], [12, 14, 12, 15], [23, 14, 23, 15]] }
  ];
  var CLOCKWORK_GATES = {
    '1': { name: '前厅双扉', q: 2, need: 0, tip: '答对 2 题，左右回廊同时开启' },
    '2': { name: '西南月庭门', q: 2, need: 0 },
    '3': { name: '齿轮坊铁门', q: 3, need: 0 },
    '4': { name: '钟摆大厅门', q: 3, need: 0, tip: '打通南北中轴线的关键大门' },
    '5': { name: '东侧工坊门', q: 3, need: 0 },
    '6': { name: '东南装配门', q: 2, need: 0 },
    '7': { name: '西北档案门', q: 3, need: 0 },
    '8': { name: '钟楼圣坛大门', q: 0, need: 20, boss: true, tip: '集齐 20 颗单词宝石才能打开' },
    '9': { name: '东北机芯门', q: 2, need: 0 }
  };
  var CLOCKWORK_DECALS = [
    { t: 'medallion', x: 17.5, y: 24.5, r: 1.55, seed: 3 },
    { t: 'medallion', x: 17.5, y: 14.5, r: 1.2, seed: 17 },
    { t: 'rug', x0: 14.2, y0: 2.2, x1: 20.8, y1: 6.6, seed: 5 },
    { t: 'stain', x: 4.5, y: 15.5, r: 0.75, seed: 7 },
    { t: 'stain', x: 30.5, y: 15.5, r: 0.75, seed: 9 },
    { t: 'stain', x: 13.5, y: 19.6, r: 0.7, seed: 11 }
  ];
  var CLOCKWORK_PRINTS = (function () {
    var p = [], y;
    p.push([17, 24], [17, 23], [17, 22], [16, 22], [16, 21], [16, 20], [17, 20]);
    for (y = 19; y >= 8; y--) p.push([17, y]);
    return p;
  })();
  var CLOCKWORK_PORTALS = [
    { pairId: 'A', a: [4, 5], b: [31, 24] },
    { pairId: 'B', a: [31, 5], b: [4, 24] }
  ];
  var CLOCKWORK_POWERUPS = [
    { tx: 13, ty: 10, power: 'boots' },
    { tx: 18, ty: 15, power: 'radar' },
    { tx: 18, ty: 20, power: 'shield' },
    { tx: 22, ty: 10, power: 'boots' }
  ];

  var LEVELS = [
    { id: 'asylum', name: '经典疯人院', desc: '原版经典地图，9 大主题房间与迷雾走廊', random: false, badge: '经典' },
    { id: 'manor', name: '迷雾古堡', desc: '月下中庭与不对称双翼，北廊密档与城主大厅分路探索', random: false, badge: '多路' },
    { id: 'clockwork', name: '暗夜钟楼', desc: '四向轮辐、外圈竖井与钟摆大厅，斜向秘道直通对角', random: false, badge: '机关' },
    { id: 'random', name: '怪盗随机迷宫', desc: '按种子动态生成全新房间组合、传送阵与宝藏分布', random: true, badge: '随机' }
  ];

  var THEME = {
    lobby: { name: '门厅', style: 'lobby' },
    pharmacy: { name: '药房', style: 'pharmacy' },
    basement: { name: '储藏室', style: 'basement', heavy: true },
    ward: { name: '病房', style: 'ward' },
    library: { name: '图书室', style: 'library' },
    kitchen: { name: '食堂', style: 'kitchen' },
    garden: { name: '花园', style: 'garden', heavy: true },
    director: { name: '院长室', style: 'director' },
    archive: { name: '档案室', style: 'archive' },
    corridor: { name: '走廊', style: 'corridor' }
  };
  var THEME_PROPS = {
    lobby: ['o', 'o', 'p', 'p'],
    pharmacy: ['k', 'k', 'i', 't'],
    basement: ['x', 'y', 'x', 'y'],
    ward: ['b', 'b', 'w', 'i'],
    library: ['h', 'h', 'h', 'd'],
    kitchen: ['t', 't', 'f', 't'],
    garden: ['T', 'u', 'u', 'q', 'e', 'T'],
    director: ['d', 'o'],
    archive: ['h', 'h', 'd', 'k']
  };
  var THEME_PROPS_BY_LEVEL = {
    asylum: null,
    manor: {
      lobby: ['o', 'o', 'C', 'A'],
      pharmacy: ['U', 'k', 'C', 't'],
      basement: ['x', 'y', 'A', 'C'],
      ward: ['A', 'C', 'o', 'h'],
      library: ['h', 'h', 'h', 'O'],
      kitchen: ['t', 'U', 'f', 'C'],
      garden: ['T', 'u', 'u', 'q', 'e', 'C'],
      director: ['O', 'v'],
      archive: ['h', 'h', 'A', 'C']
    },
    clockwork: {
      lobby: ['o', 'W', 'N', 'C'],
      pharmacy: ['G', 'B', 'W', 'k'],
      basement: ['G', 'x', 'y', 'B'],
      ward: ['W', 'N', 'G', 'B'],
      library: ['N', 'W', 'G', 'h'],
      kitchen: ['B', 't', 'G', 'W'],
      garden: ['T', 'u', 'q', 'N', 'W'],
      director: ['W', 'O'],
      archive: ['G', 'N', 'h', 'k']
    }
  };
  var SIGN_LINES = {
    asylum: [
      '北侧院长室大门需要 {need} 颗单词宝石。药房和档案室里藏着宝箱。',
      '迷雾花园沿小路走。先凑齐宝石，再推开那扇大门。'
    ],
    manor: [
      '月庭喷泉在中庭。传送阵 A 连通西温室与东花园，传送阵 B 连通西厢藏书与东药剂室。',
      '城主大厅在东北，需要 {need} 颗宝石。档案室和地窖不用穿过城主大门。'
    ],
    clockwork: [
      '四条轮辐加外圈检修廊。传送阵斜向连接西北—东南与东北—西南。',
      '钟楼圣坛需要 {need} 颗单词宝石。先拿靴子和雷达，再踏传送阵。'
    ],
    random: [
      '门厅和院长室的柱位随种子变化。选离两扇门都近的那条竖廊。',
      '走廊地面散着宝石。先找靴子和雷达，再进传送阵。大门需要 {need} 颗宝石。'
    ]
  };
  /* 与经典疯人院相同的三列房间，保证等距视角、迷雾和 minimap 构图一致 */
  var COLS = [
    { x0: 3, x1: 10 },
    { x0: 15, x1: 22 },
    { x0: 27, x1: 33 }
  ];
  var BANDS = [
    { y0: 2, y1: 7 },
    { y0: 12, y1: 17 },
    { y0: 22, y1: 27 }
  ];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hashSeed(str) {
    var h = 2166136261 >>> 0, i;
    for (i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }
  function randInt(rng, n) { return (rng() * n) | 0; }
  function shuffle(rng, arr) {
    var i, j, tmp;
    for (i = arr.length - 1; i > 0; i--) {
      j = randInt(rng, i + 1);
      tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }
  function midX(room) { return (room.x0 + room.x1) / 2 | 0; }

  function resolveMutator(opts) {
    var id = typeof opts === 'string' ? opts : (opts && opts.mutator);
    if (!id) return 'standard';
    var i;
    for (i = 0; i < MUTATORS.length; i++) if (MUTATORS[i].id === id) return MUTATORS[i].id;
    return 'standard';
  }

  function cloneZones(zones) {
    var out = [], i, z;
    for (i = 0; i < zones.length; i++) {
      z = zones[i];
      out.push({ id: z.id, name: z.name, style: z.style, rects: z.rects, heavy: !!z.heavy, index: i });
    }
    return out;
  }

  function cloneGateCfg(gateCfg) {
    var out = {}, id, c;
    for (id in gateCfg) {
      c = gateCfg[id];
      out[id] = { name: c.name, q: c.q, need: c.need };
      if (c.boss) out[id].boss = true;
      if (c.tip) out[id].tip = c.tip;
    }
    return out;
  }

  function computeReach(start, solid, tiles, w, h) {
    var reach = new Uint8Array(w * h);
    if (!start) return reach;
    var sx = Math.floor(start.x), sy = Math.floor(start.y);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return reach;
    var sidx = sy * w + sx;
    if (solid[sidx] || tiles[sidx] === 0 || tiles[sidx] === 2) return reach;
    var q = [sidx], qi = 0, nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    reach[sidx] = 1;
    while (qi < q.length) {
      var c = q[qi++], cx = c % w, cy = (c / w) | 0, k;
      for (k = 0; k < 4; k++) {
        var nx = cx + nb[k][0], ny = cy + nb[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var ni = ny * w + nx;
        if (reach[ni] || solid[ni] || tiles[ni] === 0 || tiles[ni] === 2) continue;
        reach[ni] = 1;
        q.push(ni);
      }
    }
    return reach;
  }

  function computeSpawns(start, solid, tiles, w, h, ents) {
    var busy = new Uint8Array(w * h), i, e;
    for (i = 0; i < ents.length; i++) {
      e = ents[i];
      busy[e.ty * w + e.tx] = 1;
    }
    function freeTile(x, y) {
      if (x < 0 || y < 0 || x >= w || y >= h) return false;
      var idx = y * w + x;
      if (busy[idx] || solid[idx]) return false;
      if (tiles[idx] === 0 || tiles[idx] === 2) return false;
      return true;
    }
    var sx = Math.floor(start.x), sy = Math.floor(start.y);
    var spawns = [{ x: start.x, y: start.y }];
    var seen = {};
    seen[sx + ',' + sy] = 1;
    /* 等距视角下优先沿横向展开 (1,-1)/(-1,1)，避免队友上下叠挡 */
    var pref = [[1, -1], [-1, 1], [1, 0], [-1, 0], [0, 1], [0, -1], [2, -2], [-2, 2], [2, -1], [-2, 1], [1, -2], [-1, 2], [1, 1], [-1, -1]];
    var pi, r, dy, dx, x, y;
    for (pi = 0; pi < pref.length && spawns.length < 4; pi++) {
      x = sx + pref[pi][0]; y = sy + pref[pi][1];
      if (!freeTile(x, y) || seen[x + ',' + y]) continue;
      seen[x + ',' + y] = 1;
      spawns.push({ x: x + 0.5, y: y + 0.5 });
    }
    for (r = 1; r <= 2 && spawns.length < 4; r++) {
      for (dy = -r; dy <= r && spawns.length < 4; dy++) {
        for (dx = -r; dx <= r && spawns.length < 4; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          x = sx + dx; y = sy + dy;
          if (!freeTile(x, y) || seen[x + ',' + y]) continue;
          seen[x + ',' + y] = 1;
          spawns.push({ x: x + 0.5, y: y + 0.5 });
        }
      }
    }
    var offs = [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25], [0.2, 0.2], [-0.2, 0.2]];
    var fi = 0;
    while (spawns.length < 4 && fi < offs.length) {
      spawns.push({ x: start.x + offs[fi][0], y: start.y + offs[fi][1] });
      fi++;
    }
    return spawns;
  }

  /* 计算所有小兵的安全巡逻路线：2..4 个沿直线连续的可行走非实心格，不穿墙/家具/门/传送阵/出生点 */
  function computePatrols(tiles, solid, ents, start, spawns, w, h, mutator) {
    var reach = computeReach(start, solid, tiles, w, h);
    var forbidden = new Uint8Array(w * h);
    var softBusy = new Uint8Array(w * h);
    var i, e, idx;
    if (start) forbidden[Math.floor(start.y) * w + Math.floor(start.x)] = 1;
    for (i = 0; i < spawns.length; i++) {
      var spx = Math.floor(spawns[i].x), spy = Math.floor(spawns[i].y);
      if (spx >= 0 && spy >= 0 && spx < w && spy < h) forbidden[spy * w + spx] = 1;
    }
    for (i = 0; i < ents.length; i++) {
      e = ents[i];
      idx = e.ty * w + e.tx;
      if (e.type === 'gate' || e.type === 'exit' || e.type === 'portal' || e.solid) {
        forbidden[idx] = 1;
      } else if (e.type === 'gem' || e.type === 'powerup' || e.type === 'minion') {
        softBusy[idx] = 1;
      }
    }

    function canPatrolTile(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return false;
      var k = ty * w + tx;
      if (solid[k] || forbidden[k] || !reach[k]) return false;
      if (tiles[k] === 0 || tiles[k] === 2) return false;
      return true;
    }

    var usedPatrol = new Uint8Array(w * h);
    var speed = mutator === 'stealth' ? 1.25 : 0.95;

    for (i = 0; i < ents.length; i++) {
      e = ents[i];
      if (e.type !== 'minion') continue;
      e.patrolSpeed = speed;
      var mx = e.tx, my = e.ty;
      var west = 0, east = 0, north = 0, south = 0, step;
      for (step = 1; step <= 3 && canPatrolTile(mx - step, my); step++) west = step;
      for (step = 1; step <= 3 && canPatrolTile(mx + step, my); step++) east = step;
      for (step = 1; step <= 3 && canPatrolTile(mx, my - step); step++) north = step;
      for (step = 1; step <= 3 && canPatrolTile(mx, my + step); step++) south = step;

      var best = null, bestScore = -1e9;
      function evaluateSegment(pts) {
        var len = pts.length;
        if (len < 2 || len > 4) return;
        var score = len * 20;
        var startsAtSelf = (pts[0][0] === mx && pts[0][1] === my);
        var endsAtSelf = (pts[len - 1][0] === mx && pts[len - 1][1] === my);
        if (startsAtSelf || endsAtSelf) score += 14;
        var j, tx, ty, k;
        for (j = 0; j < len; j++) {
          tx = pts[j][0]; ty = pts[j][1]; k = ty * w + tx;
          if (tx === mx && ty === my) continue;
          if (softBusy[k]) score -= 8;
          if (usedPatrol[k]) score -= 10;
        }
        if (score > bestScore) {
          bestScore = score;
          best = endsAtSelf && !startsAtSelf ? pts.slice().reverse() : pts;
        }
      }

      var x0, x1, y0, y1, pts, x, y;
      for (x0 = mx - west; x0 <= mx; x0++) {
        for (x1 = mx; x1 <= mx + east; x1++) {
          if (x1 - x0 + 1 < 2 || x1 - x0 + 1 > 4) continue;
          pts = [];
          for (x = x0; x <= x1; x++) pts.push([x, my]);
          evaluateSegment(pts);
        }
      }
      for (y0 = my - north; y0 <= my; y0++) {
        for (y1 = my; y1 <= my + south; y1++) {
          if (y1 - y0 + 1 < 2 || y1 - y0 + 1 > 4) continue;
          pts = [];
          for (y = y0; y <= y1; y++) pts.push([mx, y]);
          evaluateSegment(pts);
        }
      }

      if (best) {
        e.patrol = [];
        for (var bi = 0; bi < best.length; bi++) {
          e.patrol.push({ x: best[bi][0] + 0.5, y: best[bi][1] + 0.5 });
          usedPatrol[best[bi][1] * w + best[bi][0]] = 1;
        }
      } else {
        e.patrol = [{ x: e.x, y: e.y }];
      }
    }
  }

  /* 从出生点做 BFS：门必须踩得到，宝物挨着可走格，传送阵成对双向，道具可达，小兵巡逻无阻挡，四人出生点都在地上 */
  function validateParsed(map) {
    if (!map || map.w !== 36 || map.h !== 30 || !map.start || !map.spawns || map.spawns.length !== 4) return false;
    var w = map.w, h = map.h;
    var sx = Math.floor(map.start.x), sy = Math.floor(map.start.y);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;
    var sidx = sy * w + sx;
    if (map.solid[sidx] || map.tiles[sidx] === 0 || map.tiles[sidx] === 2) return false;
    var reach = computeReach(map.start, map.solid, map.tiles, w, h);
    var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    function near(tx, ty) {
      var i = ty * w + tx;
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return false;
      if (reach[i]) return true;
      for (var k = 0; k < 4; k++) {
        var nx = tx + nb[k][0], ny = ty + nb[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (reach[ny * w + nx]) return true;
      }
      return false;
    }
    var id, gems = 0, i, e;
    var gateOrExit = new Uint8Array(w * h);
    var entPos = new Uint8Array(w * h);
    for (id in map.gates) {
      var g = map.gates[id];
      if (!g || !g.tiles || !g.tiles.length || !g.cfg) return false;
      for (i = 0; i < g.tiles.length; i++) {
        var gidx = g.tiles[i].ty * w + g.tiles[i].tx;
        if (!reach[gidx]) return false;
        gateOrExit[gidx] = 1;
        var dir = g.tiles[i].dir;
        if (dir !== 'x' && dir !== 'y') return false;
      }
    }
    if (!map.gates['8'] || !map.gates['8'].cfg || !map.gates['8'].cfg.boss) return false;
    if (map.bossNeed !== map.gates['8'].cfg.need) return false;

    var portalPairs = {};
    for (i = 0; i < map.ents.length; i++) {
      e = map.ents[i];
      var eidx = e.ty * w + e.tx;
      if (e.tx < 0 || e.ty < 0 || e.tx >= w || e.ty >= h) return false;
      if (entPos[eidx]) return false;
      entPos[eidx] = 1;
      if (e.type === 'exit') gateOrExit[eidx] = 1;
      if (e.type === 'gem') gems++;
      else if (e.type === 'chest') gems += 2;
      if (e.type === 'gem' || e.type === 'chest' || e.type === 'minion' || e.type === 'patient' || e.type === 'boss' || e.type === 'exit') {
        if (!near(e.tx, e.ty)) return false;
      }
      if (e.type === 'portal') {
        if (e.solid || map.solid[eidx] || !reach[eidx]) return false;
        if (e.pairId !== 'A' && e.pairId !== 'B') return false;
        if (!portalPairs[e.pairId]) portalPairs[e.pairId] = [];
        portalPairs[e.pairId].push(e);
      }
      if (e.type === 'powerup') {
        if (e.solid || map.solid[eidx] || !reach[eidx]) return false;
        if (POWER_TYPES.indexOf(e.power) < 0) return false;
        if (e.id !== 'powerup_' + e.tx + '_' + e.ty) return false;
      }
    }

    for (var pid in portalPairs) {
      var pair = portalPairs[pid];
      if (pair.length !== 2) return false;
      if (pair[0].targetX !== pair[1].x || pair[0].targetY !== pair[1].y) return false;
      if (pair[1].targetX !== pair[0].x || pair[1].targetY !== pair[0].y) return false;
    }

    for (i = 0; i < map.ents.length; i++) {
      e = map.ents[i];
      if (e.type !== 'minion') continue;
      if (!Array.isArray(e.patrol) || e.patrol.length < 2 || e.patrol.length > 4) return false;
      if (typeof e.patrolSpeed !== 'number' || e.patrolSpeed <= 0) return false;
      var sameX = true, sameY = true;
      var wx0 = Math.floor(e.patrol[0].x), wy0 = Math.floor(e.patrol[0].y);
      for (var pi = 0; pi < e.patrol.length; pi++) {
        var wx = Math.floor(e.patrol[pi].x), wy = Math.floor(e.patrol[pi].y);
        if (wx < 0 || wy < 0 || wx >= w || wy >= h) return false;
        var widx = wy * w + wx;
        if (map.solid[widx] || map.tiles[widx] === 0 || map.tiles[widx] === 2 || !reach[widx] || gateOrExit[widx]) return false;
        if (wx !== wx0) sameX = false;
        if (wy !== wy0) sameY = false;
        if (pi > 0) {
          var px = Math.floor(e.patrol[pi - 1].x), py = Math.floor(e.patrol[pi - 1].y);
          if (Math.abs(wx - px) + Math.abs(wy - py) !== 1) return false;
        }
      }
      if (!sameX && !sameY) return false;
    }

    if (gems < map.bossNeed + 6) return false;
    var seen = {};
    for (i = 0; i < map.spawns.length; i++) {
      var spx = Math.floor(map.spawns[i].x), spy = Math.floor(map.spawns[i].y);
      if (!near(spx, spy) && !(spx === sx && spy === sy)) return false;
      var spi = spy * w + spx;
      if (spx < 0 || spy < 0 || spx >= w || spy >= h) return false;
      if (map.solid[spi] || map.tiles[spi] === 0 || map.tiles[spi] === 2) return false;
      if (seen[spx + ',' + spy]) return false;
      seen[spx + ',' + spy] = 1;
    }
    var blocked = new Uint8Array(w * h);
    var g8 = map.gates['8'];
    for (i = 0; i < g8.tiles.length; i++) blocked[g8.tiles[i].ty * w + g8.tiles[i].tx] = 1;
    var pre = new Uint8Array(w * h);
    var pq = [sidx], pqi = 0;
    pre[sidx] = 1;
    while (pqi < pq.length) {
      var pc = pq[pqi++], pcx = pc % w, pcy = (pc / w) | 0, pk;
      for (pk = 0; pk < 4; pk++) {
        var pnx = pcx + nb[pk][0], pny = pcy + nb[pk][1];
        if (pnx < 0 || pny < 0 || pnx >= w || pny >= h) continue;
        var pni = pny * w + pnx;
        if (pre[pni] || blocked[pni] || map.solid[pni] || map.tiles[pni] === 0 || map.tiles[pni] === 2) continue;
        pre[pni] = 1;
        pq.push(pni);
      }
    }
    var preGems = 0;
    for (i = 0; i < map.ents.length; i++) {
      e = map.ents[i];
      var gi = e.ty * w + e.tx;
      if (e.type === 'gem') {
        if (pre[gi]) preGems++;
      } else if (e.type === 'chest') {
        var chestOk = !!pre[gi];
        for (var ck = 0; ck < 4 && !chestOk; ck++) {
          var cx2 = e.tx + nb[ck][0], cy2 = e.ty + nb[ck][1];
          if (cx2 >= 0 && cy2 >= 0 && cx2 < w && cy2 < h && pre[cy2 * w + cx2]) chestOk = true;
        }
        if (chestOk) preGems += 2;
      }
    }
    if (preGems < map.bossNeed) return false;
    return true;
  }

  function applyMutatorAdditions(map, mutator, rng) {
    if (mutator === 'standard') return;
    var w = map.w, h = map.h, tiles = map.tiles, solid = map.solid, ents = map.ents;
    var zones = map.zones, zoneOf = map.zoneOf;
    var reach = computeReach(map.start, solid, tiles, w, h);
    var busy = new Uint8Array(w * h);
    var nearDoor = new Uint8Array(w * h);
    var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    var i, e, k, dy, dx;

    for (i = 0; i < ents.length; i++) {
      e = ents[i];
      busy[e.ty * w + e.tx] = 1;
      if (e.type === 'gate' || e.type === 'exit' || e.type === 'boss') {
        for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
          var nx = e.tx + dx, ny = e.ty + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) nearDoor[ny * w + nx] = 1;
        }
      }
    }
    var sx = Math.floor(map.start.x), sy = Math.floor(map.start.y);
    for (dy = -2; dy <= 2; dy++) for (dx = -2; dx <= 2; dx++) {
      var rx = sx + dx, ry = sy + dy;
      if (rx >= 0 && ry >= 0 && rx < w && ry < h) nearDoor[ry * w + rx] = 1;
    }
    for (i = 0; i < map.spawns.length; i++) {
      busy[Math.floor(map.spawns[i].y) * w + Math.floor(map.spawns[i].x)] = 1;
    }

    function zoneStyle(idx) {
      var z = zoneOf[idx];
      return z >= 0 && zones[z] ? zones[z].style : 'corridor';
    }
    function openCandidates(filterFn) {
      var list = [], y, x, idx;
      for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
        idx = y * w + x;
        if (busy[idx] || solid[idx] || !reach[idx]) continue;
        if (tiles[idx] === 0 || tiles[idx] === 2) continue;
        if (filterFn && !filterFn(x, y, idx)) continue;
        list.push([x, y]);
      }
      return shuffle(rng, list);
    }

    if (mutator === 'treasure') {
      /* 额外放置 3 个宝箱（放在非走廊、非门前、不阻塞连通性且不破坏巡逻的安全房间格） */
      var chestPool = openCandidates(function (x, y, idx) {
        if (nearDoor[idx]) return false;
        var st = zoneStyle(idx);
        return st !== 'corridor' && st !== 'lobby' && st !== 'director';
      });
      var addedChests = 0;
      for (i = 0; i < chestPool.length && addedChests < 3; i++) {
        var cx = chestPool[i][0], cy = chestPool[i][1], cidx = cy * w + cx;
        solid[cidx] = 1;
        var testReach = computeReach(map.start, solid, tiles, w, h);
        var ok = true, j, te;
        for (j = 0; j < ents.length && ok; j++) {
          te = ents[j];
          var tidx = te.ty * w + te.tx;
          if (te.type === 'gate' || te.type === 'portal' || te.type === 'powerup' || te.type === 'gem' || te.type === 'minion') {
            if (!testReach[tidx]) ok = false;
          } else if (te.type === 'chest' || te.type === 'patient' || te.type === 'boss' || te.type === 'exit') {
            var adj = false;
            for (k = 0; k < 4; k++) {
              var ax = te.tx + nb[k][0], ay = te.ty + nb[k][1];
              if (ax >= 0 && ay >= 0 && ax < w && ay < h && testReach[ay * w + ax]) adj = true;
            }
            if (!adj) ok = false;
          }
        }
        /* 确保现有小兵在放置宝箱后依然各有至少 1 个非门/非实心可达邻格可以巡逻 */
        for (j = 0; j < ents.length && ok; j++) {
          te = ents[j];
          if (te.type !== 'minion') continue;
          var hasStep = false;
          for (k = 0; k < 4; k++) {
            var mx = te.tx + nb[k][0], my = te.ty + nb[k][1];
            if (mx < 0 || my < 0 || mx >= w || my >= h) continue;
            var mi = my * w + mx;
            if (!solid[mi] && testReach[mi] && tiles[mi] !== 0 && tiles[mi] !== 2) hasStep = true;
          }
          if (!hasStep) ok = false;
        }
        if (ok) {
          busy[cidx] = 1;
          reach = testReach;
          ents.push({
            tx: cx, ty: cy, x: cx + 0.5, y: cy + 0.5,
            type: 'chest', solid: true, id: 'chest_' + cx + '_' + cy
          });
          addedChests++;
        } else {
          solid[cidx] = 0;
        }
      }

      /* 额外放置 3 个道具（shield / radar / boots 各 1） */
      var pPool = openCandidates(function (x, y, idx) {
        if (nearDoor[idx]) return false;
        return zoneStyle(idx) !== 'director';
      });
      var powers = shuffle(rng, POWER_TYPES.slice());
      for (i = 0; i < powers.length && pPool.length; i++) {
        var pp = pPool.pop();
        busy[pp[1] * w + pp[0]] = 1;
        ents.push({
          tx: pp[0], ty: pp[1], x: pp[0] + 0.5, y: pp[1] + 0.5,
          type: 'powerup', power: powers[i], solid: false,
          id: 'powerup_' + pp[0] + '_' + pp[1]
        });
      }
      var goldLeft = 2, gi2;
      for (gi2 = ents.length - 1; gi2 >= 0 && goldLeft > 0; gi2--) {
        if (ents[gi2].type === 'chest' && !ents[gi2].golden) {
          ents[gi2].golden = true;
          goldLeft--;
        }
      }
    } else if (mutator === 'stealth') {
      /* 额外放置 2 个巡逻小兵（必须具备至少 2 格连续无遮挡直线） */
      var gateMask = new Uint8Array(w * h);
      for (i = 0; i < ents.length; i++) {
        if (ents[i].type === 'gate' || ents[i].type === 'exit' || ents[i].type === 'portal') {
          gateMask[ents[i].ty * w + ents[i].tx] = 1;
        }
      }
      function clearLineLen(x, y) {
        function okTile(tx, ty) {
          if (tx < 0 || ty < 0 || tx >= w || ty >= h) return false;
          var ti = ty * w + tx;
          return !solid[ti] && !gateMask[ti] && !nearDoor[ti] && reach[ti] && tiles[ti] !== 0 && tiles[ti] !== 2;
        }
        var hl = 1, vl = 1, s;
        for (s = 1; s <= 2 && okTile(x - s, y); s++) hl++;
        for (s = 1; s <= 2 && okTile(x + s, y); s++) hl++;
        for (s = 1; s <= 2 && okTile(x, y - s); s++) vl++;
        for (s = 1; s <= 2 && okTile(x, y + s); s++) vl++;
        return Math.max(hl, vl);
      }
      var mPool = openCandidates(function (x, y, idx) {
        if (nearDoor[idx]) return false;
        var st = zoneStyle(idx);
        if (st === 'lobby' || st === 'director') return false;
        return clearLineLen(x, y) >= 3;
      });
      var addedMinions = 0;
      for (i = 0; i < mPool.length && addedMinions < 2; i++) {
        var mp = mPool[i];
        /* 避免和刚加的小兵紧挨着 */
        var tooClose = false;
        for (var j2 = 0; j2 < ents.length; j2++) {
          if (ents[j2].type === 'minion' && Math.abs(ents[j2].tx - mp[0]) + Math.abs(ents[j2].ty - mp[1]) <= 3) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        busy[mp[1] * w + mp[0]] = 1;
        ents.push({
          tx: mp[0], ty: mp[1], x: mp[0] + 0.5, y: mp[1] + 0.5,
          type: 'minion', solid: false, id: 'minion_' + mp[0] + '_' + mp[1]
        });
        addedMinions++;
      }
    } else if (mutator === 'blitz') {
      /* 极速夺宝额外给 1 双加速靴，方便起跑冲刺 */
      var bPool = openCandidates(function (x, y, idx) {
        if (nearDoor[idx]) return false;
        return zoneStyle(idx) === 'corridor';
      });
      if (bPool.length) {
        var bp = bPool.pop();
        busy[bp[1] * w + bp[0]] = 1;
        ents.push({
          tx: bp[0], ty: bp[1], x: bp[0] + 0.5, y: bp[1] + 0.5,
          type: 'powerup', power: 'boots', solid: false,
          id: 'powerup_' + bp[0] + '_' + bp[1]
        });
      }
    }
  }

  function parseLayout(rows, zones, gateCfg, baseDecals, prints, meta, overlays) {
    var mutator = (meta && meta.mutator) || 'standard';
    var useZones = mutator === 'stealth' ? cloneZones(zones) : zones;
    var useGateCfg = mutator === 'blitz' ? cloneGateCfg(gateCfg) : gateCfg;

    if (mutator === 'stealth') {
      for (var zi0 = 0; zi0 < useZones.length; zi0++) {
        if (useZones[zi0].style !== 'lobby') useZones[zi0].heavy = true;
      }
    }
    if (mutator === 'blitz' && useGateCfg['8']) {
      var lowered = Math.max(12, Math.round((useGateCfg['8'].need || 20) * 0.7));
      useGateCfg['8'].need = lowered;
      useGateCfg['8'].tip = '集齐 ' + lowered + ' 颗单词宝石才能打开';
    }

    var h = rows.length, w = rows[0].length;
    var tiles = new Uint8Array(w * h);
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
      if (rows[y].length !== w) throw new Error('地图第 ' + y + ' 行长度是 ' + rows[y].length + '，应为 ' + w);
      for (x = 0; x < w; x++) {
        ch = rows[y].charAt(x);
        idx = y * w + x;
        if (ch === ' ') { tiles[idx] = 0; solid[idx] = 1; continue; }
        if (ch === '#') { tiles[idx] = 2; solid[idx] = 1; continue; }
        tiles[idx] = ch === '~' ? 3 : (ch === ',' ? 4 : 1);
        var ent = { tx: x, ty: y, x: x + 0.5, y: y + 0.5 };
        if (ch === '.') continue;
        if (ch === '~' || ch === ',') continue;
        if (ch === 'P') { start = { x: x + 0.5, y: y + 0.5 }; continue; }
        if (ch >= '1' && ch <= '9') {
          ent.type = 'gate';
          ent.id = ch;
          if (!gates[ch]) gates[ch] = { id: ch, tiles: [], open: false, cfg: useGateCfg[ch] };
          gates[ch].tiles.push(ent);
          ents.push(ent);
          continue;
        }
        if (ch === 'E') { ent.type = 'exit'; ent.open = false; ents.push(ent); continue; }
        if (ch === 'g') ent.type = 'gem';
        else if (ch === 'c') ent.type = 'chest';
        else if (ch === 'm') ent.type = 'minion';
        else if (ch === 'K') ent.type = 'boss';
        else if (ch === 'z') ent.type = 'patient';
        else if (ch === 's') ent.type = 'sign';
        else if (ch === 'l') ent.type = 'lamp';
        else if (PROPS[ch]) ent.type = 'prop:' + PROPS[ch];
        else throw new Error('地图里有未知符号 "' + ch + '" (' + x + ',' + y + ')');
        /* 小兵需要沿巡逻路线移动，不写入静态 solid（游戏内由动态碰撞处理） */
        ent.solid = ent.type !== 'gem' && ent.type !== 'minion';
        if (ent.solid) solid[idx] = 1;
        ents.push(ent);
      }
    }

    useZones.forEach(function (z, zi) {
      z.index = zi;
      z.rects.forEach(function (r) {
        for (var ty = r[1]; ty <= r[3]; ty++) for (var tx = r[0]; tx <= r[2]; tx++) {
          idx = ty * w + tx;
          if (tiles[idx] !== 0 && tiles[idx] !== 2 && zoneOf[idx] < 0) zoneOf[idx] = zi;
        }
      });
    });
    var corridorIndex = useZones.length - 1;
    for (i = 0; i < ents.length; i++) {
      var ge = ents[i];
      idx = ge.ty * w + ge.tx;
      if ((ge.type === 'gate' || ge.type === 'exit') && zoneOf[idx] < 0) zoneOf[idx] = corridorIndex;
    }

    function zoneStyleAt(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return null;
      var z = zoneOf[ty * w + tx];
      return z >= 0 ? useZones[z].style : null;
    }
    var NB = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      idx = y * w + x;
      if (tiles[idx] === 2) {
        var st = null;
        for (var k = 0; k < NB.length && !st; k++) st = zoneStyleAt(x + NB[k][0], y + NB[k][1]);
        wallStyle[idx] = st || 'corridor';
      } else if (tiles[idx] !== 0) {
        floorStyle[idx] = zoneOf[idx] >= 0 ? useZones[zoneOf[idx]].style : 'corridor';
      }
    }

    Object.keys(gates).forEach(function (gid) {
      var g = gates[gid];
      g.tiles.forEach(function (t) {
        var a = t.tx > 0 && tiles[t.ty * w + t.tx - 1] === 2;
        var b = t.tx < w - 1 && tiles[t.ty * w + t.tx + 1] === 2;
        t.dir = (a && b) ? 'x' : 'y';
        t.gate = g;
      });
      g.x = g.tiles[0].x; g.y = g.tiles[0].y;
    });

    /* 注入关卡配置的成对传送阵与道具（严格非实心，避免重叠） */
    var occupied = new Uint8Array(w * h);
    for (i = 0; i < ents.length; i++) occupied[ents[i].ty * w + ents[i].tx] = 1;
    if (start) occupied[Math.floor(start.y) * w + Math.floor(start.x)] = 1;

    if (overlays && overlays.portals) {
      for (i = 0; i < overlays.portals.length; i++) {
        var pr = overlays.portals[i];
        var ax = pr.a[0], ay = pr.a[1], bx = pr.b[0], by = pr.b[1];
        var ai = ay * w + ax, bi2 = by * w + bx;
        if (occupied[ai] || occupied[bi2] || solid[ai] || solid[bi2]) continue;
        if (tiles[ai] === 0 || tiles[ai] === 2 || tiles[bi2] === 0 || tiles[bi2] === 2) continue;
        occupied[ai] = 1; occupied[bi2] = 1;
        ents.push({
          tx: ax, ty: ay, x: ax + 0.5, y: ay + 0.5,
          type: 'portal', solid: false, pairId: pr.pairId,
          targetX: bx + 0.5, targetY: by + 0.5
        });
        ents.push({
          tx: bx, ty: by, x: bx + 0.5, y: by + 0.5,
          type: 'portal', solid: false, pairId: pr.pairId,
          targetX: ax + 0.5, targetY: ay + 0.5
        });
      }
    }
    if (overlays && overlays.powerups) {
      for (i = 0; i < overlays.powerups.length; i++) {
        var pw = overlays.powerups[i];
        var pwi = pw.ty * w + pw.tx;
        if (occupied[pwi] || solid[pwi] || tiles[pwi] === 0 || tiles[pwi] === 2) continue;
        occupied[pwi] = 1;
        ents.push({
          tx: pw.tx, ty: pw.ty, x: pw.tx + 0.5, y: pw.ty + 0.5,
          type: 'powerup', power: pw.power, solid: false
        });
      }
    }

    var decals = baseDecals.slice();
    prints.forEach(function (p, n) {
      var nxt = n + 1 < prints.length ? prints[n + 1] : (n > 0 ? prints[n - 1] : null);
      var x1t = nxt ? nxt[0] : p[0] + 1;
      var y1t = nxt ? nxt[1] : p[1];
      if (x1t === p[0] && y1t === p[1]) x1t = p[0] + 1;
      var alongX = Math.abs(x1t - p[0]) >= Math.abs(y1t - p[1]);
      var bx0 = Math.min(p[0], x1t), by0 = Math.min(p[1], y1t);
      decals.push({
        t: 'prints', x: p[0] + 0.5, y: p[1] + 0.5, x1: x1t + 0.5, y1: y1t + 0.5, n: 2,
        dx: alongX ? 1 : 0, dy: alongX ? 0 : 1, seed: 20 + n,
        bx0: bx0, by0: by0, bx1: Math.max(p[0], x1t) + 1, by1: Math.max(p[1], y1t) + 1
      });
    });
    decals.forEach(function (d) {
      if (d.bx0 == null) {
        if (d.t === 'rug') { d.bx0 = d.x0; d.by0 = d.y0; d.bx1 = d.x1; d.by1 = d.y1; }
        else { d.bx0 = d.x - (d.r || 0.5); d.by0 = d.y - (d.r || 0.5); d.bx1 = d.x + (d.r || 0.5); d.by1 = d.y + (d.r || 0.5); }
      }
    });
    ents.forEach(function (en, n) {
      en.id = en.type + '_' + en.tx + '_' + en.ty;
      if (en.type === 'gate') {
        decals.push({ t: 'mat', x: en.tx, y: en.ty, seed: 60 + n, bx0: en.tx, by0: en.ty, bx1: en.tx + 1, by1: en.ty + 1 });
      }
    });

    var bossNeed = gates['8'] && gates['8'].cfg ? gates['8'].cfg.need : 0;
    var map = {
      w: w, h: h, tiles: tiles, zoneOf: zoneOf, zones: useZones,
      floorStyle: floorStyle, wallStyle: wallStyle, solid: solid,
      ents: ents, gates: gates, start: start, decals: decals,
      levelId: meta.levelId, levelName: meta.levelName, seed: meta.seed,
      mutator: mutator,
      bossNeed: bossNeed,
      spawns: computeSpawns(start, solid, tiles, w, h, ents)
    };

    if (mutator !== 'standard') {
      var mutSeed = hashSeed(meta.levelId + '|' + meta.seed + '|' + mutator);
      applyMutatorAdditions(map, mutator, mulberry32(mutSeed));
      map.spawns = computeSpawns(start, solid, tiles, w, h, ents);
    }

    computePatrols(tiles, solid, ents, start, map.spawns, w, h, mutator);
    map.levelTheme = meta.levelTheme || (meta.levelId === 'random' ? 'asylum' : meta.levelId);
    map.mutatorMeta = {
      id: mutator,
      speedScale: mutator === 'blitz' ? 1.12 : 1,
      cdScale: mutator === 'blitz' ? 0.8 : 1,
      ambushBonusGems: mutator === 'stealth' ? 1 : 0,
      goldenChests: mutator === 'treasure' ? 2 : 0
    };
    if (meta.layoutArchetype != null) map.layoutArchetype = meta.layoutArchetype;
    var signLines = SIGN_LINES[map.levelId] || SIGN_LINES.asylum;
    var signN = 0, si2;
    for (si2 = 0; si2 < map.ents.length; si2++) {
      if (map.ents[si2].type !== 'sign') continue;
      map.ents[si2].text = signLines[signN % signLines.length].replace(/\{need\}/g, String(map.bossNeed));
      signN++;
    }
    return map;
  }

  function generateRandom(seed) {
    var rng = mulberry32(seed);
    var archetype = randInt(rng, 3);
    var levelTheme = ['asylum', 'manor', 'clockwork'][randInt(rng, 3)];
    var lobbyCol = randInt(rng, 3);
    var directorCol = randInt(rng, 3);
    var themePool = ['pharmacy', 'basement', 'ward', 'library', 'kitchen', 'garden', 'archive'];
    if (archetype === 2) themePool = themePool.filter(function (t) { return t !== 'garden'; });
    var themes = shuffle(rng, themePool);
    var bossNeed = 18 + randInt(rng, 3);
    var gatePool = shuffle(rng, ['2', '3', '4', '5', '6', '7', '9']);
    var g = [], reserved = [], highway = [], y, x;
    for (y = 0; y < 30; y++) {
      g[y] = []; reserved[y] = []; highway[y] = [];
      for (x = 0; x < 36; x++) { g[y][x] = ' '; reserved[y][x] = 0; highway[y][x] = 0; }
    }
    for (y = 1; y <= 29; y++) for (x = 2; x <= 34; x++) g[y][x] = '#';
    function carve(x0, y0, x1, y1) {
      var yy, xx;
      for (yy = y0; yy <= y1; yy++) for (xx = x0; xx <= x1; xx++) g[yy][xx] = '.';
    }
    function markHighway(x0, y0, x1, y1) {
      var yy, xx;
      for (yy = y0; yy <= y1; yy++) for (xx = x0; xx <= x1; xx++) {
        g[yy][xx] = '.';
        highway[yy][xx] = 1;
        reserved[yy][xx] = 1;
      }
    }
    carve(3, 9, 33, 10);
    carve(3, 19, 33, 20);
    if (archetype !== 2) {
      carve(12, 9, 13, 20);
      carve(24, 9, 25, 20);
    }
    markHighway(3, 10, 33, 10);
    markHighway(3, 20, 33, 20);
    if (archetype !== 2) {
      markHighway(13, 9, 13, 20);
      markHighway(25, 9, 25, 20);
    }

    var rooms = [], bi, ci, ti = 0, gi = 0;
    for (bi = 0; bi < 3; bi++) for (ci = 0; ci < 3; ci++) {
      var room = { band: bi, col: ci, x0: COLS[ci].x0, x1: COLS[ci].x1, y0: BANDS[bi].y0, y1: BANDS[bi].y1 };
      carve(room.x0, room.y0, room.x1, room.y1);
      if (bi === 2 && ci === lobbyCol) room.theme = 'lobby';
      else if (bi === 0 && ci === directorCol) room.theme = 'director';
      else if (archetype === 2 && bi === 1 && ci === 1) room.theme = 'garden';
      else room.theme = themes[ti++];
      room.gate = room.theme === 'lobby' ? '1' : (room.theme === 'director' ? '8' : gatePool[gi++]);
      rooms.push(room);
    }

    function wallY(room, face) {
      if (face === 'south') return room.band === 0 ? 8 : 18;
      return room.band === 1 ? 11 : 21;
    }
    function pickDoor(room) {
      var face, dx, dy;
      if (archetype === 2 && room.band === 1 && room.col === 1) return { x: 18, y: 11, face: 'north' };
      if (room.theme === 'director') face = 'south';
      else if (room.theme === 'lobby' || room.band === 2) face = 'north';
      else if (room.band === 0) face = 'south';
      else {
        var faces = ['north', 'south'];
        var lockNS = archetype === 2 || (archetype === 1 && room.col === 1);
        if (!lockNS) {
          if (room.col === 0) faces.push('east');
          else if (room.col === 2) faces.push('west');
          else faces.push('west', 'east');
        }
        face = faces[randInt(rng, faces.length)];
      }
      if (face === 'south' || face === 'north') {
        dy = wallY(room, face);
        dx = (room.theme === 'lobby' || room.theme === 'director') ? midX(room) : (room.x0 + randInt(rng, room.x1 - room.x0 + 1));
      } else if (face === 'west') {
        dx = room.col === 1 ? 14 : 26;
        dy = room.y0 + 1 + randInt(rng, room.y1 - room.y0 - 1);
      } else {
        dx = room.col === 0 ? 11 : 23;
        dy = room.y0 + 1 + randInt(rng, room.y1 - room.y0 - 1);
      }
      return { x: dx, y: dy, face: face };
    }
    function reserveAround(tx, ty) {
      var dy, dx;
      for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
        var xx = tx + dx, yy = ty + dy;
        if (xx >= 0 && yy >= 0 && xx < 36 && yy < 30) reserved[yy][xx] = 1;
      }
    }
    var ri;
    for (ri = 0; ri < rooms.length; ri++) {
      var door = pickDoor(rooms[ri]);
      rooms[ri].door = door;
      g[door.y][door.x] = rooms[ri].gate;
      reserveAround(door.x, door.y);
    }
    if (archetype === 1) {
      for (y = 12; y <= 17; y++) {
        if (g[y][14] === '#') g[y][14] = '.';
        if (g[y][23] === '#') g[y][23] = '.';
      }
      for (ri = 0; ri < rooms.length; ri++) {
        if (rooms[ri].band === 1 && rooms[ri].col === 1) {
          rooms[ri].x0 = 12;
          rooms[ri].x1 = 25;
        }
      }
    }
    if (archetype === 2) g[18][18] = '.';

    var lobby = null, director = null;
    for (ri = 0; ri < rooms.length; ri++) {
      if (rooms[ri].theme === 'lobby') lobby = rooms[ri];
      if (rooms[ri].theme === 'director') director = rooms[ri];
    }
    var px = midX(lobby), py = 24;
    var ex = px, ey = 28;
    var kx = midX(director), ky = 3;
    g[py][px] = 'P';
    g[ey][ex] = 'E';
    g[ky][kx] = 'K';
    reserveAround(px, py);
    reserveAround(ex, ey);
    reserveAround(kx, ky);

    function isOpenChar(ch) { return ch === '.' || ch === '~' || ch === ','; }
    function inRoom(room, tx, ty) { return tx >= room.x0 && tx <= room.x1 && ty >= room.y0 && ty <= room.y1; }
    function pathAt(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= 36 || ty >= 30) return;
      if (g[ty][tx] === '~' || g[ty][tx] === '.' || g[ty][tx] === ',') {
        g[ty][tx] = ',';
        reserved[ty][tx] = 1;
      }
    }
    for (ri = 0; ri < rooms.length; ri++) {
      var rm = rooms[ri];
      if (rm.theme !== 'garden') continue;
      for (y = rm.y0; y <= rm.y1; y++) for (x = rm.x0; x <= rm.x1; x++) {
        if (g[y][x] === '.') g[y][x] = '~';
      }
      var gcx = (rm.x0 + rm.x1) >> 1, gcy = (rm.y0 + rm.y1) >> 1;
      for (x = rm.x0; x <= rm.x1; x++) pathAt(x, gcy);
      for (y = rm.y0; y <= rm.y1; y++) pathAt(gcx, y);
      var yA = rm.y0 + 1, yB = rm.y1 - 1, xA = rm.x0 + 1, xB = rm.x1 - 1;
      if (yA < yB && xA < xB) {
        for (x = xA; x <= xB; x++) { pathAt(x, yA); pathAt(x, yB); }
        for (y = yA; y <= yB; y++) { pathAt(xA, y); pathAt(xB, y); }
      }
      if (rm.door.face === 'west' || rm.door.face === 'east') {
        for (x = rm.x0; x <= rm.x1; x++) pathAt(x, rm.door.y);
      } else {
        for (y = rm.y0; y <= rm.y1; y++) pathAt(rm.door.x, y);
      }
    }

    function onSpine(room, tx, ty) {
      var d = room.door;
      if (d.face === 'west' || d.face === 'east') return ty === d.y && tx >= room.x0 && tx <= room.x1;
      return tx === d.x && ty >= room.y0 && ty <= room.y1;
    }
    function spineOpen(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= 36 || ty >= 30) return false;
      return isOpenChar(g[ty][tx]);
    }
    function isPocket(room, tx, ty) {
      if (!inRoom(room, tx, ty) || reserved[ty][tx] || !isOpenChar(g[ty][tx])) return false;
      if (onSpine(room, tx, ty)) return false;
      return spineOpen(tx + 1, ty) && onSpine(room, tx + 1, ty) ||
        spineOpen(tx - 1, ty) && onSpine(room, tx - 1, ty) ||
        spineOpen(tx, ty + 1) && onSpine(room, tx, ty + 1) ||
        spineOpen(tx, ty - 1) && onSpine(room, tx, ty - 1);
    }
    function pockets(room) {
      var list = [], yy, xx;
      for (yy = room.y0; yy <= room.y1; yy++) for (xx = room.x0; xx <= room.x1; xx++) {
        if (isPocket(room, xx, yy)) list.push([xx, yy]);
      }
      return shuffle(rng, list);
    }
    function take(list) {
      while (list.length) {
        var p = list.pop();
        if (isOpenChar(g[p[1]][p[0]]) && !reserved[p[1]][p[0]]) return p;
      }
      return null;
    }
    function put(list, ch) {
      var p = take(list);
      if (!p) return false;
      g[p[1]][p[0]] = ch;
      return true;
    }

    if (isOpenChar(g[director.y0][director.x0]) && !reserved[director.y0][director.x0]) {
      g[director.y0][director.x0] = 'v';
      if (director.x0 + 1 <= director.x1) reserved[director.y0][director.x0 + 1] = 1;
    }
    if (isOpenChar(g[director.y0][director.x1]) && !reserved[director.y0][director.x1]) {
      g[director.y0][director.x1] = 'v';
      if (director.x1 - 1 >= director.x0) reserved[director.y0][director.x1 - 1] = 1;
    }

    var pocketOf = [];
    for (ri = 0; ri < rooms.length; ri++) pocketOf[ri] = pockets(rooms[ri]);
    for (ri = 0; ri < rooms.length; ri++) put(pocketOf[ri], 'c');
    var propBook = THEME_PROPS_BY_LEVEL[levelTheme] || THEME_PROPS;
    var props, pi;
    for (ri = 0; ri < rooms.length; ri++) {
      props = propBook[rooms[ri].theme] || THEME_PROPS[rooms[ri].theme] || [];
      for (pi = 0; pi < props.length; pi++) put(pocketOf[ri], props[pi]);
    }
    var patientN = 1 + randInt(rng, 2);
    var placedP = 0, guard = 0;
    while (placedP < patientN && guard < 20) {
      guard++;
      var prefer = -1;
      for (ri = 0; ri < rooms.length; ri++) if (rooms[ri].theme === 'ward') prefer = ri;
      var idx = prefer >= 0 && pocketOf[prefer].length ? prefer : randInt(rng, rooms.length);
      if (rooms[idx].theme === 'director') continue;
      if (put(pocketOf[idx], 'z')) placedP++;
    }

    var mi;
    for (mi = 0; mi < 4; mi++) put(pocketOf[randInt(rng, rooms.length)], 'l');

    function decorSpots() {
      var list = [], yy, xx;
      for (yy = 0; yy < 30; yy++) for (xx = 0; xx < 36; xx++) {
        if (reserved[yy][xx] || !isOpenChar(g[yy][xx])) continue;
        var side = (yy === 9 || yy === 19 || xx === 12 || xx === 24);
        if (!side) continue;
        var ok = false, k, nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (k = 0; k < 4; k++) {
          var nx = xx + nb[k][0], ny = yy + nb[k][1];
          if (nx < 0 || ny < 0 || nx >= 36 || ny >= 30) continue;
          if (highway[ny][nx] && isOpenChar(g[ny][nx])) ok = true;
        }
        if (ok) list.push([xx, yy]);
      }
      return shuffle(rng, list);
    }
    var decor = decorSpots();
    var signs = 0;
    while (signs < 2 && decor.length) if (put(decor, 's')) signs++;
    var extraL = 2;
    while (extraL > 0 && decor.length) if (put(decor, 'l')) extraL--;
    while (placedP < 1 && decor.length) if (put(decor, 'z')) placedP++;

    function countPropChars() {
      var n = 0, yy, xx;
      for (yy = 0; yy < 30; yy++) for (xx = 0; xx < 36; xx++) if (PROPS[g[yy][xx]]) n++;
      return n;
    }
    var extraChars = levelTheme === 'clockwork' ? ['G', 'W', 'N', 'B', 'k', 'x', 'y']
      : (levelTheme === 'manor' ? ['C', 'A', 'h', 'o', 't', 'x', 'y'] : ['h', 't', 'x', 'y', 'o', 'k', 'd']);
    var extraSpots = [];
    for (y = 2; y < 28; y++) for (x = 2; x < 34; x++) {
      if (reserved[y][x] || !isOpenChar(g[y][x])) continue;
      if (y === 9 || y === 19 || x === 12 || x === 13 || x === 24 || x === 25) continue;
      if (Math.max(Math.abs(x - px), Math.abs(y - py)) <= 2) continue;
      extraSpots.push([x, y]);
    }
    shuffle(rng, extraSpots);
    while (countPropChars() < 42 && extraSpots.length) {
      var ep = extraSpots.pop();
      if (!isOpenChar(g[ep[1]][ep[0]]) || reserved[ep[1]][ep[0]]) continue;
      g[ep[1]][ep[0]] = extraChars[randInt(rng, extraChars.length)];
      reserved[ep[1]][ep[0]] = 1;
    }

    /* 所有实心家具放置完毕后，再挑选具备清晰直线巡逻空间的位置放小兵 */
    function clearSpan(tx, ty) {
      if (!isOpenChar(g[ty][tx])) return 0;
      var hl = 1, vl = 1, s;
      for (s = 1; s <= 2 && tx - s >= 0 && isOpenChar(g[ty][tx - s]); s++) hl++;
      for (s = 1; s <= 2 && tx + s < 36 && isOpenChar(g[ty][tx + s]); s++) hl++;
      for (s = 1; s <= 2 && ty - s >= 0 && isOpenChar(g[ty - s][tx]); s++) vl++;
      for (s = 1; s <= 2 && ty + s < 30 && isOpenChar(g[ty + s][tx]); s++) vl++;
      return Math.max(hl, vl);
    }
    var roomMinionSpots = [];
    for (ri = 0; ri < rooms.length; ri++) {
      var rrm = rooms[ri];
      if (rrm.theme === 'lobby' || rrm.theme === 'director') continue;
      var rmCandidates = [];
      for (y = rrm.y0; y <= rrm.y1; y++) for (x = rrm.x0; x <= rrm.x1; x++) {
        if (reserved[y][x] || !isOpenChar(g[y][x])) continue;
        if (clearSpan(x, y) >= 2) rmCandidates.push([x, y]);
      }
      if (rmCandidates.length) {
        shuffle(rng, rmCandidates);
        roomMinionSpots.push(rmCandidates[0]);
      }
    }
    shuffle(rng, roomMinionSpots);
    var placedM = 0;
    for (mi = 0; mi < roomMinionSpots.length && placedM < 4; mi++) {
      var ms = roomMinionSpots[mi];
      g[ms[1]][ms[0]] = 'm';
      reserved[ms[1]][ms[0]] = 1;
      placedM++;
    }
    /* 再放 2 个走廊巡逻小兵 */
    var corrMinionSpots = [];
    for (y = 9; y <= 20; y++) for (x = 4; x <= 32; x++) {
      if (!(y === 9 || y === 19 || x === 12 || x === 24)) continue;
      if (reserved[y][x] || !isOpenChar(g[y][x])) continue;
      if (clearSpan(x, y) >= 3) corrMinionSpots.push([x, y]);
    }
    shuffle(rng, corrMinionSpots);
    var extraM = 2;
    for (mi = 0; mi < corrMinionSpots.length && extraM > 0; mi++) {
      var cm = corrMinionSpots[mi];
      g[cm[1]][cm[0]] = 'm';
      reserved[cm[1]][cm[0]] = 1;
      extraM--;
    }

    /* 成对传送阵：A 连接对角主走廊两端，B 连接两个非门厅/非院长室的主题房间 */
    var portals = [];
    var usedOverlay = {};
    function claimOverlay(tx, ty) { usedOverlay[tx + ',' + ty] = 1; reserved[ty][tx] = 1; }
    function freeOverlayTile(tx, ty, allowHighway) {
      if (tx < 2 || ty < 2 || tx >= 34 || ty >= 28) return false;
      if (usedOverlay[tx + ',' + ty]) return false;
      if (!isOpenChar(g[ty][tx])) return false;
      if (!allowHighway && reserved[ty][tx]) return false;
      if (allowHighway && !highway[ty][tx] && reserved[ty][tx]) return false;
      /* 避开出生点两格及门旁 */
      if (Math.abs(tx - px) <= 2 && Math.abs(ty - py) <= 2) return false;
      for (var r2 = 0; r2 < rooms.length; r2++) {
        if (Math.abs(tx - rooms[r2].door.x) <= 1 && Math.abs(ty - rooms[r2].door.y) <= 1) return false;
      }
      return true;
    }

    var nwCorr = [], seCorr = [], neCorr = [], swCorr = [];
    for (x = 3; x <= 11; x++) {
      if (freeOverlayTile(x, 10, true)) nwCorr.push([x, 10]);
      if (freeOverlayTile(x, 20, true)) swCorr.push([x, 20]);
    }
    for (x = 26; x <= 33; x++) {
      if (freeOverlayTile(x, 10, true)) neCorr.push([x, 10]);
      if (freeOverlayTile(x, 20, true)) seCorr.push([x, 20]);
    }
    shuffle(rng, nwCorr); shuffle(rng, seCorr); shuffle(rng, neCorr); shuffle(rng, swCorr);
    var diagFlip = randInt(rng, 2) === 0;
    var pA1 = diagFlip ? (nwCorr.pop() || swCorr.pop()) : (swCorr.pop() || nwCorr.pop());
    var pA2 = diagFlip ? (seCorr.pop() || neCorr.pop()) : (neCorr.pop() || seCorr.pop());
    if (pA1 && pA2) {
      claimOverlay(pA1[0], pA1[1]);
      claimOverlay(pA2[0], pA2[1]);
      portals.push({ pairId: 'A', a: pA1, b: pA2 });
    }

    var portalRooms = [];
    for (ri = 0; ri < rooms.length; ri++) {
      if (rooms[ri].theme !== 'lobby' && rooms[ri].theme !== 'director') portalRooms.push(rooms[ri]);
    }
    shuffle(rng, portalRooms);
    var pB1 = null, pB2 = null;
    for (ri = 0; ri < portalRooms.length && !pB2; ri++) {
      var prm = portalRooms[ri], rcands = [];
      for (y = prm.y0; y <= prm.y1; y++) for (x = prm.x0; x <= prm.x1; x++) {
        if (freeOverlayTile(x, y, false)) rcands.push([x, y]);
      }
      if (!rcands.length) continue;
      shuffle(rng, rcands);
      if (!pB1) pB1 = rcands[0];
      else pB2 = rcands[0];
    }
    if (pB1 && pB2) {
      claimOverlay(pB1[0], pB1[1]);
      claimOverlay(pB2[0], pB2[1]);
      portals.push({ pairId: 'B', a: pB1, b: pB2 });
    }

    /* 3 个基础道具（boots / radar / shield 各一） */
    var powerups = [];
    var pwCands = [];
    for (ri = 0; ri < rooms.length; ri++) {
      var qrm = rooms[ri];
      if (qrm.theme === 'director') continue;
      for (y = qrm.y0; y <= qrm.y1; y++) for (x = qrm.x0; x <= qrm.x1; x++) {
        if (freeOverlayTile(x, y, false)) pwCands.push([x, y]);
      }
    }
    for (x = 4; x <= 32; x++) {
      if (freeOverlayTile(x, 10, true)) pwCands.push([x, 10]);
      if (freeOverlayTile(x, 20, true)) pwCands.push([x, 20]);
    }
    shuffle(rng, pwCands);
    var pwOrder = shuffle(rng, POWER_TYPES.slice());
    for (pi = 0; pi < pwOrder.length && pwCands.length; pi++) {
      var pwp = pwCands.pop();
      if (usedOverlay[pwp[0] + ',' + pwp[1]]) { pi--; continue; }
      claimOverlay(pwp[0], pwp[1]);
      powerups.push({ tx: pwp[0], ty: pwp[1], power: pwOrder[pi] });
    }

    var corrGemN = 3 + randInt(rng, 3);
    var corrSpots = [], csi;
    for (x = 3; x <= 33; x++) {
      if (g[10][x] === '.' && highway[10][x]) corrSpots.push([x, 10]);
      if (g[20][x] === '.' && highway[20][x]) corrSpots.push([x, 20]);
    }
    shuffle(rng, corrSpots);
    var placedCG = 0;
    for (csi = 0; csi < corrSpots.length && placedCG < corrGemN; csi++) {
      var cs = corrSpots[csi], insideRoom = false, rr;
      for (rr = 0; rr < rooms.length; rr++) {
        if (inRoom(rooms[rr], cs[0], cs[1])) insideRoom = true;
      }
      if (insideRoom) continue;
      g[cs[1]][cs[0]] = 'g';
      reserved[cs[1]][cs[0]] = 1;
      placedCG++;
    }

    function gemSpots() {
      var list = [], yy, xx;
      for (ri = 0; ri < rooms.length; ri++) {
        var rm2 = rooms[ri];
        for (yy = rm2.y0; yy <= rm2.y1; yy++) for (xx = rm2.x0; xx <= rm2.x1; xx++) {
          if (reserved[yy][xx] || !isOpenChar(g[yy][xx])) continue;
          list.push([xx, yy]);
        }
      }
      return shuffle(rng, list);
    }
    var gemList = gemSpots();
    var want = bossNeed + 12, have = 0, yy2, xx2;
    for (yy2 = 0; yy2 < 30; yy2++) for (xx2 = 0; xx2 < 36; xx2++) {
      if (g[yy2][xx2] === 'g') have++;
      else if (g[yy2][xx2] === 'c') have += 2;
    }
    while (have < want && gemList.length) {
      var gp = take(gemList);
      if (!gp) break;
      g[gp[1]][gp[0]] = 'g';
      have++;
    }

    var rows = [];
    for (y = 0; y < 30; y++) {
      rows[y] = g[y].join('');
      if (rows[y].length !== 36) throw new Error('随机地图第 ' + y + ' 行宽度不对');
    }

    var zones = [];
    var gateCfg = {};
    for (ri = 0; ri < rooms.length; ri++) {
      var room2 = rooms[ri], th = THEME[room2.theme];
      var rect = [room2.x0, room2.y0, room2.x1, room2.y1];
      if (room2.theme === 'lobby') rect = [room2.x0, room2.y0, room2.x1, 28];
      var z = { id: room2.theme, name: th.name, style: th.style, rects: [rect] };
      if (th.heavy) z.heavy = true;
      zones.push(z);
      var q = room2.theme === 'director' ? 0 : (room2.theme === 'lobby' ? 2 : (2 + randInt(rng, 2)));
      var cfg = { name: th.name + (room2.theme === 'director' ? '大门' : '铁门'), q: q, need: room2.theme === 'director' ? bossNeed : 0 };
      if (room2.theme === 'director') {
        cfg.boss = true;
        cfg.tip = '集齐 ' + bossNeed + ' 颗单词宝石才能打开';
        cfg.name = '院长室大门';
      } else if (room2.theme === 'lobby') {
        cfg.tip = '先热热身，答对 2 题就能开门';
        cfg.name = '门厅铁门';
      }
      gateCfg[room2.gate] = cfg;
    }
    zones.push({
      id: 'corridor', name: '走廊', style: 'corridor',
      rects: [[3, 9, 33, 10], [3, 19, 33, 20], [12, 9, 13, 20], [24, 9, 25, 20]]
    });

    var decals = [
      { t: 'medallion', x: px + 0.5, y: py + 0.5, r: 1.35, seed: 3 + (seed % 17) },
      { t: 'rug', x0: director.x0 + 0.2, y0: director.y0 + 0.2, x1: director.x1 + 0.8, y1: director.y1 - 0.15, seed: 5 }
    ];
    var si;
    for (si = 0; si < 3; si++) {
      decals.push({ t: 'stain', x: 4 + randInt(rng, 28) + 0.5, y: (si === 2 ? 20.4 : 10.4), r: 0.65 + (si % 2) * 0.15, seed: 7 + si * 2 });
    }
    var spineCands = archetype === 2 ? [18] : [13, 25];
    var bestVx = spineCands[0], bestCost = 1e9, sci;
    for (sci = 0; sci < spineCands.length; sci++) {
      var vx = spineCands[sci];
      var vcost = Math.abs(vx - lobby.door.x) + Math.abs(vx - director.door.x);
      if (vcost < bestCost) { bestCost = vcost; bestVx = vx; }
    }
    var prints = [];
    function pushPrint(tx, ty) {
      var last = prints[prints.length - 1];
      if (last && last[0] === tx && last[1] === ty) return;
      prints.push([tx, ty]);
    }
    var xDir = bestVx >= lobby.door.x ? 1 : -1;
    for (x = lobby.door.x; xDir > 0 ? x <= bestVx : x >= bestVx; x += xDir) pushPrint(x, 20);
    for (y = 19; y >= 10; y--) pushPrint(bestVx, y);
    xDir = director.door.x >= bestVx ? 1 : -1;
    for (x = bestVx; xDir > 0 ? x <= director.door.x : x >= director.door.x; x += xDir) pushPrint(x, 10);
    pushPrint(director.door.x, 9);

    return {
      rows: rows, zones: zones, gateCfg: gateCfg, decals: decals, prints: prints,
      bossNeed: bossNeed, portals: portals, powerups: powerups,
      levelTheme: levelTheme, archetype: archetype
    };
  }

  function buildRandom(seed, mutator) {
    var requested = seed | 0;
    var attempt, lastErr = null;
    for (attempt = 0; attempt < 30; attempt++) {
      var trySeed = (requested + attempt * 7919) | 0;
      try {
        var built = generateRandom(trySeed >>> 0);
        var map = parseLayout(built.rows, built.zones, built.gateCfg, built.decals, built.prints, {
          levelId: 'random', levelName: '怪盗随机迷宫', seed: requested, mutator: mutator,
          levelTheme: built.levelTheme, layoutArchetype: built.archetype
        }, {
          portals: built.portals,
          powerups: built.powerups
        });
        if (validateParsed(map)) return map;
      } catch (err) {
        lastErr = err;
      }
    }
    throw new Error('随机地图生成失败：' + (lastErr ? lastErr.message : '校验未通过'));
  }

  function resolveLevel(levelId) {
    if (levelId == null || levelId === '') levelId = 'asylum';
    var i;
    for (i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === levelId) return LEVELS[i];
    return LEVELS[0];
  }

  function parseMap(levelId, seed, opts) {
    if (seed && typeof seed === 'object' && opts == null) {
      opts = seed;
      seed = null;
    }
    var level = resolveLevel(levelId);
    var mutator = resolveMutator(opts);
    if (level.random) {
      var s = seed == null ? 1001 : (seed | 0);
      return buildRandom(s, mutator);
    }
    if (level.id === 'manor') {
      return parseLayout(MANOR_ROWS, MANOR_ZONES, MANOR_GATES, MANOR_DECALS, MANOR_PRINTS, {
        levelId: 'manor', levelName: '迷雾古堡', seed: 0, mutator: mutator, levelTheme: 'manor'
      }, {
        portals: MANOR_PORTALS,
        powerups: MANOR_POWERUPS
      });
    }
    if (level.id === 'clockwork') {
      return parseLayout(CLOCKWORK_ROWS, CLOCKWORK_ZONES, CLOCKWORK_GATES, CLOCKWORK_DECALS, CLOCKWORK_PRINTS, {
        levelId: 'clockwork', levelName: '暗夜钟楼', seed: 0, mutator: mutator, levelTheme: 'clockwork'
      }, {
        portals: CLOCKWORK_PORTALS,
        powerups: CLOCKWORK_POWERUPS
      });
    }
    return parseLayout(ROWS, ZONES, GATES, DECALS, PRINTS, {
      levelId: 'asylum', levelName: '经典疯人院', seed: 0, mutator: mutator, levelTheme: 'asylum'
    }, {
      powerups: ASYLUM_POWERUPS
    });
  }

  EG.MAP = { ROWS: ROWS, ZONES: ZONES, GATES: GATES };
  EG.LEVELS = LEVELS;
  EG.MUTATORS = MUTATORS;
  EG.parseMap = parseMap;
  EG.validateMap = validateParsed;
  if (typeof module !== 'undefined' && module.exports) module.exports = EG;
})();
