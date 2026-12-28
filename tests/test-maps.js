/* 地图引擎测试：node tests/test-maps.js
 * 覆盖全部 4 关 × 4 种变异规则 + 50 个随机种子 × 4 种变异规则。
 * 无第三方依赖。退出码 0 表示全部通过。 */
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var EG = require('../js/map.js');

var failed = 0;
var passed = 0;
var VALID_STYLES = {
  lobby: 1, ward: 1, pharmacy: 1, library: 1, kitchen: 1,
  basement: 1, garden: 1, director: 1, archive: 1, corridor: 1
};
var VALID_POWERS = { shield: 1, radar: 1, boots: 1 };
var MUTATOR_IDS = ['standard', 'treasure', 'stealth', 'blitz'];

function check(cond, msg) {
  if (cond) {
    passed++;
    return;
  }
  failed++;
  console.error('FAIL: ' + msg);
}

function gemValue(map) {
  var n = 0, i, t;
  for (i = 0; i < map.ents.length; i++) {
    t = map.ents[i].type;
    if (t === 'gem') n++;
    else if (t === 'chest') n += 2;
  }
  return n;
}

function nonBossGemValue(map) {
  var n = 0, i, e, z;
  for (i = 0; i < map.ents.length; i++) {
    e = map.ents[i];
    z = map.zoneOf[e.ty * map.w + e.tx];
    if (z >= 0 && map.zones[z] && map.zones[z].style === 'director') continue;
    if (e.type === 'gem') n++;
    else if (e.type === 'chest') n += 2;
  }
  return n;
}

function countType(map, type) {
  var n = 0, i;
  for (i = 0; i < map.ents.length; i++) if (map.ents[i].type === type) n++;
  return n;
}

function heavyZoneCount(map) {
  var n = 0, i;
  for (i = 0; i < map.zones.length; i++) if (map.zones[i].heavy) n++;
  return n;
}

function fingerprint(map) {
  var tiles = Array.prototype.join.call(map.tiles, ',');
  var solid = Array.prototype.join.call(map.solid, ',');
  var entParts = [];
  var i, e;
  for (i = 0; i < map.ents.length; i++) {
    e = map.ents[i];
    var extra = '';
    if (e.type === 'portal') extra = ':' + e.pairId + '->' + e.targetX + ',' + e.targetY;
    else if (e.type === 'powerup') extra = ':' + e.power;
    else if (e.type === 'minion') {
      extra = ':' + e.patrolSpeed + '[' + (e.patrol || []).map(function (p) { return p.x + ',' + p.y; }).join(';') + ']';
    }
    entParts.push(e.id + extra);
  }
  var heavySig = map.zones.map(function (z) { return z.id + ':' + (z.heavy ? 1 : 0); }).join(',');
  return map.levelId + '#' + map.seed + '#' + map.mutator + '#' + map.bossNeed + '#' +
    heavySig + '#' + tiles + '#' + solid + '#' + entParts.join('|');
}

function walkableAt(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return false;
  var i = y * map.w + x;
  if (map.solid[i]) return false;
  if (map.tiles[i] === 0 || map.tiles[i] === 2) return false;
  return true;
}

/* 独立 BFS，不调用 EG.validateMap，避免和生成器共用同一套判定 */
function reachable(map) {
  var w = map.w, h = map.h;
  var sx = Math.floor(map.start.x), sy = Math.floor(map.start.y);
  var reach = new Uint8Array(w * h);
  if (!walkableAt(map, sx, sy)) return reach;
  var q = [sy * w + sx], qi = 0, nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  reach[q[0]] = 1;
  while (qi < q.length) {
    var c = q[qi++], cx = c % w, cy = (c / w) | 0, k;
    for (k = 0; k < 4; k++) {
      var nx = cx + nb[k][0], ny = cy + nb[k][1];
      if (!walkableAt(map, nx, ny)) continue;
      var ni = ny * w + nx;
      if (reach[ni]) continue;
      reach[ni] = 1;
      q.push(ni);
    }
  }
  return reach;
}

