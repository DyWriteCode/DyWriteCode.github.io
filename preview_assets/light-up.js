/* 点灯：一束光从远处飞来，逐渐靠近屏幕并放大发亮，再转身远离、升上夜空，落成一颗星
   用法：
     LightUp.play({ grand:false, onLanded:fn, onDone:fn })
     LightUp.stop()
   依赖：无。自建全屏 canvas（pointer-events:none），播完自动移除，不会影响页面交互。 */
(function(){
  'use strict';
  if(window.LightUp) return;

  var TAU = Math.PI*2;
  /* 时间轴（秒）：点燃 → 靠近放大 → 转身升空 → 落星（停留闪烁） → 收尾 */
  var T = { ignite:0.28, near:1.62, land:3.05, end:6.3 };

  var canvas=null, ctx=null, W=0, H=0, DPR=1;
  var running=false, raf=0, t0=0, lastT=0, st=null;
  var sparks=[], orbits=[], rings=[], trail=[];
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var COL = {
    gold : ['#fff6dc','#ffd98f','#ffb066','#ffe8c0','#fff4d4'],
    grand: ['#fff6dc','#ffd98f','#ffb066','#ffe8c0','#ffd2e0','#cfe2ff','#ffc985','#f7c8a0']
  };

  function smooth(t){ return t*t*(3-2*t); }

  function ensure(){
    if(canvas) return;
    canvas=document.createElement('canvas');
    canvas.id='lightUpCanvas';
    canvas.setAttribute('aria-hidden','true');
    canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:5;pointer-events:none;';
    document.body.appendChild(canvas);
    ctx=canvas.getContext('2d');
    window.addEventListener('resize',resize);
  }

  function resize(){
    if(!canvas) return;
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=window.innerWidth; H=window.innerHeight;
    canvas.width=Math.round(W*DPR); canvas.height=Math.round(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }

  function makeOrbits(grand){
    var arr=[], n=grand?26:15;
    for(var i=0;i<n;i++){
      arr.push({
        ang:Math.random()*TAU,
        rad:1.16+Math.random()*0.96,
        spd:(0.5+Math.random()*1.15)*(Math.random()<0.5?-1:1),
        sz:0.8+Math.random()*1.7,
        hue:Math.random()
      });
    }
    return arr;
  }

  function emitSparks(x,y,r,vx,vy,count,spread,grand){
    if(sparks.length>320) return;
    var pal=grand?COL.grand:COL.gold;
    for(var i=0;i<count;i++){
      var a=Math.random()*TAU, d=Math.random()*spread;
      sparks.push({
        x:x+Math.cos(a)*r,
        y:y+Math.sin(a)*r,
        vx:vx+Math.cos(a)*d,
        vy:vy+Math.sin(a)*d,
        life:0, max:0.5+Math.random()*0.9,
        sz:0.9+Math.random()*1.9,
        col:pal[Math.floor(Math.random()*pal.length)],
        seed:Math.random()*6.283
      });
    }
  }

  /* 光球本体：外层光晕 + 旋转射线 + 球体渐变 + 炽白核心（特别礼物多一圈玫瑰金/冰蓝光环） */
  function drawOrb(x,y,r,b,grand,t){
    if(r<=0) return;
    var halo=ctx.createRadialGradient(x,y,0,x,y,Math.max(2,r*3.3));
    halo.addColorStop(0,'rgba(255,244,214,'+(0.42*b).toFixed(3)+')');
    halo.addColorStop(0.34,'rgba(255,206,140,'+(0.24*b).toFixed(3)+')');
    halo.addColorStop(1,'rgba(255,170,90,0)');
    ctx.fillStyle=halo;
    ctx.beginPath(); ctx.arc(x,y,r*3.3,0,TAU); ctx.fill();

    /* 旋转的星芒射线 */
    if(b>0.35){
      var n=grand?20:12;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(t*0.55);
      for(var i=0;i<n;i++){
        var ang=(i/n)*TAU;
        var len=r*(1.55+1.0*Math.abs(Math.sin(i*2.1+t*1.4)));
        var lg=ctx.createLinearGradient(0,0,Math.cos(ang)*len,Math.sin(ang)*len);
        lg.addColorStop(0,'rgba(255,242,208,'+(0.3*b).toFixed(3)+')');
        lg.addColorStop(1,'rgba(255,200,140,0)');
        ctx.strokeStyle=lg;
        ctx.lineWidth=Math.max(1,r*0.034);
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.lineTo(Math.cos(ang)*len,Math.sin(ang)*len);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 光球 */
    var g1=ctx.createRadialGradient(x-r*0.14,y-r*0.14,r*0.04,x,y,r);
    g1.addColorStop(0,'rgba(255,250,236,'+(0.94*b).toFixed(3)+')');
    g1.addColorStop(0.26,'rgba(255,232,184,'+(0.86*b).toFixed(3)+')');
    g1.addColorStop(0.56,'rgba(255,198,128,'+(0.62*b).toFixed(3)+')');
    g1.addColorStop(0.84,'rgba(255,156,90,'+(0.24*b).toFixed(3)+')');
    g1.addColorStop(1,'rgba(255,146,78,0)');
    ctx.fillStyle=g1;
    ctx.beginPath(); ctx.arc(x,y,r,0,TAU); ctx.fill();

    /* 炽白核心 */
    var c=ctx.createRadialGradient(x,y,0,x,y,r*0.42);
    c.addColorStop(0,'rgba(255,255,248,'+(0.9*b).toFixed(3)+')');
    c.addColorStop(0.5,'rgba(255,244,214,'+(0.55*b).toFixed(3)+')');
    c.addColorStop(1,'rgba(255,236,190,0)');
    ctx.fillStyle=c;
    ctx.beginPath(); ctx.arc(x,y,r*0.46,0,TAU); ctx.fill();

    /* 特别礼物：球体外侧多一圈缓缓转动的玫瑰金与冰蓝光环 */
    if(grand && r>26){
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(-t*0.9);
      for(var k=0;k<2;k++){
        ctx.beginPath();
        ctx.strokeStyle = k===0
          ? 'rgba(255,206,224,'+(0.5*b).toFixed(3)+')'
          : 'rgba(206,226,255,'+(0.36*b).toFixed(3)+')';
        ctx.lineWidth=Math.max(1.2,r*0.018);
        ctx.setLineDash(k===0?[r*0.62,r*0.16]:[r*0.3,r*0.42]);
        ctx.lineDashOffset = k===0 ? -t*r*0.9 : t*r*0.6;
        ctx.beginPath();
        ctx.arc(0,0,r*(0.86+k*0.12),0,k===0?TAU*0.86:TAU*0.7);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  /* 落进天空的那颗星：十字星芒 + 柔光，缓慢闪烁后淡出 */
  function drawStar(x,y,t,age,grand){
    var fade = age<0.35 ? age/0.35 : (age>2.3 ? Math.max(0,1-(age-2.3)/1.0) : 1);
    if(fade<=0) return;
    var tw=0.72+0.28*Math.sin(t*5.4);
    var a=fade*tw;
    var R=grand?104:80;

    var glow=ctx.createRadialGradient(x,y,0,x,y,R);
    glow.addColorStop(0,'rgba(255,250,235,'+(0.85*a).toFixed(3)+')');
    glow.addColorStop(0.24,'rgba(255,224,160,'+(0.42*a).toFixed(3)+')');
    glow.addColorStop(1,'rgba(255,190,110,0)');
    ctx.fillStyle=glow;
    ctx.beginPath(); ctx.arc(x,y,R,0,TAU); ctx.fill();

    var len=R*1.2;
    ctx.strokeStyle='rgba(255,246,220,'+(0.82*a).toFixed(3)+')';
    ctx.lineWidth=1.7;
    ctx.beginPath();
    ctx.moveTo(x-len,y); ctx.lineTo(x+len,y);
    ctx.moveTo(x,y-len*0.82); ctx.lineTo(x,y+len*0.82);
    ctx.stroke();

    if(grand){
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(Math.PI/4);
      var l2=len*0.56;
      ctx.strokeStyle='rgba(255,224,206,'+(0.6*a).toFixed(3)+')';
      ctx.lineWidth=1.3;
      ctx.beginPath();
      ctx.moveTo(-l2,0); ctx.lineTo(l2,0);
      ctx.moveTo(0,-l2); ctx.lineTo(0,l2);
      ctx.stroke();
      ctx.restore();
    }

    var cg=ctx.createRadialGradient(x,y,0,x,y,11);
    cg.addColorStop(0,'rgba(255,255,255,'+a.toFixed(3)+')');
    cg.addColorStop(1,'rgba(255,240,200,0)');
    ctx.fillStyle=cg;
    ctx.beginPath(); ctx.arc(x,y,11,0,TAU); ctx.fill();
  }

  function frame(now){
    if(!running || !st) return;
    var t=(now-t0)/1000;
    var dt=Math.min(0.06,Math.max(0.001,(now-lastT)/1000)); lastT=now;
    var k=Math.min(2.6,dt*60);
    var g=st.grand;

    var Rmax=Math.min(W*0.44,H*0.40,330)*(g?1.07:1);
    var tcx=W*0.5, tcy=H*0.60, skyX=st.skyX, skyY=st.skyY;

    ctx.clearRect(0,0,W,H);
    ctx.globalCompositeOperation='lighter';

    var phase=0, x=tcx, y=tcy, r=0, bright=0, v=0;
    if(t<T.ignite){
      var u0=t/T.ignite;
      r=6+10*u0; bright=0.25+0.5*u0; phase=0;
    }else if(t<T.near){
      var u1=(t-T.ignite)/(T.near-T.ignite);
      var e=smooth(u1);
      r=10+(Rmax-10)*e;
      bright=0.76+0.24*e;
      y=tcy-H*0.06*e;
      phase=1;
    }else if(t<T.land){
      v=(t-T.near)/(T.land-T.near);
      var e2=1-Math.pow(1-v,2.2);
      r=Math.max(3.2,Rmax*Math.pow(1-e2,1.85)+3);
      x=tcx+(skyX-tcx)*e2;
      y=(tcy-H*0.06)+(skyY-(tcy-H*0.06))*e2;
      bright=0.95-0.15*v;
      phase=2;
      trail.push({x:x,y:y,r:r});
      if(trail.length>36) trail.shift();
    }else{
      phase=3;
    }

    /* 靠近途中：一圈圈荡开的光波 */
    while(t>st.nextRing && phase<3){
      rings.push({born:t,x:x,y:y,r:Math.max(r,10),dur:0.95,w:2});
      st.nextRing += g?0.22:0.30;
    }

    /* 1) 环境泛光：越靠近屏幕，画面被照得越亮 */
    if(phase>0 && phase<3){
      var near=Math.min(1,r/Rmax);
      var va=(phase===1?0.30:0.30*Math.max(0,1-v*0.75))*Math.pow(near,1.5)*bright;
      if(va>0.004){
        var vg=ctx.createRadialGradient(x,y,0,x,y,Math.max(W,H)*0.8);
        vg.addColorStop(0,'rgba(255,228,182,'+va.toFixed(3)+')');
        vg.addColorStop(0.45,'rgba(255,196,130,'+(va*0.45).toFixed(3)+')');
        vg.addColorStop(1,'rgba(255,170,100,0)');
        ctx.fillStyle=vg;
        ctx.fillRect(0,0,W,H);
      }
    }

    /* 2) 光波圆环 */
    for(var ri=rings.length-1;ri>=0;ri--){
      var rg=rings[ri];
      var p=(t-rg.born)/rg.dur;
      if(p>=1){ rings.splice(ri,1); continue; }
      var rad=rg.r*(1+p*(rg.dur>1?3.2:1.6));
      ctx.globalAlpha=(1-p)*0.5;
      ctx.strokeStyle='rgba(255,228,180,1)';
      ctx.lineWidth=Math.max(0.8,(rg.w||2)*(1-p));
      ctx.beginPath(); ctx.arc(rg.x,rg.y,rad,0,TAU); ctx.stroke();
    }
    ctx.globalAlpha=1;

    /* 3) 升空拖尾：一条渐渐变暗的光之尾迹 */
    if(trail.length>1){
      var tf = phase===3 ? Math.max(0,1-(t-T.land)/0.7) : 1;
      var L=trail.length;
      for(var ti=1;ti<L;ti++){
        var a0=trail[ti-1], a1=trail[ti];
        var ratio=ti/L;
        var ta=Math.pow(ratio,1.9)*0.4*tf;
        if(ta<=0.004) continue;
        /* 沿轨迹插值铺开，尾迹由细到粗、由淡到亮，像一束柔和上升的光柱 */
        for(var sub=0;sub<3;sub++){
          var f=sub/3;
          var tx=a0.x+(a1.x-a0.x)*f;
          var ty=a0.y+(a1.y-a0.y)*f;
          var rr=Math.max(1,(a0.r+(a1.r-a0.r)*f)*(0.15+0.32*ratio));
          ctx.globalAlpha=ta;
          ctx.fillStyle='#ffbe72';
          ctx.beginPath(); ctx.arc(tx,ty,rr,0,TAU); ctx.fill();
          ctx.globalAlpha=ta*0.75;
          ctx.fillStyle='#fff3d2';
          ctx.beginPath(); ctx.arc(tx,ty,rr*0.42,0,TAU); ctx.fill();
        }
      }
      ctx.globalAlpha=1;
    }

    /* 4) 环绕光球飞舞的光点 */
    if(phase<3){
      for(var oi=0;oi<orbits.length;oi++){
        var ob=orbits[oi];
        ob.ang += ob.spd*dt*(phase===1?1.15:0.45);
        var orbR=r*ob.rad*(phase===2?(1+v*0.75):1);
        var ox=x+Math.cos(ob.ang)*orbR;
        var oy=y+Math.sin(ob.ang)*orbR*0.86;
        var al=(phase===0?0.55:1)*(phase===2?Math.max(0,1-v*1.2):1)*(0.42+0.36*Math.sin(t*3.1+ob.hue*6.283));
        if(al<=0.02) continue;
        ctx.globalAlpha=Math.max(0,Math.min(1,al));
        ctx.fillStyle=(g && ob.hue>0.78)?(ob.hue>0.89?'#cfe2ff':'#ffd2e0'):'#ffe6b0';
        ctx.beginPath();
        ctx.arc(ox,oy,ob.sz*(0.65+0.55*Math.min(1,r/(Rmax*0.65))),0,TAU);
        ctx.fill();
      }
      ctx.globalAlpha=1;
    }

    /* 5) 光球本体 */
    if(phase<3) drawOrb(x,y,r,bright,g,t);

    /* 6) 溅出的细碎星火 */
    if(phase===1){
      if(Math.random()<0.75) emitSparks(x,y,r*0.98,(Math.random()-0.5)*0.6,-0.25-Math.random()*0.75,1,0.9,g);
    }else if(phase===2){
      for(var ei=0;ei<(g?4:3);ei++){
        emitSparks(x,y,r*0.6,(Math.random()-0.5)*1.1,-0.15+Math.random()*0.85,1,0.85,g);
      }
    }
    for(var si=sparks.length-1;si>=0;si--){
      var s=sparks[si];
      s.life+=dt;
      if(s.life>=s.max){ sparks.splice(si,1); continue; }
      s.x+=s.vx*k; s.y+=s.vy*k;
      s.vx*=Math.pow(0.945,k);
      s.vy=s.vy*Math.pow(0.945,k)+0.012*k;
      var sa=1-s.life/s.max;
      ctx.globalAlpha=Math.max(0,sa*(0.55+0.45*Math.sin(s.life*14+s.seed)));
      ctx.fillStyle=s.col;
      ctx.beginPath(); ctx.arc(s.x,s.y,s.sz*(0.45+0.55*sa),0,TAU); ctx.fill();
    }
    ctx.globalAlpha=1;

    /* 7) 抵达天空：炸开一圈星点，落成一颗星 */
    if(t>=T.land){
      if(!st.landed){
        st.landed=true;
        trail.length=0;
        rings.push({born:t,x:skyX,y:skyY,r:16,dur:1.15,w:1.8});
        emitSparks(skyX,skyY,4,0,0,g?48:30,1.7,g);
        if(st.onLanded){ try{ st.onLanded(); }catch(err){} }
      }
      drawStar(skyX,skyY,t,t-T.land,g);
    }

    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';

    if(t>=T.end){
      var done=st.onDone;
      stop(true); st=null;
      if(done){ try{ done(); }catch(err){} }
      return;
    }
    raf=requestAnimationFrame(frame);
  }

  function stop(keepState){
    running=false;
    if(raf){ cancelAnimationFrame(raf); raf=0; }
    if(canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas=null; ctx=null;
    sparks=[]; rings=[]; trail=[];
    if(!keepState){ orbits=[]; st=null; }
  }

  function play(opts){
    opts=opts||{};
    stop(true); st=null; orbits=[];
    if(reduce){
      running=false;
      if(opts.onLanded){ try{ opts.onLanded(); }catch(err){} }
      if(opts.onDone){ try{ opts.onDone(); }catch(err){} }
      return;
    }
    ensure();
    resize();
    st={
      grand:!!opts.grand,
      onLanded:opts.onLanded||null,
      onDone:opts.onDone||null,
      landed:false,
      skyX:W*0.5,
      skyY:Math.max(76,H*0.16),
      nextRing:0.34
    };
    orbits=makeOrbits(st.grand);
    sparks=[]; rings=[]; trail=[];
    running=true;
    t0=performance.now(); lastT=t0;
    raf=requestAnimationFrame(frame);
  }

  window.LightUp={
    play:play,
    stop:function(){ stop(false); },
    isPlaying:function(){ return running; }
  };
})();
