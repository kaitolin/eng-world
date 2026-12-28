/* 英语出题与生涯引擎测试：node tests/test-quiz.js
 * 无第三方依赖。退出码 0 表示全部通过。 */
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');

var failed = 0;
var passed = 0;

function check(cond, msg) {
  if (cond) {
    passed++;
    return;
  }
  failed++;
  console.error('FAIL: ' + msg);
}

function makeMockStorage() {
  var data = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    removeItem: function (k) { delete data[k]; },
    clear: function () { data = {}; },
    _raw: function () { return data; }
  };
}

function zhTokens(zh) {
  var raw = String(zh || '').replace(/[（(][^）)]*[）)]/g, '');
  return raw.split(/[；;，,、/\s]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
}

/* ==========================================================================
 * 1. 纯 Node 环境兼容性（无 window / localStorage / speechSynthesis）
 * ========================================================================== */
console.log('[1] Node dual-compatibility & guards');
check(typeof window === 'undefined', '初始 Node 环境无 window');
check(typeof localStorage === 'undefined', '初始 Node 环境无 localStorage');

var EG = require('../js/quiz.js');
check(!!EG && !!EG.Quiz, 'module.exports 暴露 EG.Quiz');
check(global.EG === EG && global.EG.Quiz === EG.Quiz, '同时挂到 global.EG.Quiz');

var Q = EG.Quiz;
check(Q.canSpeak() === false, 'Node 下 canSpeak() 安全返回 false');
check(Q.speak('hello') === false, 'Node 下 speak() 安全返回 false');
var threw = false;
try { Q.stopSpeak(); Q.save(); Q.init(); } catch (e) { threw = true; }
check(!threw, 'Node 下 stopSpeak / save / init 无 localStorage 也不报错');

/* 加载词库 js/words.js（words.js 使用 window.EG） */
global.window = global;
require('../js/words.js');
check(!!EG.WORDS && Array.isArray(EG.WORDS.books) && EG.WORDS.books.length >= 2, '成功加载 js/words.js 词库');

Q.init({ books: ['4a', '4b'] });
check(Q.pool().length >= 200, '4a+4b 词库加载正常（实际 ' + Q.pool().length + ' 词）');
check(Q.units().length === 12, '4a+4b 共 12 个单元');

/* ==========================================================================
 * 2. 100% 向后兼容接口检查
 * ========================================================================== */
console.log('[2] Backwards compatibility');
['setBooks', 'parseCustom', 'pool', 'units', 'pick', 'canDo', 'pickKind', 'make', 'next',
  'record', 'stat', 'mistakes', 'summary', 'resetStats', 'save', 'init', 'canSpeak', 'speak', 'stopSpeak',
  'stars', 'scoreAnswer', 'getProfile', 'evaluateRun'].forEach(function (fn) {
  check(typeof Q[fn] === 'function', 'Q.' + fn + ' 是函数');
});
check(Q.opts && typeof Q.opts.spell === 'boolean' && typeof Q.opts.listen === 'boolean' && typeof Q.opts.rate === 'number', 'Q.opts 结构保持不变');
check(Array.isArray(Q.books) && Array.isArray(Q.custom) && typeof Q.customText === 'string', 'Q.books / Q.custom / Q.customText 属性存在');
check(Array.isArray(Q.MEDALS) && Q.MEDALS.length === 8, 'Q.MEDALS 导出 8 枚勋章');

/* 自定义词表解析 */
var parsed = Q.parseCustom('# 注释行\n\napple|苹果|food|🍎\nbanana\t香蕉\tfood\t🍌\ncat  猫\ndog 狗\ninvalid_line_only\n');
check(parsed.n === 4 && parsed.bad === 1, 'parseCustom 兼容 |、Tab、双空格、中文分隔及错误行计数');
Q.setBooks(['custom']);
check(Q.pool().length === 4 && Q.units().length === 1 && Q.units()[0].id === 'custom', 'custom 词库切换正常');