function beforeBossReach(map) {
  var w = map.w, h = map.h;
  var blocked = new Uint8Array(w * h);
  var g8 = map.gates && map.gates['8'];
  var i;
  if (g8) for (i = 0; i < g8.tiles.length; i++) blocked[g8.tiles[i].ty * w + g8.tiles[i].tx] = 1;
  var reach = new Uint8Array(w * h);
  var sx = Math.floor(map.start.x), sy = Math.floor(map.start.y);
  if (!walkableAt(map, sx, sy) || blocked[sy * w + sx]) return reach;
  var q = [sy * w + sx], qi = 0, nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  reach[q[0]] = 1;
  while (qi < q.length) {
    var c = q[qi++], cx = c % w, cy = (c / w) | 0, k;
    for (k = 0; k < 4; k++) {
      var nx = cx + nb[k][0], ny = cy + nb[k][1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      var ni = ny * w + nx;
      if (reach[ni] || blocked[ni] || !walkableAt(map, nx, ny)) continue;
      reach[ni] = 1;
      q.push(ni);
    }
  }
  return reach;
}

function preBossGemValue(map) {
  var reach = beforeBossReach(map);
  var w = map.w, n = 0, i, e, k;
  var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (i = 0; i < map.ents.length; i++) {
    e = map.ents[i];
    if (e.type === 'gem') {
      if (reach[e.ty * w + e.tx]) n++;
    } else if (e.type === 'chest') {
      var ok = !!reach[e.ty * w + e.tx];
      for (k = 0; k < 4 && !ok; k++) {
        var ax = e.tx + nb[k][0], ay = e.ty + nb[k][1];
        if (ax >= 0 && ay >= 0 && ax < map.w && ay < map.h && reach[ay * w + ax]) ok = true;
      }
      if (ok) n += 2;
    }
  }
  return n;
}

function countProps(map) {
  var n = 0, i;
  for (i = 0; i < map.ents.length; i++) if (map.ents[i].type.indexOf('prop:') === 0) n++;
  return n;
}

function hasHospital(map) {
  var i, t;
  for (i = 0; i < map.ents.length; i++) {
    t = map.ents[i].type;
    if (t === 'prop:bed' || t === 'prop:wheelchair' || t === 'prop:iv') return true;
  }
  return false;
}

function signsSpeak(map) {
  var i, e, n = 0, any = false;
  for (i = 0; i < map.ents.length; i++) {
    e = map.ents[i];
    if (e.type !== 'sign') continue;
    n++;
    if (!e.text || e.text.length < 8) return false;
    if (e.text.indexOf(String(map.bossNeed)) >= 0 || e.text.indexOf('传送') >= 0 || e.text.indexOf('宝石') >= 0) any = true;
  }
  return n >= 1 && any;
}

function structArch(map) {
  function open(x, y) {
    var t = map.tiles[y * 36 + x];
    return t !== 0 && t !== 2;
  }
  var both14 = open(14, 13) && open(14, 16);
  var t18 = map.tiles[14 * 36 + 18];
  if (both14) return 1;
  if (!open(13, 15) && (t18 === 3 || t18 === 4)) return 2;
  if (open(13, 15)) return 0;
  return -1;
}

function adjacentReachable(map, reach, tx, ty) {
  var w = map.w;
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return false;
  if (reach[ty * w + tx]) return true;
  var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]], k;
  for (k = 0; k < 4; k++) {
    var nx = tx + nb[k][0], ny = ty + nb[k][1];
    if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
    if (reach[ny * w + nx]) return true;
  }
  return false;
}

