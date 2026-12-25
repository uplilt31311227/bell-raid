/* 手機頁：按住、揮動、放開。沒有感應器時改用手指畫。 */
(function () {
  'use strict';
  const A = window.Arms, $ = s => document.querySelector(s), id = location.hash.slice(1), root = $('#w');
  let w = A.LIST[0], armed = false, team = 0, linked = false, air = false, asked = false, denied = false, hear = false, pose = null, poseAt = 0, track = null, out = [], sendT = 0, pad = null, sent = false, over = false, lock = null;
  const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('show'), 2400); };
  const buzz = p => { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* 不支援就算了 */ } };
  const stopPage = (h, p) => { over = true; if (pad) pad.stop(); root.innerHTML = `<div class="w-mid"><h1>${h}</h1><p>${p}</p></div>`; };
  if (!/^[a-z0-9]{12}$/.test(id)) return stopPage('請掃大螢幕上的 QR 碼', '這一頁要從大螢幕連過來才能用。');
  const send = window.WandLink.phone(id, got);

  root.innerHTML = `<div class="w-mid"><h1>體感武器</h1><p>手機像握劍或拿遙控器一樣握緊，和旁邊的人隔一個手臂。<br>按住畫面、在空中畫出圖形，再放開。</p><button class="btn box main" id="go">拿起武器</button><p class="label" id="st">正在連上大螢幕…</p></div>`;
  $('#go').onclick = async () => {
    air = await sensor(); asked = true; wake(); if (!over) main();
  };
  /* 打開感應器。iPhone 要在點按的當下問權限 */
  async function sensor() {
    const E = window.DeviceOrientationEvent; let ok = !!E; denied = false;
    if (E && typeof E.requestPermission === 'function') { try { ok = await E.requestPermission() === 'granted'; } catch (e) { ok = false; } denied = !ok; }
    if (denied) toast(NO); if (!ok) return false;
    if (!hear) { hear = true; addEventListener('deviceorientation', e => { if (e.alpha == null || e.beta == null || e.gamma == null) return; pose = A.aims(e.alpha, e.beta, e.gamma); poseAt = performance.now(); if (track) move(); }); }
    setTimeout(() => { if (!pose && !over && air) { air = false; ui(); toast('這支手機讀不到感應器，請用手指畫'); } }, 1500); return true;
  }
  const NO = '沒有允許「動作與方向」，先用手指畫。要用揮的，請關掉這一頁，重新掃碼再選允許';
  const wake = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* 不支援就讓螢幕照常變暗 */ } };
  document.addEventListener('visibilitychange', () => { if (asked && document.visibilityState === 'visible') wake(); });
  document.addEventListener('contextmenu', e => e.preventDefault());

  function main() {
    root.innerHTML = `<header><b id="st"></b><button class="btn box small" id="how"></button></header><div class="w-arms">${A.LIST.map(x => `<button class="arm box" data-w="${x.id}" style="--rc:${x.col}">${A.icon(x)}<span>${x.name}</span></button>`).join('')}</div>
      <div class="w-pad box" id="hold"><canvas></canvas><p id="tip"></p><div id="res"></div></div>`;
    root.querySelectorAll('[data-w]').forEach(b => { b.onclick = () => { if (track) return; w = A.get(b.dataset.w); send({ t: 'pick', w: w.id }); ui(); }; });
    $('#how').onclick = async () => { if (track) return; air = !air && await sensor(); ui(); };
    const cv = $('canvas'), hold = $('#hold');
    pad = A.Pad(cv, { ok: () => !air && !sent, start: () => { $('#res').textContent = ''; send({ t: 'start' }); }, small: () => toast('畫大一點'), done: p => finish(p) });
    hold.addEventListener('pointerdown', e => {
      if (!air || track || sent || e.button) return; e.preventDefault(); if (!pose || performance.now() - poseAt > 1000) return toast('感應器還沒準備好，再按一次');
      try { hold.setPointerCapture(e.pointerId); } catch (x) { /* 沒關係 */ } track = A.tracker(pose); track.id = e.pointerId; out = [[0, 0]]; pad.begin(); pad.feed([[0, 0]]); $('#res').textContent = ''; hold.classList.add('held'); buzz(15); send({ t: 'start' });
    });
    const up = e => {
      if (!track || e.pointerId !== track.id) return; const pts = track.pts; track = null; hold.classList.remove('held'); if (e.type === 'pointercancel') { pad.clear(); send({ t: 'cancel' }); return toast('被系統打斷了，再揮一次'); }
      if (A.size(pts) < A.MIN) { pad.clear(); send({ t: 'cancel' }); return toast('動作太小，手臂揮大一點'); }
      finish(pts);
    };
    hold.addEventListener('pointerup', up); hold.addEventListener('pointercancel', up); ui();
  }
  function move() {
    const r = track.add(pose); if (r.reset) { pad.begin(); out = []; send({ t: 'start', again: 1 }); } r.p.forEach(p => out.push(p.map(v => +v.toFixed(4)))); pad.feed(r.p); const t = performance.now(); if (t - sendT > 45) { sendT = t; send({ t: 'pt', p: out }); out = []; }
  }
  /* 畫完：輪到這一隊就交給大螢幕算；平常當練習，自己看分數 */
  function finish(p) {
    p = A.clean(p.length > 1500 ? A.resample(p, 1000) : p); const flat = p.length > 400 ? A.resample(p, 400) : p;
    if (armed) { if (send({ t: 'end', p: flat.map(q => q.map(v => +v.toFixed(4))), w: w.id })) { sent = true; buzz([30, 30, 90]); ui(); return; } toast('和大螢幕斷線了，連上後再揮一次'); return pad.clear(); }
    send({ t: 'cancel' }); const s = A.similarity(p, w.id); show(`練習　${Math.round(s * 100)}%　${A.grade(s)}`); buzz(40);
  }
  const show = t => { const e = $('#res'); if (e) e.textContent = t; };
  function ui() {
    if (over || !$('#hold')) return; $('#st').textContent = !linked ? '正在連上大螢幕…' : armed ? `最後一擊！第 ${team} 隊出手` : '已連上，可以先練習'; document.body.classList.toggle('armed', armed && linked);
    root.querySelectorAll('[data-w]').forEach(b => b.classList.toggle('on', b.dataset.w === w.id)); $('#how').textContent = air ? '改用手指畫' : '改用揮的'; if (!track) pad.set(w);
    $('#tip').textContent = sent ? '看大螢幕' : air ? `按住這裡，揮出「${w.figure}」，再放開` : `用手指畫「${w.figure}」`;
  }
  function got(m) {
    if (over) return;
    if (m.t === 'on') linked = true;
    if (m.t === 'lost') { linked = false; sent = false; armed = false; }
    if (m.t === 'none' || m.t === 'far') { linked = false; const e = $('#st'); if (e) e.textContent = m.t === 'none' ? '找不到大螢幕。確認遊戲開著，或重新掃碼' : '連線不順，正在重試。可以改連學校 Wi-Fi'; return; }
    if (m.t === 'busy') return stopPage('已經有另一支手機連上了', '要換這支，請老師在大螢幕按「換一支手機」。');
    if (m.t === 'bye') return stopPage('已經中斷連線', '要再用這支手機，請重新掃碼。');
    if (m.t === 'state') { armed = !!m.armed; team = +m.team || 0; if (A.get(m.w)) w = A.get(m.w); sent = false; if (armed) { show(''); buzz([60, 60, 60]); } }
    if (m.t === 'result') { armed = false; sent = false; show(`${Math.round(m.sim * 100)}%　${A.grade(+m.sim || 0)}　傷害 ${+m.dmg || 0}`); buzz(m.sim > 0.75 ? [80, 40, 160] : 60); }
    if (!asked) { const e = $('#st'); if (e) e.textContent = linked ? '已連上大螢幕' : '正在連上大螢幕…'; } else ui();
  }
})();