/* 旧版存档兼容性（无 st 字段时迁移） */
var legacyStorage = makeMockStorage();
legacyStorage.setItem('egg-detective-words-v1', JSON.stringify({
  stats: {
    sport: { s: 3, o: 3, b: 0 },
    jump: { s: 2, o: 1, b: 1 }
  },
  opts: { spell: true, listen: false, rate: 1.0 },
  books: ['4a']
}));
global.localStorage = legacyStorage;
Q.init();
check(Q.books.length === 1 && Q.books[0] === '4a', 'init 恢复 books');
check(Q.opts.listen === false && Q.opts.rate === 1.0, 'init 恢复 opts');
check(Q.stat('sport').st === 3 && Q.stars('sport') === 3, '旧存档全对记录自动迁移 st=3 -> 3 星');
check(Q.stat('jump').st === 0 && Q.stars('jump') === 1, '旧存档含错题记录自动迁移 st=0 -> 1 星');

/* 恢复完整词库与默认设置 */
delete global.localStorage;
Q.opts = { spell: true, listen: true, rate: 0.9 };
Q.resetStats();
Q.setBooks(['4a', '4b']);

/* ==========================================================================
 * 3. 掌握星级 Q.stars(w) 与连对 streak (st) 追踪
 * ========================================================================== */
console.log('[3] Word mastery stars & streak tracking');
var wSport = Q.pool().filter(function (w) { return w.w === 'sport'; })[0];
var wJump = Q.pool().filter(function (w) { return w.w === 'jump'; })[0];
check(!!wSport && !!wJump, '能找到测试词 sport / jump');

check(Q.stars('sport') === 0 && Q.stars(wSport) === 0, '未学过单词 0 星');
check(Q.stars('') === 0 && Q.stars(null) === 0, '空参数安全返回 0 星');
check(Q.stat('sport').st === 0 && Q.stat('sport').s === 0, '未学过单词 stat 默认 {s:0,o:0,b:0,st:0}');

Q.record(wSport, false);
check(Q.stat('sport').s === 1 && Q.stat('sport').b === 1 && Q.stat('sport').st === 0, '首答错：s=1, b=1, st=0');
check(Q.stars('sport') === 1, '学过但未连对：1 星');

Q.record(wSport, true);
check(Q.stat('sport').o === 1 && Q.stat('sport').st === 1, '1 次答对：o=1, st=1');
check(Q.stars('sport') === 1, '仅答对 1 次仍为 1 星');

Q.record(wSport, true);
check(Q.stat('sport').o === 2 && Q.stat('sport').st === 2, '2 连对：o=2, st=2');
check(Q.stars('sport') === 2, 'o>=2 且 st>=1 -> 2 星');

Q.record(wSport, true);
check(Q.stat('sport').o === 3 && Q.stat('sport').st === 3, '3 连对：o=3, st=3');
check(Q.stars('sport') === 3, 'st>=3 且 o>=3 -> 3 星掌握');

Q.record(wSport, false);
check(Q.stat('sport').b === 2 && Q.stat('sport').st === 0, '答错后 st 立即归零');
check(Q.stars('sport') === 1, '连对中断后降回 1 星');

Q.record(wSport, true);
check(Q.stat('sport').o === 4 && Q.stat('sport').st === 1, '再次答对：o=4, st=1');
check(Q.stars('sport') === 2, '重新答对 1 次且 o>=2 -> 2 星');

Q.record(wSport, true);
Q.record(wSport, true);
check(Q.stat('sport').st === 3 && Q.stars('sport') === 3, '再次达成 3 连对恢复 3 星');

/* 全新词 1->2->3 星 */
Q.record(wJump, true); check(Q.stars(wJump) === 1, '新词对 1 次 = 1 星');
Q.record(wJump, true); check(Q.stars(wJump) === 2, '新词对 2 次 = 2 星');
Q.record(wJump, true); check(Q.stars(wJump) === 3, '新词对 3 次 = 3 星');

var sum = Q.summary();
check(sum.seen === 2 && sum.wrong === 1 && sum.mastered === 1 && sum.stars3 === 2, 'summary 统计兼容旧字段并包含 stars3');
check(Q.mistakes().length === 1 && Q.mistakes()[0].w === 'sport', 'mistakes() 返回有错题记录的单词');

/* ==========================================================================
 * 4. 分级出题 Q.next(kinds, list, tier)、近 10 词不重复 & Q.opts 尊重
 * ========================================================================== */
console.log('[4] Tiered selection, no-repeat-10 window & Q.opts toggles');
var ALL_KINDS = ['en2zh', 'zh2en', 'pic', 'listen', 'spell', 'fill', 'sort'];