function assertSolvable(map, label, gemMargin, expectMutator) {
  check(map.w === 36 && map.h === 30, label + ' 尺寸 36×30');
  check(map.tiles.length === 36 * 30 && map.solid.length === 36 * 30, label + ' 网格长度');
  check(!!map.start, label + ' 有出生点');
  check(map.zones && map.zones.length >= 2, label + ' 有区域');
  check(map.zones[map.zones.length - 1].style === 'corridor', label + ' 走廊在区域表末尾');
  check(map.gates && map.gates['8'] && map.gates['8'].cfg && map.gates['8'].cfg.boss, label + ' 有 Boss 门');
  check(map.bossNeed === map.gates['8'].cfg.need, label + ' bossNeed 等于 8 号门');
  check(map.spawns && map.spawns.length === 4, label + ' 四个出生点');
  if (expectMutator) check(map.mutator === expectMutator, label + ' mutator=' + expectMutator);
  check(EG.validateMap(map) === true, label + ' validateMap 通过');

  var reach = reachable(map);
  var sx = Math.floor(map.start.x), sy = Math.floor(map.start.y);
  check(reach[sy * map.w + sx] === 1, label + ' 出生点可走');

  var badStyle = 0, ti2;
  for (ti2 = 0; ti2 < map.tiles.length; ti2++) {
    if (map.tiles[ti2] === 2) {
      if (!VALID_STYLES[map.wallStyle[ti2]]) badStyle++;
    } else if (map.tiles[ti2] !== 0) {
      if (!VALID_STYLES[map.floorStyle[ti2]]) badStyle++;
    }
  }
  check(badStyle === 0, label + ' 所有地面与墙体风格合法（非法 ' + badStyle + '）');

  var id, ti, trapped = 0, blockedDoor = 0;
  var gateOrExit = new Uint8Array(map.w * map.h);
  for (id in map.gates) {
    var g = map.gates[id];
    check(g.cfg && typeof g.cfg.q === 'number', label + ' 门 ' + id + ' 有题目配置');
    for (ti = 0; ti < g.tiles.length; ti++) {
      var t = g.tiles[ti];
      gateOrExit[t.ty * map.w + t.tx] = 1;
      var left = t.tx > 0 && map.tiles[t.ty * map.w + t.tx - 1] === 2;
      var right = t.tx < map.w - 1 && map.tiles[t.ty * map.w + t.tx + 1] === 2;
      var up = t.ty > 0 && map.tiles[(t.ty - 1) * map.w + t.tx] === 2;
      var down = t.ty < map.h - 1 && map.tiles[(t.ty + 1) * map.w + t.tx] === 2;
      if (left && right) check(t.dir === 'x', label + ' 门 ' + id + ' 横向 dir=x @' + t.tx + ',' + t.ty);
      else {
        check(t.dir === 'y', label + ' 门 ' + id + ' 纵向 dir=y @' + t.tx + ',' + t.ty);
        check(up && down, label + ' 门 ' + id + ' 纵向两侧是墙 @' + t.tx + ',' + t.ty);
      }
      if (!reach[t.ty * map.w + t.tx]) blockedDoor++;
    }
  }
  check(blockedDoor === 0, label + ' 每扇门都能走到（堵住 ' + blockedDoor + '）');

  var i, e, dupPos = 0, entPos = {};
  var portalsByPair = {}, badPortal = 0, portalInBoss = 0;
  var badPowerup = 0;
  var portalTiles = new Uint8Array(map.w * map.h);

  for (i = 0; i < map.ents.length; i++) {
    e = map.ents[i];
    var pk = e.tx + ',' + e.ty;
    if (entPos[pk]) dupPos++;
    entPos[pk] = 1;
    var idx = e.ty * map.w + e.tx;
    if (e.type === 'exit') gateOrExit[idx] = 1;
    if (e.type === 'gem' || e.type === 'chest' || e.type === 'minion' || e.type === 'patient' || e.type === 'boss' || e.type === 'exit') {
      if (!adjacentReachable(map, reach, e.tx, e.ty)) trapped++;
    }
    if (e.type === 'portal') {
      portalTiles[idx] = 1;
      if (e.solid || !walkableAt(map, e.tx, e.ty) || !reach[idx]) badPortal++;
      if (e.pairId !== 'A' && e.pairId !== 'B') badPortal++;
      if (e.id !== 'portal_' + e.tx + '_' + e.ty) badPortal++;
      var pz = map.zoneOf[idx];
      if (pz >= 0 && map.zones[pz] && map.zones[pz].style === 'director') portalInBoss++;
      if (!portalsByPair[e.pairId]) portalsByPair[e.pairId] = [];
      portalsByPair[e.pairId].push(e);
    }
    if (e.type === 'powerup') {
      if (e.solid || !walkableAt(map, e.tx, e.ty) || !reach[idx]) badPowerup++;
      if (!VALID_POWERS[e.power]) badPowerup++;
      if (e.id !== 'powerup_' + e.tx + '_' + e.ty) badPowerup++;
    }
  }
  check(dupPos === 0, label + ' 无重复坐标实体（重复 ' + dupPos + '）');
  check(trapped === 0, label + ' 没有被困的宝石/箱子/敌人/出口（' + trapped + '）');
  check(badPortal === 0, label + ' 所有传送阵非实心且可达（异常 ' + badPortal + '）');
  check(portalInBoss === 0, label + ' 传送阵不跳过 Boss 门进入院长室（违规 ' + portalInBoss + '）');
  check(badPowerup === 0, label + ' 所有道具非实心、可达且 ID/类型规范（异常 ' + badPowerup + '）');

  var badPair = 0;
  for (var pid in portalsByPair) {
    var pair = portalsByPair[pid];
    if (pair.length !== 2) { badPair++; continue; }
    if (pair[0].targetX !== pair[1].x || pair[0].targetY !== pair[1].y) badPair++;
    if (pair[1].targetX !== pair[0].x || pair[1].targetY !== pair[0].y) badPair++;
    if (pair[0].tx === pair[1].tx && pair[0].ty === pair[1].ty) badPair++;
  }
  check(badPair === 0, label + ' 传送阵严格成对且双向坐标一致（异常 ' + badPair + '）');

  var spawnTiles = new Uint8Array(map.w * map.h);
  var seen = {}, s;
  for (s = 0; s < map.spawns.length; s++) {
    var spx = Math.floor(map.spawns[s].x), spy = Math.floor(map.spawns[s].y);
    check(walkableAt(map, spx, spy), label + ' 出生点 ' + s + ' 可走 (' + spx + ',' + spy + ')');
    check(Math.max(Math.abs(spx - sx), Math.abs(spy - sy)) <= 2, label + ' 出生点 ' + s + ' 在起点两格内');
    check(!seen[spx + ',' + spy], label + ' 出生点 ' + s + ' 不重叠');
    seen[spx + ',' + spy] = 1;
    spawnTiles[spy * map.w + spx] = 1;
  }

  /* 严格独立校验每一个小兵的巡逻路线与速度 */
  var badPatrol = 0;
  var expectedSpeed = map.mutator === 'stealth' ? 1.25 : 0.95;
  for (i = 0; i < map.ents.length; i++) {
    e = map.ents[i];
    if (e.type !== 'minion') continue;
    if (e.solid || map.solid[e.ty * map.w + e.tx]) badPatrol++;
    if (e.patrolSpeed !== expectedSpeed) badPatrol++;
    if (!Array.isArray(e.patrol) || e.patrol.length < 2 || e.patrol.length > 4) {
      badPatrol++;
      continue;
    }
    var seenWp = {}, sameX = true, sameY = true, includesSelf = false;
    var x0 = Math.floor(e.patrol[0].x), y0 = Math.floor(e.patrol[0].y);
    for (var pi = 0; pi < e.patrol.length; pi++) {
      var wp = e.patrol[pi];
      var wx = Math.floor(wp.x), wy = Math.floor(wp.y);
      var widx = wy * map.w + wx;
      if (wp.x !== wx + 0.5 || wp.y !== wy + 0.5) badPatrol++;
      if (!walkableAt(map, wx, wy) || !reach[widx]) badPatrol++;
      if (gateOrExit[widx] || portalTiles[widx] || spawnTiles[widx]) badPatrol++;
      if (seenWp[wx + ',' + wy]) badPatrol++;
      seenWp[wx + ',' + wy] = 1;
      if (wx === e.tx && wy === e.ty) includesSelf = true;
      if (wx !== x0) sameX = false;
      if (wy !== y0) sameY = false;
      if (pi > 0) {
        var prevX = Math.floor(e.patrol[pi - 1].x), prevY = Math.floor(e.patrol[pi - 1].y);
        if (Math.abs(wx - prevX) + Math.abs(wy - prevY) !== 1) badPatrol++;
      }
    }
    if ((!sameX && !sameY) || !includesSelf) badPatrol++;
  }
  check(badPatrol === 0, label + ' 所有小兵巡逻点 2..4 格直线可行走且无阻挡（异常 ' + badPatrol + '）');

  check(countType(map, 'boss') === 1, label + ' 一个 Boss');
  check(countType(map, 'exit') === 1, label + ' 一个出口');

  var gems = gemValue(map);
  var outsideGems = nonBossGemValue(map);
  check(gems >= map.bossNeed + gemMargin, label + ' 宝石 ' + gems + ' >= bossNeed ' + map.bossNeed + ' + ' + gemMargin);
  check(outsideGems >= map.bossNeed, label + ' Boss 门外可收集宝石 ' + outsideGems + ' >= bossNeed ' + map.bossNeed);
  var preBoss = preBossGemValue(map);
  check(preBoss >= map.bossNeed, label + ' 不穿过 8 号门可收集 ' + preBoss + ' >= bossNeed ' + map.bossNeed);
  var preReach = beforeBossReach(map);
  var portalPastBoss = 0;
  for (i = 0; i < map.ents.length; i++) {
    e = map.ents[i];
    if (e.type === 'portal' && !preReach[e.ty * map.w + e.tx]) portalPastBoss++;
  }
  check(portalPastBoss === 0, label + ' 传送阵不在 8 号门之后（' + portalPastBoss + '）');

  var d;
  for (d = 0; d < map.decals.length; d++) {
    var dec = map.decals[d];
    if (dec.t === 'prints') {
      check(isFinite(dec.x) && isFinite(dec.y) && isFinite(dec.x1) && isFinite(dec.y1), label + ' 脚印坐标不是 NaN');
      check(dec.x !== dec.x1 || dec.y !== dec.y1, label + ' 脚印有实际步幅');
    }
    if (dec.t === 'rug') check(isFinite(dec.x0) && isFinite(dec.y0) && isFinite(dec.x1) && isFinite(dec.y1), label + ' 地毯坐标完整');
  }
  return gems;
}

