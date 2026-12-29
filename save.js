/* 帳號存檔與牌庫。同步只帶可跨裝置的資料。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./tower'), require('./daily'));
  else root.Save = factory(root.Tower, root.Daily);
})(typeof self !== 'undefined' ? self : this, function (T, D) {
  'use strict';
  const START = Object.freeze(['strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard', 'proxy', 'pierce']);
  const has = (x, k) => Object.prototype.hasOwnProperty.call(x, k);
  const safe = k => typeof k === 'string' && k.length > 0 && k.length <= 256 && !(k in Object.prototype) && k !== 'prototype';
  const copy = x => JSON.parse(JSON.stringify(x));
  const lampKey = day => 'lamp:' + day, clearKey = (key, lv) => 'clear:' + key + ':' + lv;
  function clears(H) {
    return Object.entries(H.best).flatMap(([key, n]) => Array.from({ length: n }, (_, i) => clearKey(key, i)))
      .filter(k => !H.col.got[k]);
  }
  function seed(H, owner, key) {
    let n = 2166136261;
    for (const c of (H.col.seeds?.[key] || owner) + ':' + key) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    return n;
  }
  function ensure(H) {
    for (const k of ['mem', 'days', 'best', 'lost', 'bring', 'col', 'ladder']) H[k] ||= {};
    H.daily = { ...D.fresh(), ...H.daily };
    const c = H.col;
    c.got ||= {}; c.deck ??= null; c.deckAt ??= 0; c.order ||= {}; c.loss ||= {};
    H.ladder.weeks ||= {};
    H.ladder.tries ||= {};
    H.relics ||= [];
    return H;
  }
  function owned(H) {
    const out = {};
    for (const id of START.concat(Object.values(ensure(H).col.got))) {
      if (!has(T.CARDS, id)) continue;
      const x = out[id] ||= { n: 0, up: 0 };
      if (x.n < 2 || !has(T.RARITY, id)) x.n++;
      else x.up = 1;
    }
    return out;
  }
  // 每次領取記一個遞增序號。離線同序號以 key 排序，合併後仍能重建最近九次。
  function claim(H, key, id) {
    const c = ensure(H).col;
    if (!safe(key) || !has(T.RARITY, id) || has(c.got, key)) return false;
    c.got[key] = id;
    c.order[key] = 1 + Object.values(c.order).reduce((n, v) => Math.max(n, v), 0);
    return true;
  }
  function offer(H, r) {
    const { got, order } = ensure(H).col;
    const recent = Object.keys(got).sort((a, b) => (order[b] || 0) - (order[a] || 0) || (a < b ? -1 : 1)).slice(0, 9);
    const pity = recent.length === 9 && recent.every(k => T.RARITY[got[k]] === 1);
    const pool = Object.keys(T.RARITY), out = [];
    for (let i = 0; i < 3; i++) {
      let x = r();
      if (i === 2 && pity && out.every(id => T.RARITY[id] === 1)) x = 0.7 + x * 0.3;
      const rarity = x < 0.7 ? 1 : x < 0.95 ? 2 : 3;
      const matches = pool.filter(k => T.RARITY[k] === rarity);
      const id = T.pick(matches.length ? matches : pool, r);
      out.push(id); pool.splice(pool.indexOf(id), 1);
    }
    return out;
  }
  function error(cards, ids) {
    if (!Array.isArray(ids) || ids.length !== 10) return '請選剛好十張牌。';
    const counts = {}, types = { atk: 0, def: 0 };
    for (const id of ids) {
      if (typeof id !== 'string' || !has(T.CARDS, id)) return '請選牌庫裡的牌。';
      counts[id] = (counts[id] || 0) + 1;
      if (!has(cards, id) || counts[id] > cards[id].n) return '同一種牌不能超過你擁有的張數。';
      types[T.CARDS[id].type]++;
    }
    if (types.def < 2) return '請至少放兩張防守牌。';
    if (types.atk < 3) return '請至少放三張攻擊牌。';
    return '';
  }
  function deckOf(H) {
    const cards = owned(H), ids = H.col.deck;
    return (error(cards, ids) ? START : ids).map(id => ({ id, up: cards[id].up }));
  }
  function setDeck(H, ids, now) {
    const msg = error(owned(H), ids);
    if (!msg) { H.col.deck = ids.slice(); H.col.deckAt = now; }
    return msg;
  }
  const catalog = keys => [...new Set(keys)].sort();
  function discover(H, run) {
    const owned = ensure(H).relics, added = (run.found || run.relics).filter(k => has(T.RELICS, k) && !owned.includes(k));
    H.relics = catalog(owned.concat(added));
    return added;
  }
  // 個人演出只在本機記一次。圖鑑和天梯另由 pack 同步。
  function milestones(H, run, b) {
    const p = H.towerStats ||= { hit: 0, schools: [], retry: {} };
    const out = { relics: discover(H, run) };
    if (run.bestHit > p.hit) out.hit = p.hit = run.bestHit;
    if (b?.over === 'win' && run.floor === 7) {
      delete p.retry[run.lesson];
      if (run.school && !p.schools.includes(run.school)) {
        p.schools.push(run.school); out.school = run.school;
      }
    }
    if (b?.over === 'lose') {
      if (run.lastMiss != null) p.retry[run.lesson] = run.lastMiss;
      const phase = run.v && T.FOES[b.foe].second && !b.phase && b.hp > 0;
      out.near = phase ? { target: 'phase', need: b.hp - Math.floor((b.max - 1) / 2) } :
        { target: b.hp ? 'win' : 'survive', need: b.hp || 1 };
    }
    return out;
  }
  function pack(H) {
    const { mem, days, best, lost, bring, daily, col, ladder } = ensure(H);
    // 畫面仍直接改 lost。每次打包只在數字改變時增加版本，歸零也算一次。
    for (const k of Object.keys(lost)) {
      const prev = col.loss[k];
      if (!prev || prev.n !== lost[k]) col.loss[k] = { rev: prev ? prev.rev + 1 : 0, n: lost[k] };
    }
    for (const k of Object.keys(col.got)) col.order[k] ??= 0;
    const { got, deck, deckAt, order, loss, seeds } = col;
    return copy({ v: 1, mem, days, best, lost, bring, daily, col: { got, deck, deckAt, order, loss, seeds }, relics: H.relics.length ? catalog(H.relics) : undefined,
      ladder: { weeks: ladder.weeks, tries: Object.keys(ladder.tries).length ? ladder.tries : undefined } });
  }
  function unpack(H, data) {
    const { mem, days, best, lost, bring, daily, col, ladder } = copy(data);
    H.relics = data.relics?.slice() || [];
    return Object.assign(H, { mem, days, best, lost, bring, daily, col, ladder });
  }
  // 固定欄位順序，避免同一份資料因 JSON 鍵順序而改變勝負。
  function stable(x) {
    if (Array.isArray(x)) return '[' + x.map(stable).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + stable(x[k])).join(',') + '}';
    return JSON.stringify(x);
  }
  const choose = (a, b, diff) => (diff || (stable(a) < stable(b) ? 1 : -1)) > 0 ? a : b;
  function union(a, b, pick) {
    const out = { ...a };
    for (const k of Object.keys(b)) out[k] = has(a, k) ? pick(a[k], b[k]) : b[k];
    return out;
  }
  function memory(a, b) {
    // 累計錯次獨立取大。保留作答當下的錯次，第三份舊存檔比較時不被累計值影響。
    const original = ({ atW, ...m }) => ({ ...m, w: atW ?? m.w });
    const x = original(a), y = original(b);
    const m = choose(x, y, (x.t || 0) - (y.t || 0) || x.d - y.d || x.w - y.w || y.b - x.b);
    const w = Math.max(a.w, b.w);
    return m.w === w ? m : { ...m, atW: m.w, w };
  }
  function dailyOf(a, b) {
    // 各自決勝。合過的進度不能再拿來決定另一欄的勝負。
    const head = ({ day, need, t, row }) => ({ day, need, t, row });
    // 未達標的連對次數和該組學習任務的時間一起選取。
    const study = x => x.tasks[1]?.id || '';
    const order = a.day - b.day || a.tasks.length - b.tasks.length || a.swap - b.swap ||
      (study(a) === study(b) ? 0 : study(a) < study(b) ? 1 : -1);
    const d = choose(head(a), head(b), order || (a.t || 0) - (b.t || 0) || a.row - b.row);
    const color = ({ hue, hueAt }) => ({ hue, hueAt });
    const h = choose(color(a), color(b), (a.hueAt || 0) - (b.hueAt || 0));
    const w = a.week > b.week ? a : b;
    const today = a.day > b.day ? a : b;
    d.swap = today.swap; d.done = today.done; d.tasks = today.tasks;
    if (a.day === b.day) {
      d.swap = a.tasks.length === b.tasks.length ? Math.max(a.swap, b.swap) : (a.tasks.length ? a : b).swap; d.done = a.done || b.done;
      // 換過任務者優先。燈不會換，完成的連對不會倒退。
      const longer = a.tasks.length > b.tasks.length ? a : b;
      d.tasks = longer.tasks.map((task, i) => {
        const x = a.tasks[i], y = b.tasks[i];
        if (!x || !y) return task;
        if (i && a.swap !== b.swap) return a.swap ? x : y;
        if (x.id !== y.id) return x.id < y.id ? x : y;
        if (x.id === 'row' && !D.full(x) && !D.full(y)) {
          return choose(x, y, (a.t || 0) - (b.t || 0) || a.row - b.row);
        }
        return { id: x.id, n: Math.max(x.n, y.n) };
      });
    }
    return { ...d, ...h, week: w.week, days: a.week === b.week ? Math.max(a.days, b.days) : w.days,
      last: Math.max(a.last, b.last), paid: Math.max(a.paid, b.paid),
      notes: Math.max(a.notes, b.notes), read: Math.max(a.read, b.read), hues: Math.max(a.hues, b.hues) };
  }
  function weekOf({ by: x, ...a }, { by: y, ...b }) {
    const w = choose(a, b, a.score - b.score || b.at - a.at);
    if (x || y) w.by = union(x || {}, y || {}, (u, v) => choose(u, v, u.score - v.score));
    return w;
  }
  function merge(a, b) {
    const x = a.col, y = b.col, deckAt = Math.max(x.deckAt, y.deckAt);
    const deck = choose(x.deck, y.deck, x.deckAt - y.deckAt);
    const got = union(x.got, y.got, (u, v) => u < v ? u : v);
    const order = union(x.order, y.order, Math.max);
    const loss = union(x.loss, y.loss, (u, v) => choose(u, v, u.rev - v.rev || v.n - u.n));
    const lost = Object.fromEntries(Object.keys(loss).map(k => [k, loss[k].n]));
    const weeks = union(a.ladder.weeks, b.ladder.weeks, weekOf);
    const tries = a.ladder.tries || b.ladder.tries ? union(a.ladder.tries || {}, b.ladder.tries || {}, Math.max) : undefined;
    const relics = a.relics || b.relics ? catalog([...(a.relics || []), ...(b.relics || [])]) : undefined;
    const seeds = x.seeds || y.seeds ? union(x.seeds || {}, y.seeds || {}, (u, v) => u < v ? u : v) : undefined;
    return copy({ v: 1, mem: union(a.mem, b.mem, (u, v) => union(u, v, memory)),
      days: union(a.days, b.days, Math.max), best: union(a.best, b.best, Math.max), lost,
      bring: union(a.bring, b.bring, (u, v) => u < v ? u : v), daily: dailyOf(a.daily, b.daily),
      col: { got, deck, deckAt, order, loss, seeds }, relics, ladder: { weeks, tries } });
  }
  const int = (x, max = 1e9, min = 0) => Number.isSafeInteger(x) && x >= min && x <= max;
  const time = x => int(x, 864e13);
  const dict = (x, ok) => !!x && Object.getPrototypeOf(x) === Object.prototype &&
    Object.keys(x).every(k => safe(k) && ok(x[k], k));
  const shape = (x, keys) => dict(x, (_, k) => keys.includes(k)) && keys.every(k => has(x, k));
  const list = (x, n, ok) => Array.isArray(x) && x.length === n && Object.keys(x).length === n &&
    Array.from(x).every(ok);
  const card = id => typeof id === 'string' && has(T.RARITY, id);
  const question = m => dict(m, (_, k) => ['b', 'w', 'd', 'hot', 't', 'atW', 'wrongDay'].includes(k)) &&
    (!has(m, 'wrongDay') || int(m.wrongDay)) && (!has(m, 't') || time(m.t)) && (!has(m, 'atW') || int(m.atW, m.w - 1)) &&
    int(m.b, 4) && int(m.w) && int(m.d) && (!has(m, 'hot') || typeof m.hot === 'boolean');
  function dailyOK(d) {
    const times = ['t', 'hueAt'].filter(k => has(d, k));
    if (!shape(d, [...Object.keys(D.fresh()), ...times]) || !times.every(k => time(d[k])) ||
        typeof d.done !== 'boolean' || !int(d.need, 2, 1) ||
        !int(d.swap, 1) || !int(d.days, 7) || !int(d.notes, D.NOTES.length) || !int(d.read, d.notes) ||
        !int(d.hues, D.HUES.length, 1) || !int(d.hue, d.hues - 1)) return false;
    if (!['day', 'last', 'paid', 'row', 'week'].every(k => int(d[k]))) return false;
    if (!d.day && list(d.tasks, 0, () => true)) return true;
    return list(d.tasks, 3, (t, i) => {
      if (!shape(t, ['id', 'n']) || typeof t.id !== 'string' || !has(D.TASKS, t.id)) return false;
      const task = D.TASKS[t.id];
      return task.kind === ['lamp', 'study', 'tower'][i] && int(t.n, task.goal);
    });
  }
  function collectionOK(c, lost) {
    const keys = ['got', 'deck', 'deckAt', 'order', 'loss'];
    if (has(c, 'seeds')) {
      keys.push('seeds');
      if (!dict(c.seeds, s => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s))) return false;
    }
    if (!shape(c, keys) || !dict(c.got, card) || !time(c.deckAt)) return false;
    if (!dict(c.order, (v, k) => has(c.got, k) && int(v)) || !Object.keys(c.got).every(k => has(c.order, k))) return false;
    if (!dict(c.loss, (v, k) => shape(v, ['n', 'rev']) && int(v.rev) && lost[k] === v.n) ||
        !Object.keys(lost).every(k => has(c.loss, k))) return false;
    // 同一領取鍵在兩台裝置選了不同牌時，保留較新的牌組，實際出戰由 deckOf 檢查持有數。
    const limits = owned({});
    for (const id of Object.keys(T.RARITY)) limits[id] = { n: 2 };
    return c.deck === null || (list(c.deck, 10, id => typeof id === 'string') && !error(limits, c.deck));
  }
  function valid(data) {
    try {
      if (!shape(data, ['v', 'mem', 'days', 'best', 'lost', 'bring', 'daily', 'col', 'ladder', ...(has(data, 'relics') ? ['relics'] : [])]) || data.v !== 1) return null;
      if (has(data, 'relics') && (!Array.isArray(data.relics) ||
          !data.relics.every((k, i, a) => typeof k === 'string' && has(T.RELICS, k) && (!i || a[i - 1] < k)))) return null;
      const week = k => String(+k) === k && int(+k, 1e7, -1e7);
      const timed = x => has(x, 'pace') ? ['pace'] : [];
      const scoreOK = x => (!has(x, 'pace') || int(x.pace, 2)) && int(x.lv, T.CFG.maxLv) &&
        int(x.score, (1000 + 100 * x.lv) * [1, 2, 5][x.pace || 0]);
      if (!dict(data.mem, m => dict(m, question)) || !dict(data.days, n => int(n)) ||
          !dict(data.best, n => int(n, T.CFG.maxLv + 1)) || !dict(data.lost, n => int(n)) ||
          !dict(data.bring, id => card(id) && T.RARITY[id] < 3) || !dailyOK(data.daily) ||
          !collectionOK(data.col, data.lost) || !shape(data.ladder, ['weeks', ...(has(data.ladder, 'tries') ? ['tries'] : [])])) return null;
      if (has(data.ladder, 'tries') && !dict(data.ladder.tries, (v, k) => week(k) && int(v))) return null;
      const ok = dict(data.ladder.weeks, (w, k) => week(k) &&
        shape(w, ['score', 'lv', 'floor', 'right', 'asked', 'at', ...timed(w), ...(has(w, 'by') ? ['by'] : [])]) && scoreOK(w) &&
        (!has(w, 'by') || dict(w.by, p => shape(p, ['score', 'lv', ...timed(p)]) && scoreOK(p) && p.score <= w.score)) &&
        int(w.floor, 8) && int(w.asked) && int(w.right, w.asked) && time(w.at));
      return ok ? copy(data) : null;
    } catch (_) { return null; }
  }
  return { START, ensure, discover, milestones, owned, claim, lampKey, clearKey, clears, seed, offer, deckOf, setDeck, pack, merge, unpack, valid };
});
