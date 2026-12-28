/* Google Classroom：把回家練習派成作業，以及讀取課程的學生與分組。
   姓名只留在記憶體，用來對座號，不寫入存檔。登入憑證也不保存。瀏覽器與 node 共用。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Classroom = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CLIENT_ID = '528665445162-50iq9e7vl3rivg8lieo1pn9ep7ja9gun.apps.googleusercontent.com'; // 部署的人可以填自己的 OAuth 用戶端 ID；留空就由老師在畫面上貼
  const MAX_SEAT = 60, MAX_TEAM = 9;
  const SCOPES = ['courses', 'rosters'].map(x => `https://www.googleapis.com/auth/classroom.${x}.readonly`).join(' ');
  const goodId = s => /^[\w-]+\.apps\.googleusercontent\.com$/.test(s);

  /* ---------- 派作業 ---------- */
  const homeURL = (base, code) => { const u = new URL('index.html', base); u.search = '?m=' + code; return u.href; };
  const shareURL = o => 'https://classroom.google.com/share?' + new URLSearchParams({ url: o.url, title: o.title, body: o.body, itemtype: 'assignment' });

  /* ---------- 名單換成座號與隊伍 ---------- */
  /* 帳號名稱裡的座號：「7年5班12號王小明」「70512王小明」「12 王小明」都是 12。 */
  function seatFrom(name) {
    const s = String(name || '').normalize('NFKC'), m = s.match(/(\d+)\s*號/), run = m ? m[1] : (s.replace(/\d+\s*[年班級屆]/g, ' ').match(/\d+/g) || []).pop();
    if (!run) return null; const n = +(run.length > 2 ? run.slice(-2) : run); return n >= 1 && n <= MAX_SEAT ? n : null;
  }
  /* 讀得出且沒有重複的照用；其餘依姓名順序補空號，並標成待確認。 */
  function seatRows(students) {
    const rows = students.map(s => ({ id: s.id, name: s.name, no: seatFrom(s.name), guess: false })), n = {};
    rows.forEach(r => { n[r.no] = (n[r.no] || 0) + 1; }); rows.forEach(r => { if (r.no && n[r.no] > 1) r.no = null; });
    const used = new Set(rows.map(r => r.no)); let next = 1;
    rows.filter(r => !r.no).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant', { numeric: true })).forEach(r => { while (used.has(next)) next++; r.no = next <= MAX_SEAT ? next : null; used.add(next); r.guess = true; });
    return rows.sort((a, b) => (a.no || 99) - (b.no || 99));
  }
  const NUM = '一二三四五六七八九十';
  const sortGroups = g => { const key = t => t.normalize('NFKC').replace(/十([一二三四五六七八九])/g, (_, c) => 11 + NUM.indexOf(c)).replace(/[一二三四五六七八九十]/g, c => 1 + NUM.indexOf(c)); return g.slice().sort((a, b) => key(a.title).localeCompare(key(b.title), 'zh-Hant', { numeric: true })); };
  /* 選用的組依序成為第 1、2… 隊。在兩組以上的人算第一個；沒有組的人補到人最少的隊。 */
  function assign(rows, groups) {
    const size = groups.map(() => 0), out = { team: {}, loose: 0, twice: 0 };
    rows.forEach(r => { const at = groups.map((g, i) => g.members.includes(r.id) ? i : -1).filter(i => i >= 0); if (at.length > 1) out.twice++; if (at.length) { out.team[r.id] = at[0] + 1; size[at[0]]++; } });
    if (groups.length) rows.forEach(r => { if (out.team[r.id]) return; const i = size.indexOf(Math.min(...size)); out.team[r.id] = i + 1; size[i]++; out.loose++; });
    return out;
  }
  /* 跨組的人都算到前面的組時，後面的組可能一個人也不剩 */
  function empty(rows, groups) { const t = Object.values(assign(rows, groups).team), g = groups.find((_, i) => !t.includes(i + 1)); return g ? `「${g.title}」的人都算在前面的組了，請取消這一組` : ''; }
  /* 座號有問題就回傳要給老師看的話 */
  function problem(rows) {
    if (rows.length < 2) return '這門課的學生不到兩人';
    const seen = new Set();
    for (const r of rows) { if (!Number.isInteger(r.no) || r.no < 1 || r.no > MAX_SEAT) return `${r.name}的座號要填 1 到 ${MAX_SEAT}`; if (seen.has(r.no)) return `${r.no} 號重複了`; seen.add(r.no); }
    return '';
  }

  /* ---------- 連線 ---------- */
  let loading = null;
  const load = () => loading || (loading = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = res;
    s.onerror = () => { loading = null; s.remove(); rej(new Error('連不上 Google，請檢查網路')); }; document.head.append(s);
  }));
  /* 要在點擊的當下呼叫，否則瀏覽器會擋登入視窗，所以 load() 要先做完。 */
  const login = id => new Promise((res, rej) => {
    const G = google.accounts.oauth2;
    G.initTokenClient({
      client_id: id, scope: SCOPES,
      callback: r => { if (r.error) return rej(new Error(r.error === 'access_denied' ? '沒有取得授權' : '登入失敗：' + r.error)); if (!G.hasGrantedAllScopes(r, ...SCOPES.split(' '))) return rej(new Error('授權時兩個項目都要勾選')); res(r.access_token); },
      error_callback: e => rej(new Error(e.type === 'popup_failed_to_open' ? '瀏覽器擋住了登入視窗，請允許彈出視窗' : e.type === 'popup_closed' ? '登入視窗關掉了' : '登入失敗'))
    }).requestAccessToken({ prompt: 'select_account' });
  });
  async function get(token, path, key, q) {
    const out = []; let page = '';
    do {
      const p = new URLSearchParams({ ...q, ...(page && { pageToken: page }) }); let r;
      try { r = await fetch(`https://classroom.googleapis.com/v1/${path}?${p}`, { headers: { Authorization: 'Bearer ' + token } }); } catch (e) { throw new Error('連不上 Google Classroom，請檢查網路'); }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { const why = JSON.stringify(d.error || ''); throw new Error(r.status === 401 ? '登入過期了，請重新登入' : /SERVICE_DISABLED|accessNotConfigured/.test(why) ? 'Google Cloud 專案還沒啟用 Classroom API' : r.status === 403 ? '沒有讀取權限，可能是學校管理員擋住了' : r.status === 429 ? 'Google 說要求太多，等一分鐘再試' : 'Google Classroom 沒有回應（' + r.status + '）'); }
      out.push(...(d[key] || [])); page = d.nextPageToken || '';
    } while (page);
    return out;
  }
  const courses = async t => (await get(t, 'courses', 'courses', { teacherId: 'me', courseStates: 'ACTIVE', pageSize: 100 })).map(c => ({ id: c.id, name: c.name + (c.section ? ' ' + c.section : '') }));
  /* 分組讀不到時仍回傳學生，原因放在 warn。 */
  async function roster(t, id) {
    const at = 'courses/' + encodeURIComponent(id), students = (await get(t, at + '/students', 'students', { pageSize: 100 })).map(s => ({ id: s.userId, name: (s.profile && s.profile.name && s.profile.name.fullName) || '未提供姓名' }));
    try {
      const g = await get(t, at + '/studentGroups', 'studentGroups', { pageSize: 75 });
      const groups = await Promise.all(g.map(async x => ({ id: x.id, title: x.title || '未命名', members: (await get(t, `${at}/studentGroups/${encodeURIComponent(x.id)}/studentGroupMembers`, 'studentGroupMembers', {})).map(m => m.userId) })));
      const here = new Set(students.map(s => s.id)); return { students, groups: sortGroups(groups.filter(x => x.members.some(m => here.has(m)))), warn: '' };
    } catch (e) { return { students, groups: [], warn: '分組讀取失敗：' + e.message }; }
  }
  return { CLIENT_ID, MAX_TEAM, goodId, homeURL, shareURL, seatFrom, seatRows, sortGroups, assign, empty, problem, load, login, courses, roster };
});