function hasFields(map) {
  return map && map.tiles && map.zoneOf && map.zones && map.floorStyle && map.wallStyle &&
    map.solid && map.ents && map.gates && map.start && map.decals &&
    map.levelId && map.levelName && typeof map.seed === 'number' &&
    typeof map.mutator === 'string' && typeof map.bossNeed === 'number' && map.spawns;
}

function assertMutatorsFor(levelId, seed, label) {
  var std = EG.parseMap(levelId, seed, { mutator: 'standard' });
  var trs = EG.parseMap(levelId, seed, { mutator: 'treasure' });
  var stl = EG.parseMap(levelId, seed, { mutator: 'stealth' });
  var blz = EG.parseMap(levelId, seed, { mutator: 'blitz' });

  assertSolvable(trs, label + '[treasure]', 6, 'treasure');
  assertSolvable(stl, label + '[stealth]', 6, 'stealth');
  assertSolvable(blz, label + '[blitz]', 6, 'blitz');

  check(countType(trs, 'chest') > countType(std, 'chest'), label + ' treasure 宝箱增加');
  check(countType(trs, 'powerup') > countType(std, 'powerup'), label + ' treasure 道具增加');
  check(gemValue(trs) > gemValue(std), label + ' treasure 总宝石收益增加');
  var gold = 0, gi;
  for (gi = 0; gi < trs.ents.length; gi++) if (trs.ents[gi].type === 'chest' && trs.ents[gi].golden) gold++;
  check(gold === 2, label + ' treasure 恰好 2 个金箱（' + gold + '）');
  check(trs.mutatorMeta && trs.mutatorMeta.id === 'treasure' && trs.mutatorMeta.goldenChests === 2, label + ' treasure mutatorMeta');
  check(stl.mutatorMeta && stl.mutatorMeta.ambushBonusGems === 1 && stl.mutatorMeta.speedScale === 1, label + ' stealth mutatorMeta');
  check(blz.mutatorMeta && blz.mutatorMeta.speedScale === 1.12 && blz.mutatorMeta.cdScale === 0.8 && blz.mutatorMeta.goldenChests === 0, label + ' blitz mutatorMeta');

  check(heavyZoneCount(stl) > heavyZoneCount(std), label + ' stealth 浓雾范围扩大');
  check(countType(stl, 'minion') >= countType(std, 'minion') + 2, label + ' stealth 增加巡逻小兵');

  var expectedBlitz = Math.max(12, Math.round(std.bossNeed * 0.7));
  check(blz.bossNeed === expectedBlitz && blz.bossNeed < std.bossNeed && blz.bossNeed >= 12,
    label + ' blitz bossNeed ' + blz.bossNeed + ' === ' + expectedBlitz);

  /* 确定性：同参数二次解析完全一致 */
  check(fingerprint(trs) === fingerprint(EG.parseMap(levelId, seed, { mutator: 'treasure' })), label + ' treasure 确定性');
  check(fingerprint(stl) === fingerprint(EG.parseMap(levelId, seed, { mutator: 'stealth' })), label + ' stealth 确定性');
  check(fingerprint(blz) === fingerprint(EG.parseMap(levelId, seed, { mutator: 'blitz' })), label + ' blitz 确定性');
}

