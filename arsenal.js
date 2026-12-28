/* 最後一擊：選武器、接手機、畫圖形、打出特效。規則在 rules.js，圖形在 arms.js，連線在 wand-link.js。 */
window.Arsenal = (function () {
  'use strict';
  const A = window.Arms, R = window.Rules, W = window.WandLink.host, S = window.Sound;
  const { I, N, X, tip } = window.Icons, { $, ART, esc, cut, pt, toast, ask, digits, blow } = window.UI;

  /* ---------- 手機連線的說明列 ---------- */
  const LINK = { off: '', wait: '正在準備配對…', ready: '手機掃描，就能用揮的', on: '手機已連上', fail: '' };
  let qrFor = '';
  async function strip(e) {
    if (!e) return; if (!W.web()) { e.innerHTML = `<p ${tip('手機體感要用網頁版', '這裡可以用滑鼠、觸控筆或手指畫', 1)}>${X('phone')}${N('hand')}</p>`; return; }
    const s = W.state, code = s === 'ready' || s === 'wait' ? W.id : ''; e.classList.toggle('on', s === 'on');
    e.innerHTML = `<div class="qr"></div><p><b>${LINK[s] || ''}</b>${W.note ? `<br>${esc(W.note)}` : ''}<br><span class="label">${s === 'on' ? '點一下手機。停穩，圓圈變綠就揮；有光點就看這裡，依序碰亮。握緊手機，和旁邊隔一個手臂。' : '手機和電腦連同一個 Wi-Fi 最穩。沒有手機，直接在畫板上畫。'}</span></p>${s === 'on' ? '<button class="btn box small" data-v="renew">換一支手機</button>' : ''}`;
    if (code && window.crypto) { qrFor = code; try { const svg = await W.qr(), q = e.querySelector('.qr'); if (q && qrFor === W.id && W.state !== 'on') q.innerHTML = svg; } catch (x) { console.warn(x); } }
  }
  // 收招聲落下後再響得分聲。正式出手交給可跳過的時間軸，練習則維持配對視窗。
  function closing(id, s, done) {
    S.sfx('close', id);
    const score = () => S.sfx(s >= .75 ? 'level' : 'land');
    if (done) UI.timeline(1300, null, done, [[480, score]]);
    else setTimeout(score, 480);
  }
  /* 手機傳來的動作畫到畫板上，並說出現在該做什麼。學生揮的時候看的是大螢幕 */
  function feel(pad, cue, id) {
    let st = '', hit = 0; const say = (s, t) => { if (st === s) return; st = s; cue.textContent = t; cue.dataset.s = s; };
    return { idle: () => { st = ''; delete cue.dataset.s; }, on(x) {
      if (x.t === 'aim' && Array.isArray(x.p) && x.p.length === 2) { const p = x.p.map(v => Math.max(-1, Math.min(1, +v || 0))), go = x.s === 'ready'; if (go && st !== 'ready') S.sfx('ready', id()); pad.aim({ s: go ? 'ready' : 'calm', k: Math.max(0, Math.min(1, +x.k || 0)), p }); say(go ? 'ready' : 'calm', go ? '揮！' : '停穩…'); }
      const w = A.get(id()), todo = w.dots && x.a !== 0 ? '跟著光點' : '畫完就停住';
      if (x.t === 'start') { hit = 1; pad.begin(); say('draw', todo); if (!x.again) S.sfx('swing'); }
      if (x.t === 'pt') { pad.feed(A.clean(x.p)); const k = Math.max(0, Math.min(1, +x.c || 0)); pad.close(k); if (k > 0.15) say('shut', '收招…'); else say('draw', todo); const n = Math.min(99, +x.n || 0); if (n && w.dots) { pad.step(n); if (n > hit) S.sfx('tick'); hit = n; cue.textContent = `${n}／${w.dots.length}`; } }
      if (x.t === 'again') { pad.clear(); S.sfx('wrong'); say('again', '不算，停穩再揮'); }
    } };
  }
  /* 上課前先接好手機 */
  async function pair() {
    W.start(); const old = W.on; let pad = null, w = A.LIST[0]; W.say({ t: 'state', armed: false, w: w.id });
    await ask(`<div class="panel" style="--w:56em"><h2>體感手機</h2><div class="pair"><div class="f-pad"><div class="pad box"><canvas></canvas><div class="sc"></div></div><p class="cue" id="fc"></p></div><div class="lk" id="lk"></div></div><div class="row center" style="margin-top:1.2em"><button class="btn box main" data-v="">完成</button></div></div>`, {
      esc: true,
      ready: () => { const sc = $('#modal .sc'), cue = $('#fc'), rest = () => { f.idle(); cue.textContent = `${w.figure}`; }; pad = A.Pad($('#modal canvas')); const f = feel(pad, cue, () => w.id); pad.set(w); rest(); strip($('#lk'));
        W.on = m => {
          if (m.t === 'link') return strip($('#lk')); if (m.t === 'pick' && A.get(m.w)) { w = A.get(m.w); pad.set(w); sc.innerHTML = ''; return rest(); }
          if (m.t === 'aim' || m.t === 'start') sc.innerHTML = ''; f.on(m); if (m.t === 'cancel' || m.t === 'lost') { pad.clear(); rest(); }
          if (m.t === 'end') { const p = A.clean(m.p); if (p.length < 2) return; pad.finish(p, m.a); const s = A.score(p, w.id, m.a); sc.innerHTML = `<b>${Math.round(s * 100)}%</b><span>${A.grade(s)}</span>`; closing(w.id, s); rest(); }
        }; },
      on: v => { if (v === 'renew') { W.renew(); return false; } }
    });
    pad.stop(); W.on = old;
  }

  /* ---------- 選武器並出手。回傳 {w, s, pts} ---------- */
  let last = 'sword';
  async function choose(T, o) {
    W.start(); let w = A.get(last), pad = null, busy = false, out = null; const state = () => W.say({ t: 'state', armed: !busy, w: w.id, team: T ? T.id : 0 });
    await ask(`<div class="panel fin"><h2>最後一擊</h2><p class="lead"><span ${tip('最後一擊', '推一個人出手。選武器，畫出圖形，越像打得越重', 1)}>${T ? N('talk', T.id + ' 隊') : ''}　${N('skull')}${N('heart', o.hp)}</span>${o.aid ? `<span ${tip('助攻', '剛才答對的隊越多，武器打得越重', 1)}>${N('hand', '×' + +R.finBoost(o.aid).toFixed(2))}</span>` : ''}</p>
      <div class="f-cols"><div class="armory">${A.LIST.map(x => `<button class="arm box" data-v="${x.id}" style="--rc:${x.col}"><div class="art" style="${cut(ART['w_' + x.id])}"></div><h4>${x.name}</h4>${A.icon(x)}<p>${N('atk', Math.round(o.max * R.CFG.finHit * x.power * R.finBoost(o.aid)))}</p><p class="lv" aria-label="難度 ${x.level}">${'●'.repeat(x.level)}${'○'.repeat(6 - x.level)}</p><p class="best">${o.best[x.id] ? N('star', o.best[x.id] + '%') : ''}</p></button>`).join('')}</div>
      <div class="f-pad"><div class="pad box"><canvas></canvas><div class="sc"></div></div><p class="cue" id="fc"></p><div class="f-foot"><div class="lk" id="lk"></div><button class="btn box small" data-v="plain" ${tip('不畫', '直接用短劍，算七成五像')}>${I('skip')}不畫</button></div></div></div></div>`, {
      ready: (m, done) => {
        const ui = () => { m.querySelectorAll('.arm').forEach(b => { b.classList.toggle('on', b.dataset.v === w.id); b.setAttribute('aria-pressed', b.dataset.v === w.id); }); $('#fc').textContent = `${w.figure}`; };
        const end = (pts, s) => {
          if (busy) return; busy = true; W.now = { t: 'state', armed: false }; s = s == null ? A.similarity(pts, w.id) : s; out = { w, s, pts }; last = w.id;
          o.settle(out);
          W.send({ t: 'result', sim: s, dmg: out.raw });
          m.querySelector('.sc').innerHTML = `<b>${Math.round(s * 100)}%</b><span>${A.grade(s)}</span>`;
          m.querySelector('.fin').classList.add('done');
          closing(w.id, s, skipped => { out.skip = skipped; done('ok'); });
        };
        m.pick = id => { if (busy) return; w = A.get(id); pad.set(w); ui(); state(); };
        m.plain = () => { if (busy) return; w = A.get('sword'); end(w.shape, 0.75); };
        pad = A.Pad(m.querySelector('canvas'), { ok: () => !busy, start: () => S.sfx('swing'), small: () => toast('畫大一點'), done: p => end(p) }); const f = feel(pad, $('#fc'), () => w.id); pad.set(w); ui(); strip($('#lk')); state();
        W.on = x => {
          if (x.t === 'link') return strip($('#lk')); if (busy) return;
          if (x.t === 'pick' && A.get(x.w)) { S.sfx('tap'); w = A.get(x.w); pad.set(w); return ui(); }
          f.on(x); if (x.t === 'cancel' || x.t === 'lost') { pad.clear(); f.idle(); ui(); }
          if (x.t === 'end') { const p = A.clean(x.p); if (A.get(x.w) && x.w !== w.id) { w = A.get(x.w); pad.set(w); ui(); } if (p.length < 2) return pad.clear(); pad.finish(p, x.a); f.idle(); ui(); end(p, A.score(p, w.id, x.a)); }
        };
        digits(m, '.arm'); S.sfx('charge');
      },
      on: v => { const m = $('#modal'); if (v === 'ok') return; if (v === 'renew') W.renew(); else if (v === 'plain') m.plain(); else if (A.get(v)) m.pick(v); return false; }
    });
    pad.stop(); W.on = null; return out;
  }

  /* ---------- 特效 ---------- */
  const fit = pts => { const p = A.resample(pts, 60), x = p.map(q => q[0]), y = p.map(q => q[1]), cx = (Math.max(...x) + Math.min(...x)) / 2, cy = (Math.max(...y) + Math.min(...y)) / 2, k = 2 / (A.size(p) || 1); return p.map(q => [(q[0] - cx) * k, (q[1] - cy) * k]); };
  // at 的位置從 0（武器撞上）到 1（收招）。所有連擊都跟結算共用一條可取消的時間軸。
  const FXS = {
    sword({ x, y, w, k, c, at, hit, flash }) {
      for (let i = 0; i < 4; i++) at(i / 4, () => {
        S.sfx('hit', .5);
        pt.slash(x + (Math.random() - .5) * w * .3, y + (Math.random() - .5) * w * .3, w * .8, -.8 + i * 1.5, c);
        hit(.5, 5);
      });
      at(1, () => {
        S.sfx('hit', 1.2 + k);
        for (const d of [-9, 0, 9]) pt.slash(x + d, y + d, w * 1.7, -.785, d ? '#93c9e0' : '#fffdf4');
        flash('#ffffff', .22 * k); hit(1, 12 + 10 * k);
        pt.burst(x, y, 70 + 80 * k, { v: 700, kind: 'star', r: 3, cols: ['#fffdf4', '#93c9e0'] });
        for (const s of [-1, 1]) pt.burst(x + s * w * .48, y - s * w * .48, 12, { v: 500, r: 4, cols: [c, '#93c9e0'] });
      });
    },
    axe({ x, y, w, k, c, at, hit }) {
      for (const s of [-1, 1]) at(s < 0 ? 0 : .5, () => {
        S.sfx('hit', 2);
        pt.slash(x + s * w * .12, y, w * 1.35, -s * 1.15, c);
        pt.slash(x + s * w * .12 + 12, y, w * 1.2, -s * 1.15, '#fffdf4');
        hit(.9, 16 + 8 * k);
      });
      const g = y + w * .42;
      for (let i = 0; i < 3; i++) at(1, () => pt.ring(x, g, w * (.5 + .35 * i), i % 2 ? '#fffdf4' : c), i * 90);
      at(1, () => {
        S.sfx('thunder'); hit(1, 24);
        pt.burst(x, g, 90 + 90 * k, { v: 520, up: 520, g: 1300, r: 7, life: 1.3, cols: ['#8b867b', '#d8d4c8', c] });
        for (const s of [-1, 1]) pt.burst(x + s * w * .48, g, 18, { kind: 'shard', v: 610, up: 240, r: 10, cols: [c, '#d8d4c8'] });
      });
    },
    ring({ x, y, w, k, c, at, hit }) {
      at(0, () => {
        for (let i = 0; i < 5; i++) pt.arc(x, y, w * (.2 + .11 * i), {
          vr: (i % 2 ? -1 : 1) * (13 - i), span: 4.4, col: i % 2 ? '#fffdf4' : c, life: 1.45, wide: 11 - i });
      });
      for (let i = 0; i < 7; i++) at(i / 8, () => {
        const a = i * .9; S.sfx('blade', i);
        pt.burst(x + Math.cos(a) * w * .3, y + Math.sin(a) * w * .3, 16 + 14 * k,
          { v: 420, g: 0, life: .65, kind: 'star', r: 3, cols: [c, '#ffffff'] });
        hit(.6, 5);
      });
      at(1, () => {
        S.sfx('hit', 1.6); hit(1, 16);
        for (let i = 0; i < 3; i++) pt.ring(x, y, w * (.5 + .3 * i), c);
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          pt.burst(x + Math.cos(a) * w * .6, y + Math.sin(a) * w * .6, 6, { kind: 'star', v: 370, r: 5, cols: [c, '#fffdf4'] });
        }
      });
    },
    hammer({ x, y, w, k, c, at, hit, flash }) {
      at(0, () => S.sfx('charge'));
      for (let i = 0; i < 6; i++) at(i / 8, () => {
        const tx = x + (Math.random() - .5) * w * .7, ty = y + (Math.random() - .3) * w * .4;
        pt.bolt(x + (Math.random() - .5) * w * 1.6, -20, tx, ty, i % 2 ? '#93c9e0' : c, .4);
        pt.burst(tx, ty, 12, { v: 440, g: 80, cols: [c, '#93c9e0'] }); hit(.35, 4);
      });
      at(1, () => {
        S.sfx('thunder'); flash('#fff6d6', .4 * (.5 + k / 2)); hit(1, 26);
        for (let i = 0; i < 4; i++) pt.bolt(x + (i - 1.5) * w * .16, -20, x, y + w * .3, i % 2 ? '#fffdf4' : c, .6, 1.8);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          const tx = x + Math.cos(a) * w * .75, ty = y + Math.sin(a) * w * .6;
          pt.bolt(x, y, tx, ty, c, .5);
          pt.burst(tx, ty, 10, { kind: 'star', v: 480, r: 5, cols: [c, '#fffdf4'] });
        }
        pt.burst(x, y, 90 + 90 * k, { v: 900, g: 300, kind: 'star', r: 4, cols: [c, '#fffdf4', '#93c9e0'] });
      });
    },
    twin({ x, y, w, k, c, at, hit }) {
      at(0, () => S.sfx('wind'));
      for (let i = 0; i < 12; i++) at(i / 12, () => {
        const s = i % 2 ? 1 : -1, col = i % 3 ? c : '#fffdf4';
        pt.arc(x, y + w * (.42 - i * .075), w * (.12 + i * .036),
          { vr: 11 + i * .5, span: 3.6, flat: .32, col, life: 1.65, wide: 8 });
        pt.slash(x + s * w * .15, y + (Math.random() - .5) * w * .4, w * .75, s * (.3 + Math.random() * .5), col);
        if (i % 2) S.sfx('blade', i / 2);
        pt.burst(x + s * w * .35, y, 14 + 10 * k, { v: 380, g: -260, life: .9, cols: [c, '#e9f6df'] });
        hit(.55, 4);
      });
      at(1, () => {
        S.sfx('hit', 2); hit(1, 20);
        for (const a of [.55, -.55]) pt.slash(x, y, w * 1.7, a, '#fffdf4');
        pt.burst(x, y, 56, { v: 760, kind: 'star', r: 4, cols: [c, '#fffdf4'] });
        for (const s of [-1, 1]) pt.burst(x + s * w * .6, y, 36, { v: 550, g: -400, r: 5, cols: [c, '#e9f6df'] });
      });
    },
    brush({ x, y, w, k, c, own, at, hit, flash }) {
      const p = own.map(([i, j]) => [i * w * .5, j * w * .5]);
      at(0, () => {
        S.sfx('wind');
        pt.path(p, { x, y, col: '#161613', life: 2.2, wide: 32, grow: .5 });
        pt.path(p, { x, y, col: c, life: 2.2, wide: 16, grow: .5 });
      });
      for (let i = 0; i < 10; i++) at(i / 12, () => {
        const q = p[Math.floor(i / 9 * (p.length - 1))];
        S.sfx(i % 3 ? 'chalk' : 'card');
        pt.burst(x + q[0], y + q[1], 20, { v: 260, g: 500, r: 6, life: 1.1, cols: ['#1f3b32', '#3a3f40', '#f7f7f2'] });
        hit(.4, 4);
      });
      at(10 / 12, () => S.sfx('reveal', 'legend'));
      at(1, () => {
        S.sfx('thunder'); flash('#ffe9a6', .38 * (.5 + k / 2)); hit(1, 28);
        const star = [];
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + i * Math.PI * .8, dx = Math.cos(a) * w, dy = Math.sin(a) * w;
          star.push([dx * .69, dy * .69]);
          pt.burst(x + dx * .69, y + dy * .69, 20, { v: 580, g: 0, r: 6, kind: 'star', cols: [c, '#f2c94c'] });
          pt.ring(x + dx * .5, y + dy * .5, w * .24, c);
          pt.burst(x + dx * .5, y + dy * .5, 26 + 26 * k,
            { v: 460, g: 60, life: 1.5, kind: 'star', r: 5, cols: [c, '#fffdf4', '#f2c94c'] });
        }
        pt.path([...star, star[0]], { x, y, col: '#f2c94c', life: 1.1, wide: 9, grow: .09 });
        pt.ring(x, y, w, '#fffdf4');
      });
    }
  };

  function show(h, shot) {
    const own = fit(h.pts), c = h.w.col, k = Math.max(0, Math.min(1, (h.s - .3) / .6));
    const span = 600 + (h.w.level - 1) * 160, flight = 540;
    const parts = shot.parts;
    parts[0].label = '底數';
    parts[1].label = h.w.name;
    // 沒有助攻也保留這一拍。各步沿用 finParts 未取整的累計值。
    if (parts.length === 3) parts.splice(2, 0, { k: 'hand', label: '助攻', op: '×', n: 1, value: parts[1].value });
    parts.at(-1).label = Math.round(h.s * 100) + '% 換算';
    shot.finale = {
      beats: [180, flight, flight + span / 2, flight + span], land: flight + span + 240, color: c,
      schedule({ cue, ...fx }) {
        cue(0, () => {
          const r = innerHeight * .2;
          S.sfx('swing');
          pt.path(own.map(([i, j]) => [i * r, j * r]), { x: innerWidth / 2, y: innerHeight * .72,
            tx: fx.x, ty: fx.y, col: c, life: .62, wide: 12, grow: .3 });
        });
        const at = (beat, run, delay = 0) => cue(flight + beat * span + delay, run);
        FXS[h.w.id]({ ...fx, own, k, c, at });
      }
    };
    const done = blow(shot);
    if (h.skip) UI.skip();
    return done;
  }
  setTimeout(W.warm, 1200); // 等首頁畫完再暖身
  return { choose, show, pair };
})();
