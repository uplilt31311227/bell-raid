/* 畫面特效：怪物 shader（手繪線條抖動、受擊、消散）與粉筆粒子。 */
(function () {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let soft = false;
  try { soft = localStorage.getItem('class-raid-soft') === '1'; } catch (_) {}
  const calm = () => reduced.matches || soft;
  function setSoft(v,persist=true) {
    soft = v;
    document.documentElement.classList.toggle('soft', calm());
    if (persist) try { localStorage.setItem('class-raid-soft', soft ? '1' : '0'); } catch (_) {}
  }
  document.documentElement.classList.toggle('soft', calm());
  reduced.addEventListener('change', () => document.documentElement.classList.toggle('soft', calm()));
  const VS = 'attribute vec2 p;varying vec2 u;void main(){u=p*vec2(.5,-.5)+.5;gl_Position=vec4(p,0.,1.);}';
  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 u;
uniform sampler2D tex;
uniform float t,hurt,gone,rage,shell,brink,kind,flash,alpha;
uniform vec3 tint, registration, sweep;
uniform vec2 face;
uniform float fringe, elite;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){
    float k=floor(t*7.);                                   // 每秒七格，像逐格重畫
    vec2 q=(u-.5)*1.12+.5;
    q=(q-.5-registration.yz)/registration.x+.5;
    float amount=sweep.z;
    q-=sweep.xy*dot(q-.5,sweep.xy)*amount*.12;
    // 只讓樹冠、根鬚、鬃毛和披風的外緣搖動。
    if(fringe>0.){
      float edge=smoothstep(.26,.50,distance(q,vec2(.5)));
      float crown=1.-smoothstep(.18,.32,q.y);
      float loose=fringe<1.5?crown*.4*(1.-smoothstep(.18,.27,abs(q.x-.5))):
        fringe<2.5?max(crown,smoothstep(.76,.91,q.y)):
        smoothstep(.63,.85,q.x)*(1.-smoothstep(.66,.87,q.y));
      if(fringe>3.5) loose*=smoothstep(.33,.49,q.y);
      float flow=edge*loose*smoothstep(.16,.29,distance(q,face));
      q+=flow*vec2(.011*sin(t*2.6+q.y*9.+q.x*4.),.008*sin(t*2.+q.x*11.-q.y*6.));
    }
    float br=sin(t*1.5)*.012;                              // 呼吸：腳不動，上半身起伏
    q.y+=(1.-u.y)*br;q.x+=sin(t*.9+u.y*2.5)*.007*(1.-u.y);
    // 剩兩成血的姿勢。kind 0：蜷縮發抖；1：往一邊垂倒；2：一條一條剝落
    if(brink>.001){
      if(kind<.5){q.y=1.-(1.-q.y)/(1.-.15*brink);q.x=.5+(q.x-.5)/(1.+.04*brink);q.x+=sin(t*34.)*.0025*brink;}
      else if(kind<1.5){float up=1.-u.y;q.x+=up*up*(.15+.018*sin(t*1.1))*brink;q.y-=up*.06*brink;}
      else{float s=floor(u.y*15.),r=h(vec2(s,floor(t*1.6)));q.x+=(r-.5)*.09*step(.55,r)*brink;}
    }
    vec2 w=vec2(n(u*16.+k*7.3),n(u*16.+31.+k*5.1))-.5;
    q+=w*(.007+rage*.006+hurt*.05);
    q.x+=sin(u.y*40.+t*60.)*hurt*.018;
    float d=n(u*7.+3.)*.6+n(u*26.)*.4;
    q+=vec2(d-.5,-gone*.5*d)*gone*.7;
    // 散開的粉筆塊各自沿輪廓飛散，越靠外側飛得越遠。
    vec2 cell=floor(u*11.);
    q-=(u-.5+vec2(h(cell),h(cell+2.))*.25-.125)*gone*gone*.85;
    float inb=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
    vec3 ink=texture2D(tex,q).rgb;
    float m=ink.r;
    // 只綁當格的一張圖。甩動時七點取樣，平時一點，破綻加兩點。
    if(amount>.001){
      vec2 v=sweep.xy*amount*.017;
      ink=(ink*2.+texture2D(tex,q+v).rgb+texture2D(tex,q-v).rgb+
          texture2D(tex,q+v*2.).rgb+texture2D(tex,q-v*2.).rgb+
          texture2D(tex,q+v*3.).rgb+texture2D(tex,q-v*3.).rgb)*.125;
      m=ink.r;
    }else if(brink>.001){
      vec2 o=vec2(.018,.006);
      m=(m*2.+texture2D(tex,q+o).r+texture2D(tex,q-o).r)*.25;
    }
    float hi=max(ink.r,max(ink.g,ink.b)), lo=min(ink.r,min(ink.g,ink.b));
    float color=step(.5,max(fringe,elite))*smoothstep(.065,.22,(hi-lo)/max(.22,hi));
    float l=mix(ink.r,hi,color)*inb;
    if(max(fringe,elite)<.5) l*=1.-smoothstep(.44,.56,distance(u,vec2(.5)));
    l=smoothstep(.05,.92,l)*1.18;
    float keep=smoothstep(gone*1.25-.12,gone*1.25,d+.02);l*=mix(1.,keep,step(.001,gone));
    vec3 c=mix(vec3(1.),tint,.34+.3*sin(t*1.2+u.y*3.)*.3);
    c=mix(c,vec3(1.,.45,.36),rage*.45*(.6+.4*sin(t*4.)));
    c=mix(c,vec3(1.),hurt);
    vec3 lit=vec3(0.);
    if(brink>.001){
      if(kind>1.5)c=mix(c,vec3(.78),.75*brink);
      m*=inb;
      float g=abs(n(q*6.+11.)+(n(q*23.+4.)-.5)*.3-.5);           // 發光的裂痕：破綻
      lit=((1.-smoothstep(0.,.035,g))*vec3(1.,.86,.5)+(1.-smoothstep(0.,.13,g))*vec3(.5,.3,.05))*smoothstep(.06,.3,m)*brink*(.75+.25*sin(t*3.2))*(1.-gone);
    }
    float s=shell*(1.-smoothstep(0.,.03,abs(fract((u.x+u.y)*6.+t*.08)-.5)*.5))*l;
    c+=s*vec3(.3,.55,.7);
    float wave=sin(q.y*24.+q.x*14.+d*5.-t*6.);
    float sparkle=pow(max(0.,sin(d*31.+t*8.+q.x*37.)),8.);
    float shine=.94+.17*wave+.27*sparkle+.42*flash;
    vec3 pigment=ink/max(hi,.01)*min(shine,1.04/max(l,.01));
    c=mix(c*(1.+.11*flash),pigment,color);
    if(elite>1.5) c*=mix(.24,2.2,color);
    float body=(1.-smoothstep(.2,.5,distance(u,vec2(.5,.54))))*.72*(1.-gone);
    float a=clamp(l+body*(1.-l),0.,1.);
    gl_FragColor=vec4(c*l+lit,max(a,lit.r))*alpha;
  }`;

  function Boss(canvas) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
    const S = { hurt: 0, gone: 0, rage: 0, shell: 0, tint: [1, 1, 1], ready: false, goneTo: 0, brink: 0, brinkTo: 0, kind: 0 };
    const act=window.FoeAct, stage=canvas.parentElement, shadow=stage.querySelector?.('#boss-shadow');
    const rest=act?.idle(), fields=['hurt','gone','rage','shell','brink','kind'];
    let img, width=0, motion, pose=rest, bank;
    new ResizeObserver(([entry])=>{ width=entry.contentRect.width; }).observe(canvas);
    S.stage=()=>{
      const {left,top,width}=stage.getBoundingClientRect();
      return {left,top,width,vw:innerWidth,h:innerHeight};
    };
    S.bounds=()=>{
      const r=canvas.getBoundingClientRect();
      return {cx:r.left+r.width/2,cy:r.top+r.height/2,width:r.height,sx:r.width};
    };
    S.reset=()=>{
      if (!motion) return;
      motion=null; pose=rest;
      canvas.style.scale=canvas.style.translate='';
      if (shadow) shadow.style.visibility='';
    };
    S.start=(plan,start)=>{
      S.reset();
      if (!act || plan.soft || calm() || S.goneTo) return false;
      const big=!!act.align['atk'+S.id];
      const ready=big && bank?.id===S.id && bank.ready;
      if (plan.hurt && !ready) return false;
      motion={...plan,id:S.id,start,stage:S.stage(),big,ready};
      if (big) motion.cuts=act.schedule(motion);
      S.seek(0);
      return big;
    };
    S.seek=ms=>{
      if (!motion) return;
      const {stage:base,big,ready}=motion, w=base.width;
      if (!w) return;
      if (big) {
        pose=act.pose(motion.k,motion.snapshot ? Math.max(ms,100) : ms,motion);
        if (!ready) { pose.key=null; pose.alpha=1; pose.blur=0; }
        if (motion.hurt) return;
        const view=act.camera(pose,base,motion.k);
        if (shadow) shadow.style.visibility=pose.zoom>.02?'hidden':'';
        canvas.style.scale=String(view.width/w);
        canvas.style.translate=(view.cx-base.left-w/2)+'px '+(view.cy-base.top-w/2)+'px';
      } else {
        const z=act.zoom(ms,motion.length);
        const sx=Math.max(.23,Math.min(.49,base.vw*1.34/w-1));
        canvas.style.scale=(1+sx*z)+' '+(1+.49*z);
        canvas.style.translate='0 '+base.h*.105*z+'px';
      }
    };
    function advance(now) {
      if (calm() || S.goneTo || (motion && !motion.paused && now-motion.start>=motion.length)) S.reset();
      if (motion) S.seek(Math.max(0,now-motion.start));
    }
    if (act) {
      addEventListener('resize',S.reset);
      addEventListener('pagehide',S.reset);
    }
    if (gl) {
      const U={}, previous={};
      let picture, sleeper, still=false, lost=false;
      const sh = (ty, s) => { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      function texture(image) {
        const tex=gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D,tex);
        for (const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
        return tex;
      }
      function setup() {
        const pr=gl.createProgram();
        gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS)); gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));
        gl.linkProgram(pr); gl.useProgram(pr);
        const a=gl.getAttribLocation(pr,'p');
        gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
        gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
        for (const k of [...fields,'t','tint','registration','face','fringe','elite','sweep','flash','alpha'])
          U[k]=gl.getUniformLocation(pr,k);
      }
      function render(image,p,t,state) {
        const [scale,x,y,fx,fy]=act?.align[p.key] || [1,0,0,0,0];
        gl.bindTexture(gl.TEXTURE_2D,image);
        gl.uniform3f(U.registration,scale,x,y);
        gl.uniform2f(U.face,fx,fy);
        const fringe=p.key==='hoof10_1' ? 4 : p.key ? bank.fringe : 0;
        gl.uniform1f(U.fringe,fringe);
        gl.uniform1f(U.elite,S.sleeping ? 2 : S.pair ? 1 : 0);
        gl.uniform3f(U.sweep,p.dx,p.dy,p.blur);
        gl.uniform1f(U.flash,p.flash);
        gl.uniform1f(U.alpha,p.alpha);
        for (const k of fields) gl.uniform1f(U[k],state[k]);
        gl.uniform1f(U.t,t%600); gl.uniform3fv(U.tint,S.tint);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      }
      // 暖機只畫到離屏的 8×8 色彩緩衝，不能改到當前魔王。
      function warm(pack) {
        const fb=gl.createFramebuffer(), rb=gl.createRenderbuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
        gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
        gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA4,8,8);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,rb);
        gl.viewport(0,0,8,8);
        try {
          const key='atk'+pack.id, image=pack.images[key];
          render(image,rest,0,S);
          for (const [key,tex] of Object.entries(pack.images)) render(tex,{...rest,key},0,S);
          for (const kind of [0,1,2]) {
            const state={kind,brink:.5,gone:.2,rage:1,hurt:.3,shell:1};
            render(image,{...rest,key,flash:1,dx:1,blur:kind===1 ? 1 : 0},1,state);
          }
        } finally {
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);
          gl.deleteRenderbuffer(rb); gl.deleteFramebuffer(fb);
          gl.viewport(0,0,canvas.width,canvas.height);
        }
      }
      function release() {
        if (bank && !lost) for (const tex of Object.values(bank.images)) gl.deleteTexture(tex);
        bank=null;
      }
      async function prepare(pack,source) {
        for (const key of Object.keys(act.align)) {
          if (!key.includes(pack.id)) continue;
          if (!source[key]) throw Error('缺少姿勢 '+key);
          const im=new Image();
          im.src=source[key];
          await im.decode();
          // 若第一招已開始，整招都用待機圖，空檔再繼續上傳。
          while (bank===pack && motion) await new Promise(requestAnimationFrame);
          if (bank!==pack) return false;
          pack.images[key]=texture(im);
        }
        warm(pack);
        pack.ready=true;
        return true;
      }
      S.prepare=(id,source)=>{
        if (lost || !act?.align['atk'+id]) return false;
        if (id!==bank?.id) {
          release();
          const pack=bank={id,images:{},ready:false,fringe:id==='08' ? 1 : id==='09' ? 2 : 3};
          pack.job=prepare(pack,source).catch(e=>{
            if (bank===pack) release();
            console.warn(e); return false;
          });
        }
        return bank.job;
      };
      function upload() {
        if (lost) return;
        if (picture) gl.deleteTexture(picture);
        if (sleeper) gl.deleteTexture(sleeper);
        sleeper=S.pair ? texture(S.pair[0]) : null;
        picture=texture(img);
        still=false; S.ready=true;
      }
      setup();
      canvas.addEventListener('webglcontextlost',e=>{
        e.preventDefault(); lost=true; S.ready=false; S.reset(); release(); picture=sleeper=null;
      });
      canvas.addEventListener('webglcontextrestored',()=>{
        lost=false; setup();
        if (img?.naturalWidth) upload();
        if (S.id && window.POSE?.[S.id]) S.prepare(S.id,POSE[S.id]);
      });
      S.load=(src,tint,appear,id,pair)=>{
        if (bank && bank.id!==id) release();
        S.reset(); S.id=id; S.color=tint;
        S.ready=false; S.gone=appear?1:0; S.goneTo=0; S.hurt=S.rage=S.brink=S.brinkTo=0;
        S.tint=[1,3,5].map(i=>parseInt(tint.substr(i,2),16)/255);
        S.pair=pair; S.sleeping=false;
        // 兩張都已解碼，先上傳。覺醒那格只切換紋理。
        if (pair) { img=pair[1]; upload(); return; }
        const im=img=new Image();
        im.onload=()=>{ if (img===im) upload(); }; im.src=src;
      };
      S.resize=(staged=false,big=!!act?.align['atk'+S.id])=>{
        const limit=big ? (innerWidth<600 ? 900 : 1100) : 1000;
        const density=Math.min(2,devicePixelRatio || 1);
        const px=Math.min(limit,Math.round(width*(big ? 1.72*density : stage.classList.contains('mob') ? Math.max(1.65,density) : density)));
        if (!px || (canvas.width === px && canvas.height === px)) return;
        still=false;
        if (canvas.height !== px) {
          canvas.height = px;
          if (staged && canvas.width !== px) return true;
        }
        if (canvas.width !== px) canvas.width = px;
        gl.viewport(0, 0, px, px);
      };
      S.draw=(t,dt,now=performance.now())=>{
        if (lost) return;
        if (calm()) { S.hurt = 0; S.gone = S.goneTo; t = 0; }
        advance(now);
        S.hurt = Math.max(0, S.hurt - dt * 2.6); S.gone += (S.goneTo - S.gone) * Math.min(1, dt * (S.goneTo < S.gone ? 2.4 : 4.5)); if (S.gone < 0.004 && !S.goneTo) S.gone = 0; S.brink += (S.brinkTo - S.brink) * Math.min(1, dt * 3.2);
        S.resize();
        // 柔和模式保留上一張靜止畫面，狀態改變或要做切片時才重畫。
        if (act?.align['atk'+S.id] && calm() && S.ready) {
          let changed=!still || !dt;
          for (let i=0;i<fields.length;i++) {
            const k=fields[i];
            if (previous[k]!==S[k]) { previous[k]=S[k]; changed=true; }
          }
          if (!changed) return;
          still=true;
        } else still=false;
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (!S.ready) return;
        const frame=pose || {dx:0,dy:0,blur:0,alpha:1,flash:0};
        render(frame.key ? bank.images[frame.key] : S.sleeping && sleeper || picture,frame,t,S);
      };
    } else { // 沒有 WebGL 就直接貼圖
      const c = canvas.getContext('2d');
      S.load = (src,tint,appear,id,pair) => {
        S.reset(); S.id=id; S.color=tint; S.pair=pair; S.sleeping=false;
        img=pair?.[1] || new Image(); if (!pair) img.src=src;
        S.gone = S.goneTo = S.brink = S.brinkTo = 0; canvas.width = canvas.height = 700;
      };
      S.draw = (t, dt, now=performance.now()) => {
        advance(now); if (calm()) { S.hurt = 0; S.gone = S.goneTo; }
        S.hurt = Math.max(0, S.hurt - dt * 2.6); S.gone += (S.goneTo - S.gone) * Math.min(1, dt * 4.5);
        S.brink += (S.brinkTo - S.brink) * Math.min(1, dt * 3.2);
        c.clearRect(0, 0, 700, 700); if (!img?.naturalWidth) return;
        c.globalAlpha = (1 - S.gone) * (S.sleeping ? .48 : 1); c.globalCompositeOperation = 'source-over';
        c.drawImage(S.sleeping && S.pair?.[0] || img, S.hurt * 20 * Math.sin(t * 60), S.brink * 90, 700, 700 - S.brink * 90);
      };
    }
    return S;
  }
  function Particles(canvas) {
    const c = canvas.getContext('2d'), P = []; let W = 0, H = 0, ambient = null, acc = 0;
    const pool = [];
    let cap = 240;
    const size = () => { const r = Math.min(1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; canvas.width = W * r; canvas.height = H * r; c.setTransform(r, 0, 0, r, 0, 0); };
    addEventListener('resize', size); size();
    const add = o => {
      if (P.length >= cap || calm()) return;
      P.push(Object.assign(pool.pop() || {}, { x: 0, y: 0, vx: 0, vy: 0, g: 0, r: 2, life: 1, max: 1,
        col: '#f1efe8', rot: 0, vr: 0, kind: 'dust', drag: 1, sway: 0, pts: null, tx: null, ty: null }, o));
    };
    function burst(x, y, n, o) {
      if (calm()) return 0;
      o = o || {}; n = Math.max(0, Math.min(Math.ceil(n), cap - P.length));
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (o.v || 380) * (0.2 + Math.random()); const l = (o.life || 0.9) * (0.5 + Math.random() * 0.8); add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.g == null ? 500 : o.g, r: (o.r || 3.4) * (0.3 + Math.random()), life: l, max: l, col: o.cols ? o.cols[i % o.cols.length] : o.col || '#f1efe8', drag: 0.94, kind: o.kind || 'dust', rot: a, vr: (Math.random() - 0.5) * 8 }); }
      return n;
    }
    /* 一道粉筆劃痕，由起點掃到終點。 */
    function slash(x, y, len, ang, col) { add({ kind: 'slash', x, y, r: len, rot: ang, col: col || '#fffdf4', life: 0.42, max: 0.42, seed: Math.random() * 99 }); }
    function ring(x, y, r, col) { add({ kind: 'ring', x, y, r, col: col || '#fffdf4', life: 0.6, max: 0.6 }); }
    /* 閃電、轉動的弧、一條畫出來的線 */
    function bolt(x0, y0, x1, y1, col, life, wide) { const n = 11, p = []; for (let i = 0; i <= n; i++) { const k = i / n, j = i && i < n ? Math.hypot(x1 - x0, y1 - y0) * 0.07 : 0; p.push([x0 + (x1 - x0) * k + (Math.random() - 0.5) * 2 * j, y0 + (y1 - y0) * k + (Math.random() - 0.5) * j]); } add({ kind: 'bolt', pts: p, col, life: life || 0.4, max: life || 0.4, wide: wide || 1 }); }
    function arc(x, y, r, o) { add(Object.assign({ kind: 'arc', x, y, r, rot: Math.random() * 6.28, vr: 9, span: 4, flat: 1, wide: 8, max: o.life }, o)); }
    function path(pts, o) { add(Object.assign({ kind: 'path', pts, x0: o.x, y0: o.y, wide: 10, grow: 0, max: o.life }, o)); }
    const trail = (pts, n) => { c.beginPath(); for (let i = 0; i < n; i++) i ? c.lineTo(pts[i][0], pts[i][1]) : c.moveTo(pts[i][0], pts[i][1]); c.stroke(); };
    /* 飛向目標的光點（出牌打怪） */
    function fly(x0, y0, x1, y1, col, done) {
      if (calm()) { if (done) done(); return; }
      const t0 = performance.now(), D = 380;
      (function go() { const k = Math.min(1, (performance.now() - t0) / D), e = k * k; const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e - Math.sin(k * Math.PI) * 90; for (let i = 0; i < 5; i++) add({ x: x + Math.random() * 14 - 7, y: y + Math.random() * 14 - 7, vx: Math.random() * 60 - 30, vy: Math.random() * 60 - 30, r: 4 * (1 - k * 0.3), life: 0.4, max: 0.4, col }); if (k < 1) requestAnimationFrame(go); else done && done(); })();
    }
    // 招式沿用同一個粒子池，座標以命中點為原點，半徑約為魔王半身。
    const hues = { strike: '#ffac55', pierce: '#98f9ff', relay: '#ff8670', rescue: '#82ffd3',
      debut: '#ffe595', chain: '#c6a0ff', steady: '#93beec', chorus: '#86ffed',
      dawn: '#ffd454', red: '#ff7256', cutout: '#ff96ae' };
    function move(id, x, y, w, tier) {
      const col = hues[id] || hues.strike, r = w * (.39 + .035 * tier);
      const line = (dx, dy, length, angle) => slash(x + dx*r, y + dy*r, length*r, angle, col);
      switch (id) {
        case 'pierce':
          line(0, 0, 3.4, -.42);
          for (let i = -1; i <= 1; i++) arc(x+i*r*.7, y-i*r*.31, r*.54,
            { col, life: .34, flat: .25, span: 6.3, wide: 4, vr: 0 });
          break;
        case 'relay':
          for (let i = -1; i <= 1; i++) line(i*.47, -i*.18, 1.65, -1.02);
          break;
        case 'rescue': line(-.34, 0, 2.5, -.81); line(.34, 0, 2.5, .81); break;
        case 'debut':
          for (let i = -2; i <= 2; i++) {
            const a = i * .52;
            line(Math.sin(a)*.52, .38-Math.cos(a)*.52, 1.9, a-1.57);
          }
          break;
        case 'chain':
          for (let i = -2; i < 2; i++) bolt(x+i*r*.6, y+(i%2)*r*.48, x+(i+1)*r*.6, y+((i+1)%2)*r*.48, col, .4, 1.45);
          break;
        case 'steady':
          line(0, .48, 2.65, 0);
          arc(x, y+r*.4, r, { col, life: .42, span: 6.3, flat: .27, wide: 11 });
          break;
        case 'chorus':
          for (const size of [.68, 1.12, 1.56]) {
            add({ kind:'ring', x, y, r:size*r, col, life:.52, max:.72 });
          }
          break;
        case 'dawn':
          glyph('dawn',x,y,r,col,1,.56);
          burst(x, y, 32, { kind: 'star', col, up: 290, g: 140, r: 5, life: .52 });
          break;
        case 'red':
          path([[-.88,.1],[-.46,.52],[.21,-.24],[.97,-.79]].map(p=>p.map(v=>v*r)),
            {x, y, col, wide: 14, grow: .34, life: .45});
          break;
        case 'cutout': line(0, 0, 2.3, .4); line(0, 0, 2.3, -.4); break;
        default:
          ring(x, y, r, col);
          for (let i = 0; i < 10; i++) {
            const a = i * .628;
            path([[.34*r,0],[r*1.3,0]].map(([v])=>[Math.cos(a)*v,Math.sin(a)*v]),
              { x, y, col, wide: 6, grow: .32, life: .32 });
          }
      }
      burst(x, y, 10 + tier * 4, { kind: 'shard', col, r: 6, v: 440, life: .39 });
    }
    function glyph(kind, x, y, r, col, strength = 1, life = .5) {
      add({ kind: 'glyph', glyph: kind, x, y, r, col, strength, life, max: life });
    }
    function drawGlyph(p, k) {
      const u = 1-k, r = p.r, split = ['shatter','fracture','dissolve'].includes(p.glyph);
      c.save(); c.translate(p.x, p.y); c.scale(r, r);
      c.lineJoin = 'round';
      if (p.glyph === 'dawn') {
        // 上方的光束逐層落至撞擊點，中央留暗，讓傷害數字保有對比。
        c.globalAlpha = Math.min(1, k*2.6);
        c.scale(1,Math.min(1,u*5));
        const light = c.createLinearGradient(0,-1.85,0,1.25);
        for (const [at,color] of [[0,'#ffd45400'],[.23,'#fff9cd'],[.49,'#ffbf3077'],[.6,'#ffbf3022'],[.83,'#fff4be'],[1,'#ffd45400']]) light.addColorStop(at,color);
        c.fillStyle=light;
        for (const side of [-1,1]) {
          c.save(); c.scale(side,1);
          for (let j=0;j<8;j++) {
            c.globalAlpha = Math.min(1,k*2.3)*(j%2 ? .39 : .93);
            c.fillRect(.06*j,-1.85+j*.069,j === 0 ? .064 : .011+.023*(j%3),3.1-j*.081);
          }
          c.restore();
        }
      } else if (p.glyph === 'wound') {
        c.rotate(-.61);
        for (let i = -1; i <= 1; i++) {
          c.save(); c.translate(i*.29, .09*i); c.scale(1, Math.min(1,u*6)*(1-.14*Math.abs(i)));
          c.beginPath(); c.moveTo(.22,-1.28); c.quadraticCurveTo(-.13,-.27,-.06,1.23);
          c.lineTo(-.18,.36); c.lineTo(-.14,.04); c.lineTo(-.22,.13); c.closePath();
          c.globalAlpha = Math.min(1, k*2.7)*p.strength;
          c.lineWidth = .09; c.strokeStyle = '#220e14'; c.stroke();
          c.fillStyle = p.strength<1 ? p.col : '#d45a46'; c.fill(); c.lineWidth = .017; c.strokeStyle = '#ffdfbc'; c.stroke();
          c.restore();
        }
      } else {
        // 六面盾片向心合攏，破盾時沿原路飛散。掃光只在盾面內。
        const dist = split ? u*u : Math.max(0,1-u*3.6)**2;
        const alpha = Math.min(1,k*3);
        const shine = c.createLinearGradient(-1,-1,1,1), mid = .06+.88*Math.min(1,u*1.5);
        shine.addColorStop(0,p.col); shine.addColorStop(mid-.05,p.col);
        shine.addColorStop(mid,'#ffffff'); shine.addColorStop(mid+.05,p.col); shine.addColorStop(1,p.col);
        for (let j=0; j<6; j++) {
          c.save(); c.rotate(j*Math.PI/3); c.translate(dist*.74,0);
          c.rotate(split ? dist*.68 : 0);
          c.beginPath(); c.moveTo(0,0); c.lineTo(.866,-.5); c.lineTo(.866,.5); c.closePath();
          c.globalAlpha = alpha*(.17+.06*p.strength+.07*(j%2));
          c.fillStyle = p.col; c.fill();
          c.globalAlpha = alpha*.55; c.lineWidth = .012; c.stroke();
          c.beginPath(); c.moveTo(.866,-.5); c.lineTo(.866,.5);
          c.lineWidth = .031+.026*p.strength; c.globalAlpha = alpha; c.stroke();
          c.lineWidth = .014; c.strokeStyle = '#fff'; c.stroke();
          c.restore();
        }
        if (!split) {
          c.beginPath();
          for (let j=0; j<6; j++) c.lineTo(.78*Math.sin(j*1.0472),.78*Math.cos(j*1.0472));
          c.closePath(); c.globalAlpha = alpha*(1-dist); c.strokeStyle = '#fff'; c.lineWidth = .01; c.stroke();
          c.globalAlpha *= .44; c.fillStyle = shine; c.fill();
        }
      }
      c.restore();
    }
    function stream(x, y, tx, ty, col, down) {
      for (let i=0; i<16; i++) {
        const life = .36 + i*.012;
        add({ kind: 'stream', x, y, tx, ty, col, life, max: life, down, r: i%5 ? 2+i%3 : 9,
          bend: (i%2 ? 1 : -1)*(28+Math.random()*55), side: (i%2 ? 1 : -1)*(18+i*3) });
      }
    }
    function drawStream(p, k) {
      const u = 1-k, m = u*u, d = p.down ? 1 : -1;
      c.save(); c.translate(p.x+(p.tx-p.x)*m+p.side*k+Math.sin(u*3.14)*p.bend,
        p.y+(p.ty-p.y)*m+d*(Math.sin(u*3.14)*84-40*k));
      c.scale(p.r, p.r*d); c.globalAlpha = Math.min(1,k*4);
      c.beginPath();
      if (p.down) {
        c.moveTo(0,-2.8); c.bezierCurveTo(3,2,-3,2,0,-2.8);
        c.fillStyle = '#241c32'; c.fill(); c.lineWidth = .27; c.stroke();
      } else if (p.r>6) {
        c.moveTo(-1,0); c.lineTo(0,1); c.lineTo(1,0); c.lineWidth = .48; c.stroke();
      } else {
        c.moveTo(0,2); c.lineTo(.36,.3); c.lineTo(1.4,0); c.lineTo(.36,-.3);
        c.lineTo(0,-2); c.lineTo(-.36,-.3); c.lineTo(-1.4,0); c.lineTo(-.36,.3); c.fill();
      }
      c.restore();
    }
    const AMB = {
      petal: () => ({ kind: 'petal', x: Math.random() * W * 1.2, y: -20, vx: -20 - Math.random() * 40, vy: 35 + Math.random() * 40, r: 5 + Math.random() * 6, life: 16, max: 16, col: '#f3c3c8', vr: Math.random() * 2 - 1, sway: 1 }),
      drip: () => ({ x: Math.random() * W, y: H * (0.4 + Math.random() * 0.6), vx: 6, vy: -12 - Math.random() * 16, r: 1 + Math.random() * 2, life: 7, max: 7, col: '#b9dcea' }),
      dust: () => ({ x: Math.random() * W, y: H * Math.random(), vx: 8 + Math.random() * 10, vy: -4 - Math.random() * 8, r: 1 + Math.random() * 2.2, life: 9, max: 9, col: Math.random() < 0.5 ? '#f2dba6' : '#e8e4da' })
    };
    let quiet = false, dirty = true;
    function draw(dt, hush) {
      quiet = hush; // 題目或對話框開著時，環境粒子不蓋在字上
      if (dirty) c.clearRect(0, 0, W, H);
      if (ambient && !calm() && !quiet) { acc += dt; while (acc > 0.22) { acc -= 0.22; add(AMB[ambient]()); } }
      dirty = P.length > 0;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.life -= dt;
        if (p.life <= 0 || p.y > H + 60 || calm()) {
          const tail = P.pop(); if (i < P.length) P[i] = tail;
          pool.push(p); continue;
        }
        const k = p.life / p.max; p.vy += p.g * dt; if (p.drag !== 1) { const d = Math.pow(p.drag, dt * 60); p.vx *= d; p.vy *= d; }
        p.x += (p.vx + (p.sway ? Math.sin(p.life * 1.4 + p.r) * 40 : 0)) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        c.fillStyle = c.strokeStyle = p.col;
        if (p.kind === 'dust') { c.globalAlpha = Math.min(1, k * 1.6) * 0.8 * Math.min(1, (p.max - p.life) * 8 + 0.2); c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.3); c.fill(); }
        else if (p.kind === 'petal') { if (quiet) continue; c.globalAlpha = Math.min(0.75, k * 6, (p.max - p.life)); c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, 0.55 + 0.4 * Math.sin(p.life * 2 + p.r)); c.beginPath(); c.ellipse(0, 0, p.r, p.r * 0.62, 0, 0, 6.3); c.fill(); c.restore(); }
        else if (p.kind === 'star') { c.globalAlpha = Math.min(1, k * 2); c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.r * 1.6, -p.r * 0.25, p.r * 3.2, p.r * 0.5); c.fillRect(-p.r * 0.25, -p.r * 1.6, p.r * 0.5, p.r * 3.2); c.restore(); }
        else if (p.kind === 'glyph') drawGlyph(p, k);
        else if (p.kind === 'stream') drawStream(p, k);
        else if (p.kind === 'shard') {
          c.globalAlpha = Math.min(1, k * 2); c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
          c.beginPath(); c.moveTo(-p.r, -p.r * .45); c.lineTo(p.r, 0); c.lineTo(0, p.r); c.fill(); c.restore();
        }
        else if (p.kind === 'ring') { c.globalAlpha = k * 0.8; c.lineWidth = 10 * k + 1; c.beginPath(); c.arc(p.x, p.y, p.r * (1 - k * k), 0, 6.3); c.stroke(); }
        else if (p.kind === 'bolt') { c.lineJoin = 'round'; for (const [a, l, s] of [[0.25, 16, p.col], [0.8, 6, p.col], [1, 2.4, '#fffdf4']]) { c.globalAlpha = Math.min(1, k * 2) * a; c.lineWidth = l * p.wide; c.strokeStyle = s; trail(p.pts, p.pts.length); } }
        else if (p.kind === 'arc') { c.save(); c.translate(p.x, p.y); c.scale(1, p.flat); c.rotate(p.rot); for (let j = 0; j < 3; j++) { c.globalAlpha = Math.min(1, k * 2.5, (p.max - p.life) * 8) * (0.9 - j * 0.28); c.lineWidth = Math.max(1, p.wide - j * 2.5); c.beginPath(); c.arc(0, 0, p.r + j * p.wide * 0.9, j * 0.35, p.span - j * 0.5); c.stroke(); } c.restore(); }
        else if (p.kind === 'path') { // grow：前面這段時間用來把線畫出來；有 tx 就飛過去
          const g = 1 - k, n = p.grow ? Math.max(2, Math.ceil(p.pts.length * Math.min(1, g / p.grow))) : p.pts.length, m = p.tx == null ? 0 : Math.max(0, (g - p.grow) / (1 - p.grow)) ** 2, z = 1 + m * 0.6; c.save(); c.translate(p.x0 + ((p.tx || 0) - p.x0) * m, p.y0 + ((p.ty || 0) - p.y0) * m); c.scale(z, z); c.lineJoin = c.lineCap = 'round';
          for (const [a, l, s] of [[0.22, 2.6, p.col], [0.85, 1, p.col], [1, 0.35, '#fffdf4']]) { c.globalAlpha = Math.min(1, k * (p.tx == null ? 3 : 8)) * a; c.lineWidth = p.wide * l; c.strokeStyle = s; trail(p.pts, n); } c.restore();
        }
        else if (p.kind === 'slash') {
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot); const g = 1 - k, a = Math.min(1, g * 4), L = p.r; c.globalAlpha = Math.min(1, k * 2.4);
          for (let j = 0; j < 9; j++) { const o = (j - 4) * 4.4, s = Math.sin(p.seed + j * 12.9) * 0.12; c.lineWidth = 5.5 - Math.abs(j - 4) * 0.9; c.beginPath(); c.moveTo(-L / 2 + L * Math.max(0, g * 1.4 - 0.5) + s * L, o); c.quadraticCurveTo(0, o - 34, -L / 2 + L * (a - Math.abs(s)), o * 0.4); c.stroke(); }
          c.restore();
        }
      }
      c.globalAlpha = 1;
    }
    function clear() { while (P.length) pool.push(P.pop()); }
    // 大筆的墨滴、五角星、結算粉塵和擊倒碎片會同時存在。
    return { draw, burst, slash, ring, fly, bolt, arc, path, clear, move, hues, glyph, stream,
      finale: on => { cap = on ? 800 : 240; }, setAmbient: k => { ambient = AMB[k] ? k : null; } };
  }

  function shake(el, power, duration = 380) {
    if (calm() || !el.animate) return;
    const f = []; for (let i = 0; i < 9; i++) { const k = (1 - i / 8) * power; f.push({ transform: `translate(${(Math.random() * 2 - 1) * k}px,${(Math.random() * 2 - 1) * k}px) rotate(${(Math.random() * 2 - 1) * k * 0.03}deg)` }); }
    f.push({ transform: 'none' }); return el.animate(f, { duration });
  }
  window.FX = { Boss, Particles, shake, calm, setSoft, reduced };
})();
