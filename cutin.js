(() => {
  'use strict';
  // 魔王登場的全螢幕動畫。每張圖臉的位置，換圖時要跟著改。
  const faces = { '08.webp': { x: .66, y: .34 }, '09.webp': { x: .64, y: .33 }, '10.webp': { x: .67, y: .30 } };
  const LENGTH = 3200, SOFT = 1800;
  const clamp = x => Math.max(0, Math.min(1, x));
  const step = (t,a,b) => clamp((t-a)/(b-a));
  const out = x => 1-(1-x)**3;
  const smooth = x => x*x*(3-2*x);
  const tau = Math.PI*2;
  function random(seed) {
    return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  function texture(w,h,draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'));
    return canvas;
  }
  function radial(stops) {
    return texture(384,384,c => {
      const g = c.createRadialGradient(192,192,0,192,192,192);
      for (const [p,color] of stops) g.addColorStop(p,color);
      c.fillStyle = g;
      c.fillRect(0,0,384,384);
    });
  }
  let assets;
  function prepare() {
    if (!assets) {
      const r = random(315);
      assets = {
        gold: radial([[0,'#fff9be'],[.1,'#ffbc3da0'],[.45,'#ff710036'],[1,'#ff750000']]),
        mask: radial([[0,'black'],[.62,'black'],[1,'transparent']]),
        edge: radial([[0,'transparent'],[.48,'transparent'],[1,'#01030bea']]),
        points: Array.from({length:176},()=>[r(),r(),r(),r()])
      };
    }
    return assets;
  }

  // 座標以畫面高度 1000 為基準，圖片縮放及裁切都以臉部為錨點。
  function renderer(canvas,img,opt,soft) {
    const f = opt.focus || faces[img.src.split('/').pop().split('?')[0]] || faces['08.webp'];
    const fx = soft ? null : prepare();
    const c = canvas.getContext('2d');
    let W, portrait, X, Y;
    // 文字先烘成貼圖：大字第一次描繪會停頓數百毫秒，不能發生在播放中。
    const words = new Map();
    function word(text,size,line,stroke,fill) {
      const k = canvas.height/1000, id = text+'|'+size+'|'+k;
      if (!words.has(id)) {
        const font = '900 '+size+'px "Noto Serif TC", serif';
        c.save();
        c.font = font;
        const w = c.measureText(text).width+size*.4, h = size*1.6;
        c.restore();
        const tex = texture(Math.ceil(w*k),Math.ceil(h*k),g => {
          g.scale(k,k);
          g.translate(w/2,h/2);
          g.font = font;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.lineJoin = 'round';
          g.lineWidth = line;
          g.strokeStyle = stroke;
          g.strokeText(text,0,0);
          g.fillStyle = fill;
          g.fillText(text,0,0);
        });
        words.set(id,{tex,w,h});
      }
      return words.get(id);
    }
    function photo(scale,dx=0,dy=0) {
      const h = Math.max(1000,W*img.naturalHeight/img.naturalWidth)*scale;
      const w = h*img.naturalWidth/img.naturalHeight;
      const x = Math.min(0,Math.max(W-w,X-f.x*w));
      const y = Math.min(0,Math.max(1000-h,Y-f.y*h));
      c.drawImage(img,x+dx,y+dy,w,h);
    }
    function stamp(tex,x,y,w,h,alpha=1) {
      c.globalAlpha = clamp(alpha);
      c.drawImage(tex,x-w/2,y-h/2,w,h);
      c.globalAlpha = 1;
    }
    function shade(amount=1) {
      stamp(fx.edge,W/2,500,W*1.34,1340,.85*amount);
    }
    function sparks(t,begin) {
      const age = (t-begin)/1000;
      if (age<=0) return;
      c.save();
      c.globalCompositeOperation = 'lighter';
      let i=0;
      for (const [u,v,z,k] of fx.points) {
        const angle = u*tau;
        const p = (age*(.48+v*.55)+k*.22)%1;
        const d = (145+out(p)*(360+z*810))*Math.min(W/850,1);
        const x = X+Math.cos(angle)*d, y = Y+Math.sin(angle)*d+120*p*p;
        if (x<-90 || x>W+90 || y<-90 || y>1090) continue;
        const size = 1+v**4*5;
        c.save();
        c.translate(x,y);
        c.rotate(angle+.12);
        const alpha = Math.min(1,age*18, p*10, (1-p)*3);
        const len = size*(i++%9===0 ? 25 : 3+12*(1-p)**4);
        stamp(fx.gold,0,0,len*4,size*7,alpha*.8);
        c.globalAlpha = alpha;
        c.fillStyle = '#ffd372';
        c.fillRect(-len/2,-size*.32,len,size*.64);
        c.restore();
      }
      c.restore();
    }
    function lettering(t) {
      const chars = Array.from(opt.title);
      const size = Math.min(portrait ? 148 : 222,W*(portrait ? .83:.374)/chars.length);
      const x = W*(portrait ? .5 : .22), y = portrait ? 775 : 505;
      const width = chars.length*size;
      const p = soft ? 1 : step(t,1500,1960);
      if (!p) return;
      c.save();
      c.translate(x,y);
      // 橢圓暗底，四邊都淡出，不露出方框
      c.save();
      c.translate(0,size*.16);
      c.scale(width*.8,size*1.15);
      const bg = c.createRadialGradient(0,0,0,0,0,1);
      bg.addColorStop(0,'#040814c0');
      bg.addColorStop(.5,'#04081480');
      bg.addColorStop(1,'#04081400');
      c.globalAlpha = out(p);
      c.fillStyle = bg;
      c.fillRect(-1,-1,2,2);
      c.restore();
      c.globalAlpha = 1;
      const gold = c.createLinearGradient(0,-size*.5,0,size*.52);
      gold.addColorStop(0,'#fffdf0');
      gold.addColorStop(.56,'#ffefaf');
      gold.addColorStop(1,'#dc8b22');
      chars.forEach((ch,i)=>{
        const q = soft ? 1 : step(t,1500+i*130,1740+i*130);
        if (!q) return;
        c.save();
        c.translate((i-(chars.length-1)/2)*size,-size*.29*(1-q)**3);
        const s = 1+.31*(1-q)**4-.05*Math.sin(Math.PI*q);
        c.scale(s,s);
        c.globalAlpha = clamp(q*4);
        const g = word(ch,size,size*.052,'#0a1019',gold);
        c.drawImage(g.tex,-g.w/2,-g.h/2,g.w,g.h);
        c.restore();
      });
      const sub = soft ? 1 : out(step(t,1880,2190));
      c.globalAlpha = sub;
      c.translate(0,size*(.67+.13*(1-sub)));
      c.fillStyle = '#efc87f';
      c.fillRect(-width*.48,-size*.08,width*.96,1.7);
      const g = word(opt.sub,size*.23,size*.027,'#091019','#fff5d6');
      const fit = Math.min(1,width*.95/g.w);
      c.drawImage(g.tex,-g.w*fit/2,size*.12-g.h*fit/2,g.w*fit,g.h*fit);
      c.restore();
    }

    function banner(t) {
      if (!t) return;
      const slash = out(step(t,0,350)), open = out(step(t,350,900));
      const burst = out(step(t,900,1360)), full = smooth(step(t,1500,2110));
      const shake = 11*(1-step(t,900,1160))**2*Number(t>=900);
      const dx = Math.sin(t*.102)*shake, dy = Math.cos(t*.135)*shake;
      const half = 16*slash+214*open+(310+W*.04)*full;
      const mid = portrait ? 385+115*full : 500; // 直式把橫幅上移，露出眼睛
      const angle = -.0698*(1-full);
      const zoom = portrait ? .02 : .28; // 直式畫面窄，橫幅裡要留得下整張臉
      const scale = 1+zoom+.15*burst-(zoom+.14)*full+.085*step(t,1500,3100);
      const slide = W*((1-step(t,350,725))**3-.057*Math.sin(Math.PI*step(t,485,720))
        +.014*Math.sin(Math.PI*step(t,720,900)));
      const cx = X+slide+dx, cy = Y+dy;
      const span = W*1.1*slash;
      c.save();
      c.translate(dx,dy);
      if (burst && full<1) {
        photo(scale);
        c.globalCompositeOperation = 'destination-in';
        stamp(fx.mask,X,Y,Math.min(W*.8,990)*burst,930*burst);
        c.globalCompositeOperation = 'source-over';
      }
      c.save();
      c.translate(W/2,mid);
      c.rotate(angle);
      c.beginPath();
      c.rect(-W*.55,-half,span,half*2);
      c.clip();
      c.rotate(-angle);
      c.translate(-W/2,-mid);
      c.fillStyle = '#211408';
      c.fillRect(-20,-20,W+40,1040);
      if (open) photo(scale,slide);
      c.globalCompositeOperation = 'lighter';
      for (let i=0;i<86 && full<1;i++) {
        const [u,v,z,k] = fx.points[i];
        const y = 200+v*600;
        const x = W*((u+12-t*(.001+k*.0015))%1);
        const len = W*(.05+z*.34);
        if (x+len>cx-W*.17 && x<cx+W*.17 && Math.abs(y-cy)<205) continue;
        c.globalAlpha = (.12+.6*z**4)*(1-full);
        c.fillStyle = k>.32 ? '#ffab41' : '#fff7cb';
        c.beginPath();
        c.moveTo(x,y);
        c.lineTo(x+len,y-len*.07);
        c.lineTo(x+len,y-len*.07+1+4*k**5);
        c.fill();
      }
      c.restore();
      c.globalCompositeOperation = 'destination-over';
      c.fillStyle = 'rgba(2,4,10,'+(.84*slash)+')';
      c.fillRect(-20,-20,W+40,1040);
      c.globalCompositeOperation = 'lighter';
      if (full<1) {
        c.save();
        c.translate(W/2,mid);
        c.rotate(angle);
        for (const sign of [-1,1]) {
          const y = half*sign;
          stamp(fx.gold,span/2-W*.55,y,span*1.4,86,.76);
          c.fillStyle = '#ffce72';
          c.fillRect(-W*.55,y-2,span,4);
          c.fillRect(-W*.55,y+sign*11,span,1);
        }
        stamp(fx.gold,span-W*.55,0,560,160,1-open);
        c.restore();
      }
      if (burst && full<1) {
        const strength = burst*(1-full);
        for (let i=0;i<28;i++) {
          const theta = 3.25+i*.108;
          c.save();
          c.translate(X+Math.cos(theta)*Math.min(W*.28,340)*burst,
                      Y+Math.sin(theta)*252*burst);
          c.rotate(theta+.29);
          stamp(fx.gold,0,0,260+125*Math.sin(i*54+t*.014),35+i%5*14,strength*.65);
          c.restore();
        }
      }
      c.restore();
      shade(slash);
      sparks(t,900);
      lettering(t);
      if (t>2600) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.translate(W*(1.45-2*step(t,2600,3070)),500);
        c.rotate(.31);
        stamp(fx.gold,0,0,510,3000,.76);
        stamp(fx.gold,0,0,68,2200,.9);
        c.restore();
      }
    }

    return t => {
      const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
      const ratio = Math.min(devicePixelRatio,1920/w,1080/h);
      const cw = Math.max(1,Math.round(w*ratio)), ch = Math.max(1,Math.round(h*ratio));
      if (canvas.width!==cw || canvas.height!==ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      W = 1000*w/h;
      portrait = W<1200;
      X = W*(portrait ? .5:f.x);
      Y = portrait ? 330 : 330+112*(1-smooth(step(t,1500,2110)))*Number(!soft);
      c.setTransform(cw/W,0,0,ch/1000,0,0);
      c.clearRect(0,0,W,1000);
      canvas.style.opacity = soft ? Math.min(step(t,0,300),1-step(t,1500,1800))
        : 1-smooth(step(t,2820,3200));
      if (soft) {
        photo(1);
        lettering(t);
      } else banner(t);
    };
  }

  let active;
  const images = new Map();
  function skip() {
    if (active) active.end(null,true);
  }
  function seek(ms) {
    if (!active) return;
    cancelAnimationFrame(active.frame);
    active.time = Math.max(0,Math.min(active.length,Number(ms)||0));
    active.draw?.(active.time);
  }
  // opt：img 圖檔路徑、title、sub、soft、rate 播放速度、start(soft) 動畫起跑的那一刻。播完 resolve(false)，跳過 resolve(true)。
  function play(host,opt) {
    skip();
    const soft = opt.soft || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const length = soft ? SOFT : LENGTH;
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:manipulation';
    canvas.style.pointerEvents = opt.warm ? 'none' : 'auto';
    // 同一張圖只解一次碼
    let img = images.get(opt.img);
    if (!img) { img = new Image(); img.src = opt.img; images.set(opt.img,img); }
    return new Promise((resolve,reject) => {
      const state = active = {length,end};
      function key(ev) {
        if (ev.code === 'Space') {
          ev.preventDefault();
          skip();
        }
      }
      function resize() {
        if (state.time != null) state.draw?.(state.time);
      }
      function end(error,skipped) {
        if (state !== active) return;
        active = null;
        cancelAnimationFrame(state.frame);
        document.removeEventListener('keydown',key);
        window.removeEventListener('resize',resize);
        canvas.removeEventListener('click',skip);
        canvas.remove();
        if (error) reject(error);
        else resolve(!!skipped);
      }
      if (!opt.warm) canvas.addEventListener('click',skip);
      if (!opt.warm) document.addEventListener('keydown',key);
      window.addEventListener('resize',resize);
      host.append(canvas);
      let start;
      function tick(now) {
        if (active !== state || state.time != null) return;
        if (start == null) { start = now; performance.mark('cutin-start'); opt.start?.(soft); }
        const t = (now-start)*(opt.rate || 1);
        if (t>=length) return end();
        state.draw(t);
        state.frame = requestAnimationFrame(tick);
      }
      img.decode().then(()=>{
        if (active !== state) return;
        state.draw = renderer(canvas,img,opt,soft);
        if (state.time != null) return state.draw(state.time);
        // 起跑前把各階段各畫一幀（看不見），讓貼圖先上傳，戰鬥畫面保持可見。
        const warm = soft ? [] : [200,700,1220,1800,2400,2900];
        (function ahead() {
          if (active !== state || state.time != null) return;
          if (warm.length) {
            state.draw(warm.shift());
            canvas.style.opacity = .001;
            state.frame = requestAnimationFrame(ahead);
          } else if (opt.warm) end();
          else {
            state.draw(0);
            state.frame = requestAnimationFrame(tick);
          }
        })();
      },()=>{
        images.delete(opt.img);
        end(new Error('無法載入圖片「'+img.src.split('/').pop()+'」，請確認檔案位置與格式。'));
      }).catch(end);
    });
  }
  // 先把貼圖和字備妥，正式播放才不用等。遊戲可在看地圖時呼叫。
  const warm = (host,opt) => play(host,{...opt,warm:true});
  window.CutIn = { play, warm, seek, skip };
})();