/* 4a. 完整词库：任意连续 120 题中，绝不重复前 10 题的单词 */
Q.resetStats();
Q.setBooks(['4a', '4b']);
var tiers = ['easy', 'normal', 'hard', 'boss'];
var repeatViolations = 0;
var history = [];
for (var i = 0; i < 120; i++) {
  var q = Q.next(ALL_KINDS, null, tiers[i % tiers.length]);
  check(!!q && !!q.word && !!q.word.w, '第 ' + i + ' 题生成有效');
  var last10 = history.slice(Math.max(0, history.length - 10));
  if (last10.indexOf(q.word.w) >= 0) repeatViolations++;
  history.push(q.word.w);
}
check(repeatViolations === 0, '大词库连续 120 题绝不重复最近 10 词（违规 ' + repeatViolations + ' 次）');

/* 4b. 紧凑词库（12 词，刚超过 10）：连续 60 题绝不重复最近 10 词 */
var tightText = [];
for (var t = 1; t <= 12; t++) tightText.push('word' + String.fromCharCode(96 + t) + '|词' + t + '|thing|📦');
Q.parseCustom(tightText.join('\n'));
Q.setBooks(['custom']);
var tightHist = [], tightViol = 0;
for (var j = 0; j < 60; j++) {
  var qt = Q.next(['en2zh', 'zh2en'], null, 'normal');
  var prev10 = tightHist.slice(Math.max(0, tightHist.length - 10));
  if (prev10.indexOf(qt.word.w) >= 0) tightViol++;
  tightHist.push(qt.word.w);
}
check(tightViol === 0, '12 词小池连续 60 题绝不重复最近 10 词（违规 ' + tightViol + ' 次）');

/* 4c. 极小池（5 词 <= 10）：不崩溃且至少避免紧邻重复 */
Q.parseCustom('cat|猫|animal|🐱\ndog|狗|animal|🐶\npig|猪|animal|🐷\ncow|奶牛|animal|🐄\nbee|蜜蜂|animal|🐝');
Q.setBooks(['custom']);
var tinyPrev = '', tinyBackToBack = 0;
for (var k = 0; k < 25; k++) {
  var qTiny = Q.next(['en2zh', 'zh2en']);
  if (qTiny.word.w === tinyPrev) tinyBackToBack++;
  tinyPrev = qTiny.word.w;
}
check(tinyBackToBack === 0, '5 词极小池连续 25 题无紧邻重复');

/* 4d. tier 难度分布统计：easy vs hard vs boss */
Q.setBooks(['4a', '4b']);
Q.resetStats();
var fullPool = Q.pool();

/* 准备测试词状态：选 15 个词做错题（1 星），40 个词标为 3 星掌握 */
var mistakeSet = {}, masteredSet = {};
var mCount = 0, s3Count = 0;
for (var p = 0; p < fullPool.length; p++) {
  var pw = fullPool[p];
  if (!pw.p && pw.w.length >= 4 && pw.w.length <= 9 && mCount < 15) {
    Q.record(pw, false);
    Q.record(pw, false);
    mistakeSet[pw.w] = 1;
    mCount++;
  } else if (!pw.p && pw.w.length >= 6 && s3Count < 40) {
    Q.record(pw, true); Q.record(pw, true); Q.record(pw, true);
    masteredSet[pw.w] = 1;
    s3Count++;
  }
}

var easySimple = 0, easyRich = 0, easyLenSum = 0, easyLowStar = 0;
var N_SAMPLE = 240;
for (var e = 0; e < N_SAMPLE; e++) {
  var qe = Q.next(ALL_KINDS, null, 'easy');
  if (qe.kind === 'en2zh' || qe.kind === 'pic' || qe.kind === 'zh2en') easySimple++;
  else easyRich++;
  easyLenSum += qe.word.w.length;
  if (Q.stars(qe.word.w) <= 1) easyLowStar++;
}
check(easySimple / N_SAMPLE >= 0.70, 'easy 模式明显偏好简单题型（简单占比 ' + Math.round(easySimple * 100 / N_SAMPLE) + '%）');
check(easyLowStar / N_SAMPLE >= 0.85, 'easy 模式明显偏好 0-1 星词（占比 ' + Math.round(easyLowStar * 100 / N_SAMPLE) + '%）');

