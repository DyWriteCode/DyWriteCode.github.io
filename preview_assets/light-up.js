/* 点灯：先荡开柔光波纹、整屏轻轻闪亮一下（延续旧版“点亮第一束光”的样式），
   随后一束光从远处靠近屏幕并放大，再转身远离、升上夜空，落成一颗星。
   用法：
     LightUp.play({ grand:false, onLanded:fn, onDone:fn })
     LightUp.stop()
   依赖：无。自建全屏 canvas（pointer-events:none），播完自动移除，不会影响页面交互。 */
(function(){
  'use strict';
  if(window.LightUp) return;

  var TAU = Math.PI*2;
  /* 时间轴（秒）：点燃 → 靠近放大 → 转身升空 → 落星（停留闪烁） → 收尾 */
  var T = { ignite:0.34, near:1.80, land:3.40, end:5.60 };

  var canvas=null, ctx=null, W=0, H=0, DPR=1;
  var running=false, raf=0, t0=0, lastT=0, st=null;
  var sparks=[], orbits=[], rings=[], trail=[], waves=[];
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

  /* 旧版“点亮第一束光”的柔光波纹：细细一圈金色光边，带着外发光向整屏荡开 */
  function drawWave(w,t,cx,cy){
    var p=(t-w.born)/w.dur;
    if(p<0||p>=1) return;
    var e=1-Math.pow(1-p,3);
    var rad=w.r0+(w.r1-w.r0)*e;
    var a=Math.pow(1-p,1.45)*0.58;
    ctx.save();
    ctx.shadowBlur=28*(1-p)+6;
    ctx.shadowColor='rgba(255,206,140,'+(0.6*(1-p)).toFixed(3)+')';
    ctx.strokeStyle='rgba(255,232,190,'+a.toFixed(3)+')';
    ctx.lineWidth=Math.max(0.7,2.2*(1-p)+0.4);
    ctx.beginPath(); ctx.arc(cx,cy,rad,0,TAU); ctx.stroke();
    /* 贴着外圈的一层柔和内光 */
    ctx.shadowBlur=0;
    ctx.strokeStyle='rgba(255,244,214,'+(a*0.32).toFixed(3)+')';
    ctx.lineWidth=Math.max(0.6,7*(1-p));
    ctx.beginPath(); ctx.arc(cx,cy,rad*0.985,0,TAU); ctx.stroke();
    ctx.restore();
  }

  /* 光球本体：柔光核 + 十字星芒 + 旋转细射线（特别礼物多玫瑰金/冰蓝虚线光环） */
  function drawOrb(x,y,r,b,grand,t){
    if(r<=0) return;

    /* 外层大光晕 */
    var halo=ctx.createRadialGradient(x,y,0,x,y,r*3.6);
    halo.addColorStop(0,'rgba(255,246,222,'+(0.30*b).toFixed(3)+')');
    halo.addColorStop(0.32,'rgba(255,208,146,'+(0.16*b).toFixed(3)+')');
    halo.addColorStop(0.66,'rgba(255,186,116,'+(0.06*b).toFixed(3)+')');
    halo.addColorStop(1,'rgba(255,170,100,0)');
    ctx.fillStyle=halo;
    ctx.beginPath(); ctx.arc(x,y,r*3.6,0,TAU); ctx.fill();

    /* 内层柔光 */
    var glow=ctx.createRadialGradient(x,y,0,x,y,r*1.45);
    glow.addColorStop(0,'rgba(255,242,214,'+(0.40*b).toFixed(3)+')');
    glow.addColorStop(0.42,'rgba(255,216,158,'+(0.20*b).toFixed(3)+')');
    glow.addColorStop(1,'rgba(255,196,128,0)');
    ctx.fillStyle=glow;
    ctx.beginPath(); ctx.arc(x,y,r*1.45,0,TAU); ctx.fill();

    /* 十字星芒：水平/垂直长芒 + 斜向短芒，像镜头里的一枚光斑 */
    var pulse=0.86+0.14*Math.sin(t*2.4);
    ctx.save();
    ctx.translate(x,y);
    for(var m=0;m<4;m++){
      ctx.save(); ctx.rotate(m*Math.PI/2);
      var len=r*2.55*pulse;
      var lg=ctx.createLinearGradient(0,0,len,0);
      lg.addColorStop(0,'rgba(255,250,236,'+(0.58*b).toFixed(3)+')');
      lg.addColorStop(0.35,'rgba(255,232,186,'+(0.22*b).toFixed(3)+')');
      lg.addColorStop(1,'rgba(255,210,150,0)');
      ctx.fillStyle=lg;
      ctx.beginPath();
      ctx.moveTo(0,-r*0.048); ctx.lineTo(len,0); ctx.lineTo(0,r*0.048); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    for(var m2=0;m2<4;m2++){
      ctx.save(); ctx.rotate(Math.PI/4+m2*Math.PI/2);
      var len2=r*1.12*pulse;
      var lg2=ctx.createLinearGradient(0,0,len2,0);
      lg2.addColorStop(0,'rgba(255,246,222,'+(0.30*b).toFixed(3)+')');
      lg2.addColorStop(1,'rgba(255,214,156,0)');
      ctx.fillStyle=lg2;
      ctx.beginPath();
      ctx.moveTo(0,-r*0.036); ctx.lineTo(len2,0); ctx.lineTo(0,r*0.036); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    /* 缓慢旋转的细射线 */
    if(b>0.35){
      var n=grand?18:10;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(t*0.5);
      for(var i=0;i<n;i++){
        var ang=(i/n)*TAU;
        var len3=r*(1.35+0.75*Math.abs(Math.sin(i*2.1+t*1.3)));
        var lg3=ctx.createLinearGradient(0,0,Math.cos(ang)*len3,Math.sin(ang)*len3);
        lg3.addColorStop(0,'rgba(255,238,204,'+(0.15*b).toFixed(3)+')');
        lg3.addColorStop(1,'rgba(255,206,146,0)');
        ctx.strokeStyle=lg3;
        ctx.lineWidth=Math.max(0.8,r*0.016);
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.lineTo(Math.cos(ang)*len3,Math.sin(ang)*len3);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 炽白核心：小而柔，不糊成一大片白 */
    var c=ctx.createRadialGradient(x,y,0,x,y,r*0.52);
    c.addColorStop(0,'rgba(255,255,250,'+(0.88*b).toFixed(3)+')');
    c.addColorStop(0.3,'rgba(255,246,220,'+(0.52*b).toFixed(3)+')');
    c.addColorStop(1,'rgba(255,228,180,0)');
    ctx.fillStyle=c;
    ctx.beginPath(); ctx.arc(x,y,r*0.52,0,TAU); ctx.fill();

    /* 特别礼物：球体外侧多一圈缓缓转动的玫瑰金与冰蓝光环 */
    if(grand && r>16){
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(-t*0.9);
      for(var k=0;k<2;k++){
        ctx.strokeStyle = k===0
          ? 'rgba(255,206,224,'+(0.42*b).toFixed(3)+')'
          : 'rgba(206,226,255,'+(0.30*b).toFixed(3)+')';
        ctx.lineWidth=Math.max(1,r*0.014);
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
    var fade = age<0.32 ? age/0.32 : (age>1.62 ? Math.max(0,1-(age-1.62)/0.62) : 1);
    if(fade<=0) return;
    var tw=0.74+0.26*Math.sin(t*5.2);
    var a=fade*tw;
    var R=grand?92:70;

    var glow=ctx.createRadialGradient(x,y,0,x,y,R);
    glow.addColorStop(0,'rgba(255,250,235,'+(0.72*a).toFixed(3)+')');
    glow.addColorStop(0.26,'rgba(255,224,160,'+(0.34*a).toFixed(3)+')');
    glow.addColorStop(1,'rgba(255,190,110,0)');
    ctx.fillStyle=glow;
    ctx.beginPath(); ctx.arc(x,y,R,0,TAU); ctx.fill();

    /* 十字长芒用渐变，尖端自然消失 */
    var len=R*1.5;
    for(var m=0;m<2;m++){
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(m*Math.PI/2);
      for(var dir=-1;dir<=1;dir+=2){
        var lg=ctx.createLinearGradient(0,0,len*dir,0);
        lg.addColorStop(0,'rgba(255,248,226,'+(0.82*a).toFixed(3)+')');
        lg.addColorStop(1,'rgba(255,236,196,0)');
        ctx.fillStyle=lg;
        ctx.beginPath();
        ctx.moveTo(0,-2.1); ctx.lineTo(len*dir,0); ctx.lineTo(0,2.1); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    if(grand){
      for(var m2=0;m2<4;m2++){
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(Math.PI/4+m2*Math.PI/2);
        var l2=len*0.55;
        var lg2=ctx.createLinearGradient(0,0,l2,0);
        lg2.addColorStop(0,'rgba(255,232,214,'+(0.5*a).toFixed(3)+')');
        lg2.addColorStop(1,'rgba(255,214,180,0)');
        ctx.fillStyle=lg2;
        ctx.beginPath();
        ctx.moveTo(0,-1.5); ctx.lineTo(l2,0); ctx.lineTo(0,1.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    var cg=ctx.createRadialGradient(x,y,0,x,y,12);
    cg.addColorStop(0,'rgba(255,255,255,'+a.toFixed(3)+')');
    cg.addColorStop(1,'rgba(255,240,200,0)');
    ctx.fillStyle=cg;
    ctx.beginPath(); ctx.arc(x,y,12,0,TAU); ctx.fill();
  }

  function frame(now){
    if(!running || !st) return;
    var t=(now-t0)/1000;
    var dt=Math.min(0.06,Math.max(0.001,(now-lastT)/1000)); lastT=now;
    var k=Math.min(2.6,dt*60);
    var g=st.grand;

    var Rmax=Math.min(W*0.32,H*0.24,250)*(g?1.08:1);
    var tcx=W*0.5, tcy=H*0.58, skyX=st.skyX, skyY=st.skyY;

    ctx.clearRect(0,0,W,H);
    ctx.globalCompositeOperation='lighter';

    var phase=0, x=tcx, y=tcy, r=0, bright=0, v=0;
    if(t<T.ignite){
      var u0=t/T.ignite;
      r=5+10*u0; bright=0.3+0.4*u0; phase=0;
    }else if(t<T.near){
      var u1=(t-T.ignite)/(T.near-T.ignite);
      var e=smooth(u1);
      r=15+(Rmax-15)*e;
      bright=0.7+0.3*e;
      y=tcy-H*0.05*e;
      phase=1;
    }else if(t<T.land){
      v=(t-T.near)/(T.land-T.near);
      var e2=1-Math.pow(1-v,2.2);
      r=Math.max(2.8,Rmax*Math.pow(1-e2,2.0)+2.5);
      x=tcx+(skyX-tcx)*e2;
      y=(tcy-H*0.05)+(skyY-(tcy-H*0.05))*e2;
      bright=0.95-0.15*v;
      phase=2;
      trail.push({x:x,y:y,r:r});
      if(trail.length>40) trail.shift();
    }else{
      phase=3;
    }

    /* 旧版柔光波纹：点击瞬间一层层向整屏荡开 */
    for(var wi=0;wi<waves.length;wi++) drawWave(waves[wi],t,tcx,tcy);

    /* 点亮瞬间的整屏柔光闪亮 */
    if(t<1.1){
      var fa = t<0.14 ? t/0.14 : Math.pow(1-(t-0.14)/0.96,2);
      fa*=0.46;
      if(fa>0.004){
        var fg=ctx.createRadialGradient(tcx,tcy,0,tcx,tcy,Math.max(W,H)*0.74);
        fg.addColorStop(0,'rgba(255,242,210,'+fa.toFixed(3)+')');
        fg.addColorStop(0.55,'rgba(255,216,160,'+(fa*0.42).toFixed(3)+')');
        fg.addColorStop(1,'rgba(255,190,120,0)');
        ctx.fillStyle=fg;
        ctx.fillRect(0,0,W,H);
      }
    }

    /* 靠近途中：从光球处一圈圈荡开的小光波 */
    while(t>st.nextRing && phase<3){
      rings.push({born:t,x:x,y:y,r:Math.max(r*0.9,10),dur:1.0,w:1.8});
      st.nextRing += g?0.26:0.34;
    }

    /* 1) 环境泛光：越靠近屏幕，画面被照得越亮 */
    if(phase>0 && phase<3){
      var near=Math.min(1,r/Rmax);
      var va=(phase===1?0.26:0.26*Math.max(0,1-v*0.75))*Math.pow(near,1.5)*bright;
      if(va>0.004){
        var vg=ctx.createRadialGradient(x,y,0,x,y,Math.max(W,H)*0.8);
        vg.addColorStop(0,'rgba(255,228,182,'+va.toFixed(3)+')');
        vg.addColorStop(0.45,'rgba(255,196,130,'+(va*0.45).toFixed(3)+')');
        vg.addColorStop(1,'rgba(255,170,100,0)');
        ctx.fillStyle=vg;
        ctx.fillRect(0,0,W,H);
      }
    }

    /* 2) 小光波圆环 */
    for(var ri=rings.length-1;ri>=0;ri--){
      var rg=rings[ri];
      var p=(t-rg.born)/rg.dur;
      if(p>=1){ rings.splice(ri,1); continue; }
      var rad=rg.r*(1+p*(rg.dur>1?3.0:1.5));
      ctx.globalAlpha=(1-p)*0.42;
      ctx.strokeStyle='rgba(255,228,180,1)';
      ctx.lineWidth=Math.max(0.8,(rg.w||2)*(1-p));
      ctx.beginPath(); ctx.arc(rg.x,rg.y,rad,0,TAU); ctx.stroke();
    }
    ctx.globalAlpha=1;

    /* 3) 升空拖尾：一条渐渐变暗的柔和光之尾迹 */
    if(trail.length>1){
      var tf = phase===3 ? Math.max(0,1-(t-T.land)/0.6) : 1;
      var L=trail.length;
      for(var ti=1;ti<L;ti++){
        var a0=trail[ti-1], a1=trail[ti];
        var ratio=ti/L;
        var ta=Math.pow(ratio,1.8)*0.34*tf;
        if(ta<=0.004) continue;
        for(var sub=0;sub<3;sub++){
          var f=sub/3;
          var tx=a0.x+(a1.x-a0.x)*f;
          var ty=a0.y+(a1.y-a0.y)*f;
          var rr=Math.max(1,(a0.r+(a1.r-a0.r)*f)*(0.14+0.30*ratio));
          ctx.globalAlpha=ta;
          ctx.fillStyle='#ffcf8e';
          ctx.beginPath(); ctx.arc(tx,ty,rr,0,TAU); ctx.fill();
          ctx.globalAlpha=ta*0.7;
          ctx.fillStyle='#fff5dd';
          ctx.beginPath(); ctx.arc(tx,ty,rr*0.4,0,TAU); ctx.fill();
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
      if(Math.random()<0.75) emitSparks(x,y,r*0.9,(Math.random()-0.5)*0.6,-0.25-Math.random()*0.75,1,0.9,g);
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
        rings.push({born:t,x:skyX,y:skyY,r:14,dur:1.25,w:1.6});
        rings.push({born:t+0.12,x:skyX,y:skyY,r:10,dur:1.1,w:1.2});
        emitSparks(skyX,skyY,4,0,0,g?46:28,1.6,g);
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
    sparks=[]; rings=[]; trail=[]; waves=[];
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
      skyY:Math.max(72,H*0.14),
      nextRing:0.34
    };
    /* 旧版光波：点亮瞬间从中心一层层荡向整屏 */
    waves=[];
    var waveN=st.grand?6:4;
    var r1=Math.max(W,H)*0.95;
    for(var i=0;i<waveN;i++){
      waves.push({born:0.02+i*0.26, dur:1.55+i*0.06, r0:22, r1:r1});
    }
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
