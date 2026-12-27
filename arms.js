/* 最後一擊的武器與圖形辨識。大屏、手機、node（測試、模擬）共用。座標 y 向下。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Arms = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const N = 64, TAU = Math.PI * 2;
  const ring = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n * TAU));
  const star = Array.from({ length: 6 }, (_, i) => { const a = -Math.PI / 2 + i * 2 * TAU / 5; return [Math.cos(a), Math.sin(a)]; });
  /* dots：用手機時改成描點，依序碰亮 shape 的這幾點就完成（難的圖形憑感覺揮太難）。power：傷害倍率；level：難度 1–6；far：寬容度，越大越好過；shape：要畫的圖形；loop：封閉圖形，從哪裡起筆都可以；line：直線，任何方向都算 */
  const LIST = [
    { id: 'sword',  name: '短劍', power: 1,    level: 1, far: 0.95, figure: '一劃',   col: '#f7f7f2', shape: [[1, -1], [-1, 1]], line: true, tip: '劃一刀，直的、橫的、斜的都可以' },
    { id: 'axe',    name: '戰斧', power: 1.2,  level: 2, far: 0.57, figure: '勾形',   col: '#f0907a', shape: [[-0.8, -1], [0, 1], [0.8, -1]], tip: '劈下去，再提起來' },
    { id: 'ring',   name: '環刃', power: 1.4,  level: 3, far: 0.4, figure: '圓',     col: '#93c9e0', shape: ring(40, t => [Math.sin(t), -Math.cos(t)]), loop: true, tip: '繞一整圈，回到起點' },
    { id: 'hammer', name: '雷錘', power: 1.65, level: 4, far: 0.58, figure: '閃電',   col: '#f2c94c', shape: [[-0.8, -1], [0.8, -1], [-0.8, 1], [0.8, 1]], dots: [0, 1, 2, 3], tip: '橫、斜、橫，像 Z' },
    { id: 'twin',   name: '雙刃', power: 2,    level: 5, far: 0.43, figure: '橫的 8', col: '#a8d694', shape: ring(48, t => [1.3 * Math.sin(t), 0.8 * Math.sin(2 * t)]), dots: [0, 6, 18, 30, 42, 48], loop: true, tip: '左右各一圈，中間交叉' },
    { id: 'brush',  name: '大筆', power: 2.5,  level: 6, far: 0.68, figure: '五角星', col: '#ffe9a6', shape: star, dots: [0, 1, 2, 3, 4, 5], loop: true, tip: '一筆畫五條線' }
  ];
  const get = id => LIST.find(w => w.id === id) || null;

  const len = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
  /* 沿著線等距取 n 點 */
  function resample(p, n) {
    const step = len(p) / (n - 1), out = [p[0].slice()]; if (!(step > 0)) return Array.from({ length: n }, () => p[0].slice());
    let need = step;
    for (let i = 1; i < p.length; i++) {
      let [x, y] = p[i - 1]; const [X, Y] = p[i]; let d = Math.hypot(X - x, Y - y);
      while (d >= need && out.length < n) { const k = need / d; x += (X - x) * k; y += (Y - y) * k; d -= need; need = step; out.push([x, y]); }
      need -= d;
    }
    while (out.length < n) out.push(p[p.length - 1].slice());
    return out;
  }
  const smooth = p => p.map((q, i) => i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q);
  const tidy = p => resample(smooth(smooth(resample(p, N))), N); // 範例和手畫的線走同一套，尖角才不會吃虧
  const mid = p => { const x = p.reduce((a, q) => a + q[0], 0) / p.length, y = p.reduce((a, q) => a + q[1], 0) / p.length; return p.map(q => [q[0] - x, q[1] - y]); };
  const rms = p => Math.sqrt(p.reduce((a, q) => a + q[0] * q[0] + q[1] * q[1], 0) / p.length) || 1;
  const unit = p => { const q = mid(p), r = rms(q); return q.map(a => [a[0] / r, a[1] / r]); };
  const size = p => { const x = p.map(q => q[0]), y = p.map(q => q[1]); return p.length ? Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) : 0; };

  /* 每種圖形可以從不同起點、不同方向畫 */
  const cache = {};
  function variants(w) {
    if (cache[w.id]) return cache[w.id];
    const out = [], c = resample(w.shape, 201).slice(0, 200); // 封閉圖形：換起點之後才修尖角，和手畫的順序一樣
    if (w.loop) for (let k = 0; k < 200; k += 4) out.push(tidy([...c.slice(k), ...c.slice(0, k), c[k]]));
    else out.push(tidy(w.shape));
    return (cache[w.id] = out.flatMap(p => [p, p.slice().reverse()]).map(p => { const u = unit(p); return { p: u, sx: Math.sqrt(u.reduce((a, q) => a + q[0] * q[0], 0) / N), len: len(u) }; }));
  }
  /* 粗略比對：轉到最合的角度後還差多少，用來先挑出幾個可能的起點 */
  const rough = (a, v) => { let c = 0, s = 0; for (let i = 0; i < N; i += 4) { c += a[i][0] * v.p[i][0] + a[i][1] * v.p[i][1]; s += a[i][0] * v.p[i][1] - a[i][1] * v.p[i][0]; } const t = Math.max(-TILT, Math.min(TILT, Math.atan2(s, c))); return -(c * Math.cos(t) + s * Math.sin(t)); };
  const TILT = 0.52; // 歪 30 度以內不扣分
  function distance(a, v, free) {
    let c = 0, s = 0; for (let i = 0; i < N; i++) { c += a[i][0] * v.p[i][0] + a[i][1] * v.p[i][1]; s += a[i][0] * v.p[i][1] - a[i][1] * v.p[i][0]; }
    const r = Math.atan2(s, c), t = free ? r : Math.max(-TILT, Math.min(TILT, r)), C = Math.cos(t), S = Math.sin(t), q = a.map(p => [p[0] * C - p[1] * S, p[0] * S + p[1] * C]);
    // 快慢不同會讓對應點前後錯開，容許差三格
    const one = (A, B) => { let d = 0; for (let i = 0; i < N; i++) { let m = 81; const x = A[i][0], y = A[i][1], hi = Math.min(N - 1, i + 3); for (let j = Math.max(0, i - 3); j <= hi; j++) { const X = x - B[j][0], Y = y - B[j][1], z = X * X + Y * Y; if (z < m) m = z; } d += Math.sqrt(m); } return d / N; };
    return Math.max(one(q, v.p), one(v.p, q));
  }
  /* 封閉圖形常會畫過頭：後面三成裡離起點最近的地方，就當作收筆 */
  function trim(p) { const a = resample(p, 128); let k = 127, m = Math.hypot(a[127][0] - a[0][0], a[127][1] - a[0][1]); if (m < size(a) * 0.04) return p; for (let i = 126; i > 88; i--) { const d = Math.hypot(a[i][0] - a[0][0], a[i][1] - a[0][1]); if (d < m) { m = d; k = i; } } return m < size(a) * 0.3 ? a.slice(0, k + 1) : p; }
  /* ---------- 描點：手機是游標，看著大螢幕依序碰亮光點 ----------
     座標和範例一樣（最遠的點是 1）。reach：手轉多少弧度等於 1；near：離光點多近算碰到，卡住一秒後慢慢放寬到 far；edge：游標到這裡就停，往回轉馬上跟著回來 */
  const TRACE = { reach: 0.28, near: 0.34, far: 0.52, edge: 1.2, zone: 0.07, wait: 9000, long: 30000 };
  const guide = w => w.guide || (w.guide = (m => w.shape.map(q => [q[0] / m, q[1] / m]))(Math.max(...w.shape.flat().map(Math.abs))));
  const dotsOf = w => w.dots.map(i => guide(w)[i]);
  const reachOf = w => w.dots ? TRACE.reach : 0.36, zoneOf = w => w.dots ? TRACE.zone : 0.12;
  /* 點 q 到線段 ab 的距離 */
  const gap = (q, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], L = x * x + y * y, k = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / L)) : 0; return Math.hypot(q[0] - a[0] - x * k, q[1] - a[1] - y * k); };
  /* 從第 n 點起，這一小段又碰亮了幾點 */
  const touch = (d, n, a, b, near) => { while (n < d.length && gap(d[n], a, b) < (near || TRACE.near)) n++; return n; };
  /* 描完的線有多準。全部碰到至少六成，越貼著範例越高 */
  function traced(pts, w) {
    const d = dotsOf(w), g = guide(w); let n = 0; for (let i = 1; i < pts.length; i++) n = touch(d, n, pts[i - 1], pts[i], TRACE.far + 0.02);
    if (n < d.length) return 0.55 * n / d.length;
    const p = resample(pts, 120), off = p.reduce((s, q) => { let m = 9; for (let i = 1; i < g.length; i++) m = Math.min(m, gap(q, g[i - 1], g[i])); return s + m; }, 0) / 120;
    return Math.max(0.6, Math.min(1, 1 - (off - 0.05) / 0.45));
  }
  /* 手機揮的分數；air：用感應器 */
  const score = (pts, id, air) => { const w = get(id), s = similarity(pts, id); return air && w && w.dots && pts.length > 1 ? Math.max(s, traced(pts, w)) : s; };
  const NEAR = 0.05; // 平均誤差小於 NEAR 算滿分，大於武器的 far 算零分
  /* 畫出的線和武器的圖形有多像，0–1 */
  function similarity(pts, id) {
    const w = get(id); if (!w || !Array.isArray(pts) || pts.length < 2 || !(len(pts) > 0)) return 0;
    const u = unit(tidy(w.loop ? trim(pts) : pts)), L = len(u), sx = Math.sqrt(u.reduce((t, q) => t + q[0] * q[0], 0) / N); let best = 0;
    let vs = variants(w); if (w.loop) vs = vs.map(v => [rough(u, v), v]).sort((a, b) => a[0] - b[0]).slice(0, 14).map(q => q[1]);
    for (const v of vs) {
      // 揮得偏扁或偏瘦，最多修正三成
      let f = u; if (!w.line) { const k = Math.max(0.75, Math.min(1.33, (v.sx / Math.sqrt(1 - v.sx * v.sx)) / (sx / Math.sqrt(Math.max(1e-6, 1 - sx * sx))))); f = unit(u.map(q => [q[0] * k, q[1]])); }
      const r = Math.min(L / v.len, v.len / L), s = (1 - (distance(f, v, w.line) - NEAR) / (w.far - NEAR)) * (r > 0.8 ? 1 : r / 0.8); if (s > best) best = s;
    }
    return Math.min(1, best);
  }
  /* 相似度 → 打出幾成。越像差距越大，選難的圖形卻畫不像，不如選簡單的。 */
  const force = s => 0.15 + 0.85 * Math.pow(Math.max(0, Math.min(1, (s - 0.3) / 0.65)), 1.5);
  const GRADES = [[0.9, '神準'], [0.75, '漂亮'], [0.55, '命中'], [0, '擦過']];
  const grade = s => GRADES.find(g => s >= g[0])[1];

  /* 手機的方向角 → 手機三個軸在地面座標（x 東、y 北、z 上）的方向：上緣、背面、右側。 */
  function aims(alpha, beta, gamma) {
    const d = Math.PI / 180, ca = Math.cos(alpha * d), sa = Math.sin(alpha * d), cb = Math.cos(beta * d), sb = Math.sin(beta * d), cg = Math.cos(gamma * d), sg = Math.sin(gamma * d);
    const t = [-sa * cb, ca * cb, sb], b = [-(ca * sg + sa * sb * cg), -(sa * sg - ca * sb * cg), -cb * cg];
    return [t, b, [b[1] * t[2] - b[2] * t[1], b[2] * t[0] - b[0] * t[2], b[0] * t[1] - b[1] * t[0]]];
  }
  /* 起揮的瞬間，在正前方放一個水平的指標，之後跟著手機一起轉；記它左右、上下轉了多少（弧度）。
     正前方可能是上緣（像拿遙控器、握劍）或背面（像拍照，直拿橫拿都算）。兩種都記，上下揮時動得多的那個才是。
     dead：動不到這麼多就不記，手抖才不會畫進去。add(aims) 回傳 {p：目前這條線的新點, reset：換了指標，整條要重畫} */
  function tracker(first, dead) {
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], all = [0, 1].map(k => ({ k, h: Math.hypot(first[k][0], first[k][1]) })).filter(c => c.h > 0.35).sort((a, b) => b.h - a.h);
    all.forEach(c => { const f = [first[c.k][0] / c.h, first[c.k][1] / c.h, 0]; c.c = first.map(a => dot(f, a)); c.az = Math.atan2(f[1], f[0]); c.x = 0; c.lo = c.hi = 0; c.pts = [[0, 0]]; });
    let cur = all[0];
    return { get pts() { return cur.pts; }, last: first, add(a) { this.last = a;
      for (const c of all) {
        const v = [0, 1, 2].map(i => c.c[0] * a[0][i] + c.c[1] * a[1][i] + c.c[2] * a[2][i]), az = Math.atan2(v[1], v[0]); let s = az - c.az; if (s > Math.PI) s -= TAU; if (s < -Math.PI) s += TAU;
        c.az = az; c.x -= s; const y = Math.asin(Math.max(-1, Math.min(1, v[2]))); c.lo = Math.min(c.lo, y); c.hi = Math.max(c.hi, y); const e = c.pts[c.pts.length - 1]; c.nu = !dead || Math.hypot(c.x - e[0], -y - e[1]) > dead; if (c.nu) c.pts.push([c.x, -y]);
      }
      const o = all.find(c => c !== cur), reset = !!o && o.hi - o.lo > 0.08 && o.hi - o.lo > 1.7 * (cur.hi - cur.lo); if (reset) cur = o;
      return { p: reset ? cur.pts : cur.nu ? cur.pts.slice(-1) : [], reset };
    } };
  }
  const MIN = 0.2; // 揮動範圍小於約 11 度，當作沒揮

  /* 去手抖：手慢時抹平，揮快時緊跟（One Euro 濾波）。輸入輸出都是 aims */
  function steady(slow) {
    let v = null, d = null, t0 = 0; const k = (hz, dt) => 1 - Math.exp(-TAU * hz * dt);
    return (a, t) => {
      if (!v) { v = a.map(q => q.slice()); d = a.map(() => [0, 0, 0]); t0 = t; return v; } const dt = Math.min(0.1, Math.max(0.004, (t - t0) / 1000)); t0 = t;
      v = v.map((o, i) => { d[i] = d[i].map((e, j) => e + ((a[i][j] - o[j]) / dt - e) * k(1.5, dt)); const h = k((slow || 0.9) + 1.5 * Math.hypot(...d[i]), dt), q = o.map((e, j) => e + (a[i][j] - e) * h), L = Math.hypot(...q) || 1; return q.map(e => e / L); });
      return v;
    };
  }
  /* 畫出來的線再抹順一次，頭尾不動 */
  const iron = p => { for (let i = 0; i < 8; i++) p = smooth(p); return p; };
  /* 不用按住。三個明確的階段：
     calm 停穩（圓圈轉滿）→ ready 可以揮，手離開起點圓圈才開始畫 → draw 畫；停住時收招圈轉滿就定格，中途再動就取消。
     add(aims, 毫秒) 回傳：aim 還沒畫（s 階段、k 停穩進度、p 離圓心多遠）；ready；start；pt（close 收招進度，reset 整條重畫）；again 認不出來，不算數，重新停穩；done（pts）；out 太久沒動 */
  const AUTO = { good: 0.72, some: 0.35, hold: 500, zone: 0.12, still: 0.05, shut: 420, quit: 900, long: 10000, idle: 30000 };
  function catcher(id) {
    const w = get(id), clear = steady(w && w.dots ? 2.2 : 0), Z = zoneOf(w),  off = q => Math.hypot(q[0], q[1]);
    let st = 'calm', since = null, tr = null, rest = null, restT = 0, begun = 0, checked = 0, best = null, up = 0, stops = [];
    const tip = () => tr.pts[tr.pts.length - 1], anchor = (a, t) => { tr = tracker(a, 0.012); rest = [0, 0]; restT = t; };
    /* 停了多久：離上次停的地方超過 still 就重新算 */
    const held = t => { const q = tip(); if (Math.hypot(q[0] - rest[0], q[1] - rest[1]) > AUTO.still) { rest = q; restT = t; } return t - restT; };
    const calm = (a, t) => { st = 'calm'; since = t; best = null; stops = []; anchor(a, t); };
    /* 收手放下來會多出一段：去頭去尾找最像的那一段 */
    const whole = () => {
      const p = tr.pts, n = p.length; let b = best || { s: 0, pts: p }; const heads = [...new Set([0, 0.08, 0.16, 0.24, 0.32].map(k => Math.floor(n * k)).concat(stops.filter(i => i < n * 0.6)))];
      for (const i of heads) for (const k of [1, 0.92, 0.84, 0.76, 0.68, 0.6]) { const q = p.slice(i, Math.ceil(n * k)); if (size(q) < MIN) continue; const s = similarity(q, id); if (s > b.s + 0.02) b = { s, pts: q }; }
      return b;
    };
    /* 描點：游標從第一個光點出發 */
    let line = [], hit = 0, from = [0, 0], near = TRACE.near; const D = w.dots ? dotsOf(w) : null;
    const step = q => { const e = line[line.length - 1], c = v => Math.max(-TRACE.edge, Math.min(TRACE.edge, v)), n = [c(e[0] + (q[0] - from[0]) / TRACE.reach), c(e[1] + (q[1] - from[1]) / TRACE.reach)]; from = q; line.push(n); hit = touch(D, hit, e, n, near); };
    const replay = p => { line = [D[0].slice()]; hit = 1; from = p[0]; p.slice(1).forEach(step); };
    const trace = (r, h, t) => {
      const was = hit; if (!r.reset) near = Math.min(TRACE.far, TRACE.near + Math.max(0, t - up - 1000) / 1000 * 0.12); if (r.reset) { near = TRACE.near; replay(tr.pts); hit = Math.max(hit, was); } else r.p.forEach(step); if (hit > was) up = t;
      if (hit >= D.length) return end({ pts: line, s: traced(line, w) });
      // 不看光點、一口氣揮完也算
      if (h > 600 && t - checked > 200) { checked = t; best = null; const z = whole(); if (z.s > 0.72) { const m = mid(z.pts), k = 2 / size(m); return end({ pts: m.map(q => [q[0] * k, q[1] * k]), s: z.s }); } }
      if (t - up > TRACE.wait || t - begun > TRACE.long) { const small = hit < 2; calm(tr.last, t); return { e: 'again', small }; }
      return { e: 'pt', p: r.reset ? line.slice() : line.slice(line.length - r.p.length), reset: r.reset, close: 0, n: hit };
    };
    const end = b => { st = 'done'; return { e: 'done', pts: b.pts, s: b.s }; };
    return { get state() { return st; }, add(raw, t) {
      if (st === 'done' || st === 'out') return null; const a = clear(raw, t); if (since == null) calm(a, t);
      if (st === 'calm') {
        tr.add(a); const h = held(t); if (h < 20 && off(tip()) > AUTO.still) anchor(a, t); // 還在動，圓圈跟著手走
        if (h >= AUTO.hold || t - since > 4000) { st = 'ready'; since = t; anchor(a, t); return { e: 'ready' }; }
        return { e: 'aim', s: 'calm', k: h / AUTO.hold, p: [0, 0] };
      }
      const r = tr.add(a), h = held(t), p = tr.pts;
      if (st === 'ready') {
        if (t - since > AUTO.idle) { st = 'out'; return { e: 'out' }; }
        if (off(tip()) < Z) { if (h > 700 && off(tip()) > 0.03) anchor(a, t); return { e: 'aim', s: 'ready', k: 1, p: tip().slice() }; }
        // 出圈了：線從圓心開始，圈內的晃動不要
        let i = p.length - 1; while (i > 0 && off(p[i]) > 0.035) i--; p.splice(0, i); p[0] = [0, 0]; st = 'draw'; begun = checked = up = t; if (w.dots) { replay(p); return { e: 'start', p: line.slice(), n: hit }; } return { e: 'start', p: p.slice() };
      }
      if (w.dots) return trace(r, h, t);
      const back = { e: 'pt', p: r.p, reset: r.reset, close: 0 }; if (r.reset) best = null;
      const good = best && best.s >= AUTO.good, lim = good ? AUTO.shut : AUTO.quit; if (h > 140) back.close = Math.min(1, (h - 140) / (lim - 140));
      if (h < lim && t - checked < 80) return back; checked = t; const big = size(p) >= MIN;
      if (big && r.p.length || big && !best) {
        let s = similarity(p, id), q = p; for (const i of stops.slice(-2)) { const c = p.slice(i); if (size(c) > MIN && size(c) > 0.45 * size(p)) { const z = similarity(c, id); if (z > s + 0.05) { s = z; q = c; } } }
        if (!best || s > best.s + 0.005) up = t; if (!best || s >= best.s - 0.01) best = { s: Math.max(s, best ? best.s : 0), pts: q.slice() };
        if (best.s >= AUTO.good && (s < best.s - 0.08 || !w.line && t - up > (best.s > 0.9 ? 260 : 440)) || best.s >= 0.5 && s < best.s - 0.2) return end(best);
      }
      if (best && best.s >= AUTO.good && h >= AUTO.shut) return end(best);
      if (h > 280 && (!stops.length || size(p.slice(stops[stops.length - 1])) > MIN)) stops.push(p.length - 1);
      if (h >= AUTO.quit || t - begun > AUTO.long) { const b = big ? whole() : { s: 0 }; if (b.s >= AUTO.some) return end(b); calm(a, t); return { e: 'again', small: !big }; }
      return back;
    } };
  }

  /* 收到的線先檢查再用 */
  const clean = p => Array.isArray(p) ? p.slice(0, 1500).filter(q => Array.isArray(q) && q.length === 2 && q.every(v => Number.isFinite(v) && Math.abs(v) < 1e5)).map(q => [q[0], q[1]]) : [];

  const path = (w, pad) => { const m = Math.max(...w.shape.flat().map(Math.abs)), k = (50 - (pad || 10)) / m; return w.shape.map((q, i) => (i ? 'L' : 'M') + (50 + q[0] * k).toFixed(1) + ' ' + (50 + q[1] * k).toFixed(1)).join(''); };
  const icon = w => `<svg class="sh" viewBox="0 0 100 100" aria-hidden="true"><path d="${path(w, 14)}" fill="none" stroke="currentColor" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></svg>`;

  /* 畫板：底下是圖形範例和跑動的光點，上面是畫出來的線。o.done(pts)：手指或滑鼠畫完；o.start()：開始畫。 */
  function Pad(cv, o) {
    o = o || {}; const c = cv.getContext('2d'); let w = LIST[0], raw = [], live = false, box = null, id = null, off = false, aim = null, lit = 0, litAt = 0, shut = 0, done = 0; const t0 = performance.now();
    const fit = () => { const r = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); } c.setTransform(r, 0, 0, r, 0, 0); return [W, H]; };
    const line = p => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); };
    /* 感應器的線：從範例的起點出發，大小固定；快出框才縮。定格後置中，和範例疊在一起比 */
    const soft = p => { if (p.length < 3) return line(p); c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); c.lineTo(...p[p.length - 1]); c.stroke(); };
    const place = (W, H, S, g) => {
      if (box === 'px') return raw; if (w.dots) return smooth(raw).map(q => [W / 2 + q[0] * S, H / 2 + q[1] * S]); const REACH = reachOf(w), b = q => { const x = q.map(e => e[0]), y = q.map(e => e[1]); return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; };
      if (done) { const [l, r, u, d] = b(raw), k = S * 2 / Math.max(r - l, d - u, 0.01); return iron(raw).map(q => [W / 2 + (q[0] - (l + r) / 2) * k, H / 2 + (q[1] - (u + d) / 2) * k]); }
      const v = iron(raw), p = v.map(q => [g[0] + (q[0] - raw[0][0]) * S / REACH, g[1] + (q[1] - raw[0][1]) * S / REACH]), [l, r, u, d] = b(p), m = S * 0.2, k = Math.min(1, (W - 2 * m) / (r - l || 1), (H - 2 * m) / (d - u || 1)), sh = (lo, hi, L) => Math.max(m - lo * k, Math.min(L - m - hi * k, 0));
      return p.map(q => [q[0] * k + sh(l, r, W), q[1] * k + sh(u, d, H)]);
    };
    const circle = (x, y, r, k) => { c.beginPath(); c.arc(x, y, Math.max(1, r), -Math.PI / 2, -Math.PI / 2 + TAU * k); c.stroke(); };
    function draw() {
      if (off || !cv.isConnected) return; const [W, H] = fit(), S = Math.min(W, H) * 0.36, m = Math.max(...w.shape.flat().map(Math.abs)); c.clearRect(0, 0, W, H); c.lineJoin = c.lineCap = 'round';
      const g = resample(w.shape, 90).map(q => [W / 2 + q[0] / m * S, H / 2 + q[1] / m * S]), k = (performance.now() - t0) / 1900 % 1.25;
      c.globalAlpha = raw.length && !done ? 0.3 : 0.42; c.strokeStyle = w.col; c.lineWidth = S * 0.09; c.setLineDash([S * 0.02, S * 0.17]); line(g); c.setLineDash([]);
      if (!raw.length && !(aim && aim.s === 'calm')) { const i = Math.min(89, Math.floor(k * 90)); c.globalAlpha = aim ? 0.5 : 0.9; c.lineWidth = S * 0.05; line(g.slice(Math.max(0, i - 16), i + 1)); c.fillStyle = '#fffdf4'; c.beginPath(); c.arc(...g[i], S * 0.06, 0, TAU); c.fill(); }
      if (w.dots && box !== 'px' && (aim || raw.length) && !done) { // 光點：碰過的變實心，下一個會閃
        const n = raw.length ? lit : 1; c.textAlign = 'center'; c.textBaseline = 'middle'; const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.1, D = dotsOf(w);
        D.forEach((q, i) => { if (i !== n && D.some((z, j) => j !== i && same(z, q) && (j === n || j > i && n > i))) return; // 同一個位置只畫接下來要碰的那個
          const x = W / 2 + q[0] * S, y = H / 2 + q[1] * S, on = i < n, next = i === n, pop = on && i === n - 1 ? Math.max(0, 1 - (performance.now() - litAt) / 300) : 0, R = S * (next ? 0.17 + 0.03 * Math.sin(performance.now() / 130) : 0.11 + 0.12 * pop);
          c.globalAlpha = next || on ? 1 : 0.55; c.fillStyle = on ? w.col : '#10211b'; c.strokeStyle = next ? '#fffdf4' : w.col; c.lineWidth = S * (next ? 0.05 : 0.025); c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); c.stroke();
          if (!on) { c.fillStyle = next ? '#fffdf4' : w.col; c.font = `900 ${Math.round(S * (next ? 0.2 : 0.14))}px sans-serif`; c.fillText(i + 1, x, y + S * 0.01); } });
      }
      if (raw.length) {
        const p = place(W, H, S, g[0]), e = p[p.length - 1], glow = done ? Math.max(0, 1 - (performance.now() - done) / 500) : 0; c.strokeStyle = w.col; c.globalAlpha = 0.3 + 0.5 * glow; c.lineWidth = S * (0.16 + 0.2 * glow); soft(p); c.globalAlpha = 1; c.lineWidth = S * 0.06; soft(p); c.strokeStyle = '#fffdf4'; c.lineWidth = S * 0.022; soft(p);
        if (box === 'air' && !done) { c.fillStyle = '#fffdf4'; c.beginPath(); c.arc(...e, S * 0.055, 0, TAU); c.fill(); if (shut > 0) { c.lineWidth = S * 0.05; c.strokeStyle = '#7fd08a'; circle(...e, S * 0.17, shut); } }
      } else if (aim) { // 起點圓圈：停穩時轉滿，變綠就可以揮
        const go = aim.s === 'ready', [x, y] = g[0], REACH = reachOf(w), R = S * zoneOf(w) / REACH; c.globalAlpha = 0.35; c.lineWidth = S * 0.03; c.strokeStyle = '#fffdf4'; circle(x, y, R, 1); c.globalAlpha = 1; c.lineWidth = S * 0.06; c.strokeStyle = go ? '#7fd08a' : '#f2c94c'; circle(x, y, R * (go ? 1 + 0.06 * Math.sin(performance.now() / 120) : 1), aim.k);
        c.fillStyle = '#fffdf4'; c.beginPath(); c.arc(x + aim.p[0] * S / REACH, y + aim.p[1] * S / REACH, S * 0.07, 0, TAU); c.fill();
      }
      c.globalAlpha = 1; requestAnimationFrame(draw);
    }
    const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.clientWidth / r.width, (e.clientY - r.top) * cv.clientHeight / r.height]; };
    const api = {
      set: x => { w = x; api.clear(); }, clear: () => { if (id == null) { raw = []; box = null; aim = null; shut = done = 0; } }, stop: () => { off = true; },
      feed: p => { if (box !== 'air') { raw = []; box = 'air'; } raw.push(...p); if (raw.length > 1500) raw.splice(0, raw.length - 1500); }, begin: () => { raw = []; box = 'air'; id = null; aim = null; shut = done = 0; lit = 1; }, step: n => { if (n > lit) litAt = performance.now(); lit = n; },
      aim: x => { if (id != null) return; raw = []; box = null; done = shut = 0; aim = x; }, close: k => { shut = k; }, finish: (p, a) => { api.begin(); if (w.dots && a === 0) { const m = mid(p), k = 2 / size(m); p = m.map(q => [q[0] * k, q[1] * k]); } raw = p.slice(); done = performance.now(); }, get points() { return raw; }, get size() { return [cv.clientWidth, cv.clientHeight]; }
    };
    if (o.done) {
      cv.onpointerdown = e => { if (e.button || id != null || (o.ok && !o.ok())) return; e.preventDefault(); id = e.pointerId; cv.setPointerCapture(id); raw = [at(e)]; box = 'px'; aim = null; shut = done = 0; if (o.start) o.start(); };
      cv.onpointermove = e => { if (e.pointerId !== id) return; (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach(x => raw.push(at(x))); if (!raw.length) raw.push(at(e)); };
      cv.onpointerup = cv.onpointercancel = e => { if (e.pointerId !== id) return; id = null; const p = raw; if (e.type === 'pointercancel' || size(p) < Math.min(cv.clientWidth, cv.clientHeight) * 0.18) { raw = []; if (o.small && e.type !== 'pointercancel') o.small(); return; } o.done(p); };
    }
    draw(); return api;
  }

  return { LIST, get, N, resample, len, size, similarity, score, guide, dotsOf, TRACE, force, grade, aims, tracker, catcher, steady, iron, MIN, clean, path, icon, Pad };
});