var hardRich = 0, hardMistakeHits = 0, hardMasteredHits = 0;
for (var h = 0; h < N_SAMPLE; h++) {
  var qh = Q.next(ALL_KINDS, null, 'hard');
  if (qh.kind === 'spell' || qh.kind === 'sort' || qh.kind === 'fill' || qh.kind === 'listen') hardRich++;
  if (mistakeSet[qh.word.w]) hardMistakeHits++;
  if (masteredSet[qh.word.w]) hardMasteredHits++;
}
check(hardRich / N_SAMPLE >= 0.65, 'hard 模式明显偏好高阶题型 spell/sort/fill/listen（占比 ' + Math.round(hardRich * 100 / N_SAMPLE) + '%）');
check(hardMistakeHits > hardMasteredHits, 'hard 模式错题词命中数(' + hardMistakeHits + ') > 已掌握3星词(' + hardMasteredHits + ')');

var bossRich = 0, bossMistakeHits = 0, bossMasteredHits = 0;
for (var b = 0; b < N_SAMPLE; b++) {
  var qb = Q.next(ALL_KINDS, null, 'boss');
  if (qb.kind === 'spell' || qb.kind === 'sort' || qb.kind === 'fill' || qb.kind === 'listen') bossRich++;
  if (mistakeSet[qb.word.w]) bossMistakeHits++;
  if (masteredSet[qb.word.w]) bossMasteredHits++;
}
check(bossRich / N_SAMPLE >= 0.68, 'boss 模式明显偏好高阶题型（占比 ' + Math.round(bossRich * 100 / N_SAMPLE) + '%）');
check(bossMistakeHits > bossMasteredHits, 'boss 模式错题词命中数(' + bossMistakeHits + ') > 已掌握3星词(' + bossMasteredHits + ')');

/* easy 偏好更短单词对比（控制组：同等 0 星的短词 vs 长词） */
var mixedLenWords = fullPool.filter(function (w) { return !w.p && (w.w.length <= 4 || w.w.length >= 8); });
Q.resetStats();
var easyAvgLen = 0, hardAvgLen = 0;
for (var ml = 0; ml < 160; ml++) {
  easyAvgLen += Q.next(['en2zh'], mixedLenWords, 'easy').word.w.length;
  hardAvgLen += Q.next(['en2zh'], mixedLenWords, 'hard').word.w.length;
}
easyAvgLen /= 160;
hardAvgLen /= 160;
check(easyAvgLen < hardAvgLen, 'easy 偏好短词（均长 ' + easyAvgLen.toFixed(2) + ' < hard 均长 ' + hardAvgLen.toFixed(2) + '）');

/* 无参 Q.next() 与自定义子列表 Q.next(kinds, list, tier) 边界测试 */
var qNoArgs = Q.next();
check(!!qNoArgs && !!qNoArgs.word && !!qNoArgs.kind, 'Q.next() 无参调用正常返回题目');
var subList3 = fullPool.slice(0, 3);
var qSub = Q.next(['sort', 'en2zh'], subList3, 'boss');
check(!!qSub && subList3.some(function (w) { return w.w === qSub.word.w; }), '传入小 list 时仅从该 list 出题');

/* 4e. 尊重 Q.opts.spell / Q.opts.listen 开关 */
Q.opts.spell = false;
var spellCountOff = 0;
for (var sp = 0; sp < 80; sp++) {
  if (Q.next(ALL_KINDS, null, 'boss').kind === 'spell') spellCountOff++;
}
check(spellCountOff === 0, 'Q.opts.spell=false 时 boss/hard 绝不出拼写题');
Q.opts.spell = true;

/* 模拟浏览器 speechSynthesis 验证 listen 开关与 Audio.duck 协同 */
var spokenText = '', duckedMs = 0;
global.window.speechSynthesis = {
  cancel: function () {},
  speak: function (u) { spokenText = u.text; },
  getVoices: function () { return []; }
};
global.SpeechSynthesisUtterance = function (t) { this.text = t; };
EG.Audio = { duck: function (ms) { duckedMs = ms; } };
check(Q.canSpeak() === true, '有 speechSynthesis 时 canSpeak()=true');
check(Q.speak('detective') === true && spokenText === 'detective' && duckedMs >= 1200, 'speak 正常朗读并触发 Audio.duck');
delete EG.Audio;
delete global.SpeechSynthesisUtterance;
Q.opts.listen = false;
var listenOffCount = 0;
for (var li = 0; li < 80; li++) {
  if (Q.next(ALL_KINDS, null, 'hard').kind === 'listen') listenOffCount++;
}
check(listenOffCount === 0, 'Q.opts.listen=false 时绝不出听音题');
Q.opts.listen = true;
var listenOnCount = 0;
for (var lo = 0; lo < 120; lo++) {
  if (Q.next(['listen', 'en2zh'], null, 'hard').kind === 'listen') listenOnCount++;
}
check(listenOnCount > 0, 'Q.opts.listen=true 且设备支持朗读时可正常出听音题（出现 ' + listenOnCount + ' 次）');
delete global.window.speechSynthesis;

