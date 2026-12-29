/* 魔王招式。時間由 UI.incoming 提供，畫面可在任意一格重畫。 */
(function () {
  'use strict';
  const NAMES = {
    drain08:'汲泉', shell08:'石殼', crag08:'崩岩',
    petal09:'落英', root09:'盤根', bloom09:'怒放',
    fade10:'奪色', coat10:'覆彩', hoof10:'踏影'
  };
  const tones = { '08':'#e5ad62', '09':'#ff87ae', '10':'#79dcff' };
  const inks = ['#32e6f4','#bb75ff','#ffb34f'];
  const has = k => Object.hasOwn(NAMES,k);
  const tau = Math.PI*2, {sin,cos} = Math;
  const step = (t,a,b) => Math.max(0,Math.min(1,(t-a)/(b-a)));
  const out = p => 1-(1-p)**3;
  const ease = p => p*p*(3-2*p);
  const peak = (d,lead,tail) => ease(step(d,-lead,0))*step(d,tail,0)**2;
  function texture(w,h,paint) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    paint(canvas.getContext('2d'));
    return canvas;
  }
  function line(c,path,color,width) {
    c.strokeStyle = color; c.lineWidth = width; c.stroke(path);
  }
  function randomStream(seed) {
    return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  // 只在預烘時沿鋸齒狀的共邊切片。命中時各塊從原圖位置飛離。
  function fracture(tex,feather=false) {
    const rnd = randomStream(418), w = tex.width, h = tex.height;
    const grid = Array.from({length:4},(_,j)=>Array.from({length:4},(_,i)=>[
      w*(i+(i%3 ? rnd()*.52-.26 : 0))/3, h*(j+(j%3 ? rnd()*.52-.26 : 0))/3
    ]));
    function seam([x,y],[X,Y]) {
      if ((x===X && (x===0 || x===w)) || (y===Y && (y===0 || y===h))) return [[x,y],[X,Y]];
      return Array.from({length:8},(_,i)=>{
        const p = i/7, v = i && i<7 ? (rnd()-.5)*.32 : 0;
        return [x+p*(X-x)+v*(Y-y),y+p*(Y-y)-v*(X-x)];
      });
    }
    const across = grid.map(row=>row.slice(1).map((b,i)=>seam(row[i],b)));
    const down = grid.slice(1).map((row,j)=>row.map((b,i)=>seam(grid[j][i],b)));
    const parts = [];
    for (let j=0; j<3; j++) for (let i=0; i<3; i++) {
      const pts = [...across[j][i],...down[j][i+1],...across[j+1][i].slice().reverse(),...down[j][i].slice().reverse()];
      const xs = pts.map(p=>p[0]), ys = pts.map(p=>p[1]);
      const left = Math.floor(Math.min(...xs))-1, top = Math.floor(Math.min(...ys))-1;
      const piece = texture(Math.ceil(Math.max(...xs))-left+1,Math.ceil(Math.max(...ys))-top+1,c=>{
        c.translate(-left,-top);
        c.beginPath(); for (const p of pts) c.lineTo(...p);
        c.closePath(); c.clip(); c.drawImage(tex,0,0);
        // 粉筆畫的黑底在半透明舞台上仍會遮住後景，沿斷口逐層擦淡。
        if (feather) {
          c.globalCompositeOperation = 'destination-out';
          c.lineJoin = 'round'; c.strokeStyle = '#0005';
          for (let width=42; width>0; width-=6) { c.lineWidth = width; c.stroke(); }
        }
      });
      parts.push({piece, dx:(left+piece.width/2)/w-.5, dy:(top+piece.height/2)/h-.5,
        width:piece.width/w, height:piece.height/h, spin:rnd()*2-1});
    }
    return parts;
  }
  // 兩個入口都先載入 art.js。沿用本機原畫，解碼失敗仍能播放衝刺和粉屑。
  let horse;
  async function loadHorse() {
    const src = typeof window!=='undefined' && window.ART?.b10;
    if (!src || !/^(data:image\/|blob:)/.test(src)) return;
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const body = texture(640,640,c=>{
        c.drawImage(img,0,0,640,640);
        c.globalCompositeOperation = 'multiply';
        const tint = c.createLinearGradient(230,60,410,570);
        tint.addColorStop(0,'#93faff'); tint.addColorStop(.44,'#39cef9'); tint.addColorStop(1,'#2765bf');
        c.fillStyle = tint; c.fillRect(0,0,640,640);
        c.globalCompositeOperation = 'destination-in';
        const fade = c.createRadialGradient(320,320,228,320,320,319);
        fade.addColorStop(0,'#fff'); fade.addColorStop(1,'#fff0');
        c.fillStyle = fade; c.fillRect(0,0,640,640);
      });
      horse = { body, parts:fracture(body,true) };
    } catch { /* 無圖時只用粉筆特效 */ }
  }
  const horseReady = loadHorse();
  function chalkStroke() {
    const rnd = randomStream(1010);
    return texture(192,24,c=>{
      for (let i=0; i<26; i++) {
        const y = 6+rnd()*12;
        c.fillStyle = i%3 ? '#42c6ff75' : '#cafbffb0';
        c.beginPath(); c.moveTo(3+rnd()*82,12);
        c.lineTo(140+rnd()*48,y); c.lineTo(150+rnd()*36,y+1+rnd()*2); c.fill();
      }
      for (let i=0; i<115; i++) c.fillRect(3+rnd()*181,2+rnd()*18,1+rnd()*5,1);
    });
  }

  // 油彩的暗槽和濕亮稜線沿同一束筆毛走，筆肚蓄漆，兩側留飛白。
  function oilPaint() {
    const rnd = randomStream(107);
    return [
      ['#143b4a','#398c91','#79c5bd','#d4f5da'],
      ['#312342','#725583','#ad8fb8','#f8d8ec'],
      ['#562e22','#af703b','#daaa65','#ffe5a7']
    ].map(([dark,mid,lit,glint],i)=>{
      const paint = texture(640,240,c=>{
        const bend = 22+i*9;
        for (let j=0; j<340; j++) {
          const v = j/170-1, y = 109+v*73, edge = v*v;
          const l = 16+edge*58+rnd()*56, r = 627-edge*86-rnd()*83;
          const h = (3+rnd()*13)*(1-edge*.88), tip = y+sin(j*.19)*6+rnd()*8;
          const p = new Path2D();
          p.moveTo(l,y+4);
          p.bezierCurveTo(l+92,y-bend,410,y+17,r,tip);
          p.bezierCurveTo(425,y+h+20,l+111,y-bend+h*1.6,l,y+4);
          c.fillStyle = rnd()<.28 ? dark : rnd()<.58 ? mid : lit;
          c.globalAlpha = .6+.4*rnd(); c.fill(p);
          if (j%4===0) {
            const ridge = new Path2D();
            ridge.moveTo(l+16,y+2); ridge.bezierCurveTo(l+96,y-bend+2,410,y+18,r-5,tip);
            line(c,ridge,j%12 ? dark : glint,.65+rnd()*1.55);
          }
        }
        c.globalCompositeOperation = 'source-atop'; c.globalAlpha = 1;
        const g = c.createLinearGradient(0,30,0,193);
        for (const [v,col] of [[0,dark+'a0'],[.21,glint+'78'],[.28,lit+'30'],[.6,mid+'44'],[.88,dark+'8c'],[1,lit+'44']])
          g.addColorStop(v,col);
        c.fillStyle = g; c.fillRect(0,0,640,240);
        for (let j=0; j<530; j++) {
          c.fillStyle = j%3 ? dark+'61' : glint+'ab';
          c.fillRect(8+rnd()*590,rnd()*201,rnd()*31,1+rnd()*1.8);
        }
        c.globalCompositeOperation = 'destination-over';
        for (let j=0; j<8; j++) {
          const x = 92+j*60+rnd()*37, y = 186+rnd()*43, w = 3+rnd()*8;
          c.beginPath(); c.moveTo(x-w*2,146); c.quadraticCurveTo(x,180,x-w*.5,y-6);
          c.bezierCurveTo(x-w,y+6,x+w,y+7,x+w*.5,y-5);
          c.quadraticCurveTo(x,174,x+w*2,148);
          const drip = c.createLinearGradient(x-w,0,x+w,0);
          drip.addColorStop(0,dark); drip.addColorStop(.42,lit); drip.addColorStop(1,mid);
          c.fillStyle = drip; c.fill();
        }
      });
      const tip = new Path2D();
      tip.moveTo(-1024,-128);
      for (let y=-128; y<=128; y+=2) {
        tip.lineTo(28*sin(y*.1)+9*cos(y*.27)-.007*y*y-rnd()*36,y);
      }
      tip.lineTo(-1024,128); tip.closePath();
      return {paint,tip};
    });
  }

  // 用不對稱的脊線定出主根。座標以樹心為原點，100 為舞台半徑。
  function rootCage() {
    const rnd = randomStream(909);
    const roots = [
      [-1,24,[[-565,74],[-334,43],[-250,78],[-176,64],[-118,25],[-123,-29],[-101,-72],[-67,-77],[-36,-104],[13,-98],[52,-68],[84,-76]]],
      [1,28,[[560,15],[373,54],[302,24],[203,42],[153,12],[107,3],[87,-33],[91,-64],[57,-97],[23,-87],[-6,-91],[-47,-61]]],
      [0,32,[[-195,440],[-129,302],[-141,245],[-86,165],[-88,110],[-117,74],[-85,28],[-92,-22],[-68,-57],[-74,-96],[-52,-124]]],
      [1,22,[[555,199],[400,162],[300,177],[213,128],[153,124],[104,80],[45,71],[14,94],[-43,94],[-77,65],[-83,18],[-61,-7]]],
      [-1,29,[[-557,236],[-413,152],[-352,172],[-246,132],[-168,144],[-102,94],[-43,67],[10,80],[63,57],[88,24],[78,-16],[105,-51]]],
      [0,35,[[127,456],[97,328],[118,241],[83,198],[65,125],[97,72],[113,30],[86,-28],[61,-39],[50,-74],[19,-101],[6,-122]]],
      [0,20,[[-34,436],[-4,302],[-27,221],[-13,164],[17,126],[2,85],[-39,53],[-59,19],[-53,-20],[-29,-45]]]
    ];
    // 以平滑切線求出每一截的法向、粗細與節瘤，木紋沿法向偏移。
    function spine(points,width) {
      const samples = [];
      for (let j=1; j<points.length; j++) {
        const a = points[j-2] || points[0], b = points[j-1], c = points[j], d = points[j+1] || c;
        const count = Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/4);
        for (let n=0; n<count; n++) {
          const t = n/count, f = (j-1+t)/(points.length-1);
          const [x,y] = b.map((v,i)=>v+(c[i]-v)*ease(t)+.5*t*(1-t)*((c[i]-a[i])*(1-t)-(d[i]-v)*t));
          const thick = width*(1-f)**.86*(.91+.14*sin(f*35)+.09*cos(f*67)+.1*rnd());
          samples.push({x,y,thick});
        }
      }
      const [x,y] = points.at(-1);
      samples.push({x,y,thick:0});
      samples.forEach((p,i)=>{
        const a = samples[i-1] || p, b = samples[i+1] || p;
        const angle = Math.atan2(b.y-a.y,b.x-a.x);
        p.nx = -sin(angle); p.ny = cos(angle);
      });
      return samples;
    }
    function bark(c,wood,small) {
      const vein = new Path2D();
      const offset = (p,v)=>[p.x+p.nx*p.thick*v,p.y+p.ny*p.thick*v];
      function band(color,lo,hi,start=0,end=wood.length,phase=0) {
        const path = new Path2D();
        for (const sign of [-1,1]) {
          for (let k=start; k<end; k++) {
            const j = sign<0 ? k : end-1-(k-start);
            const sway = phase ? .082*sin(j*.35+phase)+.11*sin(j*.14+phase) : 0;
            const v = sign<0 ? lo : hi;
            path.lineTo(...offset(wood[j],v+sway));
          }
        }
        path.closePath(); c.fillStyle = color; c.fill(path);
      }
      band('#170e18',-1.08,1.1);
      band('#4f2730',-.94,.86); band('#864039',-.82,.45,0,wood.length,1);
      band('#bd7153',-.72,-.29,0,wood.length,1);
      for (let k=0; k<(small ? 5 : 26); k++) {
        const v = rnd()*1.7-.88, start = Math.floor(rnd()*wood.length*.91);
        const stop = Math.min(wood.length,start+6+Math.floor(rnd()*wood.length*.49));
        band(k%3 ? '#32121dd9' : '#ffd4a1c9',v,v+.016+rnd()*.087,start,stop,k+1);
      }
      for (let j=0; j<wood.length; j++) vein.lineTo(...offset(wood[j],-.41+.23*sin(j*.23)));
      line(c,vein,'#ffb18d99',small ? .48 : 1.1);
      return vein;
    }
    return roots.map(([side,width,points])=>{
      const wood = spine(points,width), forks = [];
      for (let i=0; i<9; i++) {
        const p = wood[Math.floor(wood.length*(.39+i*.066))], sign = i%2 ? -1 : 1;
        const length = 37+rnd()*68;
        const branch = (f,v)=>[p.x+length*(p.ny*f+p.nx*v*sign),p.y+length*(-p.nx*f+p.ny*v*sign)];
        const joint = branch(.42,.27);
        forks.push(spine([[p.x,p.y],branch(.13,.2),joint,branch(.53,.51),branch(.84,.53+rnd()*.36)],p.thick*.54));
        forks.push(spine([joint,branch(.63,.21),branch(.76,.25),branch(.93,.13)],p.thick*.21));
      }
      const all = wood.concat(...forks), xs = all.map(p=>p.x), ys = all.map(p=>p.y);
      const left = Math.min(...xs)-width*1.5, top = Math.min(...ys)-width*1.5;
      const w = Math.max(...xs)-left+width*1.5, h = Math.max(...ys)-top+width*1.5;
      let vein;
      const tex = texture(Math.ceil(w*2),Math.ceil(h*2),c=>{
        c.scale(2,2); c.translate(-left,-top);
        for (const fork of forks) bark(c,fork,true);
        vein = bark(c,wood,false);
      });
      return {side,tex,left,top,vein,wood};
    });
  }

  function landslide(cracks) {
    const rnd = randomStream(808);
    const wall = texture(640,480,c=>{
      // 重疊的斷崖共用傾斜岩層，斷層兩邊有不同的落差和受光面。
      const cliffs = [
        ['#372c2c','M19 256L52 181 48 164 116 133 124 80 188 91 215 49 295 53 335 16 413 39 435 81 525 105 532 152 597 208 620 333 548 411 473 419 395 456 276 433 188 460 106 403 66 390Z'],
        ['#645043','M332 18L418 32 437 75 506 82 555 102 542 121 581 154 568 166 590 179 611 280 520 303 443 252 434 165 393 131Z'],
        ['#a17a56','M28 237L34 176 76 155 64 144 116 117 117 62 151 69 179 46 239 59 249 93 289 126 236 275 149 312 48 312Z'],
        ['#cd9e69','M179 109L210 43 291 46 339 12 379 25 380 56 422 85 420 152 351 207 335 251 239 257 256 199 216 171Z'],
        ['#71503d','M251 212L283 144 279 98 333 55 364 69 361 90 401 90 417 121 402 158 423 189 394 243 388 340 336 356 237 304Z'],
        ['#503e35','M398 314L432 244 428 211 465 173 456 153 507 125 566 156 573 214 624 263 611 325 574 355 553 392 470 405Z'],
        ['#8f6747','M21 262L61 212 100 204 122 168 154 177 197 132 238 156 220 203 247 234 211 279 208 349 167 368 101 373 59 343 60 312Z'],
        ['#423332','M104 355L135 319 165 322 187 276 246 228 260 266 305 274 308 321 361 301 417 312 458 375 396 446 303 435 257 448 205 466 139 429 151 402Z']
      ];
      for (const [color,d] of cliffs) {
        const face = new Path2D(d);
        c.save(); c.fillStyle = color; c.fill(face); c.clip(face);
        const tilt = rnd()*66;
        for (let j=0; j<68; j++) {
          const layer = new Path2D(), y = j*9-55+tilt;
          for (let x=-5; x<670; x+=16+rnd()*37)
            layer.lineTo(x,y-x*.23+sin(x*.041+j*.1)*6+rnd()*7);
          line(c,layer,j%5 ? '#130f173c' : '#1e121995',1+rnd()*(j%5 ? 5 : 14));
          c.translate(0,-3); line(c,layer,'#ffe3a356',.7+rnd()*2.8); c.translate(0,3);
        }
        for (let j=0; j<105; j++) {
          const x = rnd()*640, y = rnd()*480;
          c.fillStyle = j%4 ? '#21151c57' : '#ffe0a85e';
          c.beginPath(); c.moveTo(x,y); c.lineTo(x+8,y-13);
          c.lineTo(x+4+rnd()*19,y-10-rnd()*46); c.lineTo(x+11,y+29); c.fill();
        }
        c.translate(3,6); line(c,face,'#ffdc9987',5); c.restore();
      }
      c.globalCompositeOperation = 'source-atop';
      const shade = c.createLinearGradient(203,49,391,446);
      shade.addColorStop(0,'#ffd79450'); shade.addColorStop(.46,'#45202a00');
      shade.addColorStop(.87,'#100e19ac'); shade.addColorStop(1,'#ef99334d');
      c.fillStyle = shade; c.fillRect(0,0,640,480);
      const faults = new Path2D('M187 56L164 118 175 139 144 203 124 207 97 266 117 281 101 367M160 185L192 201 193 239 218 249M345 7L305 93 319 111 262 219 277 245 242 301 249 348 218 381 211 480M268 220L333 206 361 163M519 84L491 154 502 189 446 240 458 284 389 357 407 410 381 476M449 293L512 285 546 246');
      c.lineJoin = 'bevel'; line(c,faults,'#1d141bd9',10);
      c.translate(-6,-2); line(c,faults,'#ffd78d9c',2); c.translate(6,2);
      for (let i=0; i<9700; i++) {
        c.fillStyle = i%3 ? '#170e145e' : '#ffe3ac61';
        c.fillRect(rnd()*640,rnd()*480,1+rnd()*4,1+rnd()*5);
      }
    });
    const shadow = texture(256,256,c=>{
      const g = c.createRadialGradient(128,128,0,128,128,126);
      g.addColorStop(0,'#010107fc'); g.addColorStop(.44,'#06040de8');
      g.addColorStop(.76,'#0a061055'); g.addColorStop(1,'#07061100');
      c.fillStyle = g; c.fillRect(0,0,256,256);
    });
    const fissures = texture(768,512,c=>{
      c.drawImage(cracks,0,0);
      c.globalCompositeOperation = 'destination-in'; c.drawImage(shadow,0,0,768,512);
    });
    const dust = texture(256,256,c=>{
      for (let i=0; i<60; i++) {
        const b = rnd()*tau, v = rnd()*78, x = 128+cos(b)*v, y = 128+sin(b)*v;
        const g = c.createRadialGradient(x,y,0,x,y,12+rnd()*35);
        g.addColorStop(0,i%3 ? '#d99b5973' : '#ffdda085'); g.addColorStop(1,'#95643900');
        c.fillStyle = g; c.fillRect(x-48,y-48,96,96);
      }
    });
    return {wall,parts:fracture(wall),shadow,fissures,dust};
  }

  let atlas;
  function prepare(k) {
    if (!atlas) atlas = commonTextures();
    if (k==='crag08') atlas.slide ??= landslide(atlas.cracks);
    if (k==='root09') atlas.roots ??= rootCage();
    if (k==='coat10') atlas.oils ??= oilPaint();
    if (k==='hoof10') atlas.chalk ??= chalkStroke();
    return atlas;
  }
  function commonTextures() {
    const rnd = randomStream(798);
    const points = Array.from({length:60},()=>[rnd(),rnd(),rnd(),rnd()]);
    const glow = color => texture(192,192,c => {
      const g = c.createRadialGradient(96,96,0,96,96,96);
      g.addColorStop(0,'#fff8d9'); g.addColorStop(.13,color+'c9');
      g.addColorStop(.48,color+'48'); g.addColorStop(1,color+'00');
      c.fillStyle = g; c.fillRect(0,0,192,192);
    });
    const veil = texture(256,256,c => {
      const g = c.createRadialGradient(128,106,0,128,106,148);
      g.addColorStop(0,'#03060a11'); g.addColorStop(1,'#020306eb');
      c.fillStyle = g; c.fillRect(0,0,256,256);
    });
    // 飛白、分岔的筆鋒和散落的粉屑只烘一次。
    const brush = color => texture(512,128,c => {
      c.fillStyle = color;
      for (let i=0; i<210; i++) {
        const v = rnd()*2-1, x = rnd()*40+v*v*42, y = 64+v*52;
        c.globalAlpha = .34+rnd()*.55;
        const p = new Path2D();
        p.moveTo(x,y);
        p.quadraticCurveTo(152, y-14, 506-rnd()*106-v*v*47, y+rnd()*14);
        p.quadraticCurveTo(250, y+3, x, y+2+rnd()*7);
        c.fill(p);
      }
      for (let i=0; i<320; i++) c.fillRect(rnd()*512,rnd()*128,1+rnd()*6,1+rnd()*2);
    });
    function grain(c,n,w,h) {
      c.globalCompositeOperation = 'source-atop';
      for (let i=0; i<n; i++) {
        c.fillStyle = rnd()<.55 ? '#fff6dc44' : '#06040b66';
        c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,rnd()*5);
      }
    }
    const rock = texture(320,300,c => {
      const facets = [
        ['#221f20','M9 142L39 70 126 14 226 31 308 117 276 222 210 281 94 268 22 208Z'],
        ['#856854','M9 142L39 70 126 14 88 123 22 208Z'],
        ['#d2ae7b','M42 70L126 14 226 31 270 80 169 57 89 95Z'],
        ['#9c775a','M88 123L126 14 169 57 223 90 198 148 122 164Z'],
        ['#655249','M88 123L122 164 198 148 176 216 94 268 35 196Z'],
        ['#493e3b','M223 90L270 80 308 117 276 222 213 202 198 148Z'],
        ['#31292a','M176 216L213 202 276 222 210 281 94 268Z']
      ];
      for (const [color,d] of facets) {
        const p = new Path2D(d); c.fillStyle = color; c.fill(p); line(c,p,'#f9deac88',2);
      }
      line(c,new Path2D('M127 15L117 84 146 91 119 145 133 168 96 229M122 145L68 166 51 157M267 79L241 125 265 151 210 200 205 247'),'#20171a',5);
      grain(c,4900,320,300);
    });
    const cracks = texture(768,512,c => {
      c.translate(384,244);
      for (let i=0; i<17; i++) {
        c.rotate(tau/17);
        const p = new Path2D(); p.moveTo(0,0);
        let y = 0;
        for (let j=1; j<10; j++) {
          const x = j*32+rnd()*22;
          y += (rnd()-.5)*57;
          p.lineTo(x,y);
          if (j%3===0) {
            p.lineTo(x+12,y-32); p.lineTo(x+58,y-49); p.moveTo(x,y);
          }
        }
        line(c,p,'#030204',7); c.translate(0,3); line(c,p,'#ffc688',1.6); c.translate(0,-3);
      }
    });
    const petal = texture(128,192,c => {
      const p = new Path2D('M64 185C25 153 -41 56 46 7L62 26Q79 13 91 12C159 70 88 164 64 185Z');
      const g = c.createLinearGradient(23,10,77,180);
      g.addColorStop(0,'#fff1dd'); g.addColorStop(.4,'#ff91b6'); g.addColorStop(1,'#981e59');
      c.fillStyle = g; c.fill(p); line(c,p,'#ffe9cf',3);
      line(c,new Path2D('M65 172Q36 83 62 26M57 132Q64 99 99 53M54 113L25 61'),'#fff0cd88',2);
      grain(c,850,128,192);
    });
    const blade = texture(640,160,c => {
      const p = new Path2D('M3 150Q307 -92 635 134Q317 -31 3 150Z');
      c.shadowColor = '#ff528a'; c.shadowBlur = 18;
      c.fillStyle = '#ffafc9'; c.fill(p); line(c,p,'#fff6e3',5);
      for (let i=0; i<12; i++) {
        c.translate(0,2); line(c,p,'#ff90b238',1.5);
      }
    });
    // 保留舊貼圖 grain(2100) 佔用的序列，招名和奪色筆刷逐點不變。
    for (let i=0; i<2100*5; i++) rnd();
    const ink = brush('#080912');
    return { points, veil, rock, cracks, petal, blade,
      ink, inkURL:ink.toDataURL(), paints:inks.map(brush), sun:glow('#ffc456'),
      lights:Object.fromEntries(Object.entries(tones).map(([id,color])=>[id,glow(color)])) };
  }

  function draw(canvas,k,t,opt) {
    const { impacts, length, soft, rest = 250 } = opt;
    const first = impacts[0], last = impacts.at(-1), end = length-rest;
    const w = opt.w || innerWidth, h = opt.h || innerHeight;
    const ratio = Math.min(devicePixelRatio || 1,1.5,1366/Math.max(w,h),768/Math.min(w,h));
    const cw = Math.max(1,Math.floor(w*ratio)), ch = Math.max(1,Math.floor(h*ratio));
    if (canvas.width!==cw || canvas.height!==ch) { canvas.width=cw; canvas.height=ch; }
    const c = canvas.getContext('2d'), a = prepare(k), id = k.slice(-2), light = a.lights[id];
    const x = w/2, r = opt.radius || Math.min(h*.185,w*.4), y = opt.cy || h*.17+r;
    const name = ease(step(t,0,first*.23))*ease(step(t,first*.92,first*.66));
    const opacity = ease(step(t,0,first*.32))*ease(step(t,end,Math.max(last,end-380)));
    const gray = k==='fade10' && !soft ? ease(step(t,0,first*.8))*step(t,last+440,last) : 0;
    if (opt.label) opt.label.style.opacity = name;
    canvas.style.opacity = opacity;
    if (soft && opt.staticFrame) return 0;
    if (soft) t = first*(k==='hoof10' || k==='crag08' ? .96 : .78);
    const u = step(t,0,first), d = t-first, burst = peak(d,170,490);
    const pull = ease(step(u,.12,.91)), release = out(step(d,0,480));
    c.setTransform(cw/w,0,0,ch/h,0,0);
    c.clearRect(0,0,w,h);
    function stamp(tex,X,Y,W,H,alpha=1,rot=0) {
      if (alpha<=0 || !W || !H) return;
      c.save(); c.globalAlpha = Math.min(1,alpha); c.translate(X,Y);
      if (rot) c.rotate(rot);
      c.drawImage(tex,-W/2,-H/2,W,H); c.restore();
    }
    function shine(X,Y,size,p,tex=light) {
      stamp(tex,X,Y,size,size,p);
      stamp(tex,X,Y,size*1.38,size*.14,p);
    }
    stamp(a.veil,x,h/2,w,h,.82);
    stamp(light,x,y,r*(4-pull),r*3,(.24+.22*pull)*(1-gray));
    if (id==='08') {
      const ground = y+r*.93;
      if (k==='drain08') {
        const chest = y+r*(.23-.15*pull), dry = ease(step(u,.26,.98));
        stamp(a.cracks,x,ground,6*r,1.45*r,dry);
        stamp(a.lights['10'],x,ground,r*(5-3*dry),r*.67,1-dry);
        for (let i=0; i<12; i++) {
          const [s,v,z] = a.points[i], side = i%2 ? 1 : -1;
          const p = new Path2D(), X = x+side*r*(.46+s*1.24);
          p.moveTo(X,ground+v*r*.12);
          p.bezierCurveTo(X+side*r*.4,ground-r*.65,x+side*r*z,chest-r*.56,x,chest);
          c.save(); c.globalAlpha = step(u,1,.79);
          c.setLineDash([r*(.4+z),r*.59]); c.lineDashOffset = -r*(u*3+s);
          line(c,p,'#54c9ff45',r*.05); line(c,p,'#baf5ff',r*(.006+.012*v)); c.restore();
        }
        shine(x,chest,r*(.3+1.5*pull),pull*step(u,1,.9),a.lights['10']);
        const punch = ease(step(d,-136,0));
        for (let i=0; i<5; i++) {
          const X=x+r*(-.4+punch*.38+(i-2)*.21), Y=chest+r*punch*(.91+.05*Math.abs(i-2));
          stamp(a.rock,X,Y,r*.34,r*.54,punch*(1-release),-.2);
        }
        shine(x,chest+r*punch,r*2.1,burst,a.lights['10']);
      } else if (k==='shell08') {
        for (let i=0; i<16; i++) {
          const b = tau*i/16, z = ease(step(u,i*.031,.48+i*.034));
          const distance = r*(.91+3*(1-z)+.13*(1-step(u,.92,1)));
          stamp(a.rock,x+cos(b)*distance,y+sin(b)*distance,r*.54,r*.48,z,b+3*(1-z));
        }
        c.beginPath(); c.arc(x,y,r*.95,-1.57,-1.57+tau*ease(step(u,.68,1)));
        c.strokeStyle='#ffe2ab'; c.lineWidth=r*(.01+.027*burst); c.stroke();
        shine(x,y+r*.9,2*r,burst,a.sun);
      } else {
        const {wall,parts,shadow,fissures,dust} = a.slide;
        const fall = step(d,-395,0)**3, floor = h*.86;
        const width = Math.min(w*1.34,r*(2.86+pull*.94+fall*1.36)), height = width*.69;
        const Y = -r*(1.02-.85*pull)*(1-fall)+fall*(floor-height*.456);
        const near = pull*.5+fall*.5;
        stamp(light,x,floor,w*(.6+near),r*1.5,near*.24);
        stamp(shadow,x,floor,width*(1+near*.86),r*(.52+near*1.32),(.19+.8*near)*(1-release));
        for (let j=0; j<27; j++) {
          const [s,v,z,q] = a.points[j], f = parts[j%parts.length];
          const size = width*(.017+.104*q*q), drift = (v+t*.00089)%1;
          const X = x+(j%2 ? 1 : -1)*width*(.32+.32*s+release*.4);
          stamp(f.piece,X,Y+height*(drift*drift*(.62+z)-.26),size,size*(.6+v),
            (.52+.44*pull)*sin(drift*Math.PI)*(1-release),s*8+drift*5);
        }
        if (d<0) stamp(wall,x,Y,width,height,.62+.38*pull,-.14*(1-fall));
        if (d>=0) {
          const shock = out(step(d,0,320)), wave = out(step(d,0,680));
          stamp(fissures,x,floor+r*.55*shock,w*(.75+shock*1.85),h*(.34+shock*1.12));
          stamp(a.sun,x,Y,width*1.25,height*1.55,.86*(1-release));
          for (const f of parts) {
            const scale = 1+shock*(.35+f.dy);
            const X = x+width*(f.dx*(1+shock*1.23)+f.spin*.14*shock);
            const cy = Y+height*(f.dy*(1+shock)+shock*shock*.94)-r*(.4+Math.abs(f.spin))*sin(shock*3);
            stamp(f.piece,X,cy,width*f.width*scale,height*f.height*scale,step(d,505,110),f.spin*shock*1.62);
          }
          for (let j=0; j<42; j++) {
            const [s,v,z,q] = a.points[j], size = r*(.035+q*q*.24)*(1+release);
            const X = x+(s-.5)*(width*.68+w*release*1.45);
            const cy = floor-r*(sin(release*3)*v*2.9-release*.64+z*.39);
            stamp(parts[j%9].piece,X,cy,size,size*(.53+v),1-wave,9*s+release*6);
            if (j%2) continue;
            const plume = r*(.65+wave*(1.74+q*2.26));
            stamp(dust,x+(s-.5)*(width*.75+w*wave),floor+r*(wave*(1-v*1.95)-z*.38),
              plume*1.45,plume,(.58+.4*v)*step(d,660,170),q*6+wave);
          }
        }
        shine(x,floor,width*.94,burst,a.sun);
      }
    } else if (id==='09') {
      if (k==='root09') {
        a.roots.forEach(({side,tex,left,top,vein,wood},i)=>{
          const grow = out(step(u,i*.041,.82+i*.03)), reach = 1-grow;
          const swing = sin(grow*Math.PI)*(i%2 ? -.36 : .32);
          c.save(); c.translate(x+side*(x+r*1.8)*reach,y+(side ? 0 : h-y+r*1.9)*reach);
          c.scale(r/100,r/100); c.rotate(swing+.033*burst*(i%2 ? 1 : -1));
          c.drawImage(tex,left,top,tex.width/2,tex.height/2);
          c.lineCap = 'round'; c.setLineDash([23,154]); c.lineDashOffset = i*39-t*.32;
          line(c,vein,'#ff42773b',9); line(c,vein,'#ff719fb0',4.1);
          line(c,vein,'#fff3c9',1.5);
          const p = wood[Math.floor((.54+.45*ease(step(u,.33+i*.042,1)))*wood.length)];
          stamp(light,p.x,p.y,59,59,.52*grow);
          stamp(a.petal,p.x,p.y,10,22,step(u,.66,1),i*2.23);
          c.restore();
        });
        shine(x,y+r,2.5*r,burst);
      } else if (k==='bloom09') {
        for (let j=0; j<3; j++) {
          const open = ease(step(u,.28+j*.18,.76+j*.116));
          const size = r*(1-j*.18)*(1-.17*peak(d+190,190,190)+release*.5);
          for (let i=0; i<10; i++) {
            const b = tau*(i+j*.5)/10 + open*.22;
            stamp(a.petal,x+sin(b)*size*.72*open,y-size*(.31*(1-open)+cos(b)*.72*open),
              size*(.17+.4*open),size*(.71+.56*open),.89,b*open);
          }
        }
        shine(x,y,r*(.47+burst*3.2),.42+.58*burst,a.sun);
        for (let i=0; i<12; i++) stamp(light,x,y,r*(2+i%3),r*.069,burst,i*.26);
      } else {
        for (let i=0; i<52; i++) {
          const [s,v,z,q] = a.points[i], spin = tau*s+t*.0042;
          const range = r*((1.45+v)*(1-pull)+.46+release*z*1.7);
          const size = r*(.055+.23*z*z);
          stamp(a.petal,x+cos(spin)*range,y+sin(spin)*range*.54+(q-.5)*r+release*r,
            size*(.24+.51*Math.abs(sin(spin))),size,.39+z*.6,spin+q*3);
        }
        impacts.forEach((ms,i) => {
          const dt = t-ms, swipe = ease(step(dt,-235,64)), p = peak(dt,214,305);
          const X = x+(i===1?-1:1)*r*(swipe-.78)*2, Y = y+r*(.1+swipe);
          stamp(a.blade,X,Y,r*(1.4+3*swipe),r*(.43+.9*swipe),p,[.51,-.51,.05][i]);
          shine(X,Y-r*.16,2*r,p);
        });
      }
    } else if (k==='fade10') {
      const X=x-r*.54, Y=y-r*.62;
      for (let i=0; i<48; i++) {
        const [s,v,z,q] = a.points[i], p = ease(step(u,v*.49,.76+q*.23));
        const b = s*tau+1.3*p, dx=cos(b)*w*.87, dy=sin(b)*h*.93;
        stamp(a.paints[i%3],X+dx*(1-p),Y+dy*(1-p),r*(.25+z)*(1.2-p),
          r*(.02+.12*q),p*.94*step(u,1,.86),Math.atan2(dy,dx)-.26);
      }
      shine(X,Y,r*(.55+pull),pull*(1-release));
      for (let i=0; i<3; i++) stamp(a.paints[i],X+(x-X)*release,Y+r*release*1.7,
        r*(.45+3*release),r*.32,burst*step(d,-35,0),.6+i*.43);
    } else if (k==='coat10') {
      const lock = ease(step(u,.72,.985));
      // 由下往上疊出肩甲，最上層從下頷滑向右肩。
      for (let i=2; i>=0; i--) {
        const s = i===1 ? -1 : 1, p = out(step(u,i*.24,.43+i*.24));
        if (!p) continue;
        const {paint,tip} = a.oils[i], width = r*((3.71-i*.28)*(1-lock)+(1.39-i*.08)*lock);
        const Y = y+r*((i*.44-.29)*(1-lock)+(i*.21-.03)*lock);
        const front = p*820-398;
        c.save(); c.translate(x+r*lock*(.12+.025*i),Y);
        c.rotate((i===1 ? .24 : -.26)*(1-lock)-(.46-.08*i)*lock);
        c.scale(s*width/640,r*(1.08-.52*lock)/240);
        c.save(); c.translate(front,0); c.clip(tip);
        stamp(paint,-front,0,640,240,.98); c.restore();
        stamp(light,front-36,-18,193,165,.54*step(p,1,.67));
        c.restore();
      }
      shine(x+r*.4,y-r*.14,r*1.21,burst*.77);
    } else if (k==='hoof10') {
      const chalk = a.chalk;
      c.save(); c.globalCompositeOperation = 'screen';
      impacts.forEach((ms,i) => {
        const dt=t-ms, side=i?1:-1, ready = ease(step(u,.06+i*.11,.48+i*.09));
        if (!ready || dt>470) return;
        const lane = Math.min(w*.32,r*1.53), floor = y+r*1.46;
        const base = x+side*r*.28, Y = y+r*.62, size = r*4.12;
        const rush = step(dt,-506,0), hit = out(step(dt,0,460));
        const from = x+side*lane*ready;
        stamp(light,from,y-r*.32,1.8*r,2.2*r,ready*.34*(1-rush));
        for (let j=0; j<32; j++) {
          const [s,v,z,q] = a.points[j], b = tau*s;
          const phase = (q+rush*1.5)%1, range = r*(.54+v*.69+phase*1.82+hit);
          stamp(chalk,x+cos(b)*range,y+sin(b)*range*.77+r*.26,
            r*(.3+z*1.76),r*(.012+.06*q),rush*(1-hit)*v*sin(phase*Math.PI),Math.atan2(.77*sin(b),cos(b)));
          if (j<16 && rush<1) {
            const wind = (q+t*.0013)%1, angle = b+wind*1.3;
            stamp(chalk,from+cos(angle)*r*(1-wind*.68),y-r*(.81+wind*.3)+sin(angle)*r*.73,
              r*(.09+.23*z),r*.027,ready*(1-rush)*sin(wind*Math.PI),angle+2);
          }
        }
        // 每層回看較早的衝刺位置，任意 seek 都不依賴上一格。
        for (let j=4; j>=0; j--) {
          const v = step(dt-j*44,-506,0)**2;
          const X = from+(base-from)*v, cy = Y-r*.94*(1-v);
          const span = r*(.69+.74*ready)*(1-v)+size*v;
          const alpha = ready*(j ? (.34-j*.047)*rush : .52+.48*rush);
          if (horse && (j || dt<0)) {
            stamp(horse.body,X,cy,span,span,alpha*step(dt,100,0),side*.16*(1-v));
          } else if (!horse) {
            stamp(chalk,X,cy,span*.85,span*.089,alpha*(1-hit),1.57+side*.58);
          }
        }
        if (dt>=0) {
          const split = out(step(dt,0,225));
          if (horse) for (const f of horse.parts) {
            const scale = size*(1-split*.48);
            stamp(f.piece,base+size*f.dx*(1+split*1.45),Y+size*f.dy*(1+split),
              scale*f.width,scale*f.height,1-split,f.spin*split);
          }
          for (const [s,v,z,q] of a.points) {
            const b = tau*s+i, range = r*(.26+z+hit*(1+v*2.7));
            const X = base+cos(b)*range, cy = Y+sin(b)*range+r*hit*hit;
            stamp(chalk,X,cy,r*(.06+q*q*.34),r*(.028+.077*v),1-hit,b+q*hit*4);
            if (q>.68) stamp(light,X,cy,r*.48,r*.42,.56*(1-hit));
          }
        }
        shine(base,floor,r*2.8,peak(dt,112,352));
      });
      c.restore();
    }
    // 前景飛屑以每次實際命中為原點，提前終止的連擊不補刀。
    if (!soft && k!=='hoof10' && k!=='crag08') for (const ms of impacts) {
      const dt = t-ms;
      if (dt<0 || dt>475) continue;
      const p = out(dt/475);
      for (let i=0; i<30; i++) {
        const [s,v,z,q] = a.points[i], b = s*tau, size = r*(.015+.11*q*q);
        const range = r*(.38+p*(1+v*1.62));
        const tex = id==='08' ? a.rock : id==='09' ? a.petal : a.paints[i%3];
        stamp(tex,x+cos(b)*range,y+sin(b)*range+r*(.68+p*p*z),
          size,size*(id==='10'? .25 : 1.4),1-dt/475,b+p*6);
      }
    }
    return gray;
  }

  let current;
  function play(host,k,opt) {
    current?.stop();
    const a = prepare(k), screen = host.querySelector('#screen');
    const layer = document.createElement('div'), canvas = document.createElement('canvas');
    const label = document.createElement('b');
    layer.className = 'foe-skill'; layer.dataset.skill = k;
    label.textContent = NAMES[k]; label.className = 'skill-name';
    label.style.opacity = 0;
    label.style.color = tones[k.slice(-2)];
    label.style.setProperty('--brush','url('+a.inkURL+')');
    if (opt.hidden) layer.style.opacity = .001;
    layer.append(canvas,label);
    host.insertBefore(layer,screen);
    let raf, stopped = false;
    const start = opt.start ?? performance.now();
    function resize() {
      const w=innerWidth, h=innerHeight, stage=host.querySelector('#stage').getBoundingClientRect();
      const top = host.querySelector('#it')?.getBoundingClientRect().bottom || h*.2;
      const bottom = host.querySelector('#me')?.getBoundingClientRect().top || h*.63;
      const radius=stage.width/2, cy=stage.top+radius;
      const size = Math.min(h*.095,w*.16,(bottom-top)*.38, w>h ? stage.left*.4 : Infinity);
      label.style.fontSize = size+'px';
      label.style.left = (w>h ? stage.left*.55 : w*.5)+'px';
      label.style.top = Math.min(bottom-size,Math.max(top+size,cy))+'px';
      opt = { ...opt, label, w, h, radius, cy };
      opt.staticFrame = false;
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      removeEventListener('resize',resize); removeEventListener('pagehide',stop);
      host.style.removeProperty('--stolen');
      host.classList.remove('drained'); layer.remove();
      canvas.width = canvas.height = 0; // 舊手機不會馬上回收
      current = null;
    }
    function seek(t) {
      if (stopped) return;
      const gray = draw(canvas,k,t,opt);
      if (opt.soft) opt.staticFrame = true;
      if (k==='fade10' && !opt.soft) {
        host.classList.toggle('drained',gray>0);
        host.style.setProperty('--stolen',opt.hidden ? .004 : gray); // 預熱只啟用濾鏡，看不出變化
      }
    }
    function tick(now) {
      const t = Math.max(0,now-start);
      if (!layer.isConnected || t>=opt.length) return stop();
      seek(t);
      raf = requestAnimationFrame(tick);
    }
    current = { stop, seek };
    resize();
    addEventListener('resize',resize); addEventListener('pagehide',stop);
    if (!opt.paused) raf = requestAnimationFrame(tick);
    return current;
  }
  // 招名大字和貼圖第一次上畫面會停半秒。開打前逐格暗中畫過，每課一次。
  const warmed = new Map();
  function warm(host,id) {
    if (!warmed.has(id)) {
      const job = rehearse(host,id).catch(e => { console.warn(e); return false; });
      warmed.set(id,job);
      job.then(whole => { if (!whole) warmed.delete(id); }); // 中途讓位的，下次再補
    }
    return warmed.get(id);
  }
  async function rehearse(host,id) {
    const shots = Object.keys(NAMES).filter(k => k.endsWith(id)).flatMap(k => [[k,500],[k,1000]]);
    if (current || !shots.length) return false;
    if (id==='10') await horseReady;
    let mine;
    for (const [k,t] of shots) {
      if (current && current!==mine) return false; // 真的出招了，讓給它
      mine = play(host,k,{ impacts:[1000,1520,2040], length:3000, soft:FX.calm(), paused:true, hidden:true });
      mine.seek(t);
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    }
    if (current!==mine) return false;
    mine.stop();
    return true;
  }
  const api = { NAMES, has, prepare, warm, draw, play };
  if (typeof module!=='undefined') module.exports = api;
  else window.FoeSkill = api;
})();
