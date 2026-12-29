/* 家裡與教室之間的短碼。沒有伺服器，所以把要傳的東西壓成 10 個字。舊版的 8 字碼仍讀得到。瀏覽器與 node 共用。
   任務碼（老師→學生）：哪一課、班級識別、班上常錯的三題、班上打贏過沒有。
   回報碼（學生→老師）：哪一課、座號、哪一天、從塔裡帶回哪張牌、最多兩題卡住的題。不含姓名。
   檢查碼只防打錯和拿錯班，不防刻意造假。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Link = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 去掉容易看錯的 0、1、I、O
  const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
  const bin = (n, w) => (n >>> 0).toString(2).padStart(w, '0').slice(-w);
  // 用檢查碼把內容打散，相鄰座號的碼才不會長得像
  const mix = (body, c) => { const k = bin(hash('k' + c), body.length > 30 ? 20 : 30) + (body.length > 30 ? bin(hash('j' + c), 20) : ''); return [...body].map((x, i) => x ^ k[i]).join(''); };
  function pack(kind, salt, fields) {
    const body = fields.map(([v, w]) => bin(v, w)).join(''), c = hash(kind + salt + body) % 1024, all = bin(c, 10) + mix(body, c);
    const s = all.match(/.{5}/g).map(x => ABC[parseInt(x, 2)]).join('');
    return s.slice(0, s.length / 2) + '-' + s.slice(s.length / 2);
  }
  const clean = s => String(s || '').normalize('NFKC').toUpperCase().replace(/[－–—]/g, '-');
  function unpack(kind, salt, code, widths) {
    const s = clean(code).replace(/[^0-9A-Z]/g, ''); if (s.length !== (widths.reduce((a, w) => a + w, 10)) / 5 || [...s].some(x => !ABC.includes(x))) return null;
    const all = [...s].map(x => bin(ABC.indexOf(x), 5)).join(''), c = parseInt(all.slice(0, 10), 2), body = mix(all.slice(10), c);
    if (hash(kind + salt + body) % 1024 !== c) return null;
    let i = 0; return widths.map(w => { const v = parseInt(body.slice(i, i + w), 2); i += w; return v; });
  }
  // 題號存 +1，0 代表沒有
  const q = (a, i) => (a && a[i] != null ? a[i] + 1 : 0), un = (...a) => a.filter(Boolean).map(x => x - 1);
  const mission = m => pack('M', '', [[m.lesson, 5], [m.salt, 8], [q(m.miss, 0), 8], [q(m.miss, 1), 8], [q(m.miss, 2), 8], [m.won ? 1 : 0, 1], [0, 2]]);
  const readMission = code => { const v = unpack('M', '', code, [5, 8, 8, 8, 8, 1, 2]) || unpack('M', '', code, [3, 8, 6, 6, 6, 1]); return v && { lesson: v[0], salt: v[1], miss: un(v[2], v[3], v[4]), won: !!v[5] }; };
  const report = r => pack('R', r.salt, [[r.lesson, 5], [r.seat, 6], [r.day % 32, 5], [r.card || 0, 4], [q(r.stuck, 0), 8], [q(r.stuck, 1), 8], [r.card >>> 4, 2], [r.show === true ? 1 : 0, 1], [(r.day >>> 5) & 1, 1]]);
  const readReport = (code, salt) => { const v = unpack('R', salt, code, [5, 6, 5, 4, 8, 8, 2, 1, 1]) || unpack('R', salt, code, [3, 6, 5, 4, 6, 6]); return v && { lesson: v[0], seat: v[1], day: v[2] + (v[8] || 0) * 32, card: v[3] + ((v[6] || 0) << 4), show: !!v[7], stuck: un(v[4], v[5]) }; };
  /* 從一大段貼上的文字裡找出像碼的字串。ABCDE-FGHJK、ABCDE FGHJK、ABCDEFGHJK 都認得，舊的 4-4 也認得。 */
  function find(text) {
    const t = clean(text), out = [], re = /[0-9A-Z]+/g, w = []; let m;
    while ((m = re.exec(t))) w.push([m[0], m.index]);
    // 兩段能不能接成一個碼：長度相同，中間只有空白或連字號
    const pair = (a, b, dash) => a && b && (a[0].length === 5 || a[0].length === 4) && b[0].length === a[0].length && (dash ? /^[ \t]?-[ \t]?$/ : /^[ \t]?-?[ \t]?$/).test(t.slice(a[1] + a[0].length, b[1]));
    for (let i = 0; i < w.length; i++) {
      const [s] = w[i], n = w[i + 1];
      if (s.length === 10 || s.length === 8) { if (!/^\d+$/.test(s)) out.push(s); } // 全是數字的是日期或電話
      else if (pair(w[i], n) && (pair(w[i], n, true) || !pair(n, w[i + 2], true))) { out.push(s + n[0]); i++; } // 前面剛好是等長的名字時，讓給後面有連字號的
    }
    return [...new Set(out.reverse())].reverse(); // 重複的留最後一次，意願以最後貼的為準
  }
  const dayNo = d => { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  /* 碼裡只有日期除以 64 的餘數，推回最近的那一天。收碼期限 14 天，舊碼再貼要隔 64 天才會撞到。 */
  const fullDay = (mod, now) => now - (((now - mod) % 64) + 64) % 64;
  return { mission, readMission, report, readReport, find, dayNo, fullDay };
});