/* ==========================================================================
 * 5. 干扰项唯一性、近义排重、同分类与近长度优先
 * ========================================================================== */
console.log('[5] Distractor uniqueness & quality');
Q.resetStats();
Q.setBooks(['4a', '4b']);

function checkQuestionOptions(q, label) {
  if (q.kind === 'sort') {
    check(q.chips && q.chips.length === 6, label + ' sort 有 6 个词片');
    var okN = 0, seenT = {}, seenZ = {}, badCats = {};
    q.chips.forEach(function (ch) {
      var tl = ch.text.trim().toLowerCase(), zl = ch.word.zh.trim().toLowerCase();
      check(!seenT[tl], label + ' sort 无重复英文: ' + tl);
      check(!seenZ[zl], label + ' sort 无重复中文: ' + zl);
      seenT[tl] = 1; seenZ[zl] = 1;
      if (ch.ok) okN++;
      else badCats[ch.word.c] = 1;
    });
    check(okN === 3, label + ' sort 恰好 3 个正确项');
    check(Object.keys(badCats).length === 3, label + ' sort 3 个干扰词来自 3 个不同分类');
    return;
  }
  if (!q.options || !q.options.length) return;
  check(q.options.length === 4, label + ' 有 4 个选项');
  var okCount = 0, seenText = {}, seenW = {}, seenZh = {}, allToks = [];
  q.options.forEach(function (o) {
    var tl = o.text.trim().toLowerCase();
    check(!seenText[tl], label + ' 选项文本无重复: ' + tl);
    seenText[tl] = 1;
    if (o.ok) okCount++;
    if (q.kind !== 'fill') {
      var wl = o.word.w.trim().toLowerCase();
      var zl = o.word.zh.trim().toLowerCase();
      check(!seenW[wl], label + ' 选项英文无重复: ' + wl);
      check(!seenZh[zl], label + ' 选项中文无重复: ' + zl);
      seenW[wl] = 1; seenZh[zl] = 1;
      var toks = zhTokens(o.word.zh);
      for (var a = 0; a < allToks.length; a++) {
        for (var x = 0; x < toks.length; x++) {
          check(allToks[a].indexOf(toks[x]) < 0, label + ' 选项中文义项不重叠: ' + toks[x]);
        }
      }
      allToks.push(toks);
    }
  });
  check(okCount === 1, label + ' 恰好 1 个正确答案');
}

for (var d = 0; d < 120; d++) {
  var qd = Q.next(['en2zh', 'zh2en', 'pic', 'fill', 'sort'], null, 'normal');
  checkQuestionOptions(qd, '随机题#' + d + '(' + qd.kind + ')');
}

/* 针对词库里真实的近义词对做压力测试（绝不同框） */
var trickyPairs = [
  ['real', 'true'],
  ['police', 'police officer'],
  ['wish', 'dream'],
  ['travel', 'trip'],
  ['feel', 'feeling']
];
var byWord = {};
Q.pool().forEach(function (w) { byWord[w.w] = w; });
trickyPairs.forEach(function (pair) {
  var wa = byWord[pair[0]], wb = byWord[pair[1]];
  if (!wa || !wb) return;
  var collided = 0;
  for (var r = 0; r < 20; r++) {
    ['en2zh', 'zh2en'].forEach(function (kd) {
      var qPair = Q.make(wa, kd);
      qPair.options.forEach(function (o) {
        if (!o.ok && o.word.w === wb.w) collided++;
      });
    });
  }
  check(collided === 0, '近义词对 ' + pair[0] + ' / ' + pair[1] + ' 绝不互作干扰项（碰撞 ' + collided + '）');
});

