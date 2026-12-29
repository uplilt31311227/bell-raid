/* 課堂討伐：規則核心。瀏覽器與 node（模擬、測試）共用，不碰畫面。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CFG = {
    base: 10,            // 一次普通答對的傷害
    missRate: 0.4,       // 答錯仍有的傷害
    growth: 1.2,         // 依「對這一隊有多難」加成：平常越少答對，答對時打得越重
    chainTime: 0.5,      // 連闖第二題起，一題算半題的時間
    hpBase: -4, hpSlope: 48, // 魔王血量＝題數 ×（hpBase＋hpSlope×全班答對率），由 simulate.js 校正
    carryMin: 0.5,       // 帶傷逃走的魔王，下一堂至少回復到這個比例，免得一題就結束
    levelStep: 0.2,      // 牌每升一級加的傷害
    maxLevel: 3,
    fatigue: 0.75,       // 同一隊同一堂每多上場一次，傷害乘上這個數
    fatigueMin: 0.3,
    chargeStep: 0.1,     // 其他隊比對一次手勢，自己隊的蓄力增加
    chargeMax: 0.8,
    assist: 1,           // 其他隊全部比對時，這一擊多幾倍（1 就是兩倍），按比例算
    finAssist: 0.5,      // 最後一擊的助攻
    volley: 3,           // 全班齊答、每一隊都對時的傷害（× base）
    assistTicket: 8,     // 一堂助攻滿幾次，全隊多一張抽卡券
    clueBase: 0.15,      // 每一隊都有機會得到線索（刪去一個錯的選項）
    clueMiss: 0.25,      // 連續答錯一次多加的機會
    clueSupport: 0.3,    // 教師設定的支援每一級多加的機會
    chainMult: [0, 1, 1.8, 2.5], // 連闖 n 題全對的倍率
    helpLimit: 2,        // 每隊每堂最多替別隊代答幾次
    minDeck: 8,
    pity: 10,            // 連續幾抽沒有稀有以上就保底
    rates: { common: 0.7, rare: 0.25, legend: 0.05 },
    intentEvery: 3,
    // 失敗機制：全班共用的書頁。護頁＝這幾題比對手勢的平均比例 ÷ 這班平常的比例，1 就是和平常一樣
    windup: 3,           // 每隔幾題出一次大招
    guardDef: 1.3,       // 選「守」時護頁的倍率
    stance: { def: 0.8, atk: 1.5, break: 0.85 }, // 三種選擇的傷害倍率
    gestPrior: [0.45, 6], // 還沒有紀錄時，假設比對的比例與份量（題）
    gestRange: [0.3, 0.8],
    // 最後一擊：一般攻擊最多打到剩 finLine，之後每次答對可以揮一次武器。finHit：倍率 1、完全相同時打掉幾成血
    finLine: 0.2, finHit: 0.09, finHp: 0.95
  };
  // pages：幾張書頁；full：護頁到多少就全擋；half：到多少只少 1 頁
  const MODES = { std: { pages: 5, full: 1.24, half: 1.1 }, hard: { pages: 3, full: 1.24, half: 1.1 } };

  const CARDS = {
    strike:  { name: '直擊', type: 'atk', rar: 'start', text: '答對造成傷害。' },
    guard:   { name: '護盾', type: 'def', rar: 'start', ward: '擋下 1 頁。', text: '跳過這題。題目記入待補，補答對後拿回這張牌。' },
    proxy:   { name: '替身', type: 'sub', rar: 'start', text: '請一隊同意的同學代答，功勞兩隊一起算。一定有線索。' },
    pierce:  { name: '穿石', type: 'atk', rar: 'common', mult: 1.1, text: '傷害 ×1.1，無視硬殼。' },
    relay:   { name: '接力', type: 'atk', rar: 'common', text: '上一隊答對時，傷害 ×1.4。' },
    rescue:  { name: '補位', type: 'atk', rar: 'common', text: '上一隊沒答對時，傷害 ×1.6。' },
    debut:   { name: '初聲', type: 'atk', rar: 'common', text: '這一隊今天第一次上場時，傷害 ×1.4。' },
    insight: { name: '慧眼', type: 'atk', rar: 'common', text: '一定得到線索，刪去一個錯的選項。' },
    chain:   { name: '連環', type: 'atk', rar: 'rare', text: '連闖兩題以上並全對時，傷害再 ×1.4。' },
    cheer:   { name: '擂鼓', type: 'def', rar: 'rare', ward: '擋下 1 頁。', text: '跳過這題，每一隊蓄力增加兩格。同樣要補答。' },
    steady:  { name: '沉著', type: 'atk', rar: 'rare', mult: 1.2, text: '傷害 ×1.2。答錯時仍有六成傷害。' },
    chorus:  { name: '共鳴', type: 'atk', rar: 'legend', text: '今天每有一隊上過場，傷害增加 12%。' },
    dawn:    { name: '破曉', type: 'atk', rar: 'legend', mult: 2, text: '傷害 ×2。' }
  };
  const RAR = { start: '起始', common: '普通', rare: '稀有', legend: '傳說' };

  // 只供回報碼與亮招查詢。不可列舉，課堂牌池與原牌序仍由 Object.keys(CARDS) 取得。
  const HOME = {
    string: ['串珠', 'atk', 'common'], clasp: ['扣環', 'def', 'common'],
    pour: ['傾珠', 'atk', 'rare'], pearl: ['明珠', 'def', 'legend'],
    stack: ['疊石', 'def', 'common'], echo: ['回音壁', 'def', 'common'],
    crumble: ['崩石', 'atk', 'rare'], bedrock: ['磐根', 'def', 'legend'],
    dab: ['點染', 'def', 'common'], seep: ['滲透', 'atk', 'common'],
    splash: ['潑墨', 'def', 'rare'], blot: ['化開', 'atk', 'legend'],
    jot: ['短札', 'atk', 'common'], rush: ['急就', 'atk', 'common'],
    flow: ['行雲', 'def', 'rare'], gale: ['狂草', 'atk', 'legend']
  };
  for (const [id, [name, type, rar]] of Object.entries(HOME)) {
    Object.defineProperty(CARDS, id, { value: { name, type, rar, home: true, text: '亮招時合擊加一成五。完整規則視為直擊。' } });
  }
  const ORDER = [...Object.keys(CARDS), ...Object.keys(HOME)];

  const INTENTS = {
    fog:   { name: '迷霧', text: '接下來三題，作答時間縮短。' },
    shell: { name: '硬殼', text: '傷害減四成，直到有人答對。' },
    drain: { name: '趁靜', text: '三題內沒有新的小隊上場，魔王回復少許血量。' },
    ink:   { name: '潑墨', text: '在任務牌裡多塞一張負面牌。' }
  };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  function shuffle(a, r) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  let uid = 0;
  const classId = id => Object.hasOwn(CARDS, id) && !CARDS[id].home ? id : 'strike';
  const newCard = id => ({ uid: Date.now().toString(36) + '-' + (uid++).toString(36) + Math.random().toString(36).slice(2, 6), id: classId(id), lv: 1, days: [], state: 'ok' });
  // state：ok 可用；owed 等補答；used 本堂用過；sealed 賭輸，封印到下一堂

  /* 起始牌組 8 張：攻擊 5（其中 2 張隨機，所以每個人不同）、護盾 2、替身 1。 */
  function newSeat(no, r) {
    const extra = shuffle(Object.keys(CARDS).filter(k => CARDS[k].rar === 'common'), typeof r === 'function' ? r : Math.random).slice(0, 2);
    const deck = ['strike', 'strike', 'strike', ...extra, 'guard', 'guard', 'proxy'].map(newCard);
    return { no, absent: false, support: 0, tickets: 0, pity: 0, deck, debts: [], miss: 0, right: 0, asked: 0,
      acts: 0, swaps: 0, gift: false };
  }

  /* 新的一堂（＝每次重新開戰）：封印的牌回來，欠著的牌不回來。缺席與老師補的蓄力是開戰前設定的，不能清。 */
  function startSession(seat) {
    seat.acts = 0; seat.swaps = 0;
    seat.deck.forEach(c => { if (c.state !== 'owed') c.state = 'ok'; });
  }

  /* 依座號順序平均分成 n 隊。只回傳有人出席的隊。 */
  const teamOf = (no, size, n) => Math.floor((no - 1) * n / size) + 1;
  /* 老師排過的（seat.team）優先，其餘照座號 */
  const teamFor = (s, even, n) => s.team >= 1 && s.team <= n ? s.team : even.get(s.no);
  /* 名單上沒有的空號（seat.out）不佔名額，不然座號不連續的班會有空隊 */
  const evenTeams = (seats, n) => { const real = seats.filter(s => !s.out); return new Map(real.map((s, i) => [s.no, teamOf(i + 1, real.length, n)])); };
  /* 空號有人來了：其他人留在原隊，新來的到人最少的隊 */
  function joinSeat(seats, s, n) {
    const even = evenTeams(seats, n), size = Array(n).fill(0);
    seats.forEach(x => { if (x.out) return; x.team = teamFor(x, even, n); size[x.team - 1]++; });
    s.team = size.indexOf(Math.min(...size)) + 1; delete s.out;
  }
  function teamsOf(seats, n) {
    const out = [], even = evenTeams(seats, n);
    seats.forEach(s => { if (s.absent || s.out) return; const id = teamFor(s, even, n); (out[id] || (out[id] = { id, members: [] })).members.push(s); });
    return out.filter(Boolean);
  }
  /* 每隊每堂的數字存在場次裡 */
  const st = (b, T) => b.t[T.id] || (b.t[T.id] = { acts: 0, charge: 0, assist: 0, assistTotal: 0, helps: 0, skipped: false, miss: 0 });
  /* 發言人輪流：到目前為止說最少次的人。老師可以換人。 */
  const speaker = T => T.members.slice().sort((a, b) => (a.said || 0) - (b.said || 0) || a.no - b.no)[0];

  /* 答對率先當作 50%，題數多了才反映真實程度。 */
  const accuracy = s => (s.right + 2) / (s.asked + 4);
  const classAccuracy = seats => { const a = seats.filter(s => !s.absent); return a.length ? a.reduce((t, s) => t + accuracy(s), 0) / a.length : 0.5; };

  /* 依勝負微調下一隻魔王的血量，長期勝率會收在八成左右。 */
  const ease = (e, win) => clamp((e || 1) * (win ? 1.03 : 0.88), 0.5, 1.5);

  /* 牌組養強後魔王也變強，但只抵銷六成，成長仍然有感。 */
  const RARE_POWER = { start: 1, common: 1.1, rare: 1.2, legend: 1.6 };
  const classPower = seats => {
    const c = seats.filter(s => !s.absent).flatMap(s => s.deck).filter(c => CARDS[c.id].type === 'atk');
    const p = c.length ? c.reduce((t, x) => t + RARE_POWER[CARDS[x.id].rar] * (1 + CFG.levelStep * (x.lv - 1)), 0) / c.length / 1.04 : 1;
    return 1 + Math.max(0, p - 1) * 0.6;
  };
  /* o.mode：std／hard，沒給就沒有失敗機制；o.par：這班平常比對的比例；o.ratio：上次失敗後魔王剩的血量比例 */
  const newBattle = (questions, carryHp, acc, power, o) => {
    const max = Math.max(10, Math.round((questions - 0.5) * (CFG.hpBase + CFG.hpSlope * (acc == null ? 0.5 : acc)) * (power || 1) * (o && o.fin ? CFG.finHp : 1)));
    const b = { max, hp: carryHp ? clamp(carryHp, Math.round(max * CFG.carryMin), max) : max, q: 0, last: null, t: {}, spoke: [], newFace: false,
      intent: null, fogLeft: 0, shell: false, inks: 1, over: false };
    if (o && o.fin) b.fin = true; // 只有最後一擊能打倒牠
    if (o && o.ratio) b.hp = Math.round(b.max * clamp(o.ratio, CFG.carryMin, 1));
    if (o && MODES[o.mode]) Object.assign(b, { mode: o.mode, pages: MODES[o.mode].pages, par: o.par || CFG.gestPrior[0], wind: CFG.windup, guard: 0, asked: 0, cand: 0, block: 0, stance: null, vote: true, breaker: null, broken: false, saved: false, edge: false, lost: false });
    return b;
  };

  /* ---------- 書頁：全班一起守 ---------- */
  /* 這班平常每題有多少比例的隊答對。rec＝[比例總和, 題數]，舊的紀錄慢慢淡掉。 */
  const parOf = rec => { const [p, n] = CFG.gestPrior, r = rec || [0, 0]; return clamp((r[0] + p * n) / (r[1] + n), ...CFG.gestRange); };
  function noteGest(rec, share) { rec[0] += share; rec[1]++; if (rec[1] > 60) { rec[0] /= 2; rec[1] /= 2; } }
  /* 一題問完：ok 隊答對，共 total 隊。回傳比例。 */
  function guard(b, ok, total) { const x = total ? clamp(ok / total, 0, 1) : 0; if (b.mode) { b.guard += x; b.asked++; } return x; }
  /* 護頁量。未滿三題時慢慢累積，連闖多問的題算平均。門檻必須低於 1 ÷ gestRange 上限，全班都答對才一定擋得住 */
  const guardOf = b => b.guard / (Math.max(CFG.windup, b.asked || 0) * b.par) * (b.stance === 'def' ? CFG.guardDef : 1);
  /* 表決。breaker：破招時由哪一隊上場 */
  function setStance(b, s, breaker) { b.vote = false; b.stance = s || null; b.breaker = s === 'break' ? breaker : null; }
  /* 破招的隊出手了。答對就取消這次大招。 */
  function tryBreak(b, T, right) { if (!b.mode || b.breaker !== T.id) return null; b.breaker = null; b.broken = !!right; return b.broken; }
  /* 照現在的護頁，這次大招會少幾頁（還沒扣掉護盾） */
  const threat = b => { const M = MODES[b.mode], g = guardOf(b) + 1e-9; return b.broken || g >= M.full ? 0 : (g >= M.half ? 1 : 2) + (b.stance === 'atk' ? 1 : 0); };
  /* 大招落下。書頁歸零時：還沒用過最後一頁就進入 edge，否則失敗。 */
  function devour(b) {
    const need = threat(b), stop = Math.min(need, b.block), loss = Math.min(b.pages, need - stop), ev = { t: 'page', loss, stop, broken: b.broken };
    b.block -= stop; b.pages -= loss;
    if (b.pages <= 0) { if (b.saved) b.lost = true; else b.edge = true; }
    Object.assign(b, { wind: CFG.windup, guard: 0, asked: 0, cand: 0, stance: null, vote: true, breaker: null, broken: false });
    return ev;
  }
  /* 最後一頁：全班齊答，一半以上的隊答對就救回 1 頁。每場一次。 */
  function stand(b, ok, total) { b.edge = false; b.saved = true; if (total && ok * 2 >= total) b.pages = 1; else b.lost = true; return !b.lost; }
  /* 付 1 頁再打三題。只剩最後一頁就不能付。 */
  const canPay = b => !b.mode || b.pages > 1;
  /* 失敗後錯題再戰，答對一題保住 n 分之一打出的傷害。 */
  const clawBack = (b, dealt, n) => { const o = b.hp; b.hp = Math.max(b.max - dealt, b.hp - Math.ceil(dealt / n)); return o - b.hp; };

  const usable = (seat, type) => seat.deck.filter(c => c.state === 'ok' && (!type || CARDS[c.id].type === type));
  /* 上場的手牌：隊友各出一張，最多五張。剛抽到的好牌（fav）一定先上場，用過才恢復隨機。 */
  const favOf = (s, u) => s.favUsed ? null : u.find(c => c.uid === s.fav);
  const played = p => { if (p && p.card.uid === p.seat.fav) p.seat.favUsed = true; };
  const drawHand = (T, r, onlyAttack) => shuffle(T.members, r).slice(0, 5).map(s => { const u = usable(s, onlyAttack ? 'atk' : null); return u.length ? { seat: s, card: favOf(s, u) || pick(u, r) } : null; }).filter(Boolean);

  const clueChance = (b, T, card) => card && ['insight', 'proxy'].includes(card.id) ? 1
    : clamp(CFG.clueBase + CFG.clueMiss * st(b, T).miss + CFG.clueSupport * Math.max(...T.members.map(s => s.support)), 0, 1);

  /* 點名：從上場次數最少的隊裡抽，所以每一隊都輪得到。 */
  function callTeam(b, teams, r) {
    if (!teams.length) return null;
    const m = Math.min(...teams.map(T => st(b, T).acts));
    return pick(teams.filter(T => st(b, T).acts === m), r);
  }
  const chargeOf = (b, T) => T.members.some(s => s.gift) ? Math.max(1, st(b, T).charge) : st(b, T).charge;
  const teamAccuracy = T => T.members.reduce((a, s) => a + accuracy(s), 0) / T.members.length;

  /* 算一次出手的傷害，不改狀態。right：全部答對；chain：連闖題數；assists：其他隊比對手勢的比例（0–1），連闖時取各題平均。 */
  function damage(b, T, card, chain, right, assists, why, steps) {
    // why：傳入陣列就收集看得見的加成。弱隊加成和老師的支援不列出
    const add = (n, x) => { if (why && x !== 1) why.push(`${n} ×${+x.toFixed(2)}`); };
    const c = card ? CARDS[card.id] : { mult: 0.8 }; // 沒有牌也能徒手打
    let m = 1;
    // 倍率先相乘，最後才乘底數、取整。保留各步原精度，避免半點邊界進位不同。
    const mul = (k, label, n) => {
      m *= n;
      if (steps && n !== 1) steps.push({ k, label, op: '×', n, value: CFG.base * m });
    };
    if (steps) steps.push({ k: 'atk', label: card ? c.name : '出手', op: '+', n: CFG.base, value: CFG.base });
    mul('card', card ? '牌效' : '徒手', c.mult || 1);
    if (card) {
      mul('up', '加強', 1 + CFG.levelStep * (card.lv - 1));
      if (card.id === 'relay' && b.last === true) mul('prev', c.name, 1.4);
      if (card.id === 'rescue' && b.last === false) mul('bolt', c.name, 1.6);
      if (card.id === 'debut' && st(b, T).acts === 0) mul('flag', c.name, 1.4);
      if (card.id === 'chain' && chain > 1 && right) mul('chain', c.name, 1.4);
      if (card.id === 'chorus') mul('all', c.name, 1 + 0.12 * b.spoke.length);
    }
    add(card ? CARDS[card.id].name : '徒手', m); if (st(b, T).acts) add('再次上場', Math.max(CFG.fatigueMin, Math.pow(CFG.fatigue, st(b, T).acts)));
    add('蓄力', 1 + st(b, T).charge); add(right ? '連闖' : '沒全對', right ? CFG.chainMult[chain] : (card && card.id === 'steady' ? 0.6 : CFG.missRate));
    add('助攻', 1 + CFG.assist * (assists || 0)); if (b.shell && !(card && card.id === 'pierce')) add('硬殼', 0.6);
    const S = b.stance && CFG.stance[b.stance];
    if (S) { const label = { def: '守勢', atk: '攻勢', break: '破招' }[b.stance]; mul('flag', label, S); add(label, S); }
    mul('prev', '再上場', Math.max(CFG.fatigueMin, Math.pow(CFG.fatigue, st(b, T).acts)));
    mul('bolt', '蓄力', 1 + chargeOf(b, T));
    if (right) mul('ok', '答對', 1 + CFG.growth * (1 - teamAccuracy(T)));
    mul('chain', right ? '連闖' : '基本傷害', right ? CFG.chainMult[chain] : (card && card.id === 'steady' ? 0.6 : CFG.missRate));
    mul('hand', '助攻', 1 + CFG.assist * (assists || 0));
    if (b.shell && !(card && card.id === 'pierce')) mul('shell', '硬殼', 0.6);
    return Math.max(1, Math.round(CFG.base * m));
  }
  function parts(b, T, card, chain, right, assists, proxy) {
    const p = [], n = damage(b, T, card, chain, right, assists, null, p);
    p[p.length - 1].value = n;
    if (proxy) p.push({ k: 'swap', label: '替身', op: '×', n: 1.5, value: Math.round(n * 1.5) });
    return p;
  }

  /* 一般攻擊打到這條線就停，剩下的要靠武器。每一次最後一擊才會從一樣多的血開始 */
  const lineOf = b => b.fin ? Math.round(b.max * CFG.finLine) : 0;
  /* keep：沒答對的一擊至少留 1 血 */
  function hit(b, n, keep) { n = Math.min(Math.max(0, b.hp - (lineOf(b) || (keep ? 1 : 0))), Math.max(0, Math.round(n))); b.hp -= n; if (b.hp <= 0) b.over = true; return n; }
  /* 可以發動最後一擊了嗎 */
  const finReady = b => !!b.fin && !b.over && !b.lost && b.hp <= lineOf(b);
  const finBoost = a => 1 + CFG.finAssist * (a || 0);
  /* 揮出去。power：武器倍率；force：打出幾成（0–1）。揮了至少有 1 點。回傳打出的數值，可能比剩下的血多。 */
  function finHit(b, power, force, assists) { const n = Math.max(1, Math.round(b.max * CFG.finHit * power * finBoost(assists) * clamp(force, 0, 1))); b.hp = Math.max(0, b.hp - n); if (b.hp <= 0) b.over = true; return n; }
  function finParts(b, power, force, assists) {
    const n = b.max * CFG.finHit, w = n * power, aid = finBoost(assists), f = clamp(force, 0, 1);
    return [{ k: 'star', label: '最後一擊', op: '+', n, value: n },
      { k: 'atk', label: '武器', op: '×', n: power, value: w },
      ...(aid === 1 ? [] : [{ k: 'hand', label: '助攻', op: '×', n: aid, value: w * aid }]),
      { k: 'bolt', label: '相似度換算', op: '×', n: f, value: Math.max(1, Math.round(w * aid * f)) }];
  }
  /* 進了最後一擊就不會再退出來：回血最多回到那條線 */
  function heal(b, n) { const o = b.hp; if (!b.over) b.hp = Math.min(finReady(b) ? lineOf(b) : b.max, b.hp + Math.round(n)); return b.hp - o; }

  function touch(b, T, who) {
    if (!b.spoke.includes(T.id)) { b.spoke.push(T.id); b.newFace = true; }
    st(b, T).acts++; st(b, T).charge = 0; if (who) { who.acts++; who.said = (who.said || 0) + 1; }
    T.members.forEach(s => { s.gift = false; });
  }

  /* 其他隊比手勢。ok 是比對的隊。回傳因助攻滿額得券的隊。 */
  function assist(b, ok) {
    return ok.filter(T => {
      const x = st(b, T); x.charge = clamp(x.charge + CFG.chargeStep, 0, CFG.chargeMax); x.assistTotal++;
      if (++x.assist < CFG.assistTicket) return false;
      x.assist = 0; T.members.forEach(s => { s.tickets++; }); return true;
    });
  }

  /* 記在全隊身上：每人每累計答對三次得一張抽卡券。回傳得券人數。 */
  function credit(b, T, right) {
    let n = 0; st(b, T).miss = right ? 0 : st(b, T).miss + 1;
    T.members.forEach(s => { s.asked++; if (right && ++s.right % 3 === 0) { s.tickets++; n++; } });
    return n;
  }

  /* 答對的牌累積天數：在不同日子各答對一次才升級，一天刷不滿。 */
  function train(card, day) {
    if (!card || card.lv >= CFG.maxLevel || card.days.includes(day)) return false;
    card.days.push(day);
    if (card.days.length > card.lv) { card.lv++; return true; }
    return false;
  }

  /* 結算一次出手。play：{seat, card} 或 null（徒手）。
     bet：賭上這張牌。全對則出牌的人多得一張券，答錯則這張牌封印到下一堂。 */
  function resolve(b, T, who, play, chain, right, day, bet, assists) {
    const card = play && play.card;
    const why = [], raw = damage(b, T, card, chain, right, assists, why), out = { dmg: hit(b, raw, !right), raw, why, // raw：沒扣掉「打到線就停」的數字，畫面顯示用
      levelUp: false, tickets: 0, sealed: false };
    touch(b, T, who); played(play); out.broke = tryBreak(b, T, right);
    out.tickets = credit(b, T, right);
    if (right) { b.shell = false; out.levelUp = train(card, day); }
    if (bet && card) { if (right) { play.seat.tickets++; out.tickets++; out.won = true; } else { card.state = 'sealed'; out.sealed = true; } }
    b.last = right;
    return out;
  }

  /* 每隊每堂一次的免費跳過，不靠抽牌運氣。 */
  function freeSkip(b, T) { if (st(b, T).skipped) return false; st(b, T).skipped = true; b.last = null; quiet(b, T); return true; }
  /* 跳過的題沒有人比手勢，補半份護頁，免得跳過等於少頁 */
  const quiet = (b, T) => { if (!b.mode) return; b.guard += b.par / 2; b.asked++; if (T && b.breaker === T.id) b.breaker = null; };
  /* 護盾牌：跳過，題目記在出牌的人身上。 */
  function skip(b, play, q) {
    played(play); play.card.state = 'owed'; play.seat.debts.push({ card: play.card.uid, q });
    if (b.mode) { b.block++; quiet(b); b.breaker = null; } if (play.card.id === 'cheer') chargeAll(b);
    b.last = null;
  }
  const chargeAll = b => { for (const k in b.t) b.t[k].charge = clamp(b.t[k].charge + CFG.chargeStep * 2, 0, CFG.chargeMax); };
  function payDebt(seat, i, right) {
    if (!right) return false;
    const d = seat.debts.splice(i, 1)[0], c = seat.deck.find(x => x.uid === d.card);
    if (c) c.state = 'ok';
    return true;
  }

  /* 替身：另一隊代答一題，兩隊都算上過場；疲勞只算原本那隊，代答隊之後仍可自己上場。 */
  function proxyHit(b, T, H, who, play, right, assists) {
    const why = ['替身 ×1.5'], raw = Math.round(damage(b, T, null, 1, right, assists, why) * 1.5), dmg = hit(b, raw, !right), broke = tryBreak(b, T, right); played(play);
    st(b, H).helps++; if (!b.spoke.includes(H.id)) b.spoke.push(H.id); play.card.state = 'used'; touch(b, T, who);
    const tickets = credit(b, T, right) + credit(b, H, right);
    if (right) b.shell = false;
    b.last = right;
    return { dmg, raw, tickets, why, broke };
  }
  const canHelp = (b, H, T) => H.id !== T.id && st(b, H).helps < CFG.helpLimit;

  /* 全班齊答：依比對的隊數算傷害。 */
  const volleyDmg = (b, right, total) => Math.round(CFG.base * CFG.volley * (total ? clamp(right / total, 0, 1) : 0) * (b.shell ? 0.6 : 1) * (b.stance ? CFG.stance[b.stance] : 1));
  const volley = (b, right, total) => {
    const n = hit(b, volleyDmg(b, right, total));
    if (right > 0) b.shell = false;
    return n;
  };

  /* 一次出手結束（用掉 n 題）：回合意圖。回傳要播報的事件。teams：有幾隊；全部上過場後就不再趁靜。 */
  function endTurn(b, r, n, teams) {
    const ev = [], all = b.spoke.length >= teams, before = Math.floor(b.q / CFG.intentEvery); if (b.mode) b.wind -= n;
    b.q += n;
    b.fogLeft = Math.max(0, b.fogLeft - n);
    if (b.over || (b.mode ? b.wind > 0 : Math.floor(b.q / CFG.intentEvery) === before)) return ev;
    if (b.mode) { ev.push(devour(b)); if (b.lost) return ev; }
    if (b.intent === 'drain' && !b.newFace && !all) ev.push({ t: 'drain', n: heal(b, b.max * 0.06) });
    b.newFace = false;
    const keys = Object.keys(INTENTS).filter(k => k !== b.intent && !(k === 'fog' && b.noFog) && !(k === 'drain' && all)); // 關掉倒數時沒有迷霧
    b.intent = pick(keys, r);
    if (b.intent === 'fog') b.fogLeft = 3;
    if (b.intent === 'shell') b.shell = true;
    if (b.intent === 'ink') b.inks++;
    ev.push({ t: 'intent', id: b.intent });
    return ev;
  }

  /* 抽卡。回傳新牌；沒有券就回傳 null。 */
  function gacha(seat, r, free) {
    if (!free) { if (seat.tickets < 1) return null; seat.tickets--; }
    const x = r();
    let rar = x < CFG.rates.legend ? 'legend' : x < CFG.rates.legend + CFG.rates.rare ? 'rare' : 'common';
    seat.pity++;
    if (rar === 'common' && seat.pity >= CFG.pity) rar = 'rare';
    if (rar !== 'common') seat.pity = 0;
    const c = newCard(pick(Object.keys(CARDS).filter(k => CARDS[k].rar === rar), r));
    seat.deck.push(c);
    const rank = x => x ? ['start', 'common', 'rare', 'legend'].indexOf(CARDS[x.id].rar) : 0;
    if (seat.favUsed !== false || rank(c) >= rank(seat.deck.find(x => x.uid === seat.fav))) { seat.fav = c.uid; seat.favUsed = false; }
    return c;
  }
  /* 獻牌換抽：用一張可用的牌換一次抽卡，每堂一次，牌組不得少於下限。 */
  function sacrifice(seat, cardUid, r) {
    const i = seat.deck.findIndex(c => c.uid === cardUid && c.state === 'ok');
    if (i < 0 || seat.deck.length < CFG.minDeck || seat.swaps) return null;
    seat.swaps = 1;
    seat.deck.splice(i, 1);
    return gacha(seat, r, true);
  }

  /* 回家練習換到的東西。燈算人數，不分隊，所以沒練的隊一樣受惠；有上限，不靠少數人。 */
  const lampSteps = (n, size) => n ? Math.min(4, Math.ceil(n / (size / 8))) : 0;
  /* k：班級；day：哪一天練的。同一人同一天只算一次，七天內最多兩張券。回傳 null（重複）或 {ticket, card}。 */
  function claimHome(k, seat, day, lesson, cardId) {
    const h = seat.home || (seat.home = []); let card = false;
    if (cardId && CARDS[cardId] && ['common', 'rare'].includes(CARDS[cardId].rar) && !(seat.took || (seat.took = [])).includes(lesson)) { seat.took.push(lesson); seat.deck.push(newCard(cardId)); card = true; }
    if (h.includes(day)) return card ? { ticket: false, card } : null;
    const ticket = h.filter(d => Math.abs(d - day) < 7).length < 2; h.push(day); if (h.length > 40) h.shift();
    if (ticket) seat.tickets++;
    k.lamps = k.lamps || []; if (!k.lamps.includes(seat.no)) k.lamps.push(seat.no);
    return { ticket, card };
  }

  /* 任務翻牌：三張蓋著的牌。 */
  const MISSION = {
    card:   { name: '抽卡券', good: true, text: '完成任務的一隊，每人得到抽卡券一張。', need: 'seat' },
    charge: { name: '全班蓄力', good: true, text: '每一隊的蓄力增加兩格。' },
    volley: { name: '齊攻機會', good: true, text: '立刻發動一次全班齊答。' },
    strike: { name: '合力一擊', good: true, text: '魔王直接失去 5% 血量。' },
    ink:    { name: '墨漬', good: false, text: '魔王回復 4% 血量。' },
    mist:   { name: '濃霧', good: false, text: '接下來三題，作答時間縮短。' },
    crust:  { name: '結殼', good: false, text: '魔王長出硬殼，直到有人答對。' }
  };
  function missionCards(b, r) {
    const good = Object.keys(MISSION).filter(k => MISSION[k].good), bad = Object.keys(MISSION).filter(k => !MISSION[k].good && !(k === 'mist' && b.noFog));
    const nBad = clamp(b.inks, 0, 2);
    b.inks = Math.max(0, b.inks - 1);
    return shuffle(shuffle(good, r).slice(0, 3 - nBad).concat(shuffle(bad, r).slice(0, nBad)), r);
  }
  function applyMission(b, id, T) {
    if (id === 'card' && T) T.members.forEach(s => { s.tickets++; });
    if (id === 'charge') chargeAll(b);
    if (id === 'strike') return hit(b, b.max * 0.05);
    if (id === 'ink') return -heal(b, b.max * 0.04);
    if (id === 'mist') b.fogLeft = 3;
    if (id === 'crust') b.shell = true;
    return 0;
  }

  return { ORDER, parts, finParts, lineOf, finReady, finHit, finBoost, volleyDmg, MODES, parOf, noteGest, guard, guardOf, setStance, tryBreak, threat, devour, stand, canPay, clawBack, CFG, CARDS, RAR, INTENTS, MISSION, shuffle, pick, newCard, newSeat, startSession, newBattle, usable, teamOf, teamFor, evenTeams, joinSeat, teamsOf, st, speaker,
    drawHand, clueChance, callTeam, chargeOf, accuracy, classAccuracy, classPower, ease, damage, assist, resolve, freeSkip, skip, payDebt,
    proxyHit, canHelp, volley, endTurn, gacha, sacrifice, missionCards, applyMission, hit, heal, lampSteps, claimHome, classId };
});
