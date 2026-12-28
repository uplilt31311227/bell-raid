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
    return { week, lesson: lesson == null ? keys[i] : lesson, relic: T.pick(Object.keys(T.RELICS), rng(week ^ 0x51ed)) };
  }
  function newRun(week, info, lv, H) {
    const run = T.newRun(info.lesson, lv, { deck: Save.deckOf(H), mapR: rng(week) });
    T.addRelic(run, info.relic);
    return Object.assign(run, { mode: 'ladder', week });
  }
  function practice(key, lv, o, H, r) {
    const run = T.newRun(key, lv, { lost: Save.ensure(H).lost[key], ...o, deck: Save.deckOf(H) }, r);
    run.mode = 'practice';
    return run;
  }
  const cell = (run, kind) => rng(Math.imul(run.week, 0x9e3779b9) + run.floor * 32 + run.col * 4 + kind);
  const rewards = (run, n, rare) => run.mode === 'ladder' ? T.rewards(cell(run, 1), n, rare) : null;
  const event = (run, kinds) => run.mode === 'ladder' ? T.pick(kinds, cell(run, 2)) : null;
  function relic(run) {
    if (run.mode !== 'ladder') return null;
    return T.shuffle(Object.keys(T.RELICS), cell(run, 3)).find(k => !T.has(run, k)) || null;
  }
  function score(run, won) {
    const cleared = won ? 8 : run.floor, rate = run.asked ? run.right / run.asked : 0;
    return Math.round((cleared * 50 + 400 * rate * cleared / 8 + (won ? 200 * run.hp / run.max : 0)) * (1 + 0.1 * run.lv));
  }
  const maxScore = lv => Math.round(1000 * (1 + 0.1 * lv));
  const RANKS = ['竹簡', '木牘', '帛書', '紙卷', '線裝', '善本'];
  const thresholds = [0, 1500, 3300, 4800, 6600, 7700]; // 用 simulate_ladder.js 校正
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
  const points = (H, s) => weeksOf(H, s).reduce((sum, x) => sum + x.score, 0);
  const lastRank = (H, s) => weeksOf(H, s - 1).length ? rank(points(H, s - 1)) : null;
  function record(H, run, won, currentWeek, now) {
    const value = score(run, won);
    if (run.mode !== 'ladder' || run.week !== currentWeek) return { counted: false, score: value };
    const weeks = Save.ensure(H).ladder.weeks, old = weeks[currentWeek], total = points(H, season(currentWeek));
    const isBest = !old || value > old.score;
    const by = old?.by || {};
    if (!by[run.lesson] || value > by[run.lesson].score) by[run.lesson] = { score: value, lv: run.lv };
    if (isBest) weeks[currentWeek] = { score: value, lv: run.lv, floor: won ? 8 : run.floor, right: run.right, asked: run.asked, at: now, by };
    else old.by = by;
    const best = weeks[currentWeek].score;
    return { counted: true, score: value, best, isBest, before: rank(total), after: rank(total + best - (old ? old.score : 0)) };
  }
  const topN = size => Math.max(1, Math.floor(size * 0.3));
  return { EPOCH, SEASON, weekNo, nowWeek, season, seasonWeek, rng, weekly, newRun, practice, rewards, relic, event,
    score, maxScore, record, points, RANKS, thresholds, rank, lastRank, topN };
});