/* ---------- 1. 元数据与向后兼容校验 ---------- */
console.log('EG.LEVELS   = ' + EG.LEVELS.map(function (l) { return l.id + '/' + l.badge; }).join(', '));
console.log('EG.MUTATORS = ' + EG.MUTATORS.map(function (m) { return m.id + '/' + m.name; }).join(', '));

check(EG.LEVELS.length === 4, '四个关卡');
check(EG.LEVELS[0].id === 'asylum' && EG.LEVELS[0].name === '经典疯人院' && EG.LEVELS[0].random === false && EG.LEVELS[0].badge === '经典', '关卡 1 元数据');
check(EG.LEVELS[0].desc === '原版经典地图，9 大主题房间与迷雾走廊', '关卡 1 描述');
check(EG.LEVELS[1].id === 'manor' && EG.LEVELS[1].name === '迷雾古堡' && EG.LEVELS[1].badge === '多路' && EG.LEVELS[1].random === false, '关卡 2 元数据');
check(EG.LEVELS[2].id === 'clockwork' && EG.LEVELS[2].name === '暗夜钟楼' && EG.LEVELS[2].random === false && !!EG.LEVELS[2].badge, '关卡 3 元数据');
check(EG.LEVELS[3].id === 'random' && EG.LEVELS[3].name === '怪盗随机迷宫' && EG.LEVELS[3].random === true && EG.LEVELS[3].badge === '随机', '关卡 4 元数据');

check(Array.isArray(EG.MUTATORS) && EG.MUTATORS.length === 4, '四个变异规则');
check(EG.MUTATORS[0].id === 'standard' && EG.MUTATORS[0].name === '标准冒险' && EG.MUTATORS[0].desc === '均衡的宝石、巡逻小兵与道具配置', 'Mutator 1 元数据');
check(EG.MUTATORS[1].id === 'treasure' && EG.MUTATORS[1].name === '宝箱狂欢' && EG.MUTATORS[1].desc === '更多宝箱与道具，探索收益翻倍', 'Mutator 2 元数据');
check(EG.MUTATORS[2].id === 'stealth' && EG.MUTATORS[2].name === '暗影潜行' && EG.MUTATORS[2].desc === '迷雾更浓、巡逻小兵更活跃，潜行绕背更刺激', 'Mutator 3 元数据');
check(EG.MUTATORS[3].id === 'blitz' && EG.MUTATORS[3].name === '极速夺宝' && EG.MUTATORS[3].desc === '大门宝石需求降低，快节奏极速闯关', 'Mutator 4 元数据');

check(EG.MAP && EG.MAP.ROWS && EG.MAP.ZONES && EG.MAP.GATES, 'EG.MAP 仍指向经典疯人院');
check(EG.MAP.ROWS.length === 30 && EG.MAP.ROWS[0].length === 36, '经典地图行宽');
check(EG.MAP.GATES['8'].need === 20 && EG.MAP.GATES['8'].boss === true, '经典 Boss 门配置');

/* ---------- 2. 关卡 1：经典疯人院 ---------- */
var classic = EG.parseMap();
check(hasFields(classic), '默认 parseMap() 字段齐全');
check(classic.levelId === 'asylum' && classic.levelName === '经典疯人院' && classic.seed === 0 && classic.mutator === 'standard', '默认是经典疯人院 standard 且种子为 0');
check(classic.bossNeed === 20, '经典 bossNeed 20');
check(classic.start.x === 5.5 && classic.start.y === 24.5, '经典出生点仍是 (5.5, 24.5)');
check(classic.zones === EG.MAP.ZONES, '经典区域对象保持原引用');
check(EG.parseMap('no-such-level').levelId === 'asylum', '未知关卡退回经典');
check(EG.parseMap('asylum', 0, { mutator: 'no-such-mut' }).mutator === 'standard', '未知 mutator 退回 standard');
check(EG.parseMap('asylum', 4242).seed === 0, '固定图种子恒为 0');

