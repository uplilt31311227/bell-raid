/* 題號沿用原題庫索引，計時只存絕對時刻（毫秒）。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Pace = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MODES = [{ name: '細讀', seconds: 0, mult: 1 }, { name: '快答', seconds: 15, mult: 2 }, { name: '秒答', seconds: 5, mult: 5 }];
  const allowed = (q, pace) => pace !== 2 || (q.o.length === 4 && q.o.reduce((n, s) => n + [...s].length, 0) <= 24);
  const filter = (qs, pace) => qs.map((_, i) => i).filter(i => allowed(qs[i], pace));
  const readMs = q => Math.round(Math.max(1, Math.min(6, [...(q.q ?? q)].length / 6)) * 1000);
  function begin(now, q, pace) {
    const ms = (MODES[pace] || MODES[0]).seconds * 1000, open = now + (ms ? readMs(q) : 0);
    return { open, due: ms ? open + ms : null, at: now };
  }
  // seen 記下見過的最晚時刻。裝置自動校時的小回撥照原時刻走，回撥超過 5 秒才算逾時。
  const slack = 5000;
  function state(x, now) {
    if (x.due == null) return 'open'; // 不限時不看時鐘
    const seen = x.seen ?? x.at;
    if (x.late || now < seen - slack) { x.late = true; return 'late'; }
    x.seen = now = Math.max(now, seen);
    if (now >= x.due) { x.late = true; return 'late'; }
    return now < x.open ? 'reading' : 'open';
  }
  function reveal(x, now) {
    if (state(x, now) === 'reading') { x.due -= x.open - x.seen; x.open = x.seen; }
    return x;
  }
  // 重進戰鬥沿用原題、選項順序與截止時刻。
  function question(b, now, qi, q, pace, ord) {
    if (!b.question) b.question = { qi, ord, clock: begin(now, q, pace) };
    return b.question;
  }
  return { MODES, allowed, filter, readMs, begin, state, reveal, question };
});
