/* 快攻：以題為單位存進度。日期用 Link.dayNo()，輪值用班級流水號，同日多場也不撞號。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'));
  else root.Rally = factory(root.Rules);
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  const plans = [4, 6, 8];
  const planOf = n => plans.includes(n) ? n : 6;
  const recent = (at, day) => Number.isInteger(at) && at <= day && day - at <= 14;
  const roster = k => k.seats.slice(0, k.size);
  const eligible = (k, day) => roster(k).filter(s => !s.absent && !s.out && recent(s.lampAt, day));
  const rank = id => ['start', 'common', 'rare', 'legend'].indexOf(R.CARDS[id]?.rar);
  function moveOf(s) {
    let best = 'strike';
    for (const { id } of s.deck) if (R.CARDS[id]?.type === 'atk' && rank(id) > rank(best)) best = id;
    return best;
  }
  function claim(k, s, day, report) {
    const id = R.ORDER[report.card - 1], got = R.claimHome(k, s, day, report.lesson, id);
    const newer = !(s.lampAt > day);
    if ('show' in report && !((s.showAt ?? s.lampAt) > day)) { s.show = report.show === true; s.showAt = day; } // 以最新的意願為準；紙本登記不動
    if (got && newer) {
      s.lampAt = day;
      s.move = id || moveOf(s);
    }
    return got;
  }

  // 兩種進度分開存。舊場次沒收兵，仍用原規則打完。
  const useFull = (full, old) => !!(full || old && (!old.ended || old.claw));
  const done = s => s.b.over || s.used >= s.plan && !s.weapon;
  const snapshot = k => JSON.stringify(k);
  const restore = json => JSON.parse(json);
  // 短劍「不畫」通常需要三次，進入兩成的那題就能揮第一刀。
  const maxHp = (plan, fin) => Math.round((fin ? (plan - 2) / (1 - R.CFG.finLine) : plan) * 22);
  function start(k, id, day, plan, fin = true, order = () => []) {
    k.rallies ||= {};
    const old = k.rallies[id];
    if (old && k.battles?.[id]?.ended) k.battles[id].moved = true; // 已經接手過的不再接一次
    if (old && !old.ended && (old.day === day || old.weapon || old.b.over)) {
      if (!old.used) old.lamps = eligible(k, day).length;
      return old;
    }
    plan = planOf(plan);
    const max = old?.b.max || maxHp(plan, fin);
    // 原規則留下的帶傷魔王，第一次改打快攻時照比例接著打
    const past = !old && k.battles?.[id], hurt = past && past.ended && !past.moved && past.b;
    if (hurt) past.moved = true; // 只接一次
    const hp = old?.b.hp || (hurt && hurt.hp > 0 && hurt.hp < hurt.max ? Math.max(1, Math.round(max * hurt.hp / hurt.max)) : max);
    return k.rallies[id] = {
      rally: true, day, plan, used: 0, shown: false, stars: [], lamps: eligible(k, day).length,
      b: { hp, max, q: 0, fin, over: false },
      order: order(), requeue: [], stats: { total: 0, right: 0, best: 0, miss: [] }
    };
  }
  function stop(k, id) {
    const s = k.rallies[id];
    if (s.b.over) {
      k.cleared[id] = (k.cleared[id] || 0) + 1;
      delete k.rallies[id];
    } else if (done(s)) s.ended = true;
  }
  function spotlight(k, s, day) {
    // 到期名額減已用次數，沒人答對就順延，每題最多一人。
    if (s.stars.length >= Math.min(3, Math.floor(s.used / 2))) return null;
    const seat = eligible(k, day).filter(x => !s.stars.includes(x.no))
      .sort((a, b) => (a.lastShow || 0) - (b.lastShow || 0) || a.no - b.no)[0];
    if (!seat) return null;
    k.showSeq = (k.showSeq || 0) + 1;
    seat.lastShow = k.showSeq;
    s.stars.push(seat.no);
    const star = { no: seat.show === true ? seat.no : null, id: Object.hasOwn(R.CARDS, seat.move) ? seat.move : moveOf(seat) };
    (s.roll ||= []).push({ seat: seat.no, id: star.id }); // 座號只存內部，顯示時再看當下同不同意
    return star;
  }
  const boost = 1.15; // 成就感靠演出，加成不決定勝負
  const damage = (n, total, star) => n && total ? Math.round((10 + 20 * n / total) * (star ? boost : 1)) : 0;
  const roll = (k, s) => (s.roll || []).map(x => ({ no: k.seats[x.seat - 1]?.show === true ? x.seat : null, id: x.id }));
  function hit(k, s, choice, day, rnd) {
    const b = s.b, ids = R.teamsOf(roster(k), k.teams).map(t => t.id), total = ids.length;
    if (!total || done(s) || s.weapon) return null;
    const half = choice === 'half', ok = half ? [] : ids.filter(i => choice === 'all' || choice.includes(i));
    const n = half ? Math.floor(total / 2) + 1 : ok.length;
    b.q = ++s.used;
    const star = n ? spotlight(k, s, day) : null;
    const raw = damage(n, total, star), dmg = R.hit(b, raw);
    s.dealt = dmg;
    if (n && R.finReady(b)) {
      // 過半只知道人數，按舉手順序指定。已在線上時，亮招加成轉給武器。
      const team = half ? 1 + Math.floor(rnd() * n) : R.pick(ok, rnd);
      const aid = n / total;
      s.weapon = { team, half, aid: star && !dmg ? (R.finBoost(aid) * boost - 1) / R.CFG.finAssist : aid };
    }
    return { n, ok, right: n * 2 >= total, star, raw, dmg };
  }
  function swing(s, power, force) {
    const before = s.b.hp, raw = R.finHit(s.b, power, force, s.weapon.aid);
    s.dealt += before - s.b.hp;
    delete s.weapon;
    return raw;
  }
  return { plans, planOf, recent, eligible, claim, useFull, done, snapshot, restore, start, stop, boost, damage, roll, hit, swing };
});