var asylumGems = assertSolvable(classic, '经典疯人院', 6, 'standard');
check(asylumGems === 47, '经典疯人院原版宝石数完整保留（实际 ' + asylumGems + '）');
check(countType(classic, 'powerup') >= 2 && countType(classic, 'powerup') <= 3, '经典疯人院 2-3 个开阔道具');
assertMutatorsFor('asylum', 0, '经典疯人院');
console.log('asylum    gems=' + asylumGems + ' bossNeed=' + classic.bossNeed +
  ' minions=' + countType(classic, 'minion') + ' portals=' + countType(classic, 'portal') +
  ' powerups=' + countType(classic, 'powerup') + ' rooms=' + classic.zones.length);

/* ---------- 3. 关卡 2：迷雾古堡 ---------- */
var manor = EG.parseMap('manor');
check(hasFields(manor), '古堡字段齐全');
check(manor.levelId === 'manor' && manor.levelName === '迷雾古堡' && manor.seed === 0 && manor.mutator === 'standard', '古堡元数据');
check(manor.bossNeed === 20, '古堡 bossNeed 20');
var manorGems = assertSolvable(manor, '迷雾古堡', 6, 'standard');
check(manorGems >= 30, '古堡宝石不少于 30（实际 ' + manorGems + '）');
check(countType(manor, 'patient') === 2, '古堡两个病人');
check(countType(manor, 'sign') === 2, '古堡两个路牌');
check(countType(manor, 'portal') >= 2 && countType(manor, 'portal') <= 4, '古堡有 1-2 对传送阵');
check(countType(manor, 'powerup') >= 3, '古堡至少 3 个道具');
check(manor.start.x > 12 && manor.start.x < 24 && manor.start.y > 22 && manor.start.y < 28, '古堡出生在底部中央门厅');
check(manor.floorStyle[3 * 36 + 2] === 'garden' && manor.floorStyle[3 * 36 + 28] === 'garden', '西东花园');
var heavyGarden = false, heavyBase = false, zi;
for (zi = 0; zi < manor.zones.length; zi++) {
  if (manor.zones[zi].style === 'garden' && manor.zones[zi].heavy) heavyGarden = true;
  if (manor.zones[zi].style === 'basement' && manor.zones[zi].heavy) heavyBase = true;
}
check(heavyGarden && heavyBase, '古堡花园和地窖是浓雾区');
check(manor.gates['1'].tiles.length === 2 && manor.gates['1'].cfg.q === 2, '门厅双扉');
check(manor.gates['8'].tiles.length === 1 && manor.gates['8'].cfg.need === 20, '城主大门');
var manorDecal = { medallion: 0, rug: 0, stain: 0, prints: 0, mat: 0 };
manor.decals.forEach(function (d) { if (manorDecal[d.t] != null) manorDecal[d.t]++; });
check(manorDecal.medallion >= 1 && manorDecal.rug >= 1 && manorDecal.stain >= 1 && manorDecal.prints >= 1 && manorDecal.mat >= 1, '古堡装饰种类齐全');
assertMutatorsFor('manor', 0, '迷雾古堡');
console.log('manor     gems=' + manorGems + ' bossNeed=' + manor.bossNeed +
  ' minions=' + countType(manor, 'minion') + ' portals=' + countType(manor, 'portal') +
  ' powerups=' + countType(manor, 'powerup') + ' chests=' + countType(manor, 'chest') +
  ' gates=' + Object.keys(manor.gates).length);

/* ---------- 4. 关卡 3：暗夜钟楼 ---------- */
var clockwork = EG.parseMap('clockwork');
check(hasFields(clockwork), '钟楼字段齐全');
check(clockwork.levelId === 'clockwork' && clockwork.levelName === '暗夜钟楼' && clockwork.seed === 0 && clockwork.mutator === 'standard', '钟楼元数据');
check(clockwork.bossNeed === 20, '钟楼 bossNeed 20');
var cwGems = assertSolvable(clockwork, '暗夜钟楼', 16, 'standard');
check(cwGems >= 36, '钟楼总宝石数 >= 36（实际 ' + cwGems + '）');
check(countType(clockwork, 'portal') === 4, '钟楼 2 对共 4 个传送阵');
check(countType(clockwork, 'powerup') >= 3, '钟楼至少 3 个道具');
check(countType(clockwork, 'minion') >= 6, '钟楼巡逻守卫数量充足');
check(countType(clockwork, 'patient') === 2, '钟楼两个病人');
check(countType(clockwork, 'sign') === 2, '钟楼两个路牌');
check(Object.keys(clockwork.gates).length === 9, '钟楼 9 扇主题铁门');
check(clockwork.gates['1'].tiles.length === 2, '钟楼前厅对称双扉');
check(clockwork.gates['4'].tiles.length === 2, '钟摆大厅南北双门');
check(clockwork.gates['8'].tiles.length === 1 && clockwork.gates['8'].cfg.need === 20, '钟楼圣坛大门');
var cwDecal = { medallion: 0, rug: 0, stain: 0, prints: 0, mat: 0 };
clockwork.decals.forEach(function (d) { if (cwDecal[d.t] != null) cwDecal[d.t]++; });
check(cwDecal.medallion >= 2 && cwDecal.rug >= 1 && cwDecal.stain >= 2 && cwDecal.prints >= 1 && cwDecal.mat >= 1, '钟楼装饰种类齐全');
assertMutatorsFor('clockwork', 0, '暗夜钟楼');
console.log('clockwork gems=' + cwGems + ' bossNeed=' + clockwork.bossNeed +
  ' minions=' + countType(clockwork, 'minion') + ' portals=' + countType(clockwork, 'portal') +
  ' powerups=' + countType(clockwork, 'powerup') + ' chests=' + countType(clockwork, 'chest') +
  ' gates=' + Object.keys(clockwork.gates).length);

