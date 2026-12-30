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
  let last = performance.now(), freezeTo = 0, slowTo = 0, sceneTime = 0;
  (function loop(now) {
    const speed = now < slowTo && !FX.calm() ? .22 : 1;
    const dt = Math.min(.05, (now - last) / 1000) * speed;
    sceneTime += (now - last) * speed / 1000; last = now;
    if (now >= freezeTo && !$('#stage').classList.contains('off')) boss.draw(sceneTime, dt, now);
    if (now >= freezeTo || !window.Strike?.holding) pt.draw(dt, $('#modal').classList.contains('show'));
    requestAnimationFrame(loop);
  })(last);

  function toast(t, html) { const e = $('#toast'); html ? e.innerHTML = t : e.textContent = t; e.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('show'), 2600); }
  const float = (html, cls, x, y, ms) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; if (x != null) { e.style.left = x + 'px'; e.style.top = y + 'px'; } $('#floats').append(e); setTimeout(() => e.remove(), ms || 1400); };
  async function banner(t, sub, html, target) {
    if (target) {
      target.textContent = t + (sub ? ' · ' + sub : '');
      target.classList.add('gold'); pulse(target, 1.16); return;
    }
    float(esc(t) + (sub ? `<small>${html ? sub : esc(sub)}</small>` : ''), 'banner', null, null, 1750);
    await wait(1450);
  }

  /* 魔王登場：全螢幕動畫加配音。圖壞了就退回原本的橫幅，不擋遊戲。 */
  const act = (key, name, sub) => ({ img: `cutin/${key}.webp`, title: name, sub, soft: FX.calm() });
  const stageOf = () => $('#cutin') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'cutin' }));
  function rehearse(key, name, sub) { S.load(key); return CutIn.warm(stageOf(), act(key, name, sub)).catch(() => {}); }
  async function entrance(key, name, sub) {
    let hush; const slow = setTimeout(CutIn.skip, 4000); // 網路太慢、圖一直沒來就放棄動畫
    try {
      const skipped = await CutIn.play(stageOf(), { ...act(key, name, sub), start: soft => { clearTimeout(slow); hush = S.clip(key, soft ? { from: .84, gain: .5 } : {}); } });
      if (hush) { if (skipped) hush(); return; } // 播完讓尾音自然收，跳過才收聲
    } catch (e) { console.warn(e); }
    clearTimeout(slow); S.sfx('roar'); return banner(name, sub);
  }

  /* 對話框：按下有 data-v 的按鈕就回傳它的值。 */
  function ask(html, o) {
    o = o || {};
    return new Promise(res => {
      clearTimeout(shut.h); const m = $('#modal'); m.innerHTML = html; m.classList.add('show'); m.scrollTop = 0; $('#stage').classList.add('back'); window.Tunes?.hush(!!m.querySelector('.stem')); // 看題目時配樂減半
      const done = v => { window.Tunes?.hush(false); m.onclick = null; onkeydown = null; if (!o.keep) shut(); res(v); };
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
    old.forEach((a, e) => { const b = e.getBoundingClientRect(), x = a.left - b.left, y = a.top - b.top; if ((x || y) && e.animate && !FX.calm()) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1)' }); });
  }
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
  const center = () => { const b=boss.bounds(); return [b.cx,b.cy+b.width*.02,b.width]; };
  // 單一時間軸。跳過時同步套用末幀，下一次點牌可以直接使用新手牌。
  let active = null, degree = 0, lastHit = -Infinity, lastWide = -Infinity, lastWhite = -Infinity;
  function skip() {
    window.Strike?.clear();
    if (active) boss.reset();
    if (active) active(true);
    if ($('#floats .combat-fx')) {
      document.querySelectorAll('#floats .combat-fx').forEach(e => e.remove());
      pt.clear();
    }
  }
  // 畫完的 pointerup 會開啟評分，緊跟著的同一次 click 不能把它跳過。
  let pressed, skippedAt = -Infinity;
  addEventListener('pointerdown', () => { pressed = active; }, true);
  addEventListener('click', e => {
    // 連點跳過時，第二下不可落在剛彈出的選項上。
    if (e.isTrusted && e.detail && performance.now() - skippedAt < 350 && e.target.closest('#modal .q')) {
      e.preventDefault(); e.stopImmediatePropagation(); return;
    }
    const meeting = active && $('#app').classList.contains('meeting');
    // 在地圖連點進場時，第二下不可把亮相跳過。
    if (meeting && performance.now() < active.unlock) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (active) skippedAt = performance.now();
    if (meeting) { e.preventDefault(); e.stopImmediatePropagation(); skip(); return; }
    if (e.detail && e.target.matches('.fin canvas') && pressed !== active) return;
    if (performance.now() < active?.unlock) return;
    skip();
  }, true);
  addEventListener('keydown', e => {
    if (!active || e.repeat) return;
    if (performance.now() >= active.unlock) skip();
    if (!/^[1-8]$/.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  FX.reduced.addEventListener('change', skip);
  function timeline(ms, frame, finish, cues, keepNumbers = false, lock = 0) {
    skip();
    return new Promise(resolve => {
      let raf; const timers = [];
      const start = performance.now();
      const end = skipped => {
        cancelAnimationFrame(raf); timers.forEach(clearTimeout); active = null; freezeTo = 0;
        if (skipped) slowTo = 0;
        finish(skipped); resolve(skipped);
      };
      active = end;
      end.unlock = start + lock;
      const go = now => {
        const elapsed = Math.max(0, now - start);
        if (elapsed >= ms || FX.reduced.matches) return end(FX.reduced.matches);
        frame(elapsed); raf = requestAnimationFrame(go);
      };
      if (!cues || (FX.reduced.matches && !keepNumbers)) return go(start);
      // 結算只在指定時刻動作，低幀率時也會依序經過末項和扣血。
      for (const [at, run] of cues) {
        if (at === 0) run();
        else timers.push(setTimeout(run, at));
      }
      timers.push(setTimeout(() => end(false), ms));
    });
  }
  // 以剩餘隻數為準，跳過時也能清掉尚在散開的同伴。
  function fell(left, instant = false) {
    const stage = $('#stage');
    // 粉塵散完才重新站位，避免直式畫面改寬時把倒下的同伴推到螢幕外。
    function settle() {
      if (stage.querySelector('.falling')) return;
      const mates = stage.querySelectorAll('.mate').length;
      if (mates) stage.dataset.pack = mates + 1;
      else delete stage.dataset.pack;
    }
    let delay = 0;
    for (const mate of [...stage.querySelectorAll('.mate')].reverse()) {
      if (+mate.dataset.slot < left) continue;
      if (instant || FX.calm()) { mate.remove(); continue; }
      if (mate.classList.contains('falling')) continue;
      mate.classList.add('falling');
      const anim = mate.animate([
        { transform: 'none' }, { transform: 'translate(-6%,-8%) rotate(-9deg)', offset: .22 },
        { transform: 'translate(4%,2%) rotate(5deg)', offset: .44 },
        { transform: 'translateY(35%) scale(.04)' }
      ], { delay, duration: 400, fill: 'forwards' });
      setTimeout(() => {
        if (!mate.isConnected) return;
        const [x, y] = point(mate);
        pt.burst(x, y, 44, { v: 330, life: .43, up: 90, cols: ['#b7c6cd','#fffdf4','#7c8791'] });
      }, delay + 138);
      anim.onfinish = () => {
        if (!mate.isConnected) return;
        mate.remove(); settle();
      };
      delay += 95;
    }
    settle();
  }

  const wakeMotion = {
    lock: ['translateY(8%) scale(1.06,.72)', 'translateY(-5%) scale(.96,1.12)', 'translateY(3%) scale(1.05,.92)', 'translateY(-1%)'],
    screen: ['scaleX(.38)', 'scaleX(1.14)', 'scaleX(.94)', 'scaleX(1.03)'],
    eater: ['translateY(23%) scale(.94,.55)', 'translateY(-4%) scale(.96,1.09)', 'translateY(2%) scale(1.03,.96)', 'translateY(-1%)'],
    mute: ['rotate(-16deg)', 'rotate(14deg)', 'rotate(-9deg)', 'rotate(5deg)']
  };
  function meet(name, line, { elite, brief } = {}) {
    const app = $('#app'), stage = $('#stage'), lead = $('#boss'), soft = FX.calm();
    // 吼聲後名牌與站定的怪物要同時停留：首遇約 3 秒，再遇約 2 秒，才看得清造型和名字。
    const duration = soft ? (brief ? 2200 : 3200) : elite ? (brief ? 3400 : 5200) : brief ? 2800 : 4200;
    const roar = elite ? (brief ? 1000 : 1500) : brief ? 480 : 800;
    const retreat = duration - (brief ? 470 : 610);
    const plate = document.createElement('div'), moves = [], cues = [];
    const play = (el, frames, opts) => moves.push(el.animate(frames, opts));
    const cue = (at, fn) => cues.push([at, fn]);
    plate.className = 'meet' + (elite ? ' elite' : '');
    plate.innerHTML = (elite ? '<small>菁英</small>' : '') + `<b>${esc(name)}</b><span>${esc(line)}</span>`;
    $('#floats').append(plate); app.classList.add('meeting');
    const reveal = () => { app.classList.remove('meeting'); plate.remove(); };
    if (soft) {
      plate.classList.add('show');
    } else {
      const w = stage.offsetWidth, pack = +stage.dataset.pack || 1;
      const portrait = innerWidth < innerHeight;
      const wide = pack === 3 ? (portrait ? 2.01 : 2.32) : pack === 2 ? (portrait ? 1.52 : 1.72) : elite ? .96 : .94;
      const zoom = Math.min(innerWidth / (w * wide), innerHeight * (pack > 1 ? .69 : elite ? .72 : .82) / w);
      const y = innerHeight * (portrait ? .426 : .374) - stage.offsetTop - w/2;
      const focus = s => `translate(-50%,${y}px) scale(${zoom*s})`;
      const back = { transform:'translateX(-50%)' }, ease = 'cubic-bezier(.2,.8,.32,1)';
      const end = retreat + (brief ? 235 : 305);
      const approach = elite ? [
        { transform:focus(.70) }, { transform:focus(.92), offset:roar/end, easing:ease },
        { transform:focus(1.09), offset:(roar+125)/end },
        { transform:focus(.96), offset:(roar+265)/end }
      ] : [{ transform:focus(.78), easing:ease }, { transform:focus(1), offset:roar/end }];
      play(stage, [...approach, { transform:focus(1), offset:retreat/end, easing:'ease-in-out' }, back], end);
      if (elite) {
        boss.sleeping = true;
        stage.classList.add('sleeping');
        const tremble = Array.from({ length:24 }, (_,i) => ({
          translate: ((i%2 ? 1 : -1) * (i/23)**3 * 6) + 'px ' + (i%3-1)*i*.1 + 'px'
        }));
        play(lead, tremble, roar);
        cue(roar, () => {
          boss.sleeping = false;
          stage.classList.remove('sleeping');
          play(lead, [...wakeMotion[elite], 'none'].map(transform => ({transform})), brief ? 360 : 520);
          const [x,y,w] = center();
          if (performance.now() - lastWhite >= 1000) {
            lastWhite = performance.now();
            const flash = document.createElement('div');
            flash.className = 'wake-flash'; $('#floats').append(flash);
            play(flash, [{opacity:.42},{opacity:0}], 185);
            moves.at(-1).onfinish = () => flash.remove();
          }
          pt.ring(x,y,w*.48,boss.color);
          if (elite === 'lock') for (const side of [-1,1])
            pt.burst(x+side*w*.32,y,16,{kind:'shard',v:530,r:7,life:.5,cols:['#d4c8b2',boss.color]});
        });
        if (elite === 'mute') for (const lag of [160,300,440]) cue(roar+lag, () => {
          const [x,y,w] = center(); pt.ring(x,y,w*.58,boss.color);
        });
      } else {
        [lead, ...stage.querySelectorAll('.mate')].forEach((el, i) => {
          play(el, [{transform:'translateY(21%) scale(.05)'}, {transform:'translateY(-3%) scale(1.04)',offset:.72}, {transform:'none'}],
            {delay:i*180,duration:300,easing:ease,fill:'backwards'});
        });
      }
      cue(roar, () => {
        S.sfx('roar');
        if (!elite) play(lead, [{ transform:'none' }, { transform:'scale(1.06) translateY(-2%)', offset:.3 }, { transform:'none' }], 380);
        moves.push(FX.shake(app, elite ? 12 : 6, 245));
        const [x,y,w] = center();
        pt.burst(x,y+w*.27,elite ? 42 : 18,{v:365,life:.5,kind:elite ? 'shard' : 'dust',cols:['#fffdf4',boss.color]});
      });
      cue(roar + (elite ? 110 : 0), () => plate.classList.add('show'));
      cue(retreat, () => plate.classList.remove('show'));
      cue(end, () => {
        reveal();
        for (const el of document.querySelectorAll('.f-top,.f-foe,.f-low'))
          play(el, [{transform:el.matches('.f-low') ? 'translateY(42px)' : 'translateY(-36px)'},{transform:'none'}],
            { duration:brief ? 165 : 210, easing:ease });
      });
    }
    return timeline(duration, null, skipped => {
      boss.sleeping = false;
      stage.classList.remove('sleeping');
      $('.wake-flash')?.remove();
      moves.forEach(a => a?.cancel());
      reveal();
      if (skipped) pt.clear();
    }, cues, true, 400);
  }
  function intensity() {
    return `<button class="pledge box" data-v="intensity" ${FX.reduced.matches ? 'disabled' : ''}><span>特效強度</span><b>${FX.calm() ? '柔和' : '完整'}</b></button>`;
  }
  function pulse(e, scale = 1.22, ms = 230) {
    if (e && !FX.calm()) e.animate([{ transform: 'scale(1)' }, { transform: 'scale(' + scale + ')' }, { transform: 'scale(1)' }], ms);
  }
  function gain(k, text, cls = '') {
    const old = $('#floats .gain.g-' + k); if (old) old.remove();
    float(window.Icons.N(k, text), 'gain g-' + k + ' ' + cls, null, null, 820);
  }
  const point = e => {
    const r = e.getBoundingClientRect();
    return [r.left + r.width/2, r.top + r.height/2];
  };
  // 名字同時是音效鍵。負面效果朝下，敵人身上的狀態以魔王為落點。
  const effects = {
    ward: ['shield', '#85ecff', '#bk,.gbar'], plate: ['shell', '#ffba75', '#boss'],
    rally: ['atk', '#ffd65e', '#hand,#p-tms'], draw: ['draw', '#94e1ff', '#hand .card:last-child'],
    refill: ['ink', '#91bdff', '#ink'], insight: ['eye', '#fff596', '[data-state="clue"]'],
    mend: ['heart', '#a6ffab', '#me,#p-pg'], relic: ['star', '#ffe184', '.relics'],
    enrage: ['fire', '#ff977c', '#boss', true], slow: ['draw', '#c5a9ff', '#hand,#p-tms', true],
    weaken: ['skull', '#c7a3ff', '#boss', true], drain: ['heart', '#ff99c8', '#boss', true]
  };
  function signal(name, text, strength = 1, target, symbol) {
    const [icon, col, sel, down] = effects[name], foe = sel === '#boss';
    const dest = target || $(sel);
    const [tx, ty] = dest ? point(dest) : center();
    const x = innerWidth/2, r = Math.min(innerWidth*.27,innerHeight*.144);
    const base = Math.min(innerHeight*.58, ($('#me')?.getBoundingClientRect().top ?? innerHeight*.82) - r*1.13);
    const quiz = target?.matches('.opt.cut');
    const y = quiz ? Math.max(55,$('#modal .head').getBoundingClientRect().top-48) : foe ? ty : base;
    const el = document.createElement('div');
    el.className = 'combat-fx sig ' + name + (down ? ' down' : '');
    el.style.setProperty('--tone', col);
    el.style.top = y + 'px';
    if (quiz) el.classList.add('cut-option');
    el.innerHTML = Icons.N(symbol || icon, text);
    $('#floats').append(el);
    S.sfx(name, strength);
    setTimeout(() => el.remove(), 540);
    if (foe && $('.counter[data-skill]')) return;
    if (FX.calm()) return;
    if (name === 'ward' || name === 'plate') {
      if (name !== 'plate' || !$('.counter.defending')) pt.glyph(name, x, y, r, col, Math.min(4,strength));
      pt.burst(x,y,16,{ kind:'star', col, life:.35, up:95, r:4 });
    } else {
      pt.stream(x,y,tx,ty,col,down);
      if (down) pt.arc(x,y,r,{ life:.44, col, wide:5, flat:.44, vr:-6 });
    }
    if (dest && !foe && dest.id !== 'hand' && !quiz) pulse(dest,name === 'mend' ? 1.04 : 1.12,380);
  }
  function relic(k) {
    const e = $('.f-top [data-r="'+k+'"]');
    if (!e) return;
    S.sfx('relic');
    e.classList.add('active-relic');
    setTimeout(() => e.classList.remove('active-relic'),540);
    const [x,y] = point(e);
    pt.burst(x,y,12,{ kind:'star', col:'#ffda66', v:160, g:120, life:.4, r:3 });
  }
  // 僅用在演完便換頁的地方。還可以出牌時，直接呼叫 signal，不等它。
  function showEffect(start) {
    return timeline(550,null,()=>{},[[0,start]],true);
  }
  // 命中的光效、全畫面晃動、大字，第一次出現要等顯示卡 0.2–0.4 秒。開場先以看不見的方式演一遍。
  let drilled;
  async function drill() {
    if (drilled) return;
    drilled = true;
    const fx = $('#fx'), x = innerWidth/2, y = innerHeight/2, r = innerHeight*.15;
    const mark = Object.assign(document.createElement('div'), { className:'drill',
      innerHTML:'<b class="receipt loss">−0123456789</b><b class="receipt stopped">擋下守住了</b>' });
    fx.style.opacity = mark.style.opacity = .001;
    $('#floats').append(mark);
    for (const k of ['wound','shatter','deflect','dissolve','plate','ward']) pt.glyph(k,x,y,r,'#ea957e',1,.2);
    for (const kind of ['shard','star']) pt.burst(x,y,20,{ kind, r:6, life:.2 });
    pt.stream(x,y,x,y+r,'#ffba75',true); pt.arc(x,y,r,{ life:.2, col:'#ffba75', wide:5 });
    if (!FX.calm()) $('#app').animate([{transform:'none'},{transform:'translateY(.1px)'},{transform:'none'}],200);
    await wait(260);
    mark.remove(); pt.clear(); fx.style.opacity = '';
  }
  const tempo = { wind:700, gap:520, tail:1000, idle:1100, status:350, rest:250, lock:250,
    full:1500, brief:900, defend:500, quickDefend:400, recover:180, repeat:310,
    lunge:195, shatter:95, dissolve:295, fallen:390 };
  function incomingPlan(m, brief = false, raid = false) {
    const count = m.a ? m.x || 1 : 0, k = !raid && window.FoeSkill?.has(m.k) ? m.k : null;
    const wind = k ? (brief ? tempo.brief : tempo.full) : (count ? tempo.wind : 0);
    const start = raid ? 245 : wind;
    const gap = raid ? 355 : tempo.gap;
    const impacts = Array.from({length:count || 1}, (_,i) => start + i*gap);
    const last = impacts.at(-1);
    const defend = k ? start + (brief ? tempo.quickDefend : tempo.defend) : tempo.idle;
    const length = raid ? (count ? 970+(count-1)*gap : 560) : count ? last + tempo.tail : defend;
    return { k, count, impacts, length, brief, soft:FX.calm(), rest:tempo.rest };
  }
  // 只分配規則已扣掉、擋住的總量。致命傷溢出或護盾沒用完都不再結算。
  function incoming({ m, brief, dmg, blocked, hp: endHp, max, shield, raid, update, status, defeat, afterHit, saved = 0 }) {
    const plan = incomingPlan(m, brief, raid);
    const { k, count, impacts, length:duration, soft } = plan;
    const last = impacts.at(-1), settle = duration - tempo.rest;
    const root = document.createElement('div'), bar = $(raid ? '#p-w .pgs' : '#me .hpbar');
    const lowered = !raid && boss.id && !soft;
    const x = innerWidth/2, y = Math.min(innerHeight*(lowered ? .60 : .52), bar.getBoundingClientRect().top*.81);
    const r = Math.min(innerWidth*.28,innerHeight*.15);
    root.className = k && !count ? 'counter defending' : 'counter';
    if (k) root.dataset.skill=k;
    root.style.top = y+'px';
    const cues = [], anim = [];
    const attackers = [$('#boss'), ...document.querySelectorAll('#stage .mate:not(.falling)')];
    let left = dmg, guard = blocked, shook = false, skill, articulated;
    const stopBody = () => {
      articulated=true;
      boss.reset();
      for (const a of $('#boss').getAnimations()) a.cancel();
    };
    const frame = (at, fn) => cues.push([at,fn]);
    function number(kind,n,label,i) {
      const el = document.createElement('b');
      el.className = 'receipt '+kind; el.dataset.value = n;
      el.style.setProperty('--offset', ((i-(count-1)/2)*Math.min(innerWidth*.25,r*1.12))+'px');
      el.textContent = label;
      root.append(el);
      return el;
    }
    frame(0, () => {
      const start = performance.now();
      $('#floats').append(root);
      afterHit?.(0);
      if (!raid) {
        addEventListener('pagehide', skip);
        addEventListener('resize', stopBody);
        if ((count || k) && attackers.length === 1) articulated=boss.start(plan,start);
        if (k) try { skill = FoeSkill.play($('#app'), k, { ...plan, start }); } catch (e) { console.warn(e); }
        return;
      }
      if (!count) return;
      S.sfx('lunge');
      if (!soft) anim.push($('#boss').animate([
        {transform:'none'}, {transform:'translateY(-6%) scale(.84)',offset:.36},
        {transform:'translateY(24%) scale(1.34)',offset:.68}, {transform:'none'}
      ],360));
    });
    if (k) {
      const color=k==='drain08' ? '#65e9ff' : boss.color;
      if (!soft) for (const at of impacts) frame(at,()=>pt.burst(x,y,12,{col:color,life:.25,v:395,r:3}));
      const charge = {drain08:'drain', crag08:'enrage', fade10:'slow', bloom09:'enrage'};
      if (charge[k]) frame(impacts[0]*.42, () => S.sfx(charge[k]));
      if (!count) frame(last, () => S.sfx('clang'));
    }
    for (let i=0; i<count; i++) {
      const stop = Math.min(m.a,guard), hit = Math.min(m.a-stop,left);
      guard -= stop; left -= hit;
      const at = impacts[i], current = endHp+left, rest = shield-blocked+guard;
      const attacker = attackers[i] || attackers[0];
      if (!raid) {
        const wind = i ? tempo.repeat : k ? tempo.wind : at;
        const ms = wind + tempo.recover;
        frame(at-tempo.lunge, () => S.sfx('lunge'));
        if (!soft) frame(at-wind, () => !articulated && anim.push(attacker.animate([
          {transform:'none', easing:'ease-out'},
          {transform:'translateY(-7%) scale(.87,.82)', offset:wind*.55/ms},
          {transform:'translateY(-4%) scale(.91,.76)', offset:wind*.78/ms, easing:'ease-in'},
          {transform:k === 'crag08' ? 'translateY(28%) scale(1.36)' : 'translateY(19%) scale(1.2)', offset:wind/ms, easing:'ease-out'},
          {transform:'none'}
        ],ms)));
      }
      const weight = Math.min(1,hit/max*3.6);
      if (afterHit) frame(at + (stop && hit ? 155 : 25), () => afterHit(i + 1));
      if (stop || (!hit && raid)) frame(at, () => {
        const kind = hit ? 'shatter' : 'deflect', col = '#9defff';
        S.sfx(kind,i);
        number('stopped',stop,stop ? '擋下 '+stop : m.cancel ? '破招' : '守住了',i);
        update(current+hit,rest);
        pt.glyph(kind,x,y,r,col,2,.32);
        pt.burst(x,y,32,{kind:'shard',col,v:470,r:7,life:.32});
        if (!soft && !hit && !articulated) anim.push(attacker.animate([{translate:'0 0'},{translate:'0 -12%'},{translate:'0 0'}],270));
      });
      if (!hit && (stop || raid)) continue;
      const delay = stop ? (raid ? 135 : tempo.shatter) : 0;
      frame(at+delay, () => {
        S.sfx('wound',i+weight);
        if (current > 0 && current < max*.3 && current+hit >= max*.3) S.sfx('pulse');
        update(current,rest);
        const n = number('loss',hit,'−'+hit,i);
        n.style.setProperty('--weight',.72+.37*weight);
        root.classList.add('blood');
        if (soft) return;
        pt.glyph('wound',x+(i-(count-1)/2)*r*.65,y,r*(.86+weight*.53),k ? boss.color : '#ea957e',k ? .52 : 1,.4);
        pt.burst(x,y,18+34*weight,{kind:'shard',r:6,v:390+200*weight,life:.35,cols:['#ffcd96','#eb876a','#3d1719']});
        const distance = 6+weight*19;
        anim.push($('#app').animate([{transform:'none'}, {transform:'translateY('+distance+'px)',offset:.14},
          {transform:'translateY(-4px)',offset:.45}, {transform:'none'}],275), FX.shake(bar,distance*.55,305));
        if (!shook && dmg/max >= .18 && navigator.vibrate && navigator.userActivation?.hasBeenActive) {
          shook = true; navigator.vibrate(30);
        }
      });
    }
    if (shield > blocked + saved && !raid) frame(count ? settle-tempo.dissolve : 0, () => {
      S.sfx('dissolve'); pt.glyph('dissolve',x,y,r*.75,'#85ecff',1,.29);
      update(endHp,saved);
    });
    const change = raid ? (count ? duration-550 : 0) : last + (count ? tempo.status : 0);
    if (status) frame(change,status);
    if (defeat) frame(raid ? duration-405 : settle-tempo.fallen, () => {
      if (!raid) stopBody();
      root.classList.add('fallen'); S.sfx('fallen');
      const mark = document.createElement('div');
      mark.className = 'last-heart';
      mark.innerHTML = Icons.I('heart').repeat(2);
      root.append(mark);
      pt.burst(x,y+r*.62,28,{ kind:'shard',col:'#eb987a',r:6,v:230,g:680,life:.31 });
      if (!soft) anim.push(bar.animate([{transform:'none'},{transform:'translateY(2em) rotate(6deg)',opacity:.1}],
        raid ? 405 : {duration:tempo.fallen,fill:'forwards'}));
    });
    function quiet(skipped) {
      skill?.stop();
      pt.clear();
      pt.draw(0,true);
      document.querySelectorAll('.counter ~ .gain').forEach(e => e.remove());
      if (skipped || count) document.querySelectorAll('.counter ~ .sig').forEach(e => e.remove());
    }
    if (!raid) frame(settle, quiet);
    return timeline(duration,null,skipped => {
      if (!raid) {
        removeEventListener('pagehide', skip);
        removeEventListener('resize', stopBody);
        boss.reset();
        if (skipped) {
          quiet(true);
          for (const el of document.querySelectorAll('#bk,#phase,.active-relic')) {
            el.getAnimations().forEach(a=>a.cancel());
            el.classList.remove('active-relic');
          }
        }
        if (!count) document.querySelectorAll('.counter ~ .sig').forEach(e => e.remove());
      }
      if (skipped || !raid) anim.forEach(a=>a?.cancel());
      if (skipped && raid) pt.clear();
      root.remove(); update(endHp,raid ? shield-blocked : saved,true);
    },cues,true,raid ? 0 : tempo.lock);
  }
  incoming.plan = incomingPlan;

  function prize(id) {
    const tower = document.body.classList.contains('home') && window.Tower;
    const card = (tower || R).CARDS[id], r = tower ? ['', 'common', 'rare', 'legend'][tower.RARITY[id]] : card.rar;
    S.sfx('reveal', r);
    if (r !== 'rare' && r !== 'legend') return;
    gain('star', R.RAR[r] + '・' + card.name, 'prize ' + (r === 'legend' ? 'gold' : 'sky'));
    pt.burst(innerWidth / 2, innerHeight * .36, r === 'legend' ? 80 : 35, { kind: 'star', cols: [r === 'legend' ? '#f2c94c' : '#93c9e0', '#fffdf4'] });
  }
  function heat(n) {
    $('#stage').style.setProperty('--heat', Math.min(n, 5) * .13);
  }
  const levels = [
    // 占最大生命、時間、字級（vh）、停格、震幅、粉筆屑
    [0,   330,  6,  0,  0,  6],
    [.08, 480,  9, 20,  2, 16],
    [.18, 760, 12, 40,  5, 32],
    [.32,1080, 16, 64,  9, 56],
    [.55,1540, 20, 90, 14, 94]
  ];
  function tier(dmg, max, record) {
    const base = levels.filter(([ratio]) => dmg / max >= ratio).length - 1;
    return Math.min(4, base + (record && base > 0 ? 1 : 0));
  }
  const fmt = n => Number.isInteger(n) ? n : +n.toFixed(2);
  function steps(parts) {
    let value = 0;
    return parts.map(p => {
      value = p.value ?? (p.op === '+' ? value + p.n : value * p.n);
      return { ...p, value };
    });
  }
  function hp(bar, n, max, instant) {
    if (!bar) return;
    bar.style.setProperty('--h', n / max);
    const b = bar.querySelector('b'); b.hp = n; b.run = null; b.textContent = n + '／' + max;
    if (instant || FX.calm()) {
      for (const a of bar.getAnimations({ subtree: true })) a.finish();
    } else if (performance.now() - (bar.lastLight ?? -Infinity) >= 350) {
      bar.lastLight = performance.now();
      const light = boss.id && $('.counter') ? [{ scale:'1 .35' }, { scale:'1 1' }] : [{ opacity:.12 }, { opacity:1 }];
      bar.querySelector('.now').animate(light,135);
    }
  }
  // 每擊只讀一次位置。每張牌有自己的底數及護甲，剪紙和朱筆也走相同的結算。
  function blow(shots) {
    skip();
    const list = Array.isArray(shots) ? shots : [shots];
    const bar = $('#foe .hpbar') || $('.bossbar .hpbar'), soft = FX.calm();
    const [x, y, w] = center(), top = Math.min(y, innerHeight * .43);
    const rapid = performance.now() - lastHit < 850;
    if (!rapid && performance.now() - lastHit > 2500) degree = 0;
    lastHit = performance.now();
    $('#floats .reckon')?.remove();
    const root = document.createElement('div');
    root.className = 'reckon';
    root.style.setProperty('--cy', top + 'px');
    root.innerHTML = '<div class="halo"></div><div class="sum-core"><div class="chalk-rays"></div><div class="sum-chips"></div><b class="amount"></b><div class="breakdown"></div><strong class="stamp">本趟最高</strong></div>';
    $('#floats').append(root);
    const q = s => root.querySelector(s), num = q('.amount'), core = q('.sum-core'), chips = q('.sum-chips'), detail = q('.breakdown');
    const animations = [];
    let total = 0, current = null;
    const plan = list.map(o => {
      const t = o.quiet ? 0 : tier(o.raw - (o.blocked || 0), o.max, o.record);
      const ms = o.finale ? o.finale.land + 440 : o.after && list.length > 2 ? Math.min(420, 1500 / list.length) : levels[t][1] * (rapid && !o.kill ? .68 : 1);
      const p = steps(o.parts), start = total;
      total += ms;
      const gap = o.finale ? 340 : ms * .53 / Math.max(1, p.length - 1);
      const strike = !soft && !o.finale && o.dmg && window.Strike && Strike.of(o) !== 'now' ? window.Strike : null;
      return { o, t, p, ms, start, gap, hit: false, strike };
    });
    function begin(a) {
      const { o, t, ms } = a;
      if (current?.strike && !a.strike) {
        current.strike.clear();
        q('.halo').hidden = false;
        root.style.setProperty('--cy', top + 'px');
        num.style.webkitTextStroke = num.style.paintOrder = '';
      }
      current = a;
      num.style.translate = '';
      root.dataset.tier = t; root.dataset.raw = o.raw;
      const wide = !o.finale && t === 4 && performance.now() - lastWide >= 400;
      if (wide) lastWide = performance.now();
      root.classList.toggle('wide', wide);
      root.classList.toggle('hot', o.heat >= 3);
      root.classList.toggle('record', !!o.record);
      root.classList.remove('landed');
      const digits = Math.max(String(o.raw).length, ...a.p.map(p => String(fmt(p.value)).length));
      root.style.setProperty('--size', Math.min(innerHeight * levels[t][2] / 100, innerWidth * 1.04 / Math.max(3, digits)) + 'px');
      if (a.strike) a.strike.prepare(a, root, x, y, w, pt.hues);
      detail.replaceChildren(); chips.replaceChildren();
      if (o.finale) {
        root.style.removeProperty('--cy');
        root.style.setProperty('--size', '10vh');
        root.classList.add('finisher');
        root.style.setProperty('--accent', o.finale.color);
        pt.finale(true);
        return;
      }
      if (!soft) {
        const slow = o.kill ? .15 : .08;
        core.animate([{ transform: 'translateY(5vh) scale(.68)', opacity: .2 },
          { transform: 'translateY(2vh) scale(1)', opacity: 1, offset: .1 },
          { transform: 'translateY(2vh) scale(1.06)', offset: .74 - slow - .09 },
          { transform: 'translateY(5vh) scale(.76)', offset: .74 - slow },
          { transform: 'translateY(-1vh) scale(1.12)', offset: .74 },
          { transform: 'scale(1)', offset: .84 }, { transform: 'scale(.96)' }], ms);
      }
    }
    function bump(a, i) {
      const { p, gap } = a, step = p[i], mult = step.op === '×';
      const el = document.createElement('span');
      el.className = 'sum-chip' + (mult ? ' times' : '');
      el.innerHTML = window.Icons.I(step.k) + esc(step.label) + (i ? ' <b>' + step.op + fmt(step.n) + '</b>' : '');
      chips.append(el);
      if (chips.children.length > 3) chips.firstChild.remove();
      if (a.o.finale && !soft) {
        el.animate([{ transform: 'translateX(' + (i % 2 ? 22 : -22) + 'vw) rotate(-14deg)', opacity: 0 },
          { transform: 'translateY(var(--drop)) scale(.65)', offset: .6 },
          { transform: 'none' }], { duration: 250, easing: 'linear' });
      } else if (!soft && i) {
        el.animate([{ transform: 'translateX(' + (i % 2 ? 12 : -12) + 'vw) rotate(-12deg) scale(.7)', opacity: .2 },
          { transform: 'translateX(0)', opacity: 1 }], { duration: Math.min(100, gap * .48), easing: 'ease-out' });
      }
    }
    function collide(a, i) {
      const { p, t, gap } = a, step = p[i], mult = step.op === '×';
      num.textContent = fmt(step.value);
      S.sfx('step', { degree: degree++, tier: t, heavy: mult });
      if (degree > 21) degree -= 5;
      if (a.o.finale) {
        const final = i === p.length - 1;
        const size = Math.min(innerHeight * [.1, .15, .21, .4][i], innerWidth * 1.42 / Math.max(3, num.textContent.length));
        root.style.setProperty('--size', size + 'px');
        if (final) root.classList.add('slam', 'wide');
        if (!soft) num.animate(final ? [
          { transform: 'translateY(-40vh) scale(1.2)', opacity: .25 },
          { transform: 'translateY(0) scale(1)', opacity: 1 }
        ] : [{ transform: 'scale(1.16)' }, { transform: 'none' }],
        { duration: final ? 240 : 170, easing: final ? 'ease-in' : 'ease-out' });
        return;
      }
      if (soft) return;
      const stop = mult && !a.o.quiet ? Math.min(60, gap * .5) : 0;
      const scale = mult ? 1.26 : 1.12;
      num.animate([{ transform: 'translateY(-.07em) scale(' + scale + ')' }, { transform: 'none' }],
        { duration: Math.min(145, gap * .65), delay: stop, fill: 'backwards', easing: 'ease-out' });
      if (i && !a.o.quiet) animations.push(FX.shake($('#boss'), mult ? 4 : 1.6, 90));
      if (mult && !a.o.quiet) {
        freezeTo = performance.now() + stop;
        q('.chalk-rays').animate([{ opacity: .84, transform: 'scale(.65)' }, { opacity: 0, transform: 'scale(1.15)' }], 165);
      }
    }
    function land(a, instant) {
      const { o, t } = a, [, , , stop, power, dust] = levels[t];
      a.hit = true;
      hp(bar, o.hp, o.max, instant);
      num.textContent = o.dmg;
      root.dataset.dmg = o.dmg;
      root.classList.add('landed');
      const overflow = o.raw - (o.blocked || 0) - o.dmg;
      root.dataset.overflow = overflow; root.dataset.blocked = o.blocked || 0;
      detail.innerHTML = (o.blocked ? '<span class="peel">擋下 ' + o.blocked + '</span>' : '') +
        (overflow ? '<span>' + (o.kill ? '超出 ' : '保留 ' ) + overflow + '</span>' : '') +
        (o.kill ? '<span>擊倒</span>' : '');
      if (o.kill) {
        boss.reset();
        boss.goneTo = 1; window.Tunes?.fall(o.raid);
        if (instant) boss.gone = 1;
        else if (o.raid && !soft) slowTo = performance.now() + (o.finale ? 840 : 520);
      }
      if (!instant) o.after?.forEach(o.effect);
      if (instant) return;
      if (a.strike && S.hit) S.hit(Strike.of(o), t, o);
      else S.sfx(o.dmg ? 'impact' : 'guard', t);
      if (soft) return;
      if (t >= 2 && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate([0, 0, 15, 25, 40][t]);
      if (!o.raid && !o.finale && !o.kill && o.dmg && (t>=2 || o.dmg>=o.max*.12)) {
        // 弧光斬當下會擷取畫布分片，先讓切片取得受傷表情。
        const snapshot=a.strike && !o.quiet && a.strike.of(o)==='b';
        if (boss.start({hurt:true,length:280,snapshot},performance.now()))
          num.style.translate = boss.id==='09' ? '24vw' : '-24vw';
      }
      if (a.strike) {
        animations.forEach(anim => anim?.cancel());
        freezeTo = a.strike.land(boss, sceneTime);
        return;
      }
      if (!o.finale && o.dmg && !o.quiet) {
        if (performance.now()-lastWhite >= 350) {
          lastWhite = performance.now(); boss.hurt = .44 + t * .14;
        }
        animations.push($('#boss').animate([{ transform:'none' },
          { transform:'translateY(-8%) rotate(7deg) scale(.89)',offset:.26 }, { transform:'none' }],260));
      }
      freezeTo = performance.now() + stop;
      if (power) animations.push(FX.shake($('#app'), power, 80 + t * 35));
      const color = o.heat >= 3 ? '#ffbd65' : t >= 2 ? '#f2c94c' : '#93c9e0';
      pt.burst(x, y, dust + Math.min(5, o.heat || 0) * 2, { v: 170 + 105 * t, life: .17 + t * .085, cols: ['#fffdf4', color, o.tint || color] });
      if (t >= 2) pt.ring(x, y, w * (.25 + t * .08), color);
      if (t >= 3) pt.slash(x, y, w * .92, -.65);
      const life = o.finale ? 440 : a.ms * .26;
      for (const [i, digit] of [...String(o.raw)].entries()) {
        const bit = document.createElement('i'); bit.textContent = digit; bit.className = 'crumb'; core.append(bit);
        if (o.finale) {
          const side = i % 2 ? -1 : 1;
          bit.animate([{ opacity: .85, transform: `translateX(${side * 21}vmin)` },
            { opacity: 0, transform: `translate(${side * (45 + 5 * i)}vmin,-12vh) rotate(${side * 60}deg) scale(.25)` }], life);
          continue;
        }
        bit.animate([{ opacity: .8, transform: 'scale(1)' },
          { opacity: 0, transform: 'translate(' + ((i % 2 ? -1 : 1) * (10 + i * 4)) + 'vw,-8vh) rotate(40deg) scale(.4)' }], life).onfinish = () => bit.remove();
      }
      if (o.blocked) q('.peel').animate([{ transform: 'translate(2em,-2em)' }, { transform: 'rotate(-6deg)' }], life);
      if (overflow && o.kill && !o.finale) detail.children[o.blocked ? 1 : 0].animate([
        { transform: 'translateY(1em) scale(.8)', opacity: .5 }, { transform: 'translateY(-.4em)' }], life);
      if (o.record && !o.finale) q('.stamp').animate([{ transform: 'rotate(-9deg) scale(1.28)' }, { transform: 'rotate(-9deg)' }], life * .6);
      if (o.kill) {
        if (!o.raid) boss.gone = .22;
        pt.burst(x, y, 46, { v: 280, g: 240, r: 6, kind: 'star', life: .6, cols: [color, '#fffdf4'] });
      }
    }
    const cues = [];
    for (const a of plan) {
      const fin = a.o.finale;
      cues.push([a.start, () => begin(a)]);
      if (fin && !soft) {
        let lastLight = -Infinity;
        const climax = performance.now() + fin.beats.at(-1);
        fin.schedule({ x, y, w, cue: (at, run) => cues.push([a.start + at, run]),
          hit(strength, power) {
            // 連斬每刀都有震感，但魔王泛白至少相隔 350 ms。
            const now = performance.now();
            if (now - lastLight >= 350 && (strength === 1 || now < climax - 350)) {
              boss.hurt = strength; lastLight = now;
            }
            animations.push(FX.shake($('#app'), power));
          },
          flash(color, opacity) {
            const el = document.createElement('div'); el.className = 'flash'; el.style.background = color;
            root.prepend(el);
            el.animate([{ opacity }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
          }
        });
      }
      a.p.forEach((_, i) => {
        const at = a.start + (fin ? fin.beats[i] : i * a.gap);
        const lead = fin ? 150 : i ? Math.min(100, a.gap * .48) : 0;
        cues.push([at - lead, () => bump(a, i)], [at, () => collide(a, i)]);
      });
      const o = a.o;
      if (!fin && !o.quiet) {
        const id = o.id || 'strike';
        cues.push([a.start + a.ms*.49, () => {
          S.sfx(id, a.t);
          if (a.strike) a.strike.move();
          else if (!soft) pt.move(id,x,y,w,a.t);
        }]);
      }
      if (o.blocked || o.shell) {
        cues.push([a.start + a.ms*.52, () => {
          S.sfx('clang');
          pt.glyph('clang',x,y,w*.39,'#ffb254',2,.21);
          pt.burst(x,y,36,{kind:'star',r:4,v:530,life:.23,cols:['#ff973e','#fff2a0']});
        }]);
        if (o.breaks) cues.push([a.start+a.ms*.63, () => {
          S.sfx('fracture'); boss.shell = 0;
          pt.glyph('fracture',x,y,w*.39,'#ffb254',2,.36);
          pt.burst(x,y,36,{kind:'shard',r:9,v:470,col:'#ffc582',life:.41});
        }]);
      }
      cues.push([a.start + (fin ? fin.land : a.ms * .74), () => { o.armor?.(); land(a, false); }]);
    }
    return timeline(total, null, instant => {
      const a = plan.at(-1);
      if (a.o.finale) { pt.finale(false); if (instant) pt.clear(); }
      if (instant) {
        pt.clear();
        // 被略過的攻擊仍要套用反震等後續狀態。
        for (const step of plan) if (!step.hit) step.o.after?.forEach(step.o.effect);
        a.o.armor?.(true);
        if (FX.reduced.matches && !a.o.finale) {
          for (const {o,t} of plan) {
            if (!o.quiet) S.sfx(o.id || 'strike',t);
            if (o.blocked || o.shell) S.sfx('clang');
            if (o.breaks) S.sfx('fracture');
            S.sfx(o.dmg ? 'impact' : 'guard',t);
          }
        }
        for (const anim of animations) anim?.cancel();
        for (const anim of root.getAnimations({ subtree: true })) anim.cancel();
        boss.hurt = 0;
        if (current !== a) {
          root.dataset.tier = a.t; root.dataset.raw = a.o.raw;
          root.classList.toggle('record', !!a.o.record);
        }
        chips.textContent = a.p[0].label;
      }
      if (!a.hit || instant) land(a, true);
      if (instant) {
        root.classList.remove('wide');
        setTimeout(() => root.remove(), 270);
      }
      else root.remove();
    }, cues);
  }

  return { shut, $, ART, rnd, wait, esc, today, cut, boss, pt, toast, float, banner, entrance, meet, fell, rehearse, ask, glide, get calm() { return FX.calm(); }, intensity, pulse, gain, heat, prize, timeline, skip, tier, sure, cardHTML, digits, scene, center, blow, signal, showEffect, drill, incoming, relic, hp };
})();