/* 同分类优先验证 */
var catWords = Q.pool().filter(function (w) {
  return ['transport', 'clothes', 'job', 'weather', 'place'].indexOf(w.c) >= 0 && !w.p;
});
var sameCatTotal = 0, totalDist = 0;
for (var cIdx = 0; cIdx < 80; cIdx++) {
  var cw = catWords[cIdx % catWords.length];
  var qc = Q.make(cw, cIdx % 2 === 0 ? 'en2zh' : 'zh2en');
  qc.options.forEach(function (o) {
    if (!o.ok) {
      totalDist++;
      if (o.word.c === cw.c) sameCatTotal++;
    }
  });
}
check(sameCatTotal / totalDist >= 0.85, '同分类干扰项占比 >= 85%（实际 ' + Math.round(sameCatTotal * 100 / totalDist) + '%）');

/* 近长度优先验证（同为 transport/place 类的短词 vs 长词） */
var wShort = byWord['car'];          /* len 3 */
var wLong = byWord['supermarket'];   /* len 11 */
var shortDistLen = 0, longDistLen = 0, nLenSample = 40;
for (var li2 = 0; li2 < nLenSample; li2++) {
  Q.make(wShort, 'zh2en').options.forEach(function (o) { if (!o.ok) shortDistLen += o.word.w.length; });
  Q.make(wLong, 'zh2en').options.forEach(function (o) { if (!o.ok) longDistLen += o.word.w.length; });
}
var avgShort = shortDistLen / (nLenSample * 3);
var avgLong = longDistLen / (nLenSample * 3);
check(avgShort < avgLong, '短词 car 干扰项均长(' + avgShort.toFixed(2) + ') < 长词 supermarket 干扰项均长(' + avgLong.toFixed(2) + ')');

/* ==========================================================================
 * 6. 连击、秒答与 Boss 暴击计分 Q.scoreAnswer
 * ========================================================================== */
console.log('[6] Combo, speedBonus, fever & Boss crit scoring');

var sBad = Q.scoreAnswer(false, 1200, 7, true);
check(sBad.ok === false && sBad.combo === 0 && sBad.fever === false && sBad.speedBonus === false &&
  sBad.crit === false && sBad.damage === 0 && sBad.bonusLabel === '', '答错重置所有连击与暴击字段');

var sNorm = Q.scoreAnswer(true, 5000, 0, false);
check(sNorm.ok === true && sNorm.combo === 1 && sNorm.fever === false && sNorm.speedBonus === false &&
  sNorm.crit === false && sNorm.damage === 0 && sNorm.bonusLabel === '', '普通慢答：combo=1, 无加成');

var sFastEdge0 = Q.scoreAnswer(true, 0, 0, false);
check(sFastEdge0.speedBonus === false, 'elapsedMs=0 不算秒答');

var sFastEdge3500 = Q.scoreAnswer(true, 3500, 0, false);
check(sFastEdge3500.speedBonus === true && sFastEdge3500.bonusLabel === '⚡ 秒答！', 'elapsedMs=3500 触发秒答');

var sFastEdge3501 = Q.scoreAnswer(true, 3501, 0, false);
check(sFastEdge3501.speedBonus === false && sFastEdge3501.bonusLabel === '', 'elapsedMs=3501 不触发秒答');

var sFever = Q.scoreAnswer(true, 5000, 2, false);
check(sFever.combo === 3 && sFever.fever === true && sFever.crit === false && sFever.damage === 0 &&
  sFever.bonusLabel === '🔥 灵感连击！', '普通题 3 连击触发 fever 灵感连击');

var sBossHit1 = Q.scoreAnswer(true, 5000, 0, true);
check(sBossHit1.combo === 1 && sBossHit1.crit === false && sBossHit1.damage === 1, 'Boss 战普通命中伤害=1');

var sBossFastLow = Q.scoreAnswer(true, 2000, 1, true);
check(sBossFastLow.combo === 2 && sBossFastLow.speedBonus === true && sBossFastLow.fever === false &&
  sBossFastLow.crit === false && sBossFastLow.damage === 1 && sBossFastLow.bonusLabel === '⚡ 秒答！',
  'Boss 战 combo=2 秒答不暴击，伤害=1');

var sBossCrit3 = Q.scoreAnswer(true, 5000, 2, true);
check(sBossCrit3.combo === 3 && sBossCrit3.fever === true && sBossCrit3.speedBonus === false &&
  sBossCrit3.crit === true && sBossCrit3.damage === 2 && sBossCrit3.bonusLabel === '⚡ 暴击 ×2！',
  'Boss 战 3 连击触发暴击伤害 ×2');

