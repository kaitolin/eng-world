/* 怪盗疯人院 · 单词大冒险
 * ui.js —— 界面：标题、HUD、答题、单词本、设置、结算 */
(function () {
  'use strict';
  var EG = window.EG, S = EG.sketch, Q = EG.Quiz;
  var UI = {};
  var el = {}, api = null, session = null, stack = [];
  var toastTimer = 0, bannerTimer = 0, confirmCb = null;
  var bookTab = 'all', bookList = [];

  function $(id) { return document.getElementById(id); }
  function key(id) { return id.replace(/-(\w)/g, function (m, c) { return c.toUpperCase(); }); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function add(parent, tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  function blur() {
    var a = document.activeElement;
    if (a && a.blur && a !== document.body) a.blur();
  }

  /* ---------- 弹层栈 ---------- */
  function open(id) {
    el[id].classList.remove('hidden');
    if (stack.indexOf(id) < 0) stack.push(id);
    api.modal(true);
  }
  function close(id) {
    el[id].classList.add('hidden');
    var i = stack.indexOf(id);
    if (i >= 0) stack.splice(i, 1);
    if (!stack.length) api.modal(false);
  }
  UI.busy = function () { return stack.length > 0; };
  UI.closeTop = function () {
    if (!stack.length) return false;
    var id = stack[stack.length - 1];
    if (id === 'quiz') leave(); else close(id);
    return true;
  };

  /* ---------- 初始化 ---------- */
  UI.init = function (gameApi) {
    api = gameApi;
    ['hud', 'hud-gems', 'hud-hints', 'hud-obj', 'btn-book', 'btn-sound', 'btn-set', 'btn-help', 'btn-act', 'minimap',
      'banner', 'toast', 'loading', 'load-fill', 'title', 'title-art', 't-new', 't-continue', 't-book', 't-set', 't-help',
      'quiz', 'q-icon', 'q-title', 'q-dots', 'q-hearts', 'q-close', 'q-boss', 'q-boss-fill', 'q-boss-text', 'q-body',
      'q-kind', 'q-prompt', 'q-sub', 'q-opts', 'q-spell', 'q-sort', 'q-feedback', 'q-result', 'q-foot', 'q-hint', 'q-speak', 'q-next',
      'book', 'b-close', 'b-tabs', 'b-search', 'b-sum', 'b-list', 'b-practice',
      'set', 's-close', 's-books', 's-spell', 's-listen', 's-sound', 's-rate', 's-rate-val', 's-custom', 's-import',
      's-import-msg', 's-reset-game', 's-reset-words',
      'help', 'h-close', 'win', 'w-p', 'w-stats', 'w-list', 'w-practice', 'w-again', 'w-close',
      'confirm', 'c-text', 'c-yes', 'c-no'].forEach(function (id) { el[key(id)] = $(id); });
    bind();
  };

  function bind() {
    el.tNew.onclick = function () { api.newGame(); };
    el.tContinue.onclick = function () { api.continueGame(); };
    el.tBook.onclick = function () { UI.openBook(); };
    el.tSet.onclick = function () { UI.openSet(); };
    el.tHelp.onclick = function () { UI.openHelp(); };
    el.btnBook.onclick = function () { UI.openBook(); };
    el.btnSet.onclick = function () { UI.openSet(); };
    el.btnHelp.onclick = function () { UI.openHelp(); };
    el.btnSound.onclick = function () { api.toggleSound(); };
    el.btnAct.onclick = function () { api.act(); };
    el.qClose.onclick = function () { leave(); };
    el.qHint.onclick = useHint;
    el.qSpeak.onclick = function () { if (session && session.q) Q.speak(session.q.speak); };
    el.qNext.onclick = function () { next(); };
    el.bClose.onclick = function () { close('book'); };
    el.bTabs.onclick = function (e) {
      var t = e.target.getAttribute && e.target.getAttribute('data-tab');
      if (t) { bookTab = t; renderBook(); }
    };
    el.bSearch.oninput = function () { renderBook(); };
    el.bList.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('.w-row') : null;
      if (!b) return;
      var w = bookList[+b.getAttribute('data-i')];
      if (w) Q.speak(w.w);
    };
    el.bPractice.onclick = function () {
      var ws = Q.mistakes();
      close('book');
      api.practice(ws);
    };
    el.sClose.onclick = function () { close('set'); };
    el.sBooks.onclick = function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-book');
      if (id) toggleBook(id);
    };
    el.sSpell.onchange = function () { Q.opts.spell = el.sSpell.checked; Q.save(); };
    el.sListen.onchange = function () { Q.opts.listen = el.sListen.checked; Q.save(); };
    el.sSound.onchange = function () { api.setSound(el.sSound.checked); };
    el.sRate.oninput = function () {
      Q.opts.rate = +el.sRate.value;
      el.sRateVal.textContent = Q.opts.rate.toFixed(1) + ' 倍速';
      Q.save();
    };
    el.sImport.onclick = importCustom;
    el.sResetGame.onclick = function () {
      UI.confirm('重新开始会清空现在的冒险进度（宝石、铁门、地图），确定吗？', '重新开始', function () { api.resetGame(); });
    };
    el.sResetWords.onclick = function () {
      UI.confirm('清空所有单词的学习记录和错题本？', '清空', function () {
        Q.resetStats();
        UI.toast('学习记录已清空');
      });
    };
    el.hClose.onclick = function () { close('help'); };
    el.wAgain.onclick = function () { close('win'); api.newGame(); };
    el.wPractice.onclick = function () {
      var ws = Q.mistakes();
      close('win');
      api.practice(ws);
    };
    el.wClose.onclick = function () { close('win'); api.toTitle(); };
    el.cYes.onclick = function () {
      var f = confirmCb;
      confirmCb = null;
      close('confirm');
      if (f) f();
    };
    el.cNo.onclick = function () { confirmCb = null; close('confirm'); };
    document.addEventListener('keydown', onKey);
  }

  function onKey(e) {
    if (!stack.length) return;
    var top = stack[stack.length - 1], k = e.key;
    if (top !== 'quiz') {
      if (k === 'Escape') { close(top); e.preventDefault(); }
      return;
    }
    if (k === 'Escape') { leave(); e.preventDefault(); return; }
    var s = session;
    if (!s || !s.q) return;
    if (!el.qFeedback.classList.contains('hidden')) {
      if (k === 'Enter' || k === ' ') { next(); e.preventDefault(); }
      return;
    }
    if (!el.qResult.classList.contains('hidden')) {
      if (k === 'Enter' || k === ' ') {
        var b = el.qResult.querySelector('button');
        if (b) b.click();
        e.preventDefault();
      }
      return;
    }
    var q = s.q;
    if (q.kind === 'spell') {
      if (k === 'Backspace') { backspace(); e.preventDefault(); }
      else if (/^[a-zA-Z'-]$/.test(k)) { typeKey(k); e.preventDefault(); }
    } else if (q.options && q.options.length && k >= '1' && k <= '4') {
      pick(+k - 1);
      e.preventDefault();
    }
  }

  /* ---------- 标题 / HUD / 提示 ---------- */
  function drawTitleArt() {
    var c = el.titleArt, g = c.getContext('2d'), A = EG.ART, i;
    g.clearRect(0, 0, c.width, c.height);
    S.ellipse(g, 260, 176, 215, 18, { fill: '#efe2c6', ink: false, wash: false, alpha: 0.9, seed: 3 });
    for (i = 0; i < 4; i++) S.drawSprite(g, A.gemSprite(i, i % 3), 194 + i * 44, 84 + (i % 2) * 16);
    A.drawEgg(g, 96, 178, { scale: 2.2, seed: 5, hat: 'detective', scarf: '#e8705a', lantern: true, mood: 'happy', pack: '#b07a4a' });
    A.drawEgg(g, 424, 178, { scale: 2.2, seed: 9, flip: true, hat: 'tophat', mask: true, cape: '#6a4fa0', mustache: true, monocle: true, body: '#c9c2e8', mood: 'happy' });
    S.text(g, 'VS', 260, 152, { size: 30, color: '#e8705a', stroke: '#fbf5e6', strokeWidth: 6 });
  }
  UI.showTitle = function (hasSave) {
    stack = [];
    el.title.classList.remove('hidden');
    el.tContinue.classList.toggle('hidden', !hasSave);
    el.hud.classList.add('hidden');
    el.minimap.classList.add('hidden');
    el.btnAct.classList.add('hidden');
    drawTitleArt();
  };
  UI.hideTitle = function () {
    el.title.classList.add('hidden');
    el.hud.classList.remove('hidden');
    el.minimap.classList.remove('hidden');
    el.btnAct.classList.remove('hidden');
  };
  UI.loading = function (p) {
    el.loadFill.style.width = Math.round(p * 100) + '%';
    if (p >= 1) el.loading.classList.add('hidden');
  };
  UI.hud = function (d) {
    if (el.hudGems.getAttribute('data-v') !== String(d.gems)) {
      el.hudGems.setAttribute('data-v', d.gems);
      el.hudGems.textContent = '💎 ' + d.gems;
      el.hudGems.classList.remove('pop');
      void el.hudGems.offsetWidth;
      el.hudGems.classList.add('pop');
    }
    if (el.hudHints.getAttribute('data-v') !== String(d.hints)) {
      el.hudHints.setAttribute('data-v', d.hints);
      el.hudHints.textContent = '💡 ' + d.hints;
    }
    if (el.hudObj.textContent !== d.obj) el.hudObj.textContent = d.obj;
  };
  UI.toast = function (text, ms) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, ms || 1900);
  };
  UI.banner = function (text) {
    el.banner.textContent = text;
    el.banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { el.banner.classList.remove('show'); }, 2300);
  };
  UI.sound = function (on) { el.btnSound.textContent = on ? '🔊' : '🔇'; };
  UI.touch = function (on) { document.body.classList.toggle('touch', on); };
  UI.confirm = function (text, yes, cb) {
    el.cText.textContent = text;
    el.cYes.textContent = yes || '确定';
    confirmCb = cb;
    open('confirm');
  };

  /* ---------- 答题 ---------- */
  /* cfg: icon, title, need, hearts(0=不限), kinds[], words[](可选，限定词), boss, reward, winText, onEnd(result) */
  UI.encounter = function (cfg) {
    session = {
      cfg: cfg, need: cfg.need, done: 0, wrong: 0, hearts: cfg.hearts || 0, hp: cfg.need,
      q: null, locked: false, picked: [], spell: [], usedHint: false, timer: 0, last: 0
    };
    el.quiz.classList.remove('hidden');
    if (stack.indexOf('quiz') < 0) stack.push('quiz');
    resetView();
    next();
  };

  function resetView() {
    el.qBody.classList.remove('hidden');
    el.qFoot.classList.remove('hidden');
    el.qFeedback.classList.add('hidden');
    el.qResult.classList.add('hidden');
    el.qNext.classList.add('hidden');
  }

  function next() {
    var s = session;
    if (!s) return;
    var now = Date.now();
    if (s.auto && now - s.last < 180) return;
    s.last = now;
    s.auto = false;
    clearTimeout(s.timer);
    if (s.done >= s.need) { finish(true); return; }
    if (s.cfg.hearts && s.hearts <= 0) { finish(false); return; }
    var q = s.cfg.words ? Q.make(Q.pick(s.cfg.words), Q.pickKind(s.cfg.kinds)) : Q.next(s.cfg.kinds);
    if (!q) { finish(true); return; }
    s.q = q;
    s.locked = false;
    s.picked = [];
    s.spell = [];
    s.usedHint = false;
    resetView();
    renderQ();
    blur();
  }

  function renderQ() {
    var s = session, q = s.q, cfg = s.cfg, i;
    el.qIcon.textContent = cfg.icon || '❓';
    el.qTitle.textContent = cfg.title || '';
    var dots = '';
    for (i = 0; i < s.need; i++) dots += '<i class="dot' + (i < s.done ? ' on' : '') + '"></i>';
    el.qDots.innerHTML = dots;
    var hs = '';
    if (cfg.hearts) for (i = 0; i < cfg.hearts; i++) hs += '<span class="' + (i < s.hearts ? '' : 'lost') + '">❤️</span>';
    el.qHearts.innerHTML = hs;
    el.qBoss.classList.toggle('hidden', !cfg.boss);
    if (cfg.boss) {
      el.qBossFill.style.width = (s.hp / s.need * 100) + '%';
      el.qBossText.textContent = '怪盗 ' + s.hp + ' / ' + s.need;
    }
    el.qKind.textContent = q.title;
    el.qPrompt.textContent = q.prompt;
    el.qPrompt.className = 'q-prompt ' + (q.kind === 'pic' || q.kind === 'listen' ? 'emoji' : (q.kind === 'zh2en' || q.kind === 'spell' ? 'zh' : 'en'));
    el.qSub.textContent = q.sub || '';

    el.qOpts.innerHTML = '';
    var hasOpts = !!(q.options && q.options.length);
    el.qOpts.classList.toggle('hidden', !hasOpts);
    if (hasOpts) {
      q.options.forEach(function (o, n) {
        var b = add(el.qOpts, 'button', 'opt');
        add(b, 'b', 'num', String(n + 1));
        b.appendChild(document.createTextNode(o.text));
        b.onclick = function () { pick(n); };
      });
    }

    el.qSpell.innerHTML = '';
    el.qSpell.classList.toggle('hidden', q.kind !== 'spell');
    if (q.kind === 'spell') {
      var slots = add(el.qSpell, 'div', 'slots');
      for (i = 0; i < q.answer.length; i++) add(slots, 'div', 'slot', '');
      var keys = add(el.qSpell, 'div', 'keys');
      q.letters.forEach(function (ch, n) {
        var b = add(keys, 'button', 'key', ch);
        b.onclick = function () { typeLetter(n); };
      });
      var back = add(keys, 'button', 'key back', '⌫');
      back.onclick = backspace;
    }

    el.qSort.innerHTML = '';
    el.qSort.classList.toggle('hidden', q.kind !== 'sort');
    if (q.kind === 'sort') {
      var chips = add(el.qSort, 'div', 'chips');
      q.chips.forEach(function (c, n) {
        var b = add(chips, 'button', 'chip', c.text);
        b.onclick = function () { toggleChip(n); };
      });
      var okb = add(el.qSort, 'button', 'btn small', '选好了');
      okb.disabled = true;
      okb.onclick = confirmSort;
    }

    var canSpeak = !!q.speak && (q.kind === 'en2zh' || q.kind === 'pic' || q.kind === 'listen');
    el.qSpeak.classList.toggle('hidden', !canSpeak);
    if (q.kind === 'listen') Q.speak(q.speak);
    var hints = api.hints();
    el.qHint.classList.toggle('hidden', !(hints > 0));
    el.qHint.textContent = '💡 提示卡 ×' + hints;
  }

  function pick(i) {
    var s = session, q = s.q;
    if (!s || s.locked) return;
    var o = q.options[i], b = el.qOpts.children[i];
    if (!o || !b || b.classList.contains('off')) return;
    b.classList.add(o.ok ? 'ok' : 'bad');
    if (!o.ok) {
      for (var k = 0; k < q.options.length; k++) if (q.options[k].ok) el.qOpts.children[k].classList.add('ok');
    }
    judge(o.ok);
  }

  function drawSlots() {
    var s = session, q = s.q, slots = el.qSpell.querySelectorAll('.slot');
    for (var k = 0; k < slots.length; k++) slots[k].textContent = k < s.spell.length ? q.letters[s.spell[k]] : '';
  }
  function markSlots(ok) {
    var slots = el.qSpell.querySelectorAll('.slot');
    for (var k = 0; k < slots.length; k++) slots[k].classList.add(ok ? 'ok' : 'bad');
  }
  function typeLetter(i) {
    var s = session, q = s.q;
    if (!s || s.locked || q.kind !== 'spell') return;
    var b = el.qSpell.querySelectorAll('.key')[i];
    if (!b || b.classList.contains('used')) return;
    b.classList.add('used');
    s.spell.push(i);
    drawSlots();
    if (s.spell.length === q.answer.length) {
      var ok = s.spell.map(function (n) { return q.letters[n]; }).join('').toLowerCase() === q.answer.toLowerCase();
      markSlots(ok);
      judge(ok);
    }
  }
  function typeKey(ch) {
    var keys = el.qSpell.querySelectorAll('.key'), at = -1;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].classList.contains('used')) continue;
      if (keys[i].textContent === ch) { at = i; break; }
      if (at < 0 && keys[i].textContent.toLowerCase() === ch.toLowerCase()) at = i;
    }
    if (at >= 0) typeLetter(at);
  }
  function backspace() {
    var s = session;
    if (!s || s.locked || s.q.kind !== 'spell' || !s.spell.length) return;
    var i = s.spell.pop();
    el.qSpell.querySelectorAll('.key')[i].classList.remove('used');
    drawSlots();
  }

  function toggleChip(i) {
    var s = session, q = s.q;
    if (!s || s.locked) return;
    var b = el.qSort.querySelectorAll('.chip')[i];
    if (b.classList.contains('off')) return;
    var at = s.picked.indexOf(i);
    if (at >= 0) { s.picked.splice(at, 1); b.classList.remove('sel'); }
    else {
      if (s.picked.length >= q.need) return;
      s.picked.push(i);
      b.classList.add('sel');
    }
    el.qSort.querySelector('.btn').disabled = s.picked.length !== q.need;
  }
  function confirmSort() {
    var s = session, q = s.q, chips = el.qSort.querySelectorAll('.chip'), ok = true;
    if (!s || s.locked || s.picked.length !== q.need) return;
    for (var i = 0; i < q.chips.length; i++) {
      if (q.chips[i].ok) chips[i].classList.add('ok');
      else if (s.picked.indexOf(i) >= 0) { chips[i].classList.add('bad'); ok = false; }
    }
    judge(ok);
  }

  function spellHint() {
    var s = session, q = s.q, keys = el.qSpell.querySelectorAll('.key');
    while (s.spell.length && q.letters[s.spell[s.spell.length - 1]] !== q.answer[s.spell.length - 1]) {
      keys[s.spell.pop()].classList.remove('used');
    }
    var k = s.spell.length;
    if (k < q.answer.length) {
      for (var i = 0; i < q.letters.length; i++) {
        if (!keys[i].classList.contains('used') && q.letters[i] === q.answer[k]) {
          keys[i].classList.add('used');
          s.spell.push(i);
          break;
        }
      }
    }
    drawSlots();
    if (s.spell.length === q.answer.length) {
      markSlots(true);
      judge(true);
    }
  }

  function useHint() {
    var s = session, q = s.q;
    if (!s || s.locked || s.usedHint || !api.useHint()) return;
    s.usedHint = true;
    var i, n;
    if (q.kind === 'spell') {
      spellHint();
    } else if (q.kind === 'sort') {
      var chips = el.qSort.querySelectorAll('.chip');
      for (i = 0, n = 0; i < q.chips.length && n < 2; i++) {
        if (!q.chips[i].ok) { chips[i].classList.add('off'); n++; }
      }
    } else {
      var idx = [];
      for (i = 0; i < q.options.length; i++) if (!q.options[i].ok) idx.push(i);
      for (n = 0; n < 2 && idx.length; n++) {
        var j = (Math.random() * idx.length) | 0;
        el.qOpts.children[idx[j]].classList.add('off');
        idx.splice(j, 1);
      }
    }
    el.qHint.classList.add('hidden');
    api.sfx('hint');
  }

  function judge(ok) {
    var s = session, q = s.q;
    if (!s || s.locked) return;
    s.locked = true;
    s.last = Date.now();
    Q.record(q.word, ok);
    if (ok) {
      s.done++;
      if (s.cfg.boss) s.hp = Math.max(0, s.hp - 1);
      api.sfx(s.cfg.boss ? 'hit' : 'ok');
    } else {
      s.wrong++;
      if (s.cfg.hearts) s.hearts--;
      api.sfx('bad');
    }
    showFeedback(ok);
    blur();
  }

  function showFeedback(ok) {
    var s = session, q = s.q, w = q.word;
    el.qFeedback.innerHTML = '';
    add(el.qFeedback, 'div', 'fb-title ' + (ok ? 'good' : 'bad'), ok ? '✅ 答对了！' : '❌ 正确答案：' + q.answer);
    var line = add(el.qFeedback, 'div', 'fb-word');
    add(line, 'span', 'fb-e', w.e || '');
    add(line, 'span', 'fb-w', w.w);
    add(line, 'span', 'fb-z', w.zh);
    var sp = add(line, 'button', 'ibtn', '🔊');
    sp.title = '听发音';
    sp.onclick = function () { Q.speak(w.w); };
    el.qFeedback.classList.remove('hidden');
    el.qNext.classList.remove('hidden');
    if (ok) {
      s.auto = true;
      clearTimeout(s.timer);
      s.timer = setTimeout(next, 1300);
    }
  }

  function finish(win) {
    var s = session, cfg = s.cfg;
    clearTimeout(s.timer);
    el.qBody.classList.add('hidden');
    el.qFoot.classList.add('hidden');
    el.qFeedback.classList.add('hidden');
    el.qResult.innerHTML = '';
    el.qResult.classList.remove('hidden');
    add(el.qResult, 'div', 'res-title ' + (win ? 'good' : 'bad'), win ? (cfg.winText || '太棒了！') : '差一点点！');
    add(el.qResult, 'div', 'res-text', win ? (cfg.reward || '') : '别灰心，再试一次！答错的词已经记进错题本。');
    var row = add(el.qResult, 'div', 'res-btns');
    if (win) {
      add(row, 'button', 'btn', '继续 ▶').onclick = function () {
        closeQuiz();
        cfg.onEnd({ win: true, right: s.done, wrong: s.wrong });
      };
      api.sfx('win');
    } else {
      add(row, 'button', 'btn', '再挑战').onclick = function () {
        s.done = 0; s.wrong = 0; s.hearts = cfg.hearts || 0; s.hp = cfg.need;
        s.last = 0;
        resetView();
        next();
      };
      add(row, 'button', 'btn ghost', '先离开').onclick = function () {
        closeQuiz();
        cfg.onEnd({ win: false });
      };
    }
    blur();
  }

  function closeQuiz() {
    if (session) clearTimeout(session.timer);
    session = null;
    el.quiz.classList.add('hidden');
    var i = stack.indexOf('quiz');
    if (i >= 0) stack.splice(i, 1);
    Q.stopSpeak();
    if (!stack.length) api.modal(false);
  }
  function leave() {
    if (!session) return;
    var cfg = session.cfg;
    closeQuiz();
    cfg.onEnd({ win: false, left: true });
  }

  UI.current = function () { return session ? session.q : null; };

  /* ---------- 单词本 ---------- */
  UI.openBook = function (tab) {
    if (tab) bookTab = tab;
    renderBook();
    open('book');
  };
  function renderBook() {
    var q = el.bSearch.value.trim().toLowerCase(), html = '', n = 0, sum = Q.summary();
    el.bSum.textContent = '词库 ' + sum.total + ' 词 · 学过 ' + sum.seen + ' · 已掌握 ' + sum.mastered + ' · 错题 ' + sum.wrong;
    var tabs = el.bTabs.querySelectorAll('.tab');
    for (var t = 0; t < tabs.length; t++) tabs[t].classList.toggle('on', tabs[t].getAttribute('data-tab') === bookTab);
    bookList = [];
    Q.units().forEach(function (u) {
      var ws = u.words.filter(function (w) {
        var s = Q.stat(w.w);
        if (bookTab === 'wrong' && !(s.b > 0)) return false;
        if (bookTab === 'mastered' && !(s.o > 0 && s.b === 0)) return false;
        if (bookTab === 'new' && s.s > 0) return false;
        if (q && w.w.toLowerCase().indexOf(q) < 0 && w.zh.indexOf(q) < 0) return false;
        return true;
      });
      if (!ws.length) return;
      html += '<h4>' + esc(u.book + ' · ' + u.title) + '</h4><div class="w-grid">';
      ws.forEach(function (w) {
        var s = Q.stat(w.w);
        var cls = s.b > 0 ? 'bad' : (s.o > 0 ? 'good' : (s.s > 0 ? 'mid' : ''));
        html += '<button class="w-row ' + cls + '" data-i="' + bookList.length + '"><span class="w-e">' + esc(w.e) +
          '</span><span class="w-w">' + esc(w.w) + '</span><span class="w-z">' + esc(w.zh) + '</span></button>';
        bookList.push(w);
        n++;
      });
      html += '</div>';
    });
    el.bList.innerHTML = html || '<div class="empty">这里还没有单词～</div>';
    el.bPractice.classList.toggle('hidden', bookTab !== 'wrong' || !n);
    el.bPractice.textContent = '练习错题（' + n + '）';
  }

  /* ---------- 设置 ---------- */
  UI.openSet = function () {
    renderSet();
    open('set');
  };
  function renderSet() {
    var btns = el.sBooks.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var id = btns[i].getAttribute('data-book');
      btns[i].classList.toggle('on', Q.books.indexOf(id) >= 0);
      if (id === 'custom') btns[i].disabled = !Q.custom.length;
    }
    if (document.activeElement !== el.sCustom) el.sCustom.value = Q.customText || '';
    el.sSpell.checked = Q.opts.spell;
    el.sListen.checked = Q.opts.listen;
    el.sListen.disabled = !Q.canSpeak();
    el.sSound.checked = api.soundOn();
    el.sRate.value = Q.opts.rate;
    el.sRateVal.textContent = (+Q.opts.rate).toFixed(1) + ' 倍速';
  }
  function toggleBook(id) {
    var ids = Q.books.slice(), i = ids.indexOf(id);
    if (i >= 0) ids.splice(i, 1); else ids.push(id);
    if (!ids.length) { UI.toast('至少要选一本词库'); return; }
    Q.setBooks(ids);
    Q.save();
    api.cfgChanged();
    renderSet();
  }
  function importCustom() {
    var r = Q.parseCustom(el.sCustom.value);
    if (!r.n) {
      el.sImportMsg.textContent = '没有读到单词，检查一下格式吧';
      return;
    }
    var ids = Q.books.filter(function (b) { return b !== 'custom'; });
    ids.push('custom');
    Q.setBooks(ids);
    Q.save();
    api.cfgChanged();
    el.sImportMsg.textContent = '导入成功：' + r.n + ' 个词' + (r.bad ? '（跳过 ' + r.bad + ' 行）' : '');
    renderSet();
  }

  /* ---------- 帮助 / 结算 ---------- */
  UI.openHelp = function () { open('help'); };
  UI.openWin = function (r) {
    el.wP.textContent = r.gems >= r.gemTotal ? '怪盗被抓住了，单词宝石全部找回！'
      : '怪盗被抓住了！地图里还藏着 ' + (r.gemTotal - r.gems) + ' 颗宝石，下次把它们全找回来吧';
    el.wStats.innerHTML = '';
    [['⏱ 用时', r.time], ['💎 宝石', r.gems + ' / ' + r.gemTotal], ['🎯 正确率', r.acc + '%'], ['📖 掌握单词', r.mastered + ' / ' + r.total]]
      .forEach(function (p) {
        var d = add(el.wStats, 'div', 'stat');
        add(d, 'b', '', p[1]);
        add(d, 'span', '', p[0]);
      });
    el.wList.innerHTML = '';
    if (!r.wrong.length) add(el.wList, 'div', 'empty', '全部答对，太厉害了！');
    r.wrong.forEach(function (w) {
      var b = add(el.wList, 'button', 'w-row bad');
      add(b, 'span', 'w-e', w.e || '');
      add(b, 'span', 'w-w', w.w);
      add(b, 'span', 'w-z', w.zh);
      b.onclick = function () { Q.speak(w.w); };
    });
    el.wPractice.classList.toggle('hidden', !r.wrong.length);
    open('win');
  };

  EG.UI = UI;
})();