function tileSkel(map) {
  var s = '', i;
  for (i = 0; i < map.tiles.length; i++) s += (map.tiles[i] === 0 || map.tiles[i] === 2) ? '#' : '.';
  return s;
}
check(tileSkel(manor) !== tileSkel(clockwork), '古堡与钟楼走廊骨架不同');
check(manor.tiles[4 * 36 + 11] === 2 && clockwork.tiles[4 * 36 + 11] !== 0 && clockwork.tiles[4 * 36 + 11] !== 2, '钟楼竖井穿过古堡对应的墙');
check(!hasHospital(manor) && !hasHospital(clockwork), '古堡与钟楼没有病床、轮椅、输液架');
check(classic.levelTheme === 'asylum' && manor.levelTheme === 'manor' && clockwork.levelTheme === 'clockwork', '固定关卡 levelTheme');
check(manor.mutatorMeta && manor.mutatorMeta.id === 'standard' && manor.mutatorMeta.goldenChests === 0, '古堡 mutatorMeta');
check(signsSpeak(classic) && signsSpeak(manor) && signsSpeak(clockwork), '路牌写着本关提示');

/* ---------- 5. 关卡 4：怪盗随机迷宫（50 种子 × 4 变异规则） ---------- */
var sigs = {};
var lobbyXs = {};
var bossXs = {};
var styleSigs = {};
var gemSigs = {};
var portalSigs = {};
var s, mi, uniqueLayout = 0;
for (s = 1; s <= 50; s++) {
  var a = EG.parseMap('random', s);
  var b = EG.parseMap('random', s, { mutator: 'standard' });
  check(a.levelId === 'random' && a.levelName === '怪盗随机迷宫', '随机 ' + s + ' 名称');
  check(a.seed === s && b.seed === s && a.mutator === 'standard', '随机 ' + s + ' 种子与默认 mutator');
  check(a.bossNeed >= 18 && a.bossNeed <= 20, '随机 ' + s + ' bossNeed ' + a.bossNeed);
  check(fingerprint(a) === fingerprint(b), '随机 ' + s + ' 两次生成一致');
  var g = assertSolvable(a, '随机种子 ' + s, 6, 'standard');
  check(countType(a, 'patient') >= 1 && countType(a, 'patient') <= 2, '随机 ' + s + ' 病人 1-2');
  check(countType(a, 'sign') === 2, '随机 ' + s + ' 两个路牌');
  check(countType(a, 'portal') >= 2, '随机 ' + s + ' 至少 1 对传送阵');
  check(countType(a, 'powerup') >= 3, '随机 ' + s + ' 至少 3 个道具');
  check(countType(a, 'minion') >= 4, '随机 ' + s + ' 至少 4 个巡逻小兵');
  check(a.start.y > 21 && a.start.y < 28, '随机 ' + s + ' 出生在底层');
  var boss = null, ei;
  for (ei = 0; ei < a.ents.length; ei++) if (a.ents[ei].type === 'boss') boss = a.ents[ei];
  check(boss && boss.ty < 8, '随机 ' + s + ' Boss 在顶层');

  /* 验证全部 4 个 mutator 在该种子下的可解性、规则效果与确定性 */
  assertMutatorsFor('random', s, '随机种子 ' + s);

  var centers = [[6, 4], [18, 4], [30, 4], [6, 14], [18, 14], [30, 14], [6, 24], [18, 24], [30, 24]];
  var styles = centers.map(function (c) { return a.floorStyle[c[1] * 36 + c[0]] || '?'; }).join(',');
  var gemKey = a.ents.filter(function (e) { return e.type === 'gem'; }).map(function (e) { return e.tx + ':' + e.ty; }).sort().join(';');
  var portalKey = a.ents.filter(function (e) { return e.type === 'portal'; }).map(function (e) { return e.pairId + '@' + e.tx + ',' + e.ty; }).sort().join(';');
  var layoutKey = styles + '|P' + a.start.x + ',' + a.start.y + '|K' + boss.tx + ',' + boss.ty;
  if (!sigs[layoutKey]) uniqueLayout++;
  sigs[layoutKey] = 1;
  lobbyXs[Math.floor(a.start.x)] = 1;
  bossXs[boss.tx] = 1;
  styleSigs[styles] = 1;
  gemSigs[gemKey] = 1;
  portalSigs[portalKey] = 1;
  if (s === 1 || s === 2 || s === 50) {
    console.log('random    seed=' + s + ' gems=' + g + ' bossNeed=' + a.bossNeed +
      ' portals=' + countType(a, 'portal') + ' powerups=' + countType(a, 'powerup') +
      ' minions=' + countType(a, 'minion') + ' lobby=(' + a.start.x + ',' + a.start.y + ') boss=(' + boss.tx + ',' + boss.ty + ')');
  }
}

