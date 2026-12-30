/* 怪盗疯人院 · 单词大冒险
 * ui.js —— 界面：一级主标题、二级选关与规则、多人联机大厅、HUD、主动技能、答题（连击/暴击/二阶段）、单词本星级、侦探档案勋章、设置、结算评级 */
(function () {
  'use strict';
  var EG = window.EG, S = EG.sketch, Q = EG.Quiz, Net = EG.Net;
  var UI = {};
  var el = {}, api = null, session = null, pausedBoss = null, stack = [];
  var toastTimer = 0, bannerTimer = 0, confirmCb = null;
  var bookTab = 'all', bookList = [];
  var mpProfile = null, mpView = 'entry';
  var inGame = false;
  var lastBuffKey = '', lastPeersHtml = '', lastPeerMode = 'coop';
  var lastWinData = null, speakToken = 0;
  var skillWasCooling = { dash: false, flare: false };
  var LEVEL_ICONS = { asylum: '🏥', manor: '🏰', clockwork: '🕰️', random: '🎲' };
  var MUT_ICONS = { standard: '⚖️', treasure: '🎁', stealth: '🥷', blitz: '⚡' };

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
  function fmtSec(sec) {
    if (sec == null || !isFinite(sec) || sec <= 0) return '--';
    var t = Math.round(sec);
    var m = Math.floor(t / 60), s = t % 60;
    return m > 0 ? (m + '分' + (s < 10 ? '0' : '') + s + '秒') : (s + '秒');
  }
  function starStr(n) {
    if (n >= 3) return '★★★';
    if (n === 2) return '★★☆';
    if (n === 1) return '★☆☆';
    return '新词';
  }
  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  /* ---------- 弹层栈 ---------- */
  function open(id) {
    if (!el[id]) return;
    el[id].classList.remove('hidden');
    if (stack.indexOf(id) < 0) stack.push(id);
    api.modal(true);
  }
  function close(id) {
    if (!el[id]) return;
    el[id].classList.add('hidden');
    var i = stack.indexOf(id);
    if (i >= 0) stack.splice(i, 1);
    if (!stack.length) api.modal(false);
  }
  UI.busy = function () { return stack.length > 0; };
  UI.closeTop = function () {
    if (!stack.length) return false;
    var id = stack[stack.length - 1];
    if (id === 'quiz') leave();
    else if (id === 'mp') closeMpBtn();
    else close(id);
    return true;
  };

  /* ---------- 初始化 ---------- */
  UI.init = function (gameApi) {
    api = gameApi;
    ['hud', 'hud-gems', 'hud-hints', 'hud-combo', 'hud-buffs', 'hud-obj', 'hud-room', 'hud-mutator', 'hud-ping', 'hud-peers',
      'reconnect-bar', 'onboard-tip', 'onboard-text', 'emote-toggle', 'emote-bar', 'skill-bar', 'btn-dash', 'dash-cd', 'btn-flare', 'flare-cd',
      'btn-home', 'btn-leave-room', 'btn-book', 'btn-music', 'btn-sound', 'btn-set', 'btn-help', 'btn-act', 'btn-carry', 'minimap',
      'banner', 'toast', 'loading', 'load-fill',
      'title', 'title-art', 't-new', 't-mp', 't-continue', 't-continue-meta', 't-book', 't-profile', 't-set', 't-help',
      'setup', 'st-back', 'st-levels', 'st-seed-row', 'st-seed-label', 'st-seed-roll',
      'st-mutators', 'st-mutator-desc', 'st-start',
      'quiz', 'q-icon', 'q-title', 'q-dots', 'q-hearts', 'q-close',
      'q-badges', 'q-combo', 'q-shield', 'q-ambush',
      'q-boss', 'q-boss-fill', 'q-boss-text', 'q-boss-note',
      'q-body', 'q-kind', 'q-stars', 'q-speed-wrap', 'q-speed-lbl', 'q-speed-track', 'q-speed-fill', 'q-prompt', 'q-sub', 'q-opts', 'q-spell', 'q-sort',
      'q-feedback', 'q-result', 'q-foot', 'q-hint', 'q-speak', 'q-next',
      'book', 'b-close', 'b-tabs', 'b-search', 'b-sum', 'b-list', 'b-practice',
      'profile', 'p-close', 'p-stats', 'p-medals',
      'set', 's-close', 's-books', 's-spell', 's-listen', 's-sound', 's-music', 's-rate', 's-rate-val', 's-custom', 's-import',
      's-import-msg', 's-home', 's-reset-game', 's-reset-words',
      'help', 'h-close',
      'win', 'w-grade', 'w-p', 'w-medals', 'w-awards', 'w-board', 'w-stats', 'w-list', 'w-lobby', 'w-rematch', 'w-practice', 'w-again', 'w-close',
      'mp', 'mp-title', 'mp-close', 'mp-entry', 'mp-avatar', 'mp-name', 'mp-skins', 'mp-create', 'mp-code', 'mp-join',
      'mp-err', 'mp-lobby', 'mp-room-code', 'mp-copy', 'mp-leave', 'mp-players', 'mp-mode', 'mp-rescue', 'mp-levels',
      'mp-seed-wrap', 'mp-seed-val', 'mp-seed-roll', 'mp-mutators', 'mp-mutator-desc', 'mp-shared-books', 'mp-lock',
      'mp-lobby-skins', 'mp-lobby-tip', 'mp-ready', 'mp-start',
      'confirm', 'c-text', 'c-yes', 'c-no'].forEach(function (id) { el[key(id)] = $(id); });
    mpProfile = Net ? Net.loadProfile() : { name: '蛋仔', skin: 'yellow' };
    buildLevelButtons();
    buildMutatorButtons();
    buildSkinButtons();
    bind();
  };

  function buildLevelButtons() {
    var levels = EG.LEVELS || [{ id: 'asylum', name: '经典疯人院', desc: '', badge: '经典' }];
    el.stLevels.innerHTML = '';
    el.mpLevels.innerHTML = '';
    levels.forEach(function (lv) {
      var card = add(el.stLevels, 'button', 'stage-card');
      card.setAttribute('data-level', lv.id);
      var top = add(card, 'div', 'st-top');
      add(top, 'span', 'st-ico', LEVEL_ICONS[lv.id] || '🗺️');
      add(top, 'span', 'st-name', lv.name);
      if (lv.badge) add(top, 'span', 'st-badge', lv.badge);
      add(card, 'div', 'st-desc', lv.desc || '');
      add(card, 'span', 'st-chk', '✓');

      var b2 = add(el.mpLevels, 'button', '', lv.name);
      b2.setAttribute('data-level', lv.id);
      if (lv.desc) b2.title = lv.desc;
    });
  }

  function buildMutatorButtons() {
    var muts = EG.MUTATORS || [{ id: 'standard', name: '标准冒险', desc: '均衡的宝石、巡逻小兵与道具配置' }];
    el.stMutators.innerHTML = '';
    el.mpMutators.innerHTML = '';
    muts.forEach(function (m) {
      var ico = MUT_ICONS[m.id] || '✨';
      var b1 = add(el.stMutators, 'button', '', ico + ' ' + m.name);
      b1.setAttribute('data-mutator', m.id);
      b1.title = m.desc || '';
      var b2 = add(el.mpMutators, 'button', '', ico + ' ' + m.name);
      b2.setAttribute('data-mutator', m.id);
      b2.title = m.desc || '';
    });
  }

  function addSkinBtn(parent, sk, compact) {
    var b = add(parent, 'button', 'skin-btn' + (compact ? ' dot' : ''));
    b.setAttribute('data-skin', sk.id);
    b.type = 'button';
    b.title = sk.name;
    var dot = add(b, 'span', 'peer-dot');
    dot.style.background = sk.body;
    if (!compact) b.appendChild(document.createTextNode(sk.name));
    return b;
  }
  function buildSkinButtons() {
    if (!Net) return;
    el.mpSkins.innerHTML = '';
    if (el.mpLobbySkins) el.mpLobbySkins.innerHTML = '';
    Net.SKINS.forEach(function (sk) {
      addSkinBtn(el.mpSkins, sk, false);
      if (el.mpLobbySkins) addSkinBtn(el.mpLobbySkins, sk, true);
    });
  }
  function chooseSkin(skinId, fromLobby) {
    if (!skinId) return;
    mpProfile.skin = skinId;
    if (Net) Net.saveProfile({ skin: mpProfile.skin });
    renderMpSkins();
    drawAvatarPreview(mpProfile.skin);
    if (fromLobby && api.mpUpdateProfile) api.mpUpdateProfile({ skin: mpProfile.skin });
    api.sfx('click');
  }

  function drawAvatarPreview(skinId) {
    if (!el.mpAvatar || !EG.ART || !Net) return;
    var c = el.mpAvatar, g = c.getContext('2d'), sk = Net.skinOf(skinId);
    g.clearRect(0, 0, c.width, c.height);
    S.ellipse(g, 55, 96, 32, 9, { fill: '#efe2c6', ink: false, wash: false, alpha: 0.9, seed: 3 });
    EG.ART.drawEgg(g, 55, 95, {
      scale: 1.55, seed: 7, hat: 'detective', body: sk.body, scarf: sk.scarf, pack: sk.pack, foot: sk.foot,
      lantern: true, mood: 'happy'
    });
  }

  function renderSetup() {
    var cur = api.getLevel() || { levelId: 'asylum', seed: 1001, mutator: 'standard' };
    var mutId = cur.mutator || 'standard';
    var muts = EG.MUTATORS || [];
    var cards = el.stLevels.querySelectorAll('.stage-card');
    var mDesc = '', i;
    for (i = 0; i < cards.length; i++) {
      cards[i].classList.toggle('on', cards[i].getAttribute('data-level') === cur.levelId);
    }
    el.stSeedRow.classList.toggle('hidden', cur.levelId !== 'random');
    el.stSeedLabel.textContent = '随机种子 #' + cur.seed;

    var mBtns = el.stMutators.querySelectorAll('button');
    for (i = 0; i < mBtns.length; i++) {
      mBtns[i].classList.toggle('on', mBtns[i].getAttribute('data-mutator') === mutId);
    }
    for (i = 0; i < muts.length; i++) {
      if (muts[i].id === mutId) { mDesc = muts[i].desc || ''; break; }
    }
    el.stMutatorDesc.textContent = mDesc;
  }

  UI.openSetup = function () {
    renderSetup();
    open('setup');
  };

  function closeMpBtn() {
    if (mpView === 'lobby' && Net && Net.inRoom()) {
      api.mpLeave();
    } else {
      close('mp');
    }
  }

  function returnHome() {
    if (api.returnToTitle) api.returnToTitle();
    else api.toTitle();
  }

  function bind() {
    /* 一级标题菜单 */
    el.tNew.onclick = function () {
      UI.openSetup();
      api.sfx('click');
    };
    el.tMp.onclick = function () { UI.openMp(); };
    el.tContinue.onclick = function () { api.continueGame(); };
    el.tBook.onclick = function () { UI.openBook(); };
    el.tProfile.onclick = function () { UI.openProfile(); };
    el.tSet.onclick = function () { UI.openSet(); };
    el.tHelp.onclick = function () { UI.openHelp(); };

    /* 二级关卡与规则选择菜单 */
    el.stBack.onclick = function () {
      close('setup');
      api.sfx('click');
    };
    el.stLevels.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-level]') : e.target;
      var id = b && b.getAttribute && b.getAttribute('data-level');
      if (!id) return;
      var cur = api.getLevel();
      api.setLevel(id, cur.seed, cur.mutator || 'standard');
      renderSetup();
      api.sfx('click');
    };
    el.stSeedRoll.onclick = function () {
      api.rollSeed();
      renderSetup();
      api.sfx('click');
    };
    el.stMutators.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-mutator]') : e.target;
      var id = b && b.getAttribute && b.getAttribute('data-mutator');
      if (!id) return;
      var cur = api.getLevel();
      api.setLevel(cur.levelId, cur.seed, id);
      renderSetup();
      api.sfx('click');
    };
    el.stStart.onclick = function () { api.newGame(); };

    /* 局内 HUD */
    el.btnHome.onclick = function () {
      api.sfx('click');
      returnHome();
    };
    el.btnLeaveRoom.onclick = function () { api.mpLeaveInGame(); };
    el.btnBook.onclick = function () { UI.openBook(); };
    el.btnMusic.onclick = function () { if (api.toggleMusic) api.toggleMusic(); };
    el.btnSound.onclick = function () { api.toggleSound(); };
    el.btnSet.onclick = function () { UI.openSet(); };
    el.btnHelp.onclick = function () { UI.openHelp(); };
    el.btnAct.onclick = function () { api.act(); };
    el.btnCarry.onclick = function () { api.carry(); };
    el.btnDash.onclick = function () { if (api.useDash) api.useDash(); };
    el.btnFlare.onclick = function () { if (api.useFlare) api.useFlare(); };
    el.onboardTip.onclick = function () {
      UI.onboard('');
      if (api.dismissOnboard) api.dismissOnboard();
      api.sfx('click');
    };
    if (el.emoteToggle) {
      el.emoteToggle.onclick = function () {
        var open = !el.emoteBar.classList.contains('open');
        el.emoteBar.classList.toggle('open', open);
        el.emoteToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        api.sfx('click');
      };
    }
    el.hudPeers.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('.peer-cheer') : null;
      if (!b) return;
      e.stopPropagation();
      var toId = b.getAttribute('data-peer');
      if (!toId || !api.mpCheer) return;
      var mode = lastPeerMode || (Net && Net.room && Net.room.config && Net.room.config.mode) || 'coop';
      api.mpCheer(toId, mode === 'versus');
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
    };
    el.emoteBar.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('.ebtn') : null;
      if (!b) return;
      api.sendEmote(b.getAttribute('data-icon') || '', b.getAttribute('data-text') || '');
    };

    /* 多人联机弹层事件 */
    el.mpClose.onclick = closeMpBtn;
    el.mpSkins.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('.skin-btn') : null;
      if (!b) return;
      chooseSkin(b.getAttribute('data-skin'), false);
    };
    if (el.mpLobbySkins) {
      el.mpLobbySkins.onclick = function (e) {
        var b = e.target.closest ? e.target.closest('.skin-btn') : null;
        if (!b) return;
        chooseSkin(b.getAttribute('data-skin'), true);
      };
    }
    if (el.mpPlayers) {
      el.mpPlayers.onclick = function (e) {
        var b = e.target.closest ? e.target.closest('button[data-act]') : null;
        if (!b) return;
        var act = b.getAttribute('data-act');
        var id = b.getAttribute('data-id');
        if (!id) return;
        if (act === 'kick') {
          UI.confirm('把这位小伙伴请出房间？', '请出', function () {
            if (api.mpKick) api.mpKick(id);
          });
        } else if (act === 'host') {
          UI.confirm('把房主交给这位小伙伴？', '移交', function () {
            if (api.mpTransferHost) api.mpTransferHost(id);
          });
        }
      };
    }
    if (el.mpLock) {
      el.mpLock.onchange = function () {
        if (!Net || !Net.isHost()) return;
        if (api.mpToggleLock) api.mpToggleLock(!!el.mpLock.checked);
      };
    }
    el.mpCreate.onclick = function () {
      var name = el.mpName.value.trim() || mpProfile.name;
      mpProfile = Net.saveProfile({ name: name, skin: mpProfile.skin });
      api.mpCreate({ name: mpProfile.name, skin: mpProfile.skin });
    };
    el.mpJoin.onclick = function () {
      var code = el.mpCode.value.trim().toUpperCase();
      if (!code) { UI.mpError('请先输入 4 位房间号'); el.mpCode.focus(); return; }
      var name = el.mpName.value.trim() || mpProfile.name;
      mpProfile = Net.saveProfile({ name: name, skin: mpProfile.skin });
      api.mpJoin(code, { name: mpProfile.name, skin: mpProfile.skin });
    };
    el.mpCode.onkeydown = function (e) { if (e.key === 'Enter') el.mpJoin.click(); };
    el.mpCopy.onclick = function () {
      var url = Net ? Net.inviteUrl() : '';
      if (!url) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          UI.toast('已复制邀请链接，发给同伴打开即可加入！');
        }).catch(function () {
          UI.toast('房间号：' + (Net.room ? Net.room.code : ''));
        });
      } else {
        UI.toast('房间号：' + (Net.room ? Net.room.code : ''));
      }
      api.sfx('click');
    };
    el.mpLeave.onclick = function () { api.mpLeave(); };
    el.mpMode.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-mode]') : e.target;
      var m = b && b.getAttribute && b.getAttribute('data-mode');
      if (!m || !Net || !Net.isHost()) return;
      api.mpUpdateRoom({ mode: m });
      api.sfx('click');
    };
    el.mpLevels.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-level]') : e.target;
      var id = b && b.getAttribute && b.getAttribute('data-level');
      if (!id || !Net || !Net.isHost()) return;
      api.mpUpdateRoom({ levelId: id });
      api.sfx('click');
    };
    el.mpMutators.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-mutator]') : e.target;
      var id = b && b.getAttribute && b.getAttribute('data-mutator');
      if (!id || !Net || !Net.isHost()) return;
      api.mpUpdateRoom({ mutator: id });
      api.sfx('click');
    };
    el.mpSeedRoll.onclick = function () {
      if (!Net || !Net.isHost()) return;
      var s = api.rollSeed();
      api.mpUpdateRoom({ seed: s });
      api.sfx('click');
    };
    el.mpSharedBooks.onchange = function () {
      if (!Net || !Net.isHost()) return;
      api.mpUpdateRoom({ sharedBooks: el.mpSharedBooks.checked, books: Q.books.slice() });
    };
    el.mpReady.onclick = function () {
      var me = Net && Net.self();
      if (!me) return;
      api.mpUpdateProfile({ ready: !me.ready });
      api.sfx('click');
    };
    el.mpStart.onclick = function () { api.mpStart(); };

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
    el.pClose.onclick = function () { close('profile'); };
    el.sClose.onclick = function () { close('set'); };
    el.sBooks.onclick = function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-book');
      if (id) toggleBook(id);
    };
    el.sSpell.onchange = function () { Q.opts.spell = el.sSpell.checked; Q.save(); };
    el.sListen.onchange = function () { Q.opts.listen = el.sListen.checked; Q.save(); };
    el.sSound.onchange = function () { api.setSound(el.sSound.checked); };
    el.sMusic.onchange = function () { if (api.setMusic) api.setMusic(el.sMusic.checked); };
    el.sRate.oninput = function () {
      Q.opts.rate = +el.sRate.value;
      el.sRateVal.textContent = Q.opts.rate.toFixed(1) + ' 倍速';
      Q.save();
    };
    el.sImport.onclick = importCustom;
    el.sHome.onclick = function () {
      close('set');
      api.sfx('click');
      returnHome();
    };
    el.sResetGame.onclick = function () {
      UI.confirm('重新开始会清空现在的冒险进度（宝石、铁门、地图），确定吗？', '重新开始', function () {
        close('set');
        api.resetGame();
      });
    };
    el.sResetWords.onclick = function () {
      UI.confirm('清空所有单词的学习记录和错题本？', '清空', function () {
        Q.resetStats();
        UI.toast('学习记录已清空');
      });
    };
    el.hClose.onclick = function () { close('help'); };
    el.wLobby.onclick = function () { close('win'); api.mpReturnLobby(); };
    if (el.wRematch) {
      el.wRematch.onclick = function () {
        if (api.mpRematch) api.mpRematch();
      };
    }
    el.wAgain.onclick = function () { close('win'); api.newGame(); };
    el.wPractice.onclick = function () {
      var ws = Q.mistakes();
      close('win');
      api.practice(ws, true);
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
      if (k === 'Escape') {
        if (top === 'mp') closeMpBtn(); else close(top);
        e.preventDefault();
      }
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
      else if (k === 'Tab') { useHint(); e.preventDefault(); }
      else if (/^[a-zA-Z'-]$/.test(k)) { typeKey(k); e.preventDefault(); }
      return;
    }
    if ((k === 'r' || k === 'R') && q.speak && Q.canSpeak && Q.canSpeak()) {
      Q.speak(q.speak);
      e.preventDefault();
      return;
    }
    if (k === 'h' || k === 'H') {
      useHint();
      e.preventDefault();
      return;
    }
    if (q.kind === 'sort' && k >= '1' && k <= '6') {
      var idx = +k - 1;
      if (q.chips && idx < q.chips.length) toggleChip(idx);
      e.preventDefault();
      return;
    }
    if (q.kind === 'sort' && k === 'Enter' && s.picked.length === q.need) {
      confirmSort();
      e.preventDefault();
      return;
    }
    if (q.options && q.options.length && k >= '1' && k <= '4') {
      pick(+k - 1);
      e.preventDefault();
    }
  }

  /* ---------- 标题 / HUD / 技能 / 提示 ---------- */
  function drawTitleArt() {
    var c = el.titleArt, g = c.getContext('2d'), A = EG.ART, i;
    g.clearRect(0, 0, c.width, c.height);
    S.ellipse(g, 260, 176, 215, 18, { fill: '#efe2c6', ink: false, wash: false, alpha: 0.9, seed: 3 });
    for (i = 0; i < 4; i++) S.drawSprite(g, A.gemSprite(i, i % 3), 194 + i * 44, 84 + (i % 2) * 16);
    A.drawEgg(g, 82, 178, { scale: 2.0, seed: 5, hat: 'detective', scarf: '#e8705a', lantern: true, mood: 'happy', pack: '#b07a4a' });
    A.drawEgg(g, 142, 182, { scale: 1.55, seed: 13, hat: 'detective', body: '#6fd4c4', scarf: '#f2b84b', foot: '#4aa89a', mood: 'happy' });
    A.drawEgg(g, 424, 178, { scale: 2.2, seed: 9, flip: true, hat: 'tophat', mask: true, cape: '#6a4fa0', mustache: true, monocle: true, body: '#c9c2e8', mood: 'happy' });
    S.text(g, 'VS', 274, 152, { size: 30, color: '#e8705a', stroke: '#fbf5e6', strokeWidth: 6 });
  }
  UI.showTitle = function (saveInfo) {
    inGame = false;
    stack = [];
    lastBuffKey = '';
    lastPeersHtml = '';
    el.win.classList.add('hidden');
    el.setup.classList.add('hidden');
    el.mp.classList.add('hidden');
    el.quiz.classList.add('hidden');
    el.profile.classList.add('hidden');
    el.set.classList.add('hidden');
    el.title.classList.remove('hidden');

    var hasSave = !!saveInfo;
    el.tContinue.classList.toggle('hidden', !hasSave);
    if (hasSave) {
      if (typeof saveInfo === 'object') {
        var parts = [];
        if (saveInfo.levelName) parts.push(saveInfo.levelName);
        if (saveInfo.mutator && saveInfo.mutator !== 'standard' && saveInfo.mutatorName) {
          parts.push(saveInfo.mutatorName);
        }
        if (saveInfo.gems != null) {
          parts.push('💎 ' + saveInfo.gems + (saveInfo.bossNeed ? '/' + saveInfo.bossNeed : ''));
        }
        el.tContinueMeta.textContent = parts.join(' · ');
        el.tContinueMeta.classList.toggle('hidden', !parts.length);
      } else {
        el.tContinueMeta.textContent = '上次单人进度';
        el.tContinueMeta.classList.remove('hidden');
      }
    }

    el.hud.classList.add('hidden');
    el.hudCombo.classList.add('hidden');
    el.hudBuffs.classList.add('hidden');
    el.hudBuffs.innerHTML = '';
    if (el.hudMutator) el.hudMutator.classList.add('hidden');
    if (el.hudPing) el.hudPing.classList.add('hidden');
    if (el.reconnectBar) el.reconnectBar.classList.add('hidden');
    el.hudPeers.classList.add('hidden');
    el.emoteBar.classList.add('hidden');
    el.emoteBar.classList.remove('open');
    if (el.emoteToggle) {
      el.emoteToggle.classList.add('hidden');
      el.emoteToggle.setAttribute('aria-expanded', 'false');
    }
    el.skillBar.classList.add('hidden');
    el.onboardTip.classList.add('hidden');
    el.minimap.classList.add('hidden');
    el.btnAct.classList.add('hidden');
    drawTitleArt();
  };
  UI.hideTitle = function (isMp) {
    inGame = true;
    pausedBoss = null;
    el.btnCarry.classList.add('hidden');
    el.btnDash.classList.remove('hidden');
    if (session) {
      clearTimeout(session.timer);
      stopSpeedBar();
      session = null;
      speakToken++;
      if (Q.stopSpeak) Q.stopSpeak();
    }
    confirmCb = null;
    ['title', 'setup', 'mp', 'set', 'help', 'book', 'profile', 'confirm', 'win', 'quiz'].forEach(function (id) {
      if (el[id]) el[id].classList.add('hidden');
    });
    stack.slice().forEach(function (id) {
      if (el[id]) el[id].classList.add('hidden');
    });
    stack = [];
    if (api && api.modal) api.modal(false);
    el.hud.classList.remove('hidden');
    el.minimap.classList.remove('hidden');
    el.skillBar.classList.remove('hidden');
    el.btnAct.classList.remove('hidden');
    el.btnAct.classList.remove('rescue');
    el.btnAct.textContent = '互动';
    el.hudRoom.classList.remove('urgent');
    el.hudRoom.classList.toggle('hidden', !isMp);
    el.btnHome.classList.toggle('hidden', !!isMp);
    el.btnLeaveRoom.classList.toggle('hidden', !isMp);
    el.hudPeers.classList.toggle('hidden', !isMp);
    el.hudPeers.classList.toggle('rescue', !!(isMp && Net.room.world.rescue));
    el.hud.classList.toggle('rescue', !!(isMp && Net.room.world.rescue));
    el.emoteBar.classList.toggle('hidden', !isMp);
    el.emoteBar.classList.remove('open');
    if (el.emoteToggle) {
      el.emoteToggle.classList.toggle('hidden', !isMp);
      el.emoteToggle.setAttribute('aria-expanded', 'false');
    }
  };
  UI.loading = function (p) {
    if (p < 1) el.loading.classList.remove('hidden');
    el.loadFill.style.width = Math.round(p * 100) + '%';
    if (p >= 1) el.loading.classList.add('hidden');
  };

  function inferBuffKind(text) {
    if (text.indexOf('💖') >= 0 || text.indexOf('鼓舞') >= 0) return 'morale';
    if (text.indexOf('🛡️') >= 0 || text.indexOf('护盾') >= 0) return 'shield';
    if (text.indexOf('📡') >= 0 || text.indexOf('雷达') >= 0) return 'radar';
    if (text.indexOf('⚡') >= 0 || text.indexOf('👢') >= 0 || text.indexOf('疾') >= 0) return 'boots';
    return '';
  }
  function numOrNull(v) {
    return (typeof v === 'number' && isFinite(v)) ? v : null;
  }
  function parseRemain(text) {
    var m = String(text || '').match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : null;
  }
  function pushBuff(out, text, kind, remain) {
    if (!text) return;
    var k = kind || inferBuffKind(text);
    var rem = remain;
    if (rem == null && (k === 'radar' || k === 'boots' || k === 'morale')) rem = parseRemain(text);
    out.push({ text: text, kind: k, remain: rem });
  }
  function normalizeBuffs(buffs) {
    var out = [];
    if (!buffs) return out;
    if (Array.isArray(buffs)) {
      buffs.forEach(function (it) {
        if (!it) return;
        if (typeof it === 'string') {
          pushBuff(out, it, inferBuffKind(it), null);
        } else if (typeof it === 'object') {
          var kind = it.kind || it.type || it.power || '';
          var remain = numOrNull(it.left);
          if (remain == null) remain = numOrNull(it.sec);
          if (remain == null) remain = numOrNull(it.remain);
          if (remain == null && (kind === 'radar' || kind === 'boots' || kind === 'morale')) remain = numOrNull(it.val);
          var txt = it.text || it.label || '';
          if (!txt && kind) {
            if (kind === 'shield' && (it.count || it.val || 0) > 0) txt = '🛡️ ×' + (it.count || it.val);
            else if (kind === 'radar' && (remain || 0) > 0) txt = '📡 ' + Math.ceil(remain) + 's';
            else if (kind === 'boots' && (remain || 0) > 0) txt = '⚡ ' + Math.ceil(remain) + 's';
            else if (kind === 'morale') txt = (remain || 0) > 0 ? ('💖 鼓舞 ' + Math.ceil(remain) + 's') : '💖 鼓舞';
          } else if (txt && it.icon && txt.indexOf(it.icon) !== 0) {
            txt = it.icon + ' ' + txt;
          }
          if (kind === 'morale' && txt && txt.indexOf('鼓舞') < 0 && txt.indexOf('💖') < 0) txt = '💖 鼓舞 ' + txt;
          pushBuff(out, txt, kind, remain);
        }
      });
    } else if (typeof buffs === 'object') {
      if (buffs.shield > 0) pushBuff(out, '🛡️ ×' + buffs.shield, 'shield', null);
      if (buffs.radar > 0) pushBuff(out, '📡 ' + Math.ceil(buffs.radar) + 's', 'radar', buffs.radar);
      if (buffs.boots > 0) pushBuff(out, '⚡ ' + Math.ceil(buffs.boots) + 's', 'boots', buffs.boots);
      if (buffs.morale > 0) pushBuff(out, '💖 鼓舞 ' + Math.ceil(buffs.morale) + 's', 'morale', buffs.morale);
    }
    return out;
  }

  UI.hud = function (d) {
    var gText = d.gemsText || ('💎 ' + d.gems);
    if (el.hudGems.getAttribute('data-v') !== gText) {
      el.hudGems.setAttribute('data-v', gText);
      el.hudGems.textContent = gText;
      el.hudGems.classList.remove('pop');
      void el.hudGems.offsetWidth;
      el.hudGems.classList.add('pop');
    }
    if (el.hudHints.getAttribute('data-v') !== String(d.hints)) {
      el.hudHints.setAttribute('data-v', d.hints);
      el.hudHints.textContent = '💡 ' + d.hints;
    }
    if (el.hudObj.textContent !== d.obj) el.hudObj.textContent = d.obj;
    el.hudObj.classList.toggle('danger', !!d.danger);
    if (d.life) {
      var action = d.action || '互动';
      if (el.btnAct.textContent !== action) el.btnAct.textContent = action;
      el.btnAct.classList.toggle('rescue', !!d.action && !!d.life.hp);
      el.btnCarry.classList.toggle('hidden', !d.life.carrying && !d.canCarry);
      var label = el.btnCarry.querySelector('.sk-lbl'), carryText = d.life.carrying ? '放下' : '背起';
      if (label.textContent !== carryText) label.textContent = carryText;
      el.btnDash.classList.toggle('hidden', !!d.life.carrying);
      el.hudRoom.classList.toggle('urgent', d.urgent);
      el.skillBar.classList.toggle('hidden', !d.life.hp || d.life.safe);
    }
    if (d.roomText != null && el.hudRoom.textContent !== d.roomText) {
      el.hudRoom.textContent = d.roomText;
    }

    var combo = d.combo != null ? (d.combo | 0) : 0;
    var fever = !!(d.fever || combo >= 3);
    if (combo < 2) {
      el.hudCombo.classList.add('hidden');
      el.hudCombo.setAttribute('data-v', '0');
    } else {
      var cText = fever ? ('🔥 ×' + combo + ' 灵感!') : ('🔥 ×' + combo);
      el.hudCombo.classList.remove('hidden');
      el.hudCombo.classList.toggle('fever', fever);
      el.hudCombo.classList.toggle('warm', !fever);
      if (el.hudCombo.getAttribute('data-v') !== cText) {
        el.hudCombo.setAttribute('data-v', cText);
        el.hudCombo.textContent = cText;
        el.hudCombo.classList.remove('pop');
        void el.hudCombo.offsetWidth;
        el.hudCombo.classList.add('pop');
      }
    }

    if ('buffs' in d) {
      var list = normalizeBuffs(d.buffs);
      var bKey = list.map(function (b) {
        var expiring = (b.kind === 'radar' || b.kind === 'boots') && b.remain != null && b.remain <= 2.5 && b.remain > 0;
        return b.kind + ':' + b.text + (expiring ? '!' : '');
      }).join('|');
      if (bKey !== lastBuffKey) {
        lastBuffKey = bKey;
        if (!list.length) {
          el.hudBuffs.classList.add('hidden');
          el.hudBuffs.innerHTML = '';
        } else {
          el.hudBuffs.classList.remove('hidden');
          el.hudBuffs.innerHTML = list.map(function (b) {
            var expiring = (b.kind === 'radar' || b.kind === 'boots') && b.remain != null && b.remain <= 2.5 && b.remain > 0;
            return '<span class="buff-tag ' + esc(b.kind) + (expiring ? ' expiring' : '') + '">' + esc(b.text) + '</span>';
          }).join('');
        }
      }
    }

    if (el.hudMutator && ('mutatorText' in d)) {
      if (!d.mutatorText) {
        el.hudMutator.classList.add('hidden');
        el.hudMutator.textContent = '';
      } else {
        el.hudMutator.classList.remove('hidden');
        if (el.hudMutator.textContent !== d.mutatorText) el.hudMutator.textContent = d.mutatorText;
      }
    }
    if (el.hudPing && ('pingMs' in d)) {
      var ping = d.pingMs;
      if (ping == null || ping === '' || !isFinite(+ping)) {
        el.hudPing.classList.add('hidden');
      } else {
        var ms = Math.max(0, Math.round(+ping));
        var tone = ms < 80 ? 'good' : (ms < 160 ? 'mid' : 'bad');
        var ico = tone === 'good' ? '🟢' : (tone === 'mid' ? '🟡' : '🔴');
        var pText = ico + ' ' + ms + 'ms';
        el.hudPing.classList.remove('hidden', 'good', 'mid', 'bad');
        el.hudPing.classList.add(tone);
        if (el.hudPing.getAttribute('data-v') !== pText) {
          el.hudPing.setAttribute('data-v', pText);
          el.hudPing.textContent = pText;
        }
      }
    }
  };

  function updateSkillBtn(btn, cdEl, cd, maxCd, active, which) {
    if (!btn || !cdEl) return;
    var rem = Math.max(0, Number(cd) || 0);
    var max = Math.max(0.1, Number(maxCd) || 1);
    var isAct = !!active;
    var cooling = !isAct && rem > 0.05;
    var wasCooling = !!(which && skillWasCooling[which]);
    if (which) skillWasCooling[which] = cooling;
    btn.classList.toggle('active', isAct);
    btn.classList.toggle('cooling', cooling);
    if (wasCooling && !cooling && !isAct) {
      btn.classList.remove('ready-pop');
      void btn.offsetWidth;
      btn.classList.add('ready-pop');
    }
    cdEl.classList.toggle('hidden', !cooling);
    if (cooling) {
      var pct = Math.min(100, Math.max(0, (rem / max) * 100));
      cdEl.style.setProperty('--cd-pct', pct.toFixed(0) + '%');
      cdEl.textContent = rem >= 1 ? (Math.ceil(rem) + 's') : (rem.toFixed(1));
    }
  }
  UI.skills = function (s) {
    if (!s) return;
    updateSkillBtn(el.btnDash, el.dashCd, s.dashCd, s.dashMax || 5, s.dashActive, 'dash');
    updateSkillBtn(el.btnFlare, el.flareCd, s.flareCd, s.flareMax || 10, s.flareActive, 'flare');
  };

  UI.peers = function (list, selfId, mode) {
    if (!el.hudPeers || !Net) return;
    var m = mode || (Net.room && Net.room.config && Net.room.config.mode) || 'coop';
    lastPeerMode = m;
    var isVersus = m === 'versus';
    var cheerTip = isVersus ? '给同伴点赞并赠送 1 张提示卡' : '给队友点赞加油';
    var html = '';
    (list || []).forEach(function (p) {
      var sk = Net.skinOf(p.skin);
      var offline = !!p.offline;
      var st = p.status === 'boss' ? '🎩' : (p.status === 'quiz' ? '💭' : '');
      var isMe = p.id === selfId;
      var meta = offline ? '📡 重连中…' : ('💎' + (p.gems || 0) + (st ? ' ' + st : ''));
      var r = m === 'rescue' && Net.room.world.rescue, life = r && r.lives[p.id];
      if (life && !offline) {
        meta = life.safe ? '🚪 已到达' : life.hp ? '❤️ ' + life.hp + '/5' + (life.aid ? ' 🩹' : life.carrying ? ' 🛟' : st) :
          (life.downUntil ? (life.carriedBy ? '🛟 ' : '🆘 ') + Math.max(0, Math.ceil((life.downUntil - Net.serverNow()) / 1000)) + '秒' : '👻 幽灵');
      }
      html += '<div class="peer-chip' + (isMe ? ' me' : '') + (offline ? ' offline' : '') + (life && life.hp <= 1 ? ' danger' : '') + '">' +
        '<span class="peer-dot" style="background:' + sk.body + '"></span>' +
        '<span class="peer-name">' + (p.isHost ? '👑' : '') + esc(p.name) + '</span>' +
        '<span class="peer-meta">' + meta + '</span>' +
        (isMe || offline ? '' : '<button class="peer-cheer" data-peer="' + esc(p.id) + '" title="' + cheerTip + '">💖</button>') +
        '</div>';
    });
    if (html !== lastPeersHtml) {
      lastPeersHtml = html;
      el.hudPeers.innerHTML = html;
    }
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
  UI.reconnectBanner = function (text) {
    if (!el.reconnectBar) return;
    if (!text) {
      el.reconnectBar.textContent = '';
      el.reconnectBar.classList.add('hidden');
      return;
    }
    el.reconnectBar.textContent = text;
    el.reconnectBar.classList.remove('hidden');
  };
  UI.onboard = function (text) {
    if (!el.onboardTip) return;
    if (!text) {
      el.onboardTip.classList.add('hidden');
      el.onboardText.textContent = '';
      return;
    }
    el.onboardText.textContent = text;
    el.onboardTip.classList.remove('hidden');
  };
  UI.sound = function (on) {
    el.btnSound.textContent = on ? '🔊' : '🔇';
    el.btnSound.classList.toggle('muted', !on);
    if (el.sSound) el.sSound.checked = !!on;
  };
  UI.music = function (on) {
    el.btnMusic.textContent = on ? '🎵' : '🔇';
    el.btnMusic.classList.toggle('muted', !on);
    if (el.sMusic) el.sMusic.checked = !!on;
  };
  UI.touch = function (on) { document.body.classList.toggle('touch', on); };
  UI.confirm = function (text, yes, cb) {
    el.cText.textContent = text;
    el.cYes.textContent = yes || '确定';
    confirmCb = cb;
    open('confirm');
  };

  /* ---------- 多人联机弹层 ---------- */
  function renderMpSkins() {
    function mark(root) {
      if (!root) return;
      var btns = root.querySelectorAll('.skin-btn');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('on', btns[i].getAttribute('data-skin') === mpProfile.skin);
      }
    }
    mark(el.mpSkins);
    mark(el.mpLobbySkins);
  }
  UI.openMp = function (prefillCode) {
    mpView = 'entry';
    mpProfile = Net ? Net.loadProfile() : mpProfile;
    el.mpTitle.textContent = '👥 多人联机';
    el.mpEntry.classList.remove('hidden');
    el.mpLobby.classList.add('hidden');
    el.mpName.value = mpProfile.name;
    if (prefillCode) el.mpCode.value = String(prefillCode).toUpperCase();
    renderMpSkins();
    drawAvatarPreview(mpProfile.skin);
    UI.mpError('');
    UI.mpBusy(false);
    open('mp');
  };
  UI.showMpLobby = function (room, selfId) {
    if (!room || !Net) return;
    mpView = 'lobby';
    var isHost = room.hostId === selfId;
    el.mpTitle.textContent = '🏠 联机房间大厅';
    el.mpEntry.classList.add('hidden');
    el.mpLobby.classList.remove('hidden');
    el.mpRoomCode.textContent = room.code;

    var ps = room.players || [];
    var html = '', i;
    for (i = 0; i < 4; i++) {
      var p = ps[i];
      if (p) {
        var sk = Net.skinOf(p.skin);
        var isMe = p.id === selfId;
        var offline = !!p.offline;
        var badge = offline ? '📡 重连中…' : (p.isHost ? '👑 房主' : (p.ready ? '✅ 已准备' : '⏳ 等待准备'));
        var ops = '';
        if (isHost && !isMe && p.id) {
          ops = '<div class="p-slot-ops">' +
            '<button type="button" data-act="host" data-id="' + esc(p.id) + '">👑 移交</button>' +
            '<button type="button" data-act="kick" data-id="' + esc(p.id) + '">✕ 请出</button></div>';
        }
        html += '<div class="p-slot' + (isMe ? ' me' : '') + (offline ? ' offline' : '') + '">' +
          '<span class="peer-dot" style="background:' + sk.body + ';width:22px;height:22px"></span>' +
          '<div class="p-slot-info"><div class="p-slot-name">' + esc(p.name) + (isMe ? '（我）' : '') + '</div>' +
          '<div class="p-slot-sub">' + esc(sk.name) + ' · ' + badge + '</div></div>' + ops + '</div>';
      } else {
        html += '<div class="p-slot empty">等待小伙伴加入…</div>';
      }
    }
    el.mpPlayers.innerHTML = html;

    var cfg = room.config || {};
    var mBtns = el.mpMode.querySelectorAll('button');
    el.mpRescue.classList.toggle('hidden', cfg.mode !== 'rescue');
    for (i = 0; i < mBtns.length; i++) {
      mBtns[i].classList.toggle('on', mBtns[i].getAttribute('data-mode') === cfg.mode);
      mBtns[i].disabled = !isHost;
    }
    var lBtns = el.mpLevels.querySelectorAll('button');
    for (i = 0; i < lBtns.length; i++) {
      lBtns[i].classList.toggle('on', lBtns[i].getAttribute('data-level') === cfg.levelId);
      lBtns[i].disabled = !isHost;
    }
    var mutId = cfg.mutator || 'standard';
    var mutBtns = el.mpMutators.querySelectorAll('button');
    for (i = 0; i < mutBtns.length; i++) {
      mutBtns[i].classList.toggle('on', mutBtns[i].getAttribute('data-mutator') === mutId);
      mutBtns[i].disabled = !isHost;
    }
    var muts = EG.MUTATORS || [], mDesc = '';
    for (i = 0; i < muts.length; i++) if (muts[i].id === mutId) { mDesc = muts[i].desc || ''; break; }
    el.mpMutatorDesc.textContent = mDesc;

    el.mpSeedWrap.classList.toggle('hidden', cfg.levelId !== 'random');
    el.mpSeedVal.textContent = '种子 #' + (cfg.seed || 1001);
    el.mpSeedRoll.classList.toggle('hidden', !isHost);
    el.mpSharedBooks.checked = !!cfg.sharedBooks;
    el.mpSharedBooks.disabled = !isHost;
    if (el.mpLock) {
      el.mpLock.checked = !!cfg.locked;
      el.mpLock.disabled = !isHost;
    }
    renderMpSkins();

    var me = null;
    for (i = 0; i < ps.length; i++) if (ps[i].id === selfId) me = ps[i];
    el.mpStart.classList.toggle('hidden', !isHost);
    el.mpReady.classList.toggle('hidden', isHost);
    if (!isHost && me) {
      el.mpReady.textContent = me.ready ? '取消准备' : '✅ 准备好了';
      el.mpReady.classList.toggle('ghost', !!me.ready);
      el.mpReady.classList.toggle('alt', !me.ready);
    }
    var unready = ps.filter(function (x) { return !x.isHost && !x.ready; }).length;
    if (isHost) {
      el.mpLobbyTip.textContent = ps.length < 2
        ? '分享房间号 ' + room.code + ' 邀请同伴，或者直接开始体验！'
        : (unready ? '还有 ' + unready + ' 位同伴未点准备（房主可直接开始）' : '全员已准备就绪，出发抓怪盗吧！');
    } else {
      el.mpLobbyTip.textContent = '房主正在配置地图和玩法，准备好后等房主开始冒险～';
    }
    open('mp');
  };
  UI.closeMp = function () { close('mp'); };
  UI.mpError = function (msg) {
    el.mpErr.textContent = msg || '';
    el.mpErr.classList.toggle('hidden', !msg);
  };
  UI.mpBusy = function (busy) {
    el.mpCreate.disabled = !!busy;
    el.mpJoin.disabled = !!busy;
  };

  /* ---------- 答题 ---------- */
  /* cfg: icon, title, need, hearts(0=不限), kinds[], words[], tier, ambush, boss, coopBoss, bossHp, bossMaxHp,
   *      bossPhase, entityId, reward, winText, onEnd(result) */
  UI.encounter = function (cfg) {
    var resume = cfg.coopBoss && cfg.combat && pausedBoss;
    session = resume || {
      cfg: cfg,
      need: cfg.coopBoss ? 999 : cfg.need,
      done: 0, wrong: 0, hearts: cfg.hearts || 0,
      hp: cfg.bossHp != null ? cfg.bossHp : cfg.need,
      maxHp: cfg.bossMaxHp != null ? cfg.bossMaxHp : cfg.need,
      bossPhase: cfg.bossPhase || 1,
      q: null, locked: false, picked: [], spell: [], usedHint: false,
      timer: 0, raf: 0, last: 0, qStart: 0, bossNote: '',
      won: false, speedLimitMs: 3500, coopHold: false
    };
    pausedBoss = null;
    var card = el.quiz.querySelector('.quiz-card');
    if (card) {
      card.classList.remove('shake', 'crit-pop', 'pop-in');
      void card.offsetWidth;
      card.classList.add('pop-in');
    }
    el.quiz.classList.remove('hidden');
    if (stack.indexOf('quiz') < 0) stack.push('quiz');
    if (resume) {
      session.cfg = cfg;
      session.hp = cfg.bossHp;
      session.bossPhase = cfg.bossPhase;
      session.bossNote = '';
      renderHeaderState();
      startSpeedBar(session.elapsed);
      if (session.q.kind === 'listen') Q.speak(session.q.speak);
      blur();
      return;
    }
    resetView();
    next();
  };

  function renderBossBar() {
    var s = session;
    if (!s || !s.cfg.boss) return;
    var pct = Math.max(0, Math.min(100, (s.hp / Math.max(1, s.maxHp)) * 100));
    el.qBossFill.style.width = pct + '%';
    el.qBossText.textContent = (s.bossPhase >= 2 ? '💢 暴走怪盗 ' : '怪盗 ') + s.hp + ' / ' + s.maxHp;
    el.qBoss.classList.toggle('phase2', s.bossPhase >= 2);
    var note = s.bossNote || (s.cfg.combat ? '怪盗出招会暂停答题，躲开红圈再靠近。半血后连攻两次！' :
      s.cfg.coopBoss ? '所有进入院长室的伙伴可同时答题扣减怪盗血量！' : '');
    el.qBossNote.textContent = note;
    el.qBossNote.classList.toggle('phase2', s.bossPhase >= 2 && !!s.bossNote);
    el.qBossNote.classList.toggle('hidden', !note);
  }

  UI.syncBossHp = function (hp, maxHp, note, defeated, bossPhase) {
    var s = session;
    if (!s || !s.cfg.boss) return;
    s.hp = Math.max(0, hp);
    s.maxHp = Math.max(1, maxHp || s.maxHp);
    if (note != null) s.bossNote = note;
    if (bossPhase != null) s.bossPhase = bossPhase;
    renderBossBar();
    if (defeated && el.qResult.classList.contains('hidden')) {
      s.cfg.winText = s.cfg.coopBoss ? '怪盗被联手抓住了！' : (s.cfg.winText || '怪盗被抓住了！');
      finish(true);
    }
  };

  UI.flashBossPhase = function (phase, taunt) {
    var s = session;
    if (!s) return;
    s.bossPhase = phase || 2;
    s.bossNote = taunt || '⚡ 怪盗暴怒进入二阶段！攻势全面升级！';
    renderBossBar();
    var card = el.quiz.querySelector('.quiz-card');
    if (card) {
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
    }
  };

  UI.pauseBoss = function () {
    if (!session || !session.cfg.coopBoss) return;
    if (!session.locked) {
      pausedBoss = session;
      session.elapsed = nowMs() - session.qStart;
    }
    closeQuiz();
  };

  UI.forceCloseQuiz = function () {
    pausedBoss = null;
    if (!session) return;
    closeQuiz();
  };

  function stopSpeedBar() {
    if (session && session.raf) {
      cancelAnimationFrame(session.raf);
      session.raf = 0;
    }
  }
  function questionLimitMs(q) {
    if (q && q.speedLimitMs) return q.speedLimitMs;
    if (Q.speedLimitMs) return Q.speedLimitMs(q);
    return 3500;
  }
  function paintSpeed(pct) {
    if (!el.qSpeedFill) return;
    el.qSpeedFill.classList.remove('cool', 'warm', 'hot');
    if (pct > 0.45) el.qSpeedFill.classList.add('cool');
    else if (pct > 0.2) el.qSpeedFill.classList.add('warm');
    else el.qSpeedFill.classList.add('hot');
  }
  function speedLabel(remMs, q, limitMs) {
    if (q && q.kind === 'listen' && q.listenLeadMs && remMs > (limitMs - q.listenLeadMs)) {
      return '🔊 听音中… 速答 ' + (limitMs / 1000).toFixed(1) + 's';
    }
    return '⚡ 速答奖励 ' + (Math.max(0, remMs) / 1000).toFixed(1) + 's';
  }
  function startSpeedBar(elapsed) {
    stopSpeedBar();
    var s = session;
    if (!s || !el.qSpeedFill) return;
    var q = s.q;
    var limitMs = questionLimitMs(q);
    s.speedLimitMs = limitMs;
    s.qStart = nowMs() - (elapsed || 0);
    if (el.qSpeedWrap) el.qSpeedWrap.classList.remove('expired');
    el.qSpeedTrack.classList.remove('done');
    el.qSpeedFill.style.width = '100%';
    paintSpeed(1);
    if (el.qSpeedLbl) el.qSpeedLbl.textContent = speedLabel(limitMs, q, limitMs);
    function tick() {
      if (!session || session !== s || s.locked) return;
      var rem = limitMs - (nowMs() - s.qStart);
      var pct = Math.max(0, rem / limitMs);
      el.qSpeedFill.style.width = (pct * 100).toFixed(1) + '%';
      paintSpeed(pct);
      if (rem <= 0) {
        el.qSpeedTrack.classList.add('done');
        if (el.qSpeedWrap) el.qSpeedWrap.classList.add('expired');
        if (el.qSpeedLbl) el.qSpeedLbl.textContent = '🐢 慢慢想，不限时（答对仍可通关）';
        s.raf = 0;
        return;
      }
      if (el.qSpeedLbl) el.qSpeedLbl.textContent = speedLabel(rem, q, limitMs);
      s.raf = requestAnimationFrame(tick);
    }
    s.raf = requestAnimationFrame(tick);
  }

  function renderQuizBadges(comboOverride, shieldFlash) {
    var s = session;
    if (!s) return;
    var cfg = s.cfg;
    var combo = comboOverride != null ? comboOverride : (api.combo ? api.combo() : 0);
    var hasShield = !!(api.hasShield && api.hasShield());
    var isAmbush = !!cfg.ambush;

    var showCombo = combo >= 2;
    el.qCombo.classList.toggle('hidden', !showCombo);
    if (showCombo) {
      var fever = combo >= 3;
      el.qCombo.classList.toggle('fever', fever);
      el.qCombo.classList.toggle('warm', !fever);
      if (cfg.boss) {
        var mode = Q.nextBossCritMode ? Q.nextBossCritMode(combo) : (fever ? 'speed' : 'none');
        if (mode === 'guaranteed') el.qCombo.textContent = '🔥 ×' + combo + ' · ⚡ 下题必暴击!';
        else if (mode === 'speed') el.qCombo.textContent = '🔥 ×' + combo + ' · ⚡ 速答可暴击!';
        else el.qCombo.textContent = '🔥 ×' + combo;
      } else if (fever) el.qCombo.textContent = '🔥 ×' + combo + ' 灵感';
      else el.qCombo.textContent = '🔥 ×' + combo;
    }
    var showShield = hasShield || !!shieldFlash;
    el.qShield.classList.toggle('hidden', !showShield);
    if (shieldFlash) {
      el.qShield.classList.remove('shield-flash');
      void el.qShield.offsetWidth;
      el.qShield.classList.add('shield-flash');
    }
    el.qAmbush.classList.toggle('hidden', !isAmbush);
    el.qBadges.classList.toggle('hidden', !(showCombo || showShield || isAmbush));
  }

  function renderHeaderState() {
    var s = session, cfg = s.cfg, i;
    if (cfg.coopBoss) {
      el.qDots.innerHTML = '<span style="font-size:14px;font-weight:bold;color:#5e4396">🤝 联手共斗 · 已命中 ' + s.done + ' 次</span>';
    } else if (cfg.boss) {
      var dotsB = '';
      var dealt = Math.max(0, s.maxHp - s.hp);
      for (i = 0; i < s.maxHp; i++) dotsB += '<i class="dot' + (i < dealt ? ' on' : '') + '"></i>';
      el.qDots.innerHTML = dotsB;
    } else {
      var dots = '';
      for (i = 0; i < s.need; i++) dots += '<i class="dot' + (i < s.done ? ' on' : '') + '"></i>';
      el.qDots.innerHTML = dots;
    }
    var hs = '';
    if (cfg.combat) hs = '❤️ ' + Net.room.world.rescue.lives[Net.selfId].hp + '/5';
    else if (cfg.hearts) for (i = 0; i < cfg.hearts; i++) hs += '<span class="' + (i < s.hearts ? '' : 'lost') + '">❤️</span>';
    el.qHearts.innerHTML = hs;
    el.qBoss.classList.toggle('hidden', !cfg.boss);
    if (cfg.boss) renderBossBar();
    else el.qBossNote.classList.add('hidden');
  }

  function resetView() {
    el.qBody.classList.remove('hidden');
    el.qFoot.classList.remove('hidden');
    el.qFeedback.classList.add('hidden');
    el.qResult.classList.add('hidden');
    el.qNext.classList.add('hidden');
    if (el.qClose) el.qClose.classList.remove('hidden');
  }

  UI.refreshLife = function () {
    if (session && session.cfg.combat) renderHeaderState();
  };

  function next() {
    var s = session;
    if (!s) return;
    if (s.cfg.quickWin && s.won) { quickFinish(); return; }
    if (s.coopHold && !s.won) return;
    var now = Date.now();
    if (s.auto && now - s.last < 180) return;
    s.last = now;
    s.auto = false;
    clearTimeout(s.timer);
    stopSpeedBar();
    speakToken++;
    if (s.cfg.boss) {
      if (s.hp <= 0) { finish(true); return; }
    } else if (s.done >= s.need) {
      finish(true); return;
    }
    if (s.cfg.hearts && s.hearts <= 0) { finish(false); return; }
    var tier = s.cfg.tier || (s.cfg.boss ? 'boss' : null);
    if (s.cfg.boss && s.bossPhase >= 2) tier = 'boss2';
    var q = s.cfg.words
      ? Q.make(Q.pick(s.cfg.words, tier), Q.pickKind(s.cfg.kinds, tier))
      : Q.next(s.cfg.kinds, null, tier);
    if (!q) { finish(true); return; }
    s.q = q;
    s.locked = false;
    s.picked = [];
    s.spell = [];
    s.usedHint = false;
    resetView();
    renderQ();
    startSpeedBar();
    blur();
  }

  function renderQ() {
    var s = session, q = s.q, cfg = s.cfg, i;
    el.qIcon.textContent = cfg.icon || '❓';
    el.qTitle.textContent = cfg.title || '';
    renderHeaderState();
    renderQuizBadges();

    el.qKind.textContent = q.title;
    var st = (Q.stars && q.word) ? Q.stars(q.word) : 0;
    el.qStars.textContent = starStr(st);
    el.qStars.className = 'q-stars st' + st;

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
      var len = q.answer.length;
      var first = q.answer.charAt(0).toUpperCase();
      var cue = len >= 7
        ? ('共 ' + len + ' 个字母 · 首字母 ' + first + '（充裕拼写时间）')
        : ('共 ' + len + ' 个字母');
      add(el.qSpell, 'div', 'spell-cue', cue);
      var slotCls = 'slots' + (len >= 11 ? ' long xlong' : (len >= 8 ? ' long' : ''));
      var slots = add(el.qSpell, 'div', slotCls);
      for (i = 0; i < len; i++) {
        (function (idx) {
          var slot = add(slots, 'div', 'slot', '');
          slot.onclick = function () { undoTo(idx); };
        })(i);
      }
      var keys = add(el.qSpell, 'div', 'keys');
      q.letters.forEach(function (ch, n) {
        var b = add(keys, 'button', 'key', ch);
        b.onclick = function () { typeLetter(n); };
      });
      var back = add(keys, 'button', 'key back', '⌫');
      back.onclick = backspace;
      var clr = add(keys, 'button', 'key back clear', '清空');
      clr.onclick = clearSpell;
    }

    el.qSort.innerHTML = '';
    el.qSort.classList.toggle('hidden', q.kind !== 'sort');
    if (q.kind === 'sort') {
      var chips = add(el.qSort, 'div', 'chips');
      q.chips.forEach(function (c, n) {
        var b = add(chips, 'button', 'chip');
        if (n < 6) add(b, 'b', 'num', String(n + 1));
        b.appendChild(document.createTextNode(c.text));
        b.onclick = function () { toggleChip(n); };
      });
      var okb = add(el.qSort, 'button', 'btn small', '选好了');
      okb.disabled = true;
      okb.onclick = confirmSort;
    }

    var canSpeak = !!q.speak && (
      q.kind === 'en2zh' || q.kind === 'pic' || q.kind === 'listen' ||
      (q.kind === 'spell' && Q.canSpeak && Q.canSpeak())
    );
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
    for (var k = 0; k < slots.length; k++) {
      var ch = k < s.spell.length ? q.letters[s.spell[k]] : '';
      slots[k].textContent = ch || '';
      slots[k].classList.toggle('filled', !!ch);
      if (!s.locked) slots[k].classList.remove('ok', 'bad');
    }
  }
  function markSlots() {
    var s = session, q = s.q, slots = el.qSpell.querySelectorAll('.slot');
    for (var k = 0; k < slots.length; k++) {
      var ch = k < s.spell.length ? String(q.letters[s.spell[k]] || '') : '';
      var good = ch.toLowerCase() === String(q.answer.charAt(k) || '').toLowerCase();
      slots[k].classList.remove('ok', 'bad');
      slots[k].classList.add(good ? 'ok' : 'bad');
    }
  }
  function releaseSpellFrom(index) {
    var s = session;
    if (!s || s.locked || !s.q || s.q.kind !== 'spell') return;
    if (index < 0 || index >= s.spell.length) return;
    var keys = el.qSpell.querySelectorAll('.key');
    while (s.spell.length > index) {
      var i = s.spell.pop();
      if (keys[i]) keys[i].classList.remove('used');
    }
    drawSlots();
  }
  function undoTo(index) { releaseSpellFrom(index); }
  function clearSpell() { releaseSpellFrom(0); }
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
    if (!s || !s.spell.length) return;
    releaseSpellFrom(s.spell.length - 1);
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

  function bonusText(res, isBoss) {
    if (!res) return '';
    var fever = !!res.fever, speed = !!res.speedBonus, crit = !!res.crit;
    if (crit && fever && speed) return '⚡ 暴击 ×2！ · 🔥 灵感 · ⚡ 速答';
    if (crit && speed) return '⚡ 暴击 ×2！ · ⚡ 速答';
    if (crit && fever) return '⚡ 暴击 ×2！ · 🔥 灵感连击';
    if (crit) return res.bonusLabel || '⚡ 暴击 ×2！';
    if (fever && speed) return isBoss ? '🔥 灵感连击 · ⚡ 速答！' : '🔥 灵感连击 · ⚡ 速答！技能冷却 -1.5s';
    if (speed && !isBoss) return '⚡ 速答！技能冷却 -1.5s';
    return res.bonusLabel || '';
  }

  function judge(ok) {
    var s = session, q = s.q;
    if (!s || s.locked) return;
    s.locked = true;
    stopSpeedBar();
    s.last = Date.now();
    var elapsedMs = Math.max(0, Math.round(nowMs() - (s.qStart || nowMs())));
    Q.record(q.word, ok);
    var res = api.onAnswer ? api.onAnswer(ok, s.cfg, elapsedMs, s.speedLimitMs) : null;
    var shieldSaved = !!(res && res.shieldSaved);
    var lostHeart = false;

    if (ok) {
      s.done++;
      if (s.cfg.boss && !s.cfg.coopBoss) {
        var dmg = (res && res.damage) || 1;
        s.hp = Math.max(0, s.hp - dmg);
      }
      if (s.cfg.coopBoss) {
        var dmgC = (res && res.damage) || 1;
        if (s.hp - dmgC <= 0) s.coopHold = true;
      }
      if (s.cfg.quickWin || (!s.cfg.boss && s.done >= s.need) || (s.cfg.boss && !s.cfg.coopBoss && s.hp <= 0)) {
        s.won = true;
      }
      if (!res) api.sfx(s.cfg.boss ? 'hit' : 'ok');
      if (res && res.crit) {
        var card = el.quiz.querySelector('.quiz-card');
        if (card && !card.classList.contains('shake')) {
          card.classList.remove('crit-pop');
          void card.offsetWidth;
          card.classList.add('crit-pop');
        }
      }
    } else {
      s.wrong++;
      if (s.cfg.hearts && !shieldSaved) {
        s.hearts--;
        lostHeart = true;
      }
      if (!res && !shieldSaved) api.sfx('bad');
    }

    renderHeaderState();
    if (lostHeart && el.qHearts) {
      el.qHearts.classList.remove('heart-shake');
      void el.qHearts.offsetWidth;
      el.qHearts.classList.add('heart-shake');
    }
    renderQuizBadges(res ? res.combo : null, shieldSaved);
    showFeedback(ok, res);
    blur();
  }

  function showFeedback(ok, res) {
    var s = session, q = s.q, w = q.word;
    var shieldSaved = !!(res && res.shieldSaved);
    el.qFeedback.innerHTML = '';
    var head = add(el.qFeedback, 'div', 'fb-head');
    if (ok) {
      add(head, 'div', 'fb-title good', '✅ 答对了！');
      var label = bonusText(res, !!(s.cfg && s.cfg.boss));
      if (label) add(head, 'span', 'fb-bonus' + (res && res.crit ? ' crit' : ''), label);
    } else if (shieldSaved) {
      add(head, 'div', 'fb-title shield', '🛡️ 护盾抵挡了失误！正确答案：' + q.answer);
    } else {
      add(head, 'div', 'fb-title bad', '❌ 正确答案：' + q.answer);
    }
    var line = add(el.qFeedback, 'div', 'fb-word');
    add(line, 'span', 'fb-e', w.e || '');
    add(line, 'span', 'fb-w', w.w);
    add(line, 'span', 'fb-z', w.zh);
    var sp = add(line, 'button', 'ibtn', '🔊');
    sp.title = '听发音';
    sp.onclick = function () { Q.speak(w.w); };
    el.qFeedback.classList.remove('hidden');
    el.qNext.classList.remove('hidden');
    if (!ok && Q.canSpeak && Q.canSpeak() && w && w.w) {
      var token = ++speakToken;
      var spoken = w.w;
      setTimeout(function () {
        if (token !== speakToken || !session) return;
        Q.speak(spoken);
      }, 120);
    }
    if (ok && s.cfg.quickWin) {
      s.auto = true;
      s.won = true;
      clearTimeout(s.timer);
      s.timer = setTimeout(function () {
        if (session === s) quickFinish();
      }, 850);
      return;
    }
    if (ok) {
      s.auto = true;
      clearTimeout(s.timer);
      if (s.coopHold) {
        s.timer = setTimeout(function () {
          if (!session || session !== s) return;
          s.coopHold = false;
          if (s.won) return;
          next();
        }, 1400);
      } else {
        s.timer = setTimeout(next, 1100);
      }
    }
  }

  function quickFinish() {
    var s = session;
    if (!s) return;
    var cfg = s.cfg;
    var res = { win: true, right: s.done, wrong: s.wrong };
    closeQuiz();
    if (cfg && cfg.onEnd) cfg.onEnd(res);
  }

  function finish(win) {
    var s = session, cfg = s.cfg;
    if (!s) return;
    if (win) s.won = true;
    s.coopHold = false;
    clearTimeout(s.timer);
    stopSpeedBar();
    el.qBody.classList.add('hidden');
    el.qFoot.classList.add('hidden');
    el.qFeedback.classList.add('hidden');
    el.qResult.innerHTML = '';
    el.qResult.classList.remove('hidden');
    if (el.qClose) el.qClose.classList.add('hidden');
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
        var before = session;
        if (cfg.boss && api.onBossRetry) api.onBossRetry(cfg);
        if (!session || session !== before) return;
        s.done = 0; s.wrong = 0; s.hearts = cfg.hearts || 0;
        s.won = false;
        s.coopHold = false;
        if (!cfg.coopBoss) {
          s.hp = s.maxHp;
          s.bossPhase = cfg.bossPhase || 1;
          s.bossNote = '';
        }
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
    if (session) {
      clearTimeout(session.timer);
      stopSpeedBar();
    }
    session = null;
    speakToken++;
    el.quiz.classList.add('hidden');
    var i = stack.indexOf('quiz');
    if (i >= 0) stack.splice(i, 1);
    Q.stopSpeak();
    if (!stack.length) api.modal(false);
  }
  function leave() {
    if (!session) return;
    var s = session, cfg = s.cfg;
    if (s.won) {
      var wonRes = { win: true, right: s.done, wrong: s.wrong };
      closeQuiz();
      cfg.onEnd(wonRes);
      return;
    }
    var resultOpen = el.qResult && !el.qResult.classList.contains('hidden');
    if (!resultOpen && cfg.boss && !cfg.coopBoss && s.hp < s.maxHp) {
      UI.confirm('现在撤退会让怪盗恢复体力，确定离开吗？', '撤退', function () {
        if (!session) return;
        var c = session.cfg;
        var right = session.done, wrong = session.wrong;
        closeQuiz();
        c.onEnd({ win: false, left: true, right: right, wrong: wrong });
      });
      return;
    }
    var right = s.done, wrong = s.wrong;
    closeQuiz();
    cfg.onEnd({ win: false, left: true, right: right, wrong: wrong });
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
    var star3 = sum.stars3 != null ? ('（★★★ ' + sum.stars3 + '）') : '';
    el.bSum.textContent = '词库 ' + sum.total + ' 词 · 学过 ' + sum.seen + ' · 已掌握 ' + sum.mastered + star3 + ' · 错题 ' + sum.wrong;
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
        var st = Q.stars ? Q.stars(w) : 0;
        var cls = s.b > 0 ? 'bad' : (s.o > 0 ? 'good' : (s.s > 0 ? 'mid' : ''));
        var stTxt = st > 0 ? starStr(st) : '☆☆☆';
        html += '<button class="w-row ' + cls + '" data-i="' + bookList.length + '">' +
          '<span class="w-e">' + esc(w.e) + '</span>' +
          '<span class="w-main"><span class="w-w">' + esc(w.w) + '</span>' +
          '<span class="w-stars s' + st + '">' + stTxt + '</span></span>' +
          '<span class="w-z">' + esc(w.zh) + '</span></button>';
        bookList.push(w);
        n++;
      });
      html += '</div>';
    });
    el.bList.innerHTML = html || '<div class="empty">这里还没有单词～</div>';
    el.bPractice.classList.toggle('hidden', bookTab !== 'wrong' || !n);
    el.bPractice.textContent = '练习错题（' + n + '）';
  }

  /* ---------- 侦探档案与勋章 ---------- */
  UI.openProfile = function () {
    renderProfile();
    open('profile');
  };
  function renderProfile() {
    var p = (Q.getProfile && Q.getProfile()) || {
      runs: 0, wins: 0, mpWins: 0, bestTimeSec: null, maxCombo: 0, totalRight: 0, totalWrong: 0, medals: []
    };
    var medals = Q.MEDALS || [];
    var totalAns = (p.totalRight || 0) + (p.totalWrong || 0);
    var acc = totalAns > 0 ? (Math.round(p.totalRight / totalAns * 100) + '%') : '--';
    var unlocked = {};
    (p.medals || []).forEach(function (id) { unlocked[id] = 1; });

    el.pStats.innerHTML = '';
    [
      ['🏆 通关次数', String(p.wins || 0)],
      ['🤝 联机胜利', String(p.mpWins || 0)],
      ['⏱ 最快纪录', fmtSec(p.bestTimeSec)],
      ['🔥 最高连击', p.maxCombo > 0 ? ('×' + p.maxCombo) : '--'],
      ['🎯 累计正确率', acc],
      ['🏅 勋章进度', (p.medals ? p.medals.length : 0) + ' / ' + medals.length]
    ].forEach(function (item) {
      var d = add(el.pStats, 'div', 'p-stat');
      add(d, 'b', '', item[1]);
      add(d, 'span', '', item[0]);
    });

    el.pMedals.innerHTML = '';
    medals.forEach(function (m) {
      var has = !!unlocked[m.id];
      var card = add(el.pMedals, 'div', 'medal-card ' + (has ? 'unlocked' : 'locked'));
      if (has) add(card, 'span', 'm-chk', '✓');
      add(card, 'div', 'm-ico', m.icon || '🏅');
      add(card, 'div', 'm-name', m.name || '');
      add(card, 'div', 'm-desc', m.desc || '');
    });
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
    el.sMusic.checked = api.musicOn ? api.musicOn() : true;
    el.sRate.value = Q.opts.rate;
    el.sRateVal.textContent = (+Q.opts.rate).toFixed(1) + ' 倍速';
    el.sHome.classList.toggle('hidden', !inGame);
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
  function awardLabel(a) {
    if (a == null) return '';
    if (typeof a === 'string') return a;
    if (a.text) return String(a.text);
    if (a.label) return String(a.label);
    var icon = a.icon ? (a.icon + ' ') : '';
    var title = a.title || a.award || '';
    var who = a.who || a.player || a.playerName || '';
    if (!title && a.name) title = a.name;
    else if (title && a.name && !who) who = a.name;
    var core = title || '';
    if (who && core && core !== who) core = core + ' · ' + who;
    else if (who && !core) core = who;
    return (icon + core).replace(/^\s+|\s+$/g, '');
  }
  function renderAwards(list) {
    if (!el.wAwards) return;
    el.wAwards.innerHTML = '';
    (list || []).forEach(function (a) {
      var label = awardLabel(a);
      if (label) add(el.wAwards, 'span', 'w-award', label);
    });
    el.wAwards.classList.toggle('hidden', !el.wAwards.childNodes.length);
  }
  function applyWinHost(isHost) {
    if (!el.wLobby) return;
    el.wLobby.classList.remove('hidden');
    el.wLobby.disabled = !isHost;
    el.wLobby.textContent = isHost ? '🔄 返回房间大厅' : '⏳ 等待房主开下一局';
    if (el.wRematch) {
      el.wRematch.classList.toggle('hidden', !isHost);
      el.wRematch.disabled = !isHost;
    }
  }
  UI.openWin = function (r) {
    lastWinData = r;
    if (r.title) {
      el.toast.classList.remove('show');
      el.banner.classList.remove('show');
    }
    el.win.querySelector('h3').textContent = r.title || '🎉 任务完成！';
    var isMp = !!(r.leaderboard && r.leaderboard.length);

    /* 侦探评级印章 */
    if (r.grade) {
      el.wGrade.className = 'w-grade grade-' + r.grade;
      el.wGrade.innerHTML = '<div class="w-grade-seal">' + esc(r.grade) + '</div>' +
        '<div class="w-grade-info"><div class="w-grade-lbl">本局侦探评级</div>' +
        '<div class="w-grade-title">' + esc(r.gradeTitle || '') + '</div></div>';
      el.wGrade.classList.remove('hidden');
    } else {
      el.wGrade.classList.add('hidden');
    }

    /* 新解锁勋章 */
    if (r.newMedals && r.newMedals.length) {
      el.wMedals.innerHTML = '';
      add(el.wMedals, 'div', 'w-medals-title', '✨ 解锁新勋章！');
      var mRow = add(el.wMedals, 'div', 'w-medals-row');
      r.newMedals.forEach(function (m) {
        var chip = add(mRow, 'span', 'w-medal-chip', (m.icon || '🏅') + ' ' + (m.name || ''));
        if (m.desc) chip.title = m.desc;
      });
      el.wMedals.classList.remove('hidden');
    } else {
      el.wMedals.classList.add('hidden');
    }

    renderAwards(r.awards);

    if (isMp) {
      el.wP.textContent = r.headline || '侦探小队成功抓住了怪盗，全员脱险！';
      el.wBoard.innerHTML = '';
      var medals = ['🥇', '🥈', '🥉'];
      r.leaderboard.forEach(function (row, idx) {
        var sk = Net ? Net.skinOf(row.skin) : { body: '#ffd95a' };
        var d = add(el.wBoard, 'div', 'w-rank' + (idx === 0 ? ' top1' : ''));
        add(d, 'span', 'w-rank-no', medals[idx] || String(row.rank || (idx + 1)));
        var dot = add(d, 'span', 'peer-dot');
        dot.style.background = sk.body;
        add(d, 'span', '', row.name + (row.id === r.selfId ? '（我）' : ''));
        var comboPart = (row.maxCombo && row.maxCombo > 0) ? (' · 🔥×' + row.maxCombo) : '';
        var details = row.safe == null ? '💎' + row.gems + ' · 🎩' + row.bossHits + '击 · 🎯' + row.acc + '%' + comboPart
          : (row.safe ? '已撤离' : '未撤离') + ' · 🩹救援 ' + row.rescues + ' · 🎯' + row.acc + '%';
        add(d, 'span', 'w-rank-meta', details);
      });
      el.wBoard.classList.remove('hidden');
      applyWinHost(!!r.isHost);
      el.wAgain.classList.add('hidden');
    } else {
      el.wP.textContent = r.gems >= r.gemTotal ? '怪盗被抓住了，单词宝石全部找回！'
        : '怪盗被抓住了！地图里还藏着 ' + (r.gemTotal - r.gems) + ' 颗宝石，下次把它们全找回来吧';
      el.wBoard.classList.add('hidden');
      el.wLobby.classList.add('hidden');
      if (el.wRematch) el.wRematch.classList.add('hidden');
      el.wAgain.classList.remove('hidden');
    }

    el.wStats.innerHTML = '';
    var statList = [
      ['⏱ 用时', r.time],
      ['💎 宝石', r.gems + ' / ' + r.gemTotal],
      ['🎯 正确率', r.acc + '%'],
      ['📖 掌握单词', r.mastered + ' / ' + r.total]
    ];
    if (r.maxCombo != null && r.maxCombo > 0) statList.push(['🔥 最高连击', '×' + r.maxCombo]);
    statList.forEach(function (p) {
      var d = add(el.wStats, 'div', 'stat');
      add(d, 'b', '', p[1]);
      add(d, 'span', '', p[0]);
    });

    el.wList.innerHTML = '';
    var wrongList = r.wrong || [];
    if (!wrongList.length) add(el.wList, 'div', 'empty', '全部答对，太厉害了！');
    wrongList.forEach(function (w) {
      var b = add(el.wList, 'button', 'w-row bad');
      add(b, 'span', 'w-e', w.e || '');
      add(b, 'span', 'w-w', w.w);
      add(b, 'span', 'w-z', w.zh);
      b.onclick = function () { Q.speak(w.w); };
    });
    el.wPractice.classList.toggle('hidden', !wrongList.length);
    open('win');
  };
  UI.updateWinHost = function (isHost) {
    if (lastWinData) lastWinData.isHost = !!isHost;
    if (!el.win || el.win.classList.contains('hidden')) return;
    if (!lastWinData || !lastWinData.leaderboard || !lastWinData.leaderboard.length) return;
    applyWinHost(!!isHost);
  };
  UI.reopenWin = function () {
    if (lastWinData) UI.openWin(lastWinData);
  };

  EG.UI = UI;
})();
