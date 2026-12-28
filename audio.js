/* 配樂與音效：全部即時合成，沒有外部音檔。 */
(function () {
  'use strict';
  let ac, master, out, musicBus, sfxBus, reverb, timer = null, step = 0, nextT = 0, mode = 'off', heat = 0, motif = [];
  const vol = { music: 0.5, sfx: 0.8 };
  const cache = {};
  const SCALE = [0, 3, 5, 7, 10]; // 小調五聲
  const note = (deg, root) => (root || 110) * Math.pow(2, (SCALE[((deg % 5) + 5) % 5] + 12 * Math.floor(deg / 5)) / 12);

  // 首頁閒置時先建好音訊圖。點擊才交給 music / sfx，避免提前排音。
  let prepared;
  function prepare() {
    if (ac || prepared) return;
    prepared = build();
  }
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    ac = prepared || build();
    if (prepared) {
      prepared = null;
      musicBus.gain.value = vol.music; sfxBus.gain.value = vol.sfx;
      if (ac.state === 'suspended') ac.resume();
    }
  }
  function build() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ac = new C();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 10; comp.attack.value = .002;
    master = ac.createGain(); master.gain.value = 0.75;
    // 壓縮器來不及反應的瞬間峰值也留 6% 餘裕，正常音量區維持線性。
    const ceiling = ac.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.max(-.94, Math.min(.94, i / 1024 - 1)));
    master.connect(comp).connect(ceiling).connect(ac.destination); out = ceiling;
    musicBus = ac.createGain(); musicBus.gain.value = vol.music; musicBus.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
    const len = ac.sampleRate * 2.2, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    reverb = ac.createConvolver(); reverb.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = 0.32; reverb.connect(wet).connect(master);
    musicBus.connect(reverb); sfxBus.connect(reverb);
    const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    cache.noise = nb;
    return ac;
  }

  /* 撥弦（Karplus–Strong），每個音高算一次就存起來。 */
  function pluckBuf(f) {
    const k = f.toFixed(1);
    if (cache[k]) return cache[k];
    const sr = ac.sampleRate, n = Math.round(sr / f), len = Math.floor(sr * 1.8), b = ac.createBuffer(1, len, sr), d = b.getChannelData(0);
    const line = new Float32Array(n); let p = 0;
    for (let i = 0; i < n; i++) line[i] = Math.random() * 2 - 1;
    for (let i = 0; i < len; i++) { const q = (p + 1) % n; d[i] = line[p]; line[p] = 0.4975 * (line[p] + line[q]); p = q; }
    return (cache[k] = b);
  }
  function play(buf, t, v, bus, o) {
    o = o || {};
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = buf; s.playbackRate.value = o.rate || 1; g.gain.setValueAtTime(v, t);
    if (o.dur) g.gain.exponentialRampToValueAtTime(0.0008, t + o.dur);
    let n = s;
    if (o.filter) { const f = ac.createBiquadFilter(); f.type = o.filter; f.frequency.setValueAtTime(o.f0, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur); f.Q.value = o.q || 1; n.connect(f); n = f; }
    n.connect(g); g.connect(bus);
    s.start(t, o.off || 0); s.stop(t + (o.dur || 1.8) + 0.05);
  }
  function tone(type, f0, f1, t, dur, v, bus) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.02);
  }
  const noise = (t, dur, v, filter, f0, f1, q, bus) => play(cache.noise, t, v, bus || sfxBus, { dur, filter, f0, f1, q, off: Math.random() });
  const pluck = (f, t, v, bus) => play(pluckBuf(f), t, v, bus || sfxBus);
  const drum = (t, v, bus, f) => { tone('sine', f || 130, 42, t, 0.45, v, bus); noise(t, 0.06, v * 0.5, 'lowpass', 900, 200, 1, bus); };

  function newMotif() { let d = 5 + Math.floor(Math.random() * 3); motif = Array.from({ length: 16 }, (_, i) => { if (i % 2 && Math.random() < 0.55) return null; if (i && Math.random() < 0.25) return null; d += Math.floor(Math.random() * 5) - 2; d = Math.max(3, Math.min(12, d)); return d; }); }
  function tick() {
    if (!ac) return;
    // 分頁被放到背景再回來時，從現在接著播，不要補播一大串
    if (nextT < ac.currentTime - 0.2) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.15) {
      const s = step % 16, bar = Math.floor(step / 16), bpm = mode === 'battle' ? 88 + heat * 26 : 66, st = 60 / bpm / 4;
      if (s === 0 && bar % 4 === 0) newMotif();
      const root = [110, 110, 87.31, 98][Math.floor(bar / 2) % 4];
      if (s === 0) { tone('triangle', root / 2, root / 2, nextT, st * 15, 0.16, musicBus); tone('sine', root * 1.5, root * 1.5, nextT, st * 15, 0.035, musicBus); }
      if (motif[s] != null && (mode === 'battle' || s % 4 === 0 || Math.random() < 0.3)) pluck(note(motif[s]), nextT + Math.random() * 0.012, 0.15 + (s % 4 ? 0 : 0.07), musicBus);
      if (mode === 'battle') {
        if (s === 0 || s === 6 || (s === 10 && heat > 0.3)) drum(nextT, 0.4 + heat * 0.15, musicBus);
        if (s % 4 === 2 && heat > 0.25) noise(nextT, 0.04, 0.05 + heat * 0.05, 'highpass', 6000, 6000, 1, musicBus);
        if (heat > 0.6 && s % 2 === 0) pluck(root * (s % 4 ? 1 : 2) / 2, nextT, 0.16, musicBus);
        if (heat > 0.6 && (s === 13 || s === 15)) drum(nextT, 0.25, musicBus, 210);
      }
      nextT += st; step++;
    }
  }
  function music(m, h) {
    if (h != null) heat = Math.max(0, Math.min(1, h));
    if (!ac || m === mode) return;
    mode = m; clearInterval(timer); timer = null;
    if (m !== 'off') { step = 0; nextT = ac.currentTime + 0.1; timer = setInterval(tick, 40); }
  }

  /* 體感武器的提示音。六把音色不同，規則相同：ready「可以揮」往上揚，close「收招」往下落，最後一聲悶響 */
  const run = (f, t, gap, fs) => fs.forEach((x, i) => f(x, t + i * gap, i));
  const thud = (t, v) => { drum(t, v * 0.35, sfxBus, 170); noise(t, 0.09, v * 0.35, 'bandpass', 700, 300, 1.5); }; // 低音少一點，手機和電視喇叭才聽得到前面的音
  const twang = (f, t) => play(pluckBuf(f), t, 0.4, sfxBus, { dur: 0.22 });
  let cue = null; const LOUD = { sword: 1.6, axe: 1.9, ring: 1, hammer: 2, twin: 1.7, brush: 1.5 }; // 六把聽起來一樣大聲
  const arm = (t, id, k) => { id = ARM[id] ? id : 'sword'; const g = ac.createGain(); g.gain.value = LOUD[id]; g.connect(sfxBus); cue = g; ARM[id][k](t); };
  const ARM = {
    sword: { ready: t => { noise(t, 0.34, 0.5, 'bandpass', 1500, 7500, 3); run((f, x) => tone('triangle', f, f * 1.02, x, 0.4, 0.39, cue), t, 0.08, [880, 1320, 1976]); },
      close: t => { noise(t, 0.24, 0.5, 'bandpass', 6500, 900, 3); run((f, x) => tone('triangle', f, f * 0.97, x, 0.2, 0.34, cue), t, 0.08, [1568, 1046, 698]); thud(t + 0.22, 0.6); } },
    axe: { ready: t => { drum(t, 0.7, sfxBus, 150); run((f, x) => tone('sawtooth', f, f * 1.06, x, 0.26, 0.3, cue), t, 0.1, [392, 587, 880]); },
      close: t => { run((f, x) => tone('sawtooth', f, f * 0.9, x, 0.2, 0.3, cue), t, 0.09, [880, 587, 349]); noise(t + 0.2, 0.3, 0.4, 'lowpass', 1200, 120, 1); thud(t + 0.2, 1); } },
    ring: { ready: t => run((f, x) => { tone('sine', f, f, x, 0.5, 0.39, cue); tone('sine', f * 2.76, f * 2.76, x, 0.2, 0.09, cue); }, t, 0.06, [784, 988, 1175, 1568]),
      close: t => { run((f, x) => { tone('sine', f, f, x, 0.3, 0.39, cue); tone('sine', f * 2.76, f * 2.76, x, 0.12, 0.07, cue); }, t, 0.06, [1568, 1175, 880, 587]); thud(t + 0.24, 0.55); } },
    hammer: { ready: t => { run((f, x) => { tone('square', f, f * 1.5, x, 0.09, 0.21, cue); noise(x, 0.04, 0.12, 'highpass', 2500, 6000, 1); }, t, 0.06, [330, 440, 587, 784]); tone('square', 1175, 1240, t + 0.24, 0.26, 0.18, cue); },
      close: t => { noise(t, 0.09, 0.2, 'highpass', 2200, 5000, 1); run((f, x) => tone('square', f, f * 0.7, x, 0.1, 0.21, cue), t, 0.07, [880, 554, 330]); noise(t + 0.18, 0.55, 0.5, 'lowpass', 900, 80, 1); thud(t + 0.18, 0.9); } },
    twin: { ready: t => run((f, x, i) => { tone('triangle', f, f * 1.12, x, i ? 0.34 : 0.16, 0.39, cue); noise(x, 0.12, 0.35, 'bandpass', 2000, 6500, 2); }, t, 0.13, [1175, 1760]),
      close: t => { run((f, x) => { tone('triangle', f, f * 0.85, x, 0.2, 0.39, cue); noise(x, 0.1, 0.35, 'bandpass', 5000, 1200, 2); }, t, 0.11, [1480, 830]); thud(t + 0.23, 0.6); } },
    brush: { ready: t => run((f, x) => { twang(f, x); tone('triangle', f, f, x, 0.3, 0.36, cue); }, t, 0.07, [440, 523, 659, 880]),
      close: t => { run((f, x) => { twang(f, x); tone('triangle', f, f, x, 0.16, 0.4, cue); }, t, 0.07, [880, 587, 392, 262]); noise(t + 0.1, 0.16, 0.3, 'bandpass', 3400, 1500, 3); thud(t + 0.27, 0.6); } }
  };
  // 戰鬥短句。每列依序是波形、音距時間、尾音長度、音列、滑音比、噪音掃頻。
  const combat = {
    strike: ['triangle', .038, .19, [390, 215], .24, [1150, 270]],
    pierce: ['sawtooth', .035, .14, [815, 1730], 2.1, [1900, 6900]],
    relay: ['triangle', .067, .11, [320, 425, 570], .52, [750, 3400]],
    rescue: ['square', .079, .16, [392, 784], .75],
    debut: ['triangle', .043, .26, [659, 830, 988, 1318], 1.03],
    chain: ['square', .052, .09, [987, 494, 1480, 740], .96, [5800, 3200]],
    steady: ['triangle', .12, .29, [246, 185], .6, [540, 170]],
    chorus: ['sine', .072, .38, [440, 660, 880, 660], 1.015],
    dawn: ['sawtooth', .048, .32, [262, 523, 1046, 2093], 1.35, [480, 4500]],
    cutout: ['triangle', .086, .1, [1976, 1175], .55, [6400, 2100]],
    red: ['sine', .07, .18, [1175, 1568, 2349], 1.14, [900, 4900]],
    lunge: ['triangle', .045, .22, [162, 280], 2.6, [260, 2400]],
    wound: ['sawtooth', .037, .24, [305, 193], .3, [3600, 380]],
    pulse: ['sine', .205, .26, [202, 166], .48],
    fallen: ['triangle', .09, .42, [330, 233, 165, 82], .55, [1800, 130]],
    ward: ['sine', .057, .27, [587, 880, 1175], 1.08],
    deflect: ['triangle', .023, .35, [1397, 2160, 3430], 1.04, [5400, 8000]],
    shatter: ['square', .029, .14, [1661, 932, 740, 311], .68, [8300, 950]],
    dissolve: ['sine', .045, .23, [1245, 988, 831], .65, [3300, 480]],
    plate: ['sawtooth', .085, .3, [311, 208, 155], .92],
    clang: ['triangle', .019, .24, [554, 1270, 2670], .94, [2450, 4600]],
    fracture: ['sawtooth', .033, .16, [2200, 1319, 831, 523], .4, [5500, 450]],
    rally: ['square', .066, .17, [330, 415, 494, 660], 1.01],
    draw: ['triangle', .09, .12, [740, 1110], 1.26, [660, 2900]],
    refill: ['sine', .076, .18, [370, 554, 740], 1.6],
    insight: ['sine', .057, .29, [988, 1480, 1976], 1],
    mend: ['sine', .078, .32, [392, 494, 587, 784], 1.02],
    relic: ['triangle', .053, .17, [1568, 1865, 3136], 1],
    enrage: ['sawtooth', .079, .28, [587, 415, 294, 147], .81],
    slow: ['square', .104, .16, [698, 466, 349], .84, [2700, 700]],
    weaken: ['triangle', .061, .22, [1046, 622, 523, 311], .68],
    drain: ['sine', .091, .33, [830, 698, 587, 415], .73, [1700, 330]]
  };
  let recent = -1, voices = 0, variation = 0;
  function battleSound(name, t, strength = 0) {
    const [type, gap, dur, notes, slide, sweep] = combat[name];
    // 同時觸發小物、出牌、護盾時，後到的聲音稍微錯開並讓出音量。
    if (t - recent > .09) voices = 0;
    recent = t;
    const rank = Math.min(6, voices++), bus = ac.createGain();
    bus.gain.value = 1 / (1 + rank * .47);
    bus.connect(sfxBus);
    t += .014 * rank;
    const pitch = 1 + (++variation % 5 - 2) * .012 + Math.min(4, strength) * .014;
    const v = { sine: .21, triangle: .2, square: .082, sawtooth: .112 }[type];
    run((f, at) => {
      f *= pitch;
      tone(type, f, f * slide, at, dur, v, bus);
      if (name === 'pulse' || name === 'wound' || name === 'strike') drum(at, .24, bus, f * .55);
      if (type === 'sine') tone('sine', f * 2.02, f * slide * 2.02, at, dur * .6, .055, bus);
    }, t, gap, notes);
    if (sweep) noise(t, dur * .78, .24, 'bandpass', ...sweep, 1.3, bus);
  }

  const FX = {
    step(t, { degree = 0, tier = 0, heavy = false } = {}) {
      const f = note(degree, 165);
      tone('triangle', f, f, t, .15, .13, sfxBus);
      if (heavy) tone('sine', f / 2, f / 2, t, .2, .12, sfxBus);
      if (tier >= 2) tone('sine', f * 1.5, f * 1.5, t + .015, .24, .06, sfxBus);
    },
    impact(t, level = 0) {
      noise(t, .065, .1, 'bandpass', 2000, 500, 1);
      if (level >= 1) drum(t, .14, sfxBus, 185);
      if (level >= 2) tone('triangle', 320, 65, t, .25, .16, sfxBus);
      if (level >= 3) pluck(note(9), t + .04, .12);
      if (level >= 4) { drum(t + .07, .23, sfxBus, 108); pluck(note(12), t + .1, .1); }
    },
    ready: (t, id) => arm(t, id, 'ready'),
    close: (t, id) => arm(t, id, 'close'),
    tap: t => { noise(t, 0.035, 0.6, 'bandpass', 2600, 1800, 3); },
    chalk: t => { for (let i = 0; i < 3; i++) noise(t + i * 0.07, 0.06, 0.16, 'bandpass', 3200 + Math.random() * 1500, 2400, 5); },
    card: t => { noise(t, 0.12, 0.3, 'bandpass', 900, 4200, 1.4); },
    tick: t => { tone('square', 1150, 900, t, 0.03, 0.16, sfxBus); },
    land: t => { drum(t, 0.7, sfxBus, 170); pluck(note(10), t, 0.4); },
    clock: t => { tone('sine', 880, 880, t, 0.06, 0.12, sfxBus); },
    right: t => { [5, 7, 9, 10].forEach((d, i) => pluck(note(d, 220), t + i * 0.075, 0.4)); },
    wrong: t => { tone('triangle', 196, 180, t, 0.3, 0.2, sfxBus); tone('triangle', 147, 130, t + 0.16, 0.5, 0.2, sfxBus); },
    hit: (t, p) => { p = p || 1; noise(t, 0.09, 0.5, 'bandpass', 700, 5200, 0.8); drum(t + 0.07, 0.6 + 0.2 * p, sfxBus, 150 + 40 * p); noise(t + 0.07, 0.35, 0.3 * p, 'lowpass', 2600, 160, 1); if (p > 1.4) { noise(t + 0.1, 0.9, 0.3, 'lowpass', 1400, 90, 1); pluck(note(0), t + 0.08, 0.6); } },
    shell: t => { [520, 790, 1240].forEach(f => tone('triangle', f, f * 0.98, t, 0.4, 0.09, sfxBus)); },
    guard: t => { [330, 495, 660].forEach((f, i) => tone('sine', f, f, t + i * 0.05, 0.7, 0.13, sfxBus)); },
    swing: t => { noise(t, 0.4, 0.34, 'bandpass', 400, 3800, 1.6); },
    blade: (t, i) => { const f = 1300 + 130 * ((i || 0) % 7); tone('triangle', f, f * 1.03, t, 0.22, 0.09, sfxBus); noise(t, 0.07, 0.3, 'highpass', 3500, 7000, 1); },
    wind: t => { noise(t, 1.3, 0.5, 'bandpass', 260, 1900, 2.2); noise(t + 0.15, 1.1, 0.2, 'bandpass', 1500, 500, 3); },
    thunder: t => { noise(t, 0.12, 0.8, 'highpass', 1800, 5000, 1); noise(t + 0.03, 1.6, 0.8, 'lowpass', 1100, 60, 1); drum(t + 0.02, 1, sfxBus, 110); drum(t + 0.2, 0.5, sfxBus, 75); },
    roar: t => { const o = [58, 61, 87]; o.forEach(f => tone('sawtooth', f * 1.5, f * 0.8, t, 1.1, 0.09, sfxBus)); noise(t, 1.1, 0.35, 'bandpass', 520, 130, 1.2); },
    heal: t => { [4, 3, 2, 1].forEach((d, i) => tone('sine', note(d, 220), note(d, 220), t + i * 0.09, 0.3, 0.1, sfxBus)); },
    bell: t => { [523, 1046 * 1.19, 523 * 2.76].forEach((f, i) => tone('sine', f, f, t, 2.2 - i * 0.5, 0.16 / (i + 1), sfxBus)); },
    charge: t => { tone('sawtooth', 90, 520, t, 1.1, 0.05, sfxBus); noise(t, 1.1, 0.2, 'bandpass', 300, 5000, 2); },
    reveal: (t, r) => { const n = r === 'legend' ? 9 : r === 'rare' ? 6 : 3; for (let i = 0; i < n; i++) pluck(note(5 + i, 220), t + i * 0.06, 0.38); if (r === 'legend') { drum(t, 0.9, sfxBus); FX.bell(t + 0.5); noise(t, 1.4, 0.18, 'highpass', 3000, 9000, 1); } },
    level: t => { [5, 8, 10, 12].forEach((d, i) => tone('triangle', note(d, 220), note(d, 220), t + i * 0.09, 0.35, 0.14, sfxBus)); },
    win: t => { [[5, 0], [7, .16], [8, .32], [10, .5], [10, .9], [12, 1.05], [15, 1.3]].forEach(([d, x]) => { pluck(note(d, 220), t + x, 0.5); pluck(note(d - 5, 220), t + x, 0.35); }); [0, .5, .9, 1.3].forEach(x => drum(t + x, 0.8, sfxBus)); },
    retreat: t => { [9, 8, 6, 5].forEach((d, i) => pluck(note(d, 164), t + i * 0.28, 0.45)); }
  };
  for (const name of Object.keys(combat)) FX[name] = (t, strength) => battleSound(name, t, strength);
  function sfx(name, arg) { if (!ac || !FX[name] || vol.sfx <= 0) return; try { FX[name](ac.currentTime + 0.005, arg); } catch (e) { console.warn('sfx', name, e); } }
  function setVol(k, v) { vol[k] = v; if (ac) (k === 'music' ? musicBus : sfxBus).gain.setTargetAtTime(v, ac.currentTime, 0.05); }
  /* 魔王登場的配音（CUTIN_SOUND，實錄素材混成一條）。已經混好，繞過壓縮器；播放時配樂讓開。回傳停止函式。 */
  const clips = {};
  function load(key) {
    const src = window.CUTIN_SOUND && CUTIN_SOUND[key], c = ac || prepared; if (!src || !c) return Promise.resolve();
    return clips[key] ||= (async () => { const b = atob(src.split(',')[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return c.decodeAudioData(u.buffer); })().catch(e => { delete clips[key]; console.warn('clip', key, e); });
  }
  function clip(key, { from = 0, gain = 1 } = {}) {
    let src, g, dead = false; const t0 = ac && ac.currentTime;
    if (ac && vol.sfx > 0) load(key).then(buf => {
      if (!buf || dead) return; const t = ac.currentTime, late = t - t0;
      src = ac.createBufferSource(); g = ac.createGain(); src.buffer = buf; g.gain.value = vol.sfx * gain; src.connect(g).connect(out);
      src.start(t, from + late); const end = t + buf.duration - from - late;
      musicBus.gain.setTargetAtTime(vol.music * .2, t, .05); musicBus.gain.setTargetAtTime(vol.music, end - .7, .3);
    });
    return () => { if (dead) return; dead = true; if (!src) return; const t = ac.currentTime; g.gain.setTargetAtTime(0, t, .05); src.stop(t + .4); musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(vol.music, t, .15); };
  }
  window.Sound = { prepare, load, clip, init, sfx, music, setVol, vol, names: Object.keys(FX), combat: Object.keys(combat) };
})();
