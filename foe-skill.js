/* 魔王招式。時間由 UI.incoming 提供，畫面可在任意一格重畫。 */
(function () {
  'use strict';
  const NAMES = {
    drain08:'汲泉', shell08:'石殼', crag08:'崩岩',
    petal09:'落英', root09:'盤根', bloom09:'怒放',
    fade10:'奪色', coat10:'覆彩', hoof10:'踏影'
  };
  const tones = { '08':'#e5ad62', '09':'#ff87ae', '10':'#79dcff' };
  const has=k=>Object.hasOwn(NAMES,k);
  const base=typeof document==='undefined' ? null : document.currentScript?.src;
  const scripts=new Map();
  function prepare(key) {
    const id=key.slice(-2);
    if (!window.FoeAct?.align['atk'+id]) return Promise.resolve(null);
    if (window.POSE?.[id]) return Promise.resolve(POSE[id]);
    if (!scripts.has(id)) scripts.set(id,new Promise(resolve=>{
      const script=document.createElement('script');
      script.src=new URL('pose'+id+'.js',base);
      script.onload=script.onerror=()=>{
        script.remove();
        if (!window.POSE?.[id]) scripts.delete(id); // 斷線過，下次再試
        resolve(window.POSE?.[id]);
      };
      document.head.append(script);
    }));
    return scripts.get(id);
  }

  const step=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)));
  const ramp=(t,a,b)=>{ const u=step(t,a,b); return u*u*(3-2*u); };
  let current;
  function play(host,k,opt) {
    current?.stop();
    const layer=document.createElement('div'), canvas=document.createElement('canvas');
    const label=document.createElement('b'), id=k.slice(-2);
    const tone=k==='drain08' ? '#65e9ff' : tones[id];
    layer.className='foe-skill'; layer.dataset.skill=k;
    label.className='skill-name'; label.textContent=NAMES[k];
    label.style.color=tones[id];
    label.style.opacity=layer.style.opacity=0;
    // 暗角與背光共用一張低解析度漸層。
    canvas.width=240; canvas.height=144;
    const c=canvas.getContext('2d'), g=c.createRadialGradient(120,72,0,120,72,140);
    g.addColorStop(0,tone+'46'); g.addColorStop(.55,'#08091226'); g.addColorStop(1,'#03040ab8');
    c.fillStyle=g; c.fillRect(0,0,240,144);
    layer.append(canvas);
    host.insertBefore(layer,host.querySelector('#stage'));
    host.insertBefore(label,host.querySelector('#screen'));
    const start=opt.start ?? performance.now(), first=opt.impacts[0], last=opt.impacts.at(-1);
    const end=opt.length-(opt.rest ?? 250); // 演出在此收掉圖層，要先淡完
    let raf, stopped=false;
    function resize() {
      const w=innerWidth,h=innerHeight,wide=w>h,stage=UI.boss.stage();
      const top=host.querySelector('#it')?.getBoundingClientRect().bottom ||
        host.querySelector('meter')?.getBoundingClientRect().bottom || h*.18;
      const bottom=host.querySelector('#me')?.getBoundingClientRect().top || h*.68;
      const size=Math.min(h*.086,w*.1,(bottom-top)*.29,wide ? stage.left*.38 : Infinity);
      label.style.fontSize=size+'px';
      label.style.left=(wide ? stage.left*.52 : w*.215)+'px';
      label.style.top=Math.min(bottom-size,Math.max(top+size,h*(wide ? .41 : .59)))+'px';
    }
    function stop() {
      if (stopped) return;
      stopped=true;
      cancelAnimationFrame(raf);
      removeEventListener('resize',resize); removeEventListener('pagehide',stop);
      host.style.removeProperty('--stolen');
      host.classList.remove('drained');
      layer.remove(); label.remove(); current=null;
    }
    function seek(t) {
      if (stopped) return;
      const show=ramp(t,0,first*.23);
      label.style.opacity=show*ramp(t,first*.92,first*.66);
      layer.style.opacity=show*ramp(t,end,Math.max(last,end-315));
      if (k==='fade10' && !opt.soft) {
        const gray=ramp(t,0,first*.8)*step(t,last+440,last);
        host.classList.toggle('drained',gray>0);
        if (gray) host.style.setProperty('--stolen',gray);
        else host.style.removeProperty('--stolen');
      }
    }
    function tick(now) {
      const t=Math.max(0,now-start);
      if (!layer.isConnected || t>=opt.length) return stop();
      seek(t);
      raf=requestAnimationFrame(tick);
    }
    current={stop,seek};
    resize();
    addEventListener('resize',resize); addEventListener('pagehide',stop);
    if (!opt.paused) raf=requestAnimationFrame(tick);
    return current;
  }

  let wanted;
  async function warm(host,id) {
    wanted=id;
    try {
      const source=await prepare(id);
      if (!source || wanted!==id) return false;
      return await UI.boss.prepare?.(id,source);
    } catch (e) { console.warn(e); return false; }
  }
  const cancel=()=>{ wanted=null; }; // 離開地圖或改打小怪，遲到的姿勢檔不再上傳
  const api={NAMES,has,prepare,warm,cancel,play};
  if (typeof module!=='undefined') module.exports=api;
  else window.FoeSkill=api;
})();
