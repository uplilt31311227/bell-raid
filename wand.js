/* 手機頁：點一下，拿穩後揮，畫完自動判定（A.catcher）。沒有感應器時改用手指畫。 */
(function () {
  'use strict';
  const A = window.Arms, $ = s => document.querySelector(s), id = location.hash.slice(1), root = $('#w');
  let w = A.LIST[0], armed = false, hits = 0, team = 0, linked = false, air = false, asked = false, denied = false, hear = false, pose = null, poseAt = 0, track = null, out = [], sendT = 0, pad = null, sent = false, over = false, lock = null;
  const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('show'), 2400); };
  const buzz = p => { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* 不支援就算了 */ } };
  /* iPhone 不會震動，手機也出聲。聲音要在點按的當下打開；大螢幕才是主角，手機小聲一點 */
  const S = window.Sound, wakeSound = () => { S.init(); S.setVol('sfx', 0.6); };
  const stopPage = (h, p) => { over = true; track = null; if (pad) pad.stop(); root.innerHTML = `<div class="w-mid"><h1>${h}</h1><p>${p}</p></div>`; };
  if (!/^[a-z0-9]{12}$/.test(id)) return stopPage('請掃大螢幕上的 QR 碼', '這一頁要從大螢幕連過來才能用。');
  const send = window.WandLink.phone(id, got);

  root.innerHTML = `<div class="w-mid"><h1>體感武器</h1><p>手機像握劍或拿遙控器一樣握緊，和旁邊的人隔一個手臂。<br>點一下畫面就放手。停穩，圓圈變綠就揮；畫完停住，自動定格。<br>有光點的武器：看大螢幕，依序碰亮。</p><button class="btn box main" id="go">拿起武器</button><p class="label" id="st">正在連上大螢幕…</p></div>`;
  $('#go').onclick = async () => {
    wakeSound(); air = await sensor(); asked = true; wake(); if (!over) main();
  };
  /* 打開感應器。iPhone 要在點按的當下問權限 */
  async function sensor() {
    const E = window.DeviceOrientationEvent; let ok = !!E; denied = false;
    if (E && typeof E.requestPermission === 'function') { try { ok = await E.requestPermission() === 'granted'; } catch (e) { ok = false; } denied = !ok; }
    if (denied) toast(NO); if (!ok) return false;
    if (!hear) { hear = true; addEventListener('deviceorientation', e => { if (e.alpha == null || e.beta == null || e.gamma == null) return; pose = A.aims(e.alpha, e.beta, e.gamma); poseAt = performance.now(); if (track) move(); }); }
    setTimeout(() => { if (!pose && !over && air) { air = false; ui(); toast('這支手機讀不到感應器，請用手指畫'); } }, 1500); return true;
  }
  /* 手機拿得很穩時，有些瀏覽器不再回報角度，就用最後一次的角度繼續判斷 */
  setInterval(() => { if (track && pose && performance.now() - poseAt > 60) move(); }, 40);
  const NO = '沒有允許「動作與方向」，先用手指畫。要用揮的，請關掉這一頁，重新掃碼再選允許';
  const wake = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* 不支援就讓螢幕照常變暗 */ } };
  document.addEventListener('visibilitychange', () => { if (asked && document.visibilityState === 'visible') wake(); });
  document.addEventListener('contextmenu', e => e.preventDefault());

  function main() {
    root.innerHTML = `<header><b id="st"></b><button class="btn box small" id="how"></button></header><div class="w-arms">${A.LIST.map(x => `<button class="arm box" data-w="${x.id}" style="--rc:${x.col}">${A.icon(x)}<span>${x.name}</span></button>`).join('')}</div>
      <div class="w-pad box" id="hold"><canvas></canvas><p id="tip"></p><div id="res"></div></div>`;
    root.querySelectorAll('[data-w]').forEach(b => { b.onclick = () => { if (sent) return; const on = !!track; stop(); w = A.get(b.dataset.w); if (on) track = A.catcher(w.id); send({ t: 'pick', w: w.id }); ui(); }; });
    $('#how').onclick = async () => { stop(); air = !air && await sensor(); ui(); };
    const cv = $('canvas'), hold = $('#hold');
    pad = A.Pad(cv, { ok: () => !air && !sent, start: () => { $('#res').textContent = ''; send({ t: 'start', a: 0 }); }, small: () => toast('畫大一點'), done: p => finish(p, 0) });
    /* 點一下就好：拿穩、起揮、畫完都自己偵測。再點一次取消 */
    hold.addEventListener('click', () => {
      if (!air || sent) return; if (track) { stop(); return ui(); } if (!pose) return toast('感應器還沒準備好，再點一次');
      wakeSound(); pad.clear(); show(''); track = A.catcher(w.id); ui();
    });
    ui();
  }
  /* 停止偵測。畫到一半就通知大螢幕把線擦掉 */
  function stop() { if (!track) return; track = null; out = []; if (pad) pad.clear(); send({ t: 'cancel' }); }
  function move() {
    const t = performance.now(), r = track.add(pose, t); if (!r) return;
    if (r.e === 'aim') { pad.aim(r); if (t - sendT > 45) { sendT = t; send({ t: 'aim', s: r.s, k: +r.k.toFixed(2), p: r.p.map(v => +v.toFixed(3)) }); } return; }
    if (r.e === 'ready') { pad.aim({ s: 'ready', k: 1, p: [0, 0] }); send({ t: 'aim', s: 'ready', k: 1, p: [0, 0] }); buzz(90); S.sfx('ready', w.id); return ui(); }
    if (r.e === 'out') { stop(); toast('等太久了，再點一下開始'); return ui(); }
    if (r.e === 'again') { pad.clear(); out = []; send({ t: 'again' }); buzz([30, 40, 30]); S.sfx('wrong'); toast(w.dots ? '沒跟上光點，再來一次' : r.small ? '動作太小，手臂揮大一點' : `還不像「${w.figure}」，不算。停穩，圓圈變綠再揮`); return ui(); }
    if (r.e === 'done') { track = null; out = []; S.sfx('close', w.id); pad.finish(r.pts); finish(r.pts, 1); return ui(); }
    const more = (r.n || 0) > (r.e === 'start' || r.reset ? 1 : hits); if (r.n) hits = r.n;
    if (r.e === 'start' || r.reset) { pad.begin(); out = []; send({ t: 'start', a: 1, again: r.e === 'start' ? 0 : 1 }); if (r.e === 'start') ui(); }
    r.p.forEach(p => out.push(p.map(v => +v.toFixed(4)))); pad.feed(r.p); pad.close(r.close || 0); if (r.n) pad.step(r.n); if (more) { buzz(25); S.sfx('tick'); } if (more || t - sendT > 45) { sendT = t; send({ t: 'pt', p: out, c: +(r.close || 0).toFixed(2), n: r.n || 0 }); out = []; }
  }
  /* 畫完：輪到這一隊就交給大螢幕算；平常當練習，自己看分數 */
  function finish(p, a) {
    p = A.clean(p.length > 1500 ? A.resample(p, 1000) : p); const flat = A.clean((p.length > 400 ? A.resample(p, 400) : p).map(q => q.map(v => +v.toFixed(4)))); // 兩邊用同一條線算分
    if (armed) { if (send({ t: 'end', a, p: flat.map(q => q.map(v => +v.toFixed(4))), w: w.id })) { sent = true; buzz([30, 30, 90]); ui(); return; } toast('和大螢幕斷線了，連上後再點一下'); return pad.clear(); }
    send({ t: 'end', a, p: flat.map(q => q.map(v => +v.toFixed(4))), w: w.id }); const s = A.score(flat, w.id, a); show(`練習　${Math.round(s * 100)}%　${A.grade(s)}`); buzz(40);
  }
  const show = t => { const e = $('#res'); if (e) e.textContent = t; };
  function ui() {
    if (over || !$('#hold')) return; $('#st').textContent = !linked ? '正在連上大螢幕…' : armed ? `最後一擊！第 ${team} 隊出手` : '已連上，可以先練習'; document.body.classList.toggle('armed', armed && linked);
    const k = track ? track.state : ''; $('#hold').classList.toggle('held', !!k); $('#hold').classList.toggle('now', k === 'ready');
    root.querySelectorAll('[data-w]').forEach(b => b.classList.toggle('on', b.dataset.w === w.id)); $('#how').textContent = air ? '改用手指畫' : '改用揮的'; if (k !== 'draw' && !(pad.points.length && !k)) pad.set(w);
    $('#tip').textContent = sent ? '看大螢幕' : air ? (k === 'calm' ? '停穩…' : k === 'ready' ? (w.dots ? '揮！看大螢幕，跟著光點走' : `揮！畫「${w.figure}」`) : k ? (w.dots ? '依序碰亮光點，可以慢慢來' : '畫完就停住') : `點一下，準備揮「${w.figure}」`) : `用手指畫「${w.figure}」`;
  }
  function got(m) {
    if (over) return;
    if (m.t === 'on') linked = true;
    if (m.t === 'lost') { stop(); linked = false; sent = false; armed = false; }
    if (m.t === 'none' || m.t === 'far') { linked = false; const e = $('#st'); if (e) e.textContent = m.t === 'none' ? '找不到大螢幕。確認遊戲開著，或重新掃碼' : '連線不順，正在重試。可以改連學校 Wi-Fi'; return; }
    if (m.t === 'busy') return stopPage('已經有另一支手機連上了', '要換這支，請老師在大螢幕按「換一支手機」。');
    if (m.t === 'bye') return stopPage('已經中斷連線', '要再用這支手機，請重新掃碼。');
    if (m.t === 'state') { if (armed !== !!m.armed) stop(); if (track && A.get(m.w) && m.w !== w.id) { stop(); } armed = !!m.armed; team = +m.team || 0; if (A.get(m.w)) w = A.get(m.w); sent = false; if (armed) { show(''); buzz([60, 60, 60]); } }
    if (m.t === 'result') { armed = false; sent = false; show(`${Math.round(m.sim * 100)}%　${A.grade(+m.sim || 0)}　傷害 ${+m.dmg || 0}`); buzz(m.sim > 0.75 ? [80, 40, 160] : 60); }
    if (!asked) { const e = $('#st'); if (e) e.textContent = linked ? '已連上大螢幕' : '正在連上大螢幕…'; } else ui();
  }
})();
