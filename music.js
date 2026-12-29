/* 配樂（曲檔在 bgm/）。切歌規則參考殺戮尖塔：
   塔曲從地圖一路播到魔王門口，打小怪不換曲；離開時只暫停，回來從原處接著播。
   休息淡入；菁英、魔王一進場就換。看題目時音量減半。
   勝負曲有自己的播放器，疊在戰鬥曲上進場。勝利曲和魔王曲同調（C）同速（160 拍），
   擊倒的那一下就啟動，等到魔王曲的下一拍才吹響，戰鬥曲同時退掉。 */
window.Tunes = (function () {
  'use strict';
  // [淡入秒數, 前一首淡出秒數, 循環]
  const LIST = { title: [1, 1, 1], tower: [2, 1, 1], rest: [1.8, 1.2, 1], elite: [.05, .25, 1], boss: [.05, .3, 1], win: [.01, .5, 0], lose: [.05, .3, 0] };
  const SILENT = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==';
  const base = new URL('bgm/', document.currentScript?.src || location.href).href;
  const track = () => ({ el: null, node: null, key: '', now: 0, to: 0, rate: 1 });
  const BEAT = { boss: 60 / 160 }, files = {}, url = k => files[k] || base + k + '.mp3';
  const main = track(), temp = track(), cue = track(), all = [main, temp, cue], warmed = {};
  let next = null, pending = 0, ac, dest, scene = 'off', vol = .5, half = 1, halfTo = 1, dipTo = 1, dipEnd = 0, dip = 1, timer = null, last = 0, onFail = () => {};
  const live = () => scene !== 'off';

  function open(t) {
    t.el = new Audio(); t.el.preload = 'auto';
    // 直接開檔案時瀏覽器不准接進音訊圖，改調元素音量；網頁版走音訊圖，iPhone 才調得動音量。
    if (/^http/.test(location.protocol)) { t.node = ac.createGain(); t.node.gain.value = 0; ac.createMediaElementSource(t.el).connect(t.node).connect(dest); }
    t.el.src = SILENT; t.el.play().catch(() => {}); // 手機要在點擊當下播過一次，之後才准自動換曲
  }
  function start(audio, out, fail) {
    if (ac) return; ac = audio; dest = out; onFail = fail; all.forEach(open);
    if (live()) { const s = scene; scene = 'off'; play(s); }
  }
  function level(t) {
    const v = Math.max(0, Math.min(1, t.now * half * dip * vol * 1.6));
    if (t.node) t.node.gain.setTargetAtTime(v, ac.currentTime, .02); else t.el.volume = v;
  }
  function tick() {
    const now = performance.now(), d = Math.min(.2, (now - last) / 1000); last = now; let moving = false;
    const goal = now < dipEnd ? dipTo : 1;
    half += (halfTo - half) * Math.min(1, d * 5); dip += (goal - dip) * Math.min(1, d * (goal < dip ? 25 : 4));
    if (Math.abs(halfTo - half) > .005 || Math.abs(1 - dip) > .005 || now < dipEnd) moving = true;
    for (const t of all) {
      if (t.now !== t.to) { t.now += Math.max(-d * t.rate, Math.min(d * t.rate, t.to - t.now)); moving = true; }
      level(t); if (!t.to && !t.now && t.key && !t.el.paused) t.el.pause();
    }
    if (!moving) { clearInterval(timer); timer = null; }
  }
  const wake = () => { if (ac && !timer) { last = performance.now(); timer = setInterval(tick, 40); } };
  const out = (t, sec) => { t.to = 0; t.rate = 1 / sec; };
  function run(t) {
    t.el.play().catch(e => {
      if (e.name === 'NotAllowedError') addEventListener('pointerdown', () => { if (t.to) t.el.play().catch(() => {}); }, { once: true });
      else if (e.name !== 'AbortError') { console.warn('music', t.key, e.name); if (t.to) onFail(t.key); }
    });
  }
  function play(name, then) {
    if (name === 'win') next = then || 'off'; // 擊倒時可能已經先吹響，之後才知道要接什麼
    if (name === scene) return; const from = scene; scene = name; clearTimeout(pending); if (!ac) return;
    const c = LIST[name], t = name === 'tower' ? main : name === 'win' || name === 'lose' ? cue : temp;
    if (!c) { all.forEach(x => out(x, .4)); return wake(); }
    if (t.key !== name) { t.el.src = url(name); t.key = name; t.now = 0; } else if (t !== main) t.el.currentTime = 0;
    const go = () => begin(name, c, t), q = BEAT[from], at = temp.el.currentTime;
    // 播放器起步約慢 45 毫秒，提早叫它；太近的那一拍來不及就等下一拍
    if (name === 'win' && q && temp.key === from && !temp.el.paused) { let d = q - at % q; if (d < .07) d += q; pending = setTimeout(go, d * 1000 - 60); } else go();
  }
  function begin(name, c, t) {
    for (const x of all) if (x !== t) out(x, c[1]);
    t.el.loop = !!c[2]; t.to = 1; t.rate = 1 / c[0];
    t.el.onended = c[2] ? null : () => { if (scene === name) play(name === 'win' ? next : 'off'); };
    if (vol > 0 && !document.hidden) run(t);
    if (name === 'tower') ['elite', 'boss', 'win'].forEach(warm);
    if ((name === 'elite' || name === 'boss') && cue.key !== 'win') { cue.key = 'win'; cue.now = cue.to = 0; cue.el.src = url('win'); } // 勝利曲先待命
    wake();
  }
  // 先抓好等一下要立刻換上的曲子
  function warm(k) { if (!warmed[k] && vol > 0) { const a = warmed[k] = new Audio(); a.preload = 'auto'; a.src = url(k); } }
  function setVol(v) {
    const was = vol; vol = v; if (!ac) return;
    for (const t of all) if (t.to && t.key) { if (!v) t.el.pause(); else if (!was || t.el.paused && !t.el.ended) run(t); }
    wake(); if (!timer) tick();
  }
  document.addEventListener('visibilitychange', () => {
    if (!ac) return; for (const t of all) if (t.key && t.to) { if (document.hidden) t.el.pause(); else if (vol > 0 && !t.el.ended) run(t); }
  });
  return { start, play, setVol, files,
    reload() { cue.key = ''; }, // 試聽頁換檔用
    fall(raid) { if (vol > 0 && (raid || scene === 'elite' || scene === 'boss')) play('win', next); },
    hush(on) { halfTo = on ? .5 : 1; wake(); },
    duck(to, sec) { dipTo = to; dipEnd = performance.now() + sec * 1000; wake(); },
    undock() { dipEnd = 0; wake(); },
    get scene() { return scene; }, get state() { return all.map(t => ({ key: t.key, on: !!t.el && !t.el.paused, now: t.now, at: t.el?.currentTime || 0, half, dip })); } };
})();