var sBossCombo4Slow = Q.scoreAnswer(true, 6000, 3, true);
check(sBossCombo4Slow.combo === 4 && sBossCombo4Slow.fever === true && sBossCombo4Slow.crit === false &&
  sBossCombo4Slow.damage === 1 && sBossCombo4Slow.bonusLabel === '🔥 灵感连击！',
  'Boss 战 combo=4 慢答不暴击，伤害=1');

var sBossCombo4Fast = Q.scoreAnswer(true, 2500, 3, true);
check(sBossCombo4Fast.combo === 4 && sBossCombo4Fast.fever === true && sBossCombo4Fast.speedBonus === true &&
  sBossCombo4Fast.crit === true && sBossCombo4Fast.damage === 2 && sBossCombo4Fast.bonusLabel === '⚡ 暴击 ×2！',
  'Boss 战 combo=4 且秒答触发暴击伤害 ×2');

var sBossCrit6 = Q.scoreAnswer(true, 8000, 5, true);
check(sBossCrit6.combo === 6 && sBossCrit6.crit === true && sBossCrit6.damage === 2, 'Boss 战 6 连击触发暴击伤害 ×2');

/* ==========================================================================
 * 7. 生涯档案持久化、勋章解锁与结算评级
 * ========================================================================== */
console.log('[7] Career profile persistence, medals & grade evaluation');

/* 校验 MEDALS 目录完整度 */
var expectedIds = ['first_win', 'perfect_acc', 'combo_5', 'combo_10', 'full_gems', 'speed_run', 'coop_star', 'boss_crusher'];
check(Q.MEDALS.map(function (m) { return m.id; }).join(',') === expectedIds.join(','), 'MEDALS 包含全部 8 枚指定勋章');
Q.MEDALS.forEach(function (m) {
  check(!!m.id && !!m.icon && !!m.name && !!m.desc, '勋章字段完整: ' + m.id);
});

var mockLS = makeMockStorage();
global.localStorage = mockLS;

var p0 = Q.getProfile();
check(p0.runs === 0 && p0.wins === 0 && p0.mpWins === 0 && p0.bestTimeSec === null &&
  p0.maxCombo === 0 && p0.totalRight === 0 && p0.totalWrong === 0 && p0.medals.length === 0,
  '初始生涯档案字段与默认值正确');

/* 边界校验：right=9 wrong=0 不解锁 perfect_acc；elapsedSec=181 不解锁 speed_run；bossHits=3 不解锁 boss_crusher */
var resEdge = Q.evaluateRun({
  elapsedSec: 181, gems: 20, gemTotal: 30, right: 9, wrong: 0, maxCombo: 4, bossHits: 3, isMp: false, win: true
});
check(resEdge.newMedals.length === 1 && resEdge.newMedals[0].id === 'first_win',
  '边界局仅解锁 first_win（未达 perfect_acc/speed_run/combo_5/boss_crusher/full_gems/coop_star）');

/* 清空重测完整进度线 */
mockLS.clear();

/* 第 1 局：单人 S 级完美极速全宝石通关 */
var r1 = Q.evaluateRun({
  elapsedSec: 150, gems: 32, gemTotal: 32, right: 18, wrong: 0, maxCombo: 6, bossHits: 4, isMp: false, win: true
});
check(r1.grade === 'S' && typeof r1.gradeTitle === 'string' && r1.gradeTitle.length > 0, '完美极速通关评为 S 级（' + r1.gradeTitle + '）');
var r1NewIds = r1.newMedals.map(function (m) { return m.id; });
['first_win', 'perfect_acc', 'combo_5', 'full_gems', 'speed_run', 'boss_crusher'].forEach(function (id) {
  check(r1NewIds.indexOf(id) >= 0, '第 1 局新解锁勋章: ' + id);
});
check(r1NewIds.indexOf('combo_10') < 0 && r1NewIds.indexOf('coop_star') < 0, '未达标勋章不误解锁');
check(r1.allMedals.length === 6 && r1.profile.medals.length === 6, 'allMedals 与 profile.medals 同步为 6 枚');

var rawSaved = mockLS.getItem('egg-detective-profile-v1');
check(!!rawSaved, '档案已持久化到 egg-detective-profile-v1');
var parsedSaved = JSON.parse(rawSaved);
check(parsedSaved.runs === 1 && parsedSaved.wins === 1 && parsedSaved.bestTimeSec === 150 &&
  parsedSaved.maxCombo === 6 && parsedSaved.totalRight === 18 && parsedSaved.totalWrong === 0,
  '持久化 JSON 数据准确');

