/* 書塔姿勢。時間用 ms，位移以圖寬為單位。 */
(function () {
  'use strict';
  // [倍率, 水平, 垂直, 臉中心 x, y]。腳底約在圖高 92%，保留抬手和俯身的高低差。
  const align = {
    atk08:     [1.05,   0,    .018, .51,.32],
    crag08_1:  [1.105,  0,    .006, .50,.48],
    crag08_2:  [1.01,   0,    .025, .50,.29],
    drain08_1: [1.06,   0,    .018, .50,.42],
    drain08_2: [ .95, -.008,  .011, .53,.18],
    drain08_3: [ .98,   0,    .013, .52,.27],
    hurt08:    [1.02, -.012,  .006, .65,.27],
    shell08_1: [ .99,   0,    .004, .50,.31],
    shell08_2: [1.04,   0,    .017, .50,.30],
    atk09:     [ .99, -.01,   .009, .53,.40],
    bloom09_1: [1.04,   0,    .007, .49,.39],
    bloom09_2: [ .96,   0,   -.003, .50,.28],
    hurt09:    [ .96, -.014,  .004, .47,.31],
    petal09_1: [ .97, -.055, -.002, .59,.28],
    petal09_2: [ .96,  .018, -.005, .54,.32],
    petal09_3: [ .99,   0,    .002, .46,.45],
    petal09_4: [ .98, -.032,  .002, .65,.36],
    petal09_5: [ .96,   0,   -.004, .50,.37],
    root09_1:  [1.01,   0,    .006, .50,.48],
    root09_2:  [ .96,   0,   -.003, .48,.27],
    atk10:     [1.02,  .012,  .006, .36,.29],
    coat10_1:  [1.01, -.009,  .006, .57,.24],
    coat10_2:  [ .98,  .012,  .001, .45,.18],
    fade10_1:  [ .97,  .009, -.004, .52,.23],
    fade10_2:  [ .99, -.018,  .004, .54,.29],
    hoof10_1:  [ .97,  .047, -.005, .43,.20],
    hoof10_2:  [ .99,  .015,  .007, .51,.26],
    hurt10:    [1.01,  .025,  .002, .58,.22]
  };
  const clamp = x => Math.max(0,Math.min(1,x));
  function ramp(t,a,b) {
    const u=clamp((t-a)/(b-a));
    return u*u*(3-2*u);
  }
  const zoom = (t,length) => (1-(1-clamp(t/250))**3)*ramp(t,length,length-250);
  const idle = () => ({ key:null, x:0, y:0, zoom:0, scale:1, flash:0, blur:0, dx:0, dy:0, alpha:1 });

  // 切點前後各 50 ms，只在速度最快時換一次圖。
  function schedule({id,k,impacts,length,hurt}) {
    const cuts=[];
    const cut=(at,key,dx=0,dy=1)=>cuts.push({at,key,dx,dy});
    if (hurt) {
      cut(50,'hurt'+id,.6,-.8);
      cut(length-50,null,-.6,.8);
      return cuts;
    }
    const first=impacts[0], last=impacts.at(-1), tail=length-last;
    if (k) {
      cut(first*.16,k+'_1',k==='petal09' ? -1 : 0,k==='petal09' ? 0 : -1);
      if (k==='drain08') cut(first*.55,k+'_2',0,-1);
    }
    impacts.forEach((hit,i)=>{
      const next=impacts[i+1], at=hit-28;
      if (!k) {
        cut(at,'atk'+id,id==='10' ? -.8 : .6,id==='10' ? .6 : .8);
        if (next) cut(hit+(next-hit)*.45,null,0,-1);
      } else if (k==='petal09') {
        cut(at,k+'_'+[2,4,5][i],[1,-1,0][i],i===2 ? 1 : 0);
      } else if (k==='hoof10') {
        cut(at,k+'_2');
        if (next) cut(hit+(next-hit)*.52,k+'_1',0,-1);
      } else if (!i) {
        if (k==='drain08') cut(hit-60,k+'_3');
        else if (k==='fade10') cut(at,k+'_2',-.8,.6);
        else cut(at,k+'_2',0,k==='crag08' ? 1 : -1);
      }
    });
    if (k==='petal09') cut(last+tail*.38,k+'_3');
    cut(last+tail*.76,null,0,-1);
    return cuts;
  }
  function pose(k,t,opt) {
    const p=idle(), {length,impacts,hurt}=opt;
    if (opt.soft || t<=0 || t>=length) return p;
    const cuts=opt.cuts || schedule({...opt,k});
    if (!hurt) {
      const first=impacts[0], last=impacts.at(-1), wind=clamp(t/first);
      p.zoom=ramp(t,0,Math.min(340,length*.25))*ramp(t,length,length-250);
      const tight=wind*wind*ramp(t,first-55,first-202);
      const shake=k==='bloom09' ? .005 : .0025;
      p.scale+=p.zoom*(.045*wind+.025*clamp((t-first)/(length-first)));
      p.scale-=tight*(k==='bloom09' ? .18 : .055);
      p.x+=Math.sin(t*.081)*tight*shake;
      p.y+=Math.sin(t*.093)*tight*shake*.72;
      if (k==='crag08') p.y-=.047*ramp(t,first*.16,first*.91)*ramp(t,first+85,first-85);
      if (k==='drain08') p.y+=.033*ramp(t,first*.39,first*.55)*ramp(t,first,first*.65);
      if (k==='petal09') p.x+=.06*ramp(t,0,first*.85)*ramp(t,first,first*.85);
      for (let i=0;i<impacts.length;i++) {
        const hit=impacts[i], dt=t-hit, span=hit-(impacts[i-1] || 0);
        const release=Math.min(355,(impacts[i+1] || length)-hit-95);
        const punch=ramp(dt,-104,50)*ramp(dt,release,k==='drain08' ? 148 : 74);
        if (!k || (k==='hoof10' && i)) {
          const back=ramp(dt,-span*.77,-span*.34)*ramp(dt,-58,-span*.34);
          p.scale-=.115*back;
          p.y-=.033*back;
        }
        p.flash+=ramp(dt,-36,0)*ramp(dt,193,0);
        p.scale+=punch*(k==='petal09' && hit===last ? .34 : .27);
        p.y+=punch*(k==='hoof10' ? -.055 : .04);
        if (k==='petal09' && i<2) p.x+=punch*(i ? -.05 : .05);
      }
    }
    for (const cut of cuts) {
      const d=t-cut.at;
      if (d>=0) p.key=cut.key;
      if (Math.abs(d)>=50) continue;
      const u=(d+50)/100;
      p.dx=cut.dx; p.dy=cut.dy;
      p.blur=(1-Math.abs(d)/50)**2;
      p.alpha=1-.46*p.blur;
      const slide=.031*(ramp(u,.17,.69)-ramp(u,.69,1));
      p.x+=slide*p.dx; p.y+=slide*p.dy;
    }
    return p;
  }
  function camera(p,stage,k) {
    const {left,top,width:w,h,vw}=stage;
    const narrow=vw<h, brush=k==='fade10' && narrow;
    const target=Math.min(h*.915,vw*(brush ? 1.27 : 1.43));
    const width=(w+(target-w)*p.zoom)*p.scale;
    const pan=!narrow && (k==='coat10' || k==='hoof10') ? .167 : .105;
    const cx=left+w/2+width*(p.x+(brush ? .119*p.zoom : 0));
    return {width,cx,cy:top+w/2+h*pan*p.zoom+p.y*width};
  }
  const api={align,schedule,pose,idle,zoom,camera};
  if (typeof module!=='undefined') module.exports=api;
  else window.FoeAct=api;
})();
