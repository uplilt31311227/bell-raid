/* 畫面特效：怪物 shader（手繪線條抖動、受擊、消散）與粉筆粒子。 */
(function () {
  'use strict';
  const VS = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;u.y=1.-u.y;gl_Position=vec4(p,0.,1.);}';
  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 u;uniform sampler2D tex;uniform float t,hurt,gone,rage,shell,brink,kind;uniform vec3 tint;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){
    float k=floor(t*7.);                                   // 每秒七格，像逐格重畫
    vec2 q=(u-.5)*1.12+.5;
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
    float inb=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
    float l=texture2D(tex,q).r*inb;
    float e=distance(u,vec2(.5));l*=smoothstep(.56,.44,e);
    l=smoothstep(.05,.92,l)*1.18;
    float keep=smoothstep(gone*1.25-.12,gone*1.25,d+.02);l*=mix(1.,keep,step(.001,gone));
    vec3 c=mix(vec3(1.),tint,.34+.3*sin(t*1.2+u.y*3.)*.3);
    c=mix(c,vec3(1.,.45,.36),rage*.45*(.6+.4*sin(t*4.)));
    c=mix(c,vec3(1.),hurt);
    vec3 lit=vec3(0.);
    if(brink>.001){
      if(kind>1.5)c=mix(c,vec3(.78),.75*brink);
      vec2 o=vec2(.018,0.);float m=(texture2D(tex,q+o).r+texture2D(tex,q-o).r+texture2D(tex,q+o.yx).r+texture2D(tex,q-o.yx).r)*.25*inb; // 只裂在身上
      float g=abs(n(q*6.+11.)+(n(q*23.+4.)-.5)*.3-.5);           // 發光的裂痕：破綻
      lit=((1.-smoothstep(0.,.035,g))*vec3(1.,.86,.5)+(1.-smoothstep(0.,.13,g))*vec3(.5,.3,.05))*smoothstep(.06,.3,m)*brink*(.75+.25*sin(t*3.2))*(1.-gone);
    }
    float s=shell*smoothstep(.03,.0,abs(fract((u.x+u.y)*6.+t*.08)-.5)*.5)*l;
    c+=s*vec3(.3,.55,.7);
    float body=smoothstep(.5,.2,distance(u,vec2(.5,.54)))*.72*(1.-gone);
    float a=clamp(l+body*(1.-l),0.,1.);
    gl_FragColor=vec4(c*l+lit,max(a,lit.r));
  }`;

  function Boss(canvas) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
    const S = { hurt: 0, gone: 0, rage: 0, shell: 0, tint: [1, 1, 1], ready: false, goneTo: 0, brink: 0, brinkTo: 0, kind: 0 };
    let U = {}, img = null;
    if (gl) {
      const sh = (ty, s) => { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const setup = () => {
        const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const a = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        ['t', 'hurt', 'gone', 'rage', 'shell', 'brink', 'kind', 'tint'].forEach(k => { U[k] = gl.getUniformLocation(pr, k); });
      };
      const upload = () => {
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
        S.ready = true;
      };
      setup();
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); S.ready = false; });
      canvas.addEventListener('webglcontextrestored', () => { setup(); if (img) upload(); });
      S.load = (src, tint, appear) => { S.ready = false; S.gone = appear ? 1 : 0; S.goneTo = 0; S.hurt = S.rage = S.brink = S.brinkTo = 0; S.tint = [1, 3, 5].map(i => parseInt(tint.substr(i, 2), 16) / 255); const im = new Image(); im.onload = () => { img = im; upload(); }; im.src = src; };
      S.draw = (t, dt) => {
        S.hurt = Math.max(0, S.hurt - dt * 2.6); S.gone += (S.goneTo - S.gone) * Math.min(1, dt * (S.goneTo < S.gone ? 2.4 : 1.1)); if (S.gone < 0.004 && !S.goneTo) S.gone = 0; S.brink += (S.brinkTo - S.brink) * Math.min(1, dt * 3.2);
        const px = Math.min(1000, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1)));
        if (canvas.width !== px && px) { canvas.width = canvas.height = px; gl.viewport(0, 0, px, px); }
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (!S.ready) return;
        ['hurt', 'gone', 'rage', 'shell', 'brink', 'kind'].forEach(k => gl.uniform1f(U[k], S[k]));
        gl.uniform1f(U.t, t % 600); gl.uniform3fv(U.tint, S.tint); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
    } else { // 沒有 WebGL 就直接貼圖
      const c = canvas.getContext('2d');
      S.load = (src, tint) => { img = new Image(); img.src = src; S.gone = S.goneTo = S.brink = S.brinkTo = 0; canvas.width = canvas.height = 700; };
      S.draw = (t, dt) => { S.hurt = Math.max(0, S.hurt - dt * 2.6); S.gone += (S.goneTo - S.gone) * Math.min(1, dt * 1.1); S.brink += (S.brinkTo - S.brink) * Math.min(1, dt * 3.2); c.clearRect(0, 0, 700, 700); if (!img || !img.complete) return; c.globalAlpha = 1 - S.gone; c.globalCompositeOperation = 'source-over'; c.drawImage(img, S.hurt * 20 * Math.sin(t * 60), S.brink * 90, 700, 700 - S.brink * 90); };
    }
    return S;
  }

  function Particles(canvas) {
    const c = canvas.getContext('2d'), P = []; let W = 0, H = 0, ambient = null, acc = 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const size = () => { const r = Math.min(1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; canvas.width = W * r; canvas.height = H * r; c.setTransform(r, 0, 0, r, 0, 0); };
    addEventListener('resize', size); size();
    const add = o => { if (P.length < 900) P.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, r: 2, life: 1, max: 1, col: '#f1efe8', rot: 0, vr: 0, kind: 'dust', drag: 1 }, o)); };
    function burst(x, y, n, o) {
      o = o || {}; if (calm) n = Math.ceil(n / 4);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (o.v || 380) * (0.2 + Math.random()); const l = (o.life || 0.9) * (0.5 + Math.random() * 0.8); add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.g == null ? 500 : o.g, r: (o.r || 3.4) * (0.3 + Math.random()), life: l, max: l, col: o.cols ? o.cols[i % o.cols.length] : o.col || '#f1efe8', drag: 0.94, kind: o.kind || 'dust', rot: a, vr: (Math.random() - 0.5) * 8 }); }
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
      const t0 = performance.now(), D = 380;
      (function go() { const k = Math.min(1, (performance.now() - t0) / D), e = k * k; const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e - Math.sin(k * Math.PI) * 90; for (let i = 0; i < 5; i++) add({ x: x + Math.random() * 14 - 7, y: y + Math.random() * 14 - 7, vx: Math.random() * 60 - 30, vy: Math.random() * 60 - 30, r: 4 * (1 - k * 0.3), life: 0.4, max: 0.4, col }); if (k < 1) requestAnimationFrame(go); else done && done(); })();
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
      if (ambient && !calm && !quiet) { acc += dt; while (acc > 0.22) { acc -= 0.22; add(AMB[ambient]()); } }
      dirty = P.length > 0;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.life -= dt; if (p.life <= 0 || p.y > H + 60) { P.splice(i, 1); continue; }
        const k = p.life / p.max; p.vy += p.g * dt; if (p.drag !== 1) { const d = Math.pow(p.drag, dt * 60); p.vx *= d; p.vy *= d; }
        p.x += (p.vx + (p.sway ? Math.sin(p.life * 1.4 + p.r) * 40 : 0)) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        c.fillStyle = c.strokeStyle = p.col;
        if (p.kind === 'dust') { c.globalAlpha = Math.min(1, k * 1.6) * 0.8 * Math.min(1, (p.max - p.life) * 8 + 0.2); c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.3); c.fill(); }
        else if (p.kind === 'petal') { if (quiet) continue; c.globalAlpha = Math.min(0.75, k * 6, (p.max - p.life)); c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, 0.55 + 0.4 * Math.sin(p.life * 2 + p.r)); c.beginPath(); c.ellipse(0, 0, p.r, p.r * 0.62, 0, 0, 6.3); c.fill(); c.restore(); }
        else if (p.kind === 'star') { c.globalAlpha = Math.min(1, k * 2); c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.r * 1.6, -p.r * 0.25, p.r * 3.2, p.r * 0.5); c.fillRect(-p.r * 0.25, -p.r * 1.6, p.r * 0.5, p.r * 3.2); c.restore(); }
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
    return { draw, burst, slash, ring, fly, bolt, arc, path, setAmbient: k => { ambient = AMB[k] ? k : null; } };
  }

  function shake(el, power) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate) return;
    const f = []; for (let i = 0; i < 9; i++) { const k = (1 - i / 8) * power; f.push({ transform: `translate(${(Math.random() * 2 - 1) * k}px,${(Math.random() * 2 - 1) * k}px) rotate(${(Math.random() * 2 - 1) * k * 0.03}deg)` }); }
    f.push({ transform: 'none' }); el.animate(f, { duration: 380 });
  }
  window.FX = { Boss, Particles, shake };
})();
