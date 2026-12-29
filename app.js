/* 課堂討伐：畫面與流程。規則在 rules.js。 */
(function () {
  'use strict';
  const R = window.Rules, L = window.LESSONS, RAW = window.ART || {}, STORY = window.STORY || {}, S = window.Sound;
  const C = window.Cloud, GC = window.Classroom, AR = window.Arsenal, Q = window.Rally;
  const { I, N, X, tip, row, live, MISSION: MI, INTENT: IN } = window.Icons;
  const { $, ART, rnd, wait, esc, today, cut, boss, pt, toast, float, banner, ask, glide, sure, cardHTML, digits, center, blow, shut } = window.UI;
  const scene = (lines, o) => UI.scene(lines, { ...o, readers: K() ? teams() : [] }); // 每一句由一隊唸

  /* ---------- 存檔 ---------- */
  const KEY = 'class-raid-v1';
  let save = null, canStore = true;
  try { save = JSON.parse(localStorage.getItem(KEY)); } catch (e) { canStore = false; }
  if (!save || !save.classes) save = { cur: null, classes: {}, music: 0.5, sfx: 0.8, timer: true };
  // 舊存檔沒有小隊資料，保留原本的血量和題數。
  const autoTeams = n => Math.max(2, Math.min(9, Math.round(n / 4.7)));
  function migrate(d) {
    for (const k of Object.values(d.classes)) {
      k.teams ||= autoTeams(k.size);
      for (const seat of k.seats) for (const c of seat.deck) c.id = R.classId(c.id);
      for (const s of Object.values(k.battles)) {
        if (!s.b.t) s.b = { ...R.newBattle(k.questions), ...s.b, t: {}, spoke: [] };
        // 升版前沒收兵，隔天第一次打開也要從原回合接手。
        if (d.fullRules == null && !s.ended && (s.used || s.pending)) s.legacy = true;
      }
    }
    d.fullRules ??= false;
    return d;
  }
  migrate(save);
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { if (canStore) toast('這台電腦不能存檔，下課前請匯出備份'); canStore = false; } };
  const K = () => save.classes[save.cur];
  function makeClass(name, size, questions, teams) {
    save.classes[name] = { size, questions, teams, seats: Array.from({ length: size }, (_, i) => R.newSeat(i + 1)), battles: {}, missed: {}, cleared: {}, tasks: {}, day: '' };
    save.cur = name;
  }
  function resize(k, n) { while (k.seats.length < n) k.seats.push(R.newSeat(k.seats.length + 1)); k.size = n; }
  /* 新增或更新班級。人數或隊數改了，打到一半的隊伍數字要重算。 */
  function setClass(n, z, q, g) {
    const c = Object.prototype.hasOwnProperty.call(save.classes, n) && save.classes[n]; if (!c) return makeClass(n, z, q, g);
    if (c.teams !== g || c.size !== z) for (const id in c.battles) Object.assign(c.battles[id].b, { t: {}, spoke: [] });
    resize(c, z); c.questions = q;
    if (c.teams !== g && c.seats.some(s => s.team)) { c.seats.forEach(s => { delete s.team; }); toast('隊數改了，已重新照座號平均分'); }
    c.teams = g; save.cur = n;
  }
  /* 換日只清缺席（seat.out 是名單上沒有的空號，一直不上場）。開啟、回標題、進座位設定時都檢查，才不會蓋掉老師當天剛設好的出缺席。 */
  function newDay() {
    const k = K(); if (!k || k.day === today()) return;
    const here = present().map(s => s.no); let n = 0;
    // 前幾天沒按收兵的場次，在這裡補發，不必重開那一課
    for (const id in k.battles) { const s = k.battles[id]; if (!s.legacy && !s.ended && s.day !== today()) { if (s.used) { payout(id, s.day, here); settle(id, s, false); n++; } s.ended = true; } }
    k.seats.forEach(s => { s.absent = !!s.out; }); k.day = today();
    if (n) toast('上次沒有按收兵，抽卡券已補發'); store();
  }
  /* 收兵或打贏的抽卡券：每人每課每天一次。 */
  function payout(id, day, nos) {
    const k = K(), p = k.paid || (k.paid = {}), l = p[day] || (p[day] = []);
    nos.forEach(n => { const key = id + '#' + n; if (l.includes(key) || !k.seats[n - 1]) return; l.push(key); k.seats[n - 1].tickets++; });
    Object.keys(p).slice(0, -6).forEach(d => { delete p[d]; });
  }
  /* 難度微調：每課每天一次，而且至少打滿一半題數才算。 */
  function settle(id, s, win) {
    const k = K(), e = k.eased || (k.eased = {}); if (e[id] === s.day || (!win && !s.b.lost && s.used < k.questions / 2)) return;
    e[id] = s.day; k.ease = R.ease(k.ease, win);
  }
  const answer = q => (q.q.startsWith('【找錯字】') ? '錯字是「' : '正解是「') + q.o[q.a] + '」';
  const seats = () => K().seats.slice(0, K().size);
  const present = () => seats().filter(s => !s.absent);
  const teams = () => R.teamsOf(seats(), K().teams);
  const st = T => R.st(bt(), T);
  const up = T => bt().spoke.includes(T.id);
  const names = a => '第 ' + a.map(T => T.id).join('、') + ' 隊';

  function pickSeat(title, sub, ok, o) {
    o = o || {};
    return ask(`<div class="panel"><h2>${esc(title)}</h2><p class="lead">${esc(sub || '')}</p><div class="seats">${seats().map(s => `<button class="seat box ${s.absent ? 'dim' : ''}" data-v="${s.no}" ${ok(s) ? '' : 'disabled'}>${s.no}${o.dot && o.dot(s) ? '<i></i>' : ''}</button>`).join('')}</div><div class="row center" style="margin-top:1.2em"><button class="btn box small" data-v="">取消</button></div></div>`, { esc: true }).then(v => v ? seats()[v - 1] : null);
  }

  /* ---------- 標題 ---------- */
  const fullFor = (k, id) => Q.useFull(save.fullRules, k.battles[id]);
  const progress = (k, id) => fullFor(k, id) ? k.battles[id] : k.rallies?.[id];
  function title() {
    newDay(); B = null; S.music('title'); pt.setAmbient('dust'); $('#stage').classList.add('off'); $('#bg').style.cssText = cut(ART.bg10) + ';opacity:.35';
    const k = K();
    $('#screen').innerHTML = `<main class="title"><div class="row" style="justify-content:space-between;align-items:end"><div><h1>鐘響討伐</h1></div>
      <div class="row"><button class="btn box" data-a="class">${k ? I('all') + esc(save.cur) + '（' + seats().filter(s => !s.out).length + ' 人）' : I('all') + '建立班級'}</button>${save.fullRules && k && (k.pend || present().some(s => s.tickets)) ? '<button class="btn box main" data-a="open">' + I('ticket') + '全班開卡</button>' : ''}<button class="btn box" data-a="deck" ${save.fullRules ? '' : 'hidden'} ${k ? '' : 'disabled'}>${I('card')}牌組</button><button class="btn box" data-a="story" ${save.fullRules ? '' : 'hidden'} ${k && k.story ? '' : 'disabled'}>${I('book')}故事</button><button class="btn box" data-a="home" ${k ? '' : 'disabled'}>${I('home')}回家</button><button class="btn box" data-a="group" ${k ? '' : 'disabled'}>${I('swap')}分組</button><button class="btn box" data-a="seat" ${k ? '' : 'disabled'}>${I('seat')}座位</button><button class="btn box" data-a="opt">${I('gear')}設定</button></div></div>
      <div class="lessons">${L.map((l, i) => { const bt = k && progress(k, l.id), c = k && k.cleared[l.id]; return `<button class="lesson box ${save.raidOpen ? '' : 'sealed'}" data-a="go" data-i="${i}"><div class="pic" style="${cut(c && ART['s_' + l.key] || ART['b' + l.key])}"></div>${save.raidOpen ? '' : '<span class="seal">' + I('lock') + ' 共鬥封印</span>'}<h2>${l.boss}</h2><p>${l.key}〈${l.title}〉</p><p class="st-row">${c && !bt?.rally ? `<span class="tag" ${tip('已討伐', c + ' 次', 1)}>${N('star', '×' + c)}${STORY[l.key] ? STORY[l.key].word : ''}</span>` : bt ? `<span class="tag" ${tip(...(bt.b.lost ? ['上次書頁被吞光', '可以再挑戰'] : bt.ended || bt.day !== (bt.rally ? Link.dayNo() : today()) ? ['帶傷逃走', '下一堂接著打'] : ['打到一半', '點進去接著打']), 1)}>${bt.b.lost ? N('undo') : ''}${N('heart', bt.b.hp)}</span>` : ''}</p>${bt ? `<div class="hp"><i style="width:${100 * bt.b.hp / bt.b.max}%"></i></div>` : ''}</button>`; }).join('')}</div>
      <p class="label">${C.on ? '這台電腦只記座號。帳號名單可在班級裡同步。' : '只記座號，不記姓名。資料存在這台電腦。'}　<a class="portal" href="index.html">學生首頁</a></p></main>`;
  }

  /* 帳號編號只傳給 publish。用班級專屬的摘要比對前後兩次名單，辨認同座號換人。 */
  async function fingerprints(cid, list) {
    const encoder = new TextEncoder();
    return Object.fromEntries(await Promise.all(list.map(async ({ id, no }) => {
      const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(cid + ':' + id));
      return [no, Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')];
    })));
  }
  // 舊備份只有座號。第一次同步若同時有人加入及離開，publish 只提供人數，
  // 除了已知的搬移外，可能要由老師指出哪些原座號換了人。
  async function legacyArrivals(list, { added, removed, moved = [] }) {
    const fresh = new Set();
    if (!added || !removed) return fresh;
    const possible = list.map(x => x.no).filter(no => !moved.some(m => m.to === no));
    if (possible.length === added) return new Set(possible);
    for (const no of possible) if (moved.some(m => m.from === no)) fresh.add(no);
    if (fresh.size === added) return fresh;
    await ask(`<div class="panel"><h2>核對新加入的座號</h2>
      <p class="lead">舊存檔沒有帳號對照。請選出這次新增的 ${added} 人，這些座號會拿到新牌組。</p>
      <div class="seats">${possible.map(no => `<button class="seat box ${fresh.has(no) ? 'on' : ''}" data-v="${no}" ${fresh.has(no) ? 'disabled' : ''}>${no}</button>`).join('')}</div>
      <div class="row center"><button class="btn box main" data-v="ok" disabled>確認</button></div></div>`, {
      on: (v, b) => {
        if (v === 'ok') return true;
        if (fresh.has(+v)) fresh.delete(+v); else fresh.add(+v);
        b.classList.toggle('on', fresh.has(+v));
        $('#modal [data-v=ok]').disabled = fresh.size !== added;
        return false;
      }
    });
    return fresh;
  }
  function moveSeats(k, roster, moved = [], arrivals) {
    const old = k.seats, from = new Map(moved.map(m => [m.to, m.from]));
    const vacated = new Set(moved.map(m => m.from));
    const previous = new Map(Object.entries(k.roster || {}).map(([n, id]) => [id, +n]));
    const dest = new Map();
    // 一律從同一份快照拿牌。座號、分組與出缺席留在目的地。
    k.seats = old.map(place => {
      const no = place.no, id = roster[no];
      let source = from.get(no);
      if (k.roster) {
        // 舊備份有可能落後雲端多次搬移，依本機那一版的座號核對來源。
        if (!source || k.roster[source] !== id) source = previous.get(id);
      } else if (!source && !vacated.has(no) && id && !arrivals.has(no)) source = no;
      if (source) dest.set(source, no);
      if (source === no || (!id && !vacated.has(no) && !k.roster?.[no])) return place;
      const seat = { ...(old[source - 1] || R.newSeat(no)), no, absent: place.absent };
      for (const field of ['team', 'out']) {
        if (field in place) seat[field] = place[field]; else delete seat[field];
      }
      return seat;
    });
    if (k.pend) {
      k.pend = k.pend.filter(([no]) => dest.has(no)).map(([no, uid]) => [dest.get(no), uid]);
      if (!k.pend.length) delete k.pend;
    }
    if (k.lamps) k.lamps = k.lamps.filter(no => dest.has(no)).map(no => dest.get(no));
    for (const [day, paid] of Object.entries(k.paid || {})) {
      k.paid[day] = paid.flatMap(entry => {
        const i = entry.lastIndexOf('#'), no = dest.get(+entry.slice(i + 1));
        return no ? [entry.slice(0, i + 1) + no] : [];
      });
    }
    k.roster = roster;
  }
  async function teacherLogin(publish) {
    let login, live = true;
    const v = await ask(`<div class="panel prep"><h2>${publish ? '讓這班學生用帳號登入' : '學生帳號'}</h2>
      <p class="lead" id="auth-msg">正在準備登入…</p>
      <div class="row center"><button class="btn box" data-v="">${publish ? '只匯入這台電腦' : '返回'}</button>
      <button class="btn box main" data-v="auth" disabled>用 Google 登入${publish ? '並同步名單' : ''}</button></div></div>`, {
      esc: true, ready: m => {
        const msg = m.querySelector('#auth-msg');
        C.init().then(() => {
          if (!live) return;
          msg.textContent = publish ? '只同步帳號編號與座號。這次未匯入的學生會移出名單，存檔保留。' : '請用已登記的老師帳號。';
          m.querySelector('[data-v=auth]').disabled = false;
        }, e => { msg.textContent = e.message; });
      },
      on: v => { if (v) login = C.login(); }
    });
    live = false;
    if (!v) return false;
    await login; return true;
  }
  async function publishRoster(rows) {
    try {
      if (!await teacherLogin(true)) return;
      const k = K(), list = rows.filter(r => r.no && r.id).map(({ id, no }) => ({ id, no }));
      k.cid ||= C.newId(); store();
      const roster = await fingerprints(k.cid, list);
      const result = await C.publish(k.cid, list);
      const arrivals = !k.roster && await legacyArrivals(list, result);
      moveSeats(k, roster, result.moved, arrivals); store();
      toast(`名單已同步　新增 ${result.added} 人，移出 ${result.removed} 人`);
    } catch (e) { toast('本機已匯入。' + e.message); }
  }
  async function accounts() {
    $('#toast').classList.remove('show');
    const k = K();
    try {
      if (!C.user) await C.init();
      if (!C.user && !await teacherLogin(false)) return;
      let group;
      for (;;) {
        try {
          const current = await C.getClass(k?.cid || C.newId());
          group = k?.cid && current;
          break;
        } catch (e) {
          let login;
          const v = await ask(`<div class="panel prep"><h2>學生帳號</h2>
            <p class="lead" role="alert">${esc(e.message)}</p>
            <div class="row center"><button class="btn box" data-v="">返回</button>
            <button class="btn box" data-v="logout">登出</button>
            <button class="btn box main" data-v="switch">換帳號</button></div></div>`, {
            esc: true, on: v => { if (v === 'switch') login = C.login(); }
          });
          if (!v) return;
          if (v === 'logout') return await C.logout();
          await login;
        }
      }
      for (;;) {
        const v = await ask(`<div class="panel prep"><h2>學生帳號</h2>
          <p class="lead">老師已登入　${esc(save.cur || '')}</p>
          ${group ? `<div class="form">
            <div class="row center tag">${N('all', group.size + ' 人')} 名單已同步</div>
            <div class="row center">鐘紋 ${Array.from({ length: 6 }, (_, i) => `<button class="btn box small ${group.raid === i ? 'on' : ''}" data-v="r${i}">${i}</button>`).join('')}</div>
            <label class="field">本週課次<select id="weekly"><option value="">照輪流</option>${L.map(l => `<option value="${l.key}" ${l.key === group.lesson ? 'selected' : ''}>${l.key}〈${l.title}〉</option>`).join('')}</select></label>
            <button class="pledge box" data-v="announce"><span>學生端的共鬥鐘</span><b>${group.open ? '開放' : '封印中'}</b></button>
            <button class="btn box" data-v="scores">全班本週分數</button>
            <button class="btn box small" data-v="wipe">刪除整班雲端資料</button></div>` : '<p class="lead">還沒有同步名單。請從 Google Classroom 匯入。</p>'}
          <div class="row center"><button class="btn box" data-v="logout">登出</button><button class="btn box main" data-v="">返回</button></div></div>`, {
          esc: true, ready: (m, done) => { if (group) m.querySelector('select').onchange = e => done('l' + e.target.value); }
        });
        if (!v) return;
        if (v === 'logout') return await C.logout();
        if (v === 'scores') {
          if (!await sure('先把投影切黑', '這裡會看到每位學生的座號與分數。', '看分數')) continue;
          const rows = await C.scores(k.cid, Ladder.nowWeek());
          await ask(`<div class="panel prep"><h2>全班本週分數</h2><div class="scroll board">${rows.map(x =>
            `<div>${N('seat', x.no + ' 號')}${N('up', '第 ' + (x.lv + 1) + ' 重')}${N('star', x.score)}</div>`).join('') || '本週還沒有分數'}</div>
            <div class="row center"><button class="btn box main" data-v="">關閉</button></div></div>`, { esc: true });
          continue;
        }
        if (v === 'wipe') {
          if (!await sure(`刪除${save.cur}的雲端資料？`, '會刪除整班的雲端名單、存檔、每週分數與榜單，無法復原。各自裝置上的資料會保留。', '刪除')) continue;
          await C.wipeClass(k.cid); delete k.cid; delete k.roster; store(); toast('已刪除整班雲端資料'); return;
        }
        if (v === 'announce' && !group.open && !await sure('開放共鬥？', '學生的鐘會打開，顯示「上課見」。這台電腦的開戰權限由設定控制。', '開放')) continue;
        if (v[0] === 'l' && !await sure('更改本週課次？', '已經交的分數會留在榜上。', '更改')) continue;
        group = await C.setClass(k.cid, v === 'announce' ? { open: !group.open } : v[0] === 'r' ? { raid: +v.slice(1) } : { lesson: v.slice(1) });
      }
    } catch (e) { toast(e.message); }
  }

  async function classForm(must) {
    const names = Object.keys(save.classes), k = K();
    const v = await ask(`<div class="panel" style="--w:44em"><h2>班級</h2><div class="form">
      ${names.length ? `<div class="row">${names.map(n => `<button class="btn box small ${n === save.cur ? 'on' : ''}" data-v="use:${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
      <div class="cols"><label class="field">班級代號（不要用姓名）<input id="cn" maxlength="8" value="${esc(save.cur || '甲')}"></label><label class="field">人數<input id="cs" type="number" min="2" max="60" value="${k ? k.size : 28}"></label></div>
      <div class="cols"><label class="field">幾隊<input id="ct" type="number" min="2" max="9" value="${k ? k.teams : 6}"></label><label class="field" ${save.fullRules ? '' : 'hidden'}>一場幾題<input id="cq" type="number" min="4" max="40" value="${k ? k.questions : 12}"></label></div>
      </div>
      <div class="row center" style="margin-top:1.2em">${C.on ? '<button class="btn box" data-v="accounts">學生帳號</button>' : ''}<button class="btn box" data-v="gc">從 Google Classroom 匯入</button><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="save">儲存</button></div></div>`,
      { esc: true, on: (v, b) => { if (v !== 'save') return; const n = $('#cn').value.trim(), z = +$('#cs').value, q = +$('#cq').value, g = +$('#ct').value; if (!n || !(z >= 2 && z <= 60) || !(q >= 4 && q <= 40) || !(g >= 2 && g <= 9 && g <= z)) { toast('請填代號；人數 2–60，隊數 2–9（不能比人數多），題數 4–40'); return false; } setClass(n, z, q, g); } });
    if (v === 'accounts') { await accounts(); title(); return false; }
    if (v === 'gc') { const ok = await classroomImport(); if (!must) title(); return ok; }
    if (v.startsWith('use:')) save.cur = v.slice(4);
    if (v) store();
    if (!must) title();
    return !!v;
  }

  /* 從 Google Classroom 匯入學生與分組。姓名只在這兩個視窗裡出現，存檔只留座號與隊伍。 */
  async function classroomImport() {
    if (!/^https?:$/.test(location.protocol)) { await ask(`<div class="panel" style="--w:40em"><h2>要用網頁版</h2><p class="lead">Google 不允許直接開啟的檔案登入。請把遊戲放在網址上，再從那裡匯入。匯入後可以用「設定」匯出備份，帶回這台電腦。</p><div class="row center"><button class="btn box main" data-v="">知道了</button></div></div>`, { esc: true }); return false; }
    if (!await sure('從 Google Classroom 匯入', '接下來會看到學生姓名，用來核對座號。請先把投影切黑或凍結畫面。姓名不會存檔。', '繼續')) return false;
    let data = null, live = true, wait1 = false;
    const v = await ask(`<div class="panel" style="--w:46em"><h2>選一門課</h2><div class="form">
      ${GC.CLIENT_ID ? '' : `<label class="field">OAuth 用戶端 ID（第一次要設定，做法見 README）<input id="gid" autocomplete="off" spellcheck="false" value="${esc(save.gcid || '')}" placeholder="….apps.googleusercontent.com"></label><p class="label">建立用戶端 ID 時，已授權的 JavaScript 來源填 <span class="url">${esc(location.origin)}</span></p>`}
      <div id="gl" class="form"></div><p id="gm" class="lead" role="status">正在準備登入…</p></div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="login" id="gb" disabled>用 Google 登入</button></div></div>`, {
      esc: true,
      ready: (m, done) => {
        const say = t => { if (live) $('#gm').textContent = t; }, lock = on => { wait1 = on; if (live) m.querySelectorAll('#gb,#gl button').forEach(b => { b.disabled = on; }); };
        let token = ''; GC.load().then(() => { say('會讀取課程、學生姓名與分組，不會更動 Classroom。'); lock(false); }, e => say(e.message));
        m.login = async () => {
          const id = GC.CLIENT_ID || $('#gid').value.trim(); if (!GC.goodId(id)) return toast('用戶端 ID 的結尾是 .apps.googleusercontent.com');
          const go = GC.login(id); lock(true); say('請在登入視窗選學校帳號。');
          try { token = await go; if (!GC.CLIENT_ID) { save.gcid = id; store(); } say('正在讀取課程…'); const list = await GC.courses(token); if (!live) return; $('#gl').innerHTML = list.map(c => `<button class="btn box" data-v="c${esc(c.id)}">${esc(c.name)}</button>`).join(''); say(list.length ? '選一門課。' : '這個帳號沒有任教中的課程。'); $('#gb').textContent = '換帳號'; } catch (e) { say(e.message); } lock(false);
        };
        m.course = async id => { lock(true); say('正在讀取學生與分組…'); try { const d = await GC.roster(token, id); if (!live) return; if (d.students.length >= 2 && d.students.length <= 60) { data = d; return done('ok'); } say(d.students.length < 2 ? '這門課的學生不到兩人。' : '這門課超過 60 人，放不下。'); } catch (e) { say(e.message); } lock(false); };
      },
      on: v => { if (!v) return; if (!wait1) v === 'login' ? $('#modal').login() : $('#modal').course(v.slice(1)); return false; }
    });
    live = false; return v && data ? classroomPreview(data) : false;
  }

  async function classroomPreview(d) {
    const rows = GC.seatRows(d.students), on = new Set(d.groups.length >= 2 && d.groups.length <= GC.MAX_TEAM ? d.groups.map(g => g.id) : []), use = () => d.groups.filter(g => on.has(g.id));
    const selected = () => rows.filter(r => r.no !== null);
    const v = await ask(`<div class="panel" style="--w:60em"><h2>核對座號與分組</h2><p class="lead">${rows.length} 位學生。${rows.some(r => r.guess) ? '黃框的座號是系統補的，請確認。' : '座號取自帳號名稱。'}清空座號就不匯入。</p><div class="form">
      ${d.groups.length ? `<div class="row">${d.groups.map(g => `<button class="btn box small" data-v="g${esc(g.id)}">${esc(g.title)}（${g.members.length}）</button>`).join('')}</div>` : ''}<p class="label" id="gs"></p>
      ${C.on ? '<p id="gc-count" class="tag" aria-live="polite"></p>' : ''}
      <div class="gc-list scroll">${rows.map((r, i) => `<label class="${r.guess ? 'guess' : ''}"><input type="number" min="1" max="60" data-i="${i}" value="${r.no || ''}" aria-label="${esc(r.name)}的座號"><span>${esc(r.name)}</span><em></em></label>`).join('')}</div>
      <label class="field">匯入到哪一班（代號）<input id="gn" maxlength="8" value="${esc(save.cur || '甲')}"></label><p class="label">代號相同會更新該班的座號與分組，同步名單後牌組跟著帳號搬移，只匯入本機時留在原座號；輸入新代號會建立新班級。</p></div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="save">匯入</button></div></div>`, {
      esc: true,
      ready: m => {
        m.draw = () => {
          if (C.on) { const n = selected().length; $('#gc-count').textContent = `共 ${n} 人，榜單列前 ${Ladder.topN(n)} 名`; }
          const a = GC.assign(selected(), use()); m.querySelectorAll('[data-v^=g]').forEach(b => { const i = use().findIndex(g => 'g' + g.id === b.dataset.v); b.classList.toggle('on', i >= 0); b.setAttribute('aria-pressed', i >= 0); });
          m.querySelectorAll('.gc-list em').forEach((e, i) => { const t = a.team[rows[i].id]; e.textContent = t ? `第 ${t} 隊` : ''; });
          $('#gs').textContent = d.warn ? d.warn + '。可以先匯入學生，再手動分組。' : !d.groups.length ? '這門課沒有分組，匯入後可用「分組」拖曳調整。' : on.size ? `用這 ${on.size} 組，依序是第 1 到第 ${on.size} 隊。${a.loose ? `有 ${a.loose} 人沒有組，已補到人少的隊。` : ''}${a.twice ? `有 ${a.twice} 人在兩組以上，算在第一組。` : ''}` : '點選要用的組，2 到 9 組。都不選就只匯入學生。';
        };
        m.querySelector('.gc-list').oninput = e => { const r = rows[e.target.dataset.i]; r.no = e.target.value === '' ? null : +e.target.value; r.guess = false; e.target.closest('label').classList.remove('guess'); m.draw(); };
        m.draw();
      },
      on: v => {
        if (!v) return; if (v !== 'save') { const id = v.slice(1); on.has(id) ? on.delete(id) : on.add(id); $('#modal').draw(); return false; }
        const n = $('#gn').value.trim(), bad = !n ? '請填班級代號' : GC.problem(selected()) || (on.size === 1 || on.size > GC.MAX_TEAM ? '要選 2 到 9 組，或都不選' : '') || GC.empty(selected(), use()); if (bad) { toast(bad); return false; }
        applyRoster(n, selected(), use());
      }
    });
    if (v && C.on) await publishRoster(selected());
    return !!v;
  }
  function applyRoster(name, rows, groups) {
    const size = Math.max(...rows.map(r => r.no)), old = Object.prototype.hasOwnProperty.call(save.classes, name) ? save.classes[name] : null, n = groups.length || Math.min(old ? old.teams : autoTeams(rows.length), rows.length);
    setClass(name, size, old ? old.questions : 12, n); const k = K(), team = GC.assign(rows, groups).team, at = new Map(rows.map(r => [r.no, r]));
    k.seats.forEach(s => { const r = at.get(s.no), was = s.out; if (r) { delete s.out; if (was) s.absent = false; } else if (s.no <= size) s.out = s.absent = true; if (!groups.length) return; if (r) s.team = team[r.id]; else delete s.team; });
    if (groups.length) for (const id in k.battles) Object.assign(k.battles[id].b, { t: {}, spoke: [] });
    undo = null; held = {}; store(); toast(`匯入 ${rows.length} 人${groups.length ? `，分成 ${groups.length} 隊` : ''}${size > rows.length ? `；${size - rows.length} 個空號不上場` : ''}`);
  }

  /* 分組：拖座號到別隊；也可以先點座號，再點隊伍（或按隊號）。 */
  async function groups() {
    const k = K(), all = seats().filter(s => !s.out), even = R.evenTeams(all, k.teams), chip = s => `<button class="chip ${s.absent ? 'dim' : ''}" data-no="${s.no}">${s.no}</button>`;
    const v = await ask(`<div class="panel" style="--w:84em"><h2>分組</h2><p class="lead">${I('hand')} 拖座號，或點座號再點隊伍</p><div class="groups">${Array.from({ length: k.teams }, (_, i) => `<div class="group box" data-t="${i + 1}"><h3>第 ${i + 1} 隊<small></small></h3><div class="chips">${all.filter(s => R.teamFor(s, even, k.teams) === i + 1).map(chip).join('')}</div></div>`).join('')}</div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="even">照座號平均分</button><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="save">儲存</button></div></div>`, {
      esc: true,
      ready: m => {
        const g = m.querySelector('.groups'), chips = () => g.querySelectorAll('.chip'); let d = null, sel = null, dragged = false;
        const count = () => g.querySelectorAll('.group').forEach(e => { const n = e.querySelectorAll('.chip').length; e.querySelector('small').textContent = n ? n + ' 人' : '空的，不上場'; });
        const pick = c => { if (sel) sel.classList.remove('sel'); sel = c === sel ? null : c; if (sel) sel.classList.add('sel'); g.classList.toggle('aim', !!sel); };
        const put = (c, t) => { const box = t.querySelector('.chips'); box.insertBefore(c, [...box.children].find(x => x !== c && +x.dataset.no > +c.dataset.no) || null); };
        const move = (c, t, before) => { if (sel) pick(sel); glide(chips(), () => { if (before) before(); if (t) put(c, t); }); count(); if (t) S.sfx('card'); };
        const over = e => { const x = document.elementFromPoint(e.clientX, e.clientY), t = x && x.closest('.group'); if (d.t !== t) { if (d.t) d.t.classList.remove('over'); d.t = t; if (t) t.classList.add('over'); } };
        g.onpointerdown = e => { const c = e.target.closest('.chip'); dragged = false; if (c && !d && e.button === 0) d = { c, id: e.pointerId, x: e.clientX, y: e.clientY, t: null, on: false }; };
        g.onpointermove = e => {
          if (!d || e.pointerId !== d.id) return; const x = e.clientX - d.x, y = e.clientY - d.y;
          if (!d.on) { if (Math.hypot(x, y) < 7) return; d.on = dragged = true; g.setPointerCapture(d.id); if (sel) pick(sel); d.c.classList.add('drag'); g.classList.add('aim'); S.sfx('tap'); }
          d.c.style.transform = `translate(${x}px,${y}px) scale(1.18)`; over(e);
        };
        const end = e => { if (!d || e.pointerId !== d.id) return; const { c, t, on } = d; d = null; if (!on) return; if (t) t.classList.remove('over'); g.classList.remove('aim'); move(c, e.type === 'pointerup' && t !== c.closest('.group') ? t : null, () => { c.classList.remove('drag'); c.style.transform = ''; }); };
        g.onpointerup = g.onpointercancel = end;
        g.onclick = e => { if (dragged) { dragged = false; return; } const c = e.target.closest('.chip'), t = e.target.closest('.group'); if (c) return pick(c); if (sel && t) move(sel, t); };
        const esc0 = onkeydown; onkeydown = e => { if (d) return; esc0(e); const t = sel && g.querySelector(`[data-t="${e.key}"]`); if (t) move(sel, t); };
        m.even = () => { if (sel) pick(sel); glide(chips(), () => chips().forEach(c => put(c, g.querySelector(`[data-t="${even.get(+c.dataset.no)}"]`)))); count(); };
        count();
      },
      on: v => {
        if (v === 'even') { $('#modal').even(); return false; }
        if (v !== 'save') return;
        const at = {}; document.querySelectorAll('#modal .chip').forEach(c => { at[c.dataset.no] = +c.closest('.group').dataset.t; });
        const auto = all.every(s => at[s.no] === even.get(s.no)); all.forEach(s => { if (auto) delete s.team; else s.team = at[s.no]; });
        undo = null; held = {}; store(); toast('分組已儲存');
      }
    });
    B ? battleUI() : title(); return v;
  }

  const FAIL = { off: '關閉', std: '標準', hard: '緊張' };
  async function options() {
    const v = await ask(`<div class="panel" style="--w:40em"><h2>設定</h2><div class="form" style="margin-top:1em">
      <label class="field">配樂音量<input type="range" id="vm" min="0" max="1" step=".05" value="${save.music}"></label><label class="field">音效音量<input type="range" id="vs" min="0" max="1" step=".05" value="${save.sfx}"></label>
      ${UI.intensity()}
      <button class="pledge box" data-v="raid"><span>${I('bell')} 課堂共鬥</span><b>${save.raidOpen ? '開放' : '封印中'}</b></button>
      <button class="pledge box" data-v="rules"><span>完整規則</span><b>${save.fullRules ? '開' : '關（快攻）'}</b></button>
      <div class="row center" id="plans" ${save.fullRules ? 'hidden' : ''}>快攻${Q.plans.map(n => `<button class="btn box small ${n === Q.planOf(save.rallyPlan) ? 'on' : ''}" data-v="plan${n}">${n} 題</button>`).join('')}</div>
      <div class="form" id="classic" ${save.fullRules ? '' : 'hidden'}>
      <button class="pledge box" data-v="timer"><span>作答倒數</span><b id="tm">${save.timer ? '開' : '關'}</b></button>
      <button class="pledge box" data-v="story"><span>劇情</span><b id="sy">${save.story !== false ? '開' : '關'}</b></button>
      <button class="pledge box" data-v="fail"><span>失敗機制<br><span class="label">魔王會吞書頁，吞光就輸。下一場開戰時生效</span></span><b id="fa">${FAIL[save.fail || 'std']}</b></button></div>
      <button class="pledge box" data-v="fin"><span>最後一擊<br><span class="label">魔王快倒下時，選武器畫圖形。下一場開戰時生效</span></span><b id="fi">${save.fin !== false ? '開' : '關'}</b></button>
      <div class="row"><button class="btn box small" data-v="wand">體感手機</button><button class="btn box small" data-v="full">全螢幕</button><button class="btn box small" data-v="out">匯出備份</button><button class="btn box small" data-v="in">匯入備份</button><button class="btn box small" data-v="odds">抽卡機率</button></div></div>
      <div class="row center" style="margin-top:1.4em"><button class="btn box main" data-v="ok">完成</button></div></div>`, {
      ready: () => { $('#vm').oninput = e => { save.music = +e.target.value; S.setVol('music', save.music); }; $('#vs').oninput = e => { save.sfx = +e.target.value; S.setVol('sfx', save.sfx); }; },
      on: (v, b) => {
        if (v === 'rules') {
          save.fullRules = !save.fullRules;
          b.querySelector('b').textContent = save.fullRules ? '開' : '關（快攻）';
          $('#plans').hidden = save.fullRules; $('#classic').hidden = !save.fullRules; return false;
        }
        if (v.startsWith('plan')) {
          save.rallyPlan = Q.planOf(+v.slice(4));
          document.querySelectorAll('#plans button').forEach(e => e.classList.toggle('on', e === b)); return false;
        }
        if (v === 'intensity') { FX.setSoft(!UI.calm); $('#modal [data-v=intensity] b').textContent = UI.calm ? '柔和' : '完整'; return false; }
        if (v === 'story') { save.story = save.story === false; $('#sy').textContent = save.story ? '開' : '關'; return false; }
        if (v === 'fin') { save.fin = save.fin === false; $('#fi').textContent = save.fin ? '開' : '關'; return false; }
        if (v === 'fail') { const a = Object.keys(FAIL); save.fail = a[(a.indexOf(save.fail || 'std') + 1) % a.length]; $('#fa').textContent = FAIL[save.fail]; return false; }
        if (v === 'timer') { save.timer = !save.timer; $('#tm').textContent = save.timer ? '開' : '關'; return false; }
        if (v === 'full') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => toast('這個瀏覽器不支援全螢幕')); return false; }
        if (v === 'out') { backup(''); return false; }
        if (v === 'in') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); if (!valid(d)) throw 0; const n = x => Object.keys(x.classes).join('、') || '沒有班級'; if (await sure('用備份蓋掉現在的資料？', `備份：${n(d)}。目前：${n(save)}。蓋掉前會先下載一份目前的資料。`, '覆蓋')) { backup('覆蓋前'); save = migrate(d); save.raidOpen = false; store(); await wait(600); } location.reload(); } catch (e) { toast('這不是鐘響討伐的備份檔，沒有更動資料'); } }; i.click(); return false; }
      }
    });
    store();
    if (v === 'raid') {
      if (save.raidOpen || await sure('開放課堂共鬥？', '這台電腦的所有班級都能選課開戰。', '開放')) {
        save.raidOpen = !save.raidOpen; store();
        if (!save.raidOpen && B) { title(); toast('戰鬥已保留'); }
      }
      return options();
    }
    if (v === 'odds') { await odds(); return options(); } if (v === 'wand') { await AR.pair(); return options(); }
    B ? battleUI() : title();
  }
  function backup(tag) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(save)], { type: 'application/json' })); a.download = '鐘響討伐備份' + tag + '-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  const valid = d => d && d.classes && typeof d.classes === 'object' && Object.keys(d.classes).length > 0 && Object.values(d.classes).every(c => c && Array.isArray(c.seats) && c.size >= 2 && c.size <= c.seats.length && c.battles && c.missed && c.cleared && c.tasks && c.seats.every(s => s && Array.isArray(s.deck) && Array.isArray(s.debts) && s.deck.every(x => Object.prototype.hasOwnProperty.call(R.CARDS, x.id)))) && (d.cur === null || Object.prototype.hasOwnProperty.call(d.classes, d.cur));
  const odds = () => { const c = R.CFG.rates; return ask(`<div class="panel" style="--w:40em"><h2>抽卡機率</h2><div class="stats" style="grid-template-columns:repeat(3,1fr)"><div><div class="num">${c.common * 100}%</div>普通</div><div><div class="num">${c.rare * 100}%</div>稀有</div><div><div class="num">${c.legend * 100}%</div>傳說</div></div><p class="lead">連續 ${R.CFG.pity} 抽之內，至少出一張稀有以上。<br>抽卡券只能靠答題、任務或老師給，不能買。</p><div class="row center"><button class="btn box main" data-v="1">知道了</button></div></div>`, { esc: true }); };

  /* ---------- 劇情 ---------- */
  // 每段劇情每班只自動播一次；關掉劇情時一律當作看過
  const told = id => save.story === false || !!(K().story || {})[id];
  const tell = id => { if (save.story === false) return; (K().story || (K().story = {}))[id] = 1; store(); };
  /* 開場的二選一：兩邊都有好處，沒有選錯這回事。 */
  async function choose(sy, key) {
    const p = sy.pick, v = await ask(`<div class="panel" style="--w:58em"><h2>${esc(p.q)}</h2><p class="lead">${N('hand')}</p><div class="cols pick"><button class="bet box" data-v="a"><h3>${esc(p.a[0])}</h3><p class="ef" ${tip('蓄力', '每一隊蓄力兩格，下次上場打得更重')}>${row(N('all'), N('bolt', '+2'))}</p></button><button class="bet box" data-v="b"><h3>${esc(p.b[0])}</h3><p class="ef" ${tip('先攻', '魔王先少 5% 血量')}>${row(N('skull'), N('heart', '−5%'))}</p></button></div></div>`, { ready: m => digits(m, '.bet') });
    await scene([p[v].slice(1)], { key, name: sy.name }); tell(key + 'open');
    if (v === 'a') { R.applyMission(bt(), 'charge'); store(); battleUI(); UI.signal('rally','+2'); toast(row(N('all'), N('bolt', '+2')), 1); } else await strike(R.applyMission(bt(), 'strike'));
    store();
  }
  /* 血量降到三分之二、三分之一時，魔王想起一段往事。 */
  async function beats() {
    const sy = STORY[cur.key], h = bt().hp / bt().max; if (!sy) return;
    const ids = [['m1', 0.67], ['m2', 0.34]].filter(([x, at]) => h <= at && !told(cur.key + x)).map(x => x[0]); if (!ids.length) return;
    await scene(ids.flatMap(x => sy[x]), { key: cur.key, name: sy.name }); ids.forEach(x => tell(cur.key + x));
  }
  /* 故事頁：看過的可以重看。 */
  async function journal() {
    const has = id => !!(K().story || {})[id], all = [['pro', STORY.prologue.name], ...L.filter(l => STORY[l.key]).map(l => [l.key, `${l.key}　${STORY[l.key].name}`]), ['end', STORY.epilogue.name]], open = id => has(id) || has(id + 'open');
    const v = await ask(`<div class="panel" style="--w:44em"><h2>故事</h2><p class="lead">頁邊的詞：${L.filter(l => STORY[l.key]).map(l => has(l.key + 'win') ? STORY[l.key].word : '？？').join('、')}</p><div class="form">${all.map(([id, name]) => `<button class="pledge box" data-v="${id}" ${open(id) ? '' : 'disabled'}><b>${open(id) ? esc(name) : '？？？'}</b><span class="label">${open(id) ? '重看' : '還沒發生'}</span></button>`).join('')}</div><div class="row center" style="margin-top:1.2em"><button class="btn box main" data-v="">返回</button></div></div>`, { esc: true });
    if (!v) return title();
    const one = v === 'pro' ? STORY.prologue : v === 'end' ? STORY.epilogue : null;
    if (one) await scene(one.lines, one);
    else { const sy = STORY[v]; await scene([...sy.open, ...(has(v + 'm1') ? sy.m1 : []), ...(has(v + 'm2') ? sy.m2 : [])], { key: v, name: sy.name }); if (has(v + 'win')) await scene(sy.win, { key: v, name: sy.name, healed: true, word: sy.word }); }
    return journal();
  }

  /* ---------- 戰鬥 ---------- */
  let held = {}, B = null, busy = false, undo = null; // B：{l, b, order, requeue, used, stats, day}
  const bt = () => B.b;

  function questionOrder(k, l) {
    // 在家卡住的和前幾堂答錯的題，穿插在新題之間。
    const m0 = k.missed[l.id] || (k.missed[l.id] = []), stuck = ((k.stuck || {})[l.id] || []).filter(n => l.qs[n]);
    if (k.stuck) delete k.stuck[l.id];
    stuck.forEach(n => { if (!m0.includes(n)) m0.push(n); });
    const miss = m0.filter(n => !stuck.includes(n)), rest = freshFirst(k, l).filter(n => !m0.includes(n));
    const order = [...R.shuffle(stuck, rnd), ...R.shuffle(miss, rnd)];
    order.forEach((m, n) => rest.splice(Math.min(rest.length, n * 2 + 1), 0, m));
    return { order: rest, stuck };
  }

  async function start(i) {
    if (!save.raidOpen) return ask(`<div class="panel chime">${Icons.bell(false)}<h2>共鬥封印中</h2>
      <p class="lead">鐘還沒響，三頁故事等著全班一起翻開。</p><button class="btn box main" data-v="">返回</button></div>`, { esc: true });
    if (!K() && !(await classForm(true))) return title();
    const l = L[i], k = K(), day = today();
    let s = k.battles[l.id];
    newDay();
    if (!fullFor(k, l.id)) {
      if (!teams().length) return toast('座位設定裡沒有人出席');
      s = Q.start(k, l.id, Link.dayNo(), save.rallyPlan, save.fin !== false, () => questionOrder(k, l).order);
    }
    // 失敗後還沒搶完就離開，回來先接著搶
    if (s && s.claw) {
      B = s; cur = l; undo = null;
      if (await ask(`<div class="panel" style="--w:42em"><h2>先搶回戰果？</h2><p class="lead">${N('heart', '+' + s.claw.dealt)}　還有 ${s.claw.n} 題，每對一題 ${N('heart', '−⅓')}</p><div class="row center"><button class="btn box" data-v="">不搶了，直接開戰</button><button class="btn box main" data-v="1">開始搶</button></div></div>`)) await claw(); else { delete s.claw; store(); }
    }
    if (!s?.rally && (!s || (!s.legacy && s.day !== day) || s.ended)) {
      const lost = s && s.b.lost, carry = s && !lost ? s.b.hp : 0, ratio = lost ? s.b.hp / s.b.max : 0;
      // 每堂的次數限制跟著場次走，所以同一天只能有一場還在打
      for (const id in k.battles) {
        const o = k.battles[id], ol = L.find(x => x.id === id); if (id === l.id || o.ended || o.day !== day) continue;
        if (o.used) { if (!await sure(`${ol ? ol.boss : '另一場'}還沒收兵`, '開新的一場前，會先替那一場收兵：血量保留，出席的人各得一張抽卡券。', '收兵，開新的一場')) return title(); payout(id, day, present().map(s => s.no)); settle(id, o, false); }
        if (o.b.hp === o.b.max) delete k.battles[id]; else o.ended = true;
      }
      const { order: rest, stuck } = questionOrder(k, l);
      seats().forEach(R.startSession);
      s = k.battles[l.id] = { b: R.newBattle(k.questions, carry, R.classAccuracy(seats()), R.classPower(seats()) * (k.ease || 1), { mode: save.fail || 'std', par: R.parOf(k.grd), ratio, fin: save.fin !== false }), again: !!lost, order: rest, stuck, requeue: [], used: 0, plan: k.questions, day, stats: { right: 0, total: 0, best: 0, miss: [] } };
      // 回家練習點亮的燈，換成每一隊一樣多的蓄力
      const n = (k.lamps || []).length; if (n) { s.lamps = n; k.lamps = []; teams().forEach(T => { R.st(s.b, T).charge = R.lampSteps(n, k.size) * R.CFG.chargeStep; }); }
    }
    B = s; B.l = undefined; cur = l; undo = null; held = {}; store();
    if (!B.used && !B.shown) UI.rehearse(l.key, l.boss, l.epithet);
    S.music('tower'); pt.setAmbient(l.ambient); $('#bg').style.cssText = cut(ART['bg' + l.key]) + ';opacity:.6';
    const sy = STORY[l.key], fresh = !B.rally && sy && !told(l.key + 'open') && !B.used;
    if (fresh) {
      busy = true; $('#screen').innerHTML = ''; $('#stage').classList.add('off');
      if (!told('pro')) { await scene(STORY.prologue.lines, { bg: STORY.prologue.bg, name: STORY.prologue.name }); tell('pro'); }
      await scene(sy.open, { key: l.key, name: sy.name });
    }
    boss.load(RAW['b' + l.key], l.tint, true); $('#stage').classList.remove('off'); battleUI();
    UI.heat(B.streak || 0);
    if (B.rally) {
      if (!B.shown) { B.shown = true; store(); await UI.entrance(l.key, l.boss, l.epithet); }
      return rally();
    }
    if (B.pending) return finish();
    busy = true;
    // 每堂開場播一次登場動畫，同一堂重開只出橫幅。接著打的，再報一次剩多少血
    const left = B.again ? N('undo') + N('heart', bt().hp) : bt().hp < bt().max ? N('heart', bt().hp) : '';
    const first = !B.used && !B.shown;
    if (first) { B.shown = 1; store(); await UI.entrance(l.key, l.boss, l.epithet); }
    if (!first || left) { S.sfx('roar'); FX.shake($('#stage'), 10); await banner(l.boss, !B.used && left || esc(l.epithet), 1); } if (B.lamps && !B.used && !B.lit) { B.lit = 1; store(); S.sfx('level'); for (let i = 0; i < B.lamps; i++) setTimeout(() => pt.burst(innerWidth * (0.12 + 0.76 * (i + 0.5) / B.lamps), innerHeight * (0.72 + rnd() * 0.08), 16, { kind: 'star', r: 3, v: 130, g: -40, life: 1.4, cols: ['#f2c94c', '#fff6d6'] }), i * 70); await banner(`${B.lamps} 盞燈亮著`, N('all') + N('bolt', `+${Math.round(R.lampSteps(B.lamps, k.size) * R.CFG.chargeStep * 100)}%`), 1); }
    if (fresh) await choose(sy, l.key); if (!bt().brink && R.finReady(bt())) { bt().hp = R.lineOf(bt()); await brink(); } /* 舊存檔可能已經低於兩成 */ if (B.used >= B.plan) return lastCall(); if (bt().vote) await vote(); busy = false; say(R.pick(l.lines, rnd)); battleUI();
  }
  let cur = null;

  function battleUI() {
    if (!B) return;
    if (B.rally) return rallyUI();
    const b = bt(), tm = teams(); b.noFog = !save.timer;
    const h = b.hp / b.max, left = Math.max(0, B.plan - B.used);
    if (!$('#p-tms')) {
      $('#screen').innerHTML = `<div class="top"><div><div class="label" id="p-up" ${tip('上過場的隊', '還沒上場的隊，點名時優先')}></div><div class="tms" id="p-tms"></div></div>
      <div class="bossbar"><h2 ${tip(cur.boss, `${cur.key}〈${cur.title}〉`)}>${cur.boss}</h2><div class="hpbar box" style="--h:${h}"><span><i class="lag"></i><i class="now"></i>${b.fin ? '<u></u>' : ''}</span><b></b></div><div id="p-in"></div></div>
      <div class="info" id="p-info"></div></div>
      <div class="say box" id="say"></div><div class="omen" id="p-it" hidden></div>
      <div class="ward box" id="p-w" hidden><span class="w-t" ${tip('書頁', '全班的生命。每三題被吞一次，吞光就輸', 1)}><span class="pgs"></span><b id="p-pg"></b></span><span class="w-t" ${tip('護頁', '每一隊比對手勢都會累積。滿了就擋下全部，過線少掉 1 頁', 1)}>${I('shield')}<span class="gbar"><i></i><u></u></span></span><span class="w-t tag" id="p-st"></span></div>
      <div class="bottom"><button class="act box main" data-a="hand" ${tip('舉手出招', '自願的小隊上場攻擊')}>${I('atk')}<h3>舉手</h3></button><button class="act box" data-a="call" ${tip('點名', '抽一隊上場，還沒上場的優先')}>${I('dice')}<h3>點名</h3></button><button class="act box" data-a="volley" ${tip('全班齊答', '每一隊比手勢，答對的隊一起打')}>${I('hand')}<h3>齊答</h3></button><button class="act box" data-a="task" ${tip('任務點', '完成一項任務，翻一張牌')}>${I('flag')}<h3>任務</h3></button>
      <div class="side"><button class="btn box small" data-a="menu" ${tip('選單', '', 1)}>${I('menu')}</button><button class="btn box small" data-a="undo" ${tip('復原', '回到上一步', 1)}>${I('undo')}</button></div></div>`;
    }
    // 只換有變的部分，血條和蓄力條才能從舊值滑到新值
    const set = (id, html) => { const e = $(id); if (e.was !== html) { e.innerHTML = html; e.was = html; } };
    set('#p-up', N('all', `${tm.filter(up).length}／${tm.length}`));
    set('#p-tms', tm.map(T => `<div class="tm"><b>${T.id}</b><span class="ch"><i></i></span></div>`).join(''));
    document.querySelectorAll('#p-tms .tm').forEach((e, n) => { e.classList.toggle('did', up(tm[n])); e.querySelector('i').style.transform = `scaleX(${st(tm[n]).charge / R.CFG.chargeMax})`; });
    // 魔王身上的狀態：只留還有作用的
    const buff = (k, id, n) => `<span class="buff" ${tip(R.INTENTS[id].name, R.INTENTS[id].text, 1)}>${I(k)}${n ? `<b>${n}</b>` : ''}</span>`;
    set('#p-in', (b.shell ? buff('shell', 'shell') : '') + (b.fogLeft ? buff('fog', 'fog', b.fogLeft) : '') + (b.intent === 'drain' ? buff('drain', 'drain') : '') + (b.intent === 'ink' ? buff('ink', 'ink', b.inks) : ''));
    set('#p-info', `<div class="num" ${tip('還剩幾題', '', 1)}>${N('time', Math.ceil(left))}</div>`);
    wardUI(set); $('[data-a=undo]').disabled = !undo;
    bossUI(b, h);
  }
  function bossUI(b, h) {
    boss.shell = b.shell ? 1 : 0; boss.rage = h < 0.35 ? 1 : 0; boss.kind = { petal: 1, dust: 2 }[cur.ambient] || 0; boss.brinkTo = b.brink ? 1 : 0; if (b.hp > 0 && !B.ended) S.music(h < .35 ? 'boss' : 'tower'); // 前段播塔曲，血剩三成五才換魔王曲
    $('.hpbar').classList.toggle('brink', !!b.brink); $('.hpbar').style.setProperty('--h', h); rollHp($('.hpbar b'), b.hp, b.max);
  }
  /* 書頁列：剩幾頁、護頁到哪裡、照現在會少幾頁。只寫全班，不寫是哪一隊。 */
  function wardUI(set) {
    const b = bt(), w = $('#p-w'); if (b.breaker && !hero()) { b.breaker = null; b.stance = null; } /* 破招的隊都離開了 */ w.hidden = !b.mode; if (!b.mode) { $('#p-it').hidden = true; return; }
    const M = R.MODES[b.mode], pg = w.querySelector('.pgs'), n = Math.max(0, R.threat(b) - b.block), T = hero();
    if (pg.children.length !== M.pages) pg.innerHTML = '<i></i>'.repeat(M.pages);
    [...pg.children].forEach((e, i) => e.classList.toggle('gone', i >= b.pages));
    w.classList.toggle('risk', b.pages <= 2); w.querySelector('.gbar i').style.transform = `scaleX(${b.broken ? 1 : Math.min(1, R.guardOf(b) / M.full)})`; w.querySelector('.gbar u').style.left = 100 * M.half / M.full + '%';
    set('#p-pg', b.pages); const e = $('#p-it'), w1 = Math.max(1, b.wind); e.hidden = false; e.classList.toggle('near', b.wind <= 1 && n > 0); e.classList.toggle('safe', !n);
    set('#p-it', `<span ${tip('大招：吞書頁', `${w1} 題後，${b.broken ? '已經破招，不會少頁' : n ? `照現在會少 ${n} 頁。比對手勢可以護住` : '擋得住'}`, 1)}>${n ? N('eat', n) : N('shield', '')}${N('time', w1, 'lo')}</span>`);
    set('#p-st', [T ? `<span ${tip('破招', `第 ${T.id} 隊答對就取消大招`, 1)}>${N('burst', T.id)}</span>` : b.stance === 'def' ? `<span ${tip('守', '護頁多三成', 1)}>${N('shield', '+30%')}</span>` : b.stance === 'atk' ? `<span ${tip('攻', `傷害 ×${R.CFG.stance.atk}`, 1)}>${N('atk', '×' + R.CFG.stance.atk)}</span>` : '', b.block ? `<span ${tip('護盾', `擋下 ${b.block} 頁`, 1)}>${N('page', '+' + b.block)}</span>` : ''].join(''));
  }
  const hero = () => { const b = bt(); return b.mode && b.breaker ? teams().find(T => T.id === b.breaker) : null; };
  /* 記下這一題有幾隊答對：累積護頁，也更新這班平常的比例 */
  const ward = n => { const k = K(), t = teams().length; R.noteGest(k.grd || (k.grd = [0, 0]), R.guard(bt(), n, t)); };
  /* 每次大招前，全班舉手表決。 */
  async function vote() {
    const b = bt(), T = teams().find(x => x.id === b.cand) || R.callTeam(b, teams(), rnd); if (T) { b.cand = T.id; store(); } // 復原或重新整理，指定的隊不變
    const C = R.CFG.stance, first = !K().voted, pc = x => N('atk', '×' + x, x < 1 ? 'lo' : ''), n = Math.max(0, R.threat({ ...b, stance: null }) - b.block);
    const v = await ask(`<div class="panel vote"><h2>牠要吞書頁了</h2><p class="lead"><span ${tip('大招', `${b.wind} 題後吞頁。比對手勢可以護住`, 1)}>${N('time', b.wind)}${N('eat', n)}</span>${first ? '<br>書頁全部被吞掉就輸了。比對手勢能護住。' : ''}</p><div class="bets"><button class="bet box" data-v="def" ${tip('守', `護頁多三成，傷害 ×${C.def}`)}>${I('shield')}<h3>守</h3><p class="ef">${row(N('shield', '+30%'), pc(C.def))}</p></button><button class="bet box" data-v="atk" ${tip('攻', `傷害 ×${C.atk}，沒擋住就多少 1 頁`)}>${I('atk')}<h3>攻</h3><p class="ef">${row(pc(C.atk), N('page', '−1', 'lo'))}</p></button><button class="bet box" data-v="break" ${T ? '' : 'disabled'} ${tip('破招', T ? `第 ${T.id} 隊上場，答對就取消大招。傷害 ×${C.break}` : '沒有人出席')}>${I('burst')}<h3>破招${T ? `　${T.id} 隊` : ''}</h3><p class="ef">${row(N('ok'), X('eat'), pc(C.break))}</p></button></div>
      <div class="row center">${undo ? `<button class="btn box small" data-v="u">${I('undo')}復原</button>` : ''}<button class="btn box small" data-v="none" ${tip('照常打', '不選守、攻或破招')}>${I('skip')}都不選</button></div></div>`, { ready: m => { S.sfx('charge'); digits(m, '.bet'); } });
    if (v === 'u') return restore(undo);
    snap(); K().voted = 1; R.setStance(b, v === 'none' ? null : v, T && T.id); store(); battleUI();
    if (v === 'def') UI.signal('ward','+30%');
    if (v === 'atk') UI.signal('rally','×'+C.atk);
    if (v === 'break') return turn(T, false);
  }
  /* 大招落下 */
  async function pageHit(e) {
    const b = bt(), max = R.MODES[b.mode].pages;
    function pages(n) {
      $('#p-pg').textContent = n;
      document.querySelectorAll('.pgs i').forEach((x,i)=>x.classList.toggle('gone',i>=n));
    }
    pages(b.pages+e.loss);
    await UI.incoming({ m:{ a:e.loss+e.stop || 1, cancel:e.broken }, dmg:e.loss, blocked:e.stop,
      shield:b.block+e.stop, hp:b.pages, max, raid:true, defeat:b.lost,
      update(n,rest,instant) {
        pages(n);
        if (instant || !e.loss || n!==b.pages) return;
        document.querySelectorAll('.pgs i').forEach((x,i)=>{
          if (i<n || i>=n+e.loss) return;
          const r=x.getBoundingClientRect();
          pt.burst(r.left+r.width/2,r.top+r.height/2,8,{v:260,g:-80,life:1.3,cols:['#f7f7f2','#d8d4c8']});
        });
      }
    });
    battleUI();
  }
  /* 書頁歸零的最後機會，每場一次 */
  async function lastPage() {
    await banner('最後一頁', N('hand') + '一半以上的隊答對' + N('page', '+1'), 1);
    const all = teams(), qi = nextQ(), { ok } = await question(cur, qi, { volley: true, who: '最後一頁', others: all }); record(qi, ok.length * 2 >= all.length); R.assist(bt(), ok);
    const kept = R.stand(bt(), ok.length, all.length); store(); battleUI();
    if (kept) UI.signal('mend','+1',1,$('#p-pg'),'page'); else S.sfx('shell');
    await banner(kept ? '留住了' : '沒能留住', N('hand', `${ok.length}／${all.length}`) + (kept ? N('page', 1) : ''), 1);
  }
  function rollHp(e, to, max) {
    const from = e.hp == null || UI.calm ? to : e.hp, t0 = performance.now(); e.hp = to; const id = e.run = {};
    (function go() { if (e.run !== id) return; const k = from === to ? 1 : Math.min(1, (performance.now() - t0) / 500); e.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)) + '／' + max; if (k < 1) requestAnimationFrame(go); })();
  }
  function say(t) { const e = $('#say'); if (!e) return; e.textContent = t; e.classList.add('show'); clearTimeout(say.h); say.h = setTimeout(() => { const x = $('#say'); x && x.classList.remove('show'); }, 3600); }
  const snap = () => { undo = Q.snapshot(K()); };
  async function restore(u) {
    const quick = B.rally;
    save.classes[save.cur] = Q.restore(u); undo = null; held = {};
    B = (quick ? K().rallies : K().battles)[cur.id]; store();
    if (quick) UI.heat(B.streak || 0);
    boss.load(RAW['b' + cur.key], cur.tint); battleUI(); toast('已回到上一步'); if (bt().vote) return vote();
  }
  async function doUndo() { if (!undo || busy) return; busy = true; try { await restore(undo); } catch (err) { console.error(err); shut(); toast('這一步出了問題，進度已保留，請再按一次'); } finally { busy = false; } }

  /* 班上沒做過的題先出，才練得完整課。seen 是這班在這一課做過的題號。 */
  const seenOf = (k, l) => { const a = k.seen || (k.seen = {}); return Array.isArray(a[l.id]) ? a[l.id] : (a[l.id] = []); };
  const markSeen = qi => { const a = seenOf(K(), cur); if (!a.includes(qi)) a.push(qi); };
  const freshFirst = (k, l) => { const a = seenOf(k, l), all = R.shuffle(l.qs.map((_, n) => n), rnd); return [...all.filter(n => !a.includes(n)), ...all.filter(n => a.includes(n))]; };
  /* 出題：到期的錯題先出，再照順序；全部出完就重排，一樣是沒做過的先。 */
  function nextQ() {
    const i = B.requeue.findIndex(x => x.at <= bt().q);
    if (i >= 0) return B.requeue.splice(i, 1)[0].q;
    if (!B.order.length) B.order = freshFirst(K(), cur);
    return B.order.shift();
  }
  function record(qi, right) {
    const k = K(), m = k.missed[cur.id] || (k.missed[cur.id] = []), at = m.indexOf(qi);
    B.stats.total++; markSeen(qi);
    B.streak = right ? (B.streak || 0) + 1 : 0; UI.heat(B.streak);
    if (right) { B.stats.right++; if (at >= 0) m.splice(at, 1); }
    else { if (at < 0) m.push(qi); if (!B.stats.miss.includes(qi)) B.stats.miss.push(qi); if (!B.requeue.some(x => x.q === qi)) B.requeue.push({ q: qi, at: bt().q + 4 }); }
  }

  /* 顯示題目並等老師或學生點答案。回傳是否答對。 */
  /* o.others：其他隊邊看邊比手勢，公布答案後由老師點出答對的隊。o.volley：全班齊答。
     回傳 {right, ok}，ok 是答對的隊。 */
  function question(l, qi, o) {
    const q = l.qs[qi], ord = R.shuffle([0, 1, 2, 3], rnd), wrong = ord.filter(x => x !== q.a), cutX = o.clue ? R.pick(wrong, rnd) : -1, others = o.others || [];
    const T = q.t * (o.fog ? 0.6 : 1) * (o.volley ? 1.3 : 1), picked = new Set(); let raf = 0, t0 = performance.now(), tk = t0, warned = false, beat = 99, locked = false, right = false;
    // 這一擊會打多重：上場隊對錯先定底，每點一隊答對就往上跳
    const power = () => { const e = $('#pw'); if (!e) return; const h = o.power(right, picked.size); if (e.innerHTML === h) return; e.innerHTML = h; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };
    S.sfx('chalk');
    const body = questionBody(q, ord, cutX, o.volley);
    return ask(`<div class="panel q"><div class="head"><span class="fr"><b>${esc(o.who)}</b>${o.sub || ''}${B && l === cur && (B.stuck || []).includes(qi) ? `<span class="tag" ${tip('有人在家卡住的題', '', 1)}>${N('home')}</span>` : ''}</span><span>${o.clue ? `<span class="tag" ${tip('線索', '刪去一個錯的選項', 1)}>${N('eye')}</span>` : ''}</span></div>${body}
      ${save.timer ? '<div class="timebar"><i></i></div>' : ''}<div id="after">${others.length ? `<p class="cue" ${tip(o.volley ? '每一隊比手勢' : '其他隊比手勢', '討論好，用手指比 1–4，舉著不要換', 1)}>${N(o.volley ? 'all' : 'hand', '1–4')}</p>` : ''}<div class="row center" style="margin-top:.4em">${o.volley ? '<button class="btn box main" data-v="show">公布答案</button>' : '<button class="btn box small" data-v="none">沒有作答</button>'}</div></div></div>`, {
      ready: m => {
        (function run() { const i = m.querySelector('.timebar i'); if (!i || locked) return; const k = Math.max(0, 1 - (performance.now() - t0) / 1000 / T), s = Math.ceil(k * T); i.style.transform = `scaleX(${k})`; if (s <= 5 && s !== beat && s > 0) { beat = s; S.sfx('clock'); m.querySelector('.timebar').classList.add('low'); } if (k > 0) raf = requestAnimationFrame(run); else { S.sfx('bell'); toast('時間到'); } })();
        if (o.clue) UI.signal('insight','−1',1,m.querySelector('.opt.cut'));
        onkeydown = e => {
          // 按住不放，或畫面剛換就按到的鍵，一律不算
          if (e.repeat || performance.now() - tk < 550) { if (e.key === 'Enter') e.preventDefault(); return; }
          const hitBtn = s => { const b = m.querySelector(s); if (b) { e.preventDefault(); b.click(); } };
          if (e.key === 'Enter') hitBtn(locked ? '[data-v=next]' : '[data-v=show]');
          else if (locked && e.key >= '1' && e.key <= '9') hitBtn(`[data-v="g:${e.key}"]`);
          else if (locked && e.key === '0') hitBtn('[data-v=all]');
          else if (!locked && !o.volley && e.key >= '1' && e.key <= '4') { const b = m.querySelectorAll('.opt')[e.key - 1]; b && b.click(); }
        };
      },
      on: (v, btn) => {
        if (locked) {
          if (v === 'next') { if (picked.size || !others.length || warned) return true; warned = true; toast('都沒答對？再按一次繼續'); return false; }
          const flip = id => { picked.has(id) ? picked.delete(id) : picked.add(id); };
          if (v === 'all') { const full = picked.size === others.length; others.forEach(x => { full ? picked.delete(x.id) : picked.add(x.id); }); } else if (v.startsWith('g:')) flip(+v.slice(2));
          document.querySelectorAll('[data-v^="g:"]').forEach(e => e.classList.toggle('on', picked.has(+e.dataset.v.slice(2)))); power(); S.sfx('tick'); return false;
        }
        locked = true; tk = performance.now(); cancelAnimationFrame(raf); right = +v === q.a && v !== 'none' && v !== 'show';
        markAnswer(q, v);
        S.sfx(o.volley ? 'bell' : right ? 'right' : 'wrong');
        const g = document.querySelector('.opt.good').getBoundingClientRect(); if (right || o.volley) pt.burst(g.left + g.width / 2, g.top + g.height / 2, 40, { cols: ['#a8d694', '#f7f7f2', '#f2c94c'], v: 300, kind: 'star', r: 3 });
        $('#after').innerHTML = `<div class="note box"><span><strong class="good-t">${I(right || o.volley ? 'ok' : 'no', right || o.volley ? '' : 'bad-t')}</strong>${esc(q.n)}</span><button class="btn box main" data-v="next">繼續</button></div>` +
          (others.length ? `<div class="row center gs"><span ${tip('哪幾隊答對了？', '點隊號', 1)}>${N('hand')}${N('ok')}</span>${others.map(x => `<button class="btn box" data-v="g:${x.id}">${x.id}</button>`).join('')}<button class="btn box small" data-v="all">全部</button></div>` : '') + (o.power ? '<div class="pw" id="pw"></div>' : '');
        power();
        return false;
      }
    }).then(() => ({ right, ok: others.filter(x => picked.has(x.id)) }));
  }

  function markAnswer(q, v) {
    document.querySelectorAll('#modal .opt').forEach(e => {
      e.disabled = true; e.classList.remove('cut');
      e.classList.add(+e.dataset.v === q.a ? 'good' : e.dataset.v === v ? 'bad' : 'fade');
    });
  }
  function questionBody(q, ord, cutX, locked) {
    return `<div class="stem box">${esc(q.q)}</div>
      <div class="opts">${ord.map((x, n) => `<button class="opt box ${x === cutX ? 'cut' : ''}" data-v="${x}" ${x === cutX || locked ? 'disabled' : ''}><b>${n + 1}</b><span>${esc(q.o[x])}</span></button>`).join('')}</div>`;
  }

  /* ---------- 快攻 ---------- */
  function rallyUI() {
    const b = bt(), h = b.hp / b.max;
    if (!$('#rally-bar')) $('#screen').innerHTML = `<div class="bossbar" id="rally-bar"><h2>${esc(cur.boss)}</h2>
      <div class="hpbar box" style="--h:${h}"><span><i class="lag"></i><i class="now"></i>${b.fin ? '<u></u>' : ''}</span><b></b></div></div>`;
    bossUI(b, h);
  }
  const rallyControls = (key = 'data-v') => `<button class="btn box small" ${key}="undo" ${undo ? '' : 'disabled'}>${I('undo')}復原</button>
    <button class="btn box small" ${key}="pause">暫停</button>`;
  let keyAt = 0; // 畫面剛換時不收主鍵，連按空白才不會跳過判定
  function rallyKeys(m) {
    keyAt = performance.now();
    onkeydown = e => {
      const k = e.key.toLowerCase(), primary = k === ' ' || k === 'enter';
      if (primary) e.preventDefault(); // 焦點可能還在隊號上，別讓瀏覽器替它按下
      const v = primary ? m.querySelector('[data-primary]')?.dataset.v :
        k === '0' ? 'all' : k === 'h' ? 'half' : /^[1-9]$/.test(k) ? 'g:' + k : null;
      if (!v) return;
      e.preventDefault();
      if (!e.repeat && !(primary && performance.now() - keyAt < 450)) m.querySelector(`[data-v="${v}"]`)?.click();
    };
  }
  function askRally(turn) {
    const q = cur.qs[turn.qi], lamps = !B.used && B.lamps;
    const picked = new Set(), all = teams();
    // 沒點隊時主鍵不作用，零隊答對要自己按這個鈕
    const fire = () => { const e = $('#fire'), n = picked.size; e.innerHTML = n ? I('atk') + '出手' : '沒有隊答對'; e.toggleAttribute('data-primary', n > 0); };
    function reveal() {
      markAnswer(q);
      $('#after').innerHTML = `<div class="note box">${esc(q.n)}</div><p class="cue">答對的隊請舉手 <small>隊內一半以上答對就算</small></p>
        <div class="row center gs"><button class="btn box main" data-v="all">全部 <kbd>0</kbd></button>
        <button class="btn box main" data-v="half">過半 <kbd>H</kbd></button>
        ${all.map(t => `<button class="btn box" aria-pressed="false" data-v="g:${t.id}">${t.id}</button>`).join('')}
        <button class="btn box" id="fire" data-v="fire"></button></div>`;
      keyAt = performance.now(); fire();
    }
    S.sfx('chalk');
    return ask(`<div class="panel q rally"><div class="head"><b>快攻　${B.used + 1}／${B.plan}　${N('heart', bt().hp)}</b>
      ${lamps ? `<span class="tag">${I('lamp')}大家在家亮了 ${lamps} 盞燈</span>` : ''}
      <div class="row">${rallyControls()}</div></div>${questionBody(q, turn.ord, -1, true)}
      <div id="after"><div class="row center">${N('hand', '全班比 1–4')}<button class="btn box main" data-primary data-v="show">公布</button></div></div></div>`, {
      ready: m => { rallyKeys(m); if (turn.open) reveal(); },
      on: (v, b) => {
        if (v === 'show') { turn.open = true; store(); S.sfx('bell'); reveal(); return false; }
        if (v.startsWith('g:')) {
          const i = +v.slice(2);
          if (picked.has(i)) picked.delete(i); else picked.add(i);
          b.classList.toggle('on', picked.has(i)); b.setAttribute('aria-pressed', picked.has(i)); fire();
          S.sfx('tick'); return false;
        }
      }
    }).then(v => v === 'fire' ? [...picked] : v);
  }
  function rallyResult(turn) {
    const q = cur.qs[turn.qi], end = Q.done(B);
    const next = `<button class="btn box main" data-v="next" data-primary>${end ? '看結果' : '下一題'}</button>`;
    const content = turn.n ? `<b class="rally-ok">${N('hand', turn.label)}　${N('atk', B.dealt)}</b>` :
      `<div class="stem box">${esc(q.q)}</div><h2 class="good-t">${esc(answer(q))}</h2><div class="note box">${esc(q.n)}</div>`;
    return ask(`<div class="panel q rally ${turn.n ? 'rally-hit' : ''}">${content}
      <div class="row center">${rallyControls()}${next}</div></div>`, { ready: rallyKeys });
  }

  // 打擊沿用原本的粉筆招式，新牌依四個流派配色與落點。
  function showMove(star) {
    const { id, no } = star, card = R.CARDS[id], el = document.createElement('div');
    el.className = 'rally-move box';
    el.innerHTML = `<div style="${cut(ART[id] || ART.strike)}"></div>
      <span><b>${no ? no + ' 號' : '一位同學'}</b><strong>${esc(card.name)}</strong>${N('bolt', `+${Math.round((Q.boost - 1) * 100)}%`)}</span>`;
    const [x, y, w] = center();
    S.sfx('reveal', card.rar);
    return UI.timeline(2300, null, () => el.remove(), [
      [0, () => $('#floats').append(el)],
      [1480, () => { // 先在正中央亮相，出手時讓開魔王
        el.classList.add('go');
        if (UI.calm) return;
        const i = R.ORDER.indexOf(id) - R.ORDER.indexOf('string'), count = 3 + i % 4;
        if (!card.home) pt.move(id, x, y, w, 3);
        else for (let j = 0; j < count; j++) {
          const t = j / count, a = t * 2 * Math.PI;
          const dx = Math.cos(a) * w * .28, dy = Math.sin(a) * w * .24;
          if (i < 4) pt.fly(x + dx, y + dy, x, y, '#ffe9a6');
          else if (i < 8) pt.burst(x + dx, y + .18 * w, 18, { kind: 'shard', cols: ['#ff935a', '#ffebbd'], r: 11, up: 360, g: 980 });
          else if (i < 12) pt.burst(x + dx, y + dy, 24, { cols: ['#73cced', '#1e536a'], r: 9, v: 280 });
          else pt.slash(x + dx * .46, y + dy * .46, w * .91, a + .4, '#a8edc3');
        }
      }],
      [1960, () => {
        S.sfx('impact', 2);
        if (!UI.calm) { pt.ring(x, y, w * .44, cur.tint); FX.shake($('#boss'), 8); }
      }]
    ], true);
  }

  async function rally() {
    for (;;) {
      const turn = B.turn ||= { qi: nextQ(), ord: R.shuffle([0, 1, 2, 3], rnd) };
      store();
      let v;
      if (B.weapon) {
        v = await finale({ id: B.weapon.team }, B.weapon.aid);
        if (v?.raw) continue;
      } else if (turn.n != null) {
        v = await rallyResult(turn);
        if (v === 'next') {
          if (Q.done(B)) return rallyEnd();
          delete B.turn; continue;
        }
      } else {
        v = await askRally(turn);
        if (v !== 'pause' && v !== 'undo') {
          snap();
          const out = Q.hit(K(), B, v, Link.dayNo(), rnd);
          record(turn.qi, out.right);
          const label = v === 'half' ? '過半合擊' : v === 'all' ? '全班合擊' : out.ok.join('、') + ' 隊合擊';
          Object.assign(turn, { n: out.n, label });
          store();
          if (out.star) await showMove(out.star);
          if (out.dmg) {
            const shot = attack(out.raw, out.dmg, [{ k: 'all', label, op: '+', n: out.raw }]);
            shot.id = 'chorus'; shot.record = false;
            await strike(shot);
          }
          continue;
        }
      }
      if (v === 'pause') return rallyEnd();
      if (v === 'undo' && undo) await restore(undo);
    }
  }
  async function rallyEnd() {
    Q.stop(K(), cur.id); undo = null; store();
    if (bt().over) S.music('win');
    const miss = B.stats.miss.map(i => cur.qs[i]);
    await ask(`<div class="panel rally-end"><h2>${bt().over ? '打倒了！' : '下次接著打'}</h2>
      ${miss.length ? `<h3>錯題</h3><div class="review">${miss.map(q => `<div class="box">${esc(q.q)}　<b class="good-t">${esc(answer(q))}</b></div>`).join('')}</div>` : ''}
      ${B.roll?.length ? `<p class="roll-call">${Q.roll(K(), B).map(x => `<span>${x.no ? x.no + ' 號' : '一位同學'}　<b>${esc(R.CARDS[x.id].name)}</b></span>`).join('')}</p>` : ''}
      <div class="row center"><button class="btn box main" data-primary data-v="title">${I('home')}回標題</button></div></div>`, { ready: rallyKeys });
    title();
  }

  /* ---------- 攻擊演出 ---------- */
  /* help：助攻的隊。每一隊先把自己加的傷害送出去，再合成一擊 */
  // 依實際答對次數累計。每隊只加「加入這隊前後」的差，取整誤差不會累積。
  function withTeams(parts, list, value) {
    const counts = new Map();
    for (const t of list) counts.set(t.id, (counts.get(t.id) || 0) + 1);
    let k = 0, prev = value(0);
    for (const [id, count] of counts) {
      k += count;
      const sum = value(k);
      parts.push({ k: 'hand', label: id + ' 隊', op: '+', n: sum - prev, value: sum });
      prev = sum;
    }
    return parts;
  }
  function attackParts(T, card, chain, right, list, share, proxy) {
    const args = [bt(), T, card, chain, right];
    return withTeams(R.parts(...args, 0, proxy), list, k => {
      const n = R.damage(...args, share(k));
      return proxy ? Math.round(n * 1.5) : n;
    });
  }
  function attack(raw, dmg, parts, quiet) {
    const b = bt(), best = B.peak ?? B.stats.best;
    const record = !!dmg && raw > best;
    B.peak = Math.max(best, dmg ? raw : 0);
    return { raw, dmg, parts, quiet, record, hp: b.hp, max: b.max, kill: b.over, tint: cur.tint, heat: B.streak, raid: true };
  }
  async function strike(o) {
    if (typeof o === 'number') {
      const raw = Math.round(bt().max * .05);
      o = attack(raw, o, [{ k: 'all', label: '合力一擊', op: '+', n: raw }]);
      store();
    }
    if (o.raw) await blow(o);
    battleUI();
    if (!bt().over && o.dmg) say(R.pick(o.quiet ? ['再來。', '還沒完。', '下一個是誰？'] : cur.hurt, rnd));
  }
  async function healShow(n) { if (n <= 0) return; battleUI(); await UI.showEffect(()=>UI.signal('drain','+'+n)); }
  function intentFx(id) {
    const b = bt();
    if (id === 'shell') UI.signal('plate','40%');
    if (id === 'fog') UI.signal('slow',b.fogLeft,1,$('#p-in'),'fog');
    if (id === 'drain') UI.signal('drain','6%');
    if (id === 'ink') UI.signal('enrage','+1',1,null,'ink');
  }

  /* 魔王被打到剩兩成血：停住，做牠自己的動作，露出破綻。每場一次，之後維持這個姿勢 */
  async function brink() {
    const b = bt(); if (b.brink || !R.finReady(b)) return;
    if (!B.rally) await beats();
    const [name, text, line] = cur.brink || ['破綻', '牠快倒下了。', '……'], [x, y, w] = center();
    b.brink = 1; store(); battleUI(); say(line);
    toast(esc(name) + ' · ' + esc(text) + '　' + N('star', '武器收尾'), 1);
    if (UI.calm) return;
    S.sfx('charge');
    const cues = [];
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7;
      cues.push([i * 28, () => pt.fly(x + Math.cos(a) * w * .6, y + Math.sin(a) * w * .5, x, y, cur.tint)]);
    }
    cues.push([510, () => {
      pt.ring(x, y, w * .6, cur.tint); S.sfx('land');
      pt.burst(x, y, 54, { v: 380, life: .5, cols: [cur.tint, '#fffdf4'] });
    }]);
    await UI.timeline(820, null, () => {}, cues);
  }
  // 武器選定前先記下待辦，落筆後先扣血、推進回合並存檔，再播放分數。
  async function finale(T, aid) {
    await brink(); const b = bt(); if (!T || !R.finReady(b)) return;
    const k = K(), best = k.arms || (k.arms = {});
    let shot;
    const choosing = AR.choose(T, { hp: b.hp, max: b.max, best, aid: aid || 0, settle: h => {
      const force = window.Arms.force(h.s), before = b.hp, parts = R.finParts(b, h.w.power, force, aid);
      const raw = B.rally ? Q.swing(B, h.w.power, force) : R.finHit(b, h.w.power, force, aid);
      if (h.pts !== h.w.shape) best[h.w.id] = Math.max(best[h.w.id] || 0, Math.round(h.s * 100));
      h.raw = raw; shot = attack(raw, before - b.hp, parts);
      B.stats.best = Math.max(B.stats.best, raw);
      if (B.pending) { B.pending.total += shot.dmg; advance(); }
      store();
    } });
    let action;
    if (B.rally) {
      // 沿用選武器視窗的關閉動作，未落筆即可停下，續打時接回同一擊。
      const fin = $('#modal .fin');
      if (B.weapon.half) fin.querySelector('h2').textContent = '最後一擊 · 舉手隊伍從左數';
      const controls = document.createElement('div');
      controls.className = 'rally-controls row';
      controls.innerHTML = rallyControls('data-action');
      controls.querySelectorAll('button').forEach(b => {
        b.dataset.v = 'ok';
        b.onclick = () => { action = b.dataset.action; };
      });
      fin.append(controls);
    }
    const h = await choosing;
    if (!h) return action;
    const skipped = await AR.show(h, shot); battleUI();
    if (!B.rally && !b.over) { say(R.pick(cur.hurt, rnd)); toast(`${N('heart', b.hp)}${N('ok')}再揮一次`, 1); }
    return { skipped, raw: shot.raw, dmg: shot.dmg };
  }
  function advance() {
    const p = B.pending;
    if (!p.events) p.events = p.mission ? [] : R.endTurn(bt(), rnd, p.times, teams().length);
  }
  function prepare(times, cost, T, aid, shot, mission = false) {
    B.used += cost;
    B.pending = { times, team: T?.id, aid, total: shot?.dmg || 0, mission };
    if (!R.finReady(bt()) || !T) advance();
    store();
  }
  async function finish() {
    const p = B.pending;
    let result;
    if (!p.events) {
      result = await finale(teams().find(t => t.id === p.team), p.aid);
      if (!p.events) { advance(); store(); }
    } else if (!bt().brink && R.finReady(bt())) await brink();
    UI.gain('atk', '本回合合計 ' + p.total);
    for (const e of p.events) {
      if (e.t === 'page') { await pageHit(e); if (bt().edge) await lastPage(); if (bt().lost) break; }
      if (e.t === 'drain') await healShow(e.n);
      if (e.t === 'intent') {
        battleUI();
        await UI.showEffect(() => {
          intentFx(e.id);
          float(esc(R.INTENTS[e.id].name)+'<small>'+IN[e.id]()+'</small>', 'banner combat-fx', null, null, 540);
        });
      }
    }
    delete B.pending;
    battleUI();
    if (bt().over) return victory(result);
    if (bt().lost) return defeat();
    store();
    if (p.mission) return;
    await beats();
    if (B.used >= B.plan) return lastCall();
    if (bt().vote) return vote();
  }

  /* 1,2,3,7 → 1–3、7 */
  const range = a => a.reduce((o, n) => { const l = o[o.length - 1]; if (l && l[1] === n - 1) l[1] = n; else o.push([n, n]); return o; }, []).map(([x, y]) => x === y ? x : x + '–' + y).join('、');
  function pickTeam(title, sub, ok) {
    const list = teams().filter(ok), first = list.some(T => !st(T).acts);
    return ask(`<div class="panel"><h2>${esc(title)}</h2><p class="lead">${esc(sub || '')}</p><div class="seats teams">${list.map(T => `<button class="seat box ${first && st(T).acts ? 'dim' : ''}" data-v="${T.id}">${T.id}<small>${range(T.members.map(s => s.no))} 號</small>${st(T).acts ? '' : '<i></i>'}</button>`).join('')}</div><div class="row center" style="margin-top:1.2em"><button class="btn box small" data-v="">取消</button></div></div>`, {
      esc: true, ready: m => { const p = onkeydown; onkeydown = e => { p(e); const b = m.querySelector(`.seat[data-v="${e.key}"]`); if (b) b.click(); }; }
    }).then(v => teams().find(T => T.id === +v) || null);
  }
  async function turn(T, vol) {
    // 同一回合取消再進來，手牌不變，不能靠取消重抽
    const key = [bt().q, B.used, T.id, vol].join(), old = held[key], hand = old && old.every(h => !h.seat.absent && h.card.state === 'ok' && h.seat.deck.includes(h.card)) ? old : (held[key] = R.drawHand(T, rnd, vol));
    const ctx = { T, vol, hand, who: R.speaker(T) };
    while (await play(ctx) === 'again'); // 沒有隊伍代答或改變主意，就回到選牌
  }
  async function play(x) {
    const { T, hand, vol } = x, b = bt(), others = teams().filter(o => o.id !== T.id), share = n => n / (others.length || 1), ch = R.chargeOf(b, T), fin = R.finReady(b), meter = (f, S = share) => (ok, k) => fin ? (ok ? N('star', '×' + +R.finBoost(S(k)).toFixed(2)) + (k ? N('hand', k) : '') : X('star')) : `${N(ok ? 'ok' : 'no')}${N('atk', f(ok, 0), 'lo')}${S(k) ? N('hand', '×' + +(1 + R.CFG.assist * S(k)).toFixed(2)) : ''}<span class="eq">＝</span>${N('atk', f(ok, S(k)), 'sum')}`, hits = (c, k, r) => R.damage(b, T, c, k || 1, r !== false, 0);
    // 牌面直接寫這一隊現在會打出多少。最後一擊時牌只剩開招的作用
    const met = { relay: b.last === true, rescue: b.last === false, debut: !st(T).acts, chorus: b.spoke.length > 0, pierce: b.shell }, fx = c => R.CARDS[c.id].type === 'def' ? null : fin ? row(N('ok'), N('star')) : live(c.id, c.id === 'proxy' ? Math.round(hits(null) * 1.5) : hits(c), met[c.id]);
    const v = await ask(`<div class="panel"><h2>第 ${T.id} 隊上場</h2><p class="lead"><span class="tag" ${tip('代表', `${x.who.no} 號說答案`, 1)}>${N('talk', x.who.no + ' 號')}</span>${ch ? `<span ${tip('蓄力', '這一擊的加成', 1)}>${N('bolt', `+${Math.round(ch * 100)}%`)}</span>` : ''}</p>
      <div class="hand">${hand.map((h, i) => `<div class="own">${cardHTML(h.card, { v: i, ward: b.mode, fx: fx(h.card) })}<span>${h.seat.no} 號</span></div>`).join('')}</div>
      <div class="row center">${T.members.length > 1 ? `<button class="btn box small" data-v="who" ${tip('換人說', '換一位隊友當代表')}>${I('swap')}換人</button>` : ''}<button class="btn box small" data-v="bare" ${tip('徒手', '不用牌，傷害 ×0.8')}>${I('fist')}${fin ? '徒手' : hits(null)}</button><button class="btn box small" data-v="skip" ${st(T).skipped ? 'disabled' : ''} ${tip('先跳過', '每隊每堂一次，這題等一下再回來')}>${I('skip')}跳過</button><button class="btn box small" data-v="">取消</button></div></div>`, { esc: true, ready: m => { S.sfx('card'); digits(m, '.hand .card'); } });
    if (v === '') return;
    if (v === 'who') { x.who = T.members[(T.members.indexOf(x.who) + 1) % T.members.length]; return 'again'; }
    if (v === 'skip') { snap(); const qi = nextQ(); R.freeSkip(b, T); B.requeue.push({ q: qi, at: b.q + 3 }); prepare(1, .5); S.sfx('guard'); await banner('先跳過', N('undo'), 1); return finish(); }
    const h = v === 'bare' ? null : hand[v], card = h && h.card, type = card ? R.CARDS[card.id].type : 'atk';
    if (type === 'def') {
      snap(); const qi = nextQ(); R.skip(b, h, { l: cur.id, q: qi }); prepare(1, 1);
      await UI.showEffect(() => {
        if (b.mode) UI.signal('ward','+1',b.block+1); else S.sfx('guard');
        if (card.id === 'cheer') UI.signal('rally','+2',1,null,'bolt');
        float(esc(R.CARDS[card.id].name)+'<small>'+N('skip')+'</small>', 'banner combat-fx', null, null, 540);
      });
      return finish();
    }
    if (type === 'sub') {
      if (!others.some(o => R.canHelp(b, o, T))) { toast('沒有隊伍可以代答了，換一張牌'); return 'again'; }
      const H = await pickTeam('哪一隊願意代答？', '', o => R.canHelp(b, o, T)); if (!H) return 'again';
      snap(); const rest = others.filter(o => o.id !== H.id), sub = (ok, s) => Math.round(R.damage(b, T, null, 1, ok, s) * 1.5), qi = nextQ(), a = await question(cur, qi, { who: `第 ${T.id} 隊＋第 ${H.id} 隊`, sub: N('talk', H.id + ' 隊'), clue: true, fog: b.fogLeft > 0, others: rest, power: meter(sub, k => k / (rest.length || 1)) }); record(qi, a.right); ward(a.ok.length + (a.right ? 2 : 0));
      const full = R.assist(b, a.ok), aid = a.ok.length / (rest.length || 1);
      const parts = attackParts(T, null, 1, a.right, a.ok, k => k / (rest.length || 1), true);
      const out = R.proxyHit(b, T, H, x.who, h, a.right, aid), shot = attack(out.raw, out.dmg, parts, !a.right);
      shot.shell = parts.some(p=>p.k==='shell'); shot.breaks = shot.shell && a.right;
      B.stats.best = Math.max(B.stats.best, out.dmg && out.raw);
      prepare(1, 1, a.right && T, aid, shot);
      await strike(shot); await broke(out); await news(a.ok, full, out.tickets); return finish();
    }
    const bet = R.finReady(b) ? { chain: 1, pledge: false } : await chooseBet(h, hits); /* 只差武器時不押注，答對一題就揮 */ if (!bet) return 'again';
    snap(); let ok = true, n = 0; const helped = [], full = [];
    while (ok && n < bet.chain) { const qi = nextQ(), a = await question(cur, qi, { who: `第 ${T.id} 隊${card ? '・' + R.CARDS[card.id].name : ''}`, sub: bet.chain > 1 ? N('chain', `${n + 1}／${bet.chain}`) : N('talk', x.who.no + ' 號'), clue: rnd() < R.clueChance(b, T, card), fog: b.fogLeft > n, others, power: meter((ok, s) => R.damage(b, T, card, bet.chain, ok, s), k => share(helped.length + k) / (n + 1)) }); ok = a.right; record(qi, ok); ward(a.ok.length + (ok ? 1 : 0)); helped.push(...a.ok); full.push(...R.assist(b, a.ok)); n++; }
    const aid = share(helped.length) / n, parts = attackParts(T, card, bet.chain, ok, helped, k => share(k) / n);
    const out = R.resolve(b, T, x.who, h, bet.chain, ok, today(), bet.pledge, aid);
    const shot = attack(out.raw, out.dmg, parts, !ok);
    shot.id = card?.id || 'strike';
    shot.shell = parts.some(p=>p.k==='shell'); shot.breaks = shot.shell && ok;
    B.stats.best = Math.max(B.stats.best, out.dmg && out.raw);
    prepare(n, 1 + (n - 1) * R.CFG.chainTime, ok && T, aid, shot);
    await strike(shot);
    if (out.levelUp) { S.sfx('level'); toast(`${esc(h.seat.no)} 號　${R.CARDS[card.id].name}${N('up')}`, 1); }
    if (bet.pledge) { S.sfx(ok ? 'reveal' : 'shell', 'rare'); toast(ok ? `${esc(h.seat.no)} 號${N('ticket', '+1')}` : `${R.CARDS[card.id].name}${N('lock')}`, 1); }
    await broke(out); await news(helped, full, out.tickets - (out.won ? 1 : 0)); return finish();
  }
  async function broke(o) { if (o.broke == null || bt().over) return; S.sfx(o.broke ? 'level' : 'shell'); battleUI(); toast(o.broke ? N('burst') + X('eat') : N('shield', '大家一起守'), 1); }
  /* 把功勞說出來：誰助攻、誰得券。 */
  async function news(ok, full, tickets) {
    const u = [...new Map(ok.map(T => [T.id, T])).values()].sort((a, b) => a.id - b.id), say = [];
    if (u.length) say.push(N('hand', u.map(T => T.id).join('・')) + N('bolt', '+1')); if (full.length) say.push(N('all', full.map(T => T.id).join('・')) + N('ticket', '+1')); if (tickets > 0) say.push(N('ticket', `+1　${tickets} 人`));
    if (say.length) { toast(say.join('　'), 1); }
  }
  /* 押注：連闖幾題、要不要賭上這張牌。 */
  async function chooseBet(h, hits) {
    const card = h && h.card; let pledge = false; const miss = card && card.id === 'steady' ? '六成' : '四成';
    const v = await ask(`<div class="panel"><h2>有多少把握？</h2><div class="bets">${[['穩扎', '答一題'], ['放手一搏', '要連對兩題'], ['全押', '要連對三題']].map((x, i) => `<button class="bet box" data-v="${i + 1}" ${tip(x[0], `${x[1]}。${i ? '中途答錯就停，' : '答錯'}只剩${miss}傷害`)}><h3>${x[0]}</h3><div class="num">${N('atk', hits(card, i + 1))}</div><p class="ef">${row(I('ok').repeat(i + 1))}${row(N('no'), N('atk', hits(card, i + 1, false), 'lo'))}</p></button>`).join('')}</div>
      ${card ? `<button class="pledge box" data-v="pledge" ${tip('賭上這張牌', `${h.seat.no} 號同意才賭。全部答對多一張抽卡券，答錯就封印到下一堂`)}><span class="fr"><b>賭上「${R.CARDS[card.id].name}」</b>${N('talk', h.seat.no + ' 號')}</span><span class="fr">${N('ok')}${N('ticket', '+1')}　${N('no')}${N('lock')}</span><b id="pl">不賭</b></button>` : ''}
      <div class="row center" style="margin-top:.8em"><button class="btn box small" data-v="">${I('undo')}返回</button></div></div>`, {
      esc: true, ready: m => digits(m, '.bet'), on: (v, b) => { if (v !== 'pledge') return; pledge = !pledge; b.classList.toggle('on', pledge); $('#pl').textContent = pledge ? '賭了' : '不賭'; return false; }
    });
    return v ? { chain: +v, pledge } : null;
  }

  async function call() {
    const H = hero(); if (H) return turn(H, false);
    const all = teams(), key = ['call', bt().q, B.used].join(), was = all.find(T => T.id === held[key]); if (was) return turn(was, false); // 取消後再按，還是同一隊
    const T = R.callTeam(bt(), all, rnd); if (!T) return toast('座位設定裡沒有人出席'); held[key] = T.id;
    await ask(`<div class="roll" id="roll">?</div><button data-v="1" id="go" hidden></button>`, { ready: async () => {
      const e = $('#roll'); for (let i = 0; i < 18; i++) { e.textContent = R.pick(all, rnd).id; S.sfx('tick'); await wait(38 + i * i * 0.75); }
      e.textContent = T.id; e.classList.add('land'); S.sfx('land'); pt.burst(innerWidth / 2, innerHeight / 2, 90, { v: 620, cols: ['#f2c94c', '#f7f7f2'] }); await wait(800); $('#go').click();
    } });
    return turn(T, false);
  }

  async function volley() {
    const all = teams(); if (!all.length) return toast('座位設定裡沒有人出席');
    snap(); const qi = nextQ(), { ok } = await question(cur, qi, { volley: true, who: '全班齊答', fog: bt().fogLeft > 0, others: all, power: (_, k) => R.finReady(bt()) ? (k * 2 >= all.length ? N('star', '×' + +R.finBoost(k / all.length).toFixed(2)) : X('star')) : N('hand', `${k}／${all.length}`) + '<span class="eq">＝</span>' + N('atk', R.volleyDmg(bt(), k, all.length), 'sum') });
    record(qi, ok.length * 2 >= all.length); ward(ok.length); const full = R.assist(bt(), ok);
    const parts = withTeams([{ k: 'all', label: '齊答', op: '+', n: 0 }], ok, k => R.volleyDmg(bt(), k, all.length));
    const shell = bt().shell, raw = R.volleyDmg(bt(), ok.length, all.length), dmg = R.volley(bt(), ok.length, all.length);
    const right = ok.length * 2 >= all.length, shot = attack(raw, dmg, parts, !right);
    shot.id = 'chorus'; shot.shell = shell; shot.breaks = shell && ok.length>0;
    B.stats.best = Math.max(B.stats.best, dmg && raw);
    prepare(1, 1, right && R.callTeam(bt(), all, rnd), ok.length / all.length, shot);
    await strike(shot); await news(ok, full, 0); return finish();
  }

  async function task() {
    const k = K(), list = k.tasks[cur.id] || cur.tasks;
    const v = await ask(`<div class="panel"><h2>任務</h2><div class="form">${list.map((t, i) => `<button class="pledge box" data-v="${i}"><b>${esc(t)}</b></button>`).join('')}</div><div class="row center" style="margin-top:1.2em"><button class="btn box small" data-v="edit">修改任務</button><button class="btn box small" data-v="">返回</button></div></div>`, { esc: true });
    if (v === '') return;
    if (v === 'edit') { await ask(`<div class="panel"><h2>修改任務</h2><p class="lead">一行一項，只改這一課。</p><div class="field"><textarea id="tt" rows="7">${esc(list.join('\n'))}</textarea></div><div class="row center" style="margin-top:1em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="1">儲存</button></div></div>`, { on: v => { if (v) { const a = $('#tt').value.split('\n').map(x => x.trim()).filter(Boolean); if (a.length) k.tasks[cur.id] = a; else delete k.tasks[cur.id]; if (undo) { const u = JSON.parse(undo); u.tasks = k.tasks; undo = JSON.stringify(u); } store(); } } }); return task(); }
    if (!await ask(`<div class="panel"><h2 style="font-size:3.4em;line-height:1.35">${esc(list[v])}</h2><div class="row center" style="margin-top:1.6em"><button class="btn box" data-v="">${I('undo')}先不做</button><button class="btn box main" data-v="1">${I('ok')}完成</button></div></div>`)) return;
    snap(); const cs = R.missionCards(bt(), rnd); let got = null;
    await ask(`<div class="panel"><h2>翻一張</h2><div class="hand">${cs.map((c, i) => { const m = R.MISSION[c]; return `<div class="flip" data-v="f${i}" role="button" tabindex="0"><div><div class="f"><div class="card"><div class="art" style="${cut(ART.back)}"></div></div></div><div class="b"><div class="card" style="--rc:var(--${m.good ? 'yellow' : 'coral'})"><div class="art" style="${cut(ART[{ card: 'ticket', charge: 'cheer', volley: 'chorus', strike: 'strike', ink: 'b' + cur.key, mist: 'bg' + cur.key, crust: 'lock' }[c]])}"></div><h4>${m.name}</h4><p class="ef" ${tip(m.name, m.text, 1)}>${MI[c]()}</p></div></div></div></div>`; }).join('')}</div><div class="row center"><button class="btn box main" data-v="ok" id="ok" style="visibility:hidden">繼續</button></div></div>`, {
      on: (v, e) => { if (v === 'ok') return true; if (got) return false; got = cs[v.slice(1)]; e.classList.add('open'); S.sfx('card'); setTimeout(() => S.sfx(R.MISSION[got].good ? 'reveal' : 'roar', 'rare'), 350); setTimeout(() => { document.querySelectorAll('.flip').forEach(x => x.classList.add('open')); document.querySelectorAll('.flip').forEach(x => { if (x !== e) x.style.opacity = 0.35; }); if ($('#ok')) $('#ok').style.visibility = ''; }, 1100); return false; }
    });
    let who = null; if (got === 'card') who = await pickTeam('抽卡券給哪一隊？', '', () => true) || R.pick(teams(), rnd);
    const n = R.applyMission(bt(), got, who); store();
    if (who) toast(`${who.id} 隊${N('ticket', '+1')}`, 1);
    if (got === 'strike') {
      prepare(0, 0, R.callTeam(bt(), teams(), rnd), 0, { dmg: n }, true);
      await strike(n); return finish();
    }
    if (n < 0) await healShow(-n);
    store(); battleUI();
    if (got === 'crust' || got === 'mist') intentFx(got === 'crust' ? 'shell' : 'fog');
    if (got === 'charge') UI.signal('rally','+2');
    if (bt().over) return victory();
    if (got === 'volley') return volley();
  }

  /* ---------- 結局 ---------- */
  const review = (miss, show) => miss.length ? `<h3 style="margin:.6em 0 .4em">錯題</h3><div class="review">${miss.map(i => { const q = cur.qs[i]; return `<div class="box"><b>${esc(q.q)}</b>${show ? `　<span class="good-t">${esc(answer(q))}</span><br><span>${esc(q.n)}</span>` : ''}</div>`; }).join('')}</div>` : '<p class="lead">這堂沒有錯題。</p>';
  const statHTML = () => { const s = B.stats, tm = teams(); return `<div class="stats"><div><div class="num">${tm.filter(up).length}／${tm.length}</div>${I('all')}上場</div><div><div class="num">${s.total ? Math.round(100 * s.right / s.total) : 0}%</div>${I('ok')}答對</div><div><div class="num">${s.best}</div>${I('atk')}最高一擊</div><div><div class="num">${tm.reduce((a, T) => a + st(T).assistTotal, 0)}</div>${I('hand')}助攻</div></div>`; };
  /* 結算頁：先把錯題再打一次，再全班開卡。 */
  async function ending(head, sub, u) {
    let miss = B.stats.miss.slice(), seen = false;
    for (;;) {
      const c = B.claw && B.claw.n, n = c || B.stats.miss.length, tk = present().filter(s => s.tickets).length;
      const v = await ask(`<div class="panel"><h2>${head}</h2><p class="lead">${sub}</p>${statHTML()}${review(miss, seen)}<div class="row center" style="margin-top:1.2em">${u ? '<button class="btn box small" data-v="u">' + I('undo') + '復原</button>' : ''}<button class="btn box" data-v="">${I('home')}標題</button>${n ? `<button class="btn box main" data-v="r">${I('atk')}${c ? '搶回戰果' : '錯題再戰'} ${Math.min(3, n)} 題</button>` : ''}<button class="btn box ${n ? '' : 'main'}" data-v="g" ${tk ? '' : 'disabled'}>${I('ticket')}全班開卡 ${tk} 人</button></div></div>`);
      if (v === 'u') return restore(u);
      if (!v) return title();
      u = null; if (v === 'g') await openAll(); else { if (c) { await claw(); miss = [...new Set([...miss, ...B.stats.miss])]; } else await rematch(); seen = true; }
    }
  }
  async function rematch() {
    const all = teams(); if (!all.length) return;
    for (const qi of B.stats.miss.slice(0, 3)) { const { ok } = await question(cur, qi, { volley: true, who: '錯題再戰', others: all }); if (ok.length * 2 >= all.length) { B.stats.miss.splice(B.stats.miss.indexOf(qi), 1); S.sfx('level'); toast(N('ok'), 1); } else { B.stats.miss.push(B.stats.miss.splice(B.stats.miss.indexOf(qi), 1)[0]); toast('還不熟，下一堂會再遇到'); } }
    store();
  }
  /* 失敗後的錯題再戰：每答對一題，就保住一份打出的傷害。錯題不夠就補新題。 */
  async function claw() {
    const all = teams(), { n, dealt } = B.claw, m = K().missed[cur.id] || (K().missed[cur.id] = []); if (!all.length) return;
    const qs = B.stats.miss.slice(0, n); for (let i = 0; qs.length < n && i < 40; i++) { const q = nextQ(); if (!qs.includes(q)) qs.push(q); }
    for (const qi of qs) {
      const { ok } = await question(cur, qi, { volley: true, who: '搶回戰果', others: all }), good = ok.length * 2 >= all.length, at = B.stats.miss.indexOf(qi); markSeen(qi);
      if (good) { if (at >= 0) B.stats.miss.splice(at, 1); const d = R.clawBack(bt(), dealt, 3); S.sfx('level'); toast(N('ok') + N('heart', '−' + d), 1); } else { if (at < 0) B.stats.miss.push(qi); if (!m.includes(qi)) m.push(qi); toast('還不熟，下一堂會再遇到'); }
      B.claw.n--; store();
    }
    delete B.claw; store();
  }
  /* 有券的人同時各開一張。 */
  async function openAll() {
    for (;;) {
      // 先存下這一輪抽到什麼；沒翻就關掉頁面，回來還看得到
      const k = K(); if (!k.pend) k.pend = present().filter(s => s.tickets).map(s => [s.no, R.gacha(s, rnd).uid]);
      const got = k.pend.map(([no, uid]) => ({ s: k.seats[no - 1], c: k.seats[no - 1].deck.find(c => c.uid === uid) })).filter(g => g.c); if (!got.length) { delete k.pend; return store(); } store();
      const more = present().reduce((a, s) => a + s.tickets, 0), rows = got.length > 36 ? 4 : got.length > 16 ? 3 : 2; let open = false;
      const v = await ask(`<div class="panel" style="--w:92em"><h2 ${tip('全班開卡', '找到自己的座號。新牌下次上場一定拿得到')}>全班開卡</h2><div class="all" style="--r:${rows};--n:${Math.max(4, Math.ceil(got.length / rows))}">${got.map(g => `<div class="flip"><div><div class="f"><div class="card"><div class="art" style="${cut(ART.back)}"></div><h4>${g.s.no}</h4></div></div><div class="b">${cardHTML(g.c, { tag: 'div' })}<span class="no">${g.s.no}</span></div></div></div>`).join('')}</div><div class="row center" style="margin-top:1em"><button class="btn box main" data-v="open">一起翻開</button></div></div>`, {
        on: (v, b) => {
          if (open) return true; open = true; b.disabled = true; S.sfx('charge'); delete k.pend; store();
          const f = [...document.querySelectorAll('.all .flip')], best = got.some(g => R.CARDS[g.c.id].rar === 'legend') ? 'legend' : 'rare';
          setTimeout(() => { f.forEach((e, i) => setTimeout(() => { e.classList.add('open'); if (i % 3 === 0) S.sfx('card'); const r = R.CARDS[got[i].c.id].rar, q = e.getBoundingClientRect(); if (r !== 'common') pt.burst(q.left + q.width / 2, q.top + q.height / 2, r === 'legend' ? 90 : 26, { kind: 'star', r: 3, v: r === 'legend' ? 520 : 260, cols: r === 'legend' ? ['#f2c94c', '#fff6d6'] : ['#93c9e0', '#ffffff'] }); }, i * 45)); setTimeout(() => { S.sfx('reveal', best); b.disabled = false; b.dataset.v = more ? 'more' : 'ok'; b.textContent = more ? `再開一輪（${more}）` : '收下'; if (more) b.insertAdjacentHTML('beforebegin', '<button class="btn box" data-v="ok">先收著</button>'); }, f.length * 45 + 500); }, 700);
          return false;
        }
      });
      if (v !== 'more') return;
    }
  }
  const gain = () => `<span ${tip('抽卡券', '出席的每個人一張，每課每天一次', 1)}>${N('all')}${N('ticket', '+1')}</span>`;
  async function victory({ skipped, raw, dmg } = {}) {
    // 先結算存檔再播動畫，中途關掉頁面也不會少算
    const k = K(), u = undo; payout(cur.id, B.day, present().map(s => s.no)); settle(cur.id, B, true); k.cleared[cur.id] = (k.cleared[cur.id] || 0) + 1; delete k.battles[cur.id]; undo = null; store();
    S.music('win'); boss.rage = 0; say(cur.down); boss.goneTo = 1;
    if (!skipped) {
      const [x, y, w] = center(), cols = [cur.tint, '#fffdf4', '#f2c94c'];
      const score = document.createElement('div');
      if (raw > dmg) {
        score.className = 'finish-score';
        score.innerHTML = `傷害 ${raw}　實扣 ${dmg}<b>超出 ${raw - dmg}</b>`;
        $('#floats').append(score);
      }
      pt.finale(true);
      await UI.timeline(1600, null, instant => {
        score.remove();
        pt.finale(false);
        if (instant) pt.clear();
        boss.gone = 1;
      }, UI.calm ? [] : [
        [400, () => {
          pt.ring(x, y, w * .85, '#ffe9a6');
          pt.burst(x, y, 88, { kind: 'shard', cols, r: 14, v: 920, g: 660, up: 140, life: 1.3 });
        }],
        [900, () => pt.burst(x, y, 72, { kind: 'star', cols, v: 560, g: -120, life: 1.1 })]
      ]);
    }
    UI.gain('star', '討伐成功', 'gold');
    const sy = STORY[cur.key];
    if (sy && !told(cur.key + 'win')) {
      const miss = ['m1', 'm2'].filter(x => !told(cur.key + x)).flatMap(x => sy[x]); // 打太快沒看到的回憶，在這裡補上
      if (miss.length) await scene(miss, { key: cur.key, name: sy.name }); await scene(sy.win, { key: cur.key, name: sy.name, healed: true, word: sy.word }); ['m1', 'm2', 'win'].forEach(x => tell(cur.key + x));
      if (!told('end') && L.every(l => !STORY[l.key] || told(l.key + 'win'))) { await scene(STORY.epilogue.lines, { bg: STORY.epilogue.bg, name: STORY.epilogue.name }); tell('end'); }
    }
    return ending('討伐成功', gain(), u);
  }
  /* 書頁被吞光。先存檔再演，中途關掉頁面也不會少發券。 */
  async function defeat() {
    const b = bt(), dealt = b.max - b.hp, u = undo, sy = STORY[cur.key]; b.hp = b.max; B.ended = true; if (dealt) B.claw = { n: 3, dealt };
    payout(cur.id, B.day, present().map(s => s.no)); settle(cur.id, B, false); undo = null; store();
    S.music('lose'); boss.rage = 1; FX.shake($('#app'), 18); await banner('書頁被吞光了');
    if (sy && sy.fall && !told(cur.key + 'fall')) { await scene(sy.fall, { key: cur.key, name: sy.name }); tell(cur.key + 'fall'); }
    return ending('討伐失敗', (dealt ? `<span ${tip('牠補回了血', '錯題再戰，每答對一題搶回三分之一。下次開戰至少有一半血', 1)}>${N('skull')}${N('heart', '+' + dealt)}</span>　` : '') + gain(), u);
  }
  async function lastCall() {
    S.sfx('bell'); const pay = bt().mode, can = R.canPay(bt());
    const v = await ask(`<div class="panel" style="--w:46em"><h2>題數打完了</h2><p class="lead" ${tip('收兵', '牠會帶傷逃走，下一堂接著打')}>${N('skull')}${N('heart', bt().hp)}</p><div class="row center">${undo ? '<button class="btn box small" data-v="u">' + I('undo') + '復原</button>' : ''}<button class="btn box" data-v="more" ${can ? '' : 'disabled'} ${tip('再打三題', pay ? can ? '付 1 頁書頁' : '只剩一頁，不能再打' : '')}>${N('time', '+3')}${pay ? N('page', '−1', 'lo') : ''}</button><button class="btn box main" data-v="end">收兵</button></div></div>`);
    if (v === 'u') return restore(undo);
    if (v === 'more') { B.plan = B.used + 3; if (pay) bt().pages--; store(); battleUI(); if (bt().vote) return vote(); return; }
    return retreat();
  }
  async function retreat() {
    S.music('off'); S.sfx('retreat'); boss.goneTo = 0.75; await banner('帶傷逃走', N('heart', bt().hp), 1); undo = null; B.ended = true;
    // 沒打贏，全班一樣有券：比手勢助攻也是參與
    if (B.used) { payout(cur.id, B.day, present().map(s => s.no)); settle(cur.id, B, false); } store();
    const sy = STORY[cur.key], bye = sy && save.story !== false && B.used ? `<span class="tag">${STORY.guide}：</span>${esc(sy.flee)}<br>` : '';
    return ending('這堂先到這裡', bye + (B.used ? gain() : ''), null);
  }

  /* ---------- 牌組、抽卡、補答 ---------- */
  async function deck() {
    undo = null; // 抽過卡就不能靠復原重抽
    const s = await pickSeat('誰的牌組？', '', () => true, { dot: s => s.tickets || s.debts.length }); if (s) await seatDeck(s); B ? battleUI() : title();
  }
  async function seatDeck(s) {
    const due = s.debts.findIndex(d => !(d.at > Date.now())); // 答錯的要隔三分鐘，免得照抄剛公布的答案
    const order = { legend: 0, rare: 1, common: 2, start: 3 }, d = s.deck.slice().sort((a, b) => order[R.CARDS[a.id].rar] - order[R.CARDS[b.id].rar] || b.lv - a.lv);
    const v = await ask(`<div class="panel" style="--w:76em"><h2 ${tip('牌組', '同一張牌在不同日子答對，就會升級。每累計答對三次，得一張抽卡券')}>${s.no} 號　${N('card', s.deck.length)}</h2><div class="row center"><button class="btn box main" data-v="draw" ${s.tickets ? '' : 'disabled'} ${tip('抽卡', '用一張抽卡券')}>${I('ticket')}抽卡 ${s.tickets}</button><button class="btn box" data-v="swap" ${!s.swaps && s.deck.length >= R.CFG.minDeck && R.usable(s).length ? '' : 'disabled'} ${tip('獻牌', '交出一張牌換抽一次，每堂一次')}>${I('swap')}獻牌</button><button class="btn box" data-v="debt" ${due >= 0 ? '' : 'disabled'} ${tip('補答', '答對就拿回待補的牌')}>${I('q')}補答 ${s.debts.length}</button><button class="btn box" data-v="">返回</button></div><div class="hand mini scroll">${d.map(c => cardHTML(c, { tag: 'div', cls: c.state === 'ok' ? '' : 'off' })).join('')}</div></div>`, { esc: true });
    if (!v) return store();
    if (v === 'draw') { const c = R.gacha(s, rnd); store(); if (c) await reveal(c); }
    if (v === 'swap') { const u = await ask(`<div class="panel" style="--w:76em"><h2>獻出哪一張？</h2><p class="lead">${N('card', '−1')}${N('ticket', '+1')}</p><div class="hand mini scroll">${R.usable(s).map(c => cardHTML(c, { v: c.uid })).join('')}</div><div class="row center"><button class="btn box" data-v="">取消</button></div></div>`, { esc: true }); if (u) { const c = R.sacrifice(s, u, rnd); store(); if (c) await reveal(c); } }
    if (v === 'debt') { const t = s.debts[due].q, l = L.find(x => x.id === t.l); if (!l || !l.qs[t.q]) s.debts.splice(due, 1); else { const { right: ok } = await question(l, t.q, { who: `${s.no} 號補答`, sub: N('ok') + N('card', '+1') }); const pay = R.payDebt(s, due, ok); toast(pay ? N('card', '+1') : N('clock', '3 分鐘後再答'), 1); if (!pay) s.debts[due].at = Date.now() + 180000; } store(); }
    return seatDeck(s);
  }
  async function reveal(c) {
    const r = R.CARDS[c.id].rar, col = { common: '#ffffff18', rare: '#93c9e040', legend: '#f2c94c55' }[r]; let opened = false;
    await ask(`<div class="rays" style="--rcol:#ffffff0d"></div><div class="panel" style="display:grid;justify-items:center;gap:1.6em"><div class="flip" style="--cw:19em" data-v="open" role="button" tabindex="0"><div><div class="f"><div class="card"><div class="art" style="${cut(ART.back)}"></div></div></div><div class="b">${cardHTML(c, { tag: 'div' })}</div></div></div><button class="btn box main" data-v="ok" id="ok" style="visibility:hidden">收下</button><p class="label" id="tip"></p></div>`, {
      on: (v, e) => {
        if (v === 'ok') return true; if (opened) return false; opened = true; $('#tip').style.visibility = 'hidden'; e.classList.add('shaking'); S.sfx('charge');
        const cx = innerWidth / 2, cy = innerHeight / 2, iv = setInterval(() => pt.burst(cx, cy, 8, { v: 260, life: 0.5, col: r === 'legend' ? '#f2c94c' : r === 'rare' ? '#93c9e0' : '#f7f7f2' }), 90);
        setTimeout(() => { clearInterval(iv); e.classList.remove('shaking'); e.classList.add('open'); S.sfx('reveal', r); $('.rays').style.setProperty('--rcol', col); pt.burst(cx, cy, r === 'legend' ? 260 : r === 'rare' ? 140 : 60, { v: r === 'legend' ? 800 : 520, kind: 'star', r: 4, life: 1.3, cols: r === 'legend' ? ['#f2c94c', '#fff6d6'] : r === 'rare' ? ['#93c9e0', '#ffffff'] : ['#f7f7f2'] }); if (r !== 'common') FX.shake($('#modal .panel'), r === 'legend' ? 16 : 8); $('#ok').style.visibility = ''; }, 1050);
        return false;
      }
    });
  }

  /* ---------- 回家任務：發任務碼、收回報 ---------- */
  async function homework() {
    const k = K(), LK = window.Link; if (!k.salt) { k.salt = 1 + Math.floor(rnd() * 255); store(); }
    const last = Object.keys(save.fullRules ? k.battles : k.rallies || k.battles).map(id => L.findIndex(l => l.id === id)).filter(i => i >= 0).pop(); if (k.homeL == null) k.homeL = last || 0;
    const l = L[k.homeL], code = LK.mission({ lesson: k.homeL, salt: k.salt, miss: (k.missed[l.id] || []).slice(-3), won: !!k.cleared[l.id] }), url = /^http/.test(location.protocol) ? GC.homeURL(location.href, code) : '';
    const v = await ask(`<div class="panel" style="--w:72em"><h2>回家任務</h2><div class="row center" style="margin:.4em 0">${L.map((x, i) => `<button class="btn box small ${i === k.homeL ? 'on' : ''}" data-v="l${i}">${x.key}〈${x.title}〉</button>`).join('')}</div>
      <div class="cols"><div class="hw"><p class="label">任務碼</p><div class="code">${code}</div>${url ? `<p class="label url">${esc(url)}</p>` : ''}<button class="btn box" data-v="share">新增到 Google Classroom</button></div>
      <div class="hw"><p class="label">回報碼（可以整段貼上）</p><div class="field"><textarea id="hw" rows="4" placeholder="ABCD-EFGH"></textarea></div><div class="row" style="margin-top:.7em"><button class="btn box main" data-v="in">收下</button><button class="btn box" data-v="paper">點座號登記</button></div><p style="margin-top:.7em">${save.fullRules && (k.lamps || []).length ? `<span class="tag" ${tip('練習的燈', '下次開戰時，每一隊都有蓄力', 1)}>${N('lamp', k.lamps.length)}　${N('all')}${N('bolt', `+${R.lampSteps(k.lamps.length, k.size) * R.CFG.chargeStep * 100}%`)}</span>` : ''}</p></div></div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">返回</button></div></div>`, { esc: true, on: v => {
      if (v === 'share') { if (!url) toast('要用網頁版才能派作業，學生打不開這台電腦裡的檔案'); else open(GC.shareURL({ url, title: `回家練習：〈${l.title}〉`, body: `打開連結，填自己的座號，答對十題。\n做完把 10 個字的回報碼貼在這份作業的「私人留言」。\n任務碼：${code}` }), '_blank', 'noopener'); return false; }
      if (v === 'in') homework.text = $('#hw').value; } });
    if (!v) return title();
    if (v[0] === 'l') k.homeL = +v.slice(1);
    if (v === 'in') {
      const now = LK.dayNo(), n = { ok: 0, dup: 0, bad: 0, old: 0 }, found = LK.find(homework.text);
      found.forEach(c => {
        const r = LK.readReport(c, k.salt), x = r && L[r.lesson], s = r && r.seat >= 1 && r.seat <= k.size && k.seats[r.seat - 1]; if (!x || !s) { n.bad++; return; }
        const day = LK.fullDay(r.day, now); if (!Q.recent(day, now)) { n.old++; return; }
        const got = Q.claim(k, s, day, r); if (!got) { n.dup++; return; } n.ok++;
        const q = (k.stuck || (k.stuck = {}))[x.id] || (k.stuck[x.id] = []); r.stuck.forEach(i => { if (x.qs[i] && !q.includes(i) && q.length < 4) q.push(i); });
      });
      undo = null; toast(found.length ? [n.ok && `收下 ${n.ok} 份`, n.dup && `${n.dup} 份收過了`, n.old && `${n.old} 份超過兩週`, n.bad && `${n.bad} 份讀不出來，請學生核對，或確認是這一班的碼`].filter(Boolean).join('，') : '沒有找到回報碼'); if (n.ok) S.sfx('level');
    }
    if (v === 'paper') {
      const on = new Set(), ok = await ask(`<div class="panel"><h2>登記練習</h2><div class="seats">${seats().filter(s => !s.out).map(s => `<button class="seat box" data-v="${s.no}">${s.no}</button>`).join('')}</div><div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="ok">登記</button></div></div>`, { esc: true, on: (v, b) => { if (!v || v === 'ok') return; on.has(+v) ? on.delete(+v) : on.add(+v); b.classList.toggle('on', on.has(+v)); return false; } });
      if (ok && on.size) { let n = 0; on.forEach(no => { if (Q.claim(k, k.seats[no - 1], LK.dayNo(), { lesson: k.homeL })) n++; }); undo = null; toast(n === on.size ? `登記了 ${n} 人` : `登記了 ${n} 人，其他人今天登記過了`); }
    }
    store(); return homework();
  }

  /* ---------- 座位設定（教師特權） ---------- */
  async function seatAdmin() {
    newDay();
    if (!await sure('座位設定', '這裡會看到個別座位的調整。要避免學生看到，請先把投影切黑或凍結畫面。', '打開')) return B ? battleUI() : title();
    for (;;) {
      const s = await pickSeat('調整哪一位？', '變淡的是今天缺席', () => true); if (!s) break; const blank = s.out; // 空號改成出席後又改回來，仍是空號
      for (;;) {
        const v = await ask(`<div class="panel" style="--w:58em"><h2>${s.no} 號</h2><p class="lead">跟全隊答過 ${s.asked} 次，全對 ${s.right} 次，代表發言 ${s.said || 0} 次。給出的東西不會在戰鬥畫面公布。</p><div class="form">
          <button class="pledge box" data-v="away"><span>今天出席</span><b>${s.absent ? '缺席' : '出席'}</b></button>
          <button class="pledge box" data-v="show"><span>亮招時顯示座號</span><b>${s.show === true ? '開' : '關'}</b></button>
          <div class="pledge box"><span>多給線索<br><span class="label">提高刪去一個錯誤選項的機會。每個人本來就有機會得到。</span></span><span class="row">${[0, 1, 2].map(n => `<button class="btn box small ${s.support === n ? 'on' : ''}" data-v="sup${n}">${['一般', '較多', '最多'][n]}</button>`).join('')}</span></div>
          <div class="pledge box"><span>抽卡券：${s.tickets} 張</span><span class="row"><button class="btn box small" data-v="t-" ${s.tickets ? '' : 'disabled'}>減一張</button><button class="btn box small" data-v="t+">給一張</button></span></div>
          <div class="pledge box"><span>下一擊蓄力：${s.gift ? '已補滿（所屬小隊下次上場生效）' : '一般'}</span><button class="btn box small" data-v="chg">${s.gift ? '取消' : '補滿'}</button></div>
          <div class="pledge box"><span>牌：封印 ${s.deck.filter(c => c.state === 'sealed').length} 張、待補 ${s.debts.length} 題</span><span class="row"><button class="btn box small" data-v="free">全部解除</button><button class="btn box small" data-v="give">指定給牌</button></span></div></div>
          <div class="row center" style="margin-top:1.2em"><button class="btn box main" data-v="">完成</button></div></div>`, { esc: true });
        if (!v) break;
        if (v === 'show') { s.show = s.show !== true; s.showAt = Link.dayNo(); }
        if (v === 'away') { s.absent = !s.absent; if (blank) { if (s.absent) s.out = true; else R.joinSeat(seats(), s, K().teams); } } if (v.startsWith('sup')) s.support = +v[3]; if (v === 't+') s.tickets++; if (v === 't-') s.tickets--; if (v === 'chg') s.gift = !s.gift;
        if (v === 'free') { s.deck.forEach(c => { c.state = 'ok'; }); s.debts = []; toast('牌全部可以用了'); }
        if (v === 'give') { const id = await ask(`<div class="panel" style="--w:76em"><h2>給 ${s.no} 號哪張牌？</h2><div class="hand mini scroll">${Object.keys(R.CARDS).map(k => cardHTML({ id: k, lv: 1 }, { v: k })).join('')}</div><div class="row center"><button class="btn box" data-v="">取消</button></div></div>`, { esc: true }); if (id) { s.deck.push(R.newCard(id)); toast('已放進牌組'); } }
        store();
      }
    }
    undo = null; store(); B ? battleUI() : title();
  }

  /* 圖例：畫面上的圖示各是什麼 */
  const legend = () => { const b = bt(), G = [['bell', '共鬥鐘', '鐘紋每亮一格，阿籤就多留一句話'], ['rank', '天梯牌位', '本季每週最高分加總'], ['atk', '傷害', `答錯剩四成。牌上的數字還沒乘助攻${b.fin ? '，剩兩成血時停住' : ''}`], ['bolt', '蓄力', '下次上場的加成。比對手勢、任務都會增加'], ['hand', '助攻', '其他隊用手指比答案，每對一隊就更痛，全對就兩倍'], ['chain', '連闖', '先決定連對幾題，再看題目'], ['skip', '跳過', '這題等一下再回來'], ['swap', '替身', '請另一隊代答，功勞一起算'], ['eye', '線索', '刪去一個錯的選項'], ['ticket', '抽卡券', `答對三次、助攻滿 ${R.CFG.assistTicket} 次、賭贏、打完一場`], ['lock', '封印', '賭輸的牌，下一堂回來'],
    ...(b.mode ? [['page', '書頁', '全班的生命，吞光就輸'], ['eat', '大招', '倒數完會吞掉幾頁'], ['shield', '護頁', '比對手勢累積，滿了全擋'], ['burst', '破招', '指定的隊答對，取消大招']] : []), ['shell', '硬殼', R.INTENTS.shell.text], ['fog', '迷霧', R.INTENTS.fog.text], ['drain', '趁靜', R.INTENTS.drain.text], ['ink', '潑墨', R.INTENTS.ink.text], ...(b.fin ? [['star', '最後一擊', '剩兩成血時，答對就用武器收尾，越像打得越重']] : [])];
    return ask(`<div class="panel" style="--w:78em"><h2>圖例</h2><p class="lead">滑過去或長按圖示，也會出現說明</p><div class="icon-key">${G.map(g => `<div>${I(g[0])}<p><b>${g[1]}</b>${g[2].replace(/。$/, '')}</p></div>`).join('')}</div><div class="row center"><button class="btn box main" data-v="">${I('ok')}知道了</button></div></div>`, { esc: true }); };

  async function menu() {
    const v = await ask(`<div class="panel" style="--w:30em"><h2>選單</h2><div class="form" style="margin-top:1em">${[['how', '圖例', 'q'], ['deck', '牌組', 'card'], ['group', '分組', 'swap'], ['seat', '座位', 'seat'], ['wand', '體感手機', 'phone'], ['opt', '設定', 'gear'], ['end', '收兵', 'flag'], ['home', '標題', 'home']].map(x => `<button class="btn box" data-v="${x[0]}">${I(x[2])}${x[1]}</button>`).join('')}<button class="btn box main" data-v="">${I('atk')}繼續打</button></div></div>`, { esc: true });
    if (v === 'deck') return deck(); if (v === 'seat') return seatAdmin(); if (v === 'group') return groups(); if (v === 'opt') return options(); if (v === 'wand') return AR.pair(); if (v === 'home') { store(); return title(); }
    if (v === 'end') { if (await sure('現在收兵？', '魔王帶傷逃走，下一堂接著打。', '收兵')) return retreat(); }
    if (v === 'how') return legend();
  }

  let queued = null;
  /* ---------- 進入點 ---------- */
  const ACT = { hand: async () => { const H = hero(); if (H) return turn(H, false); const T = await pickTeam('哪一隊要上？', '', () => true); if (T) return turn(T, true); }, open: async () => { await openAll(); title(); }, call, volley, task, menu, story: journal, home: homework, group: groups, undo: doUndo, class: () => classForm(), deck, seat: seatAdmin, opt: options };
  $('#screen').addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    if (busy) {
      if (B?.pending && !bt().over && $('#floats .reckon') && ['hand', 'call', 'volley'].includes(b.dataset.a)) queued = b;
      return;
    }
    S.init(); S.setVol('music', save.music); S.setVol('sfx', save.sfx); S.sfx('tap'); if (!B) S.music('title');
    const a = b.dataset.a; if (a === 'undo') return doUndo();
    busy = true; try { await (a === 'go' ? start(+b.dataset.i) : ACT[a]()); } catch (err) { console.error(err); shut(); toast('這一步出了問題，進度已保留，請再按一次'); if (B) battleUI(); } finally {
      busy = false;
      const next = queued; queued = null;
      if (next?.isConnected && !$('#modal').children.length && B && !bt().over && !bt().lost) next.click();
    }
  });
  addEventListener('keydown', e => { if (e.key === 'Enter' && document.activeElement && document.activeElement.matches('.flip')) document.activeElement.click(); });
  title();
})();
