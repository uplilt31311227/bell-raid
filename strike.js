/* 課堂討伐：出招與命中共用貼圖。時間單位 ms，座標以命中點為原點。 */
window.Strike = (function () {
  'use strict';
  const stops = [35, 52, 76, 102, 130];
  const radius = [.26, .39, .56, .73, .94];
  const force = [.12, .25, .46, .7, 1];
  const colors = { a: '#ffcf54', b: '#46ebff', c: '#ff8126' };
  const tau = Math.PI * 2, rand = Math.random, decay = Math.exp;
  const unit = n => Math.max(0, Math.min(1, n));
  /* 三種打擊：a 星芒輝擊、b 弧光斬、c 重擊碎光。沒列在 cards 的牌一律用 style（b）。
     之後擴充屬性牌，在這裡加一行「牌 id: 風格」就會連畫面帶聲音一起換，例如 blaze: 'c'。 */
  const cards = {
    chain: 'a', string: 'a', clasp: 'a', pour: 'a', pearl: 'a',
    guard: 'c', steady: 'c', proxy: 'c', stack: 'c', echo: 'c', crumble: 'c', bedrock: 'c',
    relay: 'b', debut: 'b', insight: 'b', chorus: 'b', jot: 'b', rush: 'b', flow: 'b', gale: 'b',
    strike: 'b', pierce: 'b', rescue: 'b', cheer: 'b', dawn: 'b',
    dab: 'b', seep: 'b', splash: 'b', blot: 'b'
  };
  const inkCards = new Set(['dab', 'seep', 'splash', 'blot']);
  let style = 'b', lastWhite = -Infinity, shot, raf, canvas, ctx;
  const boss = document.getElementById('boss'), app = document.getElementById('app');

  // 所有漸層、描邊和光暈在出牌前一次畫好。
  function tile(w, h, paint) {
    const el = document.createElement('canvas');
    el.width = w; el.height = h;
    paint(el.getContext('2d'));
    return el;
  }
  function gradient(g, stops) {
    for (const [at, color] of stops) g.addColorStop(at, color);
    return g;
  }
  function glow(color, hot = true) {
    return tile(256, 256, c => {
      c.fillStyle = gradient(c.createRadialGradient(128,128,0,128,128,128), hot ?
        [[0,'white'],[.11,'white'],[.23,color+'ec'],[.47,color+'66'],[.75,color+'1e'],[1,color+'00']] :
        [[0,color],[.45,color+'78'],[1,color+'00']]);
      c.fillRect(0,0,256,256);
    });
  }
  function polygon(c, fill, ...points) {
    c.beginPath();
    for (let i=0; i<points.length; i+=2) c.lineTo(points[i], points[i+1]);
    c.closePath(); c.fillStyle = fill; c.fill();
  }
  function ring(color, thick) {
    return tile(640,640,c => {
      c.beginPath(); c.arc(320,320,290,0,tau);
      for (const [width, col] of thick ?
        [[55,color+'29'],[32,color+'65'],[14,color],[5,'#fff8be']] :
        [[10,color+'44'],[4,color],[1.8,'#ffffff']]) {
        c.strokeStyle = col; c.lineWidth = width; c.stroke();
      }
    });
  }
  function needle(color) {
    return tile(192,24,c => {
      const g = gradient(c.createLinearGradient(0,0,192,0),[[0,color+'00'],[.67,color],[.98,'white']]);
      polygon(c,color+'50',0,12,179,1,192,12,179,23);
      polygon(c,g,0,12,183,7,192,12,183,17);
    });
  }
  function star() {
    return tile(768,256,c => {
      c.translate(384,128);
      for (let i=0; i<4; i++) {
        const length = i%2 ? 128 : 384;
        c.beginPath(); c.moveTo(0,-41);
        c.bezierCurveTo(12,-5,27,-5,length,0);
        c.bezierCurveTo(27,5,12,5,0,41);
        c.fillStyle = '#fffdf0'; c.shadowBlur = 9; c.shadowColor = '#ffae21'; c.fill();
        c.rotate(Math.PI/2);
      }
    });
  }
  function crescent(ink) {
    return tile(768,256,c => {
      // 兩道弧的曲率不同，刃口在右端聚成寬尖。
      c.shadowBlur = 18; c.shadowColor = ink ? '#161d36' : '#6146ff';
      for (const [dy, color] of ink ? [[34,'#0c1021'],[13,'#25334f'],[0,'#96b5c8']] : [[34,'#7552ff99'],[13,'#58d7ff'],[0,'#ffffff']]) {
        c.beginPath(); c.moveTo(8,223);
        c.bezierCurveTo(242,53-dy,555,53-dy,757,169);
        c.quadraticCurveTo(677,143+dy,605,155+dy);
        c.bezierCurveTo(419,102+dy,194,124,8,223);
        c.fillStyle = color; c.fill();
        c.shadowColor = ink ? '#587491' : '#46eaff';
      }
      c.beginPath(); c.moveTo(100,142); c.quadraticCurveTo(400,-35,700,105);
      c.strokeStyle = ink ? '#13192b' : '#a78aff'; c.lineWidth = 3; c.stroke();
    });
  }
  function rock() {
    return tile(48,48,c => {
      polygon(c,'#542419',2,20,12,5,35,3,46,25,30,45,9,37);
      polygon(c,'#bb4b1a',2,20,12,5,35,3,28,18,14,27);
      polygon(c,'#ff9e30',2,20,12,5,35,3,18,10);
      polygon(c,'#fffbc1',2,20,12,5,26,4,13,8);
      polygon(c,'#8d3820',28,18,35,3,46,25,30,45);
      polygon(c,'#ff7b23',35,3,46,25,37,34,42,23);
    });
  }
  function crack() {
    return tile(384,180,c => {
      c.shadowBlur = 9; c.shadowColor = '#ff5209';
      function branch(x,y,length,width,depth) {
        const n = depth ? 10 : 5;
        for (let i=0; i<n; i++) {
          const dx = length/n*(.62+rand()*.65);
          const dy = (rand()-.5)*length/n*1.55;
          const size = width*(1-i/n)*(.55+.75*rand());
          polygon(c,'#ff6b1a',x-2,y-size,x+dx,y+dy-size*.6,x+dx+2,y+dy+size*.6,x-2,y+size);
          polygon(c,'#fffac6',x-1,y-size*.48,x+dx+1,y+dy,x-1,y+size*.48);
          x+=dx; y+=dy;
          if (depth && (i===2 || i===5 || i===7)) {
            c.save(); c.translate(x,y); c.rotate((i===5 ? 1 : -1)*(.49+rand()*.6));
            branch(0,0,50+rand()*62,3,0); c.restore();
          }
        }
      }
      branch(0,90,354,7,1);
    });
  }
  const cache = {}, accents = {};
  function surface() {
    if (!canvas) {
      canvas = document.createElement('canvas'); canvas.id = 'strike';
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:40;pointer-events:none;mix-blend-mode:plus-lighter';
      canvas.setAttribute('aria-hidden','true');
      document.getElementById('fx').after(canvas);
      ctx = canvas.getContext('2d');
    }
    canvas.hidden = false;
    const scale = Math.min(1.5, devicePixelRatio || 1);
    const width = Math.floor(innerWidth*scale), height = Math.floor(innerHeight*scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
    }
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.globalCompositeOperation = 'lighter';
  }
  function warm(k) {
    if (k==='now' || FX.calm() || cache[k]) return;
    const ink = k === 'ink', hue = ink ? '#273651' : colors[k];
    const sprites = { core:glow(hue), beam:needle(hue), ring:ring(hue,k==='c'),
      gem:tile(40,64,c => {
        polygon(c,hue,20,0,38,32,20,64,2,32);
        polygon(c,'white',20,3,27,32,20,61,13,32);
      }) };
    if (k==='a') sprites.star = star();
    if (k==='b' || ink) {
      sprites.blade = crescent(ink); sprites.violet = glow(ink ? '#172031' : '#874cff',false);
      sprites.shard = tile(60,30,c => {
        polygon(c,ink ? '#152033' : '#8072ff',0,27,42,2,59,7,28,23);
        polygon(c,ink ? '#587491' : '#bafaff',0,27,42,2,59,7);
        polygon(c,'white',0,27,42,2,26,14);
      });
    }
    if (k==='c') {
      sprites.rock = rock(); sprites.smoke = glow('#a87856',false);
      sprites.cracks = Array.from({length:5},crack);
    }
    cache[k] = sprites;
  }
  function stamp(img, x, y, w, h, alpha=1, angle=0) {
    if (alpha < .01 || !w || !h) return;
    ctx.globalAlpha = Math.min(1,alpha);
    if (!angle) return ctx.drawImage(img,x-w/2,y-h/2,w,h);
    ctx.save(); ctx.translate(x,y); ctx.rotate(angle);
    ctx.drawImage(img,-w/2,-h/2,w,h); ctx.restore();
  }
  function radial(img, a, distance, w, h, opacity) {
    stamp(img,Math.cos(a)*distance,Math.sin(a)*distance,w,h,opacity,a);
  }

  // WebGL 畫布不保留上一幀。命中時重畫一次，取同一幀做反白或沿第一刀分片。
  function snapshot(s, model, time) {
    const white = s.k==='a' && s.t>=3 && s.start-lastWhite>=510;
    if (!white && (s.k!=='b' || s.quiet)) return;
    model.draw(time,0);
    const size = Math.min(768,boss.width);
    if (white) {
      lastWhite = s.start;
      s.shade = document.createElement('div');
      s.shade.style.cssText = 'position:fixed;inset:0;background:#040516ad;pointer-events:none';
      boss.parentElement.before(s.shade);
    }
    for (const side of white ? [0] : [-1,1]) {
      const layer = tile(size,size,c => {
        if (side) {
          const slope = Math.tan(s.angles[0])*.5;
          c.scale(size,size);
          polygon(c,'black',0,.52-slope,1,.52+slope,1,.52+side,0,.52+side);
          c.globalCompositeOperation = 'source-in';
          c.drawImage(boss,0,0,1,1);
        } else {
          c.drawImage(boss,0,0,size,size);
          c.globalCompositeOperation = 'source-in';
          c.fillStyle = '#fffce5'; c.fillRect(0,0,size,size);
        }
      });
      layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      layer.style.left = boss.offsetLeft + 'px'; // 兩隻一群時主怪不在正中
      boss.after(layer); s.layers.push({layer,side});
    }
    if (!white) boss.style.opacity = '0';
  }
  function join(s) {
    s.shade?.remove(); s.shade = null;
    for (const {layer} of s.layers) layer.remove();
    s.layers.length = 0;
    boss.style.opacity = s.opacity;
  }
  function react(s, u, age) {
    const heavy = s.k==='c', cut = s.k==='b';
    const second = cut && age>=s.split ? decay(-(age-s.split)/46) : 0;
    const fall = decay(-u/(heavy ? 116 : 81));
    const push = s.f * (fall*Math.cos(u/(heavy ? 67 : 52)) + second*.55);
    const dx = heavy ? .03 : cut ? .085 : .06, dy = heavy ? .14 : cut ? -.065 : -.094;
    const sx = heavy ? -.12 : cut ? .095 : -.14, sy = heavy ? -.27 : cut ? -.17 : .09;
    const transform = 'translate('+dx*push*100+'%,'+dy*push*100+'%) rotate('+push*(cut ? -8 : 6)+'deg) scale('+(1+sx*push)+','+(1+sy*push)+')';
    boss.style.transform = transform;
    if (s.layers.length) {
      if (s.shade ? u>0 : age>s.split+90) join(s);
      else for (const {layer,side} of s.layers) {
        const gap = side*(1+5*s.f)*unit(1-(age-s.split)/90);
        layer.style.transform = transform+' translate('+gap+'%,'+gap*Math.tan(s.angles[0])+'%)';
      }
    }
    const kick = s.f*(heavy ? 1.24 : 1);
    const jolt = (Math.cos(u*.087)*decay(-u/68)+second*.64)*kick;
    const zoom = 1+kick*(.073*fall+.032*second);
    const down = (zoom-1)*innerHeight*.28 + (heavy ? .017 : -.006)*jolt*Math.min(innerWidth,innerHeight);
    app.style.transform = 'translate('+(heavy ? .38 : 1.1)*jolt+'vmin,'+down+'px) scale('+zoom+')';
  }

  function prepare(a, root, x, y, w, hues) {
    clear();
    const {t,o} = a, k = of(o), quiet = !!o.quiet;
    const ink = inkCards.has(o.id), color = ink ? '#273651' : hues[o.id] || hues.strike;
    const r = Math.min(w*1.2, Math.min(innerWidth,innerHeight)*.74)*radius[t]*(quiet ? .69 : 1);
    const f = force[t]*(quiet ? .56 : 1);
    const palette = ink ? 'ink' : k;
    surface(); warm(palette);
    const sprites = cache[palette];
    accents[color] ??= glow(color,false);
    const angles = [-.59,.68,-1.21].slice(0,t===4 ? 3 : t>=2 ? 2 : 1);
    const finish = !quiet && (o.kill || o.record);
    const n = quiet ? 10 : 24+t*14;
    const particles = Array.from({length:n},(_,i) => ({
      angle:tau*(i+rand())/n, v:.42+.8*rand(), size:.4+rand(), spin:rand()*12-6, offset:rand()-.5
    }));
    shot = { k,t,r,f,x,y,quiet,finish,angles,particles,sprites,accent:accents[color],layers:[],
      stop: quiet ? 26 : stops[t], split:104+t*8, duration:a.ms*.25,
      original:boss.style.transform, camera:app.style.transform, opacity:boss.style.opacity };
    // 數字在核心上緣，保留上方算式的空間。
    root.querySelector('.halo').hidden = true;
    const size = Math.min(parseFloat(root.style.getPropertyValue('--size')),innerHeight*.146);
    root.style.setProperty('--size',size+'px');
    root.style.setProperty('--cy',Math.max(size*.68+innerHeight*.175,y-size*.61-r*.19)+'px');
    const num = root.querySelector('.amount');
    num.style.webkitTextStroke = '.038em #281b18'; num.style.paintOrder = 'stroke fill';
  }
  function windup(s, k) {
    const {r,sprites:p,particles,angles} = s;
    const pull = 1-k*k;
    if (s.k==='b') {
      angles.forEach((angle,i) => {
        const sweep = unit((k-.36-i*.12)*2.5);
        radial(p.blade,angle,(sweep-1)*r*1.95,r*2.38,r*.49,sweep*.8);
      });
    } else {
      for (let i=0; i<particles.length; i+=2) {
        const b = particles[i];
        if (s.k==='a') radial(p.beam,b.angle,r*(.09+pull*b.v),r*(.14+.22*pull),r*.027,k);
        else stamp(p.rock,b.offset*r*1.35,-r*(.2+pull*b.v),r*.084*b.size,r*.075*b.size,k*.9,k*b.spin);
      }
      if (s.k==='a') stamp(p.star,0,0,r*k,r*.62*k,.78*k,pull*.6);
      else stamp(p.ring,0,0,r*(.6+pull),r*(.22+.37*pull),.65*k);
    }
    const d = r*(.24+.45*k);
    stamp(s.accent,0,0,d*1.45,d*1.45,k);
    stamp(p.core,0,0,d,d,k*k);
  }
  function starlight(s,u) {
    const {r,t,sprites:p,particles} = s;
    const fade = decay(-u/82), travel = 1-decay(-u/154);
    const span = Math.max(3.2*r,t>=2 ? innerWidth*(.87+.085*t) : 0);
    stamp(p.core,0,0,span,r*.135,fade*.59);
    stamp(p.star,0,0,span*(1+.15*travel),r*1.91*fade,decay(-u/118));
    const d = r*(1.03+travel*1.58);
    stamp(p.ring,0,0,d,d,decay(-u/125));
    for (const [i,b] of particles.entries()) {
      const dist = r*b.v;
      radial(p.beam,b.angle,dist*(.81+travel),dist*(.91+.5*b.offset)*fade,r*.026*b.size,decay(-u/103));
      if (i%2) continue;
      const a = b.angle+.17, l = dist*(.56+.89*travel);
      const size = (2+r*.035)*b.size;
      stamp(p.gem,Math.cos(a)*l,Math.sin(a)*l+r*u*.00055,size*.7,size,
        unit((490-u)/250)*(.67+.33*Math.sin(b.spin+u*.03)),b.spin*u*.0003);
    }
  }
  function slash(s,u,age) {
    const {angles,r,t,sprites:p,particles} = s;
    const z = age-s.split, burst = z<0 ? 0 : decay(-z/64);
    const fade = decay(-u/39);
    angles.forEach((a,i) => {
      const len = r*(i===2 ? 2.15 : 2.74);
      const width = r*(.61-t*.056);
      radial(p.blade,a,r*(.18-.61*fade),len,width*1.5,fade*.28);
      radial(p.blade,a,r*(.83-.83*fade),len,width,fade*.89);
      stamp(p.violet,0,0,len,r*.32,.58*fade+.52*burst,a);
      stamp(p.core,0,0,len*1.18,r*(.034+.17*burst),z<0 ? .9 : burst,a);
    });
    if (t===4 && z>=0) {
      stamp(p.blade,0,0,innerWidth*1.21,r*.6,burst);
      stamp(p.core,0,0,innerWidth*1.7,r*.16,burst);
    }
    if (z<0) return;
    for (const [i,b] of particles.entries()) {
      const a = angles[i%angles.length];
      const x = b.offset*r*2.26, y = Math.sign(b.spin)*r*b.v*(.08+z*.003);
      const dx = x*Math.cos(a)-y*Math.sin(a), dy = x*Math.sin(a)+y*Math.cos(a);
      const size = (3+r*.086)*b.size;
      if (i%3===0) stamp(p.core,x*Math.cos(a),x*Math.sin(a),size*3,size*2,burst*.68);
      stamp(p.shard,dx,dy,size,size*.48,unit(1-z/248),a+b.spin*z*.002);
    }
  }
  function shatter(s,u) {
    const {r,t,sprites:p,particles} = s;
    const grow = 1-decay(-u/110), fade = decay(-u/160);
    for (let i=0; i<6+t*2; i++) {
      const a = tau*(i+particles[i].offset*.72)/(6+t*2);
      const len = r*(.55+.51*particles[i].v);
      const img = p.cracks[i%5], part = .62+.38*grow;
      ctx.save(); ctx.rotate(a); ctx.globalAlpha = fade;
      ctx.drawImage(img,0,0,img.width*part,img.height,0,-len*.24,len*part,len*.48);
      ctx.restore();
    }
    const outer = r*(1.33+1.76*grow), inner = r*(.81+.95*grow);
    stamp(p.ring,0,0,outer,outer*.91,fade);
    stamp(p.ring,0,0,inner,inner,fade*.92);
    for (const [i,b] of particles.entries()) {
      const time = .15+u*.0029;
      const x = Math.cos(b.angle)*b.v, y = Math.sin(b.angle)*b.v;
      const dx = x*r*(.63+time), dy = r*(y*.57+(y-.84)*time+.82*time*time);
      const size = r*b.size;
      if (i%3===0) {
        const cloud = size*(.32+.5*grow);
        stamp(p.smoke,x*r*(.54+grow),r*(.32+y*.24-grow*.18),cloud,cloud,.45*fade);
        stamp(p.rock,dx,dy,size*.12,size*.105,unit((480-u)/148),b.angle+b.spin*time);
      } else {
        const h = r*(-.23+b.offset*.4+(-.23-b.v)*time+.64*time*time);
        stamp(p.beam,dx,h,size*.18,size*.037,unit(1-u/389),Math.atan2(-.23-b.v+1.28*time,x));
      }
    }
  }

  function paint(now) {
    const s = shot;
    const age = Math.max(0,now-s.start);
    const u = Math.max(0,age-s.stop);
    if (FX.calm() || (s.hit && u>(s.finish ? 610 : s.quiet ? 185 : 490))) return clear();
    if (s.hit && age<s.stop && s.painted) return;
    ctx.clearRect(0,0,innerWidth,innerHeight);
    ctx.save(); ctx.translate(s.x,s.y);
    if (!s.hit) windup(s,unit(age/s.duration));
    else {
      s.painted = true;
      react(s,u,age);
      const {k,r,sprites:p} = s;
      if (k==='a') starlight(s,u);
      if (k==='b') slash(s,u,age);
      if (k==='c') shatter(s,u);
      // 核心在 land 同步跳到峰值，停格後才衰減。
      const d = r*(k==='c' ? 1.22 : k==='a' ? .93 : .72)*decay(-u/147);
      stamp(s.accent,0,0,d*1.48,d*1.48,.49*decay(-u/95));
      stamp(p.core,0,0,d,d,decay(-u/72));
      if (s.finish && u>65) {
        const v = unit((u-65)/545), dist = r*(.36+1.3*Math.sqrt(v));
        stamp(p.ring,0,0,dist*2,dist*2,.78*(1-v));
        for (let i=0; i<24; i++) {
          const b = s.particles[i];
          radial(p.gem,b.angle+v*.22,dist*b.v,r*.075,r*.034,1-v);
        }
      }
    }
    ctx.restore();
  }
  function frame() {
    paint(performance.now());
    if (shot) raf = requestAnimationFrame(frame);
  }
  function move() {
    if (!shot) return;
    shot.start = performance.now();
    frame();
  }
  function land(model, time) {
    if (!shot || FX.calm()) { clear(); return 0; }
    cancelAnimationFrame(raf);
    const s = shot;
    s.start = performance.now(); s.hit = true;
    snapshot(s,model,time);
    frame();
    return s.start+s.stop;
  }
  function clear() {
    if (!shot) return;
    cancelAnimationFrame(raf);
    join(shot);
    boss.style.transform = shot.original;
    app.style.transform = shot.camera;
    ctx.clearRect(0,0,innerWidth,innerHeight);
    canvas.hidden = true;
    shot = null;
  }
  const of = o => cards[o.id] ?? style;
  new Set([style, ...Object.values(cards)]).forEach(warm);
  return {
    cards, of,
    get style() { return style; },
    set style(k) { style = Object.hasOwn(colors,k) ? k : 'now'; warm(style); },
    get holding() { return shot?.hit; },
    prepare, move, land, clear
  };
})();
