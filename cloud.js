/* 學生帳號與雲端存檔。登入只取 Google 帳號編號，用來對老師同步的名單；不讀也不存姓名、電子郵件。
   window.CLOUD 是 null 時 Cloud.on 為 false，其他檔案照本機模式走。畫面不在這裡。
   誰能讀寫什麼由 cloud/firestore.rules 把關，這裡的檢查只是為了給看得懂的訊息。 */
(function () {
  'use strict';
  const V = '13.5.1', CDN = `https://www.gstatic.com/firebasejs/${V}/firebase-`, C = window.CLOUD;
  const Cloud = window.Cloud = { on: !!(C && C.apiKey && /^https?:$/.test(location.protocol)), user: null, seat: 0, cid: '', klass: null };
  const no = msg => { const e = new Error(msg); e.plain = true; return e; };
  const TEXT = {
    'auth/popup-blocked': '瀏覽器擋住了登入視窗，請允許彈出視窗', 'auth/popup-closed-by-user': '登入視窗關掉了', 'auth/cancelled-popup-request': '登入視窗關掉了',
    'auth/admin-restricted-operation': '學校管理員還沒允許這個程式，請告訴老師', 'auth/user-disabled': '這個帳號停用了，請告訴老師', 'auth/unauthorized-domain': '這個網址還沒加進 Firebase 的授權網域',
    'auth/network-request-failed': '連不上網路', unavailable: '連不上網路', 'permission-denied': '沒有權限，請重新登入再試', 'resource-exhausted': '今天的雲端用量滿了，紀錄先留在這台裝置'
  };
  const say = e => e.plain ? e : no(TEXT[e.code] || '雲端沒有回應，紀錄先留在這台裝置');
  const guard = f => async (...a) => { if (!Cloud.on) throw no('這一版沒有開啟帳號功能'); try { await load(); return await f(...a); } catch (e) { if (!e.plain) console.warn('cloud', e.code || e.message); throw say(e); } };

  /* ---------- 載入 ---------- */
  let A, F, auth, db, loading = null, gen = 0, owner = ''; // gen：換一次帳號加一，舊帳號晚到的回應就作廢
  const load = () => loading || (loading = (async () => {
    const [app, a, f] = await Promise.all(['app', 'auth', 'firestore-lite'].map(x => import(`${CDN}${x}.js`))), fb = app.initializeApp(C); A = a; F = f;
    auth = A.getAuth(fb); auth.languageCode = 'zh-TW'; db = F.getFirestore(fb);
    if (C.emulator) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8085); }
    await auth.authStateReady(); await who(auth.currentUser);
    // 另一個分頁換了帳號：通知畫面重新載入
    A.onAuthStateChanged(auth, u => { if (!busy && (u ? u.uid : '') !== (Cloud.user ? Cloud.user.uid : '')) { clear(); dispatchEvent(new Event('cloud-user')); } });
  })().catch(e => { loading = null; throw e.code ? e : no('連不上 Google，請檢查網路'); }));
  const doc = (...p) => F.doc(db, ...p.map(String)), data = async r => { const s = await F.getDoc(r); return s.exists() ? s.data() : null; };
  /* 帳號編號以登入憑證為準，和規則看到的是同一個 */
  let busy = false;
  const clear = () => { gen++; Cloud.user = null; Cloud.seat = 0; Cloud.cid = ''; Cloud.klass = null; owner = ''; };
  async function who(u) {
    if (!u) { clear(); return null; }
    if (!Cloud.user || Cloud.user.uid !== u.uid) clear();
    const t = await A.getIdTokenResult(u), ids = ((t.claims.firebase || {}).identities || {})['google.com'];
    if (!ids) throw no('請用學校的 Google 帳號登入'); return (Cloud.user = { uid: u.uid, gid: ids[0] });
  }

  /* ---------- 登入 ---------- */
  Cloud.init = guard(async () => { if (Cloud.user) await place(); return Cloud.user; });
  /* 要在點擊的當下呼叫，瀏覽器才不會擋視窗，所以先做完 init()。 */
  Cloud.login = guard(async () => {
    if (/\bLine\/|FBAN|FBAV|Instagram/.test(navigator.userAgent)) throw no('請改用 Chrome 或 Safari 開啟，再登入');
    const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    busy = true; try { await who((await A.signInWithPopup(auth, p)).user); } finally { busy = false; } await place(); return Cloud.user;
  });
  Cloud.logout = guard(async () => { clear(); busy = true; try { await A.signOut(auth); } finally { busy = false; } });
  /* 我在哪一班、幾號。老師還沒同步名單時，座號是 0。 */
  async function place() {
    const g = gen, r = await data(doc('roster', Cloud.user.gid)), k = r ? await data(doc('classes', r.cid)) : null; if (g !== gen) throw no('帳號已經換了');
    Cloud.seat = r ? r.no : 0; Cloud.cid = r ? r.cid : ''; owner = r ? r.owner : ''; Cloud.klass = k;
  }
  Cloud.refresh = guard(async () => { if (Cloud.user) await place(); return Cloud.klass; });
  const student = () => { if (!Cloud.user) throw no('請先登入'); if (!Cloud.seat) throw no('老師的名單裡還沒有你的帳號，請告訴老師'); };

  /* ---------- 學生 ---------- */
  /* 讀雲端、合併、寫回，一次做完。兩台裝置同時存也不會互相蓋掉。回傳合併後的資料。 */
  Cloud.sync = guard(async local => {
    student(); if (!window.Save.valid(local)) throw no('這台裝置的紀錄讀不出來，沒有同步'); const ref = doc('saves', Cloud.user.gid), at = { owner, cid: Cloud.cid }, g = gen;
    const res = await F.runTransaction(db, async t => {
      const s = await t.get(ref); let old = null, out = local, was = '';
      if (s.exists()) {
        was = s.data().data; try { old = window.Save.valid(JSON.parse(was)); } catch (e) { /* 往下一起處理 */ }
        if (!old) throw no('雲端的紀錄可能是較新的版本，請重新整理頁面'); // 讀不懂就不要蓋掉
        out = window.Save.merge(old, local);
      }
      const text = JSON.stringify(out); if (text !== was || s.data().cid !== at.cid) t.set(ref, { data: text, at: F.serverTimestamp(), ...at }); return out;
    });
    if (g !== gen) throw no('帳號已經換了'); return res;
  });
  /* 交本週分數。比自己的紀錄高才寫；進得了前 30% 就一起換榜。回傳 { best, listed }。 */
  Cloud.submit = guard(async (week, r) => {
    student(); const at = ['classes', Cloud.cid, 'weeks', week], mine = doc(...at, 'scores', Cloud.user.gid), top = doc(...at, 'board', 'top'), k = 's' + Cloud.seat;
    return F.runTransaction(db, async t => {
      const [m, b, c] = await Promise.all([t.get(mine), t.get(top), t.get(doc('classes', Cloud.cid))]), e = b.exists() ? { ...b.data().e } : {}, max = c.data().top;
      if (m.exists() && m.data().score >= r.score) return { best: m.data().score, listed: k in e };
      let out = '', listed = true; const n = Object.keys(e).length;
      if (!(k in e) && n >= max) { const low = Object.keys(e).sort((x, y) => e[x] - e[y] || +y.slice(1) - +x.slice(1))[0]; if (n > max || e[low] >= r.score) listed = false; else { out = low; delete e[low]; } }
      t.set(mine, { no: Cloud.seat, score: r.score, lv: r.lv, pace: r.pace || 0, at: F.serverTimestamp(), out });
      if (listed) { e[k] = r.score; t.set(top, { e }); } return { best: r.score, listed };
    });
  });
  const rows = e => Object.keys(e).map(k => ({ no: +k.slice(1), score: e[k] })).sort((a, b) => b.score - a.score || a.no - b.no);
  Cloud.board = guard(async (week, cid) => { const b = await data(doc('classes', cid || Cloud.cid, 'weeks', week, 'board', 'top')); return b ? rows(b.e) : []; });
  /* 刪掉自己在雲端的存檔 */
  Cloud.erase = guard(async () => { if (!Cloud.user) throw no('請先登入'); await F.deleteDoc(doc('saves', Cloud.user.gid)); });

  /* ---------- 老師 ---------- */
  const teacher = async () => { if (!Cloud.user) throw no('請先登入'); if (!await data(doc('teachers', Cloud.user.uid))) throw no(`這個帳號還沒登記為老師。請到 Firebase 主控台新增 teachers／${Cloud.user.uid}`); };
  Cloud.newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), x => x.toString(16).padStart(2, '0')).join('');
  const weekNow = () => window.Ladder.weekNo(Math.floor((Date.now() + 288e5) / 864e5)); // 一律用臺灣時間
  const topOf = n => Math.max(1, Math.floor(n * 3 / 10));
  /* 把名單同步上去：list 是 [{ id: Google 帳號編號, no: 座號 }]。不在名單上的人移出班級，他們的存檔留著。 */
  Cloud.publish = guard(async (cid, list) => {
    if (new Set(list.map(x => x.id)).size !== list.length || new Set(list.map(x => x.no)).size !== list.length) throw no('名單裡有重複的帳號或座號');
    await teacher(); const ref = doc('classes', cid), owner = Cloud.user.uid, old = await data(ref), had = (await F.getDocs(F.query(F.collection(db, 'roster'), F.where('owner', '==', owner)))).docs.filter(d => d.data().cid === cid);
    const keep = new Map(list.map(x => [x.id, x.no])), top = topOf(list.length), wk = weekNow();
    // 本週已經交的分數跟著新座號走，榜單一起重排
    const sc = old ? (await F.getDocs(F.collection(db, 'classes', cid, 'weeks', String(wk), 'scores'))).docs : [], stay = sc.filter(d => keep.has(d.id));
    const e = Object.fromEntries(stay.map(d => ['s' + keep.get(d.id), d.data().score]).sort((a, b) => b[1] - a[1]).slice(0, top));
    try {
      await F.runTransaction(db, async w => {
        const now = await w.get(ref); if ((now.exists() ? now.data().rev : -1) !== (old ? old.rev : -1)) throw no('另一個視窗剛改過這班，請再按一次');
        w.set(ref, { lesson: '', raid: 0, open: false, ...(now.exists() ? now.data() : {}), owner, size: list.length, top, rev: old ? old.rev + 1 : 0 });
        had.forEach(d => { if (!keep.has(d.id)) w.delete(d.ref); }); list.forEach(x => { if (!had.some(d => d.id === x.id && d.data().no === x.no)) w.set(doc('roster', x.id), { owner, cid, no: x.no }); });
        sc.forEach(d => { if (!keep.has(d.id)) w.delete(d.ref); else if (keep.get(d.id) !== d.data().no) w.update(d.ref, { no: keep.get(d.id) }); });
        if (sc.length) w.set(doc('classes', cid, 'weeks', wk, 'board', 'top'), { e });
      });
    } catch (x) { throw x.code === 'permission-denied' ? no('有學生已經在別位老師的名單裡，沒有同步') : x; }
    return { added: list.filter(x => !had.some(d => d.id === x.id)).length, removed: had.filter(d => !keep.has(d.id)).length,
      moved: had.filter(d => keep.has(d.id) && keep.get(d.id) !== d.data().no).map(d => ({ from: d.data().no, to: keep.get(d.id) })) }; // 換了座號的人，大屏的牌組要跟著搬
  });
  Cloud.getClass = guard(async cid => { await teacher(); return data(doc('classes', cid)); });
  /* p 可以有 lesson（本週課次，空字串是照輪流）、raid（鐘紋 0–5）、open（共鬥開放） */
  Cloud.setClass = guard(async (cid, p) => { await teacher(); await F.updateDoc(doc('classes', cid), Object.fromEntries(['lesson', 'raid', 'open'].filter(k => k in p).map(k => [k, p[k]]))); return data(doc('classes', cid)); });
  /* 老師看得到全班這一週的分數，含榜外；不要投影。 */
  Cloud.scores = guard(async (cid, week) => { await teacher(); return (await F.getDocs(F.collection(db, 'classes', cid, 'weeks', String(week), 'scores'))).docs.map(d => ({ no: d.data().no, score: d.data().score, lv: d.data().lv, pace: d.data().pace || 0 })).sort((a, b) => a.no - b.no); });
  /* 學年結束時刪掉整班：存檔（含已移出名單的人）、每週分數與榜單、名單，最後才刪班級。中途斷線可以再按一次。
     Firebase 的登入帳號不在這裡，要到主控台的 Authentication 刪。 */
  Cloud.wipeClass = guard(async cid => {
    await teacher(); const had = (await F.getDocs(F.query(F.collection(db, 'roster'), F.where('owner', '==', Cloud.user.uid)))).docs.filter(d => d.data().cid === cid);
    const saves = (await F.getDocs(F.query(F.collection(db, 'saves'), F.where('owner', '==', Cloud.user.uid)))).docs.filter(d => d.data().cid === cid), kill = l => Promise.all(l.map(d => F.deleteDoc(d.ref)));
    await kill(saves); const wk = Math.max(0, weekNow());
    for (let i = 0; i <= wk; i += 8) await Promise.all(Array.from({ length: Math.min(8, wk - i + 1) }, async (_, j) => { const at = ['classes', cid, 'weeks', String(i + j)]; await kill((await F.getDocs(F.collection(db, ...at, 'scores'))).docs); await F.deleteDoc(doc(...at, 'board', 'top')); }));
    await kill(had); await F.deleteDoc(doc('classes', cid)); return had.length;
  });
  /* 測試用：模擬器沒有真的 Google 視窗 */
  if (C && C.emulator) Cloud.fake = guard(async sub => { busy = true; try { await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(JSON.stringify({ sub, email: sub + '@example.com', email_verified: true }))); await who(auth.currentUser); } finally { busy = false; } await place(); return Cloud.user; });
})();
