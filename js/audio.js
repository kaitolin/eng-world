/* 怪盗疯人院 · 单词大冒险
 * audio.js —— 纯 WebAudio API 程序化音频引擎（动态背景音乐 + 连击递增音效 + 语音自动闪避）
 * 零外部音频资源，离线单文件可运行；若环境不支持或被拦截则静默降级绝不抛错 */
(function (root) {
  'use strict';
  var EG = (root.EG = root.EG || {});

  var VALID_MODES = { off: 1, title: 1, explore: 1, boss: 1, escape: 1 };
  var BGM_GAIN = 0.068;      /* 柔和不刺耳（~0.05-0.08），确保英语单词朗读清晰 */
  var DUCK_LEVEL = 0.16;     /* 朗读闪避系数 */
  var SFX_GAIN = 0.9;
  var LOOKAHEAD_MS = 45;
  var SCHEDULE_AHEAD = 0.15;

  var ctx = null;
  var masterGain = null;
  var bgmMaster = null;
  var bgmModeGain = null;
  var bgmDuckGain = null;
  var bgmFilter = null;
  var sfxMaster = null;
  var noiseBuf = null;

  var musicOn = true;
  var sfxOn = true;
  var mode = 'off';
  var unlocked = false;

  var timer = null;
  var nextStepTime = 0;
  var stepIdx = 0;
  var barCount = 0;
  var duckUntil = 0;
  var hiddenPaused = false;

  /* ---------- 工具 ---------- */
  function midiHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }
  function clampTime(t) {
    if (!ctx) return 0;
    return Math.max(ctx.currentTime + 0.002, t);
  }
  function safeGainVal(v) {
    return v < 0.0001 ? 0.0001 : v;
  }
  function getAudioCtor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function ensureContext() {
    if (ctx) return ctx;
    var AC = getAudioCtor();
    if (!AC) return null;
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 1.0;

      /* 柔和动态压缩，避免多声部叠加削波 */
      var outNode = masterGain;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.005;
        comp.release.value = 0.14;
        masterGain.connect(comp);
        comp.connect(ctx.destination);
      } else {
        outNode.connect(ctx.destination);
      }

      /* BGM 总线：低通暖化 -> 闪避 -> 模式淡入淡出 -> BGM 总音量 */
      bgmFilter = ctx.createBiquadFilter();
      bgmFilter.type = 'lowpass';
      bgmFilter.frequency.value = 3200;
      bgmFilter.Q.value = 0.6;

      bgmDuckGain = ctx.createGain();
      bgmDuckGain.gain.value = 1.0;

      bgmModeGain = ctx.createGain();
      bgmModeGain.gain.value = mode === 'off' ? 0.0001 : 1.0;

      bgmMaster = ctx.createGain();
      bgmMaster.gain.value = musicOn ? BGM_GAIN : 0.0001;

      bgmFilter.connect(bgmDuckGain);
      bgmDuckGain.connect(bgmModeGain);
      bgmModeGain.connect(bgmMaster);
      bgmMaster.connect(masterGain);

      /* SFX 总线 */
      sfxMaster = ctx.createGain();
      sfxMaster.gain.value = sfxOn ? SFX_GAIN : 0.0001;
      sfxMaster.connect(masterGain);

      /* 共享白噪声缓冲 */
      var len = Math.max(1, Math.floor(ctx.sampleRate * 1.2));
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuf.getChannelData(0);
      var seed = 1337;
      for (var i = 0; i < len; i++) {
        seed = (seed * 16807) % 2147483647;
        data[i] = (seed / 1073741823.5) - 1;
      }

      return ctx;
    } catch (e) {
      ctx = null;
      return null;
    }
  }

  function unlock() {
    try {
      var c = ensureContext();
      if (!c) return false;
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        var p = c.resume();
        if (p && typeof p.then === 'function') {
          p.then(function () { syncScheduler(); }, function () {});
        }
      }
      unlocked = true;
      syncScheduler();
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- 合成器乐器声部 ---------- */
  function playTone(dest, opts) {
    if (!ctx || !dest) return;
    var t = clampTime(opts.t);
    var dur = Math.max(0.02, opts.dur || 0.15);
    var vol = Math.max(0.0002, opts.vol || 0.1);
    var atk = Math.min(dur * 0.45, opts.atk == null ? 0.008 : opts.atk);
    var osc = ctx.createOscillator();
    var gn = ctx.createGain();
    osc.type = opts.type || 'triangle';
    osc.frequency.setValueAtTime(Math.max(20, opts.freq || 440), t);
    if (opts.freqEnd && opts.freqEnd !== opts.freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t + dur);
    }
    if (opts.detune) osc.detune.setValueAtTime(opts.detune, t);

    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(vol, t + Math.max(0.002, atk));
    if (opts.hold && opts.hold > 0) {
      gn.gain.setValueAtTime(vol, t + atk + opts.hold);
    }
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    if (opts.filterFreq) {
      var flt = ctx.createBiquadFilter();
      flt.type = opts.filterType || 'lowpass';
      flt.frequency.setValueAtTime(opts.filterFreq, t);
      if (opts.filterEnd) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(60, opts.filterEnd), t + dur);
      }
      if (opts.Q) flt.Q.value = opts.Q;
      osc.connect(flt);
      flt.connect(gn);
    } else {
      osc.connect(gn);
    }
    gn.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function playNoise(dest, opts) {
    if (!ctx || !dest || !noiseBuf) return;
    var t = clampTime(opts.t);
    var dur = Math.max(0.02, opts.dur || 0.12);
    var vol = Math.max(0.0002, opts.vol || 0.08);
    var atk = Math.min(dur * 0.45, opts.atk == null ? 0.005 : opts.atk);
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    var flt = ctx.createBiquadFilter();
    flt.type = opts.filterType || 'bandpass';
    flt.frequency.setValueAtTime(Math.max(60, opts.freq || 1200), t);
    if (opts.freqMid) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(60, opts.freqMid), t + dur * 0.45);
    }
    if (opts.freqEnd) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(60, opts.freqEnd), t + dur);
    }
    flt.Q.value = opts.Q || 1.2;

    var gn = ctx.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(vol, t + Math.max(0.002, atk));
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(flt);
    flt.connect(gn);
    gn.connect(dest);
    src.start(t, Math.random() * 0.3, dur + 0.03);
  }

  /* BGM 专用乐器：温暖木琴/马林巴、拨弦低音、柔和竖琴垫音、哥特羽管键琴、轻柔打击 */
  function bgmMarimba(t, midi, dur, vol) {
    var f = midiHz(midi);
    playTone(bgmFilter, { t: t, freq: f, dur: dur, vol: vol, atk: 0.004, type: 'sine' });
    playTone(bgmFilter, { t: t, freq: f * 4, dur: Math.min(0.045, dur * 0.35), vol: vol * 0.18, atk: 0.002, type: 'sine' });
    playTone(bgmFilter, { t: t, freq: f, dur: dur * 0.55, vol: vol * 0.25, atk: 0.004, type: 'triangle' });
  }
  function bgmPizz(t, midi, dur, vol) {
    var f = midiHz(midi);
    playTone(bgmFilter, { t: t, freq: f, dur: dur, vol: vol, atk: 0.004, type: 'triangle', filterFreq: 980, filterEnd: 230 });
    playTone(bgmFilter, { t: t, freq: f, dur: dur * 0.8, vol: vol * 0.45, atk: 0.005, type: 'sine' });
  }
  function bgmPad(t, midi, dur, vol) {
    var f = midiHz(midi);
    playTone(bgmFilter, { t: t, freq: f, dur: dur, vol: vol, atk: 0.06, type: 'sine' });
    playTone(bgmFilter, { t: t, freq: f, dur: dur * 0.9, vol: vol * 0.38, atk: 0.08, detune: 4, type: 'triangle' });
  }
  function bgmPluck(t, midi, dur, vol) {
    var f = midiHz(midi);
    playTone(bgmFilter, { t: t, freq: f, dur: dur, vol: vol, atk: 0.003, type: 'sawtooth', filterFreq: 1900, filterEnd: 460, Q: 1.4 });
    playTone(bgmFilter, { t: t, freq: f * 2, dur: dur * 0.38, vol: vol * 0.22, atk: 0.003, type: 'triangle' });
  }
  function bgmChime(t, midi, dur, vol) {
    var f = midiHz(midi);
    playTone(bgmFilter, { t: t, freq: f, dur: dur, vol: vol, atk: 0.004, type: 'sine' });
    playTone(bgmFilter, { t: t, freq: f * 2, dur: dur * 0.45, vol: vol * 0.24, atk: 0.003, type: 'sine' });
  }
  function bgmKick(t, vol) {
    playTone(bgmFilter, { t: t, freq: 122, freqEnd: 44, dur: 0.11, vol: vol, atk: 0.003, type: 'sine' });
  }
  function bgmSnare(t, vol) {
    playNoise(bgmFilter, { t: t, dur: 0.075, vol: vol, freq: 1400, freqEnd: 800, Q: 1.0, filterType: 'bandpass' });
    playTone(bgmFilter, { t: t, freq: 195, freqEnd: 110, dur: 0.045, vol: vol * 0.45, atk: 0.002, type: 'triangle' });
  }
  function bgmHat(t, vol) {
    playNoise(bgmFilter, { t: t, dur: 0.032, vol: vol, freq: 5600, Q: 0.9, filterType: 'highpass' });
  }

  /* ---------- 四套程序化 BGM 乐谱（32 步 = 4 小节 × 8 八分音符） ---------- */
  var TRACKS = {
    /* 'title': 温暖轻柔的睡前侦探绘本和弦（F 大调 / D 小调，92 BPM） */
    title: {
      stepDur: 60 / 92 / 2,
      len: 32,
      play: function (step, t, phrase) {
        var bar = (step >> 3) & 3;
        var pos = step & 7;
        /* Fmaj7 -> Dm9 -> Bbmaj7 -> C6/9 */
        var chords = [
          [53, 60, 64, 69],
          [50, 57, 60, 64],
          [46, 53, 57, 62],
          [48, 55, 60, 62]
        ];
        var ch = chords[bar];
        if (pos === 0) {
          bgmPad(t, ch[0], 2.2, 0.38);
          bgmPad(t, ch[1], 2.1, 0.26);
          bgmPad(t, ch[2], 2.0, 0.24);
        }
        /* 柔美竖琴分解音 */
        var arpMap = [0, -1, 1, 2, 3, -1, 2, 1];
        var ai = arpMap[pos];
        if (ai >= 0) {
          bgmChime(t, ch[ai] + 12, 0.72, pos === 0 ? 0.22 : 0.16);
        }
        if ((phrase & 1) === 1 && pos === 5) {
          bgmChime(t, ch[3] + 12, 0.55, 0.13);
        }
      }
    },

    /* 'explore': 俏皮神秘的侦探拨弦 + 木琴小步舞（A 小调，114 BPM） */
    explore: {
      stepDur: 60 / 114 / 2,
      len: 32,
      play: function (step, t, phrase) {
        /* 32 步低音拨弦（踮脚潜行感） */
        var bass = [
          45, 0, 48, 0, 52, 0, 51, 0,
          50, 0, 53, 0, 52, 0, 47, 0,
          45, 0, 43, 0, 41, 0, 40, 0,
          38, 0, 40, 0, 44, 0, 40, 43
        ];
        /* 俏皮木琴主旋律（留白充足，不干扰单词朗读） */
        var melA = [
          69, 0, 72, 71, 69, 0, 64, 0,
          65, 0, 69, 0, 64, 0, 0, 0,
          72, 0, 71, 69, 65, 0, 64, 0,
          62, 64, 65, 68, 69, 0, 0, 0
        ];
        var melB = [
          69, 0, 72, 74, 76, 0, 72, 0,
          74, 0, 72, 69, 71, 0, 0, 0,
          72, 0, 71, 69, 65, 69, 64, 0,
          68, 0, 71, 0, 69, 0, 0, 0
        ];
        var b = bass[step];
        if (b) bgmPizz(t, b, 0.22, 0.48);

        var mel = (phrase & 1) ? melB : melA;
        var m = mel[step];
        if (m) {
          bgmMarimba(t, m, 0.24, 0.34);
          if ((phrase & 1) && (step % 8 === 0)) {
            bgmChime(t, m + 12, 0.32, 0.11);
          }
        }
        /* 轻柔踮脚沙锤 */
        if ((step & 1) === 1) {
          bgmHat(t, (step % 4 === 3) ? 0.09 : 0.05);
        }
        if (step % 8 === 0) {
          bgmPad(t, (step < 16 ? 57 : 53), 1.4, 0.14);
        }
      }
    },

    /* 'boss': 紧张明快的怪盗对决律动（D 小调巴洛克怪盗风，136 BPM） */
    boss: {
      stepDur: 60 / 136 / 2,
      len: 32,
      play: function (step, t, phrase) {
        /* 强节奏低音推进 */
        var bass = [
          38, 38, 45, 38, 41, 38, 45, 43,
          34, 34, 41, 34, 38, 34, 41, 40,
          43, 43, 50, 43, 46, 43, 50, 48,
          45, 45, 43, 41, 40, 43, 45, 49
        ];
        /* 羽管键琴悬疑俏皮主题 */
        var leadA = [
          62, 0, 65, 69, 67, 65, 64, 0,
          62, 0, 65, 62, 70, 0, 69, 0,
          67, 0, 70, 74, 72, 70, 69, 0,
          69, 67, 65, 64, 61, 64, 69, 0
        ];
        var leadB = [
          74, 0, 72, 70, 69, 65, 69, 0,
          70, 0, 69, 65, 62, 65, 69, 0,
          67, 70, 74, 72, 70, 67, 69, 0,
          73, 0, 76, 73, 74, 0, 69, 0
        ];
        var b = bass[step];
        if (b) bgmPizz(t, b, 0.17, (step & 1) ? 0.36 : 0.5);

        var lead = (phrase & 1) ? leadB : leadA;
        var l = lead[step];
        if (l) bgmPluck(t, l, 0.18, 0.28);

        /* 紧凑但不刺耳的鼓点 */
        var pos = step & 7;
        if (pos === 0 || pos === 4 || (pos === 6 && (step >= 16))) bgmKick(t, 0.42);
        if (pos === 2 || pos === 6) bgmSnare(t, 0.16);
        bgmHat(t, (pos & 1) ? 0.08 : 0.05);

        if (pos === 0) {
          var roots = [50, 46, 55, 57];
          bgmPad(t, roots[(step >> 3) & 3], 1.2, 0.17);
        }
      }
    },

    /* 'escape': 明亮欢快的胜利冲刺循环（C 大调，148 BPM） */
    escape: {
      stepDur: 60 / 148 / 2,
      len: 32,
      play: function (step, t, phrase) {
        /* 欢快弹跳低音 C -> G -> Am -> F/G */
        var bass = [
          48, 0, 55, 48, 52, 0, 55, 52,
          43, 0, 50, 43, 47, 0, 50, 47,
          45, 0, 52, 45, 48, 0, 52, 48,
          41, 0, 48, 41, 43, 47, 50, 55
        ];
        var melA = [
          72, 0, 76, 79, 84, 0, 79, 76,
          74, 0, 79, 74, 71, 0, 74, 0,
          72, 0, 76, 72, 69, 0, 72, 76,
          77, 76, 74, 72, 74, 0, 79, 0
        ];
        var melB = [
          76, 0, 79, 84, 86, 84, 79, 0,
          79, 0, 83, 79, 74, 0, 79, 0,
          81, 0, 79, 76, 72, 76, 79, 0,
          77, 79, 81, 83, 84, 0, 0, 0
        ];
        var b = bass[step];
        if (b) bgmPizz(t, b, 0.16, 0.44);

        var mel = (phrase & 1) ? melB : melA;
        var m = mel[step];
        if (m) {
          bgmMarimba(t, m, 0.18, 0.34);
          if ((step & 3) === 0) bgmChime(t, m + 12, 0.25, 0.13);
        }
        var pos = step & 7;
        if (pos === 0 || pos === 3 || pos === 4) bgmKick(t, 0.34);
        if (pos === 2 || pos === 6) bgmSnare(t, 0.14);
        bgmHat(t, (pos & 1) ? 0.08 : 0.045);

        if (pos === 0) {
          var chords = [[60, 64], [59, 62], [57, 60], [53, 57]];
          var c = chords[(step >> 3) & 3];
          bgmPad(t, c[0], 0.9, 0.15);
          bgmPad(t, c[1], 0.9, 0.13);
        }
      }
    }
  };

  /* ---------- BGM 调度器 ---------- */
  function stopScheduler() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  function schedulerTick() {
    if (!ctx || !musicOn || mode === 'off' || hiddenPaused) return;
    if (ctx.state !== 'running') return;
    var tr = TRACKS[mode];
    if (!tr) return;

    /* 切回前台或暂停过久时避免堆积补发 */
    if (nextStepTime < ctx.currentTime - 0.12) {
      nextStepTime = ctx.currentTime + 0.04;
    }
    var horizon = ctx.currentTime + SCHEDULE_AHEAD;
    var guard = 0;
    while (nextStepTime < horizon && guard < 8) {
      tr.play(stepIdx, nextStepTime, barCount);
      nextStepTime += tr.stepDur;
      stepIdx++;
      if (stepIdx >= tr.len) {
        stepIdx = 0;
        barCount++;
      }
      guard++;
    }
  }

  function syncScheduler() {
    if (!ctx || !musicOn || mode === 'off' || hiddenPaused) {
      stopScheduler();
      return;
    }
    if (timer === null) {
      nextStepTime = ctx.currentTime + 0.04;
      timer = setInterval(schedulerTick, LOOKAHEAD_MS);
    }
  }

  function rampGain(param, target, sec) {
    if (!ctx || !param) return;
    try {
      var now = ctx.currentTime;
      var cur = safeGainVal(param.value);
      param.cancelScheduledValues(now);
      param.setValueAtTime(cur, now);
      param.exponentialRampToValueAtTime(safeGainVal(target), now + Math.max(0.015, sec));
    } catch (e) { /* 忽略 */ }
  }

  /* ---------- 动态 BGM 控制 API ---------- */
  function setMusicEnabled(on) {
    musicOn = !!on;
    try {
      if (ctx && bgmMaster) {
        rampGain(bgmMaster.gain, musicOn ? BGM_GAIN : 0.0001, 0.14);
      }
      if (musicOn && mode !== 'off') {
        if (!ctx && unlocked) ensureContext();
        syncScheduler();
      } else {
        stopScheduler();
      }
    } catch (e) { /* 忽略 */ }
  }
  function musicEnabled() { return musicOn; }

  function setSfxEnabled(on) {
    sfxOn = !!on;
    try {
      if (ctx && sfxMaster) {
        rampGain(sfxMaster.gain, sfxOn ? SFX_GAIN : 0.0001, 0.05);
      }
    } catch (e) { /* 忽略 */ }
  }
  function sfxEnabled() { return sfxOn; }

  function setMusicMode(nextMode) {
    var m = VALID_MODES[nextMode] ? nextMode : 'off';
    if (m === mode) {
      if (m !== 'off' && musicOn && ctx) syncScheduler();
      return mode;
    }
    mode = m;
    stepIdx = 0;
    barCount = 0;
    try {
      if (ctx && bgmModeGain) {
        if (mode === 'off') {
          rampGain(bgmModeGain.gain, 0.0001, 0.22);
          stopScheduler();
        } else {
          var now = ctx.currentTime;
          bgmModeGain.gain.cancelScheduledValues(now);
          bgmModeGain.gain.setValueAtTime(0.0001, now);
          bgmModeGain.gain.exponentialRampToValueAtTime(1.0, now + 0.26);
          nextStepTime = now + 0.06;
          syncScheduler();
        }
      }
    } catch (e) { /* 忽略 */ }
    return mode;
  }
  function getMusicMode() { return mode; }

  /* 语音朗读自动闪避：平滑拉低 BGM，结束后温柔恢复 */
  function duck(ms) {
    var durMs = Number(ms);
    if (!isFinite(durMs) || durMs <= 0) durMs = 1400;
    durMs = Math.max(180, Math.min(10000, durMs));
    try {
      if (!ctx || !bgmDuckGain) return;
      var now = ctx.currentTime;
      var endT = now + durMs / 1000;
      if (endT > duckUntil) duckUntil = endT;

      var cur = safeGainVal(bgmDuckGain.gain.value);
      bgmDuckGain.gain.cancelScheduledValues(now);
      bgmDuckGain.gain.setValueAtTime(cur, now);
      bgmDuckGain.gain.exponentialRampToValueAtTime(DUCK_LEVEL, now + 0.055);
      bgmDuckGain.gain.setValueAtTime(DUCK_LEVEL, duckUntil);
      bgmDuckGain.gain.exponentialRampToValueAtTime(1.0, duckUntil + 0.36);
    } catch (e) { /* 忽略 */ }
  }

  /* 朗读结束时取消未完成的闪避曲线，0.18s 内平滑回到满音量 */
  function unduck() {
    try {
      if (!ctx || !bgmDuckGain) return;
      var now = ctx.currentTime;
      duckUntil = now;
      var cur = safeGainVal(bgmDuckGain.gain.value);
      bgmDuckGain.gain.cancelScheduledValues(now);
      bgmDuckGain.gain.setValueAtTime(cur, now);
      bgmDuckGain.gain.exponentialRampToValueAtTime(1.0, now + 0.18);
    } catch (e) { /* 忽略 */ }
  }

  /* ---------- 丰富的程序化音效库 ---------- */
  /* 五声音阶半音偏移（连击 1..10 逐级攀升，悦耳不刺耳） */
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

  var SFX_PLAY = {
    step: function (t) {
      var pitch = 470 + Math.random() * 110;
      playTone(sfxMaster, { t: t, freq: pitch, freqEnd: pitch * 0.62, dur: 0.038, vol: 0.036, atk: 0.002, type: 'triangle' });
      playNoise(sfxMaster, { t: t, dur: 0.025, vol: 0.018, freq: 950, Q: 1.4, filterType: 'bandpass' });
    },

    click: function (t) {
      playTone(sfxMaster, { t: t, freq: 760, freqEnd: 540, dur: 0.045, vol: 0.08, atk: 0.002, type: 'sine' });
      playTone(sfxMaster, { t: t, freq: 1480, dur: 0.02, vol: 0.035, atk: 0.001, type: 'triangle' });
    },

    gem: function (t) {
      playTone(sfxMaster, { t: t, freq: 880, dur: 0.11, vol: 0.13, atk: 0.003, type: 'sine' });
      playTone(sfxMaster, { t: t, freq: 1760, dur: 0.08, vol: 0.05, atk: 0.002, type: 'triangle' });
      playTone(sfxMaster, { t: t + 0.065, freq: 1318.5, dur: 0.2, vol: 0.14, atk: 0.003, type: 'sine' });
      playTone(sfxMaster, { t: t + 0.065, freq: 2637, dur: 0.14, vol: 0.055, atk: 0.002, type: 'sine' });
    },

    /* 支持 opts.combo (1..10) 五声音阶连击递增！ */
    ok: function (t, opts) {
      var rawCombo = (opts && typeof opts === 'object') ? Number(opts.combo) : 0;
      var combo = (isFinite(rawCombo) && rawCombo >= 1) ? Math.min(10, Math.floor(rawCombo)) : 0;
      if (combo <= 0) {
        /* 经典默认答对音效 */
        playTone(sfxMaster, { t: t, freq: 659.25, dur: 0.1, vol: 0.14, atk: 0.004, type: 'triangle' });
        playTone(sfxMaster, { t: t + 0.075, freq: 880, dur: 0.18, vol: 0.15, atk: 0.004, type: 'triangle' });
        playTone(sfxMaster, { t: t + 0.075, freq: 1318.5, dur: 0.14, vol: 0.06, atk: 0.004, type: 'sine' });
        return;
      }
      var idx = combo - 1;
      var m1 = 72 + PENTA[idx];
      var m2 = (idx < 9) ? (72 + PENTA[idx + 1]) : (72 + 24);
      var f1 = midiHz(m1), f2 = midiHz(m2);
      playTone(sfxMaster, { t: t, freq: f1, dur: 0.1, vol: 0.14, atk: 0.003, type: 'triangle' });
      playTone(sfxMaster, { t: t, freq: f1 * 2, dur: 0.06, vol: 0.04, atk: 0.002, type: 'sine' });
      playTone(sfxMaster, { t: t + 0.065, freq: f2, dur: 0.2, vol: 0.15, atk: 0.003, type: 'triangle' });
      playTone(sfxMaster, { t: t + 0.065, freq: f2, dur: 0.22, vol: 0.07, atk: 0.004, type: 'sine' });
      /* Fever 3+ 增加明亮高音闪烁 */
      if (combo >= 3) {
        playTone(sfxMaster, { t: t + 0.11, freq: midiHz(m2 + 7), dur: 0.18, vol: 0.065, atk: 0.003, type: 'sine' });
      }
      /* 高连击 6+ 叠加清脆晶亮尾音 */
      if (combo >= 6) {
        playTone(sfxMaster, { t: t + 0.145, freq: midiHz(m2 + 12), dur: 0.22, vol: 0.06, atk: 0.003, type: 'sine' });
      }
    },

    bad: function (t) {
      playTone(sfxMaster, { t: t, freq: 245, freqEnd: 205, dur: 0.16, vol: 0.085, atk: 0.006, type: 'sawtooth', filterFreq: 850, filterEnd: 380 });
      playTone(sfxMaster, { t: t + 0.12, freq: 185, freqEnd: 145, dur: 0.24, vol: 0.09, atk: 0.008, type: 'triangle', filterFreq: 680 });
    },

    hit: function (t) {
      playTone(sfxMaster, { t: t, freq: 210, freqEnd: 68, dur: 0.09, vol: 0.16, atk: 0.002, type: 'sine' });
      playNoise(sfxMaster, { t: t, dur: 0.055, vol: 0.09, freq: 1100, freqEnd: 420, Q: 1.0, filterType: 'bandpass' });
      playTone(sfxMaster, { t: t + 0.04, freq: 880, freqEnd: 1180, dur: 0.13, vol: 0.12, atk: 0.003, type: 'triangle' });
    },

    gate: function (t) {
      playTone(sfxMaster, { t: t, freq: 125, freqEnd: 175, dur: 0.26, vol: 0.09, atk: 0.015, type: 'sawtooth', filterFreq: 520, filterEnd: 920 });
      playNoise(sfxMaster, { t: t + 0.02, dur: 0.22, vol: 0.045, freq: 480, freqEnd: 820, Q: 2.5, filterType: 'bandpass' });
      playTone(sfxMaster, { t: t + 0.18, freq: 220, freqEnd: 294, dur: 0.24, vol: 0.085, atk: 0.01, type: 'triangle' });
      playTone(sfxMaster, { t: t + 0.26, freq: 587.3, dur: 0.18, vol: 0.09, atk: 0.005, type: 'sine' });
    },

    chest: function (t) {
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        var st = t + i * 0.075;
        var dur = i === 3 ? 0.34 : 0.13;
        playTone(sfxMaster, { t: st, freq: notes[i], dur: dur, vol: 0.13, atk: 0.004, type: 'triangle' });
        playTone(sfxMaster, { t: st, freq: notes[i] * 2, dur: dur * 0.7, vol: 0.045, atk: 0.003, type: 'sine' });
      }
    },

    hint: function (t) {
      playTone(sfxMaster, { t: t, freq: 987.77, dur: 0.12, vol: 0.11, atk: 0.004, type: 'sine' });
      playTone(sfxMaster, { t: t + 0.07, freq: 1318.5, dur: 0.2, vol: 0.11, atk: 0.004, type: 'sine' });
      playTone(sfxMaster, { t: t + 0.12, freq: 1975.5, dur: 0.18, vol: 0.05, atk: 0.003, type: 'sine' });
    },

    win: function (t) {
      var seq = [
        [523.25, 0.00, 0.13],
        [659.25, 0.11, 0.13],
        [783.99, 0.22, 0.13],
        [1046.5, 0.34, 0.44]
      ];
      for (var i = 0; i < seq.length; i++) {
        playTone(sfxMaster, { t: t + seq[i][1], freq: seq[i][0], dur: seq[i][2], vol: 0.15, atk: 0.005, type: 'triangle' });
        playTone(sfxMaster, { t: t + seq[i][1], freq: seq[i][0] * 0.5, dur: seq[i][2], vol: 0.07, atk: 0.008, type: 'sine' });
      }
      /* 结尾璀璨和弦与闪烁 */
      var chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (var j = 0; j < chord.length; j++) {
        playTone(sfxMaster, { t: t + 0.34 + j * 0.025, freq: chord[j], dur: 0.46, vol: 0.065, atk: 0.01, type: 'sine' });
      }
    },

    /* 暴击：重击震撼 + 胜利和弦 + 高频星辉闪烁 */
    crit: function (t) {
      playTone(sfxMaster, { t: t, freq: 190, freqEnd: 56, dur: 0.13, vol: 0.18, atk: 0.002, type: 'sine' });
      playNoise(sfxMaster, { t: t, dur: 0.06, vol: 0.08, freq: 1800, freqEnd: 600, Q: 1.0, filterType: 'bandpass' });
      var chord = [523.25, 659.25, 783.99, 987.77];
      for (var i = 0; i < chord.length; i++) {
        playTone(sfxMaster, { t: t + 0.02, freq: chord[i], dur: 0.28, vol: 0.105, atk: 0.004, type: 'triangle' });
      }
      var shimmer = [1046.5, 1318.5, 1567.98, 2093.0];
      for (var j = 0; j < shimmer.length; j++) {
        playTone(sfxMaster, { t: t + 0.055 + j * 0.032, freq: shimmer[j], dur: 0.22, vol: 0.07, atk: 0.003, type: 'sine' });
      }
    },

    /* 冲刺 / 疾步：轻快风声呼啸 */
    dash: function (t) {
      playNoise(sfxMaster, { t: t, dur: 0.22, vol: 0.13, freq: 340, freqMid: 1750, freqEnd: 460, Q: 1.6, atk: 0.018, filterType: 'bandpass' });
      playTone(sfxMaster, { t: t, freq: 290, freqEnd: 620, dur: 0.12, vol: 0.06, atk: 0.008, type: 'sine' });
    },

    /* 传送门：奇幻魔法竖琴琶音 */
    portal: function (t) {
      var notes = [62, 66, 69, 73, 76, 81, 86];
      for (var i = 0; i < notes.length; i++) {
        var f = midiHz(notes[i]);
        var st = t + i * 0.042;
        playTone(sfxMaster, { t: st, freq: f, dur: 0.34, vol: 0.095, atk: 0.006, type: 'sine' });
        playTone(sfxMaster, { t: st, freq: f, detune: 8, dur: 0.28, vol: 0.05, atk: 0.01, type: 'triangle' });
      }
    },

    /* 拾取道具：明亮星光四连跳音 */
    powerup: function (t) {
      var notes = [72, 76, 79, 84, 88];
      for (var i = 0; i < notes.length; i++) {
        var f = midiHz(notes[i]);
        var st = t + i * 0.048;
        playTone(sfxMaster, { t: st, freq: f, dur: i === 4 ? 0.28 : 0.12, vol: 0.12, atk: 0.003, type: 'triangle' });
        playTone(sfxMaster, { t: st, freq: f * 2, dur: 0.09, vol: 0.045, atk: 0.002, type: 'sine' });
      }
    },

    /* 护盾破碎：清脆玻璃晶体碎裂风铃 */
    shieldBreak: function (t) {
      playNoise(sfxMaster, { t: t, dur: 0.16, vol: 0.09, freq: 3600, freqEnd: 1400, Q: 1.2, filterType: 'highpass' });
      var shards = [2489, 2093, 1661, 1396, 1046];
      for (var i = 0; i < shards.length; i++) {
        var st = t + i * 0.028;
        playTone(sfxMaster, { t: st, freq: shards[i], freqEnd: shards[i] * 0.86, dur: 0.16, vol: 0.085, atk: 0.002, type: 'sine' });
        playTone(sfxMaster, { t: st, freq: shards[i] * 1.41, dur: 0.09, vol: 0.035, atk: 0.002, type: 'triangle' });
      }
    },

    /* 巡逻守卫发现 '!' 警报双鸣 */
    alert: function (t) {
      playTone(sfxMaster, { t: t, freq: 659.25, dur: 0.075, vol: 0.12, atk: 0.003, type: 'square', filterFreq: 2200 });
      playTone(sfxMaster, { t: t, freq: 659.25, dur: 0.075, vol: 0.08, atk: 0.003, type: 'triangle' });
      playTone(sfxMaster, { t: t + 0.09, freq: 987.77, freqEnd: 1046.5, dur: 0.14, vol: 0.13, atk: 0.003, type: 'square', filterFreq: 2600 });
      playTone(sfxMaster, { t: t + 0.09, freq: 987.77, dur: 0.15, vol: 0.08, atk: 0.003, type: 'triangle' });
    },

    /* Boss 二阶段变身：哥特管风琴/合成器戏剧重音 */
    bossPhase: function (t) {
      var chord = [146.83, 220.0, 277.18, 349.23, 440.0]; /* Dm(maj7) 紧张和弦 */
      for (var i = 0; i < chord.length; i++) {
        playTone(sfxMaster, { t: t, freq: chord[i], dur: 0.62, vol: 0.08, atk: 0.014, type: 'sawtooth', filterFreq: 1650, filterEnd: 620 });
        playTone(sfxMaster, { t: t, freq: chord[i] * 0.5, dur: 0.65, vol: 0.055, atk: 0.02, type: 'triangle' });
      }
      playTone(sfxMaster, { t: t + 0.24, freq: 587.33, freqEnd: 554.37, dur: 0.42, vol: 0.11, atk: 0.008, type: 'sawtooth', filterFreq: 2100, filterEnd: 900 });
      playTone(sfxMaster, { t: t, freq: 92, freqEnd: 46, dur: 0.3, vol: 0.16, atk: 0.005, type: 'sine' });
    },

    /* 战术声呐雷达 Ping（主音 + 回声尾韵） */
    ping: function (t) {
      playTone(sfxMaster, { t: t, freq: 1174.66, dur: 0.28, vol: 0.13, atk: 0.003, type: 'sine' });
      playTone(sfxMaster, { t: t, freq: 2349.32, dur: 0.12, vol: 0.04, atk: 0.002, type: 'sine' });
      playTone(sfxMaster, { t: t + 0.19, freq: 1174.66, dur: 0.34, vol: 0.055, atk: 0.005, type: 'sine' });
    },

    /* 勋章成就解锁：辉煌铜管 + 钟琴礼赞 */
    medal: function (t) {
      var fanfare = [
        [65, 0.00, 0.10],
        [69, 0.09, 0.10],
        [72, 0.18, 0.11],
        [77, 0.28, 0.12],
        [81, 0.38, 0.42]
      ];
      for (var i = 0; i < fanfare.length; i++) {
        var f = midiHz(fanfare[i][0]);
        var st = t + fanfare[i][1];
        playTone(sfxMaster, { t: st, freq: f, dur: fanfare[i][2], vol: 0.13, atk: 0.005, type: 'triangle' });
        playTone(sfxMaster, { t: st, freq: f * 2, dur: fanfare[i][2] * 0.75, vol: 0.055, atk: 0.003, type: 'sine' });
      }
      playTone(sfxMaster, { t: t + 0.38, freq: midiHz(69), dur: 0.45, vol: 0.08, atk: 0.01, type: 'sine' });
      playTone(sfxMaster, { t: t + 0.38, freq: midiHz(72), dur: 0.45, vol: 0.08, atk: 0.01, type: 'sine' });
    },

    /* 疾跑 / 探照冷却完成：轻柔双音提示 */
    ready: function (t) {
      playTone(sfxMaster, { t: t, freq: 784, dur: 0.08, vol: 0.07, atk: 0.004, type: 'sine' });
      playTone(sfxMaster, { t: t + 0.07, freq: 1174.66, dur: 0.16, vol: 0.085, atk: 0.003, type: 'sine' });
      playTone(sfxMaster, { t: t + 0.07, freq: 1760, dur: 0.12, vol: 0.03, atk: 0.003, type: 'triangle' });
    },

    /* 探照致盲：明亮上行闪烁 */
    dazzle: function (t) {
      var notes = [1318.5, 1568, 1975.5, 2349.3, 3135.96];
      for (var i = 0; i < notes.length; i++) {
        playTone(sfxMaster, { t: t + i * 0.026, freq: notes[i], dur: 0.14, vol: 0.055, atk: 0.002, type: 'sine' });
      }
      playTone(sfxMaster, { t: t, freq: 2093, dur: 0.22, vol: 0.04, atk: 0.004, type: 'triangle' });
      playNoise(sfxMaster, { t: t, dur: 0.08, vol: 0.03, freq: 4200, freqEnd: 1800, Q: 0.8, filterType: 'highpass' });
    }
  };

  function play(name, opts) {
    if (!sfxOn) return false;
    try {
      var c = ensureContext();
      if (!c || !sfxMaster) return false;
      unlocked = true;
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        var p = c.resume();
        if (p && typeof p.then === 'function') {
          p.then(function () { syncScheduler(); }, function () {});
        }
      } else {
        syncScheduler();
      }
      var fn = SFX_PLAY[name] || SFX_PLAY.click;
      fn(c.currentTime + 0.004, opts);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* 页面切到后台时暂停 BGM 调度，回前台无缝恢复 */
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      hiddenPaused = !!document.hidden;
      if (hiddenPaused) {
        stopScheduler();
        if (ctx && bgmMaster && musicOn) rampGain(bgmMaster.gain, 0.0001, 0.08);
      } else {
        if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          var resumed = ctx.resume();
          if (resumed && typeof resumed.then === 'function') resumed.then(syncScheduler, function () {});
        }
        if (ctx && bgmMaster && musicOn) rampGain(bgmMaster.gain, BGM_GAIN, 0.16);
        syncScheduler();
      }
    });
  }

  var Audio = {
    setMusicEnabled: setMusicEnabled,
    musicEnabled: musicEnabled,
    setSfxEnabled: setSfxEnabled,
    sfxEnabled: sfxEnabled,
    unlock: unlock,
    setMusicMode: setMusicMode,
    getMusicMode: getMusicMode,
    duck: duck,
    unduck: unduck,
    play: play
  };

  EG.Audio = Audio;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Audio;
  }
})(typeof window !== 'undefined' ? window : global);
