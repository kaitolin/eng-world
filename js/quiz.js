/* 怪盗疯人院 · 单词大冒险
 * quiz.js —— 词库管理、掌握星级、分级智能出题、连击暴击计分、生涯成就与朗读
 * 浏览器挂到 window.EG，Node 可 require，不依赖 DOM / localStorage / speechSynthesis。 */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : {});
  var EG = root.EG || (typeof global !== 'undefined' && global.EG) || {};
  root.EG = EG;
  if (typeof global !== 'undefined') global.EG = EG;

  var STORE = 'egg-detective-words-v1';
  var PROFILE_STORE = 'egg-detective-profile-v1';
  var RECENT_LIMIT = 10;

  var Q = {};
  var pool = [], units = [], recent = [];

  Q.opts = { spell: true, listen: true, rate: 0.9 };
  Q.stats = {};
  Q.books = ['4a'];
  Q.custom = [];
  Q.customText = '';

  /* ---------- 环境安全访问 ---------- */
  function getStorage() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
        return localStorage;
      }
      if (typeof window !== 'undefined' && window && window.localStorage && typeof window.localStorage.getItem === 'function') {
        return window.localStorage;
      }
      if (typeof global !== 'undefined' && global && global.localStorage && typeof global.localStorage.getItem === 'function') {
        return global.localStorage;
      }
    } catch (e) { /* 隐私模式或无存储时忽略 */ }
    return null;
  }

  function getSpeech() {
    try {
      if (typeof window !== 'undefined' && window && 'speechSynthesis' in window && window.speechSynthesis) {
        return window.speechSynthesis;
      }
    } catch (e) { /* 忽略 */ }
    return null;
  }

  /* ---------- 工具 ---------- */
  function norm(w) {
    return {
      w: String(w.w || '').trim(),
      zh: String(w.zh || '').trim(),
      c: w.c || 'other',
      u: w.u || 'custom',
      e: w.e || '',
      p: w.p ? 1 : 0
    };
  }
  function wordKey(w) {
    if (!w) return '';
    return typeof w === 'string' ? w : String(w.w || '');
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0, t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function hasCJK(s) {
    for (var i = 0; i < s.length; i++) if (s.charCodeAt(i) > 127) return true;
    return false;
  }
  function normalizeTier(tier) {
    if (tier === 'easy' || tier === 'normal' || tier === 'hard' || tier === 'boss' || tier === 'boss2') return tier;
    return 'normal';
  }
  function zhTokens(zh) {
    var raw = String(zh || '').replace(/[（(][^）)]*[）)]/g, '');
    var parts = raw.split(/[；;，,、/\s]+/), out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim().toLowerCase();
      if (p) out.push(p);
    }
    if (!out.length) {
      var trimmed = String(zh || '').trim().toLowerCase();
      if (trimmed) out.push(trimmed);
    }
    return out;
  }
  function sharesMeaning(toksA, toksB) {
    for (var i = 0; i < toksA.length; i++) {
      for (var j = 0; j < toksB.length; j++) {
        if (toksA[i] === toksB[j]) return true;
      }
    }
    return false;
  }
  function getWordsData() {
    return (EG && EG.WORDS) ? EG.WORDS : { books: [], sortable: [], categories: {} };
  }

  /* ---------- 词库 ---------- */
  Q.setBooks = function (ids) {
    Q.books = (ids || []).slice();
    var raw = [];
    units = [];
    var wordsData = getWordsData();
    (wordsData.books || []).forEach(function (b) {
      if (Q.books.indexOf(b.id) < 0) return;
      (b.units || []).forEach(function (u) {
        var ws = (u.words || []).map(norm);
        units.push({ id: u.id, title: u.title, book: b.name, bookId: b.id, words: ws });
        ws.forEach(function (w) { raw.push(w); });
      });
    });
    if (Q.books.indexOf('custom') >= 0 && Q.custom.length) {
      var cw = Q.custom.map(norm);
      units.push({ id: 'custom', title: '我的词表', book: '自定义', bookId: 'custom', words: cw });
      cw.forEach(function (w) { raw.push(w); });
    }
    var seen = {};
    pool = raw.filter(function (w) {
      var k = w.w.toLowerCase();
      if (!k || seen[k]) return false;
      seen[k] = 1;
      return true;
    });
    recent = [];
  };

  /* 自定义词表：每行「单词|中文|分类|表情」，也支持 Tab 或两个以上空格分隔 */
  Q.parseCustom = function (text) {
    var lines = String(text || '').split(/\r?\n/), out = [], bad = 0;
    lines.forEach(function (ln) {
      ln = ln.trim();
      if (!ln || ln.charAt(0) === '#') return;
      var p = ln.split(/\s*[|\t]\s*/);
      if (p.length < 2) p = ln.split(/\s{2,}/);
      if (p.length < 2) {
        var m = ln.match(/^([A-Za-z][A-Za-z' -]*?)\s+(\S.*)$/);
        p = (m && hasCJK(m[2])) ? [m[1], m[2]] : [];
      }
      if (p.length < 2 || !p[0] || !p[1]) { bad++; return; }
      out.push({ w: p[0], zh: p[1], c: p[2] || 'other', e: p[3] || '', u: 'custom', p: /\s/.test(p[0]) ? 1 : 0 });
    });
    Q.custom = out;
    Q.customText = text;
    return { n: out.length, bad: bad };
  };

  Q.pool = function () { return pool; };
  Q.units = function () { return units; };

  /* ---------- 掌握星级 ---------- */
  /* 0 未学过，1 学习中，2 熟悉（o>=2 且 st>=1），3 已掌握（st>=3 且 o>=3） */
  Q.stars = function (w) {
    var k = wordKey(w);
    if (!k) return 0;
    var s = Q.stats[k];
    if (!s || !s.s) return 0;
    var o = s.o || 0;
    var st = typeof s.st === 'number' ? s.st : 0;
    if (st >= 3 && o >= 3) return 3;
    if (o >= 2 && st >= 1) return 2;
    return 1;
  };

  /* ---------- 近期去重 & 抽取单词 ---------- */
  function recentWindow() {
    return recent.length > RECENT_LIMIT ? recent.slice(recent.length - RECENT_LIMIT) : recent;
  }
  function pushRecent(w) {
    var k = wordKey(w);
    if (!k) return;
    var idx = recent.indexOf(k);
    if (idx >= 0) recent.splice(idx, 1);
    recent.push(k);
    if (recent.length > RECENT_LIMIT) recent.shift();
  }
  function filterRecent(src) {
    if (!src || !src.length) return [];
    var win = recentWindow();
    if (!win.length) return src.slice();
    var cands = src.filter(function (w) { return win.indexOf(w.w) < 0; });
    if (cands.length > 0) return cands;
    /* 池子本身 <= 10 且全在近期列表里：按最早出现优先，至少避免紧邻重复 */
    if (src.length <= 1) return src.slice();
    var skip = Math.min(win.length, src.length - 1);
    var hot = win.slice(win.length - skip);
    var cooled = src.filter(function (w) { return hot.indexOf(w.w) < 0; });
    return cooled.length ? cooled : src.slice();
  }

  function wordWeight(w, tier) {
    var s = Q.stats[w.w] || { s: 0, o: 0, b: 0, st: 0 };
    var st = typeof s.st === 'number' ? s.st : 0;
    var stars = Q.stars(w.w);
    var len = w.w.length;
    var wt = 1;

    if (tier === 'easy') {
      if (stars === 0) wt += 4.2;
      else if (stars === 1) wt += 2.6;
      else if (stars === 2) wt += 0.6;
      else wt *= 0.3;
      if (!w.p && len <= 5) wt *= 2.3;
      else if (!w.p && len <= 7) wt *= 1.25;
      else if (w.p || len >= 9) wt *= 0.35;
    } else if (tier === 'hard' || tier === 'boss' || tier === 'boss2') {
      var mult = tier === 'boss2' ? 1.45 : (tier === 'boss' ? 1.35 : 1.0);
      if (s.b > 0) wt += (5.0 + Math.min(s.b, 4) * 1.6) * mult;
      if (s.b > 0 && st === 0) wt += 3.2 * mult;
      if (stars === 1) wt += 2.6;
      else if (stars === 0) wt += 1.4;
      else if (stars === 2) wt += 0.5;
      else wt *= 0.22;
      if (len >= 6) wt *= 1.25;
    } else {
      wt = 1 + (s.b > 0 ? 2.5 + (st === 0 ? 1.0 : 0) : 0) + (stars === 0 ? 2.0 : (stars === 1 ? 1.1 : 0)) - (stars === 3 ? 0.65 : (stars === 2 ? 0.25 : 0));
    }
    return wt < 0.15 ? 0.15 : wt;
  }

  Q.pick = function (list, tier) {
    var src = list && list.length ? list : pool;
    if (!src.length) return null;
    var t = normalizeTier(tier);
    var cands = filterRecent(src);
    var tot = 0;
    var ws = cands.map(function (w) {
      var wt = wordWeight(w, t);
      tot += wt;
      return wt;
    });
    var r = Math.random() * tot;
    for (var i = 0; i < cands.length; i++) {
      r -= ws[i];
      if (r <= 0) return cands[i];
    }
    return cands[cands.length - 1];
  };

  /* ---------- 干扰项 ---------- */
  function distractors(word, n, mode) {
    var targetW = word.w.trim().toLowerCase();
    var targetZh = word.zh.trim().toLowerCase();
    var targetToks = zhTokens(word.zh);
    var targetLen = mode === 'zh' ? word.zh.length : word.w.length;

    var seenW = {};
    var seenZh = {};
    var seenText = {};
    var seenE = {};
    var pickedToks = [targetToks];
    seenW[targetW] = 1;
    seenZh[targetZh] = 1;
    seenText[mode === 'zh' ? targetZh : targetW] = 1;
    if (word.e) seenE[word.e] = 1;

    var scored = [];
    for (var i = 0; i < pool.length; i++) {
      var w = pool[i];
      if (w === word) continue;
      var wl = w.w.trim().toLowerCase();
      var zl = w.zh.trim().toLowerCase();
      if (!wl || !zl || wl === targetW || zl === targetZh) continue;
      var score = Math.random() * 5;
      if (w.c === word.c && w.c !== 'other') score += 30;
      else if (w.u === word.u) score += 10;
      if (!!w.p === !!word.p) score += 12;
      var cLen = mode === 'zh' ? w.zh.length : w.w.length;
      var diff = Math.abs(cLen - targetLen);
      score += Math.max(0, 14 - diff * 2.5);
      scored.push({ w: w, wl: wl, zl: zl, toks: zhTokens(w.zh), score: score });
    }
    scored.sort(function (a, b) { return b.score - a.score; });

    var out = [];
    function tryPick(strict) {
      for (var k = 0; k < scored.length && out.length < n; k++) {
        var item = scored[k], w = item.w;
        var optText = mode === 'zh' ? item.zl : item.wl;
        if (seenW[item.wl] || seenZh[item.zl] || seenText[optText]) continue;
        if (strict) {
          if (mode === 'en' && w.e && seenE[w.e]) continue;
          var dupMeaning = false;
          for (var t = 0; t < pickedToks.length; t++) {
            if (sharesMeaning(item.toks, pickedToks[t])) { dupMeaning = true; break; }
          }
          if (dupMeaning) continue;
        }
        out.push(w);
        seenW[item.wl] = 1;
        seenZh[item.zl] = 1;
        seenText[optText] = 1;
        if (w.e) seenE[w.e] = 1;
        pickedToks.push(item.toks);
      }
    }
    tryPick(true);
    if (out.length < n) tryPick(false);
    return out;
  }

  function options(word, mode) {
    var ds = distractors(word, 3, mode);
    var arr = [{ text: mode === 'zh' ? word.zh : word.w, ok: true, word: word }];
    ds.forEach(function (w) { arr.push({ text: mode === 'zh' ? w.zh : w.w, ok: false, word: w }); });
    return shuffle(arr);
  }

  /* ---------- 题型 ---------- */
  var TIER_DEFAULT_KINDS = {
    easy:   ['en2zh', 'pic', 'zh2en'],
    normal: ['en2zh', 'zh2en', 'pic', 'listen', 'spell'],
    hard:   ['spell', 'fill', 'listen', 'sort', 'zh2en', 'en2zh'],
    boss:   ['sort', 'spell', 'fill', 'listen', 'zh2en', 'en2zh'],
    boss2:  ['sort', 'spell', 'fill', 'listen', 'zh2en', 'en2zh']
  };
  var TIER_KIND_WEIGHT = {
    easy:   { en2zh: 4.0, pic: 3.5, zh2en: 2.2, listen: 1.0, fill: 0.5, spell: 0.4, sort: 0.4 },
    normal: { en2zh: 1.0, pic: 1.0, zh2en: 1.0, listen: 1.0, fill: 1.0, spell: 1.0, sort: 1.0 },
    hard:   { spell: 3.8, fill: 3.4, listen: 3.2, sort: 3.0, zh2en: 1.2, en2zh: 0.6, pic: 0.5 },
    boss:   { sort: 4.2, spell: 4.0, fill: 3.4, listen: 3.2, zh2en: 1.0, en2zh: 0.5, pic: 0.4 },
    boss2:  { sort: 4.5, spell: 4.4, fill: 3.8, listen: 3.4, zh2en: 0.9, en2zh: 0.35, pic: 0.3 }
  };

  /* ---------- 自适应限时：按题型与单词长度给出公平的秒答窗口 ----------
   * 旧版所有题型一律 3500ms，长单词拼写根本来不及；这里按题型与词长放宽，
   * 听音题额外加上朗读引导时间，避免「等发音」吃掉秒答窗口。 */
  Q.SPEED_LIMIT_DEFAULT = 3500;

  function listenLeadMsFor(len) {
    var lead = Math.min(2600, 900 + (len || 0) * 100);
    var rate = (Q.opts && typeof Q.opts.rate === 'number' && isFinite(Q.opts.rate) && Q.opts.rate > 0) ? Q.opts.rate : 0.9;
    if (rate < 0.9) lead = Math.round(lead * (0.9 / Math.max(0.6, rate)));
    return lead;
  }

  Q.speedLimitMs = function (q) {
    if (!q || typeof q !== 'object') return Q.SPEED_LIMIT_DEFAULT;
    var len = (q.word && q.word.w) ? String(q.word.w).length : 0;
    switch (q.kind) {
      case 'en2zh':
      case 'pic':
        return 4200 + Math.max(0, len - 8) * 180;
      case 'zh2en':
        return 5200 + Math.max(0, len - 8) * 180;
      case 'fill':
        return 6800 + Math.max(0, len - 12) * 150;
      case 'listen':
        return 5800 + listenLeadMsFor(len);
      case 'sort':
        return 10000;
      case 'spell':
        return 5500 + len * 1150 + (len >= 7 ? 1200 : 0);
      default:
        return Q.SPEED_LIMIT_DEFAULT;
    }
  };

  function sortableCategories(src) {
    var wordsData = getWordsData();
    var sortable = wordsData.sortable || [];
    var list = src && src.length ? src : pool;
    var cats = [];
    for (var i = 0; i < sortable.length; i++) {
      var c = sortable[i], count = 0;
      for (var j = 0; j < list.length; j++) {
        if (list[j].c === c && ++count >= 3) { cats.push(c); break; }
      }
    }
    return cats;
  }

  function canSort(src) {
    var cats = sortableCategories(src);
    if (!cats.length) return false;
    var wordsData = getWordsData();
    var sortable = wordsData.sortable || [];
    var list = src && src.length ? src : pool;
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i], otherCats = {}, nOther = 0;
      for (var j = 0; j < list.length; j++) {
        var wc = list[j].c;
        if (wc !== c && wc !== 'other' && sortable.indexOf(wc) >= 0 && !otherCats[wc]) {
          otherCats[wc] = 1;
          if (++nOther >= 3) return true;
        }
      }
    }
    return false;
  }

  function canDo(word, kind) {
    if (!word) return false;
    if (kind === 'pic') return !!word.e;
    if (kind === 'listen') return !!(Q.opts.listen && Q.canSpeak());
    if (kind === 'spell') return !!(Q.opts.spell && !word.p && /^[A-Za-z][A-Za-z'-]*$/.test(word.w) && word.w.length >= 3 && word.w.length <= 12);
    if (kind === 'fill') return !!word.p && word.w.split(' ').length >= 2;
    if (kind === 'sort') return canSort(pool);
    return kind === 'en2zh' || kind === 'zh2en';
  }
  function fallback(word) {
    var order = ['en2zh', 'zh2en', 'pic', 'spell', 'listen'];
    for (var i = 0; i < order.length; i++) if (canDo(word, order[i])) return order[i];
    return 'en2zh';
  }
  Q.canDo = canDo;

  function weightedPickKind(kinds, tier) {
    var t = normalizeTier(tier);
    var src = (kinds && kinds.length) ? kinds : TIER_DEFAULT_KINDS[t];
    if (!src.length) return 'en2zh';
    var weights = TIER_KIND_WEIGHT[t] || TIER_KIND_WEIGHT.normal;
    var tot = 0, ws = [];
    for (var i = 0; i < src.length; i++) {
      var w = weights[src[i]] != null ? weights[src[i]] : 1.0;
      ws.push(w);
      tot += w;
    }
    var r = Math.random() * tot;
    for (var j = 0; j < src.length; j++) {
      r -= ws[j];
      if (r <= 0) return src[j];
    }
    return src[src.length - 1];
  }

  Q.pickKind = function (kinds, tier) {
    if (!kinds || !kinds.length) return tier ? weightedPickKind(null, tier) : 'en2zh';
    if (!tier) return kinds[(Math.random() * kinds.length) | 0];
    return weightedPickKind(kinds, tier);
  };

  function makeSort(srcPool) {
    var wordsData = getWordsData();
    var sortable = wordsData.sortable || [];
    var categories = wordsData.categories || {};
    var src = (srcPool && srcPool.length) ? srcPool : pool;
    var cats = sortableCategories(src);
    if (!cats.length) return null;

    var win = recentWindow();
    /* 优先选包含未近出单词的分类，避免 sort 代表词重复 */
    var freshCats = cats.filter(function (c) {
      for (var i = 0; i < src.length; i++) {
        if (src[i].c === c && win.indexOf(src[i].w) < 0) return true;
      }
      return false;
    });
    var candCats = shuffle((freshCats.length ? freshCats : cats).slice());

    for (var ci = 0; ci < candCats.length; ci++) {
      var c = candCats[ci];
      var inAll = src.filter(function (w) { return w.c === c; });
      var inFresh = shuffle(inAll.filter(function (w) { return win.indexOf(w.w) < 0; }));
      var inOld = shuffle(inAll.filter(function (w) { return win.indexOf(w.w) >= 0; }));
      var orderedIn = inFresh.concat(inOld);
      var inC = [], seenText = {}, seenZh = {};
      for (var a = 0; a < orderedIn.length && inC.length < 3; a++) {
        var iw = orderedIn[a], il = iw.w.toLowerCase(), iz = iw.zh.trim().toLowerCase();
        if (seenText[il] || seenZh[iz]) continue;
        seenText[il] = 1; seenZh[iz] = 1;
        inC.push(iw);
      }
      if (inC.length < 3) continue;

      var used = {}, outs = [];
      var outC = shuffle(src.filter(function (w) {
        return w.c !== c && w.c !== 'other' && sortable.indexOf(w.c) >= 0;
      }));
      for (var b = 0; b < outC.length && outs.length < 3; b++) {
        var ow = outC[b], ol = ow.w.toLowerCase(), oz = ow.zh.trim().toLowerCase();
        if (used[ow.c] || seenText[ol] || seenZh[oz]) continue;
        used[ow.c] = 1;
        seenText[ol] = 1;
        seenZh[oz] = 1;
        outs.push(ow);
      }
      if (outs.length < 3) continue;

      var chips = shuffle(inC.concat(outs).map(function (w) {
        return { text: w.w, ok: inC.indexOf(w) >= 0, word: w };
      }));
      var catName = categories[c] || c;
      var sq = {
        kind: 'sort', word: inC[0], cat: c, catName: catName,
        title: '单词归类', prompt: '找出属于「' + catName + '」的 3 个单词',
        chips: chips, need: 3, options: [], answer: inC.map(function (w) { return w.w; }).join(' / ')
      };
      sq.speedLimitMs = Q.speedLimitMs(sq);
      return sq;
    }
    return null;
  }

  function fillDistractors(word, ans, n) {
    var ansLower = ans.trim().toLowerCase();
    var targetToks = zhTokens(word.zh);
    var seenText = {}, seenZh = {};
    seenText[ansLower] = 1;
    seenZh[word.zh.trim().toLowerCase()] = 1;

    var scored = [];
    for (var i = 0; i < pool.length; i++) {
      var w = pool[i];
      if (/\s/.test(w.w) || w.w.length > 12) continue;
      var wl = w.w.trim().toLowerCase();
      if (!wl || wl === ansLower) continue;
      var score = Math.random() * 5;
      if (w.c === word.c && w.c !== 'other') score += 24;
      else if (w.u === word.u) score += 8;
      score += Math.max(0, 12 - Math.abs(w.w.length - ans.length) * 2.5);
      scored.push({ w: w, wl: wl, zl: w.zh.trim().toLowerCase(), toks: zhTokens(w.zh), score: score });
    }
    scored.sort(function (a, b) { return b.score - a.score; });

    var out = [];
    function take(strict) {
      for (var k = 0; k < scored.length && out.length < n; k++) {
        var it = scored[k];
        if (seenText[it.wl] || seenZh[it.zl]) continue;
        if (strict && sharesMeaning(it.toks, targetToks)) continue;
        seenText[it.wl] = 1;
        seenZh[it.zl] = 1;
        out.push(it.w);
      }
    }
    take(true);
    if (out.length < n) take(false);
    return out;
  }

  Q.make = function (word, kind) {
    if (!word) return null;
    var k = kind;
    if (k === 'sort') {
      var sq = makeSort(pool);
      if (sq) { pushRecent(sq.word); return sq; }
      k = null;
    }
    if (!k || !canDo(word, k)) k = fallback(word);
    pushRecent(word);
    var q = { kind: k, word: word, title: '', prompt: '', sub: '', options: [], letters: null, chips: null, answer: '', speak: '' };
    if (k === 'en2zh') {
      q.title = '看英文，选中文';
      q.prompt = word.w;
      q.options = options(word, 'zh');
      q.answer = word.zh;
      q.speak = word.w;
    } else if (k === 'zh2en') {
      q.title = '看中文，选英文';
      q.prompt = word.zh;
      q.sub = word.e;
      q.options = options(word, 'en');
      q.answer = word.w;
    } else if (k === 'pic') {
      q.title = '看图，选单词';
      q.prompt = word.e;
      q.options = options(word, 'en');
      q.answer = word.w;
      q.speak = word.w;
    } else if (k === 'listen') {
      q.title = '听发音，选意思';
      q.prompt = '🔊';
      q.options = options(word, 'zh');
      q.answer = word.zh;
      q.speak = word.w;
    } else if (k === 'spell') {
      q.title = '拼一拼';
      q.prompt = word.zh;
      q.sub = word.e;
      var ls = word.w.split('');
      for (var t = 0; t < 10; t++) {
        shuffle(ls);
        if (ls.join('') !== word.w) break;
      }
      q.letters = ls;
      q.answer = word.w;
      q.speak = word.w;
      q.wordLen = word.w.length;
      q.firstLetter = word.w.charAt(0);
    } else if (k === 'fill') {
      var parts = word.w.split(' '), cand = [];
      for (var i = 0; i < parts.length; i++) if (parts[i].length >= 3) cand.push(i);
      var bi = cand.length ? cand[(Math.random() * cand.length) | 0] : parts.length - 1;
      var ans = parts[bi];
      q.title = '短语填空';
      q.prompt = parts.map(function (p, n) { return n === bi ? '______' : p; }).join(' ');
      q.sub = word.zh;
      var ds = fillDistractors(word, ans, 3);
      q.options = shuffle([{ text: ans, ok: true, word: word }].concat(ds.map(function (w) { return { text: w.w, ok: false, word: w }; })));
      q.answer = ans;
      q.speak = word.w;
    }
    q.speedLimitMs = Q.speedLimitMs(q);
    if (k === 'listen') q.listenLeadMs = listenLeadMsFor(word.w.length);
    return q;
  };

  /* 智能选题：支持难度分级 tier ('easy'|'normal'|'hard'|'boss'|'boss2')、尊重 Q.opts、近 10 题不重复 */
  Q.next = function (kinds, list, tier) {
    var src = list && list.length ? list : pool;
    if (!src.length) return null;
    var t = normalizeTier(tier);
    var candKinds = (kinds && kinds.length) ? kinds.slice() : TIER_DEFAULT_KINDS[t].slice();
    var win = recentWindow();
    var freshSrc = src.filter(function (w) { return win.indexOf(w.w) < 0; });

    function kindPlayable(k, wordList) {
      if (k === 'sort') {
        if (!canSort(src)) return false;
        if (wordList === freshSrc && freshSrc.length) {
          var cats = sortableCategories(src);
          for (var c = 0; c < cats.length; c++) {
            for (var j = 0; j < freshSrc.length; j++) {
              if (freshSrc[j].c === cats[c]) return true;
            }
          }
          return false;
        }
        return true;
      }
      for (var i = 0; i < wordList.length; i++) {
        if (canDo(wordList[i], k)) return true;
      }
      return false;
    }

    var playable = freshSrc.length ? candKinds.filter(function (k) { return kindPlayable(k, freshSrc); }) : [];
    if (!playable.length) {
      playable = candKinds.filter(function (k) { return kindPlayable(k, src); });
    }
    var kind = playable.length ? weightedPickKind(playable, t) : 'en2zh';

    if (kind === 'sort') {
      var sq = makeSort(src);
      if (sq) { pushRecent(sq.word); return sq; }
      kind = 'en2zh';
    }
    var sub = src.filter(function (w) { return canDo(w, kind); });
    if (!sub.length) { kind = 'en2zh'; sub = src; }
    return Q.make(Q.pick(sub, t), kind);
  };

  /* ---------- 连击、秒答与 Boss 暴击计分 ----------
   * limitMs（可选第 5 参）：本题的秒答窗口，缺省回落到 Q.SPEED_LIMIT_DEFAULT(3500)，
   * 保证旧版 4 参调用与既有断言 100% 兼容。 */
  Q.scoreAnswer = function (ok, elapsedMs, curCombo, isBoss, limitMs) {
    var limit = (typeof limitMs === 'number' && isFinite(limitMs) && limitMs > 0) ? limitMs : Q.SPEED_LIMIT_DEFAULT;
    if (!ok) {
      return {
        ok: false,
        combo: 0,
        fever: false,
        speedBonus: false,
        crit: false,
        damage: 0,
        bonusLabel: '',
        speedLimitMs: limit
      };
    }
    var prev = Math.max(0, Math.floor(Number(curCombo) || 0));
    var ms = (typeof elapsedMs === 'number' && isFinite(elapsedMs)) ? elapsedMs : 0;
    var boss = !!isBoss;

    var combo = prev + 1;
    var speedBonus = ms > 0 && ms <= limit;
    var fever = combo >= 3;
    var crit = boss && (combo >= 3 && (combo % 3 === 0 || speedBonus));
    var damage = boss ? (crit ? 2 : 1) : 0;
    var bonusLabel = crit ? '⚡ 暴击 ×2！' : (fever ? '🔥 灵感连击！' : (speedBonus ? '⚡ 秒答！' : ''));

    return {
      ok: true,
      combo: combo,
      fever: fever,
      speedBonus: speedBonus,
      crit: crit,
      damage: damage,
      bonusLabel: bonusLabel,
      speedLimitMs: limit
    };
  };

  /* 下一题 Boss 暴击预告：与 scoreAnswer 的暴击公式完全一致，供 UI 精确预览。
   * 'guaranteed' = 答对必暴击；'speed' = 秒答才暴击；'none' = 连击不足，不会暴击。 */
  Q.nextBossCritMode = function (curCombo) {
    var nextCombo = Math.max(0, Math.floor(Number(curCombo) || 0)) + 1;
    if (nextCombo >= 3 && nextCombo % 3 === 0) return 'guaranteed';
    if (nextCombo >= 3) return 'speed';
    return 'none';
  };

  /* ---------- 单词学习记录 ---------- */
  Q.record = function (word, ok) {
    var k = wordKey(word);
    if (!k) return;
    var s = Q.stats[k] || (Q.stats[k] = { s: 0, o: 0, b: 0, st: 0 });
    if (typeof s.st !== 'number') s.st = 0;
    s.s++;
    if (ok) {
      s.o++;
      s.st++;
    } else {
      s.b++;
      s.st = 0;
    }
    Q.save();
  };
  Q.stat = function (w) {
    var k = wordKey(w);
    var s = k ? Q.stats[k] : null;
    if (!s) return { s: 0, o: 0, b: 0, st: 0 };
    if (typeof s.st !== 'number') s.st = 0;
    return s;
  };
  Q.mistakes = function () {
    return pool.filter(function (w) { return Q.stats[w.w] && Q.stats[w.w].b > 0; })
      .sort(function (a, b) { return Q.stats[b.w].b - Q.stats[a.w].b; });
  };
  Q.summary = function () {
    var seen = 0, mastered = 0, wrong = 0, right = 0, bad = 0, stars3 = 0;
    var starCounts = [0, 0, 0, 0];
    pool.forEach(function (w) {
      var st = Q.stars(w.w);
      starCounts[st]++;
      if (st === 3) stars3++;
      var s = Q.stats[w.w];
      if (!s || !s.s) return;
      seen++;
      right += s.o;
      bad += s.b;
      if (s.b > 0) wrong++;
      else mastered++;
    });
    return {
      total: pool.length, seen: seen, mastered: mastered, wrong: wrong,
      right: right, bad: bad, stars3: stars3, starCounts: starCounts
    };
  };
  Q.resetStats = function () { Q.stats = {}; Q.save(); };

  /* ---------- 生涯档案、勋章与结算评级 ---------- */
  Q.MEDALS = [
    { id: 'first_win',    icon: '🎖️', name: '初出茅庐',   desc: '首次通关' },
    { id: 'perfect_acc',  icon: '🏆', name: '零失误学霸', desc: '单局正确率100%且答题>=10' },
    { id: 'combo_5',      icon: '🔥', name: '连击达人',   desc: '单局最高连击>=5' },
    { id: 'combo_10',     icon: '⚡', name: '词神降临',   desc: '单局最高连击>=10' },
    { id: 'full_gems',    icon: '💎', name: '宝石大亨',   desc: '收集全图宝石' },
    { id: 'speed_run',    icon: '🚀', name: '极速侦探',   desc: '3分钟内通关' },
    { id: 'coop_star',    icon: '🤝', name: '最佳拍档',   desc: '完成多人联机通关' },
    { id: 'boss_crusher', icon: '🎩', name: '怪盗克星',   desc: '单局命中怪盗>=4次' }
  ];

  var MEDAL_MAP = {};
  Q.MEDALS.forEach(function (m) { MEDAL_MAP[m.id] = m; });

  var GRADE_TITLES = {
    S: '传奇神探',
    A: '金牌侦探',
    B: '见习探员',
    C: '潜力新人'
  };

  function defaultProfile() {
    return {
      runs: 0,
      wins: 0,
      mpWins: 0,
      bestTimeSec: null,
      maxCombo: 0,
      totalRight: 0,
      totalWrong: 0,
      medals: []
    };
  }
  function sanitizeProfile(raw) {
    var p = defaultProfile();
    if (!raw || typeof raw !== 'object') return p;
    p.runs = Math.max(0, Math.floor(Number(raw.runs) || 0));
    p.wins = Math.max(0, Math.floor(Number(raw.wins) || 0));
    p.mpWins = Math.max(0, Math.floor(Number(raw.mpWins) || 0));
    p.bestTimeSec = (typeof raw.bestTimeSec === 'number' && isFinite(raw.bestTimeSec) && raw.bestTimeSec > 0)
      ? raw.bestTimeSec : null;
    p.maxCombo = Math.max(0, Math.floor(Number(raw.maxCombo) || 0));
    p.totalRight = Math.max(0, Math.floor(Number(raw.totalRight) || 0));
    p.totalWrong = Math.max(0, Math.floor(Number(raw.totalWrong) || 0));
    var seen = {};
    if (Array.isArray(raw.medals)) {
      raw.medals.forEach(function (id) {
        if (typeof id === 'string' && MEDAL_MAP[id] && !seen[id]) {
          seen[id] = 1;
          p.medals.push(id);
        }
      });
    }
    return p;
  }
  function cloneProfile(p) {
    return {
      runs: p.runs,
      wins: p.wins,
      mpWins: p.mpWins,
      bestTimeSec: p.bestTimeSec,
      maxCombo: p.maxCombo,
      totalRight: p.totalRight,
      totalWrong: p.totalWrong,
      medals: p.medals.slice()
    };
  }
  function cloneMedal(m) {
    return { id: m.id, icon: m.icon, name: m.name, desc: m.desc };
  }

  var memProfile = defaultProfile();

  function loadProfileInternal() {
    var st = getStorage();
    if (!st) return cloneProfile(memProfile);
    try {
      var raw = st.getItem(PROFILE_STORE);
      if (!raw) {
        memProfile = defaultProfile();
        return cloneProfile(memProfile);
      }
      memProfile = sanitizeProfile(JSON.parse(raw));
      return cloneProfile(memProfile);
    } catch (e) {
      memProfile = defaultProfile();
      return cloneProfile(memProfile);
    }
  }
  function saveProfileInternal(p) {
    memProfile = cloneProfile(p);
    var st = getStorage();
    if (!st) return;
    try {
      st.setItem(PROFILE_STORE, JSON.stringify(memProfile));
    } catch (e) { /* 隐私模式忽略 */ }
  }

  Q.getProfile = function () {
    return loadProfileInternal();
  };
  Q.resetProfile = function () {
    memProfile = defaultProfile();
    var st = getStorage();
    if (st) {
      try { st.removeItem(PROFILE_STORE); } catch (e) { /* 忽略 */ }
    }
    return cloneProfile(memProfile);
  };

  Q.evaluateRun = function (runStats) {
    var r = runStats || {};
    var elapsedSec = Math.max(0, Number(r.elapsedSec) || 0);
    var gems = Math.max(0, Number(r.gems) || 0);
    var gemTotal = Math.max(0, Number(r.gemTotal) || 0);
    var right = Math.max(0, Math.floor(Number(r.right) || 0));
    var wrong = Math.max(0, Math.floor(Number(r.wrong) || 0));
    var maxCombo = Math.max(0, Math.floor(Number(r.maxCombo) || 0));
    var bossHits = Math.max(0, Math.floor(Number(r.bossHits) || 0));
    var isMp = !!r.isMp;
    var win = !!r.win;

    var answered = right + wrong;
    var acc = answered > 0 ? (right / answered) : 1;
    var gemRatio = gemTotal > 0 ? Math.min(1, gems / gemTotal) : 1;

    var grade = 'C';
    if (win) {
      var accPts = Math.round(acc * 45);
      var gemPts = Math.round(gemRatio * 25);
      var speedPts = (elapsedSec > 0 && elapsedSec <= 180) ? 15
        : (elapsedSec <= 270 ? 12 : (elapsedSec <= 360 ? 9 : (elapsedSec <= 480 ? 6 : 3)));
      var comboPts = maxCombo >= 8 ? 15 : (maxCombo >= 5 ? 12 : (maxCombo >= 3 ? 8 : (maxCombo >= 1 ? 4 : 0)));
      var totalPts = accPts + gemPts + speedPts + comboPts;
      if (totalPts >= 85 && acc >= 0.85) grade = 'S';
      else if (totalPts >= 68) grade = 'A';
      else if (totalPts >= 48) grade = 'B';
      else grade = 'C';
    }
    var gradeTitle = GRADE_TITLES[grade];

    var profile = loadProfileInternal();
    profile.runs++;
    if (win) {
      profile.wins++;
      if (isMp) profile.mpWins++;
      if (elapsedSec > 0 && (profile.bestTimeSec === null || elapsedSec < profile.bestTimeSec)) {
        profile.bestTimeSec = elapsedSec;
      }
    }
    if (maxCombo > profile.maxCombo) profile.maxCombo = maxCombo;
    profile.totalRight += right;
    profile.totalWrong += wrong;

    var earned = {
      first_win:    win,
      perfect_acc:  wrong === 0 && right >= 10,
      combo_5:      maxCombo >= 5,
      combo_10:     maxCombo >= 10,
      full_gems:    gemTotal > 0 && gems >= gemTotal,
      speed_run:    win && elapsedSec > 0 && elapsedSec <= 180,
      coop_star:    win && isMp,
      boss_crusher: bossHits >= 4
    };

    var had = {};
    profile.medals.forEach(function (id) { had[id] = 1; });
    var newMedals = [];
    Q.MEDALS.forEach(function (m) {
      if (earned[m.id] && !had[m.id]) {
        had[m.id] = 1;
        profile.medals.push(m.id);
        newMedals.push(cloneMedal(m));
      }
    });

    saveProfileInternal(profile);

    var allMedals = [];
    Q.MEDALS.forEach(function (m) {
      if (had[m.id]) allMedals.push(cloneMedal(m));
    });

    return {
      grade: grade,
      gradeTitle: gradeTitle,
      newMedals: newMedals,
      allMedals: allMedals,
      profile: cloneProfile(profile)
    };
  };

  /* ---------- 存档 ---------- */
  Q.save = function () {
    var st = getStorage();
    if (!st) return;
    try {
      st.setItem(STORE, JSON.stringify({ stats: Q.stats, opts: Q.opts, books: Q.books, custom: Q.customText }));
    } catch (e) { /* 隐私模式下可能不可用 */ }
  };
  Q.init = function (cfg) {
    var st = getStorage();
    if (st) {
      try {
        var raw = JSON.parse(st.getItem(STORE) || 'null');
        if (raw) {
          Q.stats = raw.stats || {};
          /* 兼容旧存档：补全缺失的连对字段 st */
          for (var wk in Q.stats) {
            if (Object.prototype.hasOwnProperty.call(Q.stats, wk)) {
              var entry = Q.stats[wk];
              if (entry && typeof entry.st !== 'number') {
                entry.st = entry.b === 0 ? (entry.o || 0) : 0;
              }
            }
          }
          if (raw.opts) {
            Q.opts.spell = raw.opts.spell !== false;
            Q.opts.listen = raw.opts.listen !== false;
            Q.opts.rate = +raw.opts.rate || 0.9;
          }
          if (raw.books && raw.books.length) Q.books = raw.books;
          if (raw.custom) Q.parseCustom(raw.custom);
        }
      } catch (e) { /* 忽略损坏的存档 */ }
    }
    if (cfg && cfg.books) Q.books = cfg.books;
    if (Q.books.indexOf('custom') >= 0 && !Q.custom.length) Q.books = ['4a'];
    Q.setBooks(Q.books);
  };

  /* ---------- 朗读 ---------- */
  var voice = null;
  function pickVoice() {
    var sp = getSpeech();
    if (!sp || typeof sp.getVoices !== 'function') return;
    var vs = sp.getVoices() || [];
    var pref = ['en-GB', 'en-US', 'en-AU', 'en-'];
    for (var p = 0; p < pref.length && !voice; p++) {
      for (var i = 0; i < vs.length; i++) {
        var lang = String(vs[i].lang || '').replace('_', '-');
        if (lang.indexOf(pref[p]) === 0) { voice = vs[i]; break; }
      }
    }
  }
  var sp0 = getSpeech();
  if (sp0) {
    pickVoice();
    if (sp0.onvoiceschanged !== undefined) sp0.onvoiceschanged = pickVoice;
  }
  Q.canSpeak = function () { return !!getSpeech(); };
  Q.speak = function (text, rate) {
    var sp = getSpeech();
    if (!sp || !text || typeof SpeechSynthesisUtterance === 'undefined') return false;
    try {
      sp.cancel();
      if (EG.Audio && typeof EG.Audio.duck === 'function') {
        var duckMs = Math.max(1200, Math.min(2800, 700 + String(text).length * 95));
        try { EG.Audio.duck(duckMs); } catch (de) { /* 忽略 */ }
      }
      var u = new SpeechSynthesisUtterance(text);
      u.lang = voice ? voice.lang : 'en-GB';
      if (voice) u.voice = voice;
      u.rate = rate || Q.opts.rate || 0.9;
      sp.speak(u);
      return true;
    } catch (e) { return false; }
  };
  Q.stopSpeak = function () {
    try {
      var sp = getSpeech();
      if (sp) sp.cancel();
    } catch (e) { /* 忽略 */ }
    /* 关闭/跳过题目时立刻恢复 BGM 音量，避免音乐一直压着 */
    try {
      if (EG.Audio && typeof EG.Audio.unduck === 'function') EG.Audio.unduck();
    } catch (e2) { /* 忽略 */ }
  };

  EG.Quiz = Q;
  if (typeof module !== 'undefined' && module.exports) module.exports = EG;
})();
