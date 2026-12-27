/* 課堂討伐：畫面與流程。規則在 rules.js。 */
(function () {
  'use strict';
  const R = window.Rules, L = window.LESSONS, RAW = window.ART || {}, STORY = window.STORY || {}, S = window.Sound;
  const GC = window.Classroom, AR = window.Arsenal;
  const { $, ART, rnd, wait, esc, today, cut, boss, pt, toast, float, banner, ask, glide, calm, sure, cardHTML, digits, center, blow, shut } = window.UI;
  const scene = (lines, o) => UI.scene(lines, { ...o, readers: K() ? teams() : [] }); // 每一句由一隊唸

  /* ---------- 存檔 ---------- */
  const KEY = 'class-raid-v1';
  let save = null, canStore = true;
  try { save = JSON.parse(localStorage.getItem(KEY)); } catch (e) { canStore = false; }
  if (!save || !save.classes) save = { cur: null, classes: {}, music: 0.5, sfx: 0.8, timer: true };
  // 小隊制之前的存檔：牌組留著，打到一半的場次作廢
  const autoTeams = n => Math.max(2, Math.min(9, Math.round(n / 4.7)));
  function migrate(d) { Object.values(d.classes).forEach(k => { k.teams = k.teams || autoTeams(k.size); for (const id in k.battles) if (!k.battles[id].b.t) delete k.battles[id]; }); return d; }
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
    for (const id in k.battles) { const s = k.battles[id]; if (!s.ended && s.day !== today()) { if (s.used) { payout(id, s.day, here); settle(id, s, false); n++; } s.ended = true; } }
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
  function title() {
    newDay(); B = null; S.music('title'); pt.setAmbient('dust'); $('#stage').classList.add('off'); $('#bg').style.cssText = cut(ART.bg10) + ';opacity:.35';
    const k = K();
    $('#screen').innerHTML = `<main class="title"><div class="row" style="justify-content:space-between;align-items:end"><div><h1>鐘響討伐</h1><p class="sub">全班一起，把遺忘的字打回來。</p></div>
      <div class="row"><button class="btn box" data-a="class">${k ? '班級 ' + esc(save.cur) + '（' + seats().filter(s => !s.out).length + ' 人）' : '建立班級'}</button>${k && (k.pend || present().some(s => s.tickets)) ? '<button class="btn box main" data-a="open">全班開卡</button>' : ''}<button class="btn box" data-a="deck" ${k ? '' : 'disabled'}>牌組與抽卡</button><button class="btn box" data-a="story" ${k && k.story ? '' : 'disabled'}>故事</button><button class="btn box" data-a="home" ${k ? '' : 'disabled'}>回家任務</button><button class="btn box" data-a="group" ${k ? '' : 'disabled'}>分組</button><button class="btn box" data-a="seat" ${k ? '' : 'disabled'}>座位設定</button><button class="btn box" data-a="opt">設定</button></div></div>
      <div class="lessons">${L.map((l, i) => { const bt = k && k.battles[l.id], c = k && k.cleared[l.id]; return `<button class="lesson box" data-a="go" data-i="${i}"><div class="pic" style="${cut(c && ART['s_' + l.key] || ART['b' + l.key])}"></div><h2>${l.boss}</h2><p>${l.epithet}</p><p>${l.key}〈${l.title}〉</p><p>${c ? `<span class="tag">已討伐 ${c} 次${STORY[l.key] ? '・' + STORY[l.key].word : ''}</span>` : bt ? `<span class="tag">${bt.b.lost ? '書頁被吞光了，可以再挑戰' : bt.ended || bt.day !== today() ? '帶傷逃走，下一堂接著打' : `打到一半，剩 ${bt.b.hp} 血`}</span>` : '尚未討伐'}</p>${bt ? `<div class="hp"><i style="width:${100 * bt.b.hp / bt.b.max}%"></i></div>` : ''}</button>`; }).join('')}</div>
      <p class="label">選一課開始。只記座號，不記姓名；資料存在這台電腦。</p></main>`;
  }

  async function classForm(must) {
    const names = Object.keys(save.classes), k = K();
    const v = await ask(`<div class="panel" style="--w:44em"><h2>班級</h2><p class="lead">用代號就好，不要輸入姓名。</p><div class="form">
      ${names.length ? `<div class="row">${names.map(n => `<button class="btn box small ${n === save.cur ? 'on' : ''}" data-v="use:${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
      <div class="cols"><label class="field">班級代號<input id="cn" maxlength="8" value="${esc(save.cur || '甲')}"></label><label class="field">人數<input id="cs" type="number" min="2" max="60" value="${k ? k.size : 28}"></label></div>
      <div class="cols"><label class="field">分幾隊（分好後可用「分組」拖曳調整）<input id="ct" type="number" min="2" max="9" value="${k ? k.teams : 6}"></label><label class="field">一場打幾題（約 1 題 1 分多鐘）<input id="cq" type="number" min="4" max="40" value="${k ? k.questions : 12}"></label></div>
      <p class="label">代號相同會更新該班設定；輸入新代號會建立新班級。</p></div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="gc">從 Google Classroom 匯入</button><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="save">儲存</button></div></div>`,
      { esc: true, on: (v, b) => { if (v !== 'save') return; const n = $('#cn').value.trim(), z = +$('#cs').value, q = +$('#cq').value, g = +$('#ct').value; if (!n || !(z >= 2 && z <= 60) || !(q >= 4 && q <= 40) || !(g >= 2 && g <= 9 && g <= z)) { toast('請填代號；人數 2–60，隊數 2–9（不能比人數多），題數 4–40'); return false; } setClass(n, z, q, g); } });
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
    const v = await ask(`<div class="panel" style="--w:60em"><h2>核對座號與分組</h2><p class="lead">${rows.length} 位學生。${rows.some(r => r.guess) ? '黃框的座號是系統補的，請確認。' : '座號取自帳號名稱。'}</p><div class="form">
      ${d.groups.length ? `<div class="row">${d.groups.map(g => `<button class="btn box small" data-v="g${esc(g.id)}">${esc(g.title)}（${g.members.length}）</button>`).join('')}</div>` : ''}<p class="label" id="gs"></p>
      <div class="gc-list scroll">${rows.map((r, i) => `<label class="${r.guess ? 'guess' : ''}"><input type="number" min="1" max="60" data-i="${i}" value="${r.no || ''}" aria-label="${esc(r.name)}的座號"><span>${esc(r.name)}</span><em></em></label>`).join('')}</div>
      <label class="field">匯入到哪一班（代號）<input id="gn" maxlength="8" value="${esc(save.cur || '甲')}"></label><p class="label">代號相同會更新該班的座號與分組，牌組留在原本的座號；輸入新代號會建立新班級。</p></div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="save">匯入</button></div></div>`, {
      esc: true,
      ready: m => {
        m.draw = () => {
          const a = GC.assign(rows, use()); m.querySelectorAll('[data-v^=g]').forEach(b => { const i = use().findIndex(g => 'g' + g.id === b.dataset.v); b.classList.toggle('on', i >= 0); b.setAttribute('aria-pressed', i >= 0); });
          m.querySelectorAll('.gc-list em').forEach((e, i) => { const t = a.team[rows[i].id]; e.textContent = t ? `第 ${t} 隊` : ''; });
          $('#gs').textContent = d.warn ? d.warn + '。可以先匯入學生，再手動分組。' : !d.groups.length ? '這門課沒有分組，匯入後可用「分組」拖曳調整。' : on.size ? `用這 ${on.size} 組，依序是第 1 到第 ${on.size} 隊。${a.loose ? `有 ${a.loose} 人沒有組，已補到人少的隊。` : ''}${a.twice ? `有 ${a.twice} 人在兩組以上，算在第一組。` : ''}` : '點選要用的組，2 到 9 組。都不選就只匯入學生。';
        };
        m.querySelector('.gc-list').oninput = e => { const r = rows[e.target.dataset.i]; r.no = e.target.value === '' ? null : +e.target.value; r.guess = false; e.target.closest('label').classList.remove('guess'); };
        m.draw();
      },
      on: v => {
        if (!v) return; if (v !== 'save') { const id = v.slice(1); on.has(id) ? on.delete(id) : on.add(id); $('#modal').draw(); return false; }
        const n = $('#gn').value.trim(), bad = !n ? '請填班級代號' : GC.problem(rows) || (on.size === 1 || on.size > GC.MAX_TEAM ? '要選 2 到 9 組，或都不選' : '') || GC.empty(rows, use()); if (bad) { toast(bad); return false; }
        applyRoster(n, rows, use());
      }
    });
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
    const v = await ask(`<div class="panel" style="--w:84em"><h2>分組</h2><p class="lead">把座號拖到別隊。也可以先點座號，再點隊伍。</p><div class="groups">${Array.from({ length: k.teams }, (_, i) => `<div class="group box" data-t="${i + 1}"><h3>第 ${i + 1} 隊<small></small></h3><div class="chips">${all.filter(s => R.teamFor(s, even, k.teams) === i + 1).map(chip).join('')}</div></div>`).join('')}</div>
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
      <button class="pledge box" data-v="timer"><span>作答倒數</span><b id="tm">${save.timer ? '開' : '關'}</b></button>
      <button class="pledge box" data-v="story"><span>劇情</span><b id="sy">${save.story !== false ? '開' : '關'}</b></button>
      <button class="pledge box" data-v="fail"><span>失敗機制<br><span class="label">魔王會吞書頁，吞光就輸。下一場開戰時生效</span></span><b id="fa">${FAIL[save.fail || 'std']}</b></button>
      <button class="pledge box" data-v="fin"><span>最後一擊<br><span class="label">魔王快倒下時，選武器畫圖形。下一場開戰時生效</span></span><b id="fi">${save.fin !== false ? '開' : '關'}</b></button>
      <div class="row"><button class="btn box small" data-v="wand">體感手機</button><button class="btn box small" data-v="full">全螢幕</button><button class="btn box small" data-v="out">匯出備份</button><button class="btn box small" data-v="in">匯入備份</button><button class="btn box small" data-v="odds">抽卡機率</button></div></div>
      <div class="row center" style="margin-top:1.4em"><button class="btn box main" data-v="ok">完成</button></div></div>`, {
      ready: () => { $('#vm').oninput = e => { save.music = +e.target.value; S.setVol('music', save.music); }; $('#vs').oninput = e => { save.sfx = +e.target.value; S.setVol('sfx', save.sfx); }; },
      on: v => {
        if (v === 'story') { save.story = save.story === false; $('#sy').textContent = save.story ? '開' : '關'; return false; }
        if (v === 'fin') { save.fin = save.fin === false; $('#fi').textContent = save.fin ? '開' : '關'; return false; }
        if (v === 'fail') { const a = Object.keys(FAIL); save.fail = a[(a.indexOf(save.fail || 'std') + 1) % a.length]; $('#fa').textContent = FAIL[save.fail]; return false; }
        if (v === 'timer') { save.timer = !save.timer; $('#tm').textContent = save.timer ? '開' : '關'; return false; }
        if (v === 'full') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => toast('這個瀏覽器不支援全螢幕')); return false; }
        if (v === 'out') { backup(''); return false; }
        if (v === 'in') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); if (!valid(d)) throw 0; const n = x => Object.keys(x.classes).join('、') || '沒有班級'; if (await sure('用備份蓋掉現在的資料？', `備份：${n(d)}。目前：${n(save)}。蓋掉前會先下載一份目前的資料。`, '覆蓋')) { backup('覆蓋前'); save = migrate(d); store(); await wait(600); } location.reload(); } catch (e) { toast('這不是鐘響討伐的備份檔，沒有更動資料'); } }; i.click(); return false; }
      }
    });
    store();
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
    const p = sy.pick, v = await ask(`<div class="panel" style="--w:58em"><h2>${esc(p.q)}</h2><p class="lead">全班舉手決定。兩個都可以，選了就一起做。</p><div class="cols pick"><button class="bet box" data-v="a"><h3>${esc(p.a[0])}</h3><p>每一隊蓄力兩格</p></button><button class="bet box" data-v="b"><h3>${esc(p.b[0])}</h3><p>魔王先少 5% 血量</p></button></div></div>`, { ready: m => digits(m, '.bet') });
    await scene([p[v].slice(1)], { key, name: sy.name }); tell(key + 'open');
    if (v === 'a') { R.applyMission(bt(), 'charge'); store(); battleUI(); toast('每一隊蓄力兩格'); } else await strike(R.applyMission(bt(), 'strike'), 0.6);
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

  async function start(i) {
    if (!K() && !(await classForm(true))) return title();
    const l = L[i], k = K(), day = today();
    let s = k.battles[l.id];
    newDay();
    // 失敗後還沒搶完就離開，回來先接著搶
    if (s && s.claw) {
      B = s; cur = l; undo = null;
      if (await ask(`<div class="panel" style="--w:42em"><h2>先搶回戰果？</h2><p class="lead">上次失敗，牠補回了 ${s.claw.dealt} 點血。還有 ${s.claw.n} 題可以搶，每答對一題搶回三分之一。</p><div class="row center"><button class="btn box" data-v="">不搶了，直接開戰</button><button class="btn box main" data-v="1">開始搶</button></div></div>`)) await claw(); else { delete s.claw; store(); }
    }
    if (!s || s.day !== day || s.ended) {
      const lost = s && s.b.lost, carry = s && !lost ? s.b.hp : 0, ratio = lost ? s.b.hp / s.b.max : 0;
      // 每堂的次數限制跟著場次走，所以同一天只能有一場還在打
      for (const id in k.battles) {
        const o = k.battles[id], ol = L.find(x => x.id === id); if (id === l.id || o.ended || o.day !== day) continue;
        if (o.used) { if (!await sure(`${ol ? ol.boss : '另一場'}還沒收兵`, '開新的一場前，會先替那一場收兵：血量保留，出席的人各得一張抽卡券。', '收兵，開新的一場')) return title(); payout(id, day, present().map(s => s.no)); settle(id, o, false); }
        if (o.b.hp === o.b.max) delete k.battles[id]; else o.ended = true;
      }
      // 前幾堂答錯的題排前面，其餘打散
      // 有人在家卡住的題最優先
      const m0 = k.missed[l.id] || (k.missed[l.id] = []), stuck = ((k.stuck || {})[l.id] || []).filter(n => l.qs[n]); if (k.stuck) delete k.stuck[l.id]; stuck.forEach(n => { if (!m0.includes(n)) m0.push(n); });
      const miss = m0.filter(n => !stuck.includes(n)), rest = freshFirst(k, l).filter(n => !m0.includes(n));
      const order = [...R.shuffle(stuck, rnd), ...R.shuffle(miss, rnd)]; order.forEach((m, n) => rest.splice(Math.min(rest.length, n * 2 + 1), 0, m));
      seats().forEach(R.startSession);
      s = k.battles[l.id] = { b: R.newBattle(k.questions, carry, R.classAccuracy(seats()), R.classPower(seats()) * (k.ease || 1), { mode: save.fail || 'std', par: R.parOf(k.grd), ratio, fin: save.fin !== false }), again: !!lost, order: rest, stuck, requeue: [], used: 0, plan: k.questions, day, stats: { right: 0, total: 0, best: 0, miss: [] } };
      // 回家練習點亮的燈，換成每一隊一樣多的蓄力
      const n = (k.lamps || []).length; if (n) { s.lamps = n; k.lamps = []; teams().forEach(T => { R.st(s.b, T).charge = R.lampSteps(n, k.size) * R.CFG.chargeStep; }); }
    }
    B = s; B.l = undefined; cur = l; undo = null; held = {}; store();
    S.music('battle', 0); pt.setAmbient(l.ambient); $('#bg').style.cssText = cut(ART['bg' + l.key]) + ';opacity:.6';
    const sy = STORY[l.key], fresh = sy && !told(l.key + 'open') && !B.used;
    if (fresh) {
      busy = true; $('#screen').innerHTML = ''; $('#stage').classList.add('off');
      if (!told('pro')) { await scene(STORY.prologue.lines, { bg: STORY.prologue.bg, name: STORY.prologue.name }); tell('pro'); }
      await scene(sy.open, { key: l.key, name: sy.name });
    }
    boss.load(RAW['b' + l.key], l.tint, true); $('#stage').classList.remove('off'); battleUI();
    busy = true; S.sfx('roar'); FX.shake($('#stage'), 10); await banner(l.boss, B.again && !B.used ? `上次書頁被吞光了${bt().hp < bt().max ? `。你們搶回一些戰果，牠現在 ${bt().hp} 血` : ''}。再來一次。` : bt().hp < bt().max && !B.used ? `上次帶傷逃走，現在 ${bt().hp} 血。這次收拾它。` : l.epithet + '。' + l.lore); if (B.lamps && !B.used && !B.lit) { B.lit = 1; store(); S.sfx('level'); for (let i = 0; i < B.lamps; i++) setTimeout(() => pt.burst(innerWidth * (0.12 + 0.76 * (i + 0.5) / B.lamps), innerHeight * (0.72 + rnd() * 0.08), 16, { kind: 'star', r: 3, v: 130, g: -40, life: 1.4, cols: ['#f2c94c', '#fff6d6'] }), i * 70); await banner(`${B.lamps} 盞燈亮著`, `大家在家練習，每一隊蓄力 +${Math.round(R.lampSteps(B.lamps, k.size) * R.CFG.chargeStep * 100)}%`); }
    if (fresh) await choose(sy, l.key); if (B.used >= B.plan) return lastCall(); if (bt().vote) await vote(); busy = false; say(R.pick(l.lines, rnd)); battleUI();
  }
  let cur = null;

  function battleUI() {
    if (!B) return;
    const b = bt(), tm = teams(); b.noFog = !save.timer;
    const h = b.hp / b.max, I = b.intent && R.INTENTS[b.intent], left = Math.max(0, B.plan - B.used);
    if (!$('#p-tms')) {
      $('#screen').innerHTML = `<div class="top"><div><div class="label" id="p-up"></div><div class="tms" id="p-tms"></div></div>
      <div class="bossbar"><h2>${cur.boss}</h2><div class="hpbar box" style="--h:${h}"><span><i class="lag"></i><i class="now"></i></span><b></b></div><div id="p-in"></div></div>
      <div class="info" id="p-info"></div></div>
      <div class="say box" id="say"></div>
      <div class="ward box" id="p-w" hidden><span class="pgs"></span><span class="w-t" id="p-pg"></span><span class="gbar"><i></i><u></u></span><span class="w-t" id="p-g"></span><span class="w-t tag" id="p-st"></span></div>
      <div class="bottom"><button class="act box main" data-a="hand"><h3>舉手出招</h3><span>自願的小隊上場攻擊</span></button><button class="act box" data-a="call"><h3>點名</h3><span>抽一隊，還沒上場的優先</span></button><button class="act box" data-a="volley"><h3>全班齊答</h3><span>每一隊比手勢，一起打</span></button><button class="act box" data-a="task"><h3>任務點</h3><span>完成任務，翻一張牌</span></button>
      <div class="side"><button class="btn box small" data-a="menu">選單</button><button class="btn box small" data-a="undo">復原</button></div></div>`;
    }
    // 只換有變的部分，血條和蓄力條才能從舊值滑到新值
    const set = (id, html) => { const e = $(id); if (e.was !== html) { e.innerHTML = html; e.was = html; } };
    set('#p-up', `上過場 ${tm.filter(up).length}／${tm.length} 隊`);
    set('#p-tms', tm.map(T => `<div class="tm"><b>${T.id}</b><span class="ch"><i></i></span></div>`).join(''));
    document.querySelectorAll('#p-tms .tm').forEach((e, n) => { e.classList.toggle('did', up(tm[n])); e.querySelector('i').style.transform = `scaleX(${st(tm[n]).charge / R.CFG.chargeMax})`; });
    set('#p-in', I ? `<div class="intent box"><b>${I.name}</b><span>${I.text}</span></div>` : '');
    set('#p-info', `<div class="label">還剩</div><div class="num">${Math.ceil(left)} 題</div><div class="label opt-l">${cur.key}〈${cur.title}〉</div>${b.shell ? '<div class="tag">硬殼：傷害減四成</div>' : ''}${b.fogLeft ? '<div class="tag">迷霧：時間縮短</div>' : ''}`);
    wardUI(set); $('[data-a=undo]').disabled = !undo;
    boss.shell = b.shell ? 1 : 0; boss.rage = h < 0.35 ? 1 : 0; S.music('battle', 1 - h);
    $('.hpbar').style.setProperty('--h', h); rollHp($('.hpbar b'), b.hp, b.max);
  }
  /* 書頁列：剩幾頁、護頁到哪裡、照現在會少幾頁。只寫全班，不寫是哪一隊。 */
  function wardUI(set) {
    const b = bt(), w = $('#p-w'); if (b.breaker && !hero()) { b.breaker = null; b.stance = null; } /* 破招的隊都離開了 */ w.hidden = !b.mode; if (!b.mode) return;
    const M = R.MODES[b.mode], pg = w.querySelector('.pgs'), n = Math.max(0, R.threat(b) - b.block), T = hero();
    if (pg.children.length !== M.pages) pg.innerHTML = '<i></i>'.repeat(M.pages);
    [...pg.children].forEach((e, i) => e.classList.toggle('gone', i >= b.pages));
    w.classList.toggle('risk', b.pages <= 2); w.querySelector('.gbar i').style.transform = `scaleX(${b.broken ? 1 : Math.min(1, R.guardOf(b) / M.full)})`; w.querySelector('.gbar u').style.left = 100 * M.half / M.full + '%';
    set('#p-pg', `書頁 ${b.pages}／${M.pages}`);
    set('#p-g', `大招還有 ${Math.max(1, b.wind)} 題，${b.broken ? '已經破招' : n ? `現在會少 ${n} 頁` : '擋得住'}`);
    set('#p-st', [T ? `第 ${T.id} 隊準備破招` : { def: '守', atk: '攻' }[b.stance], b.block ? `護盾擋 ${b.block} 頁` : ''].filter(Boolean).join('・'));
  }
  const hero = () => { const b = bt(); return b.mode && b.breaker ? teams().find(T => T.id === b.breaker) : null; };
  /* 記下這一題有幾隊答對：累積護頁，也更新這班平常的比例 */
  const ward = n => { const k = K(), t = teams().length; R.noteGest(k.grd || (k.grd = [0, 0]), R.guard(bt(), n, t)); };
  /* 每次大招前，全班舉手表決。 */
  async function vote() {
    const b = bt(), T = teams().find(x => x.id === b.cand) || R.callTeam(b, teams(), rnd); if (T) { b.cand = T.id; store(); } // 復原或重新整理，指定的隊不變
    const C = R.CFG.stance, first = !K().voted, pc = x => `傷害 ×${x}`;
    const v = await ask(`<div class="panel vote"><h2>牠要吞書頁了，怎麼辦？</h2><p class="lead">${first ? `還有 ${b.wind} 題。每一隊比對手勢都能護住書頁；護不住就少 1–2 頁，全部被吞掉就輸了。<br>` : ''}全班舉手，選最多人的。</p><div class="bets"><button class="bet box" data-v="def"><h3>守</h3><p>護頁多三成<br>${pc(C.def)}</p></button><button class="bet box" data-v="atk"><h3>攻</h3><p>${pc(C.atk)}<br>沒擋住就多少 1 頁</p></button><button class="bet box" data-v="break" ${T ? '' : 'disabled'}><h3>破招</h3><p>${T ? `第 ${T.id} 隊上場，答對就取消大招` : '沒有人出席'}<br>${pc(C.break)}</p></button></div>
      <div class="row center">${undo ? '<button class="btn box small" data-v="u">上一步按錯了，復原</button>' : ''}<button class="btn box small" data-v="none">不表決，照常打</button></div></div>`, { ready: m => { S.sfx('charge'); digits(m, '.bet'); } });
    if (v === 'u') return restore(undo);
    snap(); K().voted = 1; R.setStance(b, v === 'none' ? null : v, T && T.id); store(); battleUI();
    if (v === 'break') return turn(T, false);
  }
  /* 大招落下 */
  async function pageHit(e) {
    const b = bt(); S.sfx('roar'); battleUI();
    if (e.loss) { FX.shake($('#app'), 16); document.querySelectorAll('.pgs i').forEach((x, i) => { if (i >= b.pages && i < b.pages + e.loss) { const r = x.getBoundingClientRect(); pt.burst(r.left + r.width / 2, r.top + r.height / 2, 40, { v: 260, g: -80, life: 1.3, cols: ['#f7f7f2', '#d8d4c8'] }); } }); }
    else S.sfx('guard');
    await banner(e.loss ? '吞字' : e.broken ? '大招取消' : '守住了', e.loss ? `書頁少了 ${e.loss} 張，剩 ${b.pages} 張${e.stop ? `。護盾擋下 ${e.stop} 張` : ''}` : e.broken ? '破招成功，一頁都沒少。' : e.stop ? '護盾替全班擋下來了。' : '全班一起護住了書頁。');
  }
  /* 書頁歸零的最後機會，每場一次 */
  async function lastPage() {
    await banner('最後一頁', '全班一起答。一半以上的隊答對，就能留住一頁。');
    const all = teams(), qi = nextQ(), { ok } = await question(cur, qi, { volley: true, who: '最後一頁', others: all }); record(qi, ok.length * 2 >= all.length); R.assist(bt(), ok);
    const kept = R.stand(bt(), ok.length, all.length); battleUI(); S.sfx(kept ? 'level' : 'shell'); await banner(kept ? '留住了' : '沒能留住', kept ? '還有一頁。繼續打。' : `${ok.length} 隊答對，要一半以上才行。`);
  }
  function rollHp(e, to, max) {
    const from = e.hp == null || calm ? to : e.hp, t0 = performance.now(); e.hp = to; const id = e.run = {};
    (function go() { if (e.run !== id) return; const k = from === to ? 1 : Math.min(1, (performance.now() - t0) / 500); e.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)) + '／' + max; if (k < 1) requestAnimationFrame(go); })();
  }
  function say(t) { const e = $('#say'); if (!e) return; e.textContent = t; e.classList.add('show'); clearTimeout(say.h); say.h = setTimeout(() => { const x = $('#say'); x && x.classList.remove('show'); }, 3600); }
  const snap = () => { undo = JSON.stringify(K()); };
  async function restore(u) {
    save.classes[save.cur] = JSON.parse(u); undo = null; held = {}; B = K().battles[cur.id]; store();
    boss.load(RAW['b' + cur.key], cur.tint); S.music('battle', 0); battleUI(); toast('已回到上一步'); if (bt().vote) return vote();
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
    if (right) { B.stats.right++; if (at >= 0) m.splice(at, 1); }
    else { if (at < 0) m.push(qi); if (!B.stats.miss.includes(qi)) B.stats.miss.push(qi); if (!B.requeue.some(x => x.q === qi)) B.requeue.push({ q: qi, at: bt().q + 4 }); }
  }

  /* 顯示題目並等老師或學生點答案。回傳是否答對。 */
  /* o.others：其他隊邊看邊比手勢，公布答案後由老師點出答對的隊。o.volley：全班齊答。
     回傳 {right, ok}，ok 是答對的隊。 */
  function question(l, qi, o) {
    const q = l.qs[qi], ord = R.shuffle([0, 1, 2, 3], rnd), wrong = ord.filter(x => x !== q.a), cutX = o.clue ? R.pick(wrong, rnd) : -1, others = o.others || [];
    const T = q.t * (o.fog ? 0.6 : 1) * (o.volley ? 1.3 : 1), picked = new Set(); let raf = 0, t0 = performance.now(), tk = t0, warned = false, beat = 99, locked = false, right = false;
    S.sfx('chalk');
    return ask(`<div class="panel q"><div class="head"><span><b>${esc(o.who)}</b>　${esc(o.sub || '')}${B && l === cur && (B.stuck || []).includes(qi) ? '　<b class="tag">有人在家卡住的題</b>' : ''}</span><span>${o.clue ? '<b class="tag">線索：刪去一個選項</b>' : ''}</span></div><div class="stem box">${esc(q.q)}</div>
      <div class="opts">${ord.map((x, n) => `<button class="opt box ${x === cutX ? 'cut' : ''}" data-v="${x}" ${x === cutX || o.volley ? 'disabled' : ''}><b>${n + 1}</b><span>${esc(q.o[x])}</span></button>`).join('')}</div>
      ${save.timer ? '<div class="timebar"><i></i></div>' : ''}<div id="after">${others.length ? `<p class="cue">${o.volley ? '每一隊' : '其他隊'}討論好，用手指比 1–4，舉著不要換</p>` : ''}<div class="row center" style="margin-top:.4em">${o.volley ? '<button class="btn box main" data-v="show">公布答案</button>' : '<button class="btn box small" data-v="none">沒有作答</button>'}</div></div></div>`, {
      ready: m => {
        (function run() { const i = m.querySelector('.timebar i'); if (!i || locked) return; const k = Math.max(0, 1 - (performance.now() - t0) / 1000 / T), s = Math.ceil(k * T); i.style.transform = `scaleX(${k})`; if (s <= 5 && s !== beat && s > 0) { beat = s; S.sfx('clock'); m.querySelector('.timebar').classList.add('low'); } if (k > 0) raf = requestAnimationFrame(run); else { S.sfx('bell'); toast('時間到，請說出答案'); } })();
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
          if (v === 'next') { if (picked.size || !others.length || warned) return true; warned = true; toast('還沒點答對的隊。都沒答對，就再按一次繼續'); return false; }
          const flip = id => { picked.has(id) ? picked.delete(id) : picked.add(id); };
          if (v === 'all') { const full = picked.size === others.length; others.forEach(x => { full ? picked.delete(x.id) : picked.add(x.id); }); } else if (v.startsWith('g:')) flip(+v.slice(2));
          document.querySelectorAll('[data-v^="g:"]').forEach(e => e.classList.toggle('on', picked.has(+e.dataset.v.slice(2)))); return false;
        }
        locked = true; tk = performance.now(); cancelAnimationFrame(raf); right = +v === q.a && v !== 'none' && v !== 'show';
        document.querySelectorAll('.opt').forEach(e => { e.disabled = true; e.classList.remove('cut'); e.classList.add(+e.dataset.v === q.a ? 'good' : e.dataset.v === v ? 'bad' : 'fade'); });
        S.sfx(o.volley ? 'bell' : right ? 'right' : 'wrong');
        const g = document.querySelector('.opt.good').getBoundingClientRect(); if (right || o.volley) pt.burst(g.left + g.width / 2, g.top + g.height / 2, 40, { cols: ['#a8d694', '#f7f7f2', '#f2c94c'], v: 300, kind: 'star', r: 3 });
        $('#after').innerHTML = `<div class="note box"><span><strong class="good-t">${right && !o.volley ? '答對了' : esc(answer(q))}</strong>　${esc(q.n)}</span><button class="btn box main" data-v="next">繼續</button></div>` +
          (others.length ? `<div class="row center gs"><span>哪幾隊答對了？</span>${others.map(x => `<button class="btn box" data-v="g:${x.id}">${x.id}</button>`).join('')}<button class="btn box small" data-v="all">全部</button></div>` : '');
        return false;
      }
    }).then(() => ({ right, ok: others.filter(x => picked.has(x.id)) }));
  }

  /* ---------- 攻擊演出 ---------- */
  async function strike(n, power, col) {
    if (!n) return; // 剩 1 血時只有武器打得倒，不演空揮
    await blow(n, power, col, cur.tint);
    battleUI(); await wait(650);
    if (!bt().over) say(R.pick(power > 1 ? cur.hurt : ['再來。', '還沒完。', '下一個是誰？'], rnd));
    await wait(450);
  }
  async function healShow(n) { if (n <= 0) return; const [x, y] = center(); S.sfx('heal'); float('+' + n, 'dmg heal', x, y); battleUI(); await wait(800); }

  /* 最後一擊：血量見底後，答對的隊揮一次武器。T：這次出手的隊 */
  async function finale(T) {
    const b = bt(); if (!R.finReady(b)) return; const k = K(), best = k.arms || (k.arms = {});
    const h = await AR.choose(T, { hp: b.hp, max: b.max, best }), n = R.finHit(b, h.w.power, window.Arms.force(h.s)); if (h.pts !== h.w.shape) best[h.w.id] = Math.max(best[h.w.id] || 0, Math.round(h.s * 100));
    B.stats.best = Math.max(B.stats.best, n); await AR.show(h, n); battleUI(); if (!b.over) { say(R.pick(cur.hurt, rnd)); toast(`牠還剩 ${b.hp} 血。再答對一題，就能再揮一次`); } await wait(700);
  }
  /* 一次出手結束：推進題數、魔王意圖、勝敗。 */
  async function finish(times, cost, T) {
    B.used += cost; if (T) await finale(T);
    for (const e of R.endTurn(bt(), rnd, times, teams().length)) {
      if (e.t === 'page') { await pageHit(e); if (bt().edge) await lastPage(); if (bt().lost) break; }
      if (e.t === 'drain') await healShow(e.n);
      if (e.t === 'intent') { battleUI(); S.sfx(e.id === 'shell' ? 'shell' : 'roar'); FX.shake($('#stage'), 8); await banner(R.INTENTS[e.id].name, R.INTENTS[e.id].text); }
    }
    store(); battleUI();
    if (bt().over) return victory();
    if (bt().lost) return defeat();
    await beats();
    if (B.used >= B.plan) return lastCall();
    if (bt().vote) return vote();
  }

  /* 1,2,3,7 → 1–3、7 */
  const range = a => a.reduce((o, n) => { const l = o[o.length - 1]; if (l && l[1] === n - 1) l[1] = n; else o.push([n, n]); return o; }, []).map(([x, y]) => x === y ? x : x + '–' + y).join('、');
  function pickTeam(title, sub, ok) {
    const list = teams().filter(ok), first = list.some(T => !st(T).acts);
    return ask(`<div class="panel"><h2>${esc(title)}</h2><p class="lead">${esc(sub || '')}</p><div class="seats teams">${list.map(T => `<button class="seat box ${first && st(T).acts ? 'dim' : ''}" data-v="${T.id}">${T.id}<small>${range(T.members.map(s => s.no))} 號</small></button>`).join('')}</div><div class="row center" style="margin-top:1.2em"><button class="btn box small" data-v="">取消</button></div></div>`, {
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
    const { T, hand, vol } = x, b = bt(), others = teams().filter(o => o.id !== T.id), share = n => n / (others.length || 1), ch = st(T).charge;
    const v = await ask(`<div class="panel"><h2>第 ${T.id} 隊上場</h2><p class="lead">這次由 <b class="tag">${x.who.no} 號</b>代表全隊說答案。${ch ? `蓄力 +${Math.round(ch * 100)}%。` : ''}${hand.length ? (T.members.length > 5 ? '五位隊友各出一張牌，選一張來用。' : '隊友各出一張牌，選一張來用。') : '牌都用完了，徒手也能打。'}</p>
      <div class="hand">${hand.map((h, i) => `<div class="own">${cardHTML(h.card, { v: i, ward: b.mode })}<span>${h.seat.no} 號的牌</span></div>`).join('')}</div>
      <div class="row center">${T.members.length > 1 ? '<button class="btn box small" data-v="who">換人說</button>' : ''}<button class="btn box small" data-v="bare">不用牌（傷害 ×0.8）</button><button class="btn box small" data-v="skip" ${st(T).skipped ? 'disabled' : ''}>這題先跳過（每隊一次）</button><button class="btn box small" data-v="">取消</button></div></div>`, { esc: true, ready: m => { S.sfx('card'); digits(m, '.hand .card'); } });
    if (v === '') return;
    if (v === 'who') { x.who = T.members[(T.members.indexOf(x.who) + 1) % T.members.length]; return 'again'; }
    if (v === 'skip') { snap(); const qi = nextQ(); R.freeSkip(b, T); B.requeue.push({ q: qi, at: b.q + 3 }); S.sfx('guard'); await banner('先跳過', '這題等一下會再回來，先想想。'); return finish(1, 0.5); }
    const h = v === 'bare' ? null : hand[v], card = h && h.card, type = card ? R.CARDS[card.id].type : 'atk';
    if (type === 'def') {
      snap(); const qi = nextQ(); R.skip(b, h, { l: cur.id, q: qi }); S.sfx('guard'); const [cx] = center(); pt.ring(cx, innerHeight * 0.75, 260, '#93c9e0');
      await banner(R.CARDS[card.id].name, `第 ${T.id} 隊跳過這題。${h.seat.no} 號補答對後，牌會回來。`); return finish(1, 1);
    }
    if (type === 'sub') {
      if (!others.some(o => R.canHelp(b, o, T))) { toast('沒有隊伍可以代答了，換一張牌'); return 'again'; }
      const H = await pickTeam('哪一隊願意代答？', '先問過他們。答對了，功勞兩隊一起算。', o => R.canHelp(b, o, T)); if (!H) return 'again';
      snap(); const rest = others.filter(o => o.id !== H.id), qi = nextQ(), a = await question(cur, qi, { who: `第 ${T.id} 隊＋第 ${H.id} 隊`, sub: `由第 ${H.id} 隊說答案`, clue: true, fog: b.fogLeft > 0, others: rest }); record(qi, a.right); ward(a.ok.length + (a.right ? 2 : 0));
      const full = R.assist(b, a.ok), out = R.proxyHit(b, T, H, x.who, h, a.right, a.ok.length / (rest.length || 1)); B.stats.best = Math.max(B.stats.best, out.dmg);
      toast(out.why.join('　')); await strike(out.dmg, a.right ? 1.5 : 0.4, '#93c9e0'); await broke(out); await news(a.ok, full, out.tickets); return finish(1, 1, a.right && T);
    }
    const bet = await chooseBet(h); if (!bet) return 'again';
    snap(); let ok = true, n = 0; const helped = [], full = [];
    while (ok && n < bet.chain) { const qi = nextQ(), a = await question(cur, qi, { who: `第 ${T.id} 隊${card ? '・' + R.CARDS[card.id].name : ''}`, sub: bet.chain > 1 ? `連闖第 ${n + 1}／${bet.chain} 題` : `${x.who.no} 號代表說答案`, clue: rnd() < R.clueChance(b, T, card), fog: b.fogLeft > n, others }); ok = a.right; record(qi, ok); ward(a.ok.length + (ok ? 1 : 0)); helped.push(...a.ok); full.push(...R.assist(b, a.ok)); n++; }
    const out = R.resolve(b, T, x.who, h, bet.chain, ok, today(), bet.pledge, share(helped.length)); B.stats.best = Math.max(B.stats.best, out.dmg);
    toast(out.why.join('　')); await strike(out.dmg, ok ? 0.8 + bet.chain * 0.35 : 0.3, card && R.CARDS[card.id].rar === 'legend' ? '#f2c94c' : null);
    if (out.levelUp) { S.sfx('level'); toast(`${h.seat.no} 號的${R.CARDS[card.id].name}升級了`); await wait(1000); }
    if (bet.pledge) { S.sfx(ok ? 'reveal' : 'shell', 'rare'); toast(ok ? `賭贏了，${h.seat.no} 號多一張抽卡券` : `${R.CARDS[card.id].name}封印到下一堂`); await wait(1000); }
    await broke(out); await news(helped, full, out.tickets - (out.won ? 1 : 0)); return finish(n, 1 + (n - 1) * R.CFG.chainTime, ok && T);
  }
  async function broke(o) { if (o.broke == null || bt().over) return; S.sfx(o.broke ? 'level' : 'shell'); battleUI(); toast(o.broke ? '破招成功，這次大招打不出來' : '大家一起守'); await wait(1100); }
  /* 把功勞說出來：誰助攻、誰得券。 */
  async function news(ok, full, tickets) {
    const u = [...new Map(ok.map(T => [T.id, T])).values()].sort((a, b) => a.id - b.id), say = [];
    if (u.length) say.push(`${names(u)}答對，助攻成功，蓄力增加`); if (full.length) say.push(`${names(full)}助攻滿 ${R.CFG.assistTicket} 次，每人一張抽卡券`); if (tickets > 0) say.push(`${tickets} 人累計答對三次，各得抽卡券一張`);
    if (say.length) { toast(say.join('。')); await wait(1100); }
  }
  /* 押注：連闖幾題、要不要賭上這張牌。 */
  async function chooseBet(h) {
    const card = h && h.card; let pledge = false; const M = R.CFG.chainMult, miss = card && card.id === 'steady' ? '六成' : '四成';
    const v = await ask(`<div class="panel"><h2>有多少把握？</h2><p class="lead">先決定，再看題目。</p><div class="bets">${[['穩扎', '答一題'], ['放手一搏', '要連對兩題'], ['全押', '要連對三題']].map((x, i) => `<button class="bet box" data-v="${i + 1}"><h3>${x[0]}</h3><div class="num">×${M[i + 1]}</div><p>${x[1]}<br>${i ? '中途答錯就停，' : '答錯'}只剩${miss}傷害</p></button>`).join('')}</div>
      ${card ? `<button class="pledge box" data-v="pledge"><span><b>賭上「${R.CARDS[card.id].name}」</b><br><span class="label">${h.seat.no} 號同意才賭。全部答對：${h.seat.no} 號多一張抽卡券。答錯：這張牌封印到下一堂。</span></span><b id="pl">不賭</b></button>` : ''}
      <div class="row center" style="margin-top:.8em"><button class="btn box small" data-v="">返回選牌</button></div></div>`, {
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
    snap(); const qi = nextQ(), { ok } = await question(cur, qi, { volley: true, who: '全班齊答', fog: bt().fogLeft > 0, others: all });
    record(qi, ok.length * 2 >= all.length); ward(ok.length); const full = R.assist(bt(), ok);
    const d = R.volley(bt(), ok.length, all.length); B.stats.best = Math.max(B.stats.best, d);
    if (d) { for (let i = 0; i < 6; i++) { const [x, y, w] = center(); setTimeout(() => pt.fly(innerWidth * (0.1 + 0.16 * i), innerHeight, x + (rnd() - 0.5) * w * 0.3, y, i % 2 ? '#f2c94c' : '#f7f7f2'), i * 60); } await wait(300); await strike(d, 0.6 + ok.length / all.length); }
    await news(ok, full, 0); return finish(1, 1, ok.length * 2 >= all.length && R.callTeam(bt(), all, rnd));
  }

  async function task() {
    const k = K(), list = k.tasks[cur.id] || cur.tasks;
    const v = await ask(`<div class="panel"><h2>任務點</h2><p class="lead">選一項，完成後翻一張牌。</p><div class="form">${list.map((t, i) => `<button class="pledge box" data-v="${i}"><b>${esc(t)}</b></button>`).join('')}</div><div class="row center" style="margin-top:1.2em"><button class="btn box small" data-v="edit">修改任務</button><button class="btn box small" data-v="">返回</button></div></div>`, { esc: true });
    if (v === '') return;
    if (v === 'edit') { await ask(`<div class="panel"><h2>修改任務</h2><p class="lead">一行一項，只改這一課。</p><div class="field"><textarea id="tt" rows="7">${esc(list.join('\n'))}</textarea></div><div class="row center" style="margin-top:1em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="1">儲存</button></div></div>`, { on: v => { if (v) { const a = $('#tt').value.split('\n').map(x => x.trim()).filter(Boolean); if (a.length) k.tasks[cur.id] = a; else delete k.tasks[cur.id]; if (undo) { const u = JSON.parse(undo); u.tasks = k.tasks; undo = JSON.stringify(u); } store(); } } }); return task(); }
    if (!await ask(`<div class="panel"><h2 style="font-size:3.4em;line-height:1.35">${esc(list[v])}</h2><div class="row center" style="margin-top:1.6em"><button class="btn box" data-v="">先不做</button><button class="btn box main" data-v="1">完成了，翻牌</button></div></div>`)) return;
    snap(); const cs = R.missionCards(bt(), rnd); let got = null;
    await ask(`<div class="panel"><h2>翻一張</h2><p class="lead">三張裡可能有負面牌。</p><div class="hand">${cs.map((c, i) => { const m = R.MISSION[c]; return `<div class="flip" data-v="f${i}" role="button" tabindex="0"><div><div class="f"><div class="card"><div class="art" style="${cut(ART.back)}"></div></div></div><div class="b"><div class="card" style="--rc:var(--${m.good ? 'yellow' : 'coral'})"><div class="art" style="${cut(ART[{ card: 'ticket', charge: 'cheer', volley: 'chorus', strike: 'strike', ink: 'b' + cur.key, mist: 'bg' + cur.key, crust: 'lock' }[c]])}"></div><h4>${m.name}</h4><p>${m.text}</p></div></div></div></div>`; }).join('')}</div><div class="row center"><button class="btn box main" data-v="ok" id="ok" style="visibility:hidden">繼續</button></div></div>`, {
      on: (v, e) => { if (v === 'ok') return true; if (got) return false; got = cs[v.slice(1)]; e.classList.add('open'); S.sfx('card'); setTimeout(() => S.sfx(R.MISSION[got].good ? 'reveal' : 'roar', 'rare'), 350); setTimeout(() => { document.querySelectorAll('.flip').forEach(x => x.classList.add('open')); document.querySelectorAll('.flip').forEach(x => { if (x !== e) x.style.opacity = 0.35; }); if ($('#ok')) $('#ok').style.visibility = ''; }, 1100); return false; }
    });
    let who = null; if (got === 'card') who = await pickTeam('抽卡券給哪一隊？', '選完成任務的隊，隊上每人一張', () => true) || R.pick(teams(), rnd);
    const n = R.applyMission(bt(), got, who);
    if (who) toast(`第 ${who.id} 隊每人得到抽卡券一張`);
    if (got === 'strike') { await strike(n, 1.2); const T = R.callTeam(bt(), teams(), rnd); if (T) await finale(T); } if (n < 0) await healShow(-n);
    store(); battleUI();
    if (bt().over) return victory();
    if (got === 'volley') return volley();
  }

  /* ---------- 結局 ---------- */
  const review = (miss, show) => miss.length ? `<h3 style="margin:.6em 0 .4em">${show ? '這堂的錯題，再看一次' : '這堂的錯題，先再戰一次，再看答案'}</h3><div class="review">${miss.map(i => { const q = cur.qs[i]; return `<div class="box"><b>${esc(q.q)}</b>${show ? `　<span class="good-t">${esc(answer(q))}</span><br><span>${esc(q.n)}</span>` : ''}</div>`; }).join('')}</div>` : '<p class="lead">這堂沒有錯題。</p>';
  const statHTML = () => { const s = B.stats, tm = teams(); return `<div class="stats"><div><div class="num">${tm.filter(up).length}／${tm.length}</div>隊上過場</div><div><div class="num">${s.total ? Math.round(100 * s.right / s.total) : 0}%</div>答對率（${s.total} 題）</div><div><div class="num">${s.best}</div>最高一擊</div><div><div class="num">${tm.reduce((a, T) => a + st(T).assistTotal, 0)} 次</div>全班助攻</div></div>`; };
  /* 結算頁：先把錯題再打一次，再全班開卡。 */
  async function ending(head, sub, u) {
    let miss = B.stats.miss.slice(), seen = false;
    for (;;) {
      const c = B.claw && B.claw.n, n = c || B.stats.miss.length, tk = present().filter(s => s.tickets).length;
      const v = await ask(`<div class="panel"><h2>${head}</h2><p class="lead">${sub}</p>${statHTML()}${review(miss, seen)}<div class="row center" style="margin-top:1.2em">${u ? '<button class="btn box small" data-v="u">按錯了，復原</button>' : ''}<button class="btn box" data-v="">回標題</button>${n ? `<button class="btn box main" data-v="r">${c ? '錯題再戰，搶回戰果' : '錯題再戰'}（${Math.min(3, n)} 題）</button>` : ''}<button class="btn box ${n ? '' : 'main'}" data-v="g" ${tk ? '' : 'disabled'}>全班開卡（${tk} 人）</button></div></div>`);
      if (v === 'u') return restore(u);
      if (!v) return title();
      u = null; if (v === 'g') await openAll(); else { if (c) { await claw(); miss = [...new Set([...miss, ...B.stats.miss])]; } else await rematch(); seen = true; }
    }
  }
  async function rematch() {
    const all = teams(); if (!all.length) return;
    for (const qi of B.stats.miss.slice(0, 3)) { const { ok } = await question(cur, qi, { volley: true, who: '錯題再戰', others: all }); if (ok.length * 2 >= all.length) { B.stats.miss.splice(B.stats.miss.indexOf(qi), 1); S.sfx('level'); toast('答對了，下一堂會再複習一次'); } else { B.stats.miss.push(B.stats.miss.splice(B.stats.miss.indexOf(qi), 1)[0]); toast('還不熟，下一堂會再遇到'); } }
    store();
  }
  /* 失敗後的錯題再戰：每答對一題，就保住一份打出的傷害。錯題不夠就補新題。 */
  async function claw() {
    const all = teams(), { n, dealt } = B.claw, m = K().missed[cur.id] || (K().missed[cur.id] = []); if (!all.length) return;
    const qs = B.stats.miss.slice(0, n); for (let i = 0; qs.length < n && i < 40; i++) { const q = nextQ(); if (!qs.includes(q)) qs.push(q); }
    for (const qi of qs) {
      const { ok } = await question(cur, qi, { volley: true, who: '搶回戰果', others: all }), good = ok.length * 2 >= all.length, at = B.stats.miss.indexOf(qi); markSeen(qi);
      if (good) { if (at >= 0) B.stats.miss.splice(at, 1); const d = R.clawBack(bt(), dealt, 3); S.sfx('level'); toast(`搶回 ${d} 點傷害，牠剩 ${bt().hp} 血`); } else { if (at < 0) B.stats.miss.push(qi); if (!m.includes(qi)) m.push(qi); toast('還不熟，下一堂會再遇到'); }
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
      const v = await ask(`<div class="panel" style="--w:92em"><h2>全班開卡</h2><p class="lead">找到自己的座號。新牌下次上場一定拿得到。</p><div class="all" style="--r:${rows};--n:${Math.max(4, Math.ceil(got.length / rows))}">${got.map(g => `<div class="flip"><div><div class="f"><div class="card"><div class="art" style="${cut(ART.back)}"></div><h4>${g.s.no}</h4></div></div><div class="b">${cardHTML(g.c, { tag: 'div' })}<span class="no">${g.s.no}</span></div></div></div>`).join('')}</div><div class="row center" style="margin-top:1em"><button class="btn box main" data-v="open">一起翻開</button></div></div>`, {
        on: (v, b) => {
          if (open) return true; open = true; b.disabled = true; S.sfx('charge'); delete k.pend; store();
          const f = [...document.querySelectorAll('.all .flip')], best = got.some(g => R.CARDS[g.c.id].rar === 'legend') ? 'legend' : 'rare';
          setTimeout(() => { f.forEach((e, i) => setTimeout(() => { e.classList.add('open'); if (i % 3 === 0) S.sfx('card'); const r = R.CARDS[got[i].c.id].rar, q = e.getBoundingClientRect(); if (r !== 'common') pt.burst(q.left + q.width / 2, q.top + q.height / 2, r === 'legend' ? 90 : 26, { kind: 'star', r: 3, v: r === 'legend' ? 520 : 260, cols: r === 'legend' ? ['#f2c94c', '#fff6d6'] : ['#93c9e0', '#ffffff'] }); }, i * 45)); setTimeout(() => { S.sfx('reveal', best); b.disabled = false; b.dataset.v = more ? 'more' : 'ok'; b.textContent = more ? `再開一輪（還有 ${more} 張）` : '收下'; if (more) b.insertAdjacentHTML('beforebegin', '<button class="btn box" data-v="ok">先收著</button>'); }, f.length * 45 + 500); }, 700);
          return false;
        }
      });
      if (v !== 'more') return;
    }
  }
  async function victory() {
    // 先結算存檔再播動畫，中途關掉頁面也不會少算
    const k = K(), u = undo; payout(cur.id, B.day, present().map(s => s.no)); settle(cur.id, B, true); k.cleared[cur.id] = (k.cleared[cur.id] || 0) + 1; delete k.battles[cur.id]; undo = null; store();
    S.music('off'); boss.rage = 0; say(cur.down); await wait(900); boss.goneTo = 1; S.sfx('roar'); const [x, y] = center();
    for (let i = 0; i < 7; i++) setTimeout(() => { pt.burst(x + (rnd() - 0.5) * 260, y + (rnd() - 0.5) * 300, 70, { v: 300, g: -60, life: 1.8, cols: ['#f7f7f2', cur.tint] }); }, i * 220);
    FX.shake($('#app'), 14); await wait(2400); S.sfx('win'); banner('討伐成功', cur.down); for (let i = 0; i < 6; i++) setTimeout(() => pt.burst(innerWidth * rnd(), innerHeight * 0.3 * rnd() + 80, 45, { kind: 'star', r: 4, v: 340, cols: ['#f2c94c', '#f0907a', '#93c9e0', '#a8d694'] }), i * 260); await wait(1700);
    const sy = STORY[cur.key];
    if (sy && !told(cur.key + 'win')) {
      S.music('title'); const miss = ['m1', 'm2'].filter(x => !told(cur.key + x)).flatMap(x => sy[x]); // 打太快沒看到的回憶，在這裡補上
      if (miss.length) await scene(miss, { key: cur.key, name: sy.name }); await scene(sy.win, { key: cur.key, name: sy.name, healed: true, word: sy.word }); ['m1', 'm2', 'win'].forEach(x => tell(cur.key + x));
      if (!told('end') && L.every(l => !STORY[l.key] || told(l.key + 'win'))) { await scene(STORY.epilogue.lines, { bg: STORY.epilogue.bg, name: STORY.epilogue.name }); tell('end'); }
    }
    return ending('討伐成功', '出席的每個人得到抽卡券一張（每課每天一次）。', u);
  }
  /* 書頁被吞光。先存檔再演，中途關掉頁面也不會少發券。 */
  async function defeat() {
    const b = bt(), dealt = b.max - b.hp, u = undo, sy = STORY[cur.key]; b.hp = b.max; B.ended = true; if (dealt) B.claw = { n: 3, dealt };
    payout(cur.id, B.day, present().map(s => s.no)); settle(cur.id, B, false); undo = null; store();
    S.music('off'); S.sfx('retreat'); boss.rage = 1; FX.shake($('#app'), 18); await banner('書頁被吞光了', '這一場輸了，書還沒有闔上。');
    if (sy && sy.fall && !told(cur.key + 'fall')) { await scene(sy.fall, { key: cur.key, name: sy.name }); tell(cur.key + 'fall'); }
    return ending('討伐失敗', (dealt ? `牠把 ${dealt} 點血補回來了。錯題再戰，每答對一題就搶回三分之一${dealt > b.max / 2 ? '（下次開戰至少有一半血）' : ''}。<br>` : '') + '牌都還在，出席的每個人得到抽卡券一張（每課每天一次）。', u);
  }
  async function lastCall() {
    S.sfx('bell'); const pay = bt().mode, can = R.canPay(bt());
    const v = await ask(`<div class="panel" style="--w:46em"><h2>預定題數打完了</h2><p class="lead">魔王還剩 ${bt().hp} 血。現在收兵，牠會帶傷逃走，下一堂接著打。</p><div class="row center">${undo ? '<button class="btn box small" data-v="u">按錯了，復原</button>' : ''}<button class="btn box" data-v="more" ${can ? '' : 'disabled'}>${pay ? can ? '再打三題（付 1 頁）' : '只剩一頁，不能再打' : '再打三題'}</button><button class="btn box main" data-v="end">收兵</button></div></div>`);
    if (v === 'u') return restore(undo);
    if (v === 'more') { B.plan = B.used + 3; if (pay) bt().pages--; store(); battleUI(); if (bt().vote) return vote(); return; }
    return retreat();
  }
  async function retreat() {
    S.music('off'); S.sfx('retreat'); boss.goneTo = 0.75; await banner('帶傷逃走', `剩 ${bt().hp} 血${bt().hp < bt().max / 2 ? '，下一堂會回復到大約一半' : ''}`); undo = null; B.ended = true;
    // 沒打贏，全班一樣有券：比手勢助攻也是參與
    if (B.used) { payout(cur.id, B.day, present().map(s => s.no)); settle(cur.id, B, false); } store();
    const sy = STORY[cur.key], bye = sy && save.story !== false && B.used ? `<span class="tag">${STORY.guide}：</span>${esc(sy.flee)}<br>` : '';
    return ending('這堂先到這裡', bye + (B.used ? '出席的每個人得到抽卡券一張（每課每天一次）。' : '還沒開始打，沒有抽卡券。'), null);
  }

  /* ---------- 牌組、抽卡、補答 ---------- */
  async function deck() {
    undo = null; // 抽過卡就不能靠復原重抽
    const s = await pickSeat('誰的牌組？', '有黃點的人有抽卡券或待補的題目', () => true, { dot: s => s.tickets || s.debts.length }); if (s) await seatDeck(s); B ? battleUI() : title();
  }
  async function seatDeck(s) {
    const due = s.debts.findIndex(d => !(d.at > Date.now())); // 答錯的要隔三分鐘，免得照抄剛公布的答案
    const order = { legend: 0, rare: 1, common: 2, start: 3 }, d = s.deck.slice().sort((a, b) => order[R.CARDS[a.id].rar] - order[R.CARDS[b.id].rar] || b.lv - a.lv);
    const v = await ask(`<div class="panel" style="--w:76em"><h2>${s.no} 號的牌組</h2><p class="lead">共 ${s.deck.length} 張。同一張牌在不同日子答對，就會升級。每累計答對三次，得一張抽卡券。</p><div class="row center"><button class="btn box main" data-v="draw" ${s.tickets ? '' : 'disabled'}>抽卡（${s.tickets} 張券）</button><button class="btn box" data-v="swap" ${!s.swaps && s.deck.length >= R.CFG.minDeck && R.usable(s).length ? '' : 'disabled'}>獻一張牌換抽（每堂一次）</button><button class="btn box" data-v="debt" ${due >= 0 ? '' : 'disabled'}>補答（${s.debts.length} 題）</button><button class="btn box" data-v="">返回</button></div><div class="hand mini scroll">${d.map(c => cardHTML(c, { tag: 'div', cls: c.state === 'ok' ? '' : 'off' })).join('')}</div></div>`, { esc: true });
    if (!v) return store();
    if (v === 'draw') { const c = R.gacha(s, rnd); store(); if (c) await reveal(c); }
    if (v === 'swap') { const u = await ask(`<div class="panel" style="--w:76em"><h2>獻出哪一張？</h2><p class="lead">這張牌會消失，換一次抽卡，抽到什麼不一定。</p><div class="hand mini scroll">${R.usable(s).map(c => cardHTML(c, { v: c.uid })).join('')}</div><div class="row center"><button class="btn box" data-v="">取消</button></div></div>`, { esc: true }); if (u) { const c = R.sacrifice(s, u, rnd); store(); if (c) await reveal(c); } }
    if (v === 'debt') { const t = s.debts[due].q, l = L.find(x => x.id === t.l); if (!l || !l.qs[t.q]) s.debts.splice(due, 1); else { const { right: ok } = await question(l, t.q, { who: `${s.no} 號補答`, sub: '答對就拿回那張牌' }); const pay = R.payDebt(s, due, ok); toast(pay ? '牌拿回來了' : '三分鐘後可以再答一次'); if (!pay) s.debts[due].at = Date.now() + 180000; } store(); }
    return seatDeck(s);
  }
  async function reveal(c) {
    const r = R.CARDS[c.id].rar, col = { common: '#ffffff18', rare: '#93c9e040', legend: '#f2c94c55' }[r]; let opened = false;
    await ask(`<div class="rays" style="--rcol:#ffffff0d"></div><div class="panel" style="display:grid;justify-items:center;gap:1.6em"><div class="flip" style="--cw:19em" data-v="open" role="button" tabindex="0"><div><div class="f"><div class="card"><div class="art" style="${cut(ART.back)}"></div></div></div><div class="b">${cardHTML(c, { tag: 'div' })}</div></div></div><button class="btn box main" data-v="ok" id="ok" style="visibility:hidden">收下</button><p class="label" id="tip">點牌翻開</p></div>`, {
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
    const last = Object.keys(k.battles).map(id => L.findIndex(l => l.id === id)).filter(i => i >= 0).pop(); if (k.homeL == null) k.homeL = last || 0;
    const l = L[k.homeL], code = LK.mission({ lesson: k.homeL, salt: k.salt, miss: (k.missed[l.id] || []).slice(-3), won: !!k.cleared[l.id] }), url = /^http/.test(location.protocol) ? GC.homeURL(location.href, code) : '';
    const v = await ask(`<div class="panel" style="--w:72em"><h2>回家任務</h2><div class="row center" style="margin:.4em 0">${L.map((x, i) => `<button class="btn box small ${i === k.homeL ? 'on' : ''}" data-v="l${i}">${x.key}〈${x.title}〉</button>`).join('')}</div>
      <div class="cols"><div class="hw"><p class="label">任務碼</p><div class="code">${code}</div><p>學生打開「回家練習」，輸入任務碼和座號。班上常錯的題會排在前面。</p>${url ? `<p class="label url">${esc(url)}</p>` : ''}<button class="btn box" data-v="share">新增到 Google Classroom</button></div>
      <div class="hw"><p class="label">收回報碼。整段貼上也可以，會自動找出碼</p><div class="field"><textarea id="hw" rows="4" placeholder="ABCD-EFGH"></textarea></div><div class="row" style="margin-top:.7em"><button class="btn box main" data-v="in">收下</button><button class="btn box" data-v="paper">沒有碼，點座號登記</button></div><p style="margin-top:.7em">${(k.lamps || []).length ? `<b class="tag">現在有 ${k.lamps.length} 盞燈</b>，下次開戰時，每一隊蓄力 +${R.lampSteps(k.lamps.length, k.size) * R.CFG.chargeStep * 100}%。` : '還沒有燈。收到回報後，下次開戰時全班一起蓄力。'}</p></div></div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">返回</button></div></div>`, { esc: true, on: v => {
      if (v === 'share') { if (!url) toast('要用網頁版才能派作業，學生打不開這台電腦裡的檔案'); else open(GC.shareURL({ url, title: `回家練習：〈${l.title}〉`, body: `打開連結，填自己的座號，答對十題。\n做完把 10 個字的回報碼貼在這份作業的「私人留言」。\n任務碼：${code}` }), '_blank', 'noopener'); return false; }
      if (v === 'in') homework.text = $('#hw').value; } });
    if (!v) return title();
    if (v[0] === 'l') k.homeL = +v.slice(1);
    if (v === 'in') {
      const now = LK.dayNo(), n = { ok: 0, dup: 0, bad: 0, old: 0 }, found = LK.find(homework.text);
      found.forEach(c => {
        const r = LK.readReport(c, k.salt), x = r && L[r.lesson], s = r && r.seat >= 1 && r.seat <= k.size && k.seats[r.seat - 1]; if (!x || !s) { n.bad++; return; }
        const day = LK.fullDay(r.day, now); if (now - day > 14) { n.old++; return; }
        const got = R.claimHome(k, s, day, r.lesson, window.Tower.ORDER[r.card - 1]); if (!got) { n.dup++; return; } n.ok++;
        const q = (k.stuck || (k.stuck = {}))[x.id] || (k.stuck[x.id] = []); r.stuck.forEach(i => { if (x.qs[i] && !q.includes(i) && q.length < 4) q.push(i); });
      });
      undo = null; toast(found.length ? [n.ok && `收下 ${n.ok} 份`, n.dup && `${n.dup} 份收過了`, n.old && `${n.old} 份超過兩週`, n.bad && `${n.bad} 份讀不出來，請學生核對，或確認是這一班的碼`].filter(Boolean).join('，') : '沒有找到回報碼'); if (n.ok) S.sfx('level');
    }
    if (v === 'paper') {
      const on = new Set(), ok = await ask(`<div class="panel"><h2>登記練習</h2><p class="lead">用紙本或在學校練習的人，得到的獎勵一樣。點座號，再按登記。</p><div class="seats">${seats().map(s => `<button class="seat box" data-v="${s.no}">${s.no}</button>`).join('')}</div><div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="ok">登記</button></div></div>`, { esc: true, on: (v, b) => { if (!v || v === 'ok') return; on.has(+v) ? on.delete(+v) : on.add(+v); b.classList.toggle('on', on.has(+v)); return false; } });
      if (ok && on.size) { let n = 0; on.forEach(no => { if (R.claimHome(k, k.seats[no - 1], LK.dayNo(), k.homeL)) n++; }); undo = null; toast(n === on.size ? `登記了 ${n} 人` : `登記了 ${n} 人，其他人今天登記過了`); }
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
          <div class="pledge box"><span>多給線索<br><span class="label">提高刪去一個錯誤選項的機會。每個人本來就有機會得到。</span></span><span class="row">${[0, 1, 2].map(n => `<button class="btn box small ${s.support === n ? 'on' : ''}" data-v="sup${n}">${['一般', '較多', '最多'][n]}</button>`).join('')}</span></div>
          <div class="pledge box"><span>抽卡券：${s.tickets} 張</span><span class="row"><button class="btn box small" data-v="t-" ${s.tickets ? '' : 'disabled'}>減一張</button><button class="btn box small" data-v="t+">給一張</button></span></div>
          <div class="pledge box"><span>下一擊蓄力：${s.gift ? '已補滿（所屬小隊下次上場生效）' : '一般'}</span><button class="btn box small" data-v="chg">${s.gift ? '取消' : '補滿'}</button></div>
          <div class="pledge box"><span>牌：封印 ${s.deck.filter(c => c.state === 'sealed').length} 張、待補 ${s.debts.length} 題</span><span class="row"><button class="btn box small" data-v="free">全部解除</button><button class="btn box small" data-v="give">指定給牌</button></span></div></div>
          <div class="row center" style="margin-top:1.2em"><button class="btn box main" data-v="">完成</button></div></div>`, { esc: true });
        if (!v) break;
        if (v === 'away') { s.absent = !s.absent; if (blank) { if (s.absent) s.out = true; else R.joinSeat(seats(), s, K().teams); } } if (v.startsWith('sup')) s.support = +v[3]; if (v === 't+') s.tickets++; if (v === 't-') s.tickets--; if (v === 'chg') s.gift = !s.gift;
        if (v === 'free') { s.deck.forEach(c => { c.state = 'ok'; }); s.debts = []; toast('牌全部可以用了'); }
        if (v === 'give') { const id = await ask(`<div class="panel" style="--w:76em"><h2>給 ${s.no} 號哪張牌？</h2><div class="hand mini scroll">${Object.keys(R.CARDS).map(k => cardHTML({ id: k, lv: 1 }, { v: k })).join('')}</div><div class="row center"><button class="btn box" data-v="">取消</button></div></div>`, { esc: true }); if (id) { s.deck.push(R.newCard(id)); toast('已放進牌組'); } }
        store();
      }
    }
    undo = null; store(); B ? battleUI() : title();
  }

  async function menu() {
    const v = await ask(`<div class="panel" style="--w:30em"><h2>選單</h2><div class="form" style="margin-top:1em">${[['deck', '牌組、抽卡、補答'], ['group', '分組'], ['seat', '座位設定'], ['wand', '體感手機'], ['how', '玩法說明'], ['opt', '設定'], ['end', '提早收兵'], ['home', '回標題（保留進度）']].map(x => `<button class="btn box" data-v="${x[0]}">${x[1]}</button>`).join('')}<button class="btn box main" data-v="">繼續打</button></div></div>`, { esc: true });
    if (v === 'deck') return deck(); if (v === 'seat') return seatAdmin(); if (v === 'group') return groups(); if (v === 'opt') return options(); if (v === 'wand') return AR.pair(); if (v === 'home') { store(); return title(); }
    if (v === 'end') { if (await sure('現在收兵？', '魔王帶傷逃走，下一堂接著打。', '收兵')) return retreat(); }
    if (v === 'how') await ask(`<div class="panel" style="--w:58em"><h2>玩法</h2><div class="form" style="font-size:1.2em;margin:1em 0"><p><b class="tag">小隊上場</b>　隊友各出一張牌，討論後由代表說答案。</p>${bt().mode ? '<p><b class="tag">書頁</b>　牠每三題吞一次書頁，吞光就輸。每一隊比對手勢都能護住書頁，護盾牌多擋一頁。吞之前，全班舉手選守、攻或破招。</p>' : ''}<p><b class="tag">助攻</b>　其他隊用手指比答案，答對了就替這一擊加傷害，自己隊也蓄力。</p><p><b class="tag">連闖</b>　先決定連對幾題再看題目。答錯仍有四成傷害。</p><p><b class="tag">跳過</b>　每隊每堂一次，護盾牌另計。跳過的題會再回來。</p><p><b class="tag">替身牌</b>　請另一隊代答，功勞兩隊一起算。</p>${bt().fin ? '<p><b class="tag">最後一擊</b>　牠剩兩成血時，答對的隊選一把武器，畫出圖形。越像打得越重。沒倒下，再答對一題就能再揮。</p>' : ''}<p><b class="tag">抽卡券</b>　每累計答對三次、助攻滿 ${R.CFG.assistTicket} 次、賭牌賭贏、打完一場。</p></div><div class="row center"><button class="btn box main" data-v="1">知道了</button></div></div>`, { esc: true });
  }

  /* ---------- 進入點 ---------- */
  const ACT = { hand: async () => { const H = hero(); if (H) return turn(H, false); const T = await pickTeam('哪一隊要上？', '還沒上過場的隊優先', () => true); if (T) return turn(T, true); }, open: async () => { await openAll(); title(); }, call, volley, task, menu, story: journal, home: homework, group: groups, undo: doUndo, class: () => classForm(), deck, seat: seatAdmin, opt: options };
  $('#screen').addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b || busy || b.disabled) return;
    S.init(); S.setVol('music', save.music); S.setVol('sfx', save.sfx); S.sfx('tap'); if (!B) S.music('title');
    const a = b.dataset.a; if (a === 'undo') return doUndo();
    busy = true; try { await (a === 'go' ? start(+b.dataset.i) : ACT[a]()); } catch (err) { console.error(err); shut(); toast('這一步出了問題，進度已保留，請再按一次'); if (B) battleUI(); } finally { busy = false; }
  });
  addEventListener('keydown', e => { if (e.key === 'Enter' && document.activeElement && document.activeElement.matches('.flip')) document.activeElement.click(); });
  title();
})();
