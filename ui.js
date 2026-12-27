/* 課堂版與回家版共用的畫面：對話框、牌、特效、劇情。 */
window.UI = (function () {
  'use strict';
  const R = window.Rules, RAW = window.ART || {}, ART = {}, S = window.Sound;
  const $ = s => document.querySelector(s);
  // 圖片開場轉成短網址共用，不然每張牌都塞一整段 base64，發牌會頓。怪物畫布仍用原始資料（RAW）
  for (const k in RAW) { try { const [h, d] = RAW[k].split(','), s = atob(d), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); ART[k] = URL.createObjectURL(new Blob([a], { type: h.slice(5).split(';')[0] })); } catch (e) { ART[k] = RAW[k]; } }
  const rnd = Math.random, wait = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const cut = a => (a ? `background-image:url(${a})` : '');

  /* ---------- 共用畫面 ---------- */
  const boss = FX.Boss($('#boss')), pt = FX.Particles($('#fx'));
  let last = performance.now();
  (function loop(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!$('#stage').classList.contains('off')) boss.draw(now / 1000, dt); pt.draw(dt, $('#modal').classList.contains('show')); requestAnimationFrame(loop); })(last);

  function toast(t, html) { const e = $('#toast'); html ? e.innerHTML = t : e.textContent = t; e.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('show'), 2600); }
  const float = (html, cls, x, y, ms) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; if (x != null) { e.style.left = x + 'px'; e.style.top = y + 'px'; } $('#floats').append(e); setTimeout(() => e.remove(), ms || 1400); };
  const banner = async (t, sub, html) => { float(esc(t) + (sub ? `<small>${html ? sub : esc(sub)}</small>` : ''), 'banner', null, null, 1750); await wait(1450); };

  /* 對話框：按下有 data-v 的按鈕就回傳它的值。 */
  function ask(html, o) {
    o = o || {};
    return new Promise(res => {
      clearTimeout(shut.h); const m = $('#modal'); m.innerHTML = html; m.classList.add('show'); m.scrollTop = 0; $('#stage').classList.add('back');
      const done = v => { m.onclick = null; onkeydown = null; if (!o.keep) shut(); res(v); };
      m.onclick = e => { const b = e.target.closest('[data-v]'); if (!b || b.disabled) return; S.sfx('tap'); if (o.on && o.on(b.dataset.v, b) === false) return; b.classList.add('chosen'); done(b.dataset.v); };
      onkeydown = e => { if (e.key === 'Escape' && o.esc) done(''); };
      if (o.ready) o.ready(m, done);
    });
  }
  /* 舊內容移到 #ghost 淡出；緊接著開下一個視窗時，背景不會閃。 */
  function shut() {
    const m = $('#modal'), g = $('#ghost'), y = m.scrollTop; g.replaceChildren(...m.childNodes); g.scrollTop = y;
    g.querySelectorAll('[id],[data-v]').forEach(e => { e.removeAttribute('id'); e.removeAttribute('data-v'); });
    clearTimeout(shut.g); shut.g = setTimeout(() => g.replaceChildren(), 220);
    clearTimeout(shut.h); shut.h = setTimeout(() => { m.classList.remove('show'); $('#stage').classList.remove('back'); }, 16);
  }
  /* 版面變動後，元素從原位滑到新位置。 */
  function glide(els, change) {
    const old = new Map([...els].map(e => [e, e.getBoundingClientRect()])); change();
    old.forEach((a, e) => { const b = e.getBoundingClientRect(), x = a.left - b.left, y = a.top - b.top; if ((x || y) && e.animate && !calm) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1)' }); });
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* 先把圖解碼好，第一次發牌才不會頓一下。 */
  const warm = document.createElement('div'); warm.className = 'warm'; warm.innerHTML = Object.keys(ART).filter(k => !/^(bg?\d|[se]_)/.test(k)).map(k => `<i style="${cut(ART[k])}"></i>`).join('');
  setTimeout(() => document.body.append(warm), 400);
  const sure = (t, sub, yes) => ask(`<div class="panel" style="--w:34em"><h2>${esc(t)}</h2><p class="lead">${esc(sub)}</p><div class="row center"><button class="btn box" data-v="">取消</button><button class="btn box main" data-v="1">${esc(yes)}</button></div></div>`, { esc: true });

  /* o.fx：牌面要寫的效果，沒給就寫課堂版的倍率 */
  function cardHTML(c, o) {
    o = o || {}; const d = R.CARDS[c.id], st = { owed: ['q', '待補答'], used: ['no', '本堂用過'], sealed: ['lock', '封印到下一堂'] }[c.state], IC = window.Icons;
    return `<${o.tag || 'button'} class="card ${d.rar} ${o.cls || ''}" ${o.v != null ? `data-v="${o.v}"` : ''} ${IC.tip(`${d.name}（${R.RAR[d.rar]}）`, (o.ward && d.ward || '') + d.text + (st && !o.plain ? st[1] + '。' : ''))}><span class="lv">${c.lv > 1 ? '+' + (c.lv - 1) : ''}</span><div class="art" style="${cut(ART[c.id])}"></div><h4>${d.name}</h4><p class="ef">${o.fx || IC.CLASS[c.id](o.ward)}</p>${st && !o.plain ? `<span class="st">${IC.I(st[0])}</span>` : ''}</${o.tag || 'button'}>`;
  }

  /* 數字鍵選第幾個。剛換畫面的一瞬間不收，免得連按。 */
  function digits(m, sel) { const p = onkeydown, t = performance.now(); onkeydown = e => { if (p) p(e); if (e.repeat || performance.now() - t < 350 || !(e.key >= '1' && e.key <= '9')) return; const b = m.querySelectorAll(sel)[e.key - 1]; if (b) b.click(); }; }
  /* 播一段。點畫面、Enter、空白鍵都是下一句；字還在跑時，先把整句顯示出來。每一句由一隊唸。 */
  function scene(lines, o) {
    const tm = o.readers || [], first = Math.floor(rnd() * (tm.length || 1)); let n = -1, t = 0;
    const face = who => who === window.STORY.guide ? 's_sig' : o.healed ? 's_' + o.key : who ? 'b' + o.key : '';
    return ask(`<div class="scene" data-v="next"><div class="s-bg" style="${cut(ART[o.bg || 'bg' + o.key])}"></div><div class="s-pic"></div><p class="s-name">${esc(o.name)}</p>${o.word ? `<div class="s-word">${esc(o.word)}</div>` : ''}
      <div class="s-box"><div class="s-who"><b></b><span></span></div><p class="s-text"></p><div class="row s-nav"><button class="btn box small" data-v="skip">跳過</button><button class="btn box main small" data-v="next">下一句</button></div></div></div>`, {
      esc: true,
      ready: (m, done) => {
        const q = s => m.querySelector(s); let pic = null;
        m.step = () => {
          const text = q('.s-text');
          if (n >= 0 && performance.now() < t) { t = 0; text.classList.add('full'); return false; }
          if (++n >= lines.length) return true;
          const [who, line] = lines[n], f = face(who), T = tm[(first + n) % (tm.length || 1)];
          if (f !== pic) { pic = f; const p = q('.s-pic').cloneNode(); p.style.cssText = f ? cut(ART[f] || ART['b' + o.key]) : ''; q('.s-pic').replaceWith(p); }
          q('.s-who b').textContent = who; q('.s-who span').innerHTML = T ? window.Icons.N('talk', T.id + ' 隊') : ''; q('.s-box').classList.toggle('told', !who);
          text.className = 's-text'; text.innerHTML = [...line].map((c, i) => `<i style="animation-delay:${i * 38}ms">${esc(c)}</i>`).join(''); t = performance.now() + line.length * 38 + 150;
          if (o.word && n === lines.length - 1) { q('.s-word').classList.add('show'); S.sfx('reveal', 'rare'); } else S.sfx('chalk');
          if (n === lines.length - 1) q('.s-nav .main').textContent = '好'; return false;
        };
        const esc0 = onkeydown; onkeydown = e => { esc0(e); if (!e.repeat && ['Enter', ' ', 'ArrowRight'].includes(e.key)) { e.preventDefault(); if (m.step()) done(''); } };
        m.step();
      },
      on: v => v === 'next' ? $('#modal').step() : undefined
    });
  }
  /* 打中魔王的演出 */
  const center = () => { const r = $('#boss').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.52, r.width]; };
  async function blow(n, power, col, tint) {
    const [x, y, w] = center(); S.sfx('card');
    await new Promise(r => pt.fly(innerWidth / 2, innerHeight * 0.92, x, y, col || '#f7f7f2', r));
    boss.hurt = Math.min(1, 0.45 + power * 0.3); S.sfx('hit', power); FX.shake($('#app'), 7 + power * 9);
    const cuts = power > 1.4 ? 3 : 1;
    for (let i = 0; i < cuts; i++) setTimeout(() => pt.slash(x + (rnd() - 0.5) * w * 0.15, y + (rnd() - 0.5) * w * 0.15, w * 0.95, -0.7 + i * 0.9 + rnd() * 0.3, i ? '#f2c94c' : '#fffdf4'), i * 85);
    pt.burst(x, y, 50 + power * 50, { v: 480, cols: ['#f7f7f2', '#d8d4c8', tint] }); if (power > 1.4) pt.ring(x, y, w * 0.6, '#f2c94c');
    float(n, 'dmg' + (power > 1.4 ? ' big' : ''), x + (rnd() - 0.5) * w * 0.2, y - w * 0.12);
  }

  return { shut, $, ART, rnd, wait, esc, today, cut, boss, pt, toast, float, banner, ask, glide, calm, sure, cardHTML, digits, scene, center, blow };
})();
