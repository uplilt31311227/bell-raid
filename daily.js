/* 今天的三件事：每日任務、便條、燈色。只算狀態，不碰畫面；瀏覽器與 node 共用。
   原則：任選兩件就算完成；沒做不扣東西、不算連續天數；便條會等人，不會過期；不跳視窗、不倒數。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Daily = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CFG = { need: 2, away: 5, week: 3 }; // 做完幾件、隔幾天沒來就只要一件、一週幾天得一種燈色
  /* kind：lamp 每天都有；study 和 tower 每天各挑一件。on：哪一種事件會加進度。ok：今天做不做得到。 */
  const TASKS = {
    lamp:  { kind: 'lamp', goal: 10, text: '答對 10 題，點亮今天的燈', on: 'right' },
    old:   { kind: 'study', goal: 2, text: '答對 2 題以前錯過的題', on: 'old', ok: c => c.old >= 3 },
    fresh: { kind: 'study', goal: 3, text: '試 3 題沒看過的題，答錯也算', on: 'fresh', ok: c => c.fresh >= 6 },
    row:   { kind: 'study', goal: 3, text: '連續答對 3 題', on: 'row' },
    win:   { kind: 'tower', goal: 1, text: '在書塔打贏一場', on: 'win' },
    up:    { kind: 'tower', goal: 2, text: '在書塔往上走 2 層', on: 'up' },
    three: { kind: 'tower', goal: 1, text: '在書塔一回合用 3 張牌', on: 'three' },
    block: { kind: 'tower', goal: 12, text: '在書塔擋下 12 點傷害', on: 'block' }
  };
  const HUES = [['燭黃', '#f2c94c'], ['月白', '#e6ebf0'], ['柚青', '#b9d98a'], ['茶紅', '#e8a07a'], ['晴藍', '#8fcbe6'], ['藤紫', '#c9b3e6']];
  /* 阿籤的便條。只能往後加。 */
  const NOTES = [
    '我住在書裡，很少出門。今天你開了燈，我才知道窗戶在左邊。',
    '書架第三排有一把尺，量過這裡所有的書。它說最厚的是字典，最常被翻的不是。',
    '有人把橡皮擦忘在桌上。它只剩一半，還一直說自己以前很大。',
    '圖書室的鐘慢了七分鐘，沒有人修。所以這裡的晚上，比外面長一點。',
    '我在書底找到一張借書卡。最後一行有日期，名字被水滴糊掉了。',
    '借書卡上，同一個人把同一本書借了五次。每次都準時還。',
    '我問尺，誰會把一本書借五次？尺說，不是沒讀完，就是讀完了。',
    '今天下雨，窗邊的書全部擠到裡面來。字典說它怕潮，一個人佔了兩格。',
    '有一本食譜被插在詩集中間。詩集說，它晚上都會聞到湯的味道。',
    '借書卡背面有鉛筆字，很淡。我只認得出三個字：星期四。',
    '星期四到了，沒有人來。橡皮擦說，也許是放假。',
    '我把借書卡立在桌上。有人來找，一眼就能看到。',
    '新來的書不敢說話。字典叫它自我介紹，它說它還沒被翻開過。',
    '橡皮擦今天擦掉一個錯字，又變小了一點。它很得意。',
    '鐘停了。尺量了量影子，說現在大概九點。我們決定相信它。',
    '有人來過。借書卡不見了，桌上多了一枝削好的鉛筆。',
    '鉛筆說，它的主人現在借別的書了。可是每次經過這一排，還是會走慢一點。',
    '便條紙用完了，這是最後一張。燈先別關，我想再看一會兒書。'
  ];
  const fresh = () => ({ day: 0, tasks: [], swap: 0, need: CFG.need, done: false, last: 0, paid: 0, row: 0, notes: 0, read: 0, week: 0, days: 0, hues: 1, hue: 0 });
  const mixed = n => { n = Math.imul(n ^ (n >>> 15), 2246822507); return (n ^ (n >>> 13)) >>> 0; };
  const weekOf = day => Math.floor((day + 3) / 7); // 星期一換週
  const full = t => t.n >= TASKS[t.id].goal;
  function pickTask(kind, day, skip, ctx) {
    const a = Object.keys(TASKS).filter(k => TASKS[k].kind === kind && k !== skip && (!TASKS[k].ok || TASKS[k].ok(ctx)));
    return a.length ? a[mixed(day * 7 + (kind === 'tower' ? 3 : 1)) % a.length] : skip;
  }
  const make = id => ({ id, n: 0 });
  /* 換日就換任務。昨天沒做完的直接收掉，不留紀錄。 */
  function roll(D, day, ctx) {
    const w = weekOf(day); if (D.week !== w) { D.week = w; D.days = 0; }
    if (D.day === day) return D;
    D.need = D.last && day - D.last >= CFG.away ? 1 : CFG.need;
    const was = kind => (D.tasks.find(t => TASKS[t.id].kind === kind) || {}).id;
    D.tasks = ['lamp', pickTask('study', day, was('study'), ctx), pickTask('tower', day, was('tower'), ctx)].map(make);
    D.day = day; D.swap = 0; D.row = 0; D.done = D.paid === day;
    return D;
  }
  /* 只換還沒開始的，而且真的有別件可換。 */
  const other = (D, t, ctx) => t.id === 'lamp' || t.n ? t.id : pickTask(TASKS[t.id].kind, D.day, t.id, ctx);
  const canSwap = (D, ctx) => !D.swap && !D.done && D.tasks.some(t => other(D, t, ctx) !== t.id);
  function swap(D, ctx) {
    if (!canSwap(D, ctx)) return false; D.swap = 1;
    D.tasks = D.tasks.map(t => { const id = other(D, t, ctx); return id === t.id ? t : make(id); });
    return true;
  }
  /* 記一件事。剛好做完今天的份時回傳 { note, hue }，其他時候回傳 null。 */
  function hit(D, on, n) {
    D.last = D.day; if (on === 'miss') D.row = 0;
    if (on === 'right') D.row++;
    D.tasks.forEach(t => {
      const d = TASKS[t.id]; if (full(t)) return;
      if (d.on === 'row') t.n = Math.min(d.goal, D.row); else if (d.on === on) t.n = Math.min(d.goal, t.n + (n == null ? 1 : n));
    });
    if (D.done || D.tasks.filter(full).length < D.need) return null;
    D.done = true; D.paid = D.day; D.days++; const out = { note: D.notes < NOTES.length, hue: D.days === CFG.week && D.hues < HUES.length };
    if (out.note) D.notes++; if (out.hue) D.hues++;
    return out;
  }
  /* 哪些題算「以前錯過」「沒看過」。m 是這題的熟練紀錄，要在記錄這次作答之前判斷。 */
  const FITS = { old: (m, day) => !!(m && m.w && m.b < 2 && m.d < day), fresh: m => !m };
  /* 快練選好題後，補進今天任務缺的題，從最後面換起，班上常錯的題（keep）不動。 */
  function mix(D, set, mem, total, keep) {
    const t = D.tasks.find(x => FITS[x.id] && !full(x)); if (!t) return set;
    const f = q => FITS[t.id](mem[q], D.day), pool = Array.from({ length: total }, (_, q) => q).filter(q => f(q) && !set.includes(q));
    let lack = TASKS[t.id].goal - t.n + (t.id === 'old' ? 1 : 0) - set.filter(f).length;
    for (let i = set.length - 1; i >= 0 && lack > 0 && pool.length; i--) if (!f(set[i]) && !keep.includes(set[i])) { set[i] = pool.shift(); lack--; }
    return set;
  }
  /* 今天練習送的知識遺物，照日期輪，全班同一天都一樣。 */
  const giftOf = (day, keys) => keys[((day % keys.length) + keys.length) % keys.length];
  return { CFG, TASKS, HUES, NOTES, fresh, roll, canSwap, swap, hit, full, FITS, mix, giftOf, weekOf };
});
