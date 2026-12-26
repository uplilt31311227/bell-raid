/* 手機與大屏的連線（WebRTC）。PeerJS 的公開服務只負責牽線，軌跡直接在兩台裝置間傳，不留存。
   一次只收一支手機；QR 碼裡的代號是亂數，換日或按「換一支手機」就更新。 */
window.WandLink = (function () {
  'use strict';
  const KEY = 'class-raid-wand', PRE = 'raidwand-', once = {};
  const script = src => once[src] || (once[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete once[src]; s.remove(); no(new Error('載入失敗')); }; document.head.append(s); }));
  const code = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
  const day = () => new Date().toDateString();

  /* ---------- 大屏 ---------- */
  const H = { state: 'off', id: '', on: null, note: '' }; let peer = null, conn = null, dev = '', beat = 0, seen = 0, retry = 0, clash = 0;
  const tell = () => { if (H.on) H.on({ t: 'link' }); };
  const set = (s, n) => { if (H.state === s && H.note === (n || '')) return; H.state = s; H.note = n || ''; tell(); };
  const fresh = () => { H.id = code(); try { sessionStorage.setItem(KEY, JSON.stringify([H.id, day()])); } catch (e) { /* 不能存就每次換新 */ } };
  H.web = () => /^https?:$/.test(location.protocol);
  H.url = () => new URL('wand.html', location.href.split('#')[0].split('?')[0]).href + '#' + H.id;
  H.send = m => { if (conn && conn.open) try { conn.send(m); } catch (e) { /* 斷線由心跳處理 */ } };
  /* 說出目前狀態；手機之後連上或重連時，也會先收到這一句 */
  H.now = { t: 'state', armed: false }; H.say = m => { H.now = m; H.send(m); };
  /* Chrome 第一次用 WebRTC 會把整個畫面凍住約五秒。先在隔離的框架（另一個程序）裡用一次，主畫面就不會卡。這一步不連網路 */
  let warm = null;
  H.warm = () => warm || (warm = new Promise(ok => {
    if (!H.web() || !window.RTCPeerConnection) return ok(); const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.hidden = true;
    const end = () => { clearTimeout(h); removeEventListener('message', on); f.remove(); ok(); }, on = e => { if (e.source === f.contentWindow) end(); }, h = setTimeout(end, 12000);
    addEventListener('message', on); f.srcdoc = '<script>try{new RTCPeerConnection().close()}catch(e){}parent.postMessage(1,"*")<\/script>'; document.body.append(f);
  }));
  H.start = async () => {
    if (peer || !H.web()) return; set('wait');
    if (!H.id) { try { const [i, d] = JSON.parse(sessionStorage.getItem(KEY)); if (d === day()) H.id = i; } catch (e) { /* 第一次 */ } if (!H.id) fresh(); }
    const mine = peer = {}; // 佔位，免得重複啟動
    await H.warm(); if (peer !== mine) return;
    try { await script('vendor/peerjs.min.js'); } catch (e) { if (peer === mine) { peer = null; set('fail', '連線元件載入失敗，請檢查網路。'); } return; }
    if (peer === mine) open();
  };
  function open() {
    clearTimeout(retry); const p = peer = new window.Peer(PRE + H.id, { debug: 0 });
    p.on('open', () => { if (p === peer) { clash = 0; set(conn ? 'on' : 'ready'); } });
    p.on('connection', c => {
      if (p !== peer) return c.close();
      c.on('data', m => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'hi') {
          if (conn && conn !== c && conn.open && m.dev !== dev) { c.send({ t: 'busy' }); setTimeout(() => c.close(), 500); return; }
          if (conn && conn !== c) { const o = conn; if (o.open) o.send({ t: 'bye' }); setTimeout(() => o.close(), 300); } conn = c; dev = m.dev; seen = Date.now(); set('on'); H.send(H.now); return;
        }
        if (c !== conn) return; seen = Date.now(); if (m.t !== 'ping' && H.on) H.on(m);
      });
      c.on('close', () => drop(c)); c.on('error', () => drop(c));
    });
    p.on('disconnected', () => { if (p === peer && !p.destroyed) again(3000, () => { if (p === peer && p.disconnected && !p.destroyed) p.reconnect(); }); });
    p.on('error', e => {
      if (p !== peer || e.type === 'peer-unavailable') return;
      if (conn && conn.open && !p.destroyed) return; // 只是配對服務斷了，手機直連還在；disconnected 會去重連
      if (e.type === 'unavailable-id' && ++clash > 4) { clash = 0; fresh(); } // 重新整理後，舊代號要等一下才會放開
      if (!conn) set(clash ? 'wait' : 'fail', '連不上配對服務，會自動再試。'); p.destroy(); again(3000, open);
    });
    clearInterval(beat); beat = setInterval(() => { if (!conn) return; H.send({ t: 'ping' }); if (Date.now() - seen > 8000) { const c = conn; drop(c); c.close(); } }, 2000);
  }
  function again(ms, f) { clearTimeout(retry); retry = setTimeout(() => { try { f(); } catch (e) { console.warn('wand', e); } }, ms); }
  function drop(c) { if (c !== conn) return; conn = null; if (peer && !peer.open) again(500, () => { if (!conn && peer && !peer.open) { peer.destroy(); open(); } }); set('ready'); if (H.on) H.on({ t: 'lost' }); }
  /* 換一支手機：舊的 QR 碼失效 */
  H.renew = () => { clearTimeout(retry); H.send({ t: 'bye' }); const p = peer, c = conn; conn = null; peer = null; setTimeout(() => { if (c) c.close(); if (p && p.destroy) p.destroy(); }, 200); fresh(); H.start(); };
  /* QR 碼的 SVG */
  H.qr = async () => { await script('vendor/qrcode.js'); const q = window.qrcode(0, 'M'); q.addData(H.url()); q.make(); return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true }); };

  /* ---------- 手機 ---------- */
  function phone(id, on) {
    let p = null, c = null, seenAt = 0, stop = false, t = 0; let me; try { me = localStorage.getItem(KEY + '-me') || code(); localStorage.setItem(KEY + '-me', me); } catch (e) { me = code(); }
    const later = ms => { clearTimeout(t); if (!stop) t = setTimeout(go, ms); };
    const lost = () => { if (c) { const x = c; c = null; x.close(); on({ t: 'lost' }); } later(1500); };
    function link() {
      const x = p.connect(PRE + id, { reliable: true }); let up = false; const slow = setTimeout(() => { if (!up) { x.close(); on({ t: 'far' }); later(2500); } }, 12000);
      x.on('open', () => { up = true; clearTimeout(slow); c = x; seenAt = Date.now(); x.send({ t: 'hi', dev: me }); on({ t: 'on' }); });
      x.on('data', m => { if (x !== c) return; seenAt = Date.now(); if (!m || m.t === 'ping') return; if (m.t === 'busy' || m.t === 'bye') { stop = true; clearTimeout(t); c = null; } on(m); });
      x.on('close', () => { clearTimeout(slow); if (x === c) lost(); });
    }
    function go() {
      if (stop || c) return; if (p && !p.destroyed && p.open) return link(); if (p) p.destroy();
      const q = p = new window.Peer({ debug: 0 }); q.on('open', () => { if (q === p) link(); });
      q.on('error', e => { if (q !== p || stop || (c && c.open)) return; on({ t: e.type === 'peer-unavailable' ? 'none' : 'far' }); later(2500); });
    }
    setInterval(() => { if (!c) return; try { c.send({ t: 'ping' }); } catch (e) { /* 下面會判斷斷線 */ } if (Date.now() - seenAt > 8000) lost(); }, 2000);
    script('vendor/peerjs.min.js').then(go, () => on({ t: 'far' }));
    return m => { if (c && c.open) { c.send(m); return true; } return false; };
  }
  return { host: H, phone };
})();
