/* 圖示、提示框、牌面效果。畫面上只放圖示和數字，完整說明在提示框：滑過去、長按，或點不是按鈕的圖示。 */
(function () {
  'use strict';
  /* 24×24。前面加 * 的整塊塗滿，其餘是線條 */
  const P = {
    rank: 'M12 2 21 7v10l-9 5-9-5V7zM7 12l5-4 5 4M7 16l5-4 5 4',
    bell: 'M10 5V3h4v2M4 18c4-5 0-13 8-13s4 8 8 13H4M10 21h4M7 14h10',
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
    bead: 'M12 3a9 9 0 1 0 .01 0M7 12a5 5 0 0 1 5-5',
    reflect: 'M3 10h12l-5-5m5 5-5 5M5 19h10a6 6 0 0 0 6-6V6',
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
  addEventListener('click', e => {
    const t = at(e);
    if (t?.matches('.status,.buff,#p-st [data-tip]')) show(t);
  });

  const bell = open => `<span class="bell ${open ? 'free' : ''}" aria-hidden="true">${I('bell')}${open ? '' : '<i>封</i>'}</span>`;
  /* 知識遺物：32×32 彩色小圖，不看字也認得出是什麼。鍵和 tower.js 的 RELICS 相同。 */
  const THINGS = {
    stone: '<rect x="3" y="7" width="26" height="20" rx="4" fill="#56616b"/><rect x="6" y="10" width="20" height="14" rx="3" fill="#8b98a3"/><ellipse cx="13" cy="17" rx="5.5" ry="4.8" fill="#14191d"/><path d="M10 15.5q2-2 4-1.5" stroke="#9fc4dd" stroke-width="1.3"/><path d="M19 20 26 4l4 2-7 15.5z" fill="#20262b" stroke="#e8c258" stroke-width="1"/>',
    weight: '<path d="M6 2h20v28H6z" fill="#f5eedb"/><path d="M10 5v7M14 5v5M18 5v7M22 5v4M10 23v4M14 23v5M18 23v3M22 23v5" stroke="#4a4f52" stroke-width="1.8"/><path d="M1 15h30v7H1z" fill="#a8742a"/><path d="M1 13h30v6H1z" fill="#e0ad4c"/><path d="M2 14.300h28" stroke="#fff0b8" stroke-width="1.200"/><path d="M12.500 13c0-4 7-4 7 0z" fill="#f0c763"/>',
    red: '<path d="M27.5 2.5 30 5 16.5 19 13 15.5z" fill="#c08a4a"/><path d="M27.5 2.5 13 15.5l1.6 1.6L28.7 3.7z" fill="#e5b878"/><path d="M13 15.5 16.5 19l-2 2-3.500-3.500z" fill="#f0d48a"/><path d="M11 17.500 14.500 21C13 25 8 26 4 28.500 6 24 7 19 11 17.500z" fill="#e2402f"/><path d="M4 28.500q6 2 12 .5" stroke="#e2402f" stroke-width="2.200"/>',
    cover: '<path d="M8 3h18v24H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" fill="#3f7f86"/><path d="M8 24h18v5H8a2.500 2.500 0 0 1 0-5z" fill="#f2ead6"/><path d="M8 26.500h17" stroke="#b7ab8e" stroke-width="1"/><path d="M8 3v21" stroke="#275459" stroke-width="2"/><path d="M26 3v6l-6-6zM26 24v-6l-6 6z" fill="#e6bd57"/><rect x="12" y="8" width="8" height="8" rx="1" fill="#f2ead6"/><path d="M14 11h4M14 13.500h4" stroke="#3f7f86" stroke-width="1.200"/>',
    wick: '<path d="M16 2c4 5 5.500 7.500 5.500 10.500a5.500 5.500 0 0 1-11 0C10.500 9.500 12 7 16 2z" fill="#f59a2c"/><path d="M16 8c2 2.500 2.600 3.800 2.600 5.200a2.600 2.600 0 0 1-5.200 0C13.400 11.800 14 10.500 16 8z" fill="#fff0a8"/><path d="M16 14v7" stroke="#f7efe0" stroke-width="2"/><path d="M4 20h24c0 5-4 7-8 7h-8c-4 0-8-2-8-7z" fill="#b07a3a"/><ellipse cx="16" cy="20" rx="12" ry="2.600" fill="#e2b15e"/><path d="M11 27h10l2 3H9z" fill="#8a5c28"/>',
    shell: '<path d="M16 28C6 24 2 16 4 10c2-1 3 0 4 1 0-4 2-6 4-6 1.500 0 2.500 1 4 2 1.500-1 2.500-2 4-2 2 0 4 2 4 6 1-1 2-2 4-1 2 6-2 14-12 18z" fill="#f3b9a4"/><path d="M16 26V8M14 25 9 11M18 25l5-14M12.500 24 5 13M19.500 24 27 13" stroke="#b9675a" stroke-width="1.300"/><path d="M11 26h10l-2 4h-6z" fill="#e08f7c"/>',
    stamp: '<path d="M4 3h24v26H4z" fill="#f5eedb"/><path d="M4 3h24v26H4z" stroke="#101314" stroke-width="3" stroke-dasharray="0 4" stroke-linecap="round"/><rect x="8" y="7" width="16" height="18" fill="#4f8f9c"/><circle cx="19.500" cy="12" r="2.500" fill="#ffd873"/><path d="M8 25v-4l5-7 4 5 2.500-3L24 21v4z" fill="#23525c"/><path d="M17 27c3-4 8-6 13-5M18 30c3-4 7-5.500 12-5" stroke="#c5402f" stroke-width="1.400"/>',
    cutout: '<path d="M3 3h20v20H3z" fill="#d93a2b"/><path d="M13 6l1.800 4.200L19 8.500l-1.700 4.200L21 14l-3.700 1.300L19 19.500l-4.200-1.700L13 21.500l-1.800-3.700L7 19.500l1.700-4.200L5 14l3.700-1.300L7 8.500l4.200 1.700z" fill="#ffe9d6"/><circle cx="13" cy="14" r="2" fill="#d93a2b"/><path d="M30 12 18.500 23M30 26l-12-5" stroke="#dfe6ea" stroke-width="2.400" stroke-linecap="round"/><circle cx="16.500" cy="25.500" r="3" stroke="#e8c258" stroke-width="2"/><circle cx="15.500" cy="19" r="3" stroke="#e8c258" stroke-width="2"/>',
    bamboo: '<path d="M3 5h4.500v22H3zM8.500 4H13v23H8.500zM14 5h4.500v17l-2 2-2.500-2zM19.500 4H24v13l-2.500-2-2 3zM25 6h4.500v21H25z" fill="#c9a45c"/><path d="M4.500 5v22M10 4v23M15.500 5v17M21 4v11M26.500 6v21" stroke="#e8cf92" stroke-width="1.200"/><path d="M2 10h28M2 21h16M25 21h5" stroke="#7a2f22" stroke-width="1.600"/>',
    notebook: '<path d="M6 3h20v26H6z" fill="#f7f1e1"/><path d="M6 3h4v26H6z" fill="#3e6f8e"/><path d="M13 9h10M13 14h10M13 19h6" stroke="#9aa2a6" stroke-width="1.400"/><path d="M13 7l6 5M19 7l-6 5" stroke="#d8432f" stroke-width="2"/><path d="M15 23l3 3 6-7" stroke="#3f9a55" stroke-width="2.600"/>',
    blank: '<path d="M4 6h24v20H4z" fill="#fbf7ea"/><path d="M4 6h24v20H4z" stroke="#b9a87e" stroke-width="1.600"/><path d="M24 9v14M21 9v14" stroke="#6a7074" stroke-width="1.500"/><path d="M12 11l5 2v4c0 3-2.500 4.500-5 5.500-2.500-1-5-2.500-5-5.500v-4z" fill="#cfe2ea" stroke="#5d8ca0" stroke-width="1.300"/>',
    overnight: '<path d="M25 5a7 7 0 1 0 3 9 6 6 0 0 1-3-9z" fill="#f4d77a"/><ellipse cx="13" cy="23" rx="11" ry="6" fill="#5c6871"/><ellipse cx="13" cy="21.500" rx="9" ry="4.300" fill="#10151a"/><path d="M7 20.500q4-2.500 9-1.500" stroke="#86a9bd" stroke-width="1.300"/>',
    twobrush: '<path d="M5 3l3-1 10 17-3.500 2z" fill="#4a7fb5"/><path d="M27 3l-3-1-10 17 3.500 2z" fill="#d1503c"/><path d="M14.500 21l3.500-2 3 6.500c.5 2-1 3-1 3-3 0-5-4-5.500-7.500z" fill="#1c4f86"/><path d="M17.500 21L14 19l-3 6.500c-.5 2 1 3 1 3 3 0 5-4 5.500-7.500z" fill="#a62a1b"/>',
    clay: '<path d="M2 13h28v6H2z" fill="#d9c08a"/><path d="M2 14.500h28M2 17.500h28" stroke="#8b6b35" stroke-width="1"/><path d="M8 8.500c4-3 12-3 16 0 3 4 3 11 0 15-4 3-12 3-16 0-3-4-3-11 0-15z" fill="#9b5b3a"/><rect x="10.500" y="10.500" width="11" height="11" rx="1" fill="#7c4329"/><path d="M13 13h6M16 13v6M13 19h6M13 16h6" stroke="#d99a72" stroke-width="1.400"/>',
    oldmap: '<path d="M3 7l8-3 10 3 8-3v21l-8 3-10-3-8 3z" fill="#e6cf9a"/><path d="M11 4v21M21 7v21" stroke="#b8965a" stroke-width="1.300"/><path d="M6 22c3-6 6-1 9-6s5-2 8-7" stroke="#7a4a2a" stroke-width="1.700" stroke-dasharray="2.500 2"/><path d="M22 7l5 5M27 7l-5 5" stroke="#cf3a28" stroke-width="2.200"/>',
    abacus: '<path d="M3 5h26v22H3z" stroke="#8a5528" stroke-width="3"/><path d="M4 12h24M10 6v20M16 6v20M22 6v20" stroke="#6f431f" stroke-width="1.400"/><g fill="#d8493a"><ellipse cx="10" cy="9" rx="2.800" ry="1.900"/><ellipse cx="16" cy="9" rx="2.800" ry="1.900"/><ellipse cx="22" cy="9" rx="2.800" ry="1.900"/></g><g fill="#eec25a"><ellipse cx="10" cy="19" rx="2.800" ry="1.900"/><ellipse cx="10" cy="23" rx="2.800" ry="1.900"/><ellipse cx="16" cy="15" rx="2.800" ry="1.900"/><ellipse cx="16" cy="23" rx="2.800" ry="1.900"/><ellipse cx="22" cy="19" rx="2.800" ry="1.900"/><ellipse cx="22" cy="23" rx="2.800" ry="1.900"/></g>',
    tile: '<circle cx="16" cy="16" r="13.500" fill="#7d8a8c"/><circle cx="16" cy="16" r="10.500" fill="#5f6b6d" stroke="#a9b5b5" stroke-width="1.300"/><circle cx="16" cy="16" r="3" fill="#a9b5b5"/><path d="M16 6v6M16 20v6M6 16h6M20 16h6" stroke="#a9b5b5" stroke-width="1.600"/><path d="M9.500 12c0-2 3-2.500 3-.5M22.500 12c0-2-3-2.500-3-.5M9.500 20c0 2 3 2.500 3 .5M22.500 20c0 2-3 2.500-3 .5" stroke="#cfd8d6" stroke-width="1.600"/>',
    pine: '<path d="M11 1l7 9h-3.500l5 6.500H2.500l5-6.500H4z" fill="#3e7a52"/><path d="M10 16h2.500v5H10z" fill="#7a5230"/><path d="M14 14h13v16H14z" fill="#22282d" transform="rotate(8 20 22)"/><path d="M16.500 17.500h7.500M16 26h7.500" stroke="#dcb34f" stroke-width="1.600" transform="rotate(8 20 22)"/><circle cx="20" cy="22" r="2" fill="#dcb34f"/>',
    rabbit: '<path d="M9 13C5 8 5 2 7.500 1.500S11 7 12 11c0-4 1-9.500 3.500-9S17 9 14.500 13.500" fill="#f3ece0" stroke="#b9ab95" stroke-width="1"/><ellipse cx="11" cy="17" rx="7" ry="6" fill="#f3ece0"/><circle cx="8.500" cy="16" r="1.200" fill="#23282b"/><path d="M29 6l-2.500-1.500L16 22l2.500 1.500z" fill="#c78b45"/><path d="M16 22l2.500 1.500c-.5 3-3 5.500-6.500 7 .5-3 1.500-6 4-8.500z" fill="#2b3135"/>',
    clepsydra: '<path d="M4 3h13v9H4z" fill="#c98a3d"/><path d="M4 3h13v3H4z" fill="#e8b566"/><path d="M17 9h4v2" stroke="#c98a3d" stroke-width="2"/><path d="M21 13c1.500 2 1.500 3.500 0 3.500s-1.500-1.500 0-3.500z" fill="#6fb8d8"/><path d="M12 18h17v12H12z" fill="#a86c2a"/><path d="M12 18h17v3H12z" fill="#d99c4c"/><path d="M20.500 12v0M25 11v10" stroke="#f3e6c4" stroke-width="2"/><path d="M23 13.500h4M23 16.500h4" stroke="#f3e6c4" stroke-width="1"/>',
    scale: '<path d="M3 8l26-3" stroke="#d9b45b" stroke-width="2.600"/><path d="M9 8l-6 12M9 8l6 12" stroke="#c9cfd0" stroke-width="1.100"/><path d="M2 20h14c-1 5-4 6-7 6s-6-1-7-6z" fill="#c98a3d"/><path d="M14 7V2" stroke="#c9cfd0" stroke-width="1.500"/><path d="M24 6v6" stroke="#c9cfd0" stroke-width="1.300"/><path d="M20.500 12h7l2 11h-11z" fill="#6a767c"/><path d="M12 5.500v3M17 5v3M20 4.700v3M27 4v3" stroke="#6b4a1c" stroke-width="1"/>',
    inkcake: '<rect x="8" y="2" width="16" height="28" rx="2.500" fill="#1d2327"/><rect x="10" y="4" width="12" height="24" rx="1.500" stroke="#d9ac45" stroke-width="1.300"/><path d="M12 22c2-4 3-1 4-5s2-3 4-6" stroke="#d9ac45" stroke-width="1.500"/><circle cx="18.500" cy="8.500" r="1.800" fill="#e8c96e"/><path d="M12 25h8" stroke="#d9ac45" stroke-width="1.300"/>',
    firefly: '<path d="M12 5h8l1 3H11z" fill="#a8742a"/><path d="M11 8h10c4 5 4 14 1 19H10C7 22 7 13 11 8z" fill="#2d5c58" opacity=".85"/><path d="M11 8h10c4 5 4 14 1 19H10C7 22 7 13 11 8z" stroke="#a9d6cb" stroke-width="1.300"/><g fill="#f7e36a"><circle cx="13" cy="15" r="2.200"/><circle cx="19" cy="13" r="1.700"/><circle cx="18" cy="20" r="2.400"/><circle cx="12.500" cy="22" r="1.600"/></g><path d="M16 5c0-4 5-4 6-1" stroke="#a8742a" stroke-width="1.400"/>',
    sealstone: '<path d="M9 14V7l3-4h8l3 4v7z" fill="#dfe6df"/><path d="M7 14h18v11H7z" fill="#b9c9bd"/><path d="M7 14h6v11H7z" fill="#cfdccf"/><path d="M7 25h18v4H7z" fill="#d23a2a"/><path d="M12 7c2-2 6-2 8 0M12 10c2-2 6-2 8 0" stroke="#7f9484" stroke-width="1.400"/><path d="M14 18l3 3-2 2 3 2" stroke="#7f9484" stroke-width="1.300"/>'
  };
  /* 爬塔地圖：墨水筆畫的圖示，32×32 */
  const INKED = {
    fight: 'M5 5C11 10 18 17 23 22.500M5 5l2 5.500L20.500 24M5 5l5.500 1.500L24 20M19 26.500 26.500 19M23 23.500l4.500 4M27 5C21 10 14 17 9 22.500M27 5l-2 5.500L11.500 24M27 5l-5.500 1.500L8 20M13 26.500 5.500 19M9 23.500l-4.500 4',
    elite: 'M9 11C4.500 11 3 7 4 2.500 6 6.500 9 7.500 12 7.500M23 11c4.500 0 6-4 5-8.500-2 4-5 5-8 5M16 7c-6 0-9.500 4-9.500 9 0 3 1.500 5.500 4 6.500V27h11v-4.500c2.500-1 4-3.500 4-6.500 0-5-3.500-9-9.500-9M13.700 27v-3M18.300 27v-3M16 18.500l-1.300 2.700h2.500zM12.300 13.500l2 3-3.300.7zM19.700 13.500l-2 3 3.300.7z',
    rest: 'M16.500 3C17 9 23.500 11 23.500 17.500a7.500 7 0 0 1-15 0c0-3 2-4.500 3-6.500.7 2 1.500 2.700 2.700 2.800C14.700 10 14 7 16.500 3zM16 17c1 2 2.700 2.800 2.700 4.700a2.700 2.500 0 0 1-5.400 0C13.300 20 15 19 16 17M5 25.500l22 4M27 25l-22 4.500',
    event: 'M9 5.500h15c3.500 0 3.500 4.500 0 4.500H9.500M9 5.500c-4 0-4 4.500 0 4.500l.3 14.500c0 4-5 3.500-4.500 0h15.500c-.5 4 4.500 4 4.200 0L24 10M9 28h14M13.500 15a3 2.800 0 1 1 4 2.700c-1 .4-1.300.9-1.300 1.800M16.200 22v.3'
  };
  const inked = k => `<svg class="inked" viewBox="0 0 32 32" aria-hidden="true"><path d="${INKED[k]}"/></svg>`;
  const thing = k => `<svg class="thing" viewBox="0 0 32 32" fill="none" aria-hidden="true">${THINGS[k]}</svg>`;
  window.Icons = { bell, inked, thing, things: Object.keys(THINGS), I, N, X, tip, row, live, CLASS, TOWER, MISSION, INTENT, names: Object.keys(P) };
})();
