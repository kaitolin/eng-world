/* 怪盗疯人院 · 单词大冒险
 * quiz.js —— 词库管理、出题、错题记录、朗读 */
(function () {
  'use strict';
  var EG = window.EG;
  var STORE = 'egg-detective-words-v1';
  var Q = {};
  var pool = [], units = [], recent = [];

  Q.opts = { spell: true, listen: true, rate: 0.9 };
  Q.stats = {};
  Q.books = ['4a'];
  Q.custom = [];
  Q.customText = '';

  function norm(w) {
    return { w: String(w.w || '').trim(), zh: String(w.zh || '').trim(), c: w.c || 'other', u: w.u || 'custom', e: w.e || '', p: w.p ? 1 : 0 };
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

  /* ---------- 词库 ---------- */
  Q.setBooks = function (ids) {
    Q.books = ids.slice();
    var raw = [];
    units = [];
    EG.WORDS.books.forEach(function (b) {
      if (ids.indexOf(b.id) < 0) return;
      b.units.forEach(function (u) {
        var ws = u.words.map(norm);
        units.push({ id: u.id, title: u.title, book: b.name, bookId: b.id, words: ws });
        ws.forEach(function (w) { raw.push(w); });
      });
    });
    if (ids.indexOf('custom') >= 0 && Q.custom.length) {
      var cw = Q.custom.map(norm);
      units.push({ id: 'custom', title: '我的词表', book: '自定义', bookId: 'custom', words: cw });
      cw.forEach(function (w) { raw.push(w); });
    }
    var seen = {};
    pool = raw.filter(function (w) {
      var k = w.w.toLowerCase();
      if (seen[k]) return false;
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

  /* ---------- 抽取单词 ---------- */
  Q.pick = function (list) {
    var src = list && list.length ? list : pool;
    if (!src.length) return null;
    var cands = src.filter(function (w) { return recent.indexOf(w.w) < 0; });
    if (cands.length < 4) { recent = []; cands = src; }
    var tot = 0;
    var ws = cands.map(function (w) {
      var s = Q.stats[w.w] || { s: 0, o: 0, b: 0 };
      var wt = 1 + (s.b > 0 ? 2.5 : 0) + (s.s === 0 ? 2 : 0) - (s.o >= 3 ? 0.5 : 0);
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
  function pushRecent(w) {
    recent.push(w.w);
    if (recent.length > 14) recent.shift();
  }

  /* ---------- 干扰项 ---------- */
  function distractors(word, n, mode) {
    var seen = {}, out = [];
    seen[word.zh] = 1;
    seen[word.w.toLowerCase()] = 1;
    if (word.e) seen[word.e] = 1;
    function ok(w) {
      if (w === word) return false;
      if (w.zh === word.zh || w.w.toLowerCase() === word.w.toLowerCase()) return false;
      if (mode === 'en' && word.e && w.e === word.e) return false;
      return true;
    }
    var groups = [
      shuffle(pool.filter(function (w) { return ok(w) && w.c === word.c && w.c !== 'other'; })),
      shuffle(pool.filter(function (w) { return ok(w) && w.u === word.u; })),
      shuffle(pool.filter(function (w) { return ok(w); }))
    ];
    groups.forEach(function (list) {
      for (var i = 0; i < list.length && out.length < n; i++) {
        var w = list[i];
        if (seen[w.zh] || seen[w.w.toLowerCase()]) continue;
        if (mode === 'en' && w.e && seen[w.e]) continue;
        out.push(w);
        seen[w.zh] = 1;
        seen[w.w.toLowerCase()] = 1;
        if (w.e) seen[w.e] = 1;
      }
    });
    return out;
  }
  function options(word, mode) {
    var ds = distractors(word, 3, mode);
    var arr = [{ text: mode === 'zh' ? word.zh : word.w, ok: true, word: word }];
    ds.forEach(function (w) { arr.push({ text: mode === 'zh' ? w.zh : w.w, ok: false, word: w }); });
    return shuffle(arr);
  }

  /* ---------- 题型 ---------- */
  function canDo(word, kind) {
    if (kind === 'pic') return !!word.e;
    if (kind === 'listen') return Q.opts.listen && Q.canSpeak();
    if (kind === 'spell') return Q.opts.spell && !word.p && /^[A-Za-z][A-Za-z'-]*$/.test(word.w) && word.w.length >= 3 && word.w.length <= 10;
    if (kind === 'fill') return !!word.p && word.w.split(' ').length >= 2;
    if (kind === 'sort') return EG.WORDS.sortable.some(function (c) {
      var n = 0;
      for (var i = 0; i < pool.length; i++) if (pool[i].c === c && n++ >= 3) return true;
      return false;
    });
    return kind === 'en2zh' || kind === 'zh2en';
  }
  function fallback(word) {
    var order = ['en2zh', 'zh2en', 'pic', 'spell', 'listen'];
    for (var i = 0; i < order.length; i++) if (canDo(word, order[i])) return order[i];
    return 'en2zh';
  }
  Q.canDo = canDo;
  Q.pickKind = function (kinds) {
    if (!kinds || !kinds.length) return 'en2zh';
    return kinds[(Math.random() * kinds.length) | 0];
  };

  function makeSort() {
    var cats = EG.WORDS.sortable.filter(function (c) {
      var n = 0;
      for (var i = 0; i < pool.length; i++) if (pool[i].c === c && n++ >= 3) return true;
      return false;
    });
    if (!cats.length) return null;
    var c = cats[(Math.random() * cats.length) | 0];
    var inC = shuffle(pool.filter(function (w) { return w.c === c; })).slice(0, 3);
    var used = {}, outs = [];
    var outC = shuffle(pool.filter(function (w) { return w.c !== c && w.c !== 'other' && EG.WORDS.sortable.indexOf(w.c) >= 0; }));
    for (var i = 0; i < outC.length && outs.length < 3; i++) {
      if (used[outC[i].c]) continue;
      used[outC[i].c] = 1;
      outs.push(outC[i]);
    }
    if (outs.length < 3) return null;
    var chips = shuffle(inC.concat(outs).map(function (w) { return { text: w.w, ok: inC.indexOf(w) >= 0, word: w }; }));
    return {
      kind: 'sort', word: inC[0], cat: c, catName: EG.WORDS.categories[c],
      title: '单词归类', prompt: '找出属于「' + EG.WORDS.categories[c] + '」的 3 个单词',
      chips: chips, need: 3, options: [], answer: inC.map(function (w) { return w.w; }).join(' / ')
    };
  }

  Q.make = function (word, kind) {
    if (!word) return null;
    var k = kind;
    if (k === 'sort') {
      var sq = makeSort();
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
    } else if (k === 'fill') {
      var parts = word.w.split(' '), cand = [];
      for (var i = 0; i < parts.length; i++) if (parts[i].length >= 3) cand.push(i);
      var bi = cand.length ? cand[(Math.random() * cand.length) | 0] : parts.length - 1;
      var ans = parts[bi];
      q.title = '短语填空';
      q.prompt = parts.map(function (p, n) { return n === bi ? '______' : p; }).join(' ');
      q.sub = word.zh;
      var ds = shuffle(pool.filter(function (w) {
        return !/\s/.test(w.w) && w.w.length <= 9 && w.w.toLowerCase() !== ans.toLowerCase();
      })).slice(0, 3);
      q.options = shuffle([{ text: ans, ok: true, word: word }].concat(ds.map(function (w) { return { text: w.w, ok: false, word: w }; })));
      q.answer = ans;
      q.speak = word.w;
    }
    return q;
  };

  /* 先选题型，再从适合的单词里抽 */
  Q.next = function (kinds, list) {
    var kind = Q.pickKind(kinds);
    if (kind === 'sort') {
      var sq = makeSort();
      if (sq) { pushRecent(sq.word); return sq; }
      kind = 'en2zh';
    }
    var src = list && list.length ? list : pool;
    var sub = src.filter(function (w) { return canDo(w, kind); });
    if (!sub.length) { kind = 'en2zh'; sub = src; }
    return Q.make(Q.pick(sub), kind);
  };

  /* ---------- 记录 ---------- */
  Q.record = function (word, ok) {
    var s = Q.stats[word.w] || (Q.stats[word.w] = { s: 0, o: 0, b: 0 });
    s.s++;
    if (ok) s.o++; else s.b++;
    Q.save();
  };
  Q.stat = function (w) { return Q.stats[w] || { s: 0, o: 0, b: 0 }; };
  Q.mistakes = function () {
    return pool.filter(function (w) { return Q.stats[w.w] && Q.stats[w.w].b > 0; })
      .sort(function (a, b) { return Q.stats[b.w].b - Q.stats[a.w].b; });
  };
  Q.summary = function () {
    var seen = 0, mastered = 0, wrong = 0, right = 0, bad = 0;
    pool.forEach(function (w) {
      var s = Q.stats[w.w];
      if (!s || !s.s) return;
      seen++;
      right += s.o;
      bad += s.b;
      if (s.b > 0) wrong++;
      else mastered++;
    });
    return { total: pool.length, seen: seen, mastered: mastered, wrong: wrong, right: right, bad: bad };
  };
  Q.resetStats = function () { Q.stats = {}; Q.save(); };

  Q.save = function () {
    try {
      localStorage.setItem(STORE, JSON.stringify({ stats: Q.stats, opts: Q.opts, books: Q.books, custom: Q.customText }));
    } catch (e) { /* 隐私模式下可能不可用 */ }
  };
  Q.init = function (cfg) {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw) {
        Q.stats = raw.stats || {};
        if (raw.opts) { Q.opts.spell = raw.opts.spell !== false; Q.opts.listen = raw.opts.listen !== false; Q.opts.rate = +raw.opts.rate || 0.9; }
        if (raw.books && raw.books.length) Q.books = raw.books;
        if (raw.custom) Q.parseCustom(raw.custom);
      }
    } catch (e) { /* 忽略损坏的存档 */ }
    if (cfg && cfg.books) Q.books = cfg.books;
    if (Q.books.indexOf('custom') >= 0 && !Q.custom.length) Q.books = ['4a'];
    Q.setBooks(Q.books);
  };

  /* ---------- 朗读 ---------- */
  var voice = null;
  function pickVoice() {
    if (!('speechSynthesis' in window)) return;
    var vs = window.speechSynthesis.getVoices() || [];
    var pref = ['en-GB', 'en-US', 'en-AU', 'en-'];
    for (var p = 0; p < pref.length && !voice; p++) {
      for (var i = 0; i < vs.length; i++) {
        var lang = String(vs[i].lang || '').replace('_', '-');
        if (lang.indexOf(pref[p]) === 0) { voice = vs[i]; break; }
      }
    }
  }
  if ('speechSynthesis' in window) {
    pickVoice();
    if (window.speechSynthesis.onvoiceschanged !== undefined) window.speechSynthesis.onvoiceschanged = pickVoice;
  }
  Q.canSpeak = function () { return 'speechSynthesis' in window; };
  Q.speak = function (text, rate) {
    if (!('speechSynthesis' in window) || !text) return false;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = voice ? voice.lang : 'en-GB';
      if (voice) u.voice = voice;
      u.rate = rate || Q.opts.rate || 0.9;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  };
  Q.stopSpeak = function () {
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) { /* 忽略 */ }
  };

  EG.Quiz = Q;
})();
