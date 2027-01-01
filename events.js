/* 奇遇進度全部留在 run.stop。等畫面選完，再送回 resolve。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./tower'), require('./pace'));
  else root.Events = factory(root.Tower, root.Pace);
})(typeof self !== 'undefined' ? self : this, function (T, Pace) {
  'use strict';
  // 依左右或上下順序組合，第一字為答案，出題時再洗牌。
  const GLYPHS = [
    ['日', '月', '明朋昌晴'], ['木', '木', '林森休村'], ['禾', '火', '秋秒香和'],
    ['女', '子', '好媽妹姓'], ['口', '鳥', '鳴鴨喝唱'], ['木', '目', '相想箱林'],
    ['山', '石', '岩炭岸峽'], ['門', '口', '問間聞閃'], ['門', '日', '間問暗閒'],
    ['田', '力', '男思界勇'], ['人', '木', '休林村們'], ['白', '水', '泉源原湖'],
    ['女', '馬', '媽好碼嗎'], ['口', '馬', '嗎媽鳴騎'], ['雨', '田', '雷雪雲電'],
    ['門', '心', '悶閃聞間']
  ].map(([x, y, chars]) => ({ q: `「${x}」和「${y}」合起來是哪個字？`, o: [...chars], a: 0 }));
  const opt = (id, label, effect, disabled = false) => ({ id, label, effect, disabled });
  const permanent = run => run.deck.filter(c => !c.loan);
  const upgrades = run => permanent(run).filter(c => !c.up);
  const remove = run => opt('remove', '移除', '移除一張牌，至少留九張', permanent(run).length <= 9);
  const upgrade = run => opt('upgrade', '補上一筆', '加強一張牌', !upgrades(run).length);
  const EVENTS = {};
  function define(id, title, text, options) {
    EVENTS[id] = { id, title, text, options,
      apply: (run, choice, r, ctx) => apply(run, id, choice, r, ctx), resolve };
  }
  define('page', '缺字的書頁', '把空白的地方補起來。', () => [opt('quiz', '看題目', '答對選一張好牌')]);
  define('box', '卡住的抽屜', '抽屜裡有東西在滾動。', run => [
    opt('open', '用力拉開', '失去 6 生命，得到一件遺物', run.hp <= 6 || !T.relicPool(run).length), opt('leave', '不拉', '回 5 生命')]);
  define('wall', '寫滿筆記的牆', '還有一小塊地方。', run => [remove(run), upgrade(run)]);
  define('riddle', '三道燈謎', '每答對一題多回 6 生命，答錯領已累積的一半。', run => [
    opt('quiz', '猜燈謎', '最多三題'), run.stop?.level ? opt('stop', '收下離開', `回 ${run.stop.level * 6} 生命`) : opt('stop', '不猜了', '直接離開')]);
  define('again', '舊錯重逢', '翻到上回寫錯的地方。', () => [opt('quiz', '再試一次', '答對最大生命加 4')]);
  define('glyph', '拼字匠', '把兩個部件拼成一個字。', () => [opt('quiz', '拼字', '答對加強一張牌')]);
  define('pool', '墨池', '墨池邊放著一張吸墨紙。', run => [
    opt('dip', '浸墨', '失去 7 生命，隨機加強兩張牌', upgrades(run).length < 2), opt('wash', '洗手', '回 4 生命')]);
  define('copyist', '抄書人', '他願意替你改動書稿。', run => [opt('copy', '抄一份', '複製一張牌'), remove(run)]);
  define('swap', '換物的旅人', '旅人攤開包袱。', run => [
    opt('swap', '交換', '拿一件遺物換另一件', !run.relics.length || !T.relicPool(run).length), opt('refuse', '拒絕', '得到一張普通牌')]);
  define('tea', '茶攤', '桌上有兩壺茶。', () => [opt('heal', '喝熱茶', '回三成生命'), opt('max', '喝涼茶', '最大生命加 3')]);
  define('borrow', '借書證', '書架上有珍貴的藏本。', () => [
    opt('loan', '借閱', '借一張傳說牌，下場戰鬥後歸還'), opt('rare', '買下', '失去 5 生命，得到一張稀有牌')]);
  define('doors', '兩扇門', '左邊有腳步聲，右邊有燈光。', run => [
    opt('left', '走左邊', '打敗帶詞綴的小怪，得到一件遺物', !T.relicPool(run).length), opt('right', '走右邊', '回 6 生命')]);
  const ids = Object.keys(EVENTS);
  function start(run, r, id) {
    if (run.stop) {
      const s = run.stop;
      if (!s.need && !s.done) {
        s.need = s.reward ? 'reward' : s.question ? 'quiz' : 'choice';
        if (s.question) s.qi = s.question.qi;
      }
      return s;
    }
    const seen = run.seen ||= [], pool = ids.slice(0, run.v ? ids.length : 3).filter(k => !seen.includes(k));
    id ??= T.pick(pool, r);
    if (!pool.includes(id)) return null;
    seen.push(id);
    return run.stop = { kind: id, need: 'choice', level: 0 };
  }
  function done(s, result = {}) {
    s.need = null; s.done = true; s.result = result;
    return { done: true, ...result };
  }
  function quiz(run, s, r, ctx) {
    s.need = 'quiz';
    if (s.kind === 'glyph') {
      const q = T.pick(GLYPHS, r), o = T.shuffle(q.o, r);
      s.q = { q: q.q, o, a: o.indexOf(q.o[q.a]) };
    } else if (ctx.qs) {
      const allowed = Pace.filter(ctx.qs, run.pace), mem = ctx.mem || {};
      s.before ||= (ctx.recent || []).slice(-3); // 進奇遇前剛出過的題
      const recent = [...s.before, ...s.recent || []], wrong = allowed.filter(i => mem[i]?.w && !run.used?.includes(i) && !recent.slice(-3).includes(i));
      s.qi = s.kind === 'again' && wrong.length ? T.pick(wrong, r) :
        T.nextQ(mem, ctx.qs.length, { ...ctx, recent, run, allowed }, r);
      if (s.qi == null) return done(s, { empty: true });
      s.q = ctx.qs[s.qi];
      (s.recent ||= []).push(s.qi);
    }
    if (s.q && ctx.now != null) s.clock = Pace.begin(ctx.now, s.q, run.pace);
    return s;
  }
  function apply(run, kind, id, r, ctx = {}) {
    const s = start(run, r, kind);
    if (!s || s.kind !== kind || s.need !== 'choice') return null;
    const o = EVENTS[kind].options(run).find(x => x.id === id);
    if (!o || o.disabled) return null;
    s.action = id;
    const pay = n => { const cost = Math.min(run.hp - 1, n); run.hp -= cost; return cost; };
    switch (id) {
      case 'quiz': return quiz(run, s, r, ctx);
      case 'stop': return done(s, { heal: T.heal(run, s.level * 6) });
      case 'open': {
        const cost = pay(6), relic = T.relicPool(run)[0]; T.addRelic(run, relic);
        return done(s, { relic, cost });
      }
      case 'leave': case 'wash': case 'heal': case 'right':
        return done(s, { heal: T.heal(run, { leave: 5, wash: 4, heal: run.max * 0.3, right: 6 }[id]) });
      case 'max': run.max += 3; return done(s, { max: 3 });
      case 'dip': {
        const cards = T.shuffle(upgrades(run), r).slice(0, 2);
        for (const c of cards) c.up = 1;
        return done(s, { cards, cost: pay(7) });
      }
      case 'copy': case 'remove': s.need = 'pickCard'; break;
      case 'upgrade': s.need = 'upgrade'; break;
      case 'swap': s.need = 'relicSwap'; s.relic = T.relicPool(run)[0]; break;
      case 'refuse': case 'loan': case 'rare':
        s.need = 'reward'; s.reward = T.rewards(r, 3, false, run, { refuse: 1, rare: 2, loan: 3 }[id]); break;
      case 'left':
        s.need = 'fight'; s.node = T.enemyNode(T.pick(T.SMALL, r), r, T.pick(Object.keys(T.AFFIXES), r)); break;
    }
    return s;
  }
  function resolve(run, value, r, ctx = {}) {
    const s = run.stop;
    if (!s || s.done) return null;
    switch (s.need) {
      case 'choice': return apply(run, s.kind, value, r, ctx);
      case 'quiz': {
        if (s.clock && (ctx.now == null || Pace.state(s.clock, ctx.now) === 'reading')) return null;
        const ok = typeof value === 'boolean' ? value : s.q && value === s.q.a;
        const result = T.grade(run, !!ok, { ...ctx, qi: s.qi ?? ctx.qi, clock: s.clock || ctx.clock });
        if (!result) return null;
        s.answer = result;
        delete s.clock; delete s.q; delete s.qi;
        if (s.kind === 'riddle') {
          if (!result.right || ++s.level === 3) return done(s, { heal: T.heal(run, s.level * (result.right ? 6 : 3)) });
          s.need = 'choice'; return s;
        }
        if (!result.right) return done(s, { right: false });
        if (s.kind === 'again') { run.max += 4; return done(s, { max: 4 }); }
        if (s.kind === 'glyph') {
          if (!upgrades(run).length) return done(s, { right: true });
          s.need = 'upgrade';
        } else { s.need = 'reward'; s.reward = T.rewards(r, 3, true, run); }
        return s;
      }
      case 'pickCard': case 'upgrade': {
        const c = run.deck[value];
        if (!Number.isInteger(value) || !c || c.loan) return null;
        if (s.need === 'upgrade') { if (c.up) return null; c.up = 1; }
        else if (s.action === 'copy') run.deck.push({ ...c });
        else if (permanent(run).length > 9) run.deck.splice(value, 1);
        else return null;
        return done(s, { card: c });
      }
      case 'reward': {
        if (value === -1) return done(s);
        if (!Number.isInteger(value) || !s.reward[value]) return null;
        const card = { ...s.reward[value] };
        if (s.action === 'loan') card.loan = true;
        if (!T.take(run, card, card.loan ? null : ctx.replace)) return null;
        const cost = s.action === 'rare' ? Math.min(run.hp - 1, 5) : 0;
        run.hp -= cost;
        return done(s, { card, cost });
      }
      case 'relicSwap':
        return T.swapRelic(run, value, s.relic) ? done(s, { relic: s.relic }) : null;
      case 'fight': {
        if (!value) return done(s, { won: false });
        const relic = T.relicPool(run)[0]; T.addRelic(run, relic);
        return done(s, { won: true, relic });
      }
      default: return null;
    }
  }
  return { EVENTS, ids, GLYPHS, start, apply, resolve };
});
