/* 天梯：週次決定整座塔，格子各自抽獎，與戰鬥亂數分開。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./tower'), require('./save'));
  else root.Ladder = factory(root.Tower, root.Save);
})(typeof self !== 'undefined' ? self : this, function (T, Save) {
  'use strict';
  const EPOCH = Date.UTC(2026, 11, 28) / 864e5, SEASON = 6;
  const weekNo = day => Math.floor((day - EPOCH) / 7), season = week => Math.floor(week / SEASON);
  const seasonWeek = week => week - season(week) * SEASON;
  const nowWeek = () => weekNo(Math.floor((Date.now() + 288e5) / 864e5)); // 一律用臺灣時間，和資料庫規則同一刻換週
  function rng(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function weekly(week, keys, lesson) {
    const i = ((week % keys.length) + keys.length) % keys.length;
    const r = rng(week ^ 0x51ed), pool = Object.keys(T.RELICS), relic = T.pick(pool, r);
    const opening = [relic];
    for (const k of T.shuffle(pool.filter(k => k !== relic), r)) {
      const s = T.RELIC_INFO[k].school;
      if (!s || !opening.some(x => T.RELIC_INFO[x].school === s)) opening.push(k);
      if (opening.length === 3) break;
    }
    return { week, lesson: lesson == null ? keys[i] : lesson, relic, opening };
  }
  const seed = (week, tries) => Math.imul(week, 0x9e3779b9) + Math.imul(tries || 0, 0x85ebca6b);
  function newRun(week, info, lv, H, o = {}) {
    const tries = Save.ensure(H).ladder.tries?.[week] || 0, opening = info.opening || [info.relic];
    const run = T.newRun(info.lesson, lv, { retry: H.towerStats?.retry[info.lesson], ...o, deck: Save.deckOf(H), mapR: rng(week), opening,
      relic: opening.includes(o.relic) ? o.relic : opening[0], poolR: rng(seed(week, tries) + 3) });
    return Object.assign(run, { mode: 'ladder', week, tries });
  }
  function practice(key, lv, o, H, r) {
    const run = T.newRun(key, lv, { lost: Save.ensure(H).lost[key], retry: H.towerStats?.retry[key], ...o, deck: Save.deckOf(H) }, r);
    run.mode = 'practice';
    return run;
  }
  // 1 獎勵、2 奇遇、3 遺物，4 起另用一段，避免與相鄰格重疊。
  const cell = (run, kind) => rng(seed(run.week, run.tries) + run.floor * 32 + run.col * 4 + (kind < 4 ? kind : kind * 256));
  const rewards = (run, n, rare) => run.mode === 'ladder' ? T.rewards(cell(run, 1), n, rare, run) : null;
  const event = (run, kinds) => run.mode === 'ladder' ? T.pick(kinds.filter(k => !run.seen?.includes(k)), cell(run, 2)) || null : null;
  function relic(run) {
    if (run.mode !== 'ladder') return null;
    if (!run.v) return T.shuffle(Object.keys(T.RELICS).slice(0, 8), cell(run, 3)).find(k => !T.has(run, k)) || null;
    return T.relicPool(run)[0] || null;
  }
  const mult = pace => [1, 2, 5][pace] || 1;
  function score(run, won) {
    const cleared = won ? 8 : Math.max(0, run.floor), rate = run.asked ? run.right / run.asked : 0;
    const base = (cleared * 50 + 400 * rate * cleared / 8 + (won ? 200 * run.hp / run.max : 0)) * (1 + 0.1 * run.lv);
    const k = Math.min(1, Math.max(0, (rate * 10 - 4) / 3));
    return Math.round(base * (1 + (mult(run.pace) - 1) * k * cleared / 8));
  }
  const maxScore = (lv, pace) => (1000 + 100 * lv) * mult(pace);
  const counted = score => Math.min(score, 2000);
  const RANKS = ['竹簡', '木牘', '帛書', '紙卷', '線裝', '善本', '孤本', '石經'];
  const thresholds = [0, 1500, 3300, 4800, 6600, 7700, 9500, 11500]; // 用 simulate_ladder.js 校正
  function rank(points) {
    let i = 0;
    while (i + 1 < RANKS.length && points >= thresholds[i + 1]) i++;
    const next = thresholds[i + 1] ?? null;
    return { i, name: RANKS[i], at: thresholds[i], next, need: next == null ? 0 : next - points };
  }
  function weeksOf(H, s) {
    const weeks = Save.ensure(H).ladder.weeks;
    return Object.keys(weeks).filter(w => season(+w) === s).map(w => weeks[w]);
  }
  const points = (H, s) => weeksOf(H, s).reduce((sum, x) => sum + counted(x.score), 0);
  const lastRank = (H, s) => weeksOf(H, s - 1).length ? rank(points(H, s - 1)) : null;
  function record(H, run, won, currentWeek, now) {
    const value = score(run, won);
    if (run.mode !== 'ladder' || run.week !== currentWeek) return { counted: false, score: value };
    const weeks = Save.ensure(H).ladder.weeks, old = weeks[currentWeek], total = points(H, season(currentWeek));
    if (won || run.floor >= 3) {
      const tries = H.ladder.tries ||= {};
      tries[currentWeek] = Math.max(tries[currentWeek] || 0, (run.tries || 0) + 1);
    }
    const pace = run.pace || 0;
    const isBest = !old || value > old.score;
    const by = old?.by || {};
    if (!by[run.lesson] || value > by[run.lesson].score) by[run.lesson] = { score: value, lv: run.lv, pace };
    if (isBest) weeks[currentWeek] = { score: value, lv: run.lv, floor: won ? 8 : run.floor, right: run.right, asked: run.asked, at: now, pace, by };
    else old.by = by;
    const best = weeks[currentWeek].score;
    return { counted: true, score: value, best, isBest, before: rank(total), after: rank(total + counted(best) - counted(old?.score || 0)) };
  }
  const topN = size => Math.max(1, Math.floor(size * 0.3));
  return { EPOCH, SEASON, weekNo, nowWeek, season, seasonWeek, rng, cell, weekly, newRun, practice, rewards, relic, event,
    score, maxScore, record, points, RANKS, thresholds, rank, lastRank, topN };
});
