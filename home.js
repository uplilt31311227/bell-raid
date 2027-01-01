/* 回家練習：快練十題、單人書塔、回報碼。規則在 tower.js，短碼在 link.js。 */
(function () {
  'use strict';
  const T = window.Tower, R = window.Rules, L = window.LESSONS, RAW = window.ART || {}, STORY = window.STORY, S = window.Sound, LK = window.Link, DY = window.Daily;
  const { I, N, tip } = window.Icons, P = window.Pace, E = window.Events;
  const { $, ART, rnd, wait, esc, cut, boss, pt, toast, banner, ask, sure, digits, blow } = window.UI;
  const KEY = 'class-raid-home-v1', TW = STORY.tower, scene = (lines, o) => UI.scene(lines, { bg: TW.bg, name: TW.name, ...o });
  const C = window.Cloud, A = window.Ladder, V = window.Save;
  function loadHome(key) {
    let h;
    try { h = JSON.parse(localStorage.getItem(key)); } catch (_) { /* 不能讀就當新的 */ }
    return V.ensure({ seat: 0, mission: null, l: 0, run: null, rankRun: null, told: false, share: true,
      music: 0.4, sfx: 0.8, ...(h?.mem ? h : {}) });
  }
  const LAST = KEY + ':last', accountKey = gid => gid ? KEY + ':' + gid : KEY;
  const read = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  let key = accountKey(read(LAST)), H = loadHome(key), warned = false, ready = false, switching = false, status = '';
  let sending = null, again = false, lastAnswer = -Infinity, pendingLogin = false;
  const signed = () => C.on && key !== KEY && key === accountKey(C.user?.gid);
  const placed = () => signed() && C.seat > 0;

  // 接手先重載，讓上一局的對話框、動畫回呼與同步請求一起失效。
  const tab = nonce(), locks = new Map();
  let stopped = false;
  function blocked(name) {
    if (stopped) return;
    stopped = true; busy = true;
    for (const release of [...locks.values()]) release();
    const dialog = document.createElement('dialog');
    dialog.className = 'box panel';
    dialog.innerHTML = '<h2>另一個分頁正在玩</h2><button class="btn box main">改在這裡玩</button>';
    dialog.oncancel = e => e.preventDefault();
    dialog.querySelector('button').onclick = () => {
      sessionStorage.setItem(KEY + ':take', name);
      location.reload();
    };
    document.body.append(dialog); dialog.showModal();
  }
  const lease = name => KEY + ':lock:' + name;
  const owner = name => read(lease(name))?.split(':')[0];
  function owns(name) {
    if (stopped || !locks.has(name)) return false;
    const id = owner(name);
    if (id && id !== tab) { blocked(name); return false; }
    return true;
  }
  function acquire(name) {
    if (locks.has(name)) return Promise.resolve(owns(name));
    let take = false;
    try {
      take = sessionStorage.getItem(KEY + ':take') === name;
      if (take) sessionStorage.removeItem(KEY + ':take');
    } catch (_) { /* 無法使用儲存空間 */ }
    return new Promise(resolve => {
      const fail = () => { blocked(name); resolve(false); };
      const hold = release => {
        if (stopped) { release(); return resolve(false); }
        const k = lease(name);
        const mark = () => { try { localStorage.setItem(k, tab + ':' + Date.now()); } catch (_) { /* store 會提示 */ } };
        mark();
        const timer = !navigator.locks && setInterval(() => { if (owns(name)) mark(); }, 2000);
        locks.set(name, () => {
          clearInterval(timer); locks.delete(name);
          if (owner(name) === tab) localStorage.removeItem(k);
          release();
        });
        resolve(true);
      };
      if (navigator.locks) {
        navigator.locks.request(name, take ? { steal: true } : { ifAvailable: true }, lock =>
          lock ? new Promise(hold) : fail()).catch(fail);
      } else {
        const stamp = Number(read(lease(name))?.split(':')[1]);
        if (!take && Date.now() - stamp < 15000) return fail();
        hold(() => {});
      }
    });
  }
  addEventListener('storage', e => {
    for (const name of locks.keys()) if (e.key === lease(name)) owns(name);
  });
  addEventListener('pagehide', () => { stopped = true; for (const release of [...locks.values()]) release(); });
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  const store = () => {
    if (!owns(key)) return false;
    try { localStorage.setItem(key, JSON.stringify(H)); return true; }
    catch (_) { if (!warned) toast('這個瀏覽器不能存檔，關掉後進度會不見'); warned = true; return false; }
  };
  const week = () => A.nowWeek();
  const weekly = () => {
    const keys = L.map(l => l.key), lesson = placed() ? C.klass?.lesson : key !== KEY && H.classLesson;
    return A.weekly(week(), keys, keys.includes(lesson) ? lesson : undefined);
  };
  const here = () => $('.lobby') && !$('#modal').children.length;
  function accountHTML() {
    if (!C.on) return `<span class="tag">${N('seat', H.seat ? H.seat + ' 號' : '訪客')}</span>`;
    if (signed()) return `<span class="tag">${placed() ? N('seat', C.seat + ' 號') : '已登入'}</span>`;
    return `<button class="btn box small" data-a="login" ${ready && !switching ? '' : 'disabled'}>用 Google 登入</button>`;
  }
  function storageText() {
    if (warned) return '這個瀏覽器不能存檔。';
    if (!signed()) return status || '進度只存在這台裝置。';
    if (!placed()) return '老師的名單裡還沒有你的帳號。進度先留在這台裝置。';
    return status || '進度跟著帳號。進行中的一趟留在這台裝置。';
  }
  function showStatus(msg) {
    status = msg;
    if ($('#account')) $('#account').innerHTML = accountHTML();
    if ($('#storage')) $('#storage').textContent = storageText();
  }
  // 一次只送一份。送出後仍可答題、領牌，回來時重新打包再合併。
  function sync(answerOnly = false) {
    if (!owns(key) || !placed() || switching) return;
    if (answerOnly && performance.now() - lastAnswer < 60000) return;
    if (answerOnly) lastAnswer = performance.now();
    if (sending) { again = true; return; }
    const local = H, { week: w, lesson } = weekly(), rev = C.klass?.rev, cid = C.cid;
    showStatus('正在同步進度…');
    const push = async () => {
      const rec = local.ladder.weeks[w]?.by?.[lesson], sent = local.sent;
      if (!rec?.score || (sent?.week === w && sent.score >= rec.score && sent.cid === cid && sent.rev === rev && sent.lesson === lesson)) return;
      const { score, lv, pace = 0 } = rec;
      await C.submit(w, { score, lv, pace });
      if (local === H && owns(key)) { H.sent = { week: w, score, cid, rev, lesson }; store(); }
    };
    const saveCloud = async () => {
      const data = await C.sync(V.pack(local));
      if (local !== H || !signed() || !owns(key)) return;
      const before = H.ladder.weeks[w]?.by?.[lesson]?.score || 0;
      V.unpack(H, V.merge(V.pack(H), data)); store();
      if (H.ladder.weeks[w]?.by?.[lesson]?.score > before) again = true;
    };
    sending = Promise.allSettled([push(), saveCloud()]).then(results => {
      if (H !== local || !owns(key)) return;
      sending = null;
      showStatus(results.some(r => r.status === 'rejected') ? '進度先留在這台裝置，下次再同步。' : '');
      if (again) { again = false; sync(); }
      if (here() && !switching) title();
    });
  }
  // 忽略音量、選課和首頁顯示設定。拒絕只對這份訪客進度有效。
  async function guestVersion(h) {
    const { mission, run, rankRun, told, mem, days, best, lost, bring, col, ladder, daily } = h;
    const answered = Object.fromEntries(Object.entries(mem).filter(([, m]) => Object.keys(m).length));
    if (!(mission || run || rankRun || told || col.deck || daily.last || daily.swap ||
      [answered, days, best, lost, bring, col.got, ladder.weeks].some(x => Object.keys(x).length))) return '';
    const data = JSON.stringify([mission, run, rankRun, told, answered, days, best, lost, bring, col.got, col.deck, ladder.weeks,
      daily.last, daily.t, daily.hueAt]);
    if (!crypto.subtle) return data;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
    return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
  }
  async function connect(login) {
    switching = true;
    try {
      const request = login ? C.login() : C.init();
      showStatus('正在連線…');
      await request; ready = true;
      if (!owns(key)) return;
      if (accountKey(C.user?.gid) !== key && !here()) { pendingLogin = true; return; }
      await useAccount();
      showStatus('');
    } catch (e) { showStatus(e.plain ? e.message : '連不上帳號，進度先留在這台裝置。'); }
    finally { switching = false; showStatus(status); }
    if (signed()) sync();
    assignment();
  }
  async function useAccount() {
    const gid = C.user?.gid, target = accountKey(gid);
    if (!await acquire(target) || !owns(key)) return;
    const h = target === key ? H : loadHome(target);
    const guest = gid && (key === KEY ? H : loadHome(KEY));
    const version = guest && await guestVersion(guest);
    if (!owns(key) || !owns(target)) return;
    let merge = false;
    if (version && version !== h.declined) {
      if (run || $('#modal').children.length) { pendingLogin = true; return; }
      if (!await acquire(KEY)) return;
      merge = await sure('這台裝置的進度要併進你的帳號嗎？',
        '併入後會清掉未登入的那份。同一模式有兩趟時，保留帳號的那趟。', '併入');
      if (!owns(KEY) || !owns(target)) return;
      if (!merge) h.declined = version;
    }
    if (merge) {
      const keys = V.clears(guest);
      if (guest.days[day()] >= T.CFG.goal && !guest.col.got[lampKey()]) keys.push(lampKey());
      for (const k of keys) (guest.col.seeds ||= {})[k] = guest.device ||= nonce();
      V.unpack(h, V.merge(V.pack(h), V.pack(guest)));
      for (const k of ['run', 'rankRun', 'mission']) h[k] ||= guest[k];
      h.told ||= guest.told;
      if (guest.mission === h.mission) h.l = guest.l;
      delete h.declined;
    }
    if (target !== key) {
      H = h; key = target; sending = null; again = false; recent = []; lastAnswer = -Infinity;
    }
    if (gid) {
      H.seat = C.seat; H.classLesson = C.klass?.lesson;
      if (store() && merge) localStorage.removeItem(KEY);
      localStorage.setItem(LAST, gid);
    } else localStorage.removeItem(LAST);
    for (const [name, release] of locks) if (name !== key) release();
    if (here() || !run && !$('#modal').children.length) title();
  }
  async function leave(erase) {
    switching = true; again = false;
    try {
      if (erase) { await sending; await C.erase(); }
      await C.logout();
      if (!owns(key)) return;
      await useAccount(); status = '';
      $('#ghost').replaceChildren(); $('#toast').classList.remove('show');
      if (erase) toast('已刪除雲端存檔並登出');
    } catch (e) { toast(e.plain ? e.message : '連不上帳號，請再試一次'); }
    finally { switching = false; title(); }
  }
  async function refresh() {
    if (!owns(key)) return;
    if (C.on && !ready && !switching) return connect(false);
    if (!signed() || switching) return;
    const local = H;
    try { await C.refresh(); if (local !== H || switching) return; H.seat = C.seat; H.classLesson = C.klass?.lesson; store(); if (here()) title(); }
    catch (_) { showStatus('連不上班級，進度先留在這台裝置。'); }
    sync();
  }
  addEventListener('online', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!owns(key)) return;
    if (document.hidden) sync();
    else { if (run) mode(); else if (here()) title(); refresh(); }
  });
  const day = () => LK.dayNo(), memOf = l => H.mem[l.id] || (H.mem[l.id] = {}), lit = () => (H.days[day()] || 0) >= T.CFG.goal, les = () => L[H.l] || L[0];
  const wonBy = l => !!(H.mission && L[H.mission.lesson] === l && H.mission.won), firsts = l => H.mission && L[H.mission.lesson] === l ? H.mission.miss : [];
  /* 今天的三件事：狀態在 daily.js。關掉以後照樣記，只是不顯示。 */
  const count = (k, l) => l.qs.filter((_, q) => DY.FITS[k](memOf(l)[q], day())).length;
  const ctx = () => ({ old: count('old', les()), fresh: count('fresh', les()) });
  const tick = t => Math.max(Date.now(), (t || 0) + 1);
  const daily = () => { const D = DY.roll(H.daily, day(), ctx()); D.tasks[0].n = Math.min(T.CFG.goal, H.days[day()] || 0); return D; };
  const hit = (on, n) => { const d = daily(); DY.hit(d, on, n); d.t = tick(d.t); };
  const gift = d => DY.giftOf(d, Object.keys(T.RELICS).filter(k => !['bamboo', 'scale', 'inkcake'].includes(k))), hue = () => $('#app').style.setProperty('--lamp', DY.HUES[H.daily.hue][1]);
  let recent = [], run = null, B = null, busy = false, sel = -1, foeL = null;

  /* ---------- 首頁 ---------- */
  const lampKey = () => V.lampKey(day());
  const classBell = () => placed() && C.klass || {};
  const marks = n => `<span class="marks" aria-label="鐘紋 ${n}／5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'lit' : ''}"></i>`).join('')}</span>`;
  async function bell() {
    const { raid = 0, open } = classBell();
    await ask(`<div class="panel chime">${Icons.bell(open)}<h2>${open ? '上課見' : '封印的鐘'}</h2>
      <div class="row center">鐘紋 ${marks(raid)} ${raid}／5</div>
      <div class="whisper">${STORY.bell.slice(0, raid).map(s => `<p>${s}</p>`).join('') || '<p>鐘裡，夾著一張摺起來的便條。</p>'}</div>
      <button class="btn box main" data-v="">返回</button></div>`, { esc: true });
    title();
  }
  function standings() {
    const info = weekly(), w = info.week, season = A.season(w), points = A.points(H, season);
    const record = H.ladder.weeks[w];
    return { info, points, rank: A.rank(points), last: A.lastRank(H, season), best: (key !== KEY ? record?.by?.[info.lesson] : record)?.score || 0,
      l: L.find(x => x.key === info.lesson) };
  }
  const fraction = (points, r) => r.next ? (points - r.at) / (r.next - r.at) : 1;
  const firstVisit = () => !H.told && !H.rankRun && !H.run && !H.daily.last && !H.col.deck
    && !Object.values(H.mem).some(m => Object.keys(m).length)
    && ![H.days, H.best, H.lost, H.col.got, H.ladder.weeks].some(o => Object.keys(o).length);
  const resumeFloor = old => Math.min(8, old.floor + (old.fight || old.stop ? 1 : 2));
  function feature({ info, l, points, rank: r, best }) {
    const old = H.rankRun && readRun(H.rankRun);

    return `<section class="arena">
      <div class="weekly" style="--sky:url(${ART['bg' + l.key]})">
        <div class="guardian" aria-hidden="true"></div>
        <div class="tower-name">
          <div class="season">${I('rank')} 本週天梯</div>
          <h2>${l.boss}之塔</h2>
          <p>${l.key}〈${l.title}〉</p>
        </div>
        <button class="details" data-a="details">天梯詳情 ${I('q')}</button>
        <div class="record">
          <div class="flavor">
            <button data-a="catalog">${I('book')} 遺物圖鑑</button>
            ${firstVisit() ? '<span>答題拿墨，出牌打魔王</span>' : ''}
          </div>
          <div class="standing">
            <div class="badge">${I('rank')}<b>${r.name}</b></div>
            <div class="r-track"><span><b>${points}${r.next ? '/' + r.next : ''}</b>${r.next ? A.RANKS[r.i + 1] : '最高階'}</span>
              <i><i style="transform:scaleX(${fraction(points, r)})"></i></i></div>
            <div class="best">本週最高分<b class="num">${best}</b></div>
          </div>
          ${placed() ? '<button class="leaders" data-a="scores">本週榜單</button>' : ''}
        </div>
      </div>
      <div class="depart">
        ${old ? `<span>第 ${old.lv + 1} 重${old.week !== info.week ? '<small>跨週不計分</small>' : ''}</span>` : ''}
        <button class="btn main box" data-a="ladder">${I('atk')}${old ? `繼續挑戰 <small>第 ${resumeFloor(old)} 層</small>` : '挑戰天梯'}</button>
      </div>
    </section>`;
  }
  function animateRank(result, { points, rank }) {
    if (!result?.counted || result.from >= points || UI.calm) return;
    const frames = [{ transform: `scaleX(${fraction(result.from, result.before)})` }];
    // 升階時先填滿舊階，再從新階的起點接著走。
    if (result.up) frames.push({ transform: 'scaleX(1)', offset: .45 }, { transform: 'scaleX(0)', offset: .45 });
    frames.push({ transform: `scaleX(${fraction(points, rank)})` });
    $('.r-track i i').animate(frames, { duration: 950, easing: 'ease-out' });
  }
  function title(result) {
    if (stopped) return;
    clearMob();
    run = B = null; $('#mode').hidden = true;
    S.setVol('music', H.music); S.setVol('sfx', H.sfx); S.music('title'); $('#bg').style.cssText = cut(ART.s_book || ART.bg10) + ';opacity:.35';
    if (pendingLogin) { pendingLogin = false; switching = true; return useAccount().finally(() => { switching = false; showStatus(''); sync(); assignment(); }); }
    hue(); const n = H.days[day()] || 0, l = les(), { raid = 0, open } = classBell();
    const pick = V.clears(H)[0] || (lit() && !H.col.got[lampKey()] && lampKey());
    const y = $('.lobby')?.scrollTop || 0, stats = standings(), stage = $('#stage');
    const prev = $('.guardian');
    $('#screen').innerHTML = `<main class="h-main lobby"><header class="row"><h1>鐘響討伐</h1><div id="account">${accountHTML()}</div>
      <button class="btn box small" data-a="opt" aria-label="設定" ${tip('設定', '', 1)}>${I('gear')}</button></header>
      <div class="hall">${feature(stats)}
        <div class="desk">
          <div class="h-go">
            <button class="act box" data-a="tower">${I('atk')}<h3>${H.run ? '繼續爬塔' : '練習'}</h3><span>不計牌位</span></button>
            <button class="act box" data-a="quick" ${tip('快練十題', '先練錯過和不熟的')}>${I('ok')}<h3>快練十題</h3><span>第 ${l.key} 課</span></button>
            ${pick ? `<button class="act box claim" data-a="pick" data-key="${esc(pick)}">${I('draw')}<h3>選一張牌</h3><span>收入牌組</span></button>` :
              `<button class="act box" data-a="edit">${I('card')}<h3>牌組</h3><span>編輯出戰</span></button>`}
          </div>
          ${pick ? '<button class="link" data-a="edit">編輯牌組</button>' : ''}
          ${H.quiet ? `<div class="lamp box ${lit() ? 'lit' : ''}"><span class="fl"></span><b>${lit() ? '今天的燈亮了' : `今天答對 ${n}／${T.CFG.goal}`}</b></div>` : todayHTML()}
          <button class="box bell-link" data-a="bell">${Icons.bell(open)}<span><b>課堂共鬥</b>　${open ? '上課見' : '封印的鐘'}</span>${marks(raid)}</button>
        </div>
      </div>
      <div class="bars"><div class="row"><h3>快練選課</h3><button class="btn box small" data-a="wrong">${I('no')}錯過的題</button></div>${L.map((x, i) => { const g = T.known(memOf(x), x.qs.length); return `<button class="bar box ${i === H.l ? 'on' : ''}" data-l="${i}"><span>${x.key}〈${x.title}〉</span><em><i style="width:${100 * g / x.qs.length}%"></i></em><span class="label">${N('star', `${g}／${x.qs.length}`)}</span></button>`; }).join('')}<p class="label fr"><span ${tip('熟練', '在兩個不同的日子都答對', 1)}>${N('star', '兩天都答對')}</span>${(u => u ? `<span ${tip('還沒看過的題', '', 1)}>${N('eye', `還有 ${u} 題`)}</span>` : '')(l.qs.filter((_, q) => !memOf(l)[q]).length)}</p></div>
      <div class="row center homework">
        ${H.mission ? `<span>${I('flag')}${L[H.mission.lesson].key}〈${L[H.mission.lesson].title}〉${H.seat ? `　${H.seat} 號` : ''}</span><button class="link" data-a="join">換任務碼</button>` : ''}
        <button class="btn box" data-a="code">${I(H.mission ? 'lamp' : 'flag')}${H.mission ? '回報碼' : '任務碼'}</button>
      </div>
      <footer><p class="label" id="storage" role="status">${esc(storageText())}</p><a class="portal" href="teacher.html">老師入口</a></footer></main>`;
    const { l: guardian, info } = stats;
    // 大廳和戰鬥共用畫布。同步進度重畫首頁時，同一隻魔王不用再解碼。
    $('.guardian').append(stage);
    if (prev?.dataset.lesson !== guardian.key) {
      boss.shell = 0; UI.heat(0); window.FoeSkill?.cancel(); boss.load(RAW['b' + guardian.key], guardian.tint);
    }
    $('.guardian').dataset.lesson = guardian.key;
    stage.classList.remove('off');
    pt.setAmbient(guardian.ambient);
    if (placed()) board(info.week, $('.leaders'), true);
    $('.lobby').scrollTop = y;
    animateRank(result, stats);
  }
  function todayHTML() {
    const D = daily(), l = lit(), more = D.notes < DY.NOTES.length, wk = D.hues < DY.HUES.length;
    const sub = D.done ? `${D.read < D.notes ? '阿籤留了一張便條。' : ''}明天練習送的知識遺物是${Icons.thing(gift(day() + 1))}${T.RELICS[gift(day() + 1)][1]}。` : `${D.need === 1 ? '隔了幾天，今天做一件就好' : '任選兩件就好'}${more ? '，阿籤會留一張便條' : ''}。`;
    return `<section class="today box"><div class="lamp ${l ? 'lit' : ''}"><span class="fl"></span><div><b>${D.done ? '今天的份做完了' : '今天的三件事'}</b><br><span class="label">${sub}</span></div></div>
      <div class="t-list">${D.tasks.map((t, i) => { const d = DY.TASKS[t.id], ok = DY.full(t); return `<button class="t-row ${ok ? 'ok' : ''}" data-t="${i}"><i aria-hidden="true">${ok ? '✓' : ''}</i><span>${ok && t.id === 'lamp' ? (signed() ? '今天的燈亮了' : H.mission ? '燈亮了，把回報碼交給老師' : '燈亮了，輸入任務碼就能帶回教室') : d.text}</span><em>${ok ? '完成' : `${t.n}／${d.goal}`}</em></button>`; }).join('')}</div>
      <div class="t-foot"><span class="label">${wk ? (D.days < DY.CFG.week ? `這週 ${D.days}／${DY.CFG.week} 天，得新燈色` : '這週的燈色拿到了') : ''}</span>${DY.canSwap(D, ctx()) ? '<button class="link" data-a="swap">換沒開始的</button>' : ''}${D.notes ? `<button class="link" data-a="notes">${D.read < D.notes ? '讀便條' : '便條與燈色'}</button>` : ''}</div></section>`;
  }
  const swap = () => {
    const d = H.daily, today = d.day;
    daily();
    if (today === d.day && DY.swap(d, ctx())) { d.t = tick(d.t); store(); sync(); }
    title();
  };
  /* 點任務直接去做。要找沒看過、錯過的題時，換到題數最多的那一課。 */
  function goTask(i) {
    const t = H.daily.tasks[i], k = DY.TASKS[t.id].kind; if (t.id === 'lamp' && DY.full(t)) return signed() ? toast('今天的燈亮了') : code(); if (k === 'tower') return tower();
    if (DY.FITS[t.id] && !DY.full(t) && count(t.id, les()) < DY.TASKS[t.id].goal - t.n) { const l = L.slice().sort((a, b) => count(t.id, b) - count(t.id, a))[0]; if (l !== les()) { H.l = L.indexOf(l); store(); toast(`這些題在〈${l.title}〉`); } }
    return quick();
  }
  async function notes() {
    const D = H.daily, was = D.read; D.read = D.notes; store();
    const v = await ask(`<div class="panel" style="--w:38em"><h2>阿籤的便條</h2><div class="notes scroll">${DY.NOTES.slice(0, D.notes).map((x, i) => `<p class="${i >= was ? 'new' : ''}"><b>${i + 1}</b><span>${esc(x)}</span></p>`).reverse().join('')}</div>${D.hues > 1 ? `<div class="hues"><span class="label">燈色</span>${DY.HUES.slice(0, D.hues).map((h, i) => `<button class="hue ${i === D.hue ? 'on' : ''}" data-v="h${i}" style="--c:${h[1]}">${h[0]}</button>`).join('')}</div>` : ''}<div class="row center" style="margin-top:1.2em"><button class="btn box main" data-v="">返回</button></div></div>`, { esc: true, on: (v, b) => { if (!v) return; H.daily.hue = +v.slice(1); H.daily.hueAt = tick(H.daily.hueAt); store(); hue(); sync(); document.querySelectorAll('.hue').forEach(e => e.classList.toggle('on', e === b)); return false; } });
    title();
  }
  $('#screen').onclick = e => {
    S.init(); const b = e.target.closest('[data-l],[data-t],[data-a],[data-c],[data-n],[data-r]'); if (!b || b.disabled || busy) return; const d = b.dataset;
    if (!owns(key) || (switching && ready) || $('#modal').children.length) return;
    $('#toast').classList.remove('show');
    if (d.a === 'login') return connect(true);
    if (d.l) { S.sfx('tap'); H.l = +d.l; store(); return title(); }
    if (d.t) { S.sfx('tap'); const day0 = H.daily.day; daily(); return day0 === H.daily.day ? goTask(+d.t) : title(); }
    if (d.n) return enter(+d.n);
    if (d.c) return tapCard(+d.c);
    if (d.r) return viewRelic(d.r);
    if (d.a === 'catalog') return catalog();
    if (d.a === 'map') return map();
    if (d.a === 'affix') return toast(T.AFFIXES[B.affix] + '　' + affixes[B.affix]);
    const f = { quick, tower, ladder, details, scores, edit, pick: () => collect(d.key), bell, code, join: () => join(), opt, wrong, swap, notes, end: endTurn, deck: showDeck, home: title, quit }[d.a]; if (f) { S.sfx('tap'); f(); }
  };
  addEventListener('keydown', e => {
    if (!owns(key) || !B || busy || e.repeat || $('#modal').classList.contains('show')) return;
    if (e.key >= '1' && e.key <= '8') tapCard(e.key - 1); else if (e.key === 'Enter' || e.key === 'e') { e.preventDefault(); endTurn(); }
  });

  async function join(given) {
    let m = null;
    const v = await ask(`<div class="panel" style="--w:34em"><h2>任務碼</h2><div class="form"><label class="field">任務碼<input id="mc" autocomplete="off" autocapitalize="characters" placeholder="ABCDE-FGHJK" maxlength="12" value="${esc(given || '')}"></label>${signed() ? '' : `<label class="field">你的座號<input id="ms" type="number" inputmode="numeric" min="1" max="60" value="${H.seat || ''}"></label><p class="label">只要座號，不要輸入姓名。</p>`}</div><div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="ok">開始任務</button></div></div>`, {
      esc: true, ready: (x, done) => { const p = onkeydown; onkeydown = e => { p(e); if (e.key === 'Enter') { e.preventDefault(); x.querySelector('[data-v=ok]').click(); } }; },
      on: v => { if (!v) return; const s = signed() ? C.seat : +$('#ms').value; m = LK.readMission($('#mc').value); if (!m || !L[m.lesson]) { toast('這個碼讀不出來，再核對一次'); return false; } if (!signed() && !(s >= 1 && s <= 60 && s % 1 === 0)) { toast('請填座號，1 到 60'); return false; } H.seat = s; H.mission = m; H.l = m.lesson; }
    });
    if (v) store(); title();
  }

  /* 回報碼：今天答對滿十題才有。 */
  async function code() {
    if (signed() && !placed() && H.mission) return toast('老師的名單裡還沒有你的帳號');
    if (!H.mission || !H.seat) return join();
    const l = L[H.mission.lesson], st = T.stuck(memOf(l)), card = H.bring[l.key];
    if (!lit()) { await ask(`<div class="panel" style="--w:34em"><h2>燈還沒亮</h2><p class="lead">今天答對 ${H.days[day()] || 0} 題，滿 ${T.CFG.goal} 題就有回報碼。</p><div class="row center"><button class="btn box main" data-v="1">知道了</button></div></div>`, { esc: true }); return title(); }
    const c = LK.report({ lesson: H.mission.lesson, seat: H.seat, day: day(), card: card ? T.ORDER.indexOf(card) + 1 : 0, show: H.showSeat === true, stuck: H.share ? st : [], salt: H.mission.salt });
    const v = await ask(`<div class="panel" style="--w:40em;text-align:center"><h2>今天的回報碼</h2><div class="code" id="cc" style="user-select:text;-webkit-user-select:text">${c}</div><p class="lead">${H.seat} 號。抄下來或傳給老師。</p>
      <div class="form"><div class="pledge box"><span>帶回教室的牌</span><b>${card ? T.CARDS[card]?.name || T.CARDS.strike.name : '通過書塔就有'}</b></div><button class="pledge box" data-v="show" role="switch" aria-checked="${!!H.showSeat}"><span>在教室亮招時顯示我的座號<br><span class="label">關閉時，畫面只寫「一位同學」。</span></span><b>${H.showSeat ? '開' : '關'}</b></button>${st.length ? `<button class="pledge box" data-v="share"><span>把卡住的 ${st.length} 題帶到課堂，下次全班一起打<br><span class="label">課堂上不會說是誰卡住。</span></span><b>${H.share ? '帶去' : '不帶'}</b></button>` : ''}</div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="copy">複製</button><button class="btn box main" data-v="">完成</button></div></div>`, { esc: true, on: v => { if (v !== 'copy') return; const t = `${H.seat} 號 ${c}`; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('已複製'), () => toast('不能自動複製，請長按上面的碼')); return false; } });
    if (v === 'show') { H.showSeat = !H.showSeat; store(); return code(); }
    if (v === 'share') { H.share = !H.share; store(); return code(); }
    title();
  }

  async function opt() {
    const v = await ask(`<div class="panel" style="--w:34em"><h2>設定</h2><div class="form" style="margin-top:1em"><label class="field">配樂音量<input type="range" id="vm" min="0" max="1" step=".05" value="${H.music}"></label><label class="field">音效音量<input type="range" id="vs" min="0" max="1" step=".05" value="${H.sfx}"></label>${UI.intensity()}<button class="btn box" data-v="guide">重看戰鬥提示</button><button class="pledge box" data-v="quiet"><span>首頁顯示今天的三件事</span><b>${H.quiet ? '不顯示' : '顯示'}</b></button><div class="row"><button class="btn box small" data-v="intro">重看書塔的開頭</button>${key !== KEY ? '<button class="btn box small" data-v="logout">登出</button><button class="btn box small" data-v="erase">刪除雲端紀錄</button>' : '<button class="btn box small" data-v="wipe">清除全部進度</button>'}</div></div><div class="row center" style="margin-top:1.4em"><button class="btn box main" data-v="">完成</button></div></div>`, { esc: true, ready: () => { $('#vm').oninput = e => { H.music = +e.target.value; S.setVol('music', H.music); }; $('#vs').oninput = e => { H.sfx = +e.target.value; S.setVol('sfx', H.sfx); }; } });
    store();
    if (v === 'guide') {
      const { pack, affix, ...combat } = tips;
      await ask(`<div class="panel prep"><h2>戰鬥提示</h2>${Object.values(combat).map(line => `<p>${line}</p>`).join('')}<p><b>地圖上的敵人</b><br>${affix}<br>${pack}</p><button class="btn box" data-v="">返回</button></div>`, { esc: true });
      return opt();
    }
    if (v === 'intensity') { FX.setSoft(!UI.calm); return opt(); }
    if (v === 'quiet') { H.quiet = !H.quiet; store(); return opt(); }
    if (v === 'intro') await scene(TW.intro, {});
    if (v === 'logout') return leave(false);
    if (v === 'erase' && await sure('刪除雲端紀錄？', '刪除雲端的練習、牌組與天梯存檔並登出。班級名單、已送出的分數和這台裝置的紀錄會保留。下次登入會再同步。', '刪除並登出')) return leave(true);
    if (v === 'wipe' && owns(KEY) && await sure('清除全部進度？', '這台裝置的熟練度、牌庫、牌位、書塔紀錄和任務碼都會清掉，不能復原。', '清除')) { localStorage.removeItem(KEY); return location.reload(); }
    title();
  }
  const answer = q => (q.q.startsWith('【找錯字】') ? '錯字是「' : '正解是「') + q.o[q.a] + '」';
  async function wrong() {
    const l = les(), m = memOf(l), a = Object.keys(m).filter(q => m[q].w && l.qs[q]).sort((x, y) => m[x].b - m[y].b || m[y].w - m[x].w);
    await ask(`<div class="panel"><h2>${l.key}〈${l.title}〉錯過的題</h2>${a.length ? `<div class="review" style="max-height:62vh">${a.map(i => `<div class="box"><b>${esc(l.qs[i].q)}</b>　<span class="good-t">${esc(answer(l.qs[i]))}</span>${m[i].b >= 2 ? '　<span class="tag">熟練了</span>' : ''}<br><span>${esc(l.qs[i].n)}</span></div>`).join('')}</div>` : '<p class="lead">這一課還沒有錯過的題。</p>'}<div class="row center" style="margin-top:1em"><button class="btn box main" data-v="">返回</button></div></div>`, { esc: true }); title();
  }

  /* 戰鬥、奇遇與快練共用。時鐘以存檔中的絕對時間為準。 */
  const AUTO_NEXT = 7000; // 答對停這麼久就自動繼續；答錯要自己按，才會看解說
  function quiz(l, qi, who, clue, settle, state) {
    const battle = state && state === B, q = state?.q || l.qs[qi], pace = run?.pace || 0;
    const ord = state?.question?.ord || R.shuffle([0, 1, 2, 3], rnd);
    const off = state?.question?.off ?? (clue ? T.pick(ord.filter(x => x !== q.a), rnd) : -1);
    let clock;
    if (state) {
      const data = battle ? P.question(state, Date.now(), qi, q, pace, ord) : state;
      clock = data.clock ||= P.begin(Date.now(), q, pace);
      state.question = { ...state.question, qi, ord, off };
      save();
    }
    const timed = clock?.due != null;
    const foe = battle && T.intent(run, B), extra = foe && Math.ceil(T.CFG.bossWrong / foe.x);
    const warning = battle && run.v && T.FOES[B.foe].second && foe.a ? `<p class="warning">答錯，牠這回合${foe.x > 1 ? '每一下' : '攻擊'} +${extra}</p>` : '';
    const controls = state ? '<button class="btn box small" data-v="map">回地圖</button>' : '';
    const meter = timed ? `<div class="timer"><b></b><span><i></i></span><button class="btn box main" data-v="open">我讀完了</button></div>` : '';
    let done = false, right = false, t0 = 0, timer = 0, interval, shown = false;
    S.sfx('chalk');
    function update() {
      if (done || !owns(key)) return;
      const real = Date.now(), phase = clock ? P.state(clock, real) : 'open', now = clock?.seen ?? real; // 校時回撥時照校正後的時刻
      if (timed && document.hidden) save(); // 離開頁面時記下時刻，回來前把時鐘往回撥也算逾時
      const reading = phase === 'reading';
      if (timed) {
        const left = Math.max(0, (reading ? clock.open : clock.due) - now);
        const ratio = left / Math.max(1, reading ? clock.open - clock.at : clock.due - clock.open);
        $('.timer b').textContent = (reading ? '閱讀 ' : '作答 ') + Math.ceil(left / 1000) + ' 秒';
        $('.timer i').style.transform = `scaleX(${Math.min(1, ratio)})`;
        $('.timer').classList.toggle('short', !reading && ratio <= .3);
        $('.timer button').hidden = !reading;
      }
      if (!reading && !shown) {
        shown = true; $('#modal .opts').classList.remove('covered');
        if (clue) UI.signal('insight','−1',1,$('#modal .opt.cut'));
      }
      if (phase === 'late') submit(null, real);
    }
    return ask(`<div class="panel q"><div class="head"><span class="fr">${who}</span><span>${clue ? `<span class="tag" ${tip('慧眼', '刪去一個錯的選項', 1)}>${N('eye')}</span>` : firsts(l).includes(qi) ? `<span class="tag" ${tip('班上常錯的題', '', 1)}>${N('all')}${N('no')}</span>` : ''}</span>${controls}</div>${warning}<div class="stem box">${esc(q.q)}</div>${meter}<div class="opts${timed ? ' covered' : ''}">${ord.map((x, n) => `<button class="opt box ${x === off ? 'cut' : ''}" data-v="${x}" ${x === off ? 'disabled' : ''}><b>${n + 1}</b><span>${esc(q.o[x])}</span></button>`).join('')}</div><div id="after"></div></div>`, {
      ready: m => {
        update();
        if (timed && !done) {
          interval = setInterval(update, 60);
          document.addEventListener('visibilitychange', update);
        }
        if (state?.slow) m.querySelector('.head').insertAdjacentHTML('beforeend', badge('slow',1));
        digits(m, '.opt'); const p = onkeydown; onkeydown = e => { p(e); if (e.key === 'Enter' && done && !e.repeat && performance.now() - t0 > 350) { e.preventDefault(); const b = m.querySelector('[data-v=next]'); if (b) b.click(); } };
      },
      on: v => {
        if (!owns(key)) return false;
        if (done) return v === 'next';
        const real = Date.now(), late = clock && P.state(clock, real) === 'late', now = clock?.seen ?? real;
        if (late) { submit(null, real); return false; }
        if (v === 'map') return true;
        if (v === 'open') { P.reveal(clock, now); save(); update(); return false; }
        if (timed && (!shown || now < clock.open + 250)) return false;
        submit(v, now);
        return false;
      }
    }).then(v => {
      clearTimeout(timer); clearInterval(interval); document.removeEventListener('visibilitychange', update);
      return v === 'map' ? null : right;
    });
    function submit(v, now) {
      if (done) return;
      done = true; clearInterval(interval); t0 = performance.now();
      const late = v == null, was = lit(), context = { qi, day: day(), mem: memOf(l), now, clock };
      daily();
      right = !late && +v === q.a;
      const result = settle(right, context);
      if (state) {
        right = result.right; delete state.question;
        if (!right) {
          const mistakes = run.mistakes ||= [];
          if (!mistakes.some(x => x.q === q.q)) mistakes.push({ q: q.q, a: answer(q), n: q.n });
        }
      }
      if (battle) document.querySelectorAll('[data-state="slow"],[data-state="clue"]').forEach(el=>el.remove());
      if (qi != null) {
        const m0 = memOf(l)[qi], old = DY.FITS.old(m0, day());
        const m = T.learn(memOf(l), qi, right, day()); m.t = tick(m.t); delete m.atW; recent.push(qi);
        if (!m0) hit('fresh'); if (right) { if (old) hit('old'); } else hit('miss');
        if (right) { hit('right'); H.days[day()] = (H.days[day()] || 0) + 1; Object.keys(H.days).slice(0, -30).forEach(d => { delete H.days[d]; }); }
      }
      if (battle) checkpoint(); else if (state) save(); else store();
      $('#modal .timer')?.remove(); $('#modal [data-v=map]')?.remove();
      $('#modal .opts').classList.remove('covered');
      document.querySelectorAll('#modal .opt').forEach(e => { e.disabled = true; e.classList.remove('cut'); e.classList.add(+e.dataset.v === q.a ? 'good' : e.dataset.v === v ? 'bad' : 'fade'); }); S.sfx(right ? 'right' : 'wrong');
      if (right && !UI.calm) { const g = document.querySelector('.opt.good').getBoundingClientRect(); pt.burst(g.left + g.width / 2, g.top + g.height / 2, 30, { cols: ['#a8d694', '#f7f7f2', '#f2c94c'], v: 260, kind: 'star', r: 3 }); }
      sync(was || !lit());
      if (!was && lit()) { S.sfx('level'); toast('今天的燈亮了'); }
      const note = [late ? '時間到，' + answer(q) + '。' : '', q.n || (late ? '' : answer(q)), result?.heal ? `訂正回復 ${result.heal} 生命。` : ''].join('');
      $('#after').innerHTML = `<div class="note box"><span><strong class="good-t">${I(right ? 'ok' : 'no', right ? '' : 'bad-t')}</strong>${esc(note)}</span><button class="btn box main ${right ? 'auto' : ''}" data-v="next">繼續${right ? `<small>${AUTO_NEXT / 1000} 秒後自動</small>` : ''}</button></div>`; $('#after').scrollIntoView({ block: 'nearest' });
      if (right) timer = setTimeout(() => $('#modal [data-v=next]')?.click(), AUTO_NEXT);
    }
  }
  const next = (l, skip) => T.nextQ(memOf(l), l.qs.length, {
    run, allowed: run && P.filter(l.qs, run.pace), day: day(), first: firsts(l), recent, skip
  }, rnd);

  /* 快練：十題都答對過一次才結束，答錯的隔幾題再來。 */
  async function quick() {
    const l = les(), set = []; let ok = 0, one = 0, n = 0; while (set.length < Math.min(10, l.qs.length)) set.push(next(l, set)); daily(); DY.mix(H.daily, set, memOf(l), l.qs.length, firsts(l)); const all = set.length, line = set.map(q => ({ q, first: true })), k0 = T.known(memOf(l), l.qs.length);
    while (line.length) {
      const x = line.shift(), r = await quiz(l, x.q, `<b>快練</b>${N('ok', `${ok}／${all}`, 'quick-total')}${x.first ? '' : `<span class="tag" ${tip('再試一次', '', 1)}>${N('undo')}</span>`}`, false, correct => {
        store();
        if (correct) {
          const count = $('#modal .quick-total b');
          count.textContent = (ok + 1) + '／' + all; UI.pulse(count); S.sfx('step', { degree: ok + 3 });
        }
      }); n++;
      if (r) { ok++; if (x.first) one++; } else line.splice(Math.min(3, line.length), 0, { q: x.q, first: false });
      if (n % 5 === 0 && line.length && !await ask(`<div class="panel" style="--w:30em"><h2>完成 ${ok}／${all}</h2><div class="row center" style="margin-top:1em"><button class="btn box" data-v="">先到這裡</button><button class="btn box main" data-v="1">繼續</button></div></div>`, { ready: m => { const p = onkeydown; onkeydown = e => { p(e); if (e.key === 'Enter' && !e.repeat) m.querySelector('.main').click(); }; } })) { sync(); return title(); }
    }
    sync(); S.sfx('win'); for (let i = 0; i < 4; i++) setTimeout(() => pt.burst(innerWidth * rnd(), innerHeight * 0.3, 40, { kind: 'star', r: 4, v: 320, cols: ['#f2c94c', '#93c9e0', '#a8d694'] }), i * 200);
    const up = T.known(memOf(l), l.qs.length) - k0;
    const v = await ask(`<div class="panel" style="--w:40em"><h2>十題都答對了</h2><div class="stats" style="grid-template-columns:repeat(3,1fr)"><div><div class="num">${one}</div>第一次就對</div><div><div class="num">${all - one}</div>再試後答對</div><div><div class="num">${up > 0 ? '+' + up : 0}</div>新的熟練題</div></div>${H.daily.done && !H.quiet ? '<p class="lead">今天的份做完了，可以休息了。</p>' : ''}<div class="row center"><button class="btn box" data-v="">回首頁</button><button class="btn box main" data-v="${lit() && H.mission && H.seat ? 'code' : 'more'}">${lit() && H.mission && H.seat ? '看回報碼' : '再練十題'}</button></div></div>`, { esc: true });
    v === 'code' ? code() : v ? quick() : title();
  }

  /* 牌庫只記領取鍵。出戰與這一趟臨時拿到的牌分開。 */
  async function collect(k) {
    if (H.col.got[k] || !(V.clears(H).includes(k) || k === lampKey() && lit())) { if (!run) title(); return; }
    const cards = V.owned(H), owner = key === KEY ? (H.device ||= nonce()) : key.slice(KEY.length + 1);
    const offer = V.offer(H, A.rng(V.seed(H, owner, k))); store();
    const v = await ask(`<div class="panel"><h2>選一張牌</h2><p class="lead">${k.startsWith('lamp:') ? '今天的燈亮了' : '首次通過'} · 收進牌庫</p>
      <div class="hand pick3">${offer.map(id => {
        const c = cards[id], up = +(c?.n === 2);
        return `<div class="own">${cardOf({ id, up }, `data-v="${id}"`)}<span>${!c ? '新牌' : c.up ? '已加強' : up ? '加強　' + delta(id) : '第 2 張'}</span></div>`;
      }).join('')}</div><div class="row center"><button class="btn box" data-v="">稍後選</button></div></div>`, { esc: true, ready: m => digits(m, '.card') });
    if (v && V.claim(H, k, v)) {
      store(); sync(); UI.prize(v); toast(T.CARDS[v].name + '已收入牌庫');
    }
    if (!run) title();
  }
  async function edit() {
    const cards = V.owned(H), ids = V.deckOf(H).map(c => c.id);
    $('#toast').classList.remove('show');
    const v = await ask(`<div class="panel binder"><div class="row center"><h2>牌庫</h2><select id="filter" aria-label="篩選流派"><option value="">全部流派</option>${Object.entries(T.SCHOOLS).map(([k, d]) => `<option value="${k}">${d.name}</option>`).join('')}<option value="plain">中性</option></select></div>
      <div class="library scroll">${T.ORDER.map(id => {
        const c = cards[id], d = T.CARDS[id];
        return `<div data-school="${d.school || 'plain'}" class="slot ${c ? '' : 'unknown'}">
          ${cardOf({ id, up: c?.up || 0 }, c ? `data-v="+${id}" aria-label="加入${d.name}${c.up ? '，已加強' : ''}"` : 'disabled', c ? null : I('lock'))}
          ${c ? `<button class="btn box small" data-v="-${id}" aria-label="移出${d.name}" ${tip('出戰／擁有', '點一下移出一張')}></button>` : '<span>亮燈或首通</span>'}</div>`;
      }).join('')}</div>
      <div class="rack"><div id="lineup"></div><div class="row center"><button class="btn box" data-v="">返回</button><b id="count"></b><button class="btn box main" data-v="save">儲存</button></div>
      <p role="status" id="reason"></p></div></div>`, {
      esc: true, ready: m => {
        $('#filter').onchange = e => {
          const k = e.target.value;
          for (const el of m.querySelectorAll('.slot')) el.hidden = !!k && el.dataset.school !== k;
          m.querySelector('.library').scrollTop = 0;
        };
        m.drawDeck = () => {
          // 在副本上沿用出戰檢查，按儲存才更新牌組與時間。
          const error = V.setDeck({ col: { got: H.col.got } }, ids, 0);
          $('#count').textContent = `出戰 ${ids.length}／10`;
          $('#reason').textContent = error || '點牌加入，點下方出戰牌移出。';
          $('#reason').classList.toggle('bad-t', !!error);
          m.querySelector('[data-v=save]').disabled = !!error;
          $('#lineup').innerHTML = ids.map(id => `<button class="box" data-v="-${id}" aria-label="移出${T.CARDS[id].name}">${T.CARDS[id].name}</button>`).join('');
          for (const [id, c] of Object.entries(cards)) {
            const n = ids.filter(x => x === id).length;
            const minus = m.querySelector(`.slot [data-v="-${id}"]`);
            minus.disabled = !n; minus.textContent = `−　${n}／${c.n}`;
            minus.closest('.slot').classList.toggle('used', !!n);
            minus.previousElementSibling.setAttribute('aria-disabled', n === c.n);
          }
        };
        m.drawDeck();
      },
      on: v => {
        if (!v) return;
        if (v === 'save') {
          const error = V.setDeck(H, ids, Math.max(Date.now(), H.col.deckAt + 1));
          if (error) { toast(error); return false; }
          return;
        }
        const id = v.slice(1), i = ids.indexOf(id);
        if (v[0] === '-' && i >= 0) ids.splice(i, 1);
        if (v[0] === '+') {
          if (ids.filter(x => x === id).length >= cards[id].n) { $('#reason').textContent = '這張牌都已出戰。'; return false; }
          if (ids.length >= 10) { $('#reason').textContent = '出戰已滿，先移出一張牌。'; return false; }
          ids.push(id);
        }
        $('#modal').drawDeck(); return false;
      }
    });
    if (v) { store(); sync(); toast('已儲存，下趟出戰'); }
    title();
  }

  /* ---------- 書塔 ---------- */
  const NODE = { fight: ['atk', '戰鬥'], elite: ['skull', '強敵，打贏得到知識遺物'], rest: ['fire', '休息或加強一張牌'], event: ['q', '奇遇，不一定遇到什麼'], boss: ['star', '魔王'] };
  const slot = () => run.mode === 'ladder' ? 'rankRun' : 'run';
  const save = () => { H[slot()] = JSON.stringify(run); store(); };
  const expired = () => run.mode === 'ladder' && week() !== run.week;
  function mode() {
    $('#mode').hidden = false;
    $('#mode').textContent = run.mode === 'practice' ? '練習，不計牌位' : expired() ? '跨週，不計分' : '天梯';
  }
  const readRun = raw => typeof raw === 'string' ? JSON.parse(raw) : raw;
  function resume(raw) {
    run = T.clean(readRun(raw)); run.mode ||= 'practice'; foeL = L.find(l => l.key === run.lesson);
    H.l = L.indexOf(foeL); save(); map();
  }
  const limit = l => Math.min(T.CFG.maxLv, H.best[l.key] || 0);
  const relicInfo = k => `<p class="lead"><span class="relic">${Icons.thing(k)}</span> ${T.RELICS[k][1]}　${T.RELICS[k][2]}</p>`;
  const relicText = k => `<strong>${T.RELICS[k][1]}</strong><span>${T.RELICS[k][2]}</span><span class="lore">${T.RELIC_INFO[k].lore}</span>`;
  const viewRelic = (k, got = false) => ask(`<div class="panel prep treasure">
    <h2>${got ? '得到知識遺物' : '知識遺物'}</h2><div class="roll">${Icons.thing(k)}</div>${relicText(k)}
    <button class="btn box main" data-v="1">${got ? '收下' : '返回'}</button></div>`, { esc: true });
  async function catalog() {
    const keys = Object.keys(T.RELICS);
    for (;;) {
      const v = await ask(`<div class="panel prep"><h2>遺物圖鑑</h2><p class="lead">拿過 ${H.relics.length}／${keys.length}</p>
        <div class="catalog">${keys.map(k => `<button class="box ${H.relics.includes(k) ? '' : 'outline'}" data-v="${k}">${Icons.thing(k)}${T.RELICS[k][1]}</button>`).join('')}</div>
        <button class="btn box" data-v="">返回</button></div>`, { esc: true });
      if (!v) return title();
      await viewRelic(v);
    }
  }
  function discover() {
    const fresh = V.discover(H, run);
    if (fresh.length) (run.newRelics ||= []).push(...fresh);
  }
  const schoolName = k => T.SCHOOLS[k]?.name || '照我的牌組';
  const schoolIcon = k => I(({ bead: 'bead', stone: 'shield', ink: 'ink', quick: 'bolt' })[k] || 'card');
  const back = '<button class="btn box" data-v="">返回</button>';
  const tower = () => H.run ? resume(H.run) : depart(false);
  const ladder = () => H.rankRun ? resume(H.rankRun) : depart(true);
  async function depart(ranked, retry) {
    if (!retry && (ranked ? firstVisit() : !H.told)) {
      await scene(TW.intro, {}); H.told = true; store();
    }
    const info = weekly(), l = ranked ? L.find(x => x.key === info.lesson) : les();
    const last = retry || H.start, top = limit(l), dailyKey = ranked ? null : gift(day());
    let lv = Math.min(top, last?.lesson === l.key && (retry || last.top === top) ? last.lv : top); // 剛開新的一重就預設新的
    let pace = last?.pace || 0, school = last?.school || null, step = retry ? 3 : 1;
    const available = i => P.filter(l.qs, i).length > 0;
    if (!available(pace)) { pace = 0; step = 1; }
    const lost = Math.min(T.CFG.comebackMax, H.lost[l.key] || 0);
    for (;;) {
      if (step === 1) {
        const v = await ask(`<div class="panel prep start"><h2>${ranked ? '挑戰天梯' : '練習，不計分'}</h2>
          ${ranked ? `<p class="lead">${l.key}〈${l.title}〉</p>` : `<div class="row center">${L.map((x, i) => `<button class="btn box small ${l === x ? 'on' : ''}" data-v="c${i}">${x.key}〈${x.title}〉</button>`).join('')}</div>
          ${lost ? `<p>上次沒通過，生命多 ${lost * T.CFG.comeback} 點。</p>` : ''}${wonBy(l) ? `<p>全班的聲音，生命多 ${T.CFG.blessing} 點。</p>` : ''}`}
          <label class="row center" ${top ? '' : 'hidden'}>第幾重<select id="difficulty">${Array.from({ length: top + 1 }, (_, i) => `<option value="${i}" ${lv === i ? 'selected' : ''}>第 ${i + 1} 重</option>`).join('')}</select></label>
          <h3>作答時間</h3><div class="paces">${P.MODES.map((d, i) => `<button class="box" data-v="p${i}" aria-pressed="${pace === i}" ${available(i) ? '' : 'disabled'}><strong>${d.name}</strong>${d.seconds ? d.seconds + ' 秒' : '不限時'}${ranked ? `<b>×${d.mult}</b>` : ''}</button>`).join('')}</div>
          <p>${ranked ? '答對七成並通關，加成拿滿' : '今天練習加送知識遺物'}</p><p class="label">限時前會先給讀題時間</p>${ranked ? '' : relicInfo(dailyKey)}
          <div class="row center">${back}<button class="btn box ${last ? '' : 'main'}" data-v="go">選流派</button>${last ? `<button class="btn box main" data-v="same">${school ? '沿用' : ''}${schoolName(school)}</button>` : ''}</div></div>`,
        { esc: true, on: v => {
          lv = +$('#difficulty').value;
          if (v.startsWith('p')) {
            pace = +v.slice(1);
            document.querySelectorAll('.paces button').forEach((el, i) => el.setAttribute('aria-pressed', i === pace));
            return false;
          }
        } });
        if (!v) return title();
        if (v.startsWith('c')) { H.l = +v.slice(1); store(); return tower(); }
        step = v === 'same' ? 3 : 2;
      }
      if (step === 2) {
        const v = await ask(`<div class="panel prep start"><h2>起手流派</h2><p>換入這兩張牌，只用這一趟。</p>
          ${Object.entries(T.SCHOOLS).map(([k, d]) => `<button class="box option" data-school="${k}" data-v="${k}" aria-pressed="${school === k}"><span><strong>${schoolIcon(k)} ${d.name}</strong>${d.text}</span>
          ${d.pair.map(id => `<span class="sample"><i style="${cut(ART[id])}"></i>${T.CARDS[id].name}</span>`).join('')}</button>`).join('')}
          <div class="row center">${back}<button class="btn box" data-v="own" aria-pressed="${!school}">照我的牌組</button></div></div>`, { esc: true });
        if (!v) { step = 1; continue; }
        school = v === 'own' ? null : v;
      }
      const prefs = { lesson: l.key, pace, school, lv, top };
      const draft = ranked ? null : A.practice(l.key, lv, { school, pace, won: wonBy(l) }, H, rnd);
      const choices = ranked ? info.opening : [...new Set([...draft.opening, ...draft.pool])].filter(k => k !== dailyKey).slice(0, 3);
      const relic = await ask(`<div class="panel prep start"><h2>選一件知識遺物</h2>
        <p>第 ${lv + 1} 重　${P.MODES[pace].name}　${schoolName(school)}</p>
        ${choices.map(k => `<button class="box option relic-choice" data-v="${k}">${Icons.thing(k)}<span>${relicText(k)}</span></button>`).join('')}${back}</div>`, { esc: true });
      if (!relic) { step = 2; continue; }
      if (ranked && (info.week !== week() || info.lesson !== weekly().lesson)) { toast('本週天梯已更新'); return title(); }
      H.start = prefs; foeL = l;
      run = draft || A.newRun(info.week, info, lv, H, { school, pace, relic });
      if (draft) { run.opening = choices; T.addRelic(run, relic); T.addRelic(run, dailyKey); }
      discover(); save(); map(); sync();
      const notice = document.createElement('div');
      notice.className = 'gifts box';
      notice.innerHTML = run.relics.map(k => `<div>${Icons.thing(k)}<span>${relicText(k)}</span></div>`).join('');
      $('.chart').append(notice); S.sfx('reveal', 'rare');
      setTimeout(() => notice.remove(), 4200);
      if (T.has(run, 'cover')) showCover();
      return;
    }
  }
  async function board(w, el, compact = false) {
    const local = H;
    try {
      const rows = await C.board(w);
      if (local !== H || !el.isConnected || !placed()) return;
      if (compact) {
        const top = rows.slice(0, 3).map(x => `<span>${esc(x.no)}號 <b>${esc(x.score)}</b></span>`);
        el.innerHTML = `${I('rank')} ${top.join('') || '本週還沒有分數'} <span>›</span>`;
      } else {
        el.innerHTML = rows.map(x => `<div class="${x.no === C.seat ? 'mine' : ''}">${N('seat', x.no + ' 號')}${N('star', x.score)}</div>`).join('') || '本週還沒有分數';
      }
    } catch (_) { el.textContent = '暫時讀不到榜單'; }
  }
  const boardHTML = '<section class="board box"><h3>本週前 30%</h3><div id="scores">正在讀取…</div></section>';
  async function scores() {
    if (!placed()) return;
    await ask(`<div class="panel prep">${boardHTML}<button class="btn box" data-v="">返回</button></div>`,
      { esc: true, ready: () => board(week(), $('#scores')) });
    title();
  }
  async function details() {
    const { info, points, rank, last, best, l } = standings(), w = info.week;
    const next = A.weekly(w + 1, L.map(x => x.key)).relic, teaser = T.RELICS[next];
    const old = H.rankRun && readRun(H.rankRun), past = old && old.week !== w;
    await ask(`<div class="panel prep climb"><h2>${l.boss}之塔</h2>
      <p class="lead">${l.key}〈${l.title}〉　${N('up', 8)}</p>
      <div class="row center"><b>第 ${A.seasonWeek(w) + 1} 週，共 ${A.SEASON} 週</b><span class="label">上季牌位　${last?.name || '—'}</span></div>
      <div class="steps">${A.RANKS.map((name, i) => `<div class="${rank.i >= i ? 'lit' : ''} ${rank.i === i ? 'now' : ''}">${I('rank')}<b>${name}</b><small>${A.thresholds[i]}</small></div>`).join('')}</div>
      <div class="row center"><b>本季 ${points}</b><b class="tag">本週最高分 ${best}</b></div>
      <p>每週最高分最多計入牌位 2000 分，六週加總。榜單採計全分。<span class="tag" tabindex="0" ${tip('分數怎麼算', '每層 50 分。答對率 × 通過層數 × 50，通關再加剩餘生命比例 × 200。底分從第 1 重的一倍起，每重多 0.1 倍。限時答對超過四成開始加分，答對七成並通關，加成拿滿。')}>${I('q')}分數怎麼算</span></p>
      <div class="row center">本週三選一${info.opening.map(k => `<span>${Icons.thing(k)}${T.RELICS[k][1]}</span>`).join('')}</div>
      ${old ? `<p class="resume">${past ? '跨週了，這一趟可以打完，不計分。' : '進行中'}　${old.lesson}　第 ${old.lv + 1} 重　${N('up', resumeFloor(old) + '／8')}</p>` : ''}
      ${placed() ? boardHTML : ''}
      <p class="label">${I('book')} 下週的塔裡，阿籤藏了<span class="tag" tabindex="0" ${tip(teaser[1], teaser[2])}>${Icons.thing(next)}${teaser[1]}</span>。</p>
      <button class="btn box" data-v="">返回</button></div>`, {
      esc: true, ready: () => { if (placed()) board(w, $('#scores')); }
    });
    title();
  }
  function showCover() {
    UI.relic('cover');
    UI.signal('mend','+10',1,$('.f-me .hpbar'));
  }
  const relicHTML = () => `<div class="relics">${run.relics.map(k => `<button class="relic" data-r="${k}" ${tip(T.RELICS[k][1], T.RELICS[k][2], 1)}>${Icons.thing(k)}</button>`).join('')}</div>`;
  const hpHTML = (h, m, pack = 1) => `<div class="hpbar box" style="--h:${h / m}"><span><i class="lag"></i><i class="now"></i>${Array.from({ length: pack - 1 }, (_, i) => `<u style="left:${100 * (i + 1) / pack}%"></u>`).join('')}</span><b>${h}／${m}</b></div>`;
  /* 地圖的墨水筆線條。抖動由位置算出，重畫時不會變。座標是 300×620。 */
  const wob = (n, k = 1) => (Math.sin(n * 127.1 + k * 311.7) * 43758.5453 % 1) * k;
  function trail(x1, y1, x2, y2, kind, id) {
    const a = [x1 * 3, y1 * 6.2], b = [x2 * 3, y2 * 6.2], s = x1 * 7 + y1 * 3 + x2;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
    const from = 24, to = len - (y2 < 10 ? 42 : 24), at = (d, off) => `${(a[0] + ux * d - uy * off).toFixed(1)} ${(a[1] + uy * d + ux * off).toFixed(1)}`;
    const bend = wob(s, 5), d = `M${at(from, 0)}C${at(from + (to - from) * .35, bend)} ${at(from + (to - from) * .7, -bend)} ${at(to, wob(s + 1, 2))}`;
    return `<path d="${d}" class="${kind}" data-p="${id}"/>`;
  }
  function penRing(n) {
    const loop = (r, k) => { const p = Array.from({ length: 9 }, (_, i) => { const a = i * .785 + k, q = r + wob(n * 9 + i % 8 + k, 1.6); return [32 + Math.cos(a) * q, 32 + Math.sin(a) * q]; });
      return 'M' + p.map((v, i) => { if (!i) return v.map(z => z.toFixed(1)).join(' '); const a = (i - .5) * .785 + k; return `Q${(32 + Math.cos(a) * r * 1.085).toFixed(1)} ${(32 + Math.sin(a) * r * 1.085).toFixed(1)} ${v.map(z => z.toFixed(1)).join(' ')}`; }).join(''); };
    return `<svg class="pen" viewBox="0 0 64 64" aria-hidden="true"><path class="fill" d="${loop(27, n)}"/><path d="${loop(27.5, n)}"/><path class="thin" d="${loop(25.5, n + 2)}"/></svg>`;
  }
  const SCENERY = (() => {
    const at = f => (x, y, s) => f(x, y * 1.41, s);
    const hill = at((x, y, s) => `<path d="M${x - 17 * s} ${y}q${7 * s} ${-15 * s} ${11 * s} ${-19 * s}q${3 * s} ${2 * s} ${6 * s} ${9 * s}q${4 * s} ${-6 * s} ${7 * s} ${-5 * s}q${5 * s} ${6 * s} ${11 * s} ${15 * s}M${x - 5 * s} ${y - 16 * s}l${-2 * s} ${8 * s}M${x - 3 * s} ${y - 14 * s}l${1 * s} ${9 * s}M${x + 8 * s} ${y - 12 * s}l${1 * s} ${7 * s}M${x + 11 * s} ${y - 9 * s}l${2 * s} ${5 * s}"/>`);
    const pine = at((x, y) => `<path d="M${x} ${y}v-5M${x - 5} ${y - 5}l5-7 5 7zM${x - 4} ${y - 10}l4-7 4 7"/>`);
    const cloud = at((x, y) => `<path d="M${x - 14} ${y}c-5-1-4-7 1-7 1-6 9-7 11-2 5-3 10 1 8 5 5 0 5 5 0 5M${x - 6} ${y + 3}h17"/>`);
    const wave = at((x, y) => `<path d="M${x - 15} ${y}q4-6 8 0t8 0 8 0M${x - 9} ${y + 5}q4-6 8 0t8 0"/>`);
    return `<g class="scenery">${hill(15, 112, .8)}${hill(287, 172, .75)}${pine(11, 200)}${pine(19, 206)}${wave(20, 292)}${hill(286, 300, .8)}${pine(281, 348)}${pine(290, 354)}${cloud(99, 62)}${cloud(203, 70)}${wave(283, 236)}${hill(14, 392, .75)}${hill(102, 142, .7)}${hill(198, 142, .7)}${pine(98, 254)}${pine(202, 254)}${wave(100, 366)}${hill(200, 366, .7)}
      <g transform="translate(36 28)"><path d="M0-22 4-4 22 0 4 4 0 22-4 4-22 0-4-4zM0-22V22M-22 0H22M-11-11 11 11M11-11-11 11M-15 0a15 15 0 1 0 30 0a15 15 0 1 0-30 0"/><path class="solid" d="M0-22 4-4 0 0zM22 0 4 4 0 0zM0 22-4 4 0 0zM-22 0-4-4 0 0z"/></g></g>`;
  })();
  /* 鏡頭只移動紙面。接手時以當下的合成位移換算原生捲動，保留瀏覽器已捲的距離。 */
  function arrive(how) {
    const view = $('.atlas'), sheet = $('.map'), o = $('.node.open');
    if (!o) return;
    const chart = $('.chart'), last = [...sheet.querySelectorAll('.past.node')].pop();
    // 舞台從大廳搬到戰鬥位置後，WebGL 重新配尺寸會等 GPU。等鏡頭停穩再準備。
    function prepareStage() {
      (window.requestIdleCallback || (f => setTimeout(f, 200)))(() => {
        if (!chart.isConnected || chart.classList.contains('chosen') || getComputedStyle($('#stage')).opacity !== '0') return;
        window.FoeSkill?.prepare(foeL.key);
        if (boss.resize?.(true, run.floor === 6 || undefined)) requestAnimationFrame(prepareStage);
        else if (run.floor === 6) {
          UI.rehearse(foeL.key, foeL.boss, foeL.epithet);
          window.FoeSkill?.warm($('#app'), foeL.key);
        }
      });
    }
    const max = view.scrollHeight - view.clientHeight;
    const mid = e => sheet.offsetTop + e.offsetTop + e.offsetHeight / 2 - view.clientHeight / 2;
    const fresh = how === 2, step = sheet.offsetHeight * .126;
    // 靠近紙邊也留一小段上推的距離，上一格仍在畫面裡。
    const end = fresh ? max : Math.max(0, Math.min(max - (last && how ? step * .6 : 0), mid(o)));
    if (!how || FX.calm()) { view.scrollTop = end; prepareStage(); return; }
    const start = fresh ? 0 : Math.min(max, Math.max(end + step * .65, mid(last || o)));
    view.scrollTop = start;
    const delta = view.scrollTop - end;
    chart.classList.add(fresh ? 'unroll' : 'onward');
    const move = sheet.animate([
      { transform: 'translateY(0)' },
      { transform: 'translateY(0)', offset: fresh ? .23 : .08, easing: fresh ? 'cubic-bezier(.48,.02,.18,1)' : 'cubic-bezier(.32,0,.18,1)' },
      { transform: `translateY(${delta}px)` }
    ], { id: 'glide', duration: fresh ? 2060 : 860, fill: 'forwards' });
    // 第一次畫地圖會停頓。先停在首格，等影格恢復正常再起跑，等 100–450 ms。
    move.pause(); chart.classList.add('hold');
    const from = performance.now(); let prev = from, calmed = 0;
    (function settle() {
      requestAnimationFrame(() => {
        if (events.signal.aborted) return;
        const now = performance.now(); calmed = now - prev < 34 ? calmed + 1 : 0; prev = now;
        if ((calmed < 3 || now - from < 100) && now - from < 450) return settle();
        chart.classList.remove('hold'); move.play();
      });
    })();
    const events = new AbortController();
    function release(y) {
      events.abort(); move.cancel(); view.scrollTop = y;
      chart.classList.remove('unroll', 'onward', 'hold');
      prepareStage();
    }
    const stop = () => release(view.scrollTop - new DOMMatrix(getComputedStyle(sheet).transform).m42);
    for (const type of ['pointerdown', 'wheel', 'keydown', 'focusin', 'click']) {
      chart.addEventListener(type, stop, { capture: true, passive: true, signal: events.signal });
    }
    FX.reduced.addEventListener('change', stop, { signal: events.signal });
    move.onfinish = () => { if (!events.signal.aborted) release(end); };
    move.oncancel = () => { if (!events.signal.aborted) release(view.scrollTop); };
  }

  /* 用筆鋒輪廓裁出兩道筆跡。收筆的幾縷留白與主筆走同一個進度。 */
  const BRUSH = `<svg class="mark" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <clipPath id="ink-loop"><path d="M19 23 Q16 20 26 15 C54 -1 92 8 96 37 C101 67 70 93 37 92 C12 91 -1 72 6 49 C11 32 34 10 68 9 C39 14 16 31 10 50 C3 72 18 89 39 88 C68 86 94 63 89 38 C85 16 55 11 31 25 L22 30 25 26 18 29Z
        M8 46 Q22 9 76 7 Q25 12 8 46 M16 30 Q37 7 65 10 Q39 11 16 30 M51 93 Q86 86 96 56 Q87 88 51 93"/></clipPath>
      <clipPath id="ink-sweep"><path d="M50 9 C78 9 99 30 92 58 C85 87 39 98 15 79 C-5 63 8 29 39 16 Q67 3 97 15 Q68 6 40 18 C10 32 0 62 18 76 C42 94 81 82 88 57 C96 28 67 14 48 14Z
        M12 38 Q39 -1 92 11 Q39 1 12 38 M24 27 Q55 3 100 18 Q55 5 24 27 M30 88 Q67 101 88 69 Q68 103 30 88"/></clipPath>
    </defs>
    <path class="stroke" pathLength="1" clip-path="url(#ink-loop)" d="M14 28 C44 1 87 9 93 37 C99 68 67 92 37 91 C12 90 0 70 8 48 C18 21 46 8 79 8"/>
    <path class="stroke" pathLength="1" clip-path="url(#ink-sweep)" d="M45 11 C77 11 100 31 90 58 C81 88 40 98 16 77 C-7 56 24 -6 101 16"/>
  </svg>`;

  // 在首頁先繪一次紙、筆鋒、漸層與魔王的混色。用 Shadow DOM 隔離按鈕和 clipPath 的 id。
  function prepareMap() {
    const lobby = $('.lobby');
    if (!lobby || document.hidden) return;
    const lesson = (H.run && readRun(H.run).lesson) || (H.rankRun && readRun(H.rankRun).lesson) || les().key;
    const sample = document.createElement('div');
    sample.className = 'warm'; sample.inert = true;
    const root = sample.attachShadow({ mode: 'closed' });
    root.innerHTML = `<link rel="stylesheet" href="style.css">
      <style>
        .map{width:16em;height:22em;margin:3em 1em}
        .unroll .map{animation:none}
        .unroll .map::after{animation:none;transform:translateY(62%)}
        .map *,.map *::before{animation:none!important}
      </style>
      <div class="unroll"><div class="map"><div class="paper"></div>
        <svg class="route" viewBox="0 0 300 620" preserveAspectRatio="none">${SCENERY}${trail(18, 50, 50, 37.4, 'way', 0)}</svg>
        <div class="node boss" style="left:50%;top:18%"><span class="token">${penRing(0)}<span class="beast" style="${cut(ART['b' + lesson])}"></span></span></div>
        <div class="node open" style="left:30%;top:53%"><span class="token">${penRing(1)}${Icons.inked('fight')}</span>${BRUSH}</div>
      </div></div>`;
    lobby.append(sample);
    const bg = new Image(); bg.src = ART['bg' + lesson];
    bg.decode().catch(() => {});
    setTimeout(() => sample.remove(), 800);
  }

  /* 到黑幕蓋滿才交棒給 enter。取消、換分頁、跳過共用一個出口。 */
  async function travel(c) {
    const node = $(`.node.open[data-n="${c}"]`), chart = $('.chart'), view = $('.atlas');
    if (!node) return;
    const calm = FX.calm(), r = node.getBoundingClientRect(), v = view.getBoundingClientRect();
    if (!calm && (r.top < v.top || r.bottom > v.bottom)) node.scrollIntoView({ block: 'center', behavior: 'instant' });
    const b = node.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const veil = document.createElement('div'), events = new AbortController(), list = [];
    veil.className = 'veil'; document.body.append(veil);
    const play = (el, frames, duration, delay = 0, easing = 'linear') =>
      list.push(el.animate(frames, { duration, delay, easing, fill: 'both' }));
    const black = calm ? 120 : 1010;
    let sound, timer, ink, completed = false;
    try {
      if (!calm) {
        chart.classList.add('chosen'); node.classList.add('picked');
        const way = run.fight || run.stop ? null : $(`[data-p="${run.floor}-${run.col}-${c}"]`);
        const draw = [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }];
        if (way || run.floor < 0) {
          ink = way ? way.cloneNode() : document.createElementNS('http://www.w3.org/2000/svg', 'path');
          if (!way) {
            const cx = parseFloat(node.style.left) * 3;
            ink.setAttribute('d', `M${cx - 7} 628q9 -6 7 -25`);
          }
          ink.setAttribute('class', 'past'); ink.setAttribute('pathLength', 1);
          ink.style.strokeDasharray = '1 1'; (way?.parentNode || $('.route')).append(ink);
          play(ink, draw, 275, 0, 'cubic-bezier(.42,0,.22,1)');
        }
        S.sfx('card');
        const t = ink ? 170 : 45;
        node.insertAdjacentHTML('beforeend', BRUSH);
        const [first, second] = node.querySelectorAll('.stroke');
        play(first, draw, 324, t, 'cubic-bezier(.36,.04,.28,1)');
        play(second, draw, 265, t + 206, 'cubic-bezier(.2,.05,.24,1)');
        play(node, [
          { transform: 'scale(1)', easing: 'ease-in-out' },
          { transform: 'scale(.91)', offset: .29, easing: 'cubic-bezier(.2,.72,.24,1)' },
          { transform: 'scale(1.24)', offset: .58, easing: 'ease-in-out' },
          { transform: 'scale(1.08)', offset: .84, easing: 'ease-out' },
          { transform: 'scale(1.12)' }
        ], 405, t + 166);
        sound = setTimeout(() => S.sfx('land'), t + 300);
        chart.style.transformOrigin = `${x}px ${y}px`;
        const zoom = `translate(${innerWidth / 2 - x}px,${innerHeight / 2 - y}px) scale(2.16)`;
        play(chart, [{ transform: 'none' }, { transform: zoom }], 485, 525, 'cubic-bezier(.55,.01,.86,.5)');
        play($('#mode'), [{ opacity: 1 }, { opacity: 0 }], 180, 525);
      }
      play(veil, [{ opacity: 0 }, { opacity: 1 }], calm ? black : 266, calm ? 0 : 744, 'ease-in');
      const skip = new Promise(resolve => {
        const opts = { capture: true, signal: events.signal };
        addEventListener('pointerdown', resolve, opts);
        document.addEventListener('visibilitychange', resolve, opts);
        FX.reduced.addEventListener('change', resolve, opts);
        timer = setTimeout(resolve, black + 350);
        if (document.hidden) resolve();
      });
      // 等瀏覽器送出全黑的影格，再同步建房間。背景頁沒有 rAF，也能由 skip 結束。
      const complete = Promise.all(list.map(a => a.finished)).then(() =>
        new Promise(resolve => requestAnimationFrame(() => resolve(true))));
      completed = await Promise.race([complete, skip.then(() => false)]);
    } catch (e) {
      if (e.name !== 'AbortError') console.warn('地圖轉場', e);
    } finally {
      events.abort(); clearTimeout(timer); clearTimeout(sound);
      veil.style.opacity = '1'; veil.style.pointerEvents = 'none';
      list.forEach(a => a.cancel());
      chart.classList.remove('chosen'); chart.style.transformOrigin = '';
      node.classList.remove('picked'); node.querySelector('.mark')?.remove(); ink?.remove();
      const fade = veil.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 32, duration: calm || !completed ? 120 : 255, fill: 'both' });
      fade.onfinish = fade.oncancel = () => veil.remove();
    }
  }
  function nodeLabel(n) {
    if (!n.foe || !['fight', 'elite'].includes(n.type)) return '';
    const mark = [n.type === 'elite' && '菁英', T.AFFIXES[n.affix]].filter(Boolean).join(' · ');
    return `<span class="node-name">${T.FOES[n.foe].name}${n.pack > 1 ? ' ×' + n.pack : ''}${mark ? `<b>${mark}</b>` : ''}</span>`;
  }
  function map() {
    clearMob();
    $('#screen').before($('#stage'));
    mode(); UI.heat(0); B = null; S.music('tower'); pt.setAmbient(null); $('#stage').classList.add('off'); $('#bg').style.cssText = cut(ART['bg' + foeL.key]) + ';opacity:.4';
    const pending = run.fight || run.stop;
    const nextFloor = pending ? run.floor : run.floor + 1, open = pending ? [run.col] : T.choices(run), X = (f, c) => f === 7 ? 50 : 18 + 32 * c, Y = f => f === 7 ? 6 : 94 - f * 12.6, path = run.path || [];
    let lines = '', active = '';
    run.map.forEach((row, f) => row.forEach((n, c) => n.to.forEach(t => {
      const next = !pending && f === run.floor && c === run.col;
      const kind = path[f] === c && path[f + 1] === t ? 'past' : next ? 'way next' : 'way';
      const line = trail(X(f, c), Y(f), X(f + 1, t), Y(f + 1), kind, `${f}-${c}-${t}`);
      if (next) active += line; else lines += line;
    })));
    const route = paths => `<svg class="route" viewBox="0 0 300 620" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
    $('#screen').innerHTML = `<main class="h-main chart"><div class="f-top"><div><h2>第 ${run.lv + 1} 重　${N('up', `${run.floor + 1}／8`)}</h2></div>${relicHTML()}</div><div class="f-me">${hpHTML(run.hp, run.max)}<button class="btn box small" data-a="deck" ${tip('牌組', '', 1)}>${N('card', run.deck.length)}</button><button class="btn box small" data-a="home" ${tip('先離開', '進度會留著', 1)}>${I('home')}</button></div>
      <div class="atlas"><div class="map"><div class="paper" aria-hidden="true"></div>${route(SCENERY + lines)}${active ? route(active) : ''}<span class="place" aria-hidden="true">${foeL.boss}之塔</span>${run.map.map((row, f) => row.map((n, c) => `<button class="node ${n.type} ${path[f] === c && f !== nextFloor ? 'past' : ''} ${f === nextFloor && open.includes(c) ? 'open' : ''}" style="left:${X(f, c)}%;top:${Y(f)}%;--i:${c}" ${f === nextFloor && open.includes(c) ? `data-n="${c}"` : 'disabled'} ${tip(NODE[n.type][1], `第 ${f + 1} 層`, 1)}><span class="token">${penRing(f * 3 + c)}${n.type === 'boss' ? `<span class="beast" style="${cut(ART['b' + foeL.key])}"></span>` : Icons.inked(n.type)}</span>${nodeLabel(n)}</button>`).join('')).join('')}</div></div>
      <div class="row center">${!pending && T.has(run, 'oldmap') && run.jumps ? `<span>下一層任一格，剩 ${run.jumps} 次</span>` : ''}${pending ? `<button class="btn box main" data-n="${run.col}">${run.fight?.over ? '看結果' : run.fight ? '繼續這場戰鬥' : '繼續這一層'}</button>` : ''}${run.fight?.over ? '' : '<button class="btn box small" data-a="quit">放棄這一趟</button>'}</div></main>`;
    arrive(pending ? 0 : nextFloor ? 1 : 2);
    const chart = $('.chart');
    (window.requestIdleCallback || setTimeout)(() => {
      if (chart.isConnected) prepareElites(open.map(c => run.map[nextFloor][c].foe));
    });
  }
  async function quit() { if (!await sure('放棄這一趟？', '答過的題和熟練度都會留著。', '放棄')) return; H[slot()] = null; store(); sync(); title(); }
  /* 戰鬥中重新開啟時，從地圖回到同一格，沿用手牌、墨和敵人的生命。 */
  async function enter(c) {
    $('.gifts')?.remove();
    const dest = run.map[run.fight || run.stop ? run.floor : run.floor + 1][c];
    if (dest.pack > 1) companion(dest.foe);
    busy = true; await travel(c);
    if (!owns(key)) return;
    mode(); pt.setAmbient(foeL.ambient);
    if (!run.fight && !run.stop) {
      if (!T.move(run, c)) { busy = false; return map(); }
      (run.path ||= []).push(c);
    }
    const n = run.map[run.floor][run.col];
    if (n.type !== 'rest' && n.type !== 'event') return fight(n);
    const r = run.mode === 'ladder' ? A.cell(run, 4) : rnd;
    if (n.type === 'rest') run.stop ||= { kind: 'rest' };
    else E.start(run, r, A.event(run, run.v ? E.ids : E.ids.slice(0, 3)));
    save(); S.music(n.type === 'rest' ? 'rest' : 'tower');
    if (n.type === 'rest') await rest();
    else if (run.stop && !await event(run.stop, r)) return;
    finishStop(); busy = false; map();
  }
  function finishStop() {
    delete run.stop; hit('up'); save();
  }
  function cardOf(c, attrs, face, reason) {
    const d = T.CARDS[c.id], k = d.school || 'plain', gunk = c.id === 'gunk';
    const rarity = ['', '', 'rare', 'legend'][T.RARITY[c.id]] || '';
    const art = gunk ? `<div class="art blot">${I('ink')}</div>` : `<div class="art" style="${cut(ART[c.id])}"></div>`;
    const label = T.SCHOOLS[k]?.name || '中性';
    return `<button class="card tower-card ${rarity}" data-school="${k}" ${attrs} ${tip(d.name + ' · ' + label, T.text(c))}>
      ${gunk ? '' : `<span class="cost">${d.cost}</span>`}<span class="lv">${c.up ? I('up') : ''}</span>
      <span class="band">${schoolIcon(k)}<span>${label}</span></span>${art}<h4>${d.name}</h4>
      <p class="ef">${face ?? esc(T.text(c))}</p>${reason ? `<span class="why">${reason}</span>` : ''}</button>`;
  }
  const showDeck = () => ask(`<div class="panel" style="--w:70em"><h2>這一趟的牌組</h2><div class="hand pick3 scroll">${run.deck.map(c => cardOf(c, 'disabled')).join('')}</div><div class="row center"><button class="btn box main" data-v="">返回</button></div></div>`, { esc: true });
  /* 加強前後的數字，例：6 → 9 */
  const delta = id => { const [a, b] = T.CARDS[id].n, u = id === 'proxy' ? '%' : ''; return `<span class="delta" aria-label="從 ${a}${u} 變成 ${b}${u}">${a}${u}<i>→</i><b>${b}${u}</b></span>`; };
  /* 同名、同等級只列一次，送回原牌組索引。 */
  async function pickDeck(action) {
    const upgrade = action === 'upgrade', list = run.deck.filter(c => !c.loan && (!upgrade || !c.up));
    const label = { upgrade: '加強', remove: '移除', copy: '複製', replace: '換掉' }[action];
    if (!list.length) { toast('沒有能選的牌'); return null; }
    const groups = new Map(list.map(c => [c.id + (c.up ? '+' : ''), c]));
    if (!upgrade) {
      const v = await ask(`<div class="panel" style="--w:70em"><h2>${label}哪一張？</h2><div class="hand pick3 scroll">
        ${[...groups.values()].map(c => cardOf(c, `data-v="${run.deck.indexOf(c)}"`)).join('')}</div><div class="row center">${back}</div></div>`, { esc: true });
      return v === '' ? null : +v;
    }
    const ids = [...groups.keys()];
    for (;;) {
      const id = await ask(`<div class="panel" style="--w:70em"><h2>加強哪一張？</h2><p class="lead">點一張牌，先看加強後的效果</p><div class="hand pick3 scroll">${ids.map(id => {
        const n = list.filter(c => c.id === id).length;
        return `<div class="own">${cardOf({ id, up: 0 }, `data-v="${id}"`)}${delta(id)}${n > 1 ? `<small>有 ${n} 張，加強其中 1 張</small>` : ''}</div>`;
      }).join('')}</div><div class="row center"><button class="btn box" data-v="">不要了</button></div></div>`, { esc: true });
      if (!id) return null;
      const side = up => `<div class="own ${up ? 'after' : ''}"><h3>${up ? '加強後' : '現在'}</h3>${cardOf({ id, up }, 'disabled')}<p>${T.CARDS[id].text(`<b>${T.CARDS[id].n[up]}</b>`)}</p></div>`;
      const ok = await ask(`<div class="panel" style="--w:46em"><h2>加強「${T.CARDS[id].name}」</h2><div class="versus pick3">${side(0)}<i aria-hidden="true">→</i>${side(1)}</div><p class="lead">只在這一趟有效</p><div class="row center"><button class="btn box" data-v="">換一張</button><button class="btn box main" data-v="1">加強這張</button></div></div>`, { esc: true });
      if (!ok) continue;
      return run.deck.indexOf(groups.get(id));
    }
  }
  async function rest() {
    const both = T.has(run, 'firefly'), can = run.deck.some(c => !c.loan && !c.up);
    for (;;) {
      const n = Math.round(run.max * T.CFG.rest);
      const v = await ask(`<div class="panel" style="--w:46em"><h2>樓梯間的燈</h2><p class="lead">${N('heart', `${run.hp}／${run.max}`)} ${both ? '囊螢讓你休息也能磨墨' : ''}</p>
        <div class="cols pick"><button class="bet box" data-v="h">${I('fire')}<h3>休息</h3>${N('heart', '+' + n)}${both && can ? '，自動加強一張' : ''}</button>
        <button class="bet box" data-v="u" ${can ? '' : 'disabled'}>${I('ink')}<h3>磨墨</h3>加強一張牌${both ? '，回 ' + n + ' 生命' : ''}</button></div></div>`, { ready: m => digits(m, '.bet') });
      const i = v === 'u' ? await pickDeck('upgrade') : undefined;
      if (i === null) continue;
      const result = T.rest(run, i);
      if (result.heal) UI.signal('mend', '+' + result.heal, 1, $('.f-me .hpbar'));
      if (result.upgrade) { S.sfx('level'); toast(T.CARDS[result.upgrade.id].name + '已加強'); }
      return;
    }
  }
  const scenes = { page: 's_page', box: 'lock', wall: 's_sig', riddle: 'lamp', again: 'undo', glyph: 's_book',
    pool: 'dab', copyist: 'jot', swap: 'swap', tea: 'fire', borrow: 'ticket', doors: 'e_screen' };
  async function event(stop, r) {
    const d = E.EVENTS[stop.kind], art = scenes[stop.kind];
    const context = () => ({ qs: foeL.qs, mem: memOf(foeL), day: day(), now: Date.now(), first: firsts(foeL), recent });
    while (!stop.done) {
      const need = stop.need;
      if (need === 'fight') { fight(stop.node); return false; }
      if (need === 'choice') {
        const choices = d.options(run);
        if (choices.every(o => o.disabled)) { toast('沒有能改的牌了'); return true; }
        const v = await ask(`<div class="panel prep encounter"><div class="illustration" style="${cut(ART[art])}">${ART[art] ? '' : I(art)}</div>
          <h2>${d.title}</h2><p>${d.text}</p><p>${N('heart', run.hp + '／' + run.max)}${stop.level ? '　已答對 ' + stop.level + ' 題' : ''}</p>
          ${choices.map(o => `<button class="bet box" data-v="${o.id}" ${o.disabled ? 'disabled' : ''}><strong>${o.label}</strong>${o.effect}</button>`).join('')}</div>`,
        { ready: m => digits(m, '.bet') });
        d.apply(run, v, r, context());
      } else if (need === 'quiz') {
        const ok = await quiz(foeL, stop.qi, `<b>${d.title}</b>`, false, (right, ctx) => {
          E.resolve(run, right, r, ctx); return stop.answer;
        }, stop);
        if (ok === null) { busy = false; map(); return false; }
      } else if (need === 'reward') {
        await reward(stop.reward, stop, r);
      } else if (need === 'relicSwap') {
        const k = await ask(`<div class="panel prep"><h2>換入知識遺物</h2>${relicInfo(stop.relic)}
          <h3>交出哪一件？</h3>${run.relics.map(k => `<button class="box option" data-v="${k}">${Icons.thing(k)}<span>${relicText(k)}</span></button>`).join('')}${back}</div>`, { esc: true });
        if (k) E.resolve(run, k, r); else stop.need = 'choice';
      } else {
        const i = await pickDeck(need === 'upgrade' ? need : stop.action);
        if (i != null) E.resolve(run, i, r);
        else if (stop.kind === 'glyph') return true;
        else stop.need = 'choice';
      }
      discover(); save();
    }
    const { relic, heal, max, cost, cards, card, empty } = stop.result;
    if (relic) { S.sfx('reveal', 'rare'); await viewRelic(relic, true); }
    if (heal) UI.signal('mend', '+' + heal, 1, $('.f-me .hpbar'));
    const note = [empty && '這課沒有合適的題目', max && '最大生命 +' + max, cost && '生命 −' + cost,
      cards && '已加強 ' + cards.map(c => T.CARDS[c.id].name).join('、'),
      card && !stop.reward && ({ copy: '已複製', remove: '已移除' }[stop.action] || '已加強') + T.CARDS[card.id].name].filter(Boolean);
    if (note.length) toast(note.join('，'));
    return true;
  }
  async function reward(cs, stop, r) {
    const leading = T.leading(run), loan = stop?.action === 'loan';
    for (;;) {
      const v = await ask(`<div class="panel"><h2>${loan ? '借一張，下場打完歸還' : '選一張牌'}</h2>
        ${stop?.action === 'rare' ? '<p class="lead">拿牌失去 5 生命，最少留 1 點。</p>' : ''}
        <div class="hand pick3 rewards">${cs.map((c, i) => `<div class="own">
          <span>${T.CARDS[c.id].school === leading ? '你的流派' : ''}</span>${cardOf(c, `data-v="${i}"`)}
          ${loan ? '' : `<button class="btn box small" data-v="replace${i}">換掉一張</button>`}</div>`).join('')}</div>
        <div class="row center"><button class="btn box" data-v="no">${I('skip')}跳過</button></div></div>`,
      { ready: m => { S.sfx('card'); digits(m, '.card'); } });
      const swap = v.startsWith('replace'), i = v === 'no' ? -1 : +(swap ? v.slice(7) : v);
      const replace = swap ? await pickDeck('replace') : undefined;
      if (replace === null) continue;
      if (stop) E.resolve(run, i, r, { replace });
      else {
        if (i >= 0 && !T.take(run, cs[i], replace)) continue;
        delete run.fight;
      }
      save();
      if (i >= 0) UI.prize(cs[i].id);
      return;
    }
  }
  /* ---------- 戰鬥 ---------- */
  const seenSkills = new WeakMap();
  const TINT = { ink: '#93c9e0', worm: '#c9d39a', paper: '#e8dcc0' };
  const tones = { lock: '#ff8a3c', screen: '#3fd98a', eater: '#a66bff', mute: '#ff5a5a' };
  const pairs = new Map(), silhouettes = new Map();
  let loadingElites;
  async function decoded(src) {
    const im = new Image();
    im.src = src; await im.decode();
    return im;
  }
  // 地圖閒置才抓檔案。開打只取已解碼的一對，慢線也不等圖。
  async function prepareElites(foes) {
    loadingElites ||= new Promise(resolve => {
      const script = document.createElement('script');
      script.src = 'elite.js';
      script.onerror = () => { script.remove(); loadingElites = null; resolve(null); };
      script.onload = () => window.ELITE ? resolve(window.ELITE) : script.onerror();
      document.head.append(script);
    });
    const art = await loadingElites;
    if (!art) return;
    // 只解碼目前能走到的菁英，避免八張大圖在手機上搶同一段轉場時間。
    for (const id of foes) {
      if (!T.ELITE.includes(id) || pairs.has(id)) continue;
      pairs.set(id, null);
      Promise.all([1, 2].map(i => decoded(art[id + '_' + i])))
        .then(pair => pairs.set(id, pair)).catch(() => pairs.delete(id));
    }
  }
  // 同伴只去一次黑底，保留深色線條，用透明度柔化邊緣。
  function companion(id) {
    if (!silhouettes.has(id)) silhouettes.set(id, decoded(RAW['e_' + id]).then(im => {
      const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d');
      const w = sheet.width = sheet.height = Math.min(480, im.naturalWidth);
      ctx.drawImage(im, 0, 0, w, w);
      const pic = ctx.getImageData(0, 0, w, w), d = pic.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i + 3] = (d[i] - 5) * 6;
        d[i] *= .75; d[i + 1] *= .79; d[i + 2] *= .82;
      }
      ctx.putImageData(pic, 0, 0);
      return sheet;
    }).catch(() => { silhouettes.delete(id); }));
    return silhouettes.get(id);
  }
  function clearMob() {
    const stage = $('#stage');
    stage.classList.remove('mob', 'champ');
    stage.style.removeProperty('--tone');
    delete stage.dataset.pack;
    stage.querySelectorAll('.mate').forEach(el => el.remove());
  }
  function stageMob(id, elite) {
    const stage = $('#stage');
    stage.classList.add('mob');
    if (elite) {
      stage.classList.add('champ');
      stage.style.setProperty('--tone', tones[id]);
    }
    if (B.pack <= 1 || !B.pack) return;
    stage.dataset.pack = B.pack;
    for (let i = 1; i < T.alive(B); i++) {
      const mate = document.createElement('div'), sprite = document.createElement('canvas');
      mate.className = 'mate'; mate.dataset.slot = i;
      mate.append(sprite); stage.insertBefore(mate, $('#boss'));
      companion(id).then(sheet => {
        if (!sheet || !mate.isConnected) return;
        sprite.width = sprite.height = sheet.width;
        sprite.getContext('2d').drawImage(sheet, 0, 0);
      });
    }
  }
  // 亮相時的一句特性，要和 tower.js 的招式一致
  const habits = {
    ink: '有攻有守，出手穩定', worm: '一次咬兩下，還會變強', paper: '會護身，也會害你少抽牌',
    moth: '會往牌堆裡塞墨團', mirror: '會架起反震，連打要小心', strip: '護甲很多，攻擊不重',
    gust: '一次連打三下', candle: '每回合都變強，要快點打倒',
    lock: '護甲厚，出手重', screen: '護甲和反震一起來', eater: '會吃你的墨，還會回血', mute: '先蓄力，下一招是重擊'
  };
  async function fight(n) {
    busy = true; const id = n.foe || foeL.key, big = !n.foe; B = run.fight || T.newFight(run, id, rnd, n); sel = -1;
    const elite = T.ELITE.includes(id);
    S.music(big ? run.fight ? 'boss' : 'off' : elite ? 'elite' : 'tower');
    const img = big ? RAW['b' + id] : RAW['e_' + id] || RAW['b' + foeL.key];
    B.tint = tones[id] || TINT[id] || foeL.tint;
    if (!big) { window.FoeSkill?.cancel(); stageMob(id, elite); }
    boss.load(img, B.tint, big, big ? id : null, pairs.get(id));
    $('#screen').innerHTML = ''; ui(); $('#stage').classList.remove('off'); UI.heat(B.streak);
    if (!seenSkills.has(B)) seenSkills.set(B, new Set());
    const ready = Promise.all([big && window.FoeSkill?.warm($('#app'), id), !B.over && UI.drill?.()]);
    if (run.fight) {
      if (B.over) return B.over === 'win' ? won() : lost();
      if (B.asking) return turn();
      const mine = B; await Promise.race([ready, wait(900)]); // 續戰沒有開場橫幅，先備妥再讓人出牌
      if (B !== mine) return;
      busy = false; return ui();
    }
    B.asking = true; checkpoint();
    if (big) { await UI.entrance(id, foeL.boss, foeL.epithet); S.music('boss'); }
    else {
      const met = H.met ||= {}, brief = met[id]; met[id] = 1; store();
      const count = T.alive(B);
      const habit = count > 1 && ['worm', 'gust'].includes(id) ? '每隻各打一下，打倒一隻就少一下' : habits[id];
      await UI.meet(T.FOES[id].name + (count > 1 ? '　×' + count : ''), habit, { elite: elite && id, brief });
    }
    return turn();
  }
  const affixes = { thick: '開場有 8 護甲。', barb: '每被攻擊牌打一下，反震 1 點。', hasty: '攻擊加 2，生命少 15%。', sip: '每第 3 回合少 1 墨。', mend: '每回合回 3 生命。' };
  const tips = {
    pack: '成群的怪共用血條，打掉一格就倒一隻，也少挨一下。',
    beads: '珠最多存 8 顆，答錯剩一半。打贏拿到「傾珠」，就能一次打出去。',
    stain: '墨痕在敵人行動前直接扣血，扣完少 1 層。',
    saved: '保留護盾會帶到下回合，最多留 20 點。',
    reflect: '有反震時，攻擊牌每打一下，你也會扣血。',
    affix: '敵人名字旁的詞綴會改變招式，點它看說明。'
  };
  const uses = school => run.deck.some(c => T.CARDS[c.id].school === school);
  const hasBeads = () => B.beads || run.deck.some(c => ['string', 'clasp', 'pour', 'pearl'].includes(c.id));
  function explain() {
    const shown = H.guide ||= {};
    const marks = { pack: B.pack > 1, beads: hasBeads(), stain: uses('ink') || B.stain, saved: B.keep || B.saved || T.has(run, 'tile'),
      reflect: B.affix === 'barb' || B.thorns || T.intent(run, B).t, affix: B.affix };
    const fresh = Object.keys(marks).filter(k => marks[k] && !shown[k]).slice(0, 2); // 一次最多兩條，其餘下回合再說
    if (!fresh.length) return;
    fresh.forEach(k => { shown[k] = true; });
    $('#guide').innerHTML = fresh.map(k => `<p>${tips[k]}</p>`).join('');
    store();
  }
  const say = m => [m.a && `攻擊 ${m.a}${m.x > 1 ? ' × ' + m.x : ''}`, m.d && `護甲 +${m.d}`,
    m.s && `之後攻擊 +${m.s}`, m.h && `回復 ${m.h}`, m.w && '下回合少抽一張', m.g && `塞 ${m.g} 張墨團`,
    m.e && `下回合少 ${m.e} 墨`, m.t && `反震 ${m.t}`, m.c && '蓄力，下一招是重擊'].filter(Boolean).join('，');
  const plan = m => [m.a && N('atk', m.a + (m.x > 1 ? '×' + m.x : '')), m.d && N('shield', m.d),
    m.s && '變強 +' + m.s, m.h && '回血 +' + m.h, m.w && '下回合少抽 1 張', m.g && '墨團 +' + m.g,
    m.e && '下回合墨 −' + m.e, m.t && '將反震 ' + m.t, m.c && '蓄力，下一招是重擊'].filter(Boolean).join(' ');
  const states = {
    block: ['shield','護盾','本回合可抵擋的傷害'],
    str: ['atk','鼓舞','這場戰鬥攻擊牌的額外傷害','+'],
    streak: ['ok','連續答對','答錯時歸零'],
    clue: ['eye','慧眼','下一題刪去一個錯的選項'],
    slow: ['draw','少抽','下一回合少抽一張','−'],
    eb: ['shell','護甲','先擋住傷害，穿石可貫穿'],
    es: ['fire','強化','之後每段攻擊增加的傷害','+'],
    half: ['skull','替身','本回合敵人的攻擊降低','−']
  };
  function badge(key,n) {
    if (!n) return '';
    const [icon,name,desc,sign=''] = states[key];
    return `<span class="status" tabindex="0" data-state="${key}" ${tip(name,desc,1)}>${N(icon, sign+n+(key==='half'?'%':''))}</span>`;
  }
  function enemy(eb, left = T.alive(B)) {
    const m = T.intent(run,B);
    const pack = B.pack > 1;
    if (pack) {
      $('#pack').textContent = '×' + left;
      if (m.a) m.x = left;
    }
    const desc = pack && m.a ? [left + ' 隻各攻擊 ' + m.a + '，打倒一隻就少一下', say({ ...m, a: 0 })].filter(Boolean).join('，') : say(m);
    $('#it').innerHTML = `<span class="fr plan${pack ? ' status' : ''}" tabindex="0" ${tip('接下來', desc, 1)}>${plan(m)}</span>` +
      badge('eb',eb) + badge('es',B.es) + badge('half',B.half) +
      (B.stain || uses('ink') ? `<span data-state="stain">墨痕 ${B.stain || 0}</span>` : '') +
      (B.thorns || B.affix === 'barb' ? `<span data-state="reflect">反震 ${(B.thorns || 0) + Number(B.affix === 'barb')}</span>` : '');
    $('#phase').textContent = B.phase ? '第二階段' : '';
    boss.shell = eb ? 1 : 0;
  }
  function player(h,block,instant,slow = B.slow) {
    UI.hp($('#me .hpbar'),h,run.max,instant);
    $('.f').classList.toggle('critical',h > 0 && h < run.max*.3);
    $('#bk').innerHTML = badge('block',block) + badge('str',B.str) + badge('clue',+B.clue) +
      badge('slow',slow) + badge('streak',B.streak>1 && B.streak);
    $('#meters').innerHTML = (hasBeads() ? `<span class="beads" data-state="beads">珠 ${B.beads || 0}${Array.from({ length: 8 }, (_, i) => `<i class="${i < B.beads ? 'on' : ''}"></i>`).join('')}</span>` : '') +
      (uses('quick') ? `<span data-state="played">已出 ${B.n} 張</span>` : '') +
      (B.saved ? `<span data-state="saved">保留盾 ${B.saved}</span>` : B.keep || T.has(run, 'tile') ? '<span>剩盾留半</span>' : '');
  }
  function face(c) {
    const n = T.num(c), pine = +T.has(run, 'pine');
    if (T.CARDS[c.id].type === 'atk') {
      const power = T.power(B, c), armor = c.id === 'pierce' ? 0 : B.eb;
      const hit = N('atk', Math.max(0, power - armor));
      return c.id === 'steady' ? `<span class="tight">${hit}${N('shield', n)}</span>` : hit;
    }
    return ({ proxy: `<span class="tight">${N('skull', '−' + n + '%')}</span>`, insight: N('draw', n), flow: N('draw', n), cheer: N('up', '+' + n),
      dab: N('ink', '+' + (n + pine)), splash: N('ink', '×2' + (n + pine ? '+' + (n + pine) : '')), pearl: N('bead', '+' + n), gunk: '' })[c.id] ?? N('shield', n);
  }
  function ui(holdHp, holdLife) {
    const f = T.FOES[B.foe];
    if (!$('#foe')) $('#screen').innerHTML = `<main class="f"><div class="f-top"><span class="label">第 ${run.lv + 1} 重　${N('up', `${run.floor + 1}／8`)}</span>${relicHTML()}<button class="btn box small" data-a="deck" ${tip('牌組', '', 1)}>${N('card', run.deck.length)}</button></div>
      <div class="f-foe"><h2>${T.ELITE.includes(B.foe) ? '<small class="elite-tag">菁英</small>' : ''}${f.name} ${B.pack > 1 ? '<span id="pack"></span>' : ''}<span id="phase"></span>${B.affix ? `<button class="box" data-a="affix" ${tip('詞綴', affixes[B.affix])}>${T.AFFIXES[B.affix]} ${I('q')}</button>` : ''}</h2><div id="foe">${hpHTML(B.hp, B.max, B.pack)}</div><div class="intent box" id="it"></div></div>
      <div class="f-low"><div id="guide"></div><div id="meters"></div><div class="f-tip" id="tip"></div><div class="f-me"><div id="me">${hpHTML(run.hp, run.max)}</div><span id="bk"></span><span class="ink" id="ink"></span></div><div class="f-hand" id="hand"></div><div class="row center"><button class="btn box" data-a="map">回地圖</button><button class="btn box main" data-a="end" id="end">結束回合</button></div></div></main>`;
    if (!holdHp) {
      UI.hp($('#foe .hpbar'),B.hp,B.max,true); enemy(B.eb);
      if (B.pack > 1) UI.fell(T.alive(B), true);
    }
    player(holdLife ?? run.hp, B.asking && B.turn ? B.saved || 0 : B.block, true);
    $('#ink').innerHTML = Array.from({ length: Math.max(3, B.ink) }, (_, i) => `<i class="${i < B.ink ? 'on' : ''}"></i>`).join(''); $('#ink').setAttribute('aria-label', `墨 ${B.ink} 點`);
    const h = $('#hand'); h.style.setProperty('--n', Math.max(5, B.hand.length)); h.classList.toggle('many', B.hand.length > 5);
    h.innerHTML = B.hand.map((c, i) => cardOf(c, `data-c="${i}"`, face(c), T.usable(B, c))).join('');
    [...h.children].forEach((e, i) => { e.classList.toggle('no', !!T.usable(B, B.hand[i])); e.classList.toggle('sel', i === sel); if (B.dealt) e.style.animation = 'none'; else e.style.animationDelay = i * 0.05 + 's'; }); if (B.hand.length) B.dealt = true;
    $('#tip').innerHTML = B.hand[sel] ? `<span><b class="tag">${T.CARDS[B.hand[sel].id].name}</b>　${T.text(B.hand[sel])}${B.eb && T.CARDS[B.hand[sel].id].type === 'atk' ? ' 牌上已扣掉護甲。' : ''}</span>` : B.turn ? `<span class="label">${B.n || !B.hand.some(c => !T.usable(B,c)) ? '' : '點兩下打出'}</span>` : '';
    boss.rage = B.hp / B.max < 0.35 ? 1 : 0; $('#end').disabled = busy;
    if (!busy) explain();
  }
  const bonus = (label, n) => [{ k: 'star', label, op: '+', n }];
  function effect(e) {
    const k = e.type;
    if (k === 'fell') { UI.fell(e.left); $('#pack').textContent = '×' + e.left; }
    if (T.RELICS[k]) UI.relic(k);
    if (k === 'phase') { $('#phase').textContent = '第二階段'; UI.pulse($('#phase')); UI.gain('fire', '魔王進入第二階段'); }
    if (k === 'reflect') { player(e.hp, B.block); UI.gain('reflect', '反震 −' + e.dmg); }
    if (k === 'stain' || k === 'echo') {
      if (B.pack > 1 && !e.hp) UI.fell(0);
      if (!e.hp) boss.reset();
      UI.hp($('#foe .hpbar'), e.hp, B.max);
      UI.gain(k === 'stain' ? 'ink' : 'shield', (k === 'stain' ? '墨痕' : '回音壁') + ' −' + e.dmg);
    }
    if (k === 'affix') UI.pulse($('[data-a=affix]'));
    if (k === 'sealstone' || k === 'scale') UI.gain('heart', T.RELICS[k][1] + ' −' + e.dmg);
    if (k === 'correct') UI.signal('mend', '+' + e.heal);
    if (k === 'clay') UI.gain('bead', '封泥保住連對和珠');
    if (e.ink) UI.gain('ink', T.RELICS[k][1] + ' +' + e.ink + ' 墨');
    if (k === 'sip' || k === 'e') UI.gain('ink', (k === 'e' ? '下回合' : '吸墨') + ' −' + e.n + ' 墨');
    if (k === 'g' || k === 'gunk') UI.gain('ink', '墨團 +' + e.n);
    if (k === 't') UI.gain('reflect', '反震 ' + e.n);
    if (k === 'c') UI.gain('bolt', '蓄力，下一招是重擊');
    if (k === 'd') UI.signal('plate', '+' + e.n);
    if (k === 's') UI.signal('enrage', '+' + e.n);
    if (k === 'w') UI.signal('slow', '−' + e.n);
    if (e.block) UI.signal('ward', '+' + e.block);
    if (k === 'mend' || k === 'heal') {
      UI.hp($('#foe .hpbar'), B.hp, B.max); UI.signal('drain', '+' + e.heal);
    }
  }
  // 每一擊沿用規則算好的血量，反震和換階段跟著該擊落下。
  function sequence(events, best, card, raw, parts) {
    const shots = [], before = [];
    for (const e of events) {
      const { type: id, dmg, blocked, hp, eb } = e;
      if (eb == null) { (shots.at(-1)?.after || before).push(e); continue; }
      const multi = id === 'gale' && B.n > 1;
      const power = id === 'red' ? 3 : id === 'cutout' ? 5 : id === 'bamboo' ? Math.floor(raw / 2) :
        multi ? T.num(card) + (shots.length ? 0 : B.str) : raw;
      const detail = card?.id === id && !multi ? parts : bonus(T.RELICS[id]?.[1] || T.CARDS[id].name, power);
      const record = dmg > best;
      best = Math.max(best, dmg);
      B.total = (B.total || 0) + dmg;
      shots.push({ id, parts: detail, raw: power, dmg, blocked, hp, max: B.max, kill: !hp, record,
        heat: B.streak, tint: B.tint, breaks: blocked && !eb, armor: instant => {
          enemy(eb, T.alive(B, hp));
          if (B.pack > 1 && (!hp || instant)) UI.fell(T.alive(B, hp), instant);
        }, after: [], effect });
    }
    return { shots, before };
  }
  function subtotal() { if (B.total) UI.gain('atk', '本回合合計 ' + B.total); }
  function checkpoint() {
    if (B.over === 'win' && !B.counted) {
      B.counted = true; hit('win'); if (!run.stop) hit('up');
      if (!run.stop && run.map[run.floor][run.col].type !== 'boss') B.reward = A.rewards(run, 3) || T.rewards(rnd, 3, false, run);
    }
    const mark = V.milestones(H, run, B);
    if (mark.hit) run.newHit = mark.hit;
    if (mark.school) run.firstWin = mark.school;
    if (mark.near) run.near = mark.near;
    if (mark.relics.length) (run.newRelics ||= []).push(...mark.relics);
    run.fight = B; save();
  }
  function showShots({ shots, before }, life) {
    busy = !!B.over;
    ui(shots.length > 0, life);
    before.forEach(effect);
    if (!shots.length) return;
    const done = blow(shots);
    if (B.over) return done.then(B.over === 'win' ? won : lost);
  }
  async function turn() {
    busy = true; const l = foeL; let seq;
    // 小怪亮相前已排好第一回合的介面，跳過時不用再重排一次。
    if (B.turn || !$('#stage').classList.contains('mob')) ui();
    const right = await quiz(l, B.question?.qi ?? next(l), `<b>第 ${B.turn + 1} 回合</b>${N('ok', '3 墨')}${N('no', '2 墨')}`, B.clue, (ok, ctx) => {
      const best = run.bestHit || 0, result = T.answer(run, B, ok, rnd, ctx);
      B.dealt = false; B.asking = false; B.total = 0;
      seq = sequence(result.events, best);
      return result;
    }, B);
    if (right === null) { busy = false; return map(); }
    sel = -1; UI.heat(B.streak); S.sfx('card');
    const done = showShots(seq);
    if (right) {
      if (B.streak > 1) UI.gain('ok', '連續答對 ' + B.streak);
      if (!UI.calm) document.querySelectorAll('#ink .on').forEach((el, i) => {
        el.animate([{ transform: 'translateY(-2.7em) rotate(45deg) scale(.5)', opacity: 0 },
          { transform: 'rotate(45deg) scale(1.15)', opacity: 1, offset: .8 },
          { transform: 'rotate(45deg)' }], { duration: 170, delay: i * 74, fill: 'backwards' });
      });
    }
    if (seq.shots.length) UI.relic('red');
    if (B.turn === 1 && T.has(run,'weight')) {
      UI.relic('weight'); UI.signal('draw','+'+Math.max(0,B.hand.length-T.CFG.hand));
    }
    if (right && B.ink > T.CFG.right) { if (B.streak % 3 === 0) UI.relic('shell'); UI.signal('refill','+'+(B.ink-T.CFG.right)); }
    if (B.block) {
      if (B.turn === 1 && T.has(run,'stone')) UI.relic('stone');
      if (T.has(run,'wick')) UI.relic('wick');
      UI.signal('ward','+'+B.block,B.block/6);
    }
    return done;
  }
  function tapCard(i) {
    const c = B && B.hand[i]; if (!c || busy) return;
    if (sel !== i) { sel = i; S.sfx('tap'); return ui(); }
    const reason = T.usable(B, c);
    if (reason) return toast(reason);
    sel = -1; $('#guide').replaceChildren();
    const parts = T.parts(B, c), raw = T.power(B, c), best = run.bestHit || 0, life = run.hp;
    const power = new Map(B.hand.map(card => [card, T.power(B, card)]));
    parts[0].label = T.CARDS[c.id].name;
    const o = T.play(run, B, i, rnd);
    const seq = sequence(o.events, best, c, raw, parts);
    if (B.n === 3) hit('three');
    checkpoint();
    const done = showShots(seq, life);
    if (o.block) UI.signal('ward','+'+o.block,1+(B.block-o.block)/6);
    if (o.extra != null) UI.relic('cutout');
    if (o.bamboo != null) UI.relic('bamboo');
    if (c.id === 'cheer') UI.signal('rally','+'+T.num(c));
    if (c.id === 'proxy') UI.signal('weaken','−'+B.half+'%');
    if (o.drawn || c.id === 'insight') UI.signal('draw', '+' + o.drawn);
    if (c.id === 'insight') UI.signal('insight','−1');
    B.hand.forEach((card,j)=>{
      if (T.power(B,card)>power.get(card)) {
        const n = $('#hand').children[j].querySelector('.ef b');
        n.classList.add('boosted'); UI.pulse(n,1.55,410);
      }
    });
    return done;
  }
  async function endTurn() {
    if (!B || busy || !B.turn) return;
    busy = true; sel = -1; const shield = B.block, o = T.endTurn(run, B);
    if (o.blocked) hit('block', o.blocked);
    B.asking = true; checkpoint(); subtotal();
    $('#end').disabled = true;
    $('#hand').replaceChildren(); $('#tip').replaceChildren();
    $('#guide').replaceChildren();
    const events = o.events.slice(o.played), groups = [[]], changes = [];
    let guard = shield, applied = false;
    for (const e of events) {
      if (e.type === 'attack') groups.push([]);
      else if (['blank','stain','phase','echo','fell'].includes(e.type)) {
        groups.at(-1).push(e);
        if (e.type === 'blank') guard += e.block;
      } else changes.push(e);
    }
    const m = groups.length > 1 && B.over === 'win' ? { ...o.m, x: groups.length - 1 } : o.m;
    const seen = seenSkills.get(B), brief = seen.has(m.k);
    if (m.k) seen.add(m.k);
    await UI.incoming({ ...o, m, brief, hp: run.hp, max: run.max, shield: guard, saved: B.saved || 0,
      defeat: B.over === 'lose', afterHit: i => groups[i]?.forEach(effect),
      update(h, block, instant) { player(h, block, instant, applied || instant ? B.slow : 0); },
      status() {
        applied = true;
        enemy(B.eb);
        if (B.slow) player(run.hp, guard - o.blocked, true);
        changes.forEach(effect);
      }
    });
    ui();
    if (B.over === 'win') return won();
    if (B.over === 'lose') return lost();
    return turn();
  }
  async function won() {
    busy = true; const n = run.map[run.floor][run.col];
    boss.goneTo = 1; subtotal(); if (n.type === 'fight') S.sfx('win'); else S.music('win', n.type === 'elite' ? 'tower' : null);
    if (!B.paid) {
      B.paid = true;
      const heal = T.finishFight(run, B)?.heal;
      const relic = n.type === 'elite' && (A.relic(run) || T.relicPool(run)[0]);
      if (relic && T.addRelic(run, relic)) { B.prize = relic; discover(); }
      save();
      if (heal || relic === 'cover') {
        $('.f-top .relics').outerHTML = relicHTML();
        player(run.hp,B.block,false);
        await UI.showEffect(() => {
          if (heal) UI.relic('stamp');
          if (relic === 'cover') UI.relic('cover');
          UI.signal('mend','+'+((heal || 0)+(relic === 'cover' ? 10 : 0)));
        });
      }
    }
    if (n.type === 'boss') return top();
    if (run.stop?.need === 'fight') {
      E.resolve(run, true, rnd);
      delete run.fight; discover(); save();
      await event(run.stop, rnd);
      finishStop();
    } else {
      if (B.prize) { S.sfx('reveal', 'rare'); await viewRelic(B.prize, true); delete B.prize; save(); }
      await reward(B.reward);
    }
    busy = false; map();
  }
  const summary = () => `<div class="stats" style="grid-template-columns:repeat(3,1fr)"><div><div class="num">${run.floor + 1}</div>到第幾層</div><div><div class="num">${run.right}／${run.asked}</div>答對</div><div><div class="num">${T.known(memOf(foeL), foeL.qs.length)}</div>這課熟練題</div></div>`;
  function tally(won) {
    if (run.mode !== 'ladder') return null;
    const season = A.season(run.week), from = A.points(H, season);
    const lesson = weekly().lesson, previous = H.ladder.weeks[run.week]?.by?.[lesson];
    const result = A.record(H, run, won, week(), Date.now());
    if (result.counted && key !== KEY) {
      result.best = H.ladder.weeks[run.week].by[lesson]?.score || 0;
      result.isBest = run.lesson === lesson && (!previous || result.score > previous.score);
    }
    result.from = from; result.to = A.points(H, season);
    result.up = result.counted && result.after.i > result.before.i;
    const n = won ? 8 : run.floor;
    result.parts = [['up', '通過層數', n * 50], ['ok', '答對', run.asked ? 50 * n * run.right / run.asked : 0],
      ['heart', '剩餘生命', won ? 200 * run.hp / run.max : 0]];
    return result;
  }
  async function finish(won, message, result) {
    $('#floats').querySelectorAll('.gain:not(.prize),.reckon').forEach(e => e.remove());
    const near = run.near;
    const heading = won ? `通過第 ${run.lv + 1} 重` : !near ? '這一趟到這裡' :
      near.target === 'survive' ? '差 1 點血就能撐過反震' : near.target === 'phase' ?
        `再打 ${near.need} 點就進第二階段` : `${T.FOES[B.foe].name}還差 ${near.need} 點血`;
    const milestones = [run.newHit && `單擊新紀錄 ${run.newHit} 點`,
      run.firstWin && `首次用${schoolName(run.firstWin)}通關`,
      run.newRelics?.length && `圖鑑新增　${run.newRelics.map(k => T.RELICS[k][1]).join('、')}`].filter(Boolean);
    const review = !won && run.mistakes?.length ? `<div class="review mistakes"><h3>這趟錯過的題</h3>
      ${run.mistakes.slice().reverse().map(x => `<div class="box"><b>${esc(x.q)}</b><br><span class="good-t">${esc(x.a)}</span>　${esc(x.n || '')}</div>`).join('')}</div>` : '';
    const rate = run.asked ? run.right / run.asked : 0;
    const factor = 1 + (P.MODES[run.pace || 0].mult - 1) * Math.max(0, Math.min(1, (10 * rate - 4) / 3)) * (won ? 1 : run.floor / 8);
    const line = !result ? '' : !result.counted ? '跨週完成，不計分' : result.isBest ?
      `<span class="personal">本週新紀錄</span>${result.up ? '　<span class="promote">升階 · ' + result.after.name + '</span>' : ''}` : `本週最高分 ${result.best}`;
    const countUp = n => `<b class="num" data-total="${n}">${n}</b>`;
    const score = result ? `<div class="score box"><div class="parts">${result.parts.map(([icon, name, n]) =>
      `<div>${I(icon)}${name}${countUp(+n.toFixed(1))}</div>`).join('')}</div>
      <div class="row center"><span>第 ${run.lv + 1} 重 ×${(1 + run.lv / 10).toFixed(1)}<br>底分 <output></output> × 時間加成 ${+factor.toFixed(3)}</span> ${countUp(result.score)} 分</div>
      ${result.counted ? `<div class="climb-meter"><i></i>${A.thresholds.slice(1).map(n => `<u style="left:${100 * n / A.thresholds.at(-1)}%"></u>`).join('')}</div><span class="season-score"></span>` : ''}
      <h3>${line}</h3></div>` : summary();
    const action = await ask(`<div class="panel prep result"><h2>${heading}</h2>${score}<p class="lead">${message}</p>
      ${milestones.map(x => `<p class="milestone">${x}</p>`).join('')}${review}
      <div class="row center"><button class="btn box" data-v="1">回首頁</button>
      <button class="btn box main" data-v="retry">${!won ? '再來一趟' : run.lv < T.CFG.maxLv ? `挑戰第 ${run.lv + 2} 重` : '再來一趟'}</button></div></div>`, {
      ready: m => {
        if (!result) return;
        const nums = [...m.querySelectorAll('[data-total]')], bar = m.querySelector('.climb-meter i');
        const max = A.thresholds.at(-1), bounds = bar?.parentNode.getBoundingClientRect();
        let stage = -1, points = result.from;
        const sum = m.querySelector('.score output');
        const progress = (p, instant) => {
          if (!bar) return;
          const n = Math.round(result.from + p * (result.to - result.from));
          bar.style.transform = 'scaleX(' + Math.min(n / max, 1) + ')';
          m.querySelector('.season-score').textContent = '本季 ' + n + ' · ' + A.rank(n).name;
          if (!instant && !UI.calm) for (const at of A.thresholds) if (points < at && n >= at) {
            S.sfx('level'); pt.burst(bounds.left + bounds.width * at / max, bounds.top, 56, { kind: 'star', cols: ['#f2c94c', '#fffdf4'] });
          }
          points = n;
        };
        // 三項先累加，最後才套用重數。總分與季積分同步結算。
        const base = result.parts.reduce((sum, part) => sum + part[2], 0);
        UI.timeline(1250, t => {
          const k = Math.min(3, Math.floor(t / 245));
          if (stage !== k) {
            stage = k; S.sfx('step', { degree: 5 + k, heavy: k === 3 });
            UI.pulse(k === 3 ? m.querySelector('.score .row span') : nums[k]);
          }
          let subtotal = 0;
          result.parts.forEach((part, i) => {
            const p = Math.max(0, Math.min(1, (t - i * 245) / 220));
            const value = part[2] * (1 - (1 - p) ** 3);
            subtotal += value;
            nums[i].textContent = p === 1 ? nums[i].dataset.total : Math.floor(value);
          });
          const mult = Math.max(0, (t - 735) / 515);
          sum.textContent = +(subtotal * (1 + run.lv / 10)).toFixed(1);
          nums[3].textContent = Math.floor(result.score * mult);
          progress(mult);
        }, instant => {
          nums.forEach(e => e.textContent = e.dataset.total);
          progress(1, instant);
          sum.textContent = +(base * (1 + run.lv / 10)).toFixed(1);
          if (instant || UI.calm || !result.isBest) return;
          S.sfx('reveal', 'rare');
          banner('本週新紀錄', result.score + ' 分', false, m.querySelector(".personal"));
          if (result.up) banner('升階', result.before.name + ' → ' + result.after.name, false, m.querySelector(".promote"));
        });
      }
    });
    busy = false;
    if (action === 'retry') {
      const old = run;
      title();
      return depart(old.mode === 'ladder', won ? { ...old, lv: old.lv + 1 } : old);
    }
    title(result);
  }
  async function top() {
    const k = foeL.key, lv = run.lv + 1, prize = V.clearKey(k, run.lv);
    $('#floats').querySelectorAll('.gain').forEach(e => e.remove()); // 合計不可蓋住結局人物
    if (!B.finished) {
      const up = lv > (H.best[k] || 0);
      B.finished = { up, result: tally(true), take: H.bring[k] ? [] : T.takeHome(run) };
      if (up) H.best[k] = lv;
      H.lost[k] = 0; save(); sync();
      await scene(TW.win, { bg: 'bg' + k, key: k, healed: true });
    }
    const { up, result } = B.finished;
    const take = (B.finished.take || []).filter(id => T.ORDER.includes(id));
    if (take.length && !H.bring[k]) {
      const v = await ask(`<div class="panel" style="--w:70em"><h2>帶一張牌回教室</h2>
        <div class="hand pick3 scroll">${take.map(id => cardOf({ id }, `data-v="${id}"`)).join('')}</div></div>`);
      H.bring[k] = v; store(); sync();
    }
    if (up) await collect(prize);
    H[slot()] = null; store();
    return finish(true, `${up && lv <= T.CFG.maxLv ? '第 ' + (lv + 1) + ' 重開了。' : '紀錄都留著。'}${H.bring[k] ? '帶回教室的牌是' + (T.CARDS[H.bring[k]]?.name || T.CARDS.strike.name) + '。' : ''}`, result);
  }
  async function lost() {
    T.finishFight(run, B);
    if (run.stop?.need === 'fight') E.resolve(run, false, rnd);
    const k = foeL.key, result = tally(false);
    if (!result) H.lost[k] = (H.lost[k] || 0) + 1;
    H[slot()] = null; store(); sync(); S.music('lose'); await wait(500);
    await scene(result ? TW.lose.slice(0, 1) : TW.lose, {});
    return finish(false, result ? '答過的題都留著。' : `下次出發，生命多 ${Math.min(T.CFG.comebackMax, H.lost[k]) * T.CFG.comeback} 點，直到通過為止。`, result);
  }
  let given = new URLSearchParams(location.search).get('m');
  acquire(key).then(ok => {
    if (!ok) return;
    H = loadHome(key);
    title();
    window.requestIdleCallback?.(prepareMap);
    // 首頁持續繪製魔王，忙碌的裝置不一定會給第二個閒置時段。
    window.requestIdleCallback?.(() => { if ($('.lobby') && !document.hidden) S.prepare(); }, { timeout: 120 });
    if (C.on) connect(false); else assignment();
  });
  addEventListener('cloud-user', () => { if (!stopped) location.reload(); });
  function assignment() {
    if (!given || !here()) return;
    const m = LK.readMission(given); given = null; if (!m || !L[m.lesson]) toast('連結裡的任務碼讀不出來，請輸入老師公布的碼');
    else if ((!signed() && !H.seat) || !H.mission || LK.mission(H.mission) !== LK.mission(m)) join(LK.mission(m));
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* 直接開檔案時不能改網址 */ }
  }
  addEventListener('pointerdown', () => { S.init(); S.setVol('music', H.music); S.setVol('sfx', H.sfx); }, { once: true });
})();
