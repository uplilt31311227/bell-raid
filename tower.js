/* 書塔：單人爬塔的規則核心。瀏覽器與 node（模擬、測試）共用，不碰畫面。
   保留舊牌的回報碼編號。每回合先答一題：答對 3 點墨、答錯 2 點，所以答錯也能繼續打。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pace.js'));
  else root.Tower = factory(root.Pace);
})(typeof self !== 'undefined' ? self : this, function (Pace) {
  'use strict';
  const CFG = { hp: 42, right: 3, wrong: 2, hand: 5, floors: 8, rest: 0.35, comeback: 6, comebackMax: 3, blessing: 6, lvHp: 0.08, lvDmg: 0.06, maxLv: 10,
    bossWrong: 10, upHp: 0.015, upDmg: 0.01, goal: 10 }; // 一天答對幾題，燈就亮
  const SCHOOLS = {
    bead: { name: '連珠', text: '連對累積珠子，再一口氣打出去。', pair: ['string', 'clasp'] },
    stone: { name: '磐石', text: '留住護盾，靠反擊和崩石打倒對手。', pair: ['stack', 'echo'] },
    ink: { name: '潑墨', text: '累積墨痕，每回合穿過護甲扣血。', pair: ['dab', 'seep'] },
    quick: { name: '快筆', text: '多抽多打，越到後面出手越重。', pair: ['jot', 'rush'] }
  };
  const C = (cost, n, text, more) => ({ cost, n, text, type: 'atk', school: null, ...more });
  const CARDS = {
    strike:  C(1, [6, 9], n => `造成 ${n} 點傷害。`),
    guard:   C(1, [6, 9], n => `擋下 ${n} 點傷害。`, { type: 'def' }),
    proxy:   C(1, [50, 65], n => `敵人這回合的攻擊減少 ${n}%。`, { type: 'def' }),
    pierce:  C(1, [8, 11], n => `造成 ${n} 點傷害，穿過護甲。`),
    relay:   C(1, [6, 9], n => `造成 ${n} 點傷害。上一張也是攻擊牌時，再加 4。`),
    rescue:  C(1, [6, 8], n => `造成 ${n} 點傷害。上一題答錯、這一題答對時，變成兩倍。`),
    debut:   C(1, [7, 10], n => `造成 ${n} 點傷害。是這回合第一張牌時，再加 4。`),
    insight: C(0, [1, 2], n => `抽 ${n} 張牌。下一題刪去一個錯的選項。每回合一次。`, { type: 'def' }),
    chain:   C(1, [5, 7], n => `造成 ${n} 點傷害。每連續答對一題，再加 3（最多加 12）。`),
    cheer:   C(1, [2, 3], n => `這場戰鬥，攻擊牌的傷害都加 ${n}。用過就移除。`, { type: 'def', gone: true }),
    steady:  C(2, [10, 13], n => `造成 ${n} 點傷害，並擋下 ${n} 點傷害。`),
    chorus:  C(2, [8, 11], n => `造成 ${n} 點傷害。這場每用過一種牌，再加 2。`),
    dawn:    C(3, [30, 38], n => `造成 ${n} 點傷害。`),
    string: C(1, [7, 9], n => `造成 ${n} 傷害，得 2 珠（最多 8 顆）。`),
    clasp: C(1, [7, 10], n => `擋 ${n}，得 1 珠，連對兩題以上得 2 珠。`, { type: 'def' }),
    pour: C(2, [5, 7], n => `花光珠，每顆造成 ${n} 傷害。每回合一次。`, { once: true }),
    pearl: C(1, [1, 2], n => `這場每次答對得 ${n} 珠。用過移除。`, { type: 'def', gone: true }),
    stack: C(1, [7, 10], n => `擋 ${n}，回合結束剩餘護盾留一半（最多 20）。`, { type: 'def' }),
    echo: C(1, [5, 7], n => `擋 ${n}，敵人這回合每打一下受 3 傷害。`, { type: 'def' }),
    crumble: C(2, [0, 5], n => `造成護盾加 ${n} 傷害，護盾剩一半。燈芯的盾只防守。`),
    bedrock: C(1, [4, 6], n => `這場每回合開始擋 ${n}。用過移除。`, { type: 'def', gone: true }),
    dab: C(1, [4, 6], n => `加 ${n} 墨痕（最多 12）。`, { type: 'def' }),
    seep: C(1, [7, 9], n => `造成 ${n} 傷害，有墨痕再加 4。`),
    splash: C(2, [0, 2], n => `墨痕加倍，再加 ${n}。每回合一次。`, { type: 'def', once: true }),
    blot: C(1, [2, 3], n => `造成墨痕 ${n} 倍傷害，墨痕清空。`),
    jot: C(0, [3, 5], n => `造成 ${n} 傷害。`),
    rush: C(1, [4, 6], n => `造成 ${n} 傷害，這回合每用過一張牌加 2，最多加 10。`),
    flow: C(1, [2, 3], n => `抽 ${n} 張。每回合一次。`, { type: 'def', once: true }),
    gale: C(2, [4, 5], n => `這回合每用過一張牌（含這張）打 ${n}，最多 6 下。`)
  };
  const ORDER = Object.keys(CARDS); // 回報碼只往後加，墨團不編號
  const names = '直擊 護盾 替身 穿石 接力 補位 初聲 慧眼 連環 擂鼓 沉著 共鳴 破曉 串珠 扣環 傾珠 明珠 疊石 回音壁 崩石 磐根 點染 滲透 潑墨 化開 短札 急就 行雲 狂草'.split(' ');
  const RARITY = { pierce: 1, relay: 1, rescue: 1, debut: 1, insight: 1, chain: 2, cheer: 2, steady: 2, chorus: 3, dawn: 3 };
  const oldSchools = { chain: 'bead', guard: 'stone', steady: 'stone', proxy: 'stone', relay: 'quick', debut: 'quick', insight: 'quick', chorus: 'quick' };
  ORDER.forEach((id, i) => {
    CARDS[id].name = names[i];
    CARDS[id].school = oldSchools[id] || Object.keys(SCHOOLS)[Math.floor((i - 13) / 4)] || null;
    if (i >= 13) RARITY[id] = [1, 1, 2, 3][(i - 13) % 4];
  });
  CARDS.insight.once = true;
  CARDS.gunk = C(0, [0, 0], () => '不能使用，回合結束棄掉。', { name: '墨團', type: 'def' });
  const RELICS = {
    stone:  ['硯', '硯臺', '每場戰鬥開始時，擋下 6 點傷害。'],
    weight: ['鎮', '鎮紙', '每場戰鬥的第一回合，多抽 2 張牌。'],
    red:    ['朱', '朱筆', '答對時，直接對敵人造成 3 點傷害。'],
    cover:  ['衣', '書衣', '最大生命加 10。'],
    wick:   ['芯', '燈芯', '每次答完題，擋下 3 點傷害。'],
    shell:  ['回', '回聲貝', '每連續答對 3 題，多 1 點墨。'],
    stamp:  ['票', '舊郵票', '每打贏一場，回復 4 點生命。'],
    cutout: ['剪', '剪紙', '每回合用第三張牌時，造成 5 點傷害。'],
    bamboo: ['簡', '斷簡', '每回合少抽一張，第一張攻擊牌再打一次，傷害減半。'],
    notebook: ['簿', '錯題本', '每答錯一題記一筆，之後答對一題就用掉一筆，多 1 墨。'],
    blank: ['白', '留白', '回合結束時，每點剩墨擋 4。'],
    overnight: ['宿', '宿墨', '打贏時，一半墨痕帶到下一場。'],
    twobrush: ['雙', '雙色筆', '同回合用兩個流派的牌抽一張，每回合一次。'],
    clay: ['泥', '封泥', '每場首次答錯，連對和珠都不減。'],
    oldmap: ['圖', '舊地圖', '可走到下一層任一格，共兩次。'],
    abacus: ['珠', '算珠', '每場開始有 3 珠。'],
    tile: ['瓦', '瓦當', '回合結束，護盾留一半。'],
    pine: ['松', '松煙墨', '每次加墨痕，多加 1。'],
    rabbit: ['毫', '兔毫筆', '每回合用到第 4 張牌，多 1 墨。'],
    clepsydra: ['漏', '銅漏', '選項翻開後 8 秒內答對，多抽一張。'],
    scale: ['戥', '戥子', '答對多 1 墨，答錯失去 3 生命，最少剩 1。'],
    inkcake: ['徽', '徽墨', '攻擊牌傷害加 2，最大生命減 8。'],
    firefly: ['螢', '囊螢', '休息時，回復和磨墨兩樣都做。'],
    sealstone: ['印', '印石', '菁英和魔王開場失去一成生命。']
  };
  const info = (cat, lore, school = null) => ({ cat, school, lore });
  const RELIC_INFO = {
    stone: info('磐石', '硯臺用來研墨，也能盛墨。', 'stone'),
    weight: info('快筆', '鎮紙壓住紙角，寫字時紙張不易移動。', 'quick'),
    red: info('答題', '朱筆常用來批改文章。'),
    cover: info('防守', '書衣包在書外，保護封面。'),
    wick: info('答題', '燈芯吸起燈油，讓火焰持續燃燒。'),
    shell: info('連珠', '有些大型海螺可以吹響，用來傳遞訊號。', 'bead'),
    stamp: info('路線', '郵票是預付郵資的憑證。'),
    cutout: info('快筆', '剪紙可以做成窗花。', 'quick'),
    bamboo: info('改規則', '古人曾在竹簡上寫字，再編連成冊。'),
    notebook: info('答題', '把錯題和訂正記在一起，便於複習。'),
    blank: info('改規則', '畫中留白可以表現雲霧與水面。'),
    overnight: info('潑墨', '放過夜的墨稱為宿墨。', 'ink'),
    twobrush: info('混派', '兩種筆色可以分開標記原文與註解。'),
    clay: info('連珠', '古人用泥封住繩結，再蓋印防止私拆。', 'bead'),
    oldmap: info('路線', '地圖能幫人辨別方向和規劃路線。'),
    abacus: info('連珠', '算盤用不同檔位的算珠表示位值。', 'bead'),
    tile: info('磐石', '瓦當位在屋簷的筒瓦前端，常有紋飾。', 'stone'),
    pine: info('潑墨', '燃燒松木所得的煙灰可以製墨。', 'ink'),
    rabbit: info('快筆', '兔毫筆用兔毛製成，筆毫較硬。', 'quick'),
    clepsydra: info('答題', '漏壺利用水流計量時間。'),
    scale: info('交換', '戥子是稱量中藥等輕物的小秤。'),
    inkcake: info('交換', '徽墨因產於徽州而得名。'),
    firefly: info('路線', '囊螢的故事說車胤曾借螢光讀書。'),
    sealstone: info('攻堅', '印石可以刻成姓名章或閒章。')
  };
  /* 招式：a 攻擊、x 次數、d 護甲、s 變強、h 回復、w 讓你下回合少抽一張 */
  const FOES = {
    ink:   { name: '墨漬', hp: 28, moves: [{ a: 6 }, { a: 8 }, { d: 6, a: 4 }] },
    worm:  { name: '錯字蟲', hp: 31, moves: [{ a: 3, x: 2 }, { s: 2 }, { a: 4, x: 2 }] },
    paper: { name: '紙妖', hp: 30, moves: [{ d: 7 }, { a: 10 }, { a: 6, w: 1 }] },
    lock:  { name: '鎖書匣', hp: 54, moves: [{ a: 10 }, { d: 10, s: 1 }, { a: 14 }] },
    '08':  { name: '枯泉', hp: 96, moves: [{ a: 9 }, { h: 7, a: 5, k: 'drain08' }, { d: 10, k: 'shell08' }, { a: 16, k: 'crag08' }] },
    '09':  { name: '落瓣', hp: 96, moves: [{ a: 3, x: 3, k: 'petal09' }, { d: 8, s: 1, k: 'root09' }, { a: 4, x: 3, k: 'petal09' }, { a: 12 }] },
    '10':  { name: '褪色', hp: 98, moves: [{ a: 8, w: 1, k: 'fade10' }, { a: 11 }, { d: 9, s: 1, k: 'coat10' }, { a: 7, x: 2, k: 'hoof10' }] },
    moth: { name: '蠹魚', hp: 27, moves: [{ a: 5, g: 1 }, { a: 7 }, { a: 4, w: 1 }] },
    mirror: { name: '鏡字', hp: 30, moves: [{ t: 3, d: 4 }, { a: 9 }, { a: 5 }] },
    strip: { name: '封條', hp: 24, moves: [{ d: 10 }, { a: 7 }, { d: 6, a: 5 }] },
    gust: { name: '亂頁', hp: 29, moves: [{ a: 2, x: 3 }, { a: 3, x: 3 }, { d: 5 }] },
    candle: { name: '殘燭', hp: 34, moves: [{ a: 4, s: 1 }, { a: 5, s: 1 }] },
    screen: { name: '雙面屏風', hp: 56, moves: [{ d: 12, t: 2 }, { a: 8, x: 2 }, { a: 13 }] },
    eater: { name: '食墨獸', hp: 58, moves: [{ a: 9, e: 1 }, { h: 6, a: 6 }, { a: 13 }] },
    mute: { name: '啞鐘', hp: 60, moves: [{ d: 8 }, { c: 1 }, { a: 24 }, { a: 6 }] }
  };
  FOES['08'].second = [{ a: 12 }, { a: 8, h: 6, k: 'drain08' }, { a: 16, k: 'crag08' }];
  FOES['09'].second = [{ a: 4, x: 3, k: 'petal09' }, { a: 10, s: 1, k: 'bloom09' }, { a: 5, x: 3, k: 'petal09' }];
  FOES['10'].second = [{ a: 11, w: 1, k: 'fade10' }, { a: 7, x: 2, k: 'hoof10' }, { a: 13 }];
  const SMALL = ['ink', 'worm', 'paper', 'moth', 'mirror', 'strip', 'gust', 'candle'];
  const ELITE = ['lock', 'screen', 'eater', 'mute'];
  const AFFIXES = { thick: '厚皮', barb: '反震', hasty: '急躁', sip: '吸墨', mend: '自癒' };
  const own = (obj, id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(obj, id);
  const foeId = id => own(FOES, id) ? id : 'ink';
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const num = c => CARDS[c.id].n[c.up ? 1 : 0], text = c => CARDS[c.id].text(num(c));

  function clean(run) {
    const cards = (a, fight) => {
      for (const c of a || []) if (!own(CARDS, c.id) || (!fight && c.id === 'gunk')) c.id = 'strike';
    };
    cards(run.deck);
    for (const key of ['relics', 'opening', 'pool', 'found']) if (run[key]) run[key] = run[key].filter(k => own(RELICS, k));
    for (const row of run.map || []) for (const n of row) if (n.foe != null) n.foe = foeId(n.foe);
    const b = run.fight;
    if (b) {
      b.v ??= run.v || 0;
      b.answered ??= !b.asking;
      b.foe = foeId(b.foe);
      for (const key of ['draw', 'hand', 'disc']) cards(b[key], true);
      cards(b.reward);
    }
    cards(run.stop?.reward);
    if (run.stop?.relic && !own(RELICS, run.stop.relic)) run.stop.relic = relicPool(run)[0];
    if (run.stop?.node) run.stop.node.foe = foeId(run.stop.node.foe);
    return run;
  }
  function enemyNode(foe, r, affix = null) {
    foe = foeId(foe);
    const F = FOES[foe];
    const hp = Math.round(F.hp * (0.88 + r() * 0.24) * (affix === 'hasty' ? 0.85 : 1));
    return { foe, hp, start: Math.floor(r() * F.moves.length), affix };
  }
  // 成群的小怪。隻數由已擲出的數字推得，不多擲骰，同一週的天梯地圖才不會變。
  const packOf = (node, f) => { const n = (node.hp * 7 + node.start * 3 + f) % 6; return n < 2 ? 1 : n < 4 || f < 3 ? 2 : 3; };
  const SHARE = [0, 1, 0.62, 0.44];
  const alive = (b, hp = b.hp) => Math.ceil(hp * (b.pack || 1) / b.max);
  function makeMap(r, lesson) {
    const rows = [['fight', 'fight', 'fight'], ['fight', 'event', 'fight'], ['fight', 'rest', 'event'], ['elite', 'fight', 'event'], ['fight', 'event', 'rest'], ['elite', 'fight', 'fight'], ['rest', 'rest', 'rest'], ['boss']];
    let sixth;
    const map = rows.map((row, f) => shuffle(row, r).map((type, c) => {
      const side = c === 1 ? (r() < 0.5 ? 0 : 2) : 1;
      const node = { type, foe: null, to: f === 6 ? [0] : f === 7 ? [] : [c, side].sort() };
      if (type === 'boss') return { ...node, ...enemyNode(lesson, r), foe: null };
      if (type === 'rest' || type === 'event') return node;
      const elite = type === 'elite';
      // 第六層兩隻小怪剛好一隻有詞綴，第五層的單隻擲一次。
      let marked = elite;
      if (!elite && f === 4) marked = r() < 0.5;
      if (!elite && f === 5) marked = sixth = sixth == null ? r() < 0.5 : !sixth;
      const affix = marked ? pick(Object.keys(AFFIXES), r) : null;
      const foe = enemyNode(pick(elite ? ELITE : SMALL, r), r, affix);
      return { ...node, ...foe, pack: elite || affix || !f ? 1 : packOf(foe, f) };
    }));
    // 每個出發格都留一條可以避開詞綴的路。
    for (let f = 1; f < map.length; f++) {
      const row = map[f];
      for (const n of map[f - 1]) if (n.to.every(i => row[i].affix)) n.to.push(row.findIndex(x => !x.affix));
    }
    return map;
  }
  const has = (run, k) => run.relics.includes(k);
  const heal = (run, n) => { const o = run.hp; run.hp = Math.min(run.max, run.hp + Math.round(n)); return run.hp - o; };
  function leading(run) {
    const counts = { bead: 0, stone: 0, ink: 0, quick: 0 };
    for (const c of run.deck) { const s = CARDS[c.id]?.school; if (s && own(RARITY, c.id)) counts[s]++; } // 起始的護盾、替身人人都有，不算流派
    return Object.keys(counts).reduce((a, k) => counts[k] > counts[a] ? k : a, run.school || 'bead');
  }
  function relicOrder(run, r) {
    const pool = shuffle(Object.keys(RELICS), r), school = run.school || leading(run);
    // 最多提早一件本派遺物，第一組三件裡最多一件本派。
    const same = k => RELIC_INFO[k].school === school;
    if (r() < 0.25) pool.unshift(...pool.splice(pool.findIndex(same), 1));
    let seen = false;
    for (let i = 0; i < 3; i++) if (same(pool[i])) {
      if (seen) pool.push(...pool.splice(i--, 1));
      seen = true;
    }
    return pool;
  }
  function newRun(lesson, lv, o = {}, r = Math.random) {
    const hp = CFG.hp + CFG.comeback * Math.min(CFG.comebackMax, o.lost || 0) + (o.won ? CFG.blessing : 0);
    const deck = o.deck || ['strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard', 'proxy', pick(['pierce', 'relay', 'rescue', 'debut'], r)].map(id => ({ id, up: 0 }));
    const school = own(SCHOOLS, o.school) ? o.school : null;
    const run = clean({ v: 2, lesson, lv, hp, max: hp, school, pace: [1, 2].includes(o.pace) ? o.pace : 0,
      deck: deck.map(c => ({ ...c })), relics: [], found: [], map: makeMap(o.mapR || r, lesson), floor: -1, col: 0,
      done: true, right: 0, asked: 0, seen: [], used: [], misses: [], fixed: [], retry: o.retry ?? null });
    if (school) {
      const replaced = new Set();
      ['strike', 'guard'].forEach((id, i) => {
        let j = run.deck.findIndex(c => c.id === id);
        if (j < 0) j = run.deck.findIndex((c, k) => !replaced.has(k) && CARDS[c.id].type === CARDS[id].type);
        if (j >= 0) { run.deck[j] = { id: SCHOOLS[school].pair[i], up: 0 }; replaced.add(j); }
      });
    }
    run.ups = run.deck.filter(c => c.up).length; // 換完起手牌才算，塔裡加強的不算
    run.opening = o.opening || relicOrder(run, r).slice(0, 3);
    run.pool = relicOrder(run, o.poolR || r);
    if (run.opening.includes(o.relic)) addRelic(run, o.relic);
    return run;
  }
  const normal = run => run.floor < 0 ? run.map[0].map((_, i) => i) : run.map[run.floor][run.col].to;
  const choices = run => has(run, 'oldmap') && run.jumps ? (run.map[run.floor + 1] || []).map((_, i) => i) : normal(run);
  function move(run, col) {
    if (!choices(run).includes(col)) return null;
    if (!normal(run).includes(col)) run.jumps--;
    run.col = col;
    return run.map[++run.floor][col];
  }
  function addRelic(run, k) {
    if (!own(RELICS, k) || has(run, k)) return false;
    run.relics.push(k);
    if (!(run.found ||= []).includes(k)) run.found.push(k);
    if (k === 'cover') { run.max += 10; run.hp += 10; }
    if (k === 'inkcake') { run.max = Math.max(1, run.max - 8); run.hp = Math.min(run.hp, run.max); }
    if (k === 'oldmap') run.jumps ??= 2;
    return true;
  }
  function swapRelic(run, old, k) {
    if (!has(run, old) || !own(RELICS, k) || has(run, k)) return false;
    run.relics.splice(run.relics.indexOf(old), 1);
    if (old === 'cover') { run.max -= 10; run.hp = Math.min(run.hp, run.max); }
    if (old === 'inkcake') run.max += 8;
    return addRelic(run, k);
  }
  const relicPool = run => (run.pool || Object.keys(RELICS).slice(0, run.v ? undefined : 8)).filter(k => !has(run, k) && !run.found?.includes(k));
  function rest(run, i) {
    const both = has(run, 'firefly');
    if (both && i == null) {
      const j = run.deck.findIndex(c => !c.up && !c.loan);
      if (j >= 0) i = j;
    }
    const c = run.deck[i];
    if (i != null && (!c || c.up || c.loan)) return null;
    if (c) c.up = 1;
    return { heal: both || !c ? heal(run, run.max * CFG.rest) : 0, upgrade: c || null };
  }
  function take(run, c, i) {
    if (!own(RARITY, c?.id) || (i != null && (!run.deck[i] || run.deck[i].loan))) return false;
    if (i == null) run.deck.push({ ...c }); else run.deck[i] = { ...c };
    return true;
  }
  function rewards(r, n, rare, run, tier) {
    const pool = Object.keys(RARITY).slice(0, run && !run.v ? 10 : undefined), out = [];
    const school = run?.v ? leading(run) : null;
    while (out.length < n && pool.length) {
      const i = out.length, x = r(), lim = rare ? [0.3, 0.8] : [0.62, 0.93];
      const t = tier || (x < lim[0] ? 1 : x < lim[1] ? 2 : 3);
      const options = tier ? pool.filter(k => RARITY[k] === t) : pool;
      if (!options.length) break;
      const a = school && n >= 3 && i < 2 ? options.filter(k => {
        const s = CARDS[k].school; return i ? s && s !== school : s === school;
      }) : options;
      const b = a.length ? a : options, match = b.filter(k => RARITY[k] === t);
      const id = pick(match.length ? match : b, r);
      pool.splice(pool.indexOf(id), 1); out.push({ id, up: 0 });
    }
    return out;
  }
  function newFight(run, foe, r, node) {
    foe = foeId(foe);
    const F = FOES[foe], cell = run.map?.[run.floor]?.[run.col];
    node ||= cell && (cell.foe || run.lesson) === foe ? cell : {};
    // 帶越多加強牌出發，敵人越強，老玩家的塔才有挑戰
    const hp = Math.round((node.hp || F.hp) * (1 + (run.v ? CFG.lvHp : 0.06) * run.lv) * (1 + CFG.upHp * (run.ups || 0)));
    const affix = node.affix || null, opening = [];
    const pack = SMALL.includes(foe) && !affix && [2, 3].includes(node.pack) ? node.pack : 1;
    const seal = has(run, 'sealstone') && (ELITE.includes(foe) || F.second) ? Math.round(hp / 10) : 0;
    if (affix) opening.push({ type: 'affix', key: affix });
    if (seal) opening.push({ type: 'sealstone', dmg: seal });
    const b = { v: run.v || 0, foe, pack, hp: hp - seal, max: hp, affix, opening, eb: affix === 'thick' ? 8 : 0, es: 0, i: node.start || 0,
      draw: shuffle(run.deck, r), hand: [], disc: [], ink: 0, block: has(run, 'stone') ? 6 : 0, str: has(run, 'inkcake') ? 2 : 0,
      streak: 0, turn: 0, n: 0, used: [], last: null, half: 0, clue: false, wrong: false, answered: false, slow: 0, over: null,
      beads: has(run, 'abacus') ? 3 : 0, stain: run.carry || 0, bedrock: 0, pearl: 0, once: [], thorns: 0, drain: 0 };
    run.carry = 0;
    return b;
  }
  function intent(run, b) {
    const F = FOES[foeId(b.foe)], moves = b.phase && F.second || F.moves, m = moves[b.i % moves.length];
    const bonus = (b.affix === 'hasty' ? 2 : 0) + (run.v && F.second && b.wrong && b.answered !== false ? Math.ceil(CFG.bossWrong / (m.x || 1)) : 0); // 連擊時平均分給每一下
    const a = m.a ? Math.round((m.a * (1 + (run.v ? CFG.lvDmg : 0.045) * run.lv) * (1 + CFG.upDmg * (run.ups || 0)) + b.es + bonus) * (1 - b.half / 100)) : 0;
    // 成群時一隻打一下，倒了就少一下；連擊併進同一下。
    if (a && b.pack > 1) return { ...m, a: Math.max(1, Math.round(a * (m.x || 1) * SHARE[b.pack])), x: alive(b) };
    return { ...m, a, x: m.x || 1 };
  }
  function hurt(b, n, pierce, events, type) {
    const blocked = pierce ? 0 : Math.min(b.eb, n);
    b.eb -= blocked;
    const dmg = Math.min(b.hp, n - blocked), before = b.pack > 1 && alive(b);
    b.hp -= dmg;
    events.push({ type, dmg, blocked, hp: b.hp, eb: b.eb });
    if (before && b.hp && alive(b) < before) events.push({ type: 'fell', n: before - alive(b), left: alive(b) });
    if (!b.hp) b.over = 'win';
    else if (b.v && !b.phase && FOES[b.foe].second && 2 * b.hp < b.max) {
      b.phase = 2; b.i = 0; events.push({ type: 'phase', phase: 2 });
    }
    return dmg;
  }
  function drawN(b, n, r) {
    const start = b.hand.length;
    while (n-- > 0 && b.hand.length < 8) {
      if (!b.draw.length) { if (!b.disc.length) break; b.draw = shuffle(b.disc, r); b.disc = []; }
      b.hand.push(b.draw.pop());
    }
    return b.hand.length - start;
  }
  // 戰鬥與奇遇共用。訂正依出題前的記憶判斷。
  function grade(run, right, ctx = {}) {
    const { qi, mem, day } = ctx, old = mem?.[qi];
    const x = ctx.clock, now = ctx.now;
    const phase = x && (now == null ? 'reading' : Pace.state(x, now));
    if (phase === 'reading') return null;
    if (phase === 'late') right = false;
    run.asked++;
    if (right) run.right++;
    const out = { right, heal: 0 };
    if (qi != null && !(run.used ||= []).includes(qi)) run.used.push(qi);
    if (!run.v || qi == null) return out;
    const misses = run.misses ||= [], fixed = run.fixed ||= [];
    if (run.retry === qi) run.retry = null;
    if (!right) {
      if (!misses.includes(qi)) misses.push(qi);
      run.lastMiss = qi;
    } else {
      if ((ctx.oldWrong || (old?.w && (old.wrongDay ?? old.d) < day)) && fixed.length < 3 && !fixed.includes(qi)) {
        fixed.push(qi); out.heal = heal(run, 3);
      }
    }
    return out;
  }
  function answer(run, b, right, r, ctx = {}) {
    if (b.over) return null;
    if (b.question?.clock) ctx = { ...ctx, qi: b.question.qi, clock: b.question.clock };
    const result = grade(run, right, ctx);
    if (!result) return null;
    if (b.question?.clock) delete b.question;
    const events = b.opening || []; b.opening = [];
    right = result.right;
    if (result.heal) events.push({ type: 'correct', heal: result.heal });
    b.turn++; b.n = 0; b.last = null; b.half = 0; b.clue = false;
    b.once = []; b.school = null; b.mixed = false; b.attacked = false; b.echo = 0; b.keep = false;
    b.pending = []; b.prevWrong = b.wrong; b.wrong = !right; b.answered = true;
    if (b.turn > 1) { b.block = b.saved || 0; b.wick = b.savedWick || 0; }
    b.block += b.bedrock || 0;
    if (right) { b.streak++; b.beads = Math.min(8, (b.beads || 0) + (b.pearl || 0)); }
    else if (has(run, 'clay') && !b.clay) { b.clay = true; events.push({ type: 'clay' }); }
    else { b.streak = 0; b.beads = Math.floor((b.beads || 0) / 2); }
    b.ink = right ? CFG.right : CFG.wrong;
    if (right && has(run, 'shell') && b.streak % 3 === 0) b.ink++;
    if (right && run.misses?.length && has(run, 'notebook')) { run.misses.shift(); b.ink++; events.push({ type: 'notebook', ink: 1 }); }
    if (has(run, 'scale')) {
      if (right) b.ink++;
      else { const dmg = Math.min(3, run.hp - 1); run.hp -= dmg; events.push({ type: 'scale', dmg }); }
    }
    if (b.affix === 'sip' && b.turn % 3 === 0) { b.drain++; events.push({ type: 'sip', n: 1 }); }
    b.ink = Math.max(1, b.ink - (b.drain || 0)); b.drain = 0;
    const dmg = right && has(run, 'red') ? hurt(b, 3, false, events, 'red') : 0;
    if (has(run, 'wick') && (b.v || !right)) { const n = b.v ? 3 : 6; // 答對也擋，答錯才不會比較划算
      b.block += n; b.wick = (b.wick || 0) + n; }
    const ms = ctx.clock ? ctx.now - ctx.clock.open : ctx.ms;
    const fast = right && has(run, 'clepsydra') && ms >= 0 && ms <= 8000;
    const count = CFG.hand - b.slow + (b.turn === 1 && has(run, 'weight') ? 2 : 0) + Number(fast) - Number(has(run, 'bamboo'));
    const drawn = drawN(b, count, r); b.slow = 0;
    if (dmg) run.bestHit = Math.max(run.bestHit || 0, dmg);
    const gunk = b.hand.filter(c => c.id === 'gunk').length;
    if (gunk) events.push({ type: 'gunk', n: gunk });
    return { ...result, dmg, drawn, events };
  }
  // 預覽和演出共用算式，模擬時不建立拆項陣列。
  function power(b, c, steps) {
    const atk = CARDS[c.id].type === 'atk';
    let n = atk ? num(c) : 0;
    if (steps) steps.push({ k: 'atk', label: '底數', op: '+', n });
    if (!atk) return 0;
    function apply(k, label, v, op = '+') {
      n = op === '+' ? n + v : n * v;
      if (steps) steps.push({ k, label, op, n: v });
    }
    switch (c.id) {
      case 'relay': if (b.last === 'atk') apply('prev', '接力', 4); break;
      case 'rescue': if (b.foe && !b.v ? b.wrong : b.prevWrong && !b.wrong) apply('bolt', '補位', 2, '×'); break;
      case 'debut': if (!b.n) apply('flag', '初聲', 4); break;
      case 'chain': apply('chain', '連對', Math.min(12, 3 * b.streak)); break;
      case 'chorus': apply('all', '共鳴', 2 * b.used.length); break;
      case 'pour': apply('bead', '珠', b.beads || 0, '×'); break;
      case 'crumble': apply('shield', '護盾', Math.max(0, (b.block || 0) - (b.wick || 0))); break;
      case 'seep': if (b.stain) apply('ink', '墨痕', 4); break;
      case 'blot': apply('ink', '墨痕', b.stain || 0, '×'); break;
      case 'rush': apply('card', '用牌', Math.min(10, b.n * 2)); break;
      case 'gale': apply('card', '連擊', Math.min(6, b.n + 1), '×'); break;
    }
    if (b.str) apply('up', '攻擊加成', b.str);
    return n;
  }
  function parts(b, c) { const p = []; power(b, c, p); return p; }
  function usable(b, c) {
    if (!c || !own(CARDS, c.id)) return '找不到這張牌';
    if (b.over) return '戰鬥已結束';
    // 新版最多起手 8＋慧眼 2＋行雲 3＋雙色筆 1，舊存檔亦防抽牌循環。
    if (!b.v && b.n >= 14) return '本回合已出滿十四張';
    if (c.id === 'gunk') return '墨團不能使用';
    if (b.v !== 0 && CARDS[c.id].once && b.once?.includes(c.id)) return '這回合已用過';
    if (CARDS[c.id].cost > b.ink) return '墨不夠';
    if (b.v && (c.id === 'splash' && !b.stain && !num(c) || c.id === 'blot' && !b.stain)) return '還沒有墨痕';
    return b.v && c.id === 'pour' && !b.beads ? '還沒有珠' : '';
  }
  function play(run, b, i, r) {
    const c = b.hand[i]; if (usable(b, c)) return null;
    const id = c.id, d = CARDS[id], n = num(c), p = power(b, c);
    const events = [], beads = b.beads || 0, stain = b.stain || 0;
    const out = { card: c, dmg: 0, block: 0, drawn: 0, events };
    b.ink -= d.cost; b.hand.splice(i, 1);
    if (d.once) (b.once ||= []).push(id);
    if (['guard', 'steady', 'stack', 'echo', 'clasp'].includes(id)) { out.block = n; b.block += n; }
    if (id === 'proxy') b.half = Math.max(b.half, n);
    if (id === 'cheer') b.str += n;
    if (id === 'insight') b.clue = true;
    if (id === 'insight' || id === 'flow') out.drawn = drawN(b, n, r);
    if (id === 'string' || id === 'clasp') b.beads = Math.min(8, beads + (id === 'string' || b.streak >= 2 ? 2 : 1));
    if (id === 'pour') b.beads = 0;
    if (id === 'pearl') b.pearl += n;
    if (id === 'stack') b.keep = true;
    if (id === 'echo') b.echo = (b.echo || 0) + 3;
    if (id === 'crumble') {
      const attackShield = b.block - (b.wick || 0);
      b.block = Math.floor(b.block / 2); b.wick = b.block - Math.floor(attackShield / 2);
    }
    if (id === 'bedrock') b.bedrock += n;
    if (id === 'dab' || id === 'splash') {
      const add = n + (id === 'splash' ? stain : 0);
      if (add) b.stain = Math.min(12, stain + add + Number(has(run, 'pine')));
    }
    if (id === 'blot') b.stain = 0;
    if (d.type === 'atk') {
      const hits = id === 'gale' ? Math.min(6, b.n + 1) : 1;
      function hit(raw, source) {
        const dmg = hurt(b, raw, id === 'pierce', events, source);
        const reflect = (b.thorns || 0) + Number(b.affix === 'barb');
        if (reflect && !b.over) { // 打倒牠的那一下不受反震
          const loss = Math.min(run.hp, reflect); run.hp -= loss;
          events.push({ type: 'reflect', dmg: loss, hp: run.hp });
          if (!run.hp) b.over = 'lose';
        }
        return dmg;
      }
      for (let j = 0; j < hits && !b.over; j++) out.dmg += hit(j ? n : p - n * (hits - 1), id);
      if (!b.over && !b.attacked && has(run, 'bamboo')) out.bamboo = hit(Math.floor(p / 2), 'bamboo');
      b.attacked = true;
    }
    if (!d.gone) b.disc.push(c);
    b.last = d.type; b.n++; if (!b.used.includes(id)) b.used.push(id);
    if (b.n === 3 && has(run, 'cutout') && !b.over) out.extra = hurt(b, 5, false, events, 'cutout');
    if (b.n === 4 && has(run, 'rabbit')) { b.ink++; events.push({ type: 'rabbit', ink: 1 }); }
    if (d.school && !b.school) b.school = d.school;
    if (d.school && d.school !== b.school && !b.mixed && has(run, 'twobrush')) {
      b.mixed = true; out.drawn += drawN(b, 1, r);
    }
    out.beads = (b.beads || 0) - beads; out.stain = (b.stain || 0) - stain;
    for (const e of events) if (e.type === id || e.type === 'bamboo' || e.type === 'cutout') {
      run.bestHit = Math.max(run.bestHit || 0, e.dmg);
    }
    (b.pending ||= []).push(...events);
    return out;
  }
  function endTurn(run, b) {
    const events = b.pending || [], out = { dmg: 0, blocked: 0, heal: 0, m: {}, events, played: events.length };
    b.pending = [];
    if (b.over) return out;
    if (has(run, 'blank')) { b.block += b.ink * 4; events.push({ type: 'blank', block: b.ink * 4 }); }
    b.disc.push(...b.hand); b.hand = [];
    const m = intent(run, b), phase = b.phase; // 墨痕把魔王打進第二階段，這回合仍照預告出招
    if (b.stain) {
      hurt(b, b.stain, true, events, 'stain'); b.stain--;
      if (b.over) return out;
      if (m.a && b.pack > 1) m.x = alive(b); // 被墨痕滴倒的不再出手
    }
    b.eb = 0; b.thorns = 0;
    out.m = m; b.answered = false; // 下一招的預告不含這題的懲罰
    if (m.a) for (let k = 0; k < m.x && !b.over; k++) {
      if (k) out.m = { ...m, x: k + 1 }; else if (m.x > 1) out.m = { ...m, x: 1 };
      const blocked = Math.min(b.block, m.a), dmg = Math.min(run.hp, m.a - blocked);
      b.block -= blocked; out.blocked += blocked; run.hp -= dmg; out.dmg += dmg;
      events.push({ type: 'attack', dmg, blocked, hp: run.hp });
      if (!run.hp) b.over = 'lose';
      else if (b.echo) {
        hurt(b, b.echo, false, events, 'echo');
        if (b.pack > 1) m.x = Math.max(k + 1, alive(b)); // 剛被震倒的不再出手
      }
    }
    if (b.over) return out;
    if (m.d) b.eb = m.d;
    if (m.s) b.es += m.s;
    if (m.w) b.slow = m.w;
    if (m.g) for (let j = 0; j < m.g; j++) b.draw.push({ id: 'gunk', up: 0 });
    if (m.e) b.drain = m.e;
    if (m.t) b.thorns = m.t;
    for (const key of ['d', 's', 'w', 'g', 'e', 't', 'c']) if (m[key]) events.push({ type: key, n: m[key] });
    for (const [type, n] of [['heal', m.h], ['mend', b.affix === 'mend' ? 3 : 0]]) if (n) {
      const heal = Math.min(b.max - b.hp, n); b.hp += heal; out.heal += heal; events.push({ type, heal });
    }
    b.saved = b.keep || has(run, 'tile') ? Math.min(20, Math.floor(b.block / 2)) : 0;
    b.savedWick = Math.max(0, b.saved - Math.floor(Math.max(0, b.block - (b.wick || 0)) / 2));
    if (b.v) b.block = b.saved;
    if (phase === b.phase) b.i++;
    b.half = 0;
    return out;
  }
  function finishFight(run, b) {
    if (!b.over || b.settled) return null;
    b.settled = true;
    run.deck = run.deck.filter(c => !c.loan);
    if (b.over !== 'win') return { heal: 0 };
    if (has(run, 'overnight')) run.carry = Math.floor(b.stain / 2);
    return { heal: has(run, 'stamp') ? heal(run, 4) : 0 };
  }
  /* 能帶回教室的牌：這趟撿到的普通或稀有牌。傳說只能在課堂抽到。 */
  const takeHome = run => [...new Set(run.deck.map(c => c.id))].filter(id => RARITY[id] === 1 || RARITY[id] === 2);

  /* ---------- 記憶：每題一個熟練度 b（0–4），同一天最多升一級 ---------- */
  function learn(mem, q, right, day) {
    const m = mem[q] || (mem[q] = { b: 0, w: 0, d: 0 });
    if (m.w && m.wrongDay == null) m.wrongDay = m.d;
    if (!right) { m.b = 0; m.w++; m.wrongDay ??= day; m.d = day; m.hot = true; } else { if (m.d !== day || (!m.b && !m.hot)) m.b = Math.min(4, m.b + 1); m.d = day; delete m.hot; }
    return m;
  }
  /* 選下一題：剛錯的、班上常錯的、不熟的、很久沒看的優先。同一趟出過的題（run.used）不再出；整課都出完才從頭來。 */
  function nextQ(mem, total, o, r) {
    o = o || {}; const recent = (o.recent || []).slice(-3); let best = null, score = Infinity;
    const open = q => q >= 0 && q < total && !o.skip?.includes(q) && (!o.allowed || o.allowed.includes(q));
    let used = o.run?.used || [];
    if (used.length && !Array.from({ length: total }, (_, q) => q).some(q => open(q) && !used.includes(q))) used = [];
    const eligible = q => open(q) && !used.includes(q);
    if (o.run?.retry != null && eligible(o.run.retry)) return o.run.retry;
    for (let q = 0; q < total; q++) {
      if (recent.includes(q) || !eligible(q)) continue;
      const m = mem[q], gap = m ? o.day - m.d : 9, rest = m ? [0, 1, 3, 7, 14][m.b] : 0;
      const s = (m ? m.b * 1.5 : 1) + (m && m.hot ? -4 : 0) + (m && !m.hot && gap < rest ? 6 : 0) + (m && !m.hot && !gap ? 4 : 0) + ((o.first || []).includes(q) && !(m && !gap && !m.hot) ? -3 : 0) + r() * 2.5;
      if (s < score) { score = s; best = q; }
    }
    return best == null && recent.length ? nextQ(mem, total, { ...o, recent: [] }, r) : best;
  }
  const known = (mem, total) => { let n = 0; for (let q = 0; q < total; q++) if (mem[q] && mem[q].b >= 2) n++; return n; };
  /* 回報碼裡卡住的題：現在還錯著、錯最多次的兩題 */
  const stuck = mem => Object.keys(mem).filter(q => mem[q].w >= 2 && !mem[q].b).sort((a, b) => mem[b].w - mem[a].w).slice(0, 2).map(Number);

  return { CFG, CARDS, ORDER, RARITY, SCHOOLS, RELICS, RELIC_INFO, FOES, SMALL, ELITE, AFFIXES, alive, pick, shuffle, num, text,
    clean, newRun, leading, choices, move, has, addRelic, swapRelic, relicPool, heal, rest, take, enemyNode,
    newFight, intent, grade, answer, power, parts, usable, play, endTurn, finishFight, rewards, takeHome, learn, nextQ, known, stuck };
});
