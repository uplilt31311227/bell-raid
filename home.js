/* 回家練習：快練十題、單人書塔、回報碼。規則在 tower.js，短碼在 link.js。 */
(function () {
  'use strict';
  const T = window.Tower, R = window.Rules, L = window.LESSONS, RAW = window.ART || {}, STORY = window.STORY, S = window.Sound, LK = window.Link, DY = window.Daily;
  const { I, N, X, tip, row, TOWER: TF } = window.Icons;
  const { $, ART, rnd, wait, esc, cut, boss, pt, toast, float, banner, ask, sure, digits, center, blow } = window.UI;
  const KEY = 'class-raid-home-v1', TW = STORY.tower, scene = (lines, o) => UI.scene(lines, { bg: TW.bg, name: TW.name, ...o });
  let H = null; try { H = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* 不能讀就當新的 */ }
  if (!H || !H.mem) H = { seat: 0, mission: null, l: 0, mem: {}, days: {}, best: {}, lost: {}, bring: {}, run: null, told: false, share: true, music: 0.4, sfx: 0.8 };
  H.daily = { ...DY.fresh(), ...H.daily };
  let warned = false;
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(H)); } catch (e) { if (!warned) toast('這個瀏覽器不能存檔，關掉後進度會不見'); warned = true; } };
  const day = () => LK.dayNo(), memOf = l => H.mem[l.id] || (H.mem[l.id] = {}), lit = () => (H.days[day()] || 0) >= T.CFG.goal, les = () => L[H.l] || L[0];
  const wonBy = l => !!(H.mission && L[H.mission.lesson] === l && H.mission.won), firsts = l => H.mission && L[H.mission.lesson] === l ? H.mission.miss : [];
  /* 今天的三件事：狀態在 daily.js。關掉以後照樣記，只是不顯示。 */
  const count = (k, l) => l.qs.filter((_, q) => DY.FITS[k](memOf(l)[q], day())).length;
  const ctx = () => ({ old: count('old', les()), fresh: count('fresh', les()) });
  const daily = () => { const D = DY.roll(H.daily, day(), ctx()); D.tasks[0].n = Math.min(T.CFG.goal, H.days[day()] || 0); return D; }, hit = (on, n) => { daily(); DY.hit(H.daily, on, n); };
  const gift = d => DY.giftOf(d, Object.keys(T.RELICS)), hue = () => $('#app').style.setProperty('--lamp', DY.HUES[H.daily.hue][1]);
  let recent = [], run = null, B = null, busy = false, sel = -1, foeL = null;

  /* ---------- 首頁 ---------- */
  function title() {
    run = B = null; S.music('title'); pt.setAmbient('dust'); $('#stage').classList.add('off'); $('#bg').style.cssText = cut(ART.s_book || ART.bg10) + ';opacity:.35';
    hue(); const n = H.days[day()] || 0, l = les(), k = T.known(memOf(l), l.qs.length);
    $('#screen').innerHTML = `<main class="h-main"><div><h1>回家練習</h1><p class="sub">${H.mission ? `${I('flag')}${L[H.mission.lesson].key}〈${L[H.mission.lesson].title}〉${H.seat ? `　${H.seat} 號` : ''}` : ''}</p></div>
      ${H.quiet ? `<div class="lamp box ${lit() ? 'lit' : ''}"><span class="fl"></span><div style="flex:1"><b>${lit() ? '今天的燈亮了' : `今天答對 ${n}／${T.CFG.goal}`}</b></div></div>` : todayHTML()}
      <div class="h-go"><button class="act box main" data-a="quick" ${tip('快練十題', '約五分鐘。先練錯過和不熟的')}>${I('ok')}<h3>快練十題</h3></button><button class="act box" data-a="tower" ${tip('爬書塔', H.run ? '接著上次的地方' : '約十到十五分鐘')}>${I('atk')}<h3>${H.run ? '繼續爬塔' : '爬書塔'}</h3>${H.best[l.key] ? `<span>${N('star', `第 ${H.best[l.key]} 重`)}</span>` : ''}</button><button class="act box" data-a="code" ${tip(H.mission ? '回報碼' : '任務碼', H.mission ? '交給老師，替全班點燈' : '老師會在課堂上公布')}>${I(H.mission ? 'lamp' : 'flag')}<h3>${H.mission ? '回報碼' : '輸入任務碼'}</h3></button></div>
      <div class="bars">${L.map((x, i) => { const g = T.known(memOf(x), x.qs.length); return `<button class="bar box ${i === H.l ? 'on' : ''}" data-l="${i}"><span>${x.key}〈${x.title}〉</span><em><i style="width:${100 * g / x.qs.length}%"></i></em><span class="label">${N('star', `${g}／${x.qs.length}`)}</span></button>`; }).join('')}<p class="label fr"><span ${tip('熟練', '在兩個不同的日子都答對', 1)}>${N('star', '兩天都答對')}</span>${(u => u ? `<span ${tip('還沒看過的題', '', 1)}>${N('eye', `還有 ${u} 題`)}</span>` : '')(l.qs.filter((_, q) => !memOf(l)[q]).length)}</p></div>
      <div class="row"><button class="btn box small" data-a="wrong">${I('no')}錯過的題</button>${H.mission ? '<button class="btn box small" data-a="join">' + I('flag') + '換任務碼</button>' : ''}<button class="btn box small" data-a="opt">${I('gear')}設定</button></div>
      <p class="label">進度只存在這台裝置。</p></main>`;
  }
  function todayHTML() {
    const D = daily(), l = lit(), more = D.notes < DY.NOTES.length, wk = D.hues < DY.HUES.length;
    const sub = D.done ? `${D.read < D.notes ? '阿籤留了一張便條。' : ''}明天書桌上換成${T.RELICS[gift(day() + 1)][1]}。` : `${D.need === 1 ? '隔了幾天，今天做一件就好' : '任選兩件就好'}${more ? '，阿籤會留一張便條' : ''}。`;
    return `<section class="today box"><div class="lamp ${l ? 'lit' : ''}"><span class="fl"></span><div><b>${D.done ? '今天的份做完了' : '今天的三件事'}</b><br><span class="label">${sub}</span></div></div>
      <div class="t-list">${D.tasks.map((t, i) => { const d = DY.TASKS[t.id], ok = DY.full(t); return `<button class="t-row ${ok ? 'ok' : ''}" data-t="${i}"><i aria-hidden="true">${ok ? '✓' : ''}</i><span>${ok && t.id === 'lamp' ? (H.mission ? '燈亮了，把回報碼交給老師' : '燈亮了，輸入任務碼就能帶回教室') : d.text}</span><em>${ok ? '完成' : `${t.n}／${d.goal}`}</em></button>`; }).join('')}</div>
      <div class="t-foot"><span class="label">${wk ? (D.days < DY.CFG.week ? `這週 ${D.days}／${DY.CFG.week} 天，得新燈色` : '這週的燈色拿到了') : ''}</span>${DY.canSwap(D, ctx()) ? '<button class="link" data-a="swap">換沒開始的</button>' : ''}${D.notes ? `<button class="link" data-a="notes">${D.read < D.notes ? '讀便條' : '便條與燈色'}</button>` : ''}</div></section>`;
  }
  const swap = () => { const d = H.daily.day; daily(); if (d === H.daily.day) DY.swap(H.daily, ctx()); store(); title(); };
  /* 點任務直接去做。要找沒看過、錯過的題時，換到題數最多的那一課。 */
  function goTask(i) {
    const t = H.daily.tasks[i], k = DY.TASKS[t.id].kind; if (t.id === 'lamp' && DY.full(t)) return code(); if (k === 'tower') return tower();
    if (DY.FITS[t.id] && !DY.full(t) && count(t.id, les()) < DY.TASKS[t.id].goal - t.n) { const l = L.slice().sort((a, b) => count(t.id, b) - count(t.id, a))[0]; if (l !== les()) { H.l = L.indexOf(l); store(); toast(`這些題在〈${l.title}〉`); } }
    return quick();
  }
  async function notes() {
    const D = H.daily, was = D.read; D.read = D.notes; store();
    const v = await ask(`<div class="panel" style="--w:38em"><h2>阿籤的便條</h2><div class="notes scroll">${DY.NOTES.slice(0, D.notes).map((x, i) => `<p class="${i >= was ? 'new' : ''}"><b>${i + 1}</b><span>${esc(x)}</span></p>`).reverse().join('')}</div>${D.hues > 1 ? `<div class="hues"><span class="label">燈色</span>${DY.HUES.slice(0, D.hues).map((h, i) => `<button class="hue ${i === D.hue ? 'on' : ''}" data-v="h${i}" style="--c:${h[1]}">${h[0]}</button>`).join('')}</div>` : ''}<div class="row center" style="margin-top:1.2em"><button class="btn box main" data-v="">返回</button></div></div>`, { esc: true, on: (v, b) => { if (!v) return; D.hue = +v.slice(1); store(); hue(); document.querySelectorAll('.hue').forEach(e => e.classList.toggle('on', e === b)); return false; } });
    title();
  }
  $('#screen').onclick = e => {
    S.init(); const b = e.target.closest('[data-l],[data-t],[data-a],[data-c],[data-n],[data-r]'); if (!b || b.disabled || busy) return; const d = b.dataset;
    if (d.l) { S.sfx('tap'); H.l = +d.l; store(); return title(); }
    if (d.t) { S.sfx('tap'); const day0 = H.daily.day; daily(); return day0 === H.daily.day ? goTask(+d.t) : title(); }
    if (d.n) return enter(+d.n);
    if (d.c) return tapCard(+d.c);
    if (d.r) { const r = T.RELICS[d.r]; return toast(r[1] + '：' + r[2]); }
    const f = { quick, tower, code, join: () => join(), opt, wrong, swap, notes, end: endTurn, deck: showDeck, home: title, quit }[d.a]; if (f) { S.sfx('tap'); f(); }
  };
  addEventListener('keydown', e => {
    if (!B || busy || e.repeat || $('#modal').classList.contains('show')) return;
    if (e.key >= '1' && e.key <= '8') tapCard(e.key - 1); else if (e.key === 'Enter' || e.key === 'e') { e.preventDefault(); endTurn(); }
  });

  async function join(given) {
    let m = null;
    const v = await ask(`<div class="panel" style="--w:34em"><h2>任務碼</h2><div class="form"><label class="field">任務碼<input id="mc" autocomplete="off" autocapitalize="characters" placeholder="ABCDE-FGHJK" maxlength="12" value="${esc(given || '')}"></label><label class="field">你的座號<input id="ms" type="number" inputmode="numeric" min="1" max="60" value="${H.seat || ''}"></label><p class="label">只要座號，不要輸入姓名。</p></div><div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="ok">開始任務</button></div></div>`, {
      esc: true, ready: (x, done) => { const p = onkeydown; onkeydown = e => { p(e); if (e.key === 'Enter') { e.preventDefault(); x.querySelector('[data-v=ok]').click(); } }; },
      on: v => { if (!v) return; const s = +$('#ms').value; m = LK.readMission($('#mc').value); if (!m || !L[m.lesson]) { toast('這個碼讀不出來，再核對一次'); return false; } if (!(s >= 1 && s <= 60 && s % 1 === 0)) { toast('請填座號，1 到 60'); return false; } H.seat = s; H.mission = m; H.l = m.lesson; }
    });
    if (v) store(); title();
  }

  /* 回報碼：今天答對滿十題才有。 */
  async function code() {
    if (!H.mission || !H.seat) return join();
    const l = L[H.mission.lesson], st = T.stuck(memOf(l)), card = H.bring[l.key];
    if (!lit()) { await ask(`<div class="panel" style="--w:34em"><h2>燈還沒亮</h2><p class="lead">今天答對 ${H.days[day()] || 0} 題，滿 ${T.CFG.goal} 題就有回報碼。</p><div class="row center"><button class="btn box main" data-v="1">知道了</button></div></div>`, { esc: true }); return title(); }
    const c = LK.report({ lesson: H.mission.lesson, seat: H.seat, day: day(), card: card ? T.ORDER.indexOf(card) + 1 : 0, stuck: H.share ? st : [], salt: H.mission.salt });
    const v = await ask(`<div class="panel" style="--w:40em;text-align:center"><h2>今天的回報碼</h2><div class="code" id="cc" style="user-select:text;-webkit-user-select:text">${c}</div><p class="lead">${H.seat} 號。抄下來或傳給老師。</p>
      <div class="form"><div class="pledge box"><span>帶回教室的牌</span><b>${card ? R.CARDS[card].name : '通過書塔就有'}</b></div>${st.length ? `<button class="pledge box" data-v="share"><span>把卡住的 ${st.length} 題帶到課堂，下次全班一起打<br><span class="label">課堂上不會說是誰卡住。</span></span><b>${H.share ? '帶去' : '不帶'}</b></button>` : ''}</div>
      <div class="row center" style="margin-top:1.2em"><button class="btn box" data-v="copy">複製</button><button class="btn box main" data-v="">完成</button></div></div>`, { esc: true, on: v => { if (v !== 'copy') return; const t = `${H.seat} 號 ${c}`; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('已複製'), () => toast('不能自動複製，請長按上面的碼')); return false; } });
    if (v === 'share') { H.share = !H.share; store(); return code(); }
    title();
  }

  async function opt() {
    const v = await ask(`<div class="panel" style="--w:34em"><h2>設定</h2><div class="form" style="margin-top:1em"><label class="field">配樂音量<input type="range" id="vm" min="0" max="1" step=".05" value="${H.music}"></label><label class="field">音效音量<input type="range" id="vs" min="0" max="1" step=".05" value="${H.sfx}"></label><button class="pledge box" data-v="quiet"><span>首頁顯示今天的三件事</span><b>${H.quiet ? '不顯示' : '顯示'}</b></button><div class="row"><button class="btn box small" data-v="intro">重看書塔的開頭</button><button class="btn box small" data-v="wipe">清除全部進度</button></div></div><div class="row center" style="margin-top:1.4em"><button class="btn box main" data-v="">完成</button></div></div>`, { esc: true, ready: () => { $('#vm').oninput = e => { H.music = +e.target.value; S.setVol('music', H.music); }; $('#vs').oninput = e => { H.sfx = +e.target.value; S.setVol('sfx', H.sfx); }; } });
    store();
    if (v === 'quiet') { H.quiet = !H.quiet; store(); return opt(); }
    if (v === 'intro') await scene(TW.intro, {});
    if (v === 'wipe' && await sure('清除全部進度？', '熟練度、書塔紀錄和任務碼都會清掉，不能復原。', '清除')) { localStorage.removeItem(KEY); return location.reload(); }
    title();
  }
  const answer = q => (q.q.startsWith('【找錯字】') ? '錯字是「' : '正解是「') + q.o[q.a] + '」';
  async function wrong() {
    const l = les(), m = memOf(l), a = Object.keys(m).filter(q => m[q].w && l.qs[q]).sort((x, y) => m[x].b - m[y].b || m[y].w - m[x].w);
    await ask(`<div class="panel"><h2>${l.key}〈${l.title}〉錯過的題</h2>${a.length ? `<div class="review" style="max-height:62vh">${a.map(i => `<div class="box"><b>${esc(l.qs[i].q)}</b>　<span class="good-t">${esc(answer(l.qs[i]))}</span>${m[i].b >= 2 ? '　<span class="tag">熟練了</span>' : ''}<br><span>${esc(l.qs[i].n)}</span></div>`).join('')}</div>` : '<p class="lead">這一課還沒有錯過的題。</p>'}<div class="row center" style="margin-top:1em"><button class="btn box main" data-v="">返回</button></div></div>`, { esc: true }); title();
  }

  /* ---------- 出題。不計時；答錯馬上看解說，這題過幾題會再來 ---------- */
  function quiz(l, qi, who, clue) {
    const q = l.qs[qi], ord = R.shuffle([0, 1, 2, 3], rnd), off = clue ? T.pick(ord.filter(x => x !== q.a), rnd) : -1; let done = false, right = false, t0 = 0; S.sfx('chalk');
    return ask(`<div class="panel q"><div class="head"><span class="fr">${who}</span><span>${clue ? `<span class="tag" ${tip('慧眼', '刪去一個錯的選項', 1)}>${N('eye')}</span>` : firsts(l).includes(qi) ? `<span class="tag" ${tip('班上常錯的題', '', 1)}>${N('all')}${N('no')}</span>` : ''}</span></div><div class="stem box">${esc(q.q)}</div><div class="opts">${ord.map((x, n) => `<button class="opt box ${x === off ? 'cut' : ''}" data-v="${x}" ${x === off ? 'disabled' : ''}><b>${n + 1}</b><span>${esc(q.o[x])}</span></button>`).join('')}</div><div id="after"></div></div>`, {
      ready: m => { digits(m, '.opt'); const p = onkeydown; onkeydown = e => { p(e); if (e.key === 'Enter' && done && !e.repeat && performance.now() - t0 > 350) { e.preventDefault(); const b = m.querySelector('[data-v=next]'); if (b) b.click(); } }; },
      on: v => {
        if (done) return v === 'next'; done = true; t0 = performance.now(); right = +v === q.a;
        document.querySelectorAll('.opt').forEach(e => { e.disabled = true; e.classList.remove('cut'); e.classList.add(+e.dataset.v === q.a ? 'good' : e.dataset.v === v ? 'bad' : 'fade'); }); S.sfx(right ? 'right' : 'wrong');
        if (right) { const g = document.querySelector('.opt.good').getBoundingClientRect(); pt.burst(g.left + g.width / 2, g.top + g.height / 2, 30, { cols: ['#a8d694', '#f7f7f2', '#f2c94c'], v: 260, kind: 'star', r: 3 }); }
        const m0 = memOf(l)[qi], old = DY.FITS.old(m0, day()), was = lit(); daily(); T.learn(memOf(l), qi, right, day()); recent.push(qi);
        if (!m0) hit('fresh'); if (right) { if (old) hit('old'); } else hit('miss');
        if (right) { hit('right'); H.days[day()] = (H.days[day()] || 0) + 1; Object.keys(H.days).slice(0, -30).forEach(d => { delete H.days[d]; }); } store();
        if (!was && lit()) { S.sfx('level'); toast('今天的燈亮了'); }
        $('#after').innerHTML = `<div class="note box"><span><strong class="good-t">${I(right ? 'ok' : 'no', right ? '' : 'bad-t')}</strong>${esc(q.n)}</span><button class="btn box main" data-v="next">繼續</button></div>`; $('#after').scrollIntoView({ block: 'nearest' });
        return false;
      }
    }).then(() => right);
  }
  const next = (l, skip) => T.nextQ(memOf(l), l.qs.length, { day: day(), first: firsts(l), recent, skip }, rnd);

  /* 快練：十題都答對過一次才結束，答錯的隔幾題再來。 */
  async function quick() {
    const l = les(), set = []; let ok = 0, one = 0, n = 0; while (set.length < Math.min(10, l.qs.length)) set.push(next(l, set)); daily(); DY.mix(H.daily, set, memOf(l), l.qs.length, firsts(l)); const all = set.length, line = set.map(q => ({ q, first: true })), k0 = T.known(memOf(l), l.qs.length);
    while (line.length) {
      const x = line.shift(), r = await quiz(l, x.q, `<b>快練</b>${N('ok', `${ok}／${all}`)}${x.first ? '' : `<span class="tag" ${tip('再試一次', '', 1)}>${N('undo')}</span>`}`); n++;
      if (r) { ok++; if (x.first) one++; } else line.splice(Math.min(3, line.length), 0, { q: x.q, first: false });
      if (n % 5 === 0 && line.length && !await ask(`<div class="panel" style="--w:30em"><h2>完成 ${ok}／${all}</h2><div class="row center" style="margin-top:1em"><button class="btn box" data-v="">先到這裡</button><button class="btn box main" data-v="1">繼續</button></div></div>`, { ready: m => { const p = onkeydown; onkeydown = e => { p(e); if (e.key === 'Enter' && !e.repeat) m.querySelector('.main').click(); }; } })) return title();
    }
    S.sfx('win'); for (let i = 0; i < 4; i++) setTimeout(() => pt.burst(innerWidth * rnd(), innerHeight * 0.3, 40, { kind: 'star', r: 4, v: 320, cols: ['#f2c94c', '#93c9e0', '#a8d694'] }), i * 200);
    const up = T.known(memOf(l), l.qs.length) - k0;
    const v = await ask(`<div class="panel" style="--w:40em"><h2>十題都答對了</h2><div class="stats" style="grid-template-columns:repeat(3,1fr)"><div><div class="num">${one}</div>第一次就對</div><div><div class="num">${all - one}</div>再試後答對</div><div><div class="num">${up > 0 ? '+' + up : 0}</div>新的熟練題</div></div>${H.daily.done && !H.quiet ? '<p class="lead">今天的份做完了，可以休息了。</p>' : ''}<div class="row center"><button class="btn box" data-v="">回首頁</button><button class="btn box main" data-v="${lit() && H.mission ? 'code' : 'more'}">${lit() && H.mission ? '看回報碼' : '再練十題'}</button></div></div>`, { esc: true });
    v === 'code' ? code() : v ? quick() : title();
  }

  /* ---------- 書塔 ---------- */
  const NODE = { fight: ['atk', '戰鬥'], elite: ['skull', '強敵，打贏得到書桌小物'], rest: ['fire', '休息或加強一張牌'], event: ['q', '奇遇，不一定遇到什麼'], boss: ['star', '魔王'] };
  const save = () => { H.run = JSON.stringify(run); store(); };
  async function tower() {
    if (H.run) { run = JSON.parse(H.run); foeL = L.find(l => l.key === run.lesson); if (foeL) { H.l = L.indexOf(foeL); return map(); } H.run = null; }
    if (!H.told) { await scene(TW.intro, {}); H.told = true; store(); }
    const l = les(), best = H.best[l.key] || 0, lost = Math.min(T.CFG.comebackMax, H.lost[l.key] || 0), top = Math.min(T.CFG.maxLv, best);
    let lv = top; const v = await ask(`<div class="panel" style="--w:42em"><h2>${l.key}〈${l.title}〉的書塔</h2><p class="lead fr"><span ${tip('八層', `頂樓是${l.boss}`, 1)}>${N('up', 8)}</span><span ${tip('墨', '每回合先答一題，答對 3 點墨，答錯 2 點', 1)}>${N('ok', '3 墨')}${N('no', '2 墨')}</span></p>${best ? `<div class="row center" style="margin-bottom:1em">${Array.from({ length: top + 1 }, (_, i) => `<button class="btn box small ${i === lv ? 'on' : ''}" data-v="lv${i}">第 ${i + 1} 重</button>`).join('')}</div>` : ''}
      <p class="lead"><b class="relic">${T.RELICS[gift(day())][0]}</b> ${T.RELICS[gift(day())][1]}：${T.RELICS[gift(day())][2]}</p>${lost || wonBy(l) ? `<p class="lead fr">${lost ? `<span ${tip('阿籤幫你多帶了生命', '直到通過為止', 1)}>${N('up')}${N('heart', '+' + lost * T.CFG.comeback)}</span>` : ''}${wonBy(l) ? `<span ${tip('全班的聲音', '班上打贏過它，全班的聲音跟著你', 1)}>${N('all')}${N('heart', '+' + T.CFG.blessing)}</span>` : ''}</p>` : ''}<div class="row center"><button class="btn box" data-v="">返回</button><button class="btn box main" data-v="go">出發</button></div></div>`, { esc: true, on: (v, b) => { if (!v.startsWith('lv')) return; lv = +v.slice(2); document.querySelectorAll('[data-v^=lv]').forEach(e => e.classList.toggle('on', e === b)); return false; } });
    if (!v) return title();
    run = T.newRun(l.key, lv, { lost, won: wonBy(l) }, rnd); T.addRelic(run, gift(day())); foeL = l; save(); map();
  }
  const relicHTML = () => `<div class="relics">${run.relics.map(k => `<button class="relic" data-r="${k}" ${tip(T.RELICS[k][1], T.RELICS[k][2], 1)}>${T.RELICS[k][0]}</button>`).join('')}</div>`;
  const hpHTML = (h, m) => `<div class="hpbar box" style="--h:${h / m}"><span><i class="lag"></i><i class="now"></i></span><b>${h}／${m}</b></div>`;
  function map() {
    B = null; S.music('title'); pt.setAmbient(foeL.ambient); $('#stage').classList.add('off'); $('#bg').style.cssText = cut(ART['bg' + foeL.key]) + ';opacity:.4';
    const open = T.choices(run), X = (f, c) => f === 7 ? 50 : 18 + 32 * c, Y = f => f === 7 ? 6 : 94 - f * 12.6, path = run.path || [];
    let lines = ''; run.map.forEach((row, f) => row.forEach((n, c) => n.to.forEach(t => { lines += `<line x1="${X(f, c)}%" y1="${Y(f)}%" x2="${X(f + 1, t)}%" y2="${Y(f + 1)}%" class="${path[f] === c && path[f + 1] === t ? 'past' : ''}"/>`; })));
    $('#screen').innerHTML = `<main class="h-main"><div class="f-top"><div><h2>第 ${run.lv + 1} 重　${N('up', `${run.floor + 1}／8`)}</h2></div>${relicHTML()}</div><div class="f-me">${hpHTML(run.hp, run.max)}<button class="btn box small" data-a="deck" ${tip('牌組', '', 1)}>${N('card', run.deck.length)}</button><button class="btn box small" data-a="home" ${tip('先離開', '進度會留著', 1)}>${I('home')}</button></div>
      <div class="map"><svg aria-hidden="true">${lines}</svg>${run.map.map((row, f) => row.map((n, c) => `<button class="node ${n.type} ${path[f] === c ? 'past' : ''} ${f === run.floor + 1 && open.includes(c) ? 'open' : ''}" style="left:${X(f, c)}%;top:${Y(f)}%" ${f === run.floor + 1 && open.includes(c) ? `data-n="${c}"` : 'disabled'} ${tip(NODE[n.type][1], `第 ${f + 1} 層`, 1)}>${I(NODE[n.type][0])}</button>`).join('')).join('')}</div>
      <div class="row center"><button class="btn box small" data-a="quit">放棄這一趟</button></div></main>`;
    const o = $('.node.open'); if (o) o.scrollIntoView({ block: 'center' });
  }
  async function quit() { if (!await sure('放棄這一趟？', '答過的題和熟練度都會留著。', '放棄')) return; H.run = null; store(); title(); }
  /* 存檔停在進格子之前，中途關掉就從這一格重來 */
  async function enter(c) {
    busy = true; S.sfx('land'); run.floor++; run.col = c; (run.path = run.path || []).push(c); const n = run.map[run.floor][c];
    if (n.type !== 'rest' && n.type !== 'event') return fight(n);
    try { if (n.type === 'rest') await rest(); else await event(); } finally { busy = false; }
    hit('up'); save(); map();
  }
  const cardOf = (c, v, p) => { const d = R.CARDS[c.id], t = T.CARDS[c.id]; return `<button class="card ${d.rar}" ${v} ${tip(d.name, T.text(c))}><span class="cost">${t.cost}</span><span class="lv" style="left:auto;right:.5em">${c.up ? I('up') : ''}</span><div class="art" style="${cut(ART[c.id])}"></div><h4>${d.name}</h4><p class="ef">${p == null ? TF[c.id](T.num(c)) : p}</p></button>`; };
  const showDeck = () => ask(`<div class="panel" style="--w:70em"><h2>這一趟的牌組</h2><div class="hand pick3 scroll">${run.deck.map(c => cardOf(c, 'disabled')).join('')}</div><div class="row center"><button class="btn box main" data-v="">返回</button></div></div>`, { esc: true });
  const pickDeck = (t, sub, list) => ask(`<div class="panel" style="--w:70em"><h2>${t}</h2><p class="lead">${sub}</p><div class="hand pick3 scroll">${list.map(c => cardOf(c, `data-v="${run.deck.indexOf(c)}"`)).join('')}</div><div class="row center"><button class="btn box" data-v="">不要了</button></div></div>`, { esc: true });
  async function smith() { const i = await pickDeck('加強哪一張？', N('card') + N('up'), run.deck.filter(c => !c.up)); if (i === '') return false; run.deck[i].up = 1; S.sfx('level'); toast(`${R.CARDS[run.deck[i].id].name}${N('up')}${TF[run.deck[i].id](T.num(run.deck[i]))}`, 1); return true; }
  async function rest() {
    for (;;) {
      const n = Math.round(run.max * T.CFG.rest), v = await ask(`<div class="panel" style="--w:46em"><h2>樓梯間的燈</h2><p class="lead">${N('heart', `${run.hp}／${run.max}`)}</p><div class="cols pick"><button class="bet box" data-v="h">${I('fire')}<h3>休息</h3><p class="ef">${N('heart', '+' + n)}</p></button><button class="bet box" data-v="u" ${tip('磨墨', '加強一張牌')}>${I('ink')}<h3>磨墨</h3><p class="ef">${N('card')}${N('up')}</p></button></div></div>`, { ready: m => digits(m, '.bet') });
      if (v === 'h') { S.sfx('heal'); return toast(N('heart', '+' + T.heal(run, n)), 1); } if (await smith()) return;
    }
  }
  async function event() {
    const k = T.pick(['page', 'box', 'wall'], rnd);
    if (k === 'page') {
      await ask(`<div class="panel" style="--w:42em"><h2>缺了字的書頁</h2><p class="lead fr" ${tip('補上答案', '答對就得到一張好牌，答錯沒有損失', 1)}>${N('ok')}${N('card', '+1')}</p><div class="row center"><button class="btn box main" data-v="1">看題目</button></div></div>`);
      if (await quiz(foeL, next(foeL), '<b>缺了字的書頁</b>')) return reward('選一張牌', T.rewards(rnd, 3, true)); return toast('書頁飄走了，解說留給你');
    }
    if (k === 'box') {
      const p = T.relicPool(run), cost = 6, v = await ask(`<div class="panel" style="--w:46em"><h2>卡住的抽屜</h2><div class="cols pick"><button class="bet box" data-v="1" ${p.length && run.hp > cost ? '' : 'disabled'}><h3>用力拉開</h3><p class="ef" ${tip('用力拉開', '失去生命，得到一件書桌小物')}>${N('heart', '−' + cost)}${N('star', '小物')}</p></button><button class="bet box" data-v="0"><h3>不拉</h3><p class="ef">${N('heart', '+5')}</p></button></div></div>`, { ready: m => digits(m, '.bet') });
      if (v === '1') { run.hp -= cost; S.sfx('hit', 0.5); return giveRelic(T.pick(p, rnd)); } S.sfx('heal'); return toast(N('heart', '+' + T.heal(run, 5)), 1);
    }
    const v = await ask(`<div class="panel" style="--w:46em"><h2>寫滿筆記的牆</h2><div class="cols pick"><button class="bet box" data-v="rm" ${tip('擦掉', '從牌組移除一張牌，好牌更常抽到')}><h3>擦掉</h3><p class="ef">${N('card', '−1')}</p></button><button class="bet box" data-v="up" ${tip('補上一筆', '加強一張牌')}><h3>補上一筆</h3><p class="ef">${N('card')}${N('up')}</p></button></div></div>`, { ready: m => digits(m, '.bet') });
    if (v === 'up') return smith(); const i = await pickDeck('移除哪一張？', N('card', '−1'), run.deck); if (i !== '') { toast(`${R.CARDS[run.deck[i].id].name}${N('no')}`, 1); run.deck.splice(i, 1); }
  }
  async function giveRelic(k) { T.addRelic(run, k); const r = T.RELICS[k]; S.sfx('reveal', 'rare'); await ask(`<div class="panel" style="--w:34em;text-align:center"><h2>得到「${r[1]}」</h2><div class="roll" style="font-size:7em;color:var(--yellow)">${r[0]}</div><p class="lead">${r[2]}</p><div class="row center"><button class="btn box main" data-v="1">收下</button></div></div>`); }
  async function reward(t, cs) { const v = await ask(`<div class="panel"><h2>${t}</h2><div class="hand pick3">${cs.map((c, i) => cardOf(c, `data-v="${i}"`)).join('')}</div><div class="row center"><button class="btn box" data-v="no" ${tip('跳過', '牌少比較容易抽到好牌')}>${I('skip')}跳過</button></div></div>`, { ready: m => { S.sfx('card'); digits(m, '.card'); } }); if (v !== 'no') run.deck.push(cs[v]); }

  /* ---------- 戰鬥 ---------- */
  const TINT = { ink: '#93c9e0', worm: '#c9d39a', paper: '#e8dcc0', lock: '#f0b07a' };
  async function fight(n) {
    busy = true; const id = n.foe || foeL.key, big = !n.foe; B = T.newFight(run, id, rnd); sel = -1;
    S.music('battle', big ? 0.6 : 0.15); const img = big ? RAW['b' + id] : RAW['e_' + id] || RAW['b' + foeL.key]; B.tint = TINT[id] || foeL.tint;
    boss.load(img, B.tint, true); $('#screen').innerHTML = ''; ui(); $('#stage').classList.remove('off'); S.sfx('roar'); await banner(T.FOES[id].name, big ? foeL.epithet : n.type === 'elite' ? N('star', '小物') : '', !big);
    return turn();
  }
  const say = m => [m.a ? `攻擊 ${m.a}${m.x > 1 ? `，連續 ${m.x} 次` : ''}` : '', m.d ? `長出 ${m.d} 點護甲` : '', m.s ? `變強，之後攻擊 +${m.s}` : '', m.h ? `回復 ${m.h}` : '', m.w ? '讓你下回合少抽一張' : ''].filter(Boolean).join('；');
  const plan = m => [m.a && N('atk', m.a + (m.x > 1 ? '×' + m.x : '')), m.d && N('shield', m.d), m.s && N('up', '+' + m.s), m.h && N('heart', '+' + m.h), m.w && N('draw', '−1')].filter(Boolean).join('');
  function ui() {
    const m = T.intent(run, B), f = T.FOES[B.foe];
    if (!$('#foe')) $('#screen').innerHTML = `<main class="f"><div class="f-top"><span class="label">第 ${run.lv + 1} 重　${N('up', `${run.floor + 1}／8`)}</span>${relicHTML()}<button class="btn box small" data-a="deck" ${tip('牌組', '', 1)}>${N('card', run.deck.length)}</button></div>
      <div class="f-foe"><h2>${f.name}</h2><div id="foe">${hpHTML(B.hp, B.max)}</div><div class="intent box" id="it"></div></div>
      <div class="f-low"><div class="f-tip" id="tip"></div><div class="f-me"><div id="me">${hpHTML(run.hp, run.max)}</div><span id="bk"></span><span class="ink" id="ink"></span></div><div class="f-hand" id="hand"></div><div class="row center"><button class="btn box main" data-a="end" id="end">結束回合</button></div></div></main>`;
    const bar = (e, h, x) => { e.querySelector('.hpbar').style.setProperty('--h', h / x); e.querySelector('b').textContent = h + '／' + x; };
    bar($('#foe'), B.hp, B.max); bar($('#me'), run.hp, run.max);
    $('#it').innerHTML = `<span class="fr plan" ${tip('接下來', say(m), 1)}>${plan(m)}</span>${B.eb ? `<span class="buff" ${tip('護甲', `先擋下 ${B.eb} 點傷害`, 1)}>${I('shield')}<b>${B.eb}</b></span>` : ''}`;
    $('#bk').innerHTML = `${B.block ? `<span ${tip('擋', `這回合擋下 ${B.block} 點傷害`, 1)}>${N('shield', B.block)}</span>` : ''}${B.streak > 1 ? `<span ${tip('連續答對', '', 1)}>${N('ok', B.streak)}</span>` : ''}`;
    $('#ink').innerHTML = Array.from({ length: Math.max(3, B.ink) }, (_, i) => `<i class="${i < B.ink ? 'on' : ''}"></i>`).join(''); $('#ink').setAttribute('aria-label', `墨 ${B.ink} 點`);
    const h = $('#hand'); h.style.setProperty('--n', Math.max(5, B.hand.length)); h.classList.toggle('many', B.hand.length > 5);
    h.innerHTML = B.hand.map((c, i) => { const p = T.power(B, c); return cardOf(c, `data-c="${i}"`, p ? N('atk', p) : { guard: N('shield', T.num(c)), proxy: N('skull', `−${T.num(c)}%`), insight: N('draw', T.num(c)), cheer: N('up', '+' + T.num(c)) }[c.id]); }).join('');
    [...h.children].forEach((e, i) => { e.classList.toggle('no', T.CARDS[B.hand[i].id].cost > B.ink); e.classList.toggle('sel', i === sel); if (B.dealt) e.style.animation = 'none'; else e.style.animationDelay = i * 0.05 + 's'; }); if (B.hand.length) B.dealt = true;
    $('#tip').innerHTML = B.hand[sel] ? `<span><b class="tag">${R.CARDS[B.hand[sel].id].name}</b>　${T.text(B.hand[sel])}</span>` : B.turn ? `<span class="label">${run.floor || B.n || !B.hand.some(c => T.CARDS[c.id].cost <= B.ink) ? '' : '點兩下打出'}</span>` : '';
    boss.shell = B.eb ? 1 : 0; boss.rage = B.hp / B.max < 0.35 ? 1 : 0; $('#end').disabled = busy;
  }
  async function turn() {
    busy = true; const clue = B.clue, l = foeL; ui(); const right = await quiz(l, next(l), `<b>第 ${B.turn + 1} 回合</b>${N('ok', '3 墨')}${N('no', '2 墨')}`, clue); B.dealt = false;
    const d = T.answer(run, B, right, rnd); S.sfx('card'); sel = -1; if (d) { ui(); await blow(d, 0.4, '#f0907a', B.tint); await wait(250); } busy = false; ui(); if (B.over) return won();
  }
  async function tapCard(i) {
    const c = B && B.hand[i]; if (!c || busy) return;
    if (sel !== i) { sel = i; S.sfx('tap'); return ui(); }
    if (T.CARDS[c.id].cost > B.ink) return toast('墨不夠');
    busy = true; sel = -1; const o = T.play(run, B, i, rnd); ui();
    if (o.block) { S.sfx('guard'); const r = $('#me').getBoundingClientRect(); pt.ring(r.left + r.width / 2, r.top, 120, '#93c9e0'); }
    if (!o.dmg && !o.block) S.sfx(c.id === 'cheer' ? 'charge' : 'card');
    if (o.dmg || T.CARDS[c.id].type === 'atk') { await blow(o.dmg || '擋住', Math.min(1.8, o.dmg / 14), R.CARDS[c.id].rar === 'legend' ? '#f2c94c' : null, B.tint); ui(); await wait(180); }
    if (o.extra) { await blow(o.extra, 0.3, '#f2c94c', B.tint); ui(); await wait(150); }
    if (B.n === 3) { hit('three'); store(); }
    busy = false; ui(); if (B.over) return won();
  }
  async function endTurn() {
    if (!B || busy || !B.turn) return; busy = true; sel = -1; const o = T.endTurn(run, B); if (o.blocked) { hit('block', o.blocked); store(); } ui();
    if (o.m.a) { S.sfx('roar'); FX.shake($('#app'), o.dmg ? 12 : 5); const r = $('#me').getBoundingClientRect(); float(o.dmg ? '−' + o.dmg : '擋下了', 'dmg', r.left + r.width / 2, r.top - 40); if (o.dmg) { S.sfx('hit', 0.6); pt.burst(r.left + r.width / 2, r.top, 40, { v: 260, cols: ['#f0907a', '#f7f7f2'] }); } else S.sfx('guard'); }
    else S.sfx(o.m.d ? 'shell' : 'charge');
    if (o.heal) { const [x, y] = center(); float('+' + o.heal, 'dmg heal', x, y); S.sfx('heal'); }
    await wait(850); if (B.over === 'lose') return lost(); return turn();
  }
  async function won() {
    busy = true; hit('win'); hit('up'); store(); const n = run.map[run.floor][run.col]; boss.goneTo = 1; const [x, y] = center(); for (let i = 0; i < 3; i++) setTimeout(() => pt.burst(x, y, 60, { v: 300, g: -60, life: 1.4, cols: ['#f7f7f2', B.tint] }), i * 160); S.sfx('win'); await wait(1200);
    if (n.type === 'boss') return top();
    if (T.has(run, 'stamp')) toast('舊郵票' + N('heart', '+' + T.heal(run, 4)), 1);
    if (n.type === 'elite') { const p = T.relicPool(run); if (p.length) await giveRelic(T.pick(p, rnd)); }
    await reward('選一張牌', T.rewards(rnd, 3)); busy = false; save(); map();
  }
  const summary = () => `<div class="stats" style="grid-template-columns:repeat(3,1fr)"><div><div class="num">${run.floor + 1}</div>到第幾層</div><div><div class="num">${run.right}／${run.asked}</div>答對</div><div><div class="num">${T.known(memOf(foeL), foeL.qs.length)}</div>這課熟練題</div></div>`;
  async function top() {
    const k = foeL.key, lv = run.lv + 1, up = lv > (H.best[k] || 0), take = H.bring[k] ? [] : T.takeHome(run); if (up) H.best[k] = lv; H.lost[k] = 0; H.run = null; store();
    await scene(TW.win, { bg: 'bg' + k, key: k, healed: true });
    if (take.length) { const v = await ask(`<div class="panel" style="--w:70em"><h2>帶一張牌回教室</h2><div class="hand pick3 scroll">${take.map(id => `<button class="card ${R.CARDS[id].rar}" data-v="${id}" ${tip(R.CARDS[id].name, '課堂上：' + R.CARDS[id].text)}><div class="art" style="${cut(ART[id])}"></div><h4>${R.CARDS[id].name}</h4><p class="ef">${window.Icons.CLASS[id](true)}</p></button>`).join('')}</div></div>`); H.bring[k] = v; store(); }
    await ask(`<div class="panel" style="--w:42em"><h2>通過第 ${lv} 重</h2>${summary()}<p class="lead">${up && lv <= T.CFG.maxLv ? `第 ${lv + 1} 重開了，敵人會強一點。` : '紀錄都留著。'}${H.bring[k] ? `帶回教室的牌：${R.CARDS[H.bring[k]].name}。` : ''}</p><div class="row center"><button class="btn box main" data-v="1">回首頁</button></div></div>`); busy = false; title();
  }
  async function lost() {
    const k = foeL.key; H.lost[k] = (H.lost[k] || 0) + 1; H.run = null; store(); S.music('off'); S.sfx('retreat'); await wait(500); await scene(TW.lose, {});
    await ask(`<div class="panel" style="--w:42em"><h2>這一趟到這裡</h2>${summary()}<p class="lead">下次出發，生命多 ${Math.min(T.CFG.comebackMax, H.lost[k]) * T.CFG.comeback} 點，直到通過為止。</p><div class="row center"><button class="btn box main" data-v="1">回首頁</button></div></div>`); busy = false; title();
  }
  S.setVol('music', H.music); S.setVol('sfx', H.sfx); title();
  /* 從作業連結（?m=任務碼）進來：碼已填好，只要填座號。同一個任務不再問。 */
  const given = new URLSearchParams(location.search).get('m');
  if (given) {
    const m = LK.readMission(given); if (!m || !L[m.lesson]) toast('連結裡的任務碼讀不出來，請輸入老師公布的碼');
    else if (!H.seat || !H.mission || LK.mission(H.mission) !== LK.mission(m)) join(LK.mission(m));
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* 直接開檔案時不能改網址 */ }
  }
  addEventListener('pointerdown', () => { S.init(); S.setVol('music', H.music); S.setVol('sfx', H.sfx); }, { once: true });
})();