check(Object.keys(lobbyXs).length >= 2, '不同种子的门厅位置有变化（' + Object.keys(lobbyXs).join(',') + '）');
check(Object.keys(bossXs).length >= 2, '不同种子的院长室位置有变化（' + Object.keys(bossXs).join(',') + '）');
check(Object.keys(styleSigs).length >= 10, '房间主题组合足够多样（' + Object.keys(styleSigs).length + '）');
check(Object.keys(gemSigs).length >= 20, '宝石分布足够多样（' + Object.keys(gemSigs).length + '）');
check(Object.keys(portalSigs).length >= 20, '传送阵分布足够多样（' + Object.keys(portalSigs).length + '）');
check(uniqueLayout >= 20, '布局签名足够多样（' + uniqueLayout + '）');

var archSeen = {};
var placedProps = {};
function noteProps(map) {
  var i, e;
  for (i = 0; i < map.ents.length; i++) {
    e = map.ents[i];
    if (e.type.indexOf('prop:') === 0) placedProps[e.type.slice(5)] = 1;
  }
}
noteProps(classic);
noteProps(manor);
noteProps(clockwork);
for (s = 1; s <= 60; s++) {
  var rm = EG.parseMap('random', s);
  var sa = structArch(rm);
  archSeen[sa] = (archSeen[sa] || 0) + 1;
  check(rm.layoutArchetype === sa && sa >= 0 && sa <= 2, '随机 ' + s + ' 骨架原型 ' + rm.layoutArchetype + '/' + sa);
  check(rm.levelTheme === 'asylum' || rm.levelTheme === 'manor' || rm.levelTheme === 'clockwork', '随机 ' + s + ' levelTheme ' + rm.levelTheme);
  var cg = 0, pc = 0, ei2, re;
  for (ei2 = 0; ei2 < rm.ents.length; ei2++) {
    re = rm.ents[ei2];
    if (re.type === 'gem' && rm.floorStyle[re.ty * 36 + re.tx] === 'corridor') cg++;
    if (re.type.indexOf('prop:') === 0) pc++;
  }
  check(cg >= 3 && cg <= 5, '随机 ' + s + ' 走廊宝石 ' + cg);
  check(pc >= 40, '随机 ' + s + ' 道具不少于 40（' + pc + '）');
  check(signsSpeak(rm), '随机 ' + s + ' 路牌文字');
  if (rm.levelTheme !== 'asylum') check(!hasHospital(rm), '随机 ' + s + ' 非疯人院主题无医院家具');
  noteProps(rm);
}
check(archSeen[0] && archSeen[1] && archSeen[2], '种子 1..60 覆盖三种走廊原型（' + JSON.stringify(archSeen) + '）');

var artSrc = fs.readFileSync(path.join(__dirname, '../js/art-props.js'), 'utf8');
var mapSrc = fs.readFileSync(path.join(__dirname, '../js/map.js'), 'utf8');
var tileSrc = fs.readFileSync(path.join(__dirname, '../js/art-tiles.js'), 'utf8');
check(mapSrc.indexOf('</script') < 0 && tileSrc.indexOf('</script') < 0 && artSrc.indexOf('</script') < 0, '地图脚本不含 script 结束标签');
['candelabra', 'armor', 'cauldron', 'organ', 'gear', 'clock', 'pendulum', 'workbench'].forEach(function (name) {
  check(artSrc.indexOf(name + ':') >= 0, '新道具已绘制 ' + name);
});
Object.keys(placedProps).forEach(function (name) {
  check(artSrc.indexOf(name + ':') >= 0, '已放置的道具有画面 ' + name);
});

/* ---------- 6. 纯净性 & 边界种子校验 ---------- */
var again = EG.parseMap();
check(again.levelId === 'asylum' && again.start.x === classic.start.x && fingerprint(again) === fingerprint(classic), '历经全部关卡与变异规则后经典图完全无污染');
check(EG.MAP.GATES['8'].need === 20, 'EG.MAP.GATES["8"].need 未被 blitz 污染');
check(heavyZoneCount(again) === 2, 'EG.MAP.ZONES 未被 stealth 污染');

var defRandom = EG.parseMap('random');
check(defRandom.seed === 1001 && defRandom.levelId === 'random' && defRandom.mutator === 'standard', '随机图默认种子 1001');
for (mi = 0; mi < MUTATOR_IDS.length; mi++) {
  assertSolvable(EG.parseMap('random', 1001, { mutator: MUTATOR_IDS[mi] }), '随机默认种子[' + MUTATOR_IDS[mi] + ']', 6, MUTATOR_IDS[mi]);
}

console.log('---');
console.log('passed=' + passed + ' failed=' + failed);
if (failed) {
  console.error(failed + ' assertion(s) failed');
  process.exit(1);
}
console.log('ALL PASSED');
assert.strictEqual(failed, 0);
