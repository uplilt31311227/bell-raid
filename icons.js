/* 圖示、提示框、牌面效果。畫面上只放圖示和數字，完整說明在提示框：滑過去、長按，或點不是按鈕的圖示。 */
(function () {
  'use strict';
  /* 24×24。前面加 * 的整塊塗滿，其餘是線條 */
  const P = {
    atk: 'M20 4 8.5 15.5M20 4l-1.2 5L11 17M20 4l-5 1.2L7 13M5 12.5 11.5 19M8 16l-4 4',
    shield: '*M12 2.5 20 5.5v5.7c0 5-3.4 8.7-8 10.3-4.6-1.6-8-5.3-8-10.3V5.5z',
    page: 'M6 3h8.5L19 7.5V21H6zM14 3v5h5M9 12.5h7M9 16.5h7',
    eat: 'M3 11V8c0-3 4-4.5 9-4.5S21 5 21 8v3l-3-3-3 3-3-3-3 3-3-3zM3 14v2c0 3 4 4.5 9 4.5s9-1.5 9-4.5v-2l-3 3-3-3-3 3-3-3-3 3z',
    time: 'M6 3h12M6 21h12M7.5 3c0 5 3.5 6 4.5 9 1-3 4.5-4 4.5-9M7.5 21c0-5 3.5-6 4.5-9 1 3 4.5 4 4.5 9M10 19h4',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5.5l3.5 2',
    fog: 'M3 7.5c3-3 6 3 9 0s6 3 9 0M3 12.5c3-3 6 3 9 0s6 3 9 0M3 17.5c3-3 6 3 9 0s6 3 9 0',
    shell: 'M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9zM12 2.5l1 7-5 3.5M13 9.5l4.5 3.5M8 13l1 5',
    drain: 'M12 2.5c4.3 5 6.5 8.3 6.5 11.5a6.5 6.5 0 0 1-13 0c0-3.2 2.2-6.5 6.5-11.5zM12 11v6M9 14h6',
    heart: '*M12 21S3 15 3 8.7A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 1.7C21 15 12 21 12 21z',
    ink: '*M11 5.5c4-1.5 5 1 7.5 2.5s1 4 0 6-1 5-4.5 4.5-5 1.5-7.5-1-4-3-2.5-6 3-4.5 7-6zM20 3.5a1 1 0 1 0 .1 0M3.5 19.5a1 1 0 1 0 .1 0M20.5 18.5a1.3 1.3 0 1 0 .1 0',
    bolt: '*M13.5 2 4.5 13.5H11L9.5 22l10-12.5H13z',
    hand: 'M7.5 13V6a1.5 1.5 0 0 1 3 0v5M10.5 10.5V4a1.5 1.5 0 0 1 3 0v6.5M13.5 10.5V5a1.5 1.5 0 0 1 3 0v6M16.5 11V8a1.5 1.5 0 0 1 3 0v6.5c0 4.5-2.5 7-6 7s-5-1.5-7-4.5l-2.5-4c-.8-1.5 1-2.5 2-1.5l1.5 2',
    dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
    all: 'M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6M6.5 20v-2.5a5.5 5.5 0 0 1 11 0V20M5 7a2.2 2.2 0 0 0 0 4.4M19 7a2.2 2.2 0 0 1 0 4.4M2 19v-1.5c0-1.5.8-2.8 2-3.5M22 19v-1.5c0-1.5-.8-2.8-2-3.5',
    flag: 'M5.5 21.5V3.5h13l-3.5 4.5 3.5 4.5h-13',
    undo: 'M9 4.5 4 9.5l5 5M4 9.5h10.5a5 5 0 0 1 0 10H10',
    menu: 'M4 6.5h16M4 12h16M4 17.5h16',
    ticket: 'M3 6.5h18v3.7a2 2 0 0 0 0 3.6v3.7H3v-3.7a2 2 0 0 0 0-3.6zM14.5 7v2M14.5 11v2M14.5 15v2',
    lock: 'M5.5 11h13v9.5h-13zM8 11V8a4 4 0 0 1 8 0v3M12 14.5v2.5',
    eye: 'M2.5 12C6 6.5 18 6.5 21.5 12 18 17.5 6 17.5 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
    swap: 'M4 8.5h15l-4-4M20 15.5H5l4 4',
    skip: 'M5 5l8.5 7L5 19zM18 5v14',
    ok: 'M4.5 12.5 10 18 20 6.5', no: 'M6 6l12 12M18 6 6 18', prev: 'M14 5l-7 7 7 7',
    talk: 'M4 4.5h16v11.5h-8.5L7 20.5V16H4zM8 10.2h.01M12 10.2h.01M16 10.2h.01',
    fist: 'M6 10.5h12.5V16c0 3-2 5-5 5H11c-3 0-5-2-5-5zM6 10.5V8a1.5 1.5 0 0 1 3 0v2.5M9 10.5V6.5a1.6 1.6 0 0 1 3.2 0v4M12.2 10.5V6.5a1.6 1.6 0 0 1 3.2 0v4M15.4 10.5V8a1.5 1.5 0 0 1 3.1 0v2.5M10 15h4.5',
    chain: 'M10 14a4.2 4.2 0 0 0 6 .3l3-3a4.2 4.2 0 0 0-6-6l-1.5 1.5M14 10a4.2 4.2 0 0 0-6-.3l-3 3a4.2 4.2 0 0 0 6 6l1.5-1.5',
    card: 'M7 3h11v16H7zM7 6 3.5 7l3 14L15 19M10.5 11 12.5 8l2 3-2 3z',
    book: 'M12 6.5C9 4 5 4 2.5 5v14c2.5-1 6.5-1 9.5 1.5 3-2.5 7-2.5 9.5-1.5V5C19 4 15 4 12 6.5zM12 6.5v14',
    home: 'M3.5 11.5 12 4l8.5 7.5M6 10v10.5h12V10M10 20.5v-6h4v6',
    gear: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M12 2.5V6M12 18v3.5M2.5 12H6M18 12h3.5M5.3 5.3l2.5 2.5M16.2 16.2l2.5 2.5M18.7 5.3l-2.5 2.5M7.8 16.2l-2.5 2.5',
    seat: 'M7 3v11h10V3M7 8h10M5.5 14h13M7 14v7M17 14v7',
    phone: 'M7.5 2.5h9v19h-9zM11 18.5h2M3.5 8v8M20.5 8v8',
    lamp: 'M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3M9 20h6M12 9v4',
    star: '*M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.3-6.7L2.5 9.5l6.6-.8z',
    up: 'M12 20V5M5.5 11 12 4.5l6.5 6.5',
    skull: 'M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v3.5h9V17c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8M8.7 10.5a1.3 1.3 0 1 0 .1 0M15.2 10.5a1.3 1.3 0 1 0 .1 0M10.5 20.5V18M13.5 20.5V18',
    fire: 'M12 2.5c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2 1.7 2C10 8 10 5.5 12 2.5zM5 21.5h14',
    q: 'M8 8.5a4 4 0 1 1 5.5 3.7c-1 .5-1.5 1.2-1.5 2.8M12 19h.01',
    burst: 'M12 2l2.3 5.7L20 5.5 17.3 11 22.5 13l-5.5 2 1.5 5.5-5-2.7L12 22.5l-1.7-4.7-5 2.7L7 15l-5.5-2 5.2-2L4 5.5l5.7 2.2z',
    draw: 'M4 5h9v13H4zM16 8l4 1-2.5 11L10 18.5'
  };
  const I = (k, c) => { const p = P[k], f = p[0] === '*'; return `<svg class="ic ic-${k}${f ? ' solid' : ''}${c ? ' ' + c : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${f ? p.slice(1) : p}"/></svg>`; };
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  /* 掛提示。label：畫面上沒有字的元素，讓報讀軟體唸得出來 */
  const tip = (t, x, label) => `data-tip="${esc(t)}${x ? '|' + esc(x) : ''}" ${label ? `aria-label="${esc(t)}${x ? '：' + esc(x) : ''}"` : `aria-description="${esc(x || t)}"`}`;
  /* 一組「圖示＋數字」 */
  const N = (k, t, c) => `<span class="n${c ? ' ' + c : ''}">${I(k)}${t == null ? '' : `<b>${esc(t)}</b>`}</span>`;
  /* 打叉的圖示：沒有作用 */
  const X = k => `<span class="n x">${I(k)}</span>`;

  /* ---------- 牌面效果 ---------- */
  /* 課堂版：牌自己的倍率 */
  const row = (...a) => `<span class="fr">${a.join('')}</span>`;
  const CLASS = {
    strike: () => row(N('atk', '×1')), pierce: () => row(N('atk', '×1.1'), X('shell')),
    relay: () => row(N('prev'), N('ok'), N('atk', '×1.4')), rescue: () => row(N('prev'), N('no'), N('atk', '×1.6')),
    debut: () => row(N('flag', '1'), N('atk', '×1.4')), insight: () => row(N('atk', '×1'), N('eye')),
    chain: () => row(N('chain', '2+'), N('atk', '×1.4')), steady: () => row(N('atk', '×1.2')) + row(N('no'), N('atk', '×0.6', 'lo')),
    chorus: () => row(N('all'), N('atk', '+12%')), dawn: () => row(N('atk', '×2')),
    guard: w => row(w ? N('shield', 1) : '', N('skip')), cheer: w => row(w ? N('shield', 1) : '', N('skip')) + row(N('all'), N('bolt', '+2')),
    proxy: () => row(N('swap'), N('atk', '×1.5'), N('eye'))
  };
  /* 上場時直接寫會打出多少。cond：這張牌的條件，成立就變綠 */
  const COND = { pierce: () => X('shell'), relay: () => N('prev') + N('ok'), rescue: () => N('prev') + N('no'), debut: () => N('flag', '1'), insight: () => N('eye'), chain: () => N('chain', '2+') + '<b>×1.4</b>', steady: () => N('no') + N('atk', '×0.6', 'lo'), chorus: () => N('all', '+12%'), proxy: () => N('swap') + N('eye') };
  const live = (id, n, on) => row(N('atk', n, 'big' + (on ? ' on' : ''))) + (COND[id] ? `<span class="fr sub${on ? ' on' : ''}">${COND[id]()}</span>` : '');
  /* 書塔版：實際數字 */
  const TOWER = {
    strike: n => row(N('atk', n)), guard: n => row(N('shield', n)), proxy: n => row(N('skull'), N('atk', `−${n}%`, 'lo')), pierce: n => row(N('atk', n), X('shell')),
    relay: n => row(N('atk', n)) + row(N('prev'), N('atk', '+4')), rescue: n => row(N('atk', n)) + row(N('no'), N('atk', '×2')), debut: n => row(N('atk', n)) + row(N('flag', '1'), N('atk', '+4')),
    insight: n => row(N('draw', n), N('eye')), chain: n => row(N('atk', n)) + row(N('ok'), N('atk', '+3')), cheer: n => row(N('up'), N('atk', '+' + n)),
    steady: n => row(N('atk', n), N('shield', n)), chorus: n => row(N('atk', n)) + row(N('card'), N('atk', '+2')), dawn: n => row(N('atk', n))
  };
  const MISSION = { card: () => row(N('ticket', '+1')), charge: () => row(N('all'), N('bolt', '+2')), volley: () => row(N('hand'), N('atk')), strike: () => row(N('skull'), N('heart', '−5%')), ink: () => row(N('skull'), N('heart', '+4%')), mist: () => row(N('clock', '×0.6'), N('time', 3)), crust: () => row(N('shell'), N('atk', '×0.6', 'lo')) };
  const INTENT = { fog: () => N('clock', '×0.6') + N('time', 3), shell: () => N('shell') + N('atk', '×0.6', 'lo'), drain: () => N('skull') + N('heart', '+6%'), ink: () => N('ink') + N('card', '+1') };

  /* ---------- 提示框 ---------- */
  let box = null, on = null, wait = 0, hold = 0, eat = false, gone = 0;
  function show(e) {
    if (!e.isConnected) return; if (!box) { box = document.createElement('div'); box.id = 'tipbox'; box.setAttribute('role', 'tooltip'); document.body.append(box); }
    const [t, x] = e.dataset.tip.split('|'); box.innerHTML = `<b>${esc(t)}</b>${x ? `<span>${esc(x)}</span>` : ''}`; on = e; box.classList.add('show');
    const r = e.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, up = r.top - h - 10;
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; box.style.top = Math.max(8, up > 8 ? up : Math.min(innerHeight - h - 8, r.bottom + 10)) + 'px';
    clearInterval(gone); gone = setInterval(() => { if (!on || !on.isConnected) hide(); }, 250);
  }
  function hide() { over = null; clearTimeout(wait); clearInterval(gone); on = null; if (box) box.classList.remove('show'); }
  const at = e => e.target.closest && e.target.closest('[data-tip]');
  let mx = 0, my = 0, over = null;
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.clientX === mx && e.clientY === my) return; mx = e.clientX; my = e.clientY; const t = at(e); if (t === over) return; hide(); over = t; if (t) wait = setTimeout(show, 260, t); });
  addEventListener('pointerdown', e => {
    const t = at(e); hide(); over = t; eat = false; clearTimeout(hold); if (!t || e.pointerType === 'mouse') return;
    if (!t.closest('button,[role=button],[data-v]')) return show(t);
    hold = setTimeout(() => { eat = true; show(t); }, 450); // 長按看說明，放開不算按下
  });
  addEventListener('pointerup', () => { clearTimeout(hold); setTimeout(() => { eat = false; }, 60); }, true); // 只吃這一次放開帶來的 click
  addEventListener('pointercancel', () => { clearTimeout(hold); eat = false; }, true);
  addEventListener('scroll', () => { clearTimeout(hold); hide(); }, true);
  addEventListener('click', e => { if (!eat) return; eat = false; e.stopPropagation(); e.preventDefault(); }, true);
  addEventListener('contextmenu', e => { if (at(e)) e.preventDefault(); });
  addEventListener('focusin', e => { const t = at(e); if (t && t.matches(':focus-visible')) show(t); });
  addEventListener('focusout', hide); addEventListener('keydown', hide);

  window.Icons = { I, N, X, tip, row, live, CLASS, TOWER, MISSION, INTENT, names: Object.keys(P) };
})();
