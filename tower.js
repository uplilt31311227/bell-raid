/* 書塔：單人爬塔的規則核心。瀏覽器與 node（模擬、測試）共用，不碰畫面。
   和課堂用同一套牌，但效果是單人版。每回合先答一題：答對 3 點墨、答錯 2 點，所以答錯也能繼續打。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Tower = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CFG = { hp: 40, right: 3, wrong: 2, hand: 5, floors: 8, rest: 0.35, comeback: 6, comebackMax: 3, blessing: 6, lvHp: 0.06, lvDmg: 0.045, maxLv: 10,
    goal: 10 }; // 一天答對幾題，燈就亮
  const C = (cost, n, text, more) => ({ cost, n, text, type: 'atk', ...more });
  const CARDS = {
    strike:  C(1, [6, 9], n => `造成 ${n} 點傷害。`),
    guard:   C(1, [6, 9], n => `擋下 ${n} 點傷害。`, { type: 'def' }),
    proxy:   C(1, [50, 65], n => `敵人這回合的攻擊減少 ${n}%。`, { type: 'def' }),
    pierce:  C(1, [8, 11], n => `造成 ${n} 點傷害，穿過護甲。`),
    relay:   C(1, [6, 9], n => `造成 ${n} 點傷害。上一張也是攻擊牌時，再加 4。`),
    rescue:  C(1, [6, 8], n => `造成 ${n} 點傷害。這回合答錯時，變成兩倍。`),
    debut:   C(1, [7, 10], n => `造成 ${n} 點傷害。是這回合第一張牌時，再加 4。`),
    insight: C(0, [1, 2], n => `抽 ${n} 張牌。下一題刪去一個錯的選項。`, { type: 'def' }),
    chain:   C(1, [5, 7], n => `造成 ${n} 點傷害。每連續答對一題，再加 3（最多加 12）。`),
    cheer:   C(1, [2, 3], n => `這場戰鬥，攻擊牌的傷害都加 ${n}。用過就移除。`, { type: 'def', gone: true }),
    steady:  C(2, [10, 13], n => `造成 ${n} 點傷害，並擋下 ${n} 點傷害。`),
    chorus:  C(2, [8, 11], n => `造成 ${n} 點傷害。這場每用過一種牌，再加 2。`),
    dawn:    C(3, [30, 38], n => `造成 ${n} 點傷害。`)
  };
  const ORDER = Object.keys(CARDS); // 回報碼用這個順序編號，只能往後加
  const RARITY = { pierce: 1, relay: 1, rescue: 1, debut: 1, insight: 1, chain: 2, cheer: 2, steady: 2, chorus: 3, dawn: 3 };
  const RELICS = {
    stone:  ['硯', '硯臺', '每場戰鬥開始時，擋下 6 點傷害。'],
    weight: ['鎮', '鎮紙', '每場戰鬥的第一回合，多抽 2 張牌。'],
    red:    ['朱', '朱筆', '答對時，直接對敵人造成 3 點傷害。'],
    cover:  ['衣', '書衣', '最大生命加 10。'],
    wick:   ['芯', '燈芯', '答錯時，擋下 6 點傷害。'],
    shell:  ['回', '回聲貝', '每連續答對 3 題，多 1 點墨。'],
    stamp:  ['票', '舊郵票', '每打贏一場，回復 4 點生命。'],
    cutout: ['剪', '剪紙', '每回合用第三張牌時，造成 5 點傷害。']
  };
  /* 招式：a 攻擊、x 次數、d 護甲、s 變強、h 回復、w 讓你下回合少抽一張 */
  const FOES = {
    ink:   { name: '墨漬', hp: 28, moves: [{ a: 6 }, { a: 8 }, { d: 6, a: 4 }] },
    worm:  { name: '錯字蟲', hp: 31, moves: [{ a: 3, x: 2 }, { s: 2 }, { a: 4, x: 2 }] },
    paper: { name: '紙妖', hp: 30, moves: [{ d: 7 }, { a: 10 }, { a: 6, w: 1 }] },
    lock:  { name: '鎖書匣', hp: 54, moves: [{ a: 10 }, { d: 10, s: 1 }, { a: 14 }] },
    '08':  { name: '枯泉', hp: 96, moves: [{ a: 9 }, { h: 7, a: 5 }, { d: 10 }, { a: 16 }] },
    '09':  { name: '落瓣', hp: 96, moves: [{ a: 3, x: 3 }, { d: 8, s: 1 }, { a: 4, x: 3 }, { a: 12 }] },
    '10':  { name: '褪色', hp: 98, moves: [{ a: 8, w: 1 }, { a: 11 }, { d: 9, s: 1 }, { a: 7, x: 2 }] }
  };
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const num = c => CARDS[c.id].n[c.up ? 1 : 0], text = c => CARDS[c.id].text(num(c));

  /* 地圖：八層，每層三格；每格可以往正上方，和旁邊一格。第七層都是休息，第八層是魔王。 */
  function makeMap(r) {
    const rows = [['fight', 'fight', 'fight'], ['fight', 'event', 'fight'], ['fight', 'rest', 'event'], ['elite', 'fight', 'event'], ['fight', 'event', 'rest'], ['elite', 'fight', 'fight'], ['rest', 'rest', 'rest'], ['boss']];
    const small = ['ink', 'worm', 'paper'];
    return rows.map((row, f) => shuffle(row, r).map((type, c) => {
      const side = c === 1 ? (r() < 0.5 ? 0 : 2) : 1;
      return { type, foe: type === 'fight' ? pick(small, r) : type === 'elite' ? 'lock' : null, to: f === 6 ? [0] : f === 7 ? [] : [c, side].sort() };
    }));
  }
  function newRun(lesson, lv, o, r) {
    o = o || {}; const hp = CFG.hp + CFG.comeback * Math.min(CFG.comebackMax, o.lost || 0) + (o.won ? CFG.blessing : 0);
    const deck = o.deck || ['strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard', 'proxy', pick(['pierce', 'relay', 'rescue', 'debut'], r)].map(id => ({ id, up: 0 }));
    return { lesson, lv, hp, max: hp, deck, relics: [], map: makeMap(o.mapR || r), floor: -1, col: 0, done: true, right: 0, asked: 0 };
  }
  const choices = run => run.floor < 0 ? run.map[0].map((_, i) => i) : run.map[run.floor][run.col].to;
  const has = (run, k) => run.relics.includes(k);
  function addRelic(run, k) { run.relics.push(k); if (k === 'cover') { run.max += 10; run.hp += 10; } }
  const relicPool = run => Object.keys(RELICS).filter(k => !has(run, k));
  const heal = (run, n) => { const o = run.hp; run.hp = Math.min(run.max, run.hp + Math.round(n)); return run.hp - o; };

  function newFight(run, foe, r) {
    const F = FOES[foe], hp = Math.round(F.hp * (1 + CFG.lvHp * run.lv));
    return { foe, hp, max: hp, eb: 0, es: 0, i: 0, draw: shuffle(run.deck, r), hand: [], disc: [], ink: 0, block: has(run, 'stone') ? 6 : 0, str: 0, streak: 0, turn: 0, n: 0, used: [], last: null, half: 0, clue: false, wrong: false, slow: 0, over: null };
  }
  const intent = (run, b) => { const m = FOES[b.foe].moves[b.i % FOES[b.foe].moves.length]; return { ...m, a: m.a ? Math.max(0, Math.round((m.a * (1 + CFG.lvDmg * run.lv) + b.es) * (1 - b.half / 100))) : 0, x: m.x || 1 }; };
  function hurt(b, n, pierce) { const s = pierce ? 0 : Math.min(b.eb, n); b.eb -= s; n = Math.min(b.hp, n - s); b.hp -= n; if (b.hp <= 0) b.over = 'win'; return n; }
  function drawN(b, n, r) { while (n-- > 0 && b.hand.length < 8) { if (!b.draw.length) { if (!b.disc.length) return; b.draw = shuffle(b.disc, r); b.disc = []; } b.hand.push(b.draw.pop()); } }

  /* 回合開始：答完題才拿到墨和手牌。 */
  function answer(run, b, right, r) {
    b.turn++; b.n = 0; b.last = null; b.half = 0; b.clue = false; if (b.turn > 1) b.block = 0;
    b.wrong = !right; b.streak = right ? b.streak + 1 : 0; run.asked++; if (right) run.right++;
    b.ink = right ? CFG.right : CFG.wrong; let dmg = 0;
    if (right && has(run, 'shell') && b.streak % 3 === 0) b.ink++;
    if (right && has(run, 'red')) dmg = hurt(b, 3);
    if (!right && has(run, 'wick')) b.block += 6;
    drawN(b, CFG.hand - b.slow + (b.turn === 1 && has(run, 'weight') ? 2 : 0), r); b.slow = 0;
    return dmg;
  }
  /* 這張牌現在打出去的傷害，畫面預覽也用這個 */
  function power(b, c) {
    if (CARDS[c.id].type !== 'atk') return 0; let n = num(c);
    if (c.id === 'relay' && b.last === 'atk') n += 4;
    if (c.id === 'rescue' && b.wrong) n *= 2;
    if (c.id === 'debut' && !b.n) n += 4;
    if (c.id === 'chain') n += Math.min(12, 3 * b.streak);
    if (c.id === 'chorus') n += 2 * b.used.length;
    return n + b.str;
  }
  // 只拆出這一擊的攻擊力。非攻擊牌為零，剪紙是獨立的第二擊。
  function parts(b, c) {
    const atk = CARDS[c.id].type === 'atk';
    const p = [{ k: 'atk', label: '底數', op: '+', n: atk ? num(c) : 0 }];
    if (!atk) return p;
    const add = (k, label, n, op = '+') => { if (n) p.push({ k, label, op, n }); };
    if (c.id === 'relay' && b.last === 'atk') add('prev', '接力', 4);
    if (c.id === 'rescue' && b.wrong) add('bolt', '補位', 2, '×');
    if (c.id === 'debut' && !b.n) add('flag', '初聲', 4);
    if (c.id === 'chain') add('chain', '連對', Math.min(12, 3 * b.streak));
    if (c.id === 'chorus') add('all', '共鳴', 2 * b.used.length);
    add('up', '擂鼓', b.str);
    return p;
  }
  function play(run, b, i, r) {
    const c = b.hand[i]; if (!c || b.over || CARDS[c.id].cost > b.ink) return null;
    const d = CARDS[c.id], n = num(c), p = power(b, c), out = { card: c, dmg: 0, block: 0 };
    b.ink -= d.cost; b.hand.splice(i, 1);
    if (d.type === 'atk') out.dmg = hurt(b, p, c.id === 'pierce');
    if (c.id === 'guard' || c.id === 'steady') { out.block = n; b.block += n; }
    if (c.id === 'proxy') b.half = Math.max(b.half, n);
    if (c.id === 'cheer') b.str += n;
    if (c.id === 'insight') { b.clue = true; drawN(b, n, r); }
    if (!d.gone) b.disc.push(c);
    b.last = d.type; b.n++; if (!b.used.includes(c.id)) b.used.push(c.id);
    if (b.n === 3 && has(run, 'cutout') && !b.over) out.extra = hurt(b, 5);
    return out;
  }
  /* 結束回合：敵人照預告行動。 */
  function endTurn(run, b) {
    const m = intent(run, b), out = { dmg: 0, blocked: 0, heal: 0, m }; b.disc.push(...b.hand); b.hand = []; b.eb = 0;
    if (m.a) for (let k = 0; k < m.x; k++) { const s = Math.min(b.block, m.a), d = Math.min(run.hp, m.a - s); b.block -= s; out.blocked += s; run.hp -= d; out.dmg += d; }
    if (m.d) b.eb = m.d; if (m.s) b.es += m.s; if (m.w) b.slow = 1;
    if (m.h) { const o = b.hp; b.hp = Math.min(b.max, b.hp + m.h); out.heal = b.hp - o; }
    b.i++; b.half = 0; if (run.hp <= 0) b.over = 'lose';
    return out;
  }
  function rewards(r, n, rare) {
    const out = []; while (out.length < n) { const x = r(), lim = rare ? [0.3, 0.8] : [0.62, 0.93], t = x < lim[0] ? 1 : x < lim[1] ? 2 : 3, id = pick(Object.keys(RARITY).filter(k => RARITY[k] === t), r); if (!out.includes(id)) out.push(id); }
    return out.map(id => ({ id, up: 0 }));
  }
  /* 能帶回教室的牌：這趟撿到的普通或稀有牌。傳說只能在課堂抽到。 */
  const takeHome = run => [...new Set(run.deck.map(c => c.id))].filter(id => RARITY[id] === 1 || RARITY[id] === 2);

  /* ---------- 記憶：每題一個熟練度 b（0–4），同一天最多升一級 ---------- */
  function learn(mem, q, right, day) {
    const m = mem[q] || (mem[q] = { b: 0, w: 0, d: 0 });
    if (!right) { m.b = 0; m.w++; m.d = day; m.hot = true; } else { if (m.d !== day || (!m.b && !m.hot)) m.b = Math.min(4, m.b + 1); m.d = day; delete m.hot; }
    return m;
  }
  /* 選下一題：剛錯的、班上常錯的、不熟的、很久沒看的優先；最近三題不重複。 */
  function nextQ(mem, total, o, r) {
    o = o || {}; const recent = (o.recent || []).slice(-3); let best = null, score = Infinity;
    for (let q = 0; q < total; q++) {
      if (recent.includes(q) || (o.skip && o.skip.includes(q))) continue;
      const m = mem[q], gap = m ? o.day - m.d : 9, rest = m ? [0, 1, 3, 7, 14][m.b] : 0;
      const s = (m ? m.b * 1.5 : 1) + (m && m.hot ? -4 : 0) + (m && !m.hot && gap < rest ? 6 : 0) + (m && !m.hot && !gap ? 4 : 0) + ((o.first || []).includes(q) && !(m && !gap && !m.hot) ? -3 : 0) + r() * 2.5;
      if (s < score) { score = s; best = q; }
    }
    return best;
  }
  const known = (mem, total) => { let n = 0; for (let q = 0; q < total; q++) if (mem[q] && mem[q].b >= 2) n++; return n; };
  /* 回報碼裡卡住的題：現在還錯著、錯最多次的兩題 */
  const stuck = mem => Object.keys(mem).filter(q => mem[q].w >= 2 && !mem[q].b).sort((a, b) => mem[b].w - mem[a].w).slice(0, 2).map(Number);

  return { CFG, CARDS, ORDER, RARITY, RELICS, FOES, pick, shuffle, num, text, newRun, choices, has, addRelic, relicPool, heal, newFight, intent, answer, power, parts, play, endTurn, rewards, takeHome, learn, nextQ, known, stuck };
});
