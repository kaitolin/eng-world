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
    y: 'barrel', e: 'grave', v: 'statue'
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
   * 底中宽门厅，左右双扉进入两条纵廊；西东花园（传送阵 A 互通）；
   * 中央藏书阁；环廊对角传送阵 B；顶层城主大厅（门 8）西侧是秘密档案室。 */
  function buildManorRows() {
    var y9 = highwayRow();
    [[7, 'l'], [8, 's'], [12, 'g'], [18, 'g'], [23, 'm'], [27, 'g'], [32, 'l']].forEach(function (e) { y9[e[0]] = e[1]; });
    var y11 = wallRow();
    [[9, '.'], [10, '.'], [17, '4'], [25, '.'], [26, '.'], [30, '5']].forEach(function (e) { y11[e[0]] = e[1]; });
    var y18 = wallRow();
    [[4, '3'], [9, '.'], [10, '.'], [17, '4'], [25, '.'], [26, '.']].forEach(function (e) { y18[e[0]] = e[1]; });
    var y19 = highwayRow();
    [[6, 'g'], [12, 'g'], [15, 'm'], [22, 's'], [28, 'l'], [32, 'g']].forEach(function (e) { y19[e[0]] = e[1]; });
    var y21 = wallRow();
    [[4, '2'], [9, '.'], [10, '.'], [25, '.'], [26, '.'], [30, '6']].forEach(function (e) { y21[e[0]] = e[1]; });
    var rows = [
      rep(' ', 36),
      joinRow([' ', rep('#', 34), ' '], '古堡'),
      joinRow([' ', '#', 'Tu~~~T', '####', 'hh.hh', '#', 'v....v', '####', 'Tu~~~T', '#', ' '], '古堡'),
      joinRow([' ', '#', '~~g~~e', '####', '.....', '#', '..K...', '####', '~~g~~e', '#', ' '], '古堡'),
      joinRow([' ', '#', 'u~,c,~', '####', 'k.g.k', '#', '.g...d', '####', '~~,c,~', '#', ' '], '古堡'),
      joinRow([' ', '#', '~~,m,~', '####', '.c.g.', '#', '..g..o', '####', '~m~,~~', '#', ' '], '古堡'),
      joinRow([' ', '#', 'T~g~~u', '####', 'h...h', '#', 'o....p', '####', '~~g~~T', '#', ' '], '古堡'),
      joinRow([' ', '#', '......', '####', '.....', '#', '......', '####', '......', '#', ' '], '古堡'),
      joinRow([' ', '###', '7', '#########', '9', '#####', '8', '#########', '7', '####', ' '], '古堡'),
      paintRow(y9, '古堡'),
      ' #' + rep('.', 32) + '# ',
      paintRow(y11, '古堡'),
      joinRow([' ', '#', 'b..b.w', '#', '..', '#', 'hhh.....hhhh', '#', '..', '#', '......', '#', ' '], '古堡'),
      joinRow([' ', '#', '....i.', '#', '..', '#', 'h..........h', '#', '..', '#', 'k....k', '#', ' '], '古堡'),
      joinRow([' ', '#', 'b....p', '#', '..', '#', 'd.g.....g..d', '#', '..', '#', '.i.g.i', '#', ' '], '古堡'),
      joinRow([' ', '#', '.z..g.', '#', '..', '#', '...c...c....', '#', '..', '#', 'k...c.', '#', ' '], '古堡'),
      joinRow([' ', '#', 'b...g.', '#', '..', '#', 'h.g......g.h', '#', '..', '#', '.m.g..', '#', ' '], '古堡'),
      joinRow([' ', '#', '......', '#', '..', '#', '............', '#', '..', '#', 'k....k', '#', ' '], '古堡'),
      paintRow(y18, '古堡'),
      paintRow(y19, '古堡'),
      ' #' + rep('.', 32) + '# ',
      paintRow(y21, '古堡'),
      joinRow([' ', '#', '......', '#', '..', '#', 'o.p......p.o', '#', '..', '#', '......', '#', ' '], '古堡'),
      joinRow([' ', '#', 't....f', '#', '..', '#', '............', '#', '..', '#', 'x...y.', '#', ' '], '古堡'),
      joinRow([' ', '#', '.g...t', '#', '..', '1', '.....P......', '1', '..', '#', '.z.g.y', '#', ' '], '古堡'),
      joinRow([' ', '#', 't..c..', '#', '..', '#', '...g........', '#', '..', '#', 'x..c..', '#', ' '], '古堡'),
      joinRow([' ', '#', '.m.g.f', '#', '..', '#', 'l..........l', '#', '..', '#', '.m.g.x', '#', ' '], '古堡'),
      joinRow([' ', '#', 't....t', '#', '..', '#', '............', '#', '..', '#', 'x....x', '#', ' '], '古堡'),
      joinRow([' ', rep('#', 16), 'E', rep('#', 17), ' '], '古堡'),
      joinRow([' ', rep('#', 34), ' '], '古堡')
    ];
    if (rows.length !== 30) throw new Error('古堡行数 ' + rows.length);
    return rows;
  }
  var MANOR_ROWS = buildManorRows();
  var MANOR_ZONES = [
    { id: 'lobby', name: '门厅', style: 'lobby', rects: [[12, 22, 23, 28]] },
    { id: 'kitchen', name: '膳房', style: 'kitchen', rects: [[2, 21, 7, 27]] },
    { id: 'basement', name: '地窖', style: 'basement', rects: [[28, 21, 33, 27]], heavy: true },
    { id: 'ward', name: '西厢病房', style: 'ward', rects: [[2, 12, 7, 18]] },
    { id: 'library', name: '藏书阁', style: 'library', rects: [[12, 11, 23, 18]] },
    { id: 'pharmacy', name: '药剂室', style: 'pharmacy', rects: [[28, 11, 33, 17]] },
    { id: 'garden', name: '迷雾花园', style: 'garden', rects: [[2, 2, 7, 8], [28, 2, 33, 8]], heavy: true },
    { id: 'director', name: '城主大厅', style: 'director', rects: [[18, 2, 23, 8]] },
    { id: 'archive', name: '秘密档案室', style: 'archive', rects: [[12, 2, 16, 8]] },
    { id: 'corridor', name: '环廊', style: 'corridor', rects: [[2, 9, 33, 10], [2, 19, 33, 20], [9, 9, 10, 27], [25, 9, 26, 27]] }
  ];
  var MANOR_GATES = {
    '1': { name: '门厅双扉', q: 2, need: 0, tip: '答对 2 题，左右回廊同时开启' },
    '2': { name: '膳房铁门', q: 2, need: 0 },
    '3': { name: '西厢铁门', q: 3, need: 0 },
    '4': { name: '藏书阁铁门', q: 3, need: 0 },
    '5': { name: '药剂室铁门', q: 3, need: 0 },
    '6': { name: '地窖铁门', q: 3, need: 0 },
    '7': { name: '花园栅栏门', q: 3, need: 0 },
    '8': { name: '城主大厅大门', q: 0, need: 20, boss: true, tip: '集齐 20 颗单词宝石才能打开' },
    '9': { name: '档案密室小门', q: 2, need: 0 }
  };
  var MANOR_DECALS = [
    { t: 'medallion', x: 17.5, y: 24.5, r: 1.55, seed: 3 },
    { t: 'rug', x0: 18.25, y0: 2.25, x1: 22.85, y1: 6.55, seed: 5 },
    { t: 'stain', x: 4.5, y: 14.5, r: 0.8, seed: 7 },
    { t: 'stain', x: 30.5, y: 15.4, r: 0.75, seed: 9 },
    { t: 'stain', x: 14.5, y: 19.5, r: 0.7, seed: 11 },
    { t: 'stain', x: 20.5, y: 9.6, r: 0.7, seed: 13 }
  ];
  var MANOR_PRINTS = (function () {
    var p = [], x, y;
    for (x = 16; x >= 10; x--) p.push([x, 24]);
    for (y = 23; y >= 10; y--) p.push([10, y]);
    for (x = 11; x <= 20; x++) p.push([x, 10]);
    p.push([20, 9]);
    return p;
  })();
  var MANOR_PORTALS = [
    { pairId: 'A', a: [6, 7], b: [29, 7] },
    { pairId: 'B', a: [10, 26], b: [26, 10] }
  ];
  var MANOR_POWERUPS = [
    { tx: 10, ty: 20, power: 'boots' },
    { tx: 17, ty: 15, power: 'radar' },
    { tx: 14, ty: 10, power: 'shield' }
  ];

  /* ---------- 关卡 3：暗夜钟楼 36×30 ----------
   * 完全对称的钟楼双翼画廊、中央钟摆大厅与顶层钟楼圣坛；
   * 传送阵 A 贯通东西月光露台，传送阵 B 斜向连接西南与东北回廊。 */
  function buildClockworkRows() {
    var y9 = highwayRow();
    [[3, 'g'], [6, 'l'], [7, 's'], [13, 'm'], [22, 'm'], [28, 'l'], [32, 'g']].forEach(function (e) { y9[e[0]] = e[1]; });
    var y11 = wallRow();
    [[9, '.'], [10, '.'], [17, '4'], [25, '.'], [26, '.']].forEach(function (e) { y11[e[0]] = e[1]; });
    var y18 = wallRow();
    [[9, '.'], [10, '.'], [17, '4'], [25, '.'], [26, '.']].forEach(function (e) { y18[e[0]] = e[1]; });
    var y19 = highwayRow();
    [[4, 'g'], [7, 'l'], [13, 'm'], [22, 'm'], [27, 's'], [29, 'l'], [31, 'g']].forEach(function (e) { y19[e[0]] = e[1]; });
    var y21 = wallRow();
    [[5, '2'], [9, '.'], [10, '.'], [25, '.'], [26, '.'], [30, '6']].forEach(function (e) { y21[e[0]] = e[1]; });
    var rows = [
      rep(' ', 36),
      joinRow([' ', rep('#', 34), ' '], '钟楼'),
      joinRow([' ', '#', 'Tu~~T', '#', 'b..w', '#', 'v..h..h..v', '#', 'w..b', '#', 'T~~uT', '#', ' '], '钟楼'),
      joinRow([' ', '#', '~g,~e', '#', '.g..', '#', '....K.....', '#', '..g.', '#', 'e~,g~', '#', ' '], '钟楼'),
      joinRow([' ', '#', '~,q,~', '#', 'c...', '#', '.g..dd..g.', '#', '...c', '#', '~,q,~', '#', ' '], '钟楼'),
      joinRow([' ', '#', 'c,,,~', '#', '..g.', '#', 'o.l....l.o', '#', '.g..', '#', '~,,,c', '#', ' '], '钟楼'),
      joinRow([' ', '#', '~,.,g', '#', 'p...', '#', 'c........c', '#', '...p', '#', 'g,.,~', '#', ' '], '钟楼'),
      joinRow([' ', '#', '.....', '#', '....', '#', '..........', '#', '....', '#', '.....', '#', ' '], '钟楼'),
      joinRow([' ', '###', '7', '#####', '9', '######', '8', '#######', '9', '#####', '7', '###', ' '], '钟楼'),
      paintRow(y9, '钟楼'),
      ' #' + rep('.', 32) + '# ',
      paintRow(y11, '钟楼'),
      joinRow([' ', '#', 'hh..hh', '#', '..', '#', 'hhh......hhh', '#', '..', '#', 'kk..kk', '#', ' '], '钟楼'),
      joinRow([' ', '#', 'd.g...', '#', '..', '#', 'h..g....g..h', '#', '..', '#', '...g.i', '#', ' '], '钟楼'),
      joinRow([' ', '#', 'c.....', '3', '..', '#', 'd.l......l.d', '#', '..', '5', '.....c', '#', ' '], '钟楼'),
      joinRow([' ', '#', '..m...', '#', '..', '#', '..c..m...c..', '#', '..', '#', '...m..', '#', ' '], '钟楼'),
      joinRow([' ', '#', 'z..g..', '#', '..', '#', 'h..g....g..h', '#', '..', '#', '..g..i', '#', ' '], '钟楼'),
      joinRow([' ', '#', 'k....p', '#', '..', '#', '............', '#', '..', '#', 'p....k', '#', ' '], '钟楼'),
      paintRow(y18, '钟楼'),
      paintRow(y19, '钟楼'),
      ' #' + rep('.', 32) + '# ',
      paintRow(y21, '钟楼'),
      joinRow([' ', '#', 'x.....', '#', '..', '#', 'o.p......p.o', '#', '..', '#', '.....f', '#', ' '], '钟楼'),
      joinRow([' ', '#', 'y.g..x', '#', '..', '#', '............', '#', '..', '#', 't..g.t', '#', ' '], '钟楼'),
      joinRow([' ', '#', '......', '#', '..', '1', '.....P......', '1', '..', '#', '......', '#', ' '], '钟楼'),
      joinRow([' ', '#', '..m..y', '#', '..', '#', '..g......g..', '#', '..', '#', 't..m..', '#', ' '], '钟楼'),
      joinRow([' ', '#', 'c..g..', '#', '..', '#', 'l..........l', '#', '..', '#', '..g..c', '#', ' '], '钟楼'),
      joinRow([' ', '#', 'x....y', '#', '..', '#', '............', '#', '..', '#', 'z....f', '#', ' '], '钟楼'),
      joinRow([' ', rep('#', 16), 'E', rep('#', 17), ' '], '钟楼'),
      joinRow([' ', rep('#', 34), ' '], '钟楼')
    ];
    if (rows.length !== 30) throw new Error('钟楼行数 ' + rows.length);
    return rows;
  }
  var CLOCKWORK_ROWS = buildClockworkRows();
  var CLOCKWORK_ZONES = [
    { id: 'lobby', name: '钟楼前厅', style: 'lobby', rects: [[12, 22, 23, 28]] },
    { id: 'basement', name: '齿轮地窖', style: 'basement', rects: [[2, 22, 7, 27]], heavy: true },
    { id: 'kitchen', name: '钟匠餐厅', style: 'kitchen', rects: [[28, 22, 33, 27]] },
    { id: 'archive', name: '西翼档案廊', style: 'archive', rects: [[2, 12, 7, 17]] },
    { id: 'library', name: '中央钟摆厅', style: 'library', rects: [[12, 12, 23, 17]] },
    { id: 'pharmacy', name: '东翼工坊', style: 'pharmacy', rects: [[28, 12, 33, 17]] },
    { id: 'garden', name: '月光露台', style: 'garden', rects: [[2, 2, 6, 7], [29, 2, 33, 7]], heavy: true },
    { id: 'ward', name: '双子钟室', style: 'ward', rects: [[8, 2, 11, 7], [24, 2, 27, 7]] },
    { id: 'director', name: '钟楼圣坛', style: 'director', rects: [[13, 2, 22, 7]] },
    { id: 'corridor', name: '对称回廊', style: 'corridor', rects: [[2, 9, 33, 10], [2, 19, 33, 20], [9, 9, 10, 27], [25, 9, 26, 27]] }
  ];
  var CLOCKWORK_GATES = {
    '1': { name: '前厅双扉', q: 2, need: 0, tip: '答对 2 题，对称双翼同时开启' },
    '2': { name: '齿轮地窖门', q: 2, need: 0 },
    '3': { name: '西翼档案门', q: 3, need: 0 },
    '4': { name: '钟摆大厅门', q: 3, need: 0, tip: '打通南北中轴线的关键大门' },
    '5': { name: '东翼工坊门', q: 3, need: 0 },
    '6': { name: '钟匠餐厅门', q: 2, need: 0 },
    '7': { name: '月光露台门', q: 3, need: 0 },
    '8': { name: '钟楼圣坛大门', q: 0, need: 20, boss: true, tip: '集齐 20 颗单词宝石才能打开' },
    '9': { name: '双子钟室门', q: 2, need: 0 }
  };
  var CLOCKWORK_DECALS = [
    { t: 'medallion', x: 17.5, y: 24.5, r: 1.55, seed: 3 },
    { t: 'medallion', x: 17.5, y: 14.5, r: 1.2, seed: 17 },
    { t: 'rug', x0: 13.3, y0: 2.3, x1: 22.7, y1: 6.6, seed: 5 },
    { t: 'stain', x: 4.5, y: 15.5, r: 0.75, seed: 7 },
    { t: 'stain', x: 30.5, y: 15.5, r: 0.75, seed: 9 },
    { t: 'stain', x: 13.5, y: 19.6, r: 0.7, seed: 11 },
    { t: 'stain', x: 21.5, y: 9.6, r: 0.7, seed: 13 }
  ];
  var CLOCKWORK_PRINTS = (function () {
    var p = [], x, y;
    for (x = 16; x >= 10; x--) p.push([x, 24]);
    for (y = 23; y >= 10; y--) p.push([10, y]);
    for (x = 11; x <= 17; x++) p.push([x, 10]);
    p.push([17, 9]);
    return p;
  })();
  var CLOCKWORK_PORTALS = [
    { pairId: 'A', a: [4, 6], b: [31, 6] },
    { pairId: 'B', a: [9, 26], b: [26, 10] }
  ];
  var CLOCKWORK_POWERUPS = [
    { tx: 10, ty: 20, power: 'boots' },
    { tx: 17, ty: 13, power: 'radar' },
    { tx: 15, ty: 10, power: 'shield' },
    { tx: 26, ty: 20, power: 'boots' }
  ];

  var LEVELS = [
    { id: 'asylum', name: '经典疯人院', desc: '原版经典地图，9 大主题房间与迷雾走廊', random: false, badge: '经典' },
    { id: 'manor', name: '迷雾古堡', desc: '双环走廊与双花园密室，配传送阵适合分头包抄', random: false, badge: '多路' },
    { id: 'clockwork', name: '暗夜钟楼', desc: '对称画廊双翼与中央圣坛，秘道传送与重兵巡逻', random: false, badge: '机关' },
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
      seen[spx + ',' + spy] = 1;
    }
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
      var alongX = (n + 1 < prints.length && prints[n + 1][0] !== p[0]) || (n > 0 && prints[n - 1][0] !== p[0]);
      var px = p[0] + 0.5, py = p[1] + 0.5;
      decals.push({
        t: 'prints', x: px, y: py, x1: px, y1: py, n: 2,
        dx: alongX, dy: !alongX, seed: 20 + n,
        bx0: p[0], by0: p[1], bx1: p[0] + 1, by1: p[1] + 1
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
    return map;
  }

  function generateRandom(seed) {
    var rng = mulberry32(seed);
    var lobbyCol = randInt(rng, 3);
    var directorCol = randInt(rng, 3);
    var themes = shuffle(rng, ['pharmacy', 'basement', 'ward', 'library', 'kitchen', 'garden', 'archive']);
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
    carve(12, 9, 13, 20);
    carve(24, 9, 25, 20);
    markHighway(3, 10, 33, 10);
    markHighway(3, 20, 33, 20);
    markHighway(13, 9, 13, 20);
    markHighway(25, 9, 25, 20);

    var rooms = [], bi, ci, ti = 0, gi = 0;
    for (bi = 0; bi < 3; bi++) for (ci = 0; ci < 3; ci++) {
      var room = { band: bi, col: ci, x0: COLS[ci].x0, x1: COLS[ci].x1, y0: BANDS[bi].y0, y1: BANDS[bi].y1 };
      carve(room.x0, room.y0, room.x1, room.y1);
      if (bi === 2 && ci === lobbyCol) room.theme = 'lobby';
      else if (bi === 0 && ci === directorCol) room.theme = 'director';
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
      if (room.theme === 'director') face = 'south';
      else if (room.theme === 'lobby' || room.band === 2) face = 'north';
      else if (room.band === 0) face = 'south';
      else {
        var faces = ['north', 'south'];
        if (room.col === 0) faces.push('east');
        else if (room.col === 2) faces.push('west');
        else faces.push('west', 'east');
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
    for (ri = 0; ri < rooms.length; ri++) {
      var rm = rooms[ri];
      if (rm.theme !== 'garden') continue;
      for (y = rm.y0; y <= rm.y1; y++) for (x = rm.x0; x <= rm.x1; x++) {
        if (g[y][x] !== '.') continue;
        g[y][x] = (x === rm.door.x || y === rm.door.y) ? ',' : '~';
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
    var props, pi;
    for (ri = 0; ri < rooms.length; ri++) {
      props = THEME_PROPS[rooms[ri].theme] || [];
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
    var prints = [];
    var x0p = lobby.door.x, x1p = 13;
    var xa = Math.min(x0p, x1p), xb = Math.max(x0p, x1p);
    for (x = xa; x <= xb; x++) prints.push([x, 20]);
    for (y = 19; y >= 10; y--) prints.push([13, y]);
    xa = Math.min(13, director.door.x); xb = Math.max(13, director.door.x);
    for (x = (director.door.x >= 13 ? xa : xb); director.door.x >= 13 ? x <= xb : x >= xa; x += (director.door.x >= 13 ? 1 : -1)) {
      if (!(x === 13 && prints.length && prints[prints.length - 1][0] === 13 && prints[prints.length - 1][1] === 10)) prints.push([x, 10]);
    }
    prints.push([director.door.x, 9]);

    return {
      rows: rows, zones: zones, gateCfg: gateCfg, decals: decals, prints: prints,
      bossNeed: bossNeed, portals: portals, powerups: powerups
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
          levelId: 'random', levelName: '怪盗随机迷宫', seed: requested, mutator: mutator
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
        levelId: 'manor', levelName: '迷雾古堡', seed: 0, mutator: mutator
      }, {
        portals: MANOR_PORTALS,
        powerups: MANOR_POWERUPS
      });
    }
    if (level.id === 'clockwork') {
      return parseLayout(CLOCKWORK_ROWS, CLOCKWORK_ZONES, CLOCKWORK_GATES, CLOCKWORK_DECALS, CLOCKWORK_PRINTS, {
        levelId: 'clockwork', levelName: '暗夜钟楼', seed: 0, mutator: mutator
      }, {
        portals: CLOCKWORK_PORTALS,
        powerups: CLOCKWORK_POWERUPS
      });
    }
    return parseLayout(ROWS, ZONES, GATES, DECALS, PRINTS, {
      levelId: 'asylum', levelName: '经典疯人院', seed: 0, mutator: mutator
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