/* 第 2 局：多人联机 A 级通关，达成 10 连击，但耗时更慢(250s) */
var r2 = Q.evaluateRun({
  elapsedSec: 250, gems: 22, gemTotal: 32, right: 16, wrong: 3, maxCombo: 10, bossHits: 5, isMp: true, win: true
});
check(r2.grade === 'A', '良好联机通关评为 A 级（实际 ' + r2.grade + '）');
var r2NewIds = r2.newMedals.map(function (m) { return m.id; });
check(r2NewIds.length === 2 && r2NewIds.indexOf('combo_10') >= 0 && r2NewIds.indexOf('coop_star') >= 0,
  '第 2 局仅新增 combo_10 与 coop_star，不重复颁发旧勋章');
check(r2.allMedals.length === 8, '累计解锁全部 8 枚勋章');
check(r2.profile.runs === 2 && r2.profile.wins === 2 && r2.profile.mpWins === 1 &&
  r2.profile.bestTimeSec === 150 && r2.profile.maxCombo === 10 &&
  r2.profile.totalRight === 34 && r2.profile.totalWrong === 3,
  '第 2 局统计累计正确且保留更快 bestTimeSec=150');

/* 第 3 局：B 级通关但刷新最快时间 120s */
var r3 = Q.evaluateRun({
  elapsedSec: 120, gems: 16, gemTotal: 32, right: 9, wrong: 6, maxCombo: 2, bossHits: 2, isMp: false, win: true
});
check(r3.grade === 'B', '中等通关评为 B 级（实际 ' + r3.grade + '）');
check(r3.newMedals.length === 0 && r3.allMedals.length === 8, '已满勋章时 newMedals 为空');
check(r3.profile.bestTimeSec === 120, '更快通关时间 120s 刷新 bestTimeSec');

/* 第 4 局：未通关（win=false）即使数据高也评 C，且不增加 wins/mpWins/不刷新 bestTimeSec */
var r4 = Q.evaluateRun({
  elapsedSec: 60, gems: 32, gemTotal: 32, right: 20, wrong: 0, maxCombo: 12, bossHits: 6, isMp: true, win: false
});
check(r4.grade === 'C', '未通关强制评 C 级');
check(r4.profile.runs === 4 && r4.profile.wins === 3 && r4.profile.mpWins === 1 &&
  r4.profile.bestTimeSec === 120 && r4.profile.maxCombo === 12,
  '未通关增加 runs、更新 maxCombo，但不增加 wins/mpWins 也不覆盖 bestTimeSec');

/* 第 5 局：低正确率艰难通关 -> C 级 */
var r5 = Q.evaluateRun({
  elapsedSec: 620, gems: 12, gemTotal: 32, right: 6, wrong: 12, maxCombo: 1, bossHits: 1, isMp: false, win: true
});
check(r5.grade === 'C', '低表现通关评为 C 级（实际 ' + r5.grade + '）');

/* 损坏存档容错 */
mockLS.setItem('egg-detective-profile-v1', '{broken json!!!');
var pRecovered = Q.getProfile();
check(pRecovered.runs === 0 && pRecovered.medals.length === 0, '损坏的 profile 存档安全回退默认值');

/* 无 localStorage 内存回退测试 */
delete global.localStorage;
Q.resetProfile();
var rMem1 = Q.evaluateRun({ elapsedSec: 170, gems: 20, gemTotal: 20, right: 12, wrong: 0, maxCombo: 5, bossHits: 4, isMp: false, win: true });
var pMem = Q.getProfile();
check(rMem1.grade === 'S' && pMem.runs === 1 && pMem.wins === 1 && pMem.medals.length === 6,
  '无 localStorage 时内存档案仍可正常累计并读取');

/* 单文件打包安全校验：quiz.js 不含 </script */
var quizSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'quiz.js'), 'utf8');
check(quizSrc.indexOf('</script') < 0, 'js/quiz.js 不含 </script>，可安全单文件打包');

console.log('---');
console.log('passed=' + passed + ' failed=' + failed);
if (failed) {
  console.error(failed + ' assertion(s) failed');
  process.exit(1);
}
console.log('ALL PASSED');
assert.strictEqual(failed, 0);
