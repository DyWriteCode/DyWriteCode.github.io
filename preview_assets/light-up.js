/* 点灯动画（全屏 canvas，sprite 预渲染，手机上也很流畅）
   两种用法：
     LightUp.play({ mode:'light', grand:false, onLanded:fn, onDone:fn })  首屏“点亮第一束光”：柔光波纹 + 闪亮 + 光球靠近放大 → 升空 → 落星
     LightUp.play({ mode:'wish',  grand:true,  onLanded:fn, onDone:fn })  许愿“放一盏心愿灯”：光球靠近放大 → 逐渐远离升上天空 → 落星
   LightUp.stop()
   依赖：无。自建全屏 canvas（pointer-events:none），播完自动移除，不会影响页面交互。 */
(function(){
  'use strict';
  if(window.LightUp) return;

  var TAU = Math.PI*2;
  var TIMES = {
    light:{ ignite:0.30, near:1.70, land:3.25, end:5.40 },
    wish :{ ignite:0.24, near:1.42, land:2.85, end:4.50 }
  };

  var canvas=null, ctx=null, W=0, H=0, DPR=1;
  var running=false, raf=0, t0=0, lastT=0, st=null;
  var sparks=[], orbits=[], rings=[], trail=[], waves=[];
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var SPR=null;

  function smooth(t){ return t*t*(3-2*t); }

  /* ---------- 预渲染 sprite：所有渐变只创建一次，每帧只做 drawImage ---------- */
  function buildSprites(){
    if(SPR) return SPR;
    function mk(size){ var c=document.createElement('canvas'); c.width=c.height=size; return c; }

    /* 光球：核心 + 柔光晕 */
    var orb=mk(256), oc=orb.getContext('2d');
    var g=oc.createRadialGradient(128,128,0,128,128,128);
    g.addColorStop(0,'rgba(255,255,250,0.95)');
    g.addColorStop(0.08,'rgba(255,250,232,0.86)');
    g.addColorStop(0.16,'rgba(255,236,196,0.54)');
    g.addColorStop(0.28,'rgba(255,214,158,0.24)');
    g.addColorStop(0.46,'rgba(255,196,136,0.09)');
    g.addColorStop(0.72,'rgba(255,176,112,0.028)');
    g.addColorStop(1,'rgba(255,160,96,0)');
    oc.fillStyle=g; oc.fillRect(0,0,256,256);

    /* 星火小光点 */
    var sp=mk(64), sc=sp.getContext('2d');
    var g2=sc.createRadialGradient(32,32,0,32,32,32);
    g2.addColorStop(0,'rgba(255,252,240,1)');
    g2.addColorStop(0.25,'rgba(255,236,196,0.65)');
    g2.addColorStop(0.6,'rgba(255,210,150,0.18)');
    g2.addColorStop(1,'rgba(255,190,120,0)');
    sc.fillStyle=g2; sc.fillRect(0,0,64,64);

    /* 十字星芒（落星 / 光球光芒） */
    var star=mk(256), stc=star.getContext('2d');
    var cg=stc.createRadialGradient(128,128,0,128,128,74);
    cg.addColorStop(0,'rgba(255,250,236,0.9)');
    cg.addColorStop(0.4,'rgba(255,226,176,0.32)');
    cg.addColorStop(1,'rgba(255,200,140,0)');
    stc.fillStyle=cg; stc.fillRect(0,0,256,256);
    for(var m=0;m<2;m++){
      stc.save(); stc.translate(128,128); stc.rotate(m*Math.PI/2);
      for(var d=-1;d<=1;d+=2){
        var lg=stc.createLinearGradient(0,0,124*d,0);
        lg.addColorStop(0,'rgba(255,250,236,0.9)');
        lg.addColorStop(0.35,'rgba(255,236,200,0.32)');
        lg.addColorStop(1,'rgba(255,214,160,0)');
        stc.fillStyle=lg;
        stc.beginPath(); stc.moveTo(0,-4.6); stc.lineTo(124*d,0); stc.lineTo(0,4.6); stc.closePath(); stc.fill();
      }
      stc.restore();
    }
    for(var m2=0;m2<4;m2++){
      stc.save(); stc.translate(128,128); stc.rotate(Math.PI/4+m2*Math.PI/2);
      var lg2=stc.createLinearGradient(0,0,66,0);
      lg2.addColorStop(0,'rgba(255,244,220,0.58)');
      lg2.addColorStop(1,'rgba(255,214,160,0)');
      stc.fillStyle=lg2;
      stc.beginPath(); stc.moveTo(0,-3); stc.lineTo(66,0); stc.lineTo(0,3); stc.closePath(); stc.fill();
      stc.restore();
    }

    /* 柔光圆环：中心亮线在半径 0.444 处，两侧柔化 */
    var wave=mk(512), wc=wave.getContext('2d');
    var wg=wc.createRadialGradient(256,256,0,256,256,256);
    wg.addColorStop(0,'rgba(255,224,170,0)');
    wg.addColorStop(0.428,'rgba(255,224,170,0)');
    wg.addColorStop(0.437,'rgba(255,236,198,0.14)');
    wg.addColorStop(0.444,'rgba(255,246,222,0.92)');
    wg.addColorStop(0.451,'rgba(255,232,190,0.16)');
    wg.addColorStop(0.46,'rgba(255,224,170,0)');
    wg.addColorStop(1,'rgba(255,224,170,0)');
    wc.fillStyle=wg; wc.fillRect(0,0,512,512);

    /* 全屏柔光 / 闪白 */
    var vig=mk(256), vc=vig.getContext('2d');
    var vg=vc.createRadialGradient(128,128,0,128,128,128);
    vg.addColorStop(0,'rgba(255,242,214,1)');
    vg.addColorStop(0.45,'rgba(255,212,152,0.5)');
    vg.addColorStop(0.78,'rgba(255,190,124,0.14)');
    vg.addColorStop(1,'rgba(255,180,110,0)');
    vc.fillStyle=vg; vc.fillRect(0,0,256,256);

    /* 心愿灯：与万家灯火 .lamp 完全一致的造型（暖色灯体 + 底部小尾巴 + 柔光晕）
       256×256 贴图，灯体高 21×2.4=50.4px，中心在 (128,128) */
    var lantern=mk(256), lc=lantern.getContext('2d');
    var LS=2.4, bw=15*LS, bh=21*LS, lx0=128, ly0=128;
    /* 对应 box-shadow: 0 0 30px 12px rgba(255,170,90,.16) 与 0 0 14px 5px rgba(255,196,120,.45) */
    var LR2=bh*0.5+42*LS;
    var lg2=lc.createRadialGradient(lx0,ly0,0,lx0,ly0,LR2);
    lg2.addColorStop(0,'rgba(255,170,90,0.17)');
    lg2.addColorStop(0.5,'rgba(255,170,90,0.11)');
    lg2.addColorStop(1,'rgba(255,170,90,0)');
    lc.fillStyle=lg2; lc.fillRect(0,0,256,256);
    var LR1=bh*0.5+19*LS;
    var lg1=lc.createRadialGradient(lx0,ly0,0,lx0,ly0,LR1);
    lg1.addColorStop(0,'rgba(255,196,120,0.46)');
    lg1.addColorStop(0.55,'rgba(255,196,120,0.30)');
    lg1.addColorStop(1,'rgba(255,196,120,0)');
    lc.fillStyle=lg1; lc.fillRect(0,0,256,256);
    /* .lamp__glow：46×46 的柔光晕 */
    var LG=46*LS*0.5;
    var lgg=lc.createRadialGradient(lx0,ly0,0,lx0,ly0,LG);
    lgg.addColorStop(0,'rgba(255,206,132,0.34)');
    lgg.addColorStop(0.42,'rgba(255,186,110,0.14)');
    lgg.addColorStop(0.7,'rgba(255,186,110,0)');
    lgg.addColorStop(1,'rgba(255,186,110,0)');
    lc.fillStyle=lgg; lc.beginPath(); lc.arc(lx0,ly0,LG,0,TAU); lc.fill();
    /* 底部小尾巴 */
    lc.fillStyle='rgba(255,220,170,0.62)';
    lc.beginPath(); lc.ellipse(lx0, ly0+bh/2+2*LS, 1*LS, 2*LS, 0, 0, TAU); lc.fill();
    /* 灯体：radial-gradient(circle at 50% 34%, #fff8dc, #f8bd6d 60%, #d97c50) */
    var lbg=lc.createRadialGradient(lx0,ly0-0.16*bh,0,lx0,ly0-0.16*bh,bh*1.16);
    lbg.addColorStop(0,'#fff8dc');
    lbg.addColorStop(0.6,'#f8bd6d');
    lbg.addColorStop(1,'#d97c50');
    lc.fillStyle=lbg;
    lc.beginPath(); lc.ellipse(lx0,ly0,bw/2,bh/2,0,0,TAU); lc.fill();

    SPR={orb:orb, spark:sp, star:star, wave:wave, vig:vig, lantern:lantern};
    return SPR;
  }

  function ensure(){
    if(canvas) return;
    buildSprites();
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
    DPR=Math.min(window.devicePixelRatio||1,1.5);
    W=window.innerWidth; H=window.innerHeight;
    canvas.width=Math.round(W*DPR); canvas.height=Math.round(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }

  function makeOrbits(grand){
    var arr=[], n=grand?16:10;
    for(var i=0;i<n;i++){
      arr.push({
        ang:Math.random()*TAU,
        rad:1.14+Math.random()*0.86,
        spd:(0.5+Math.random()*1.1)*(Math.random()<0.5?-1:1),
        sz:0.8+Math.random()*1.5,
        hue:Math.random()
      });
    }
    return arr;
  }

  function emitSparks(x,y,r,vx,vy,count,spread,grand){
    if(sparks.length>140) return;
    for(var i=0;i<count;i++){
      var a=Math.random()*TAU, d=Math.random()*spread;
      sparks.push({
        x:x+Math.cos(a)*r,
        y:y+Math.sin(a)*r,
        vx:vx+Math.cos(a)*d,
        vy:vy+Math.sin(a)*d,
        life:0, max:0.5+Math.random()*0.8,
        sz:0.9+Math.random()*1.7,
        col:(grand && Math.random()<0.2) ? (Math.random()<0.5 ? '#ffd6e4' : '#cfe2ff') : '#ffe4b0',
        seed:Math.random()*6.283
      });
    }
  }

  function frame(now){
    if(!running || !st) return;
    var t=(now-t0)/1000;
    var dt=Math.min(0.06,Math.max(0.001,(now-lastT)/1000)); lastT=now;
    var k=Math.min(2.6,dt*60);
    var g=st.grand, TT=st.times, wish=st.mode==='wish';

    var Rmax=wish
      ? Math.min(W*0.30,H*0.26,170)
      : Math.min(W*0.32,H*0.24,250)*(g?1.08:1);
    var tcx=W*0.5, tcy=H*0.58, skyX=st.skyX, skyY=st.skyY;

    ctx.clearRect(0,0,W,H);
    ctx.globalCompositeOperation='lighter';

    var phase=0, x=tcx, y=tcy, r=0, bright=0, v=0, lampH=0, rot=0, swayX=0;
    if(wish){
      /* 心愿灯：全程都是“万家灯火”里那种暖色小灯——点亮 → 靠近放大 → 远离升空 → 落进夜空 */
      if(t<TT.ignite){
        var w0=t/TT.ignite;
        lampH=20+18*w0; bright=0.45+0.4*w0; phase=0;
        y=tcy-H*0.02;
      }else if(t<TT.near){
        var w1=(t-TT.ignite)/(TT.near-TT.ignite), we=smooth(w1);
        lampH=38+(Rmax-38)*we;
        bright=0.85+0.15*we; phase=1;
        y=tcy-H*0.02-H*0.04*we;
        rot=Math.sin(t*2.6)*0.05*we;
        swayX=Math.sin(t*2.2)*lampH*0.06*we;
      }else if(t<TT.land){
        v=(t-TT.near)/(TT.land-TT.near);
        var we2=1-Math.pow(1-v,2.2);
        lampH=Math.max(28,Rmax*Math.pow(1-we2,2.0)+28);
        x=tcx+(skyX-tcx)*we2;
        y=(tcy-H*0.02-H*0.04)+(skyY-(tcy-H*0.02-H*0.04))*we2;
        bright=1-0.06*v; phase=2;
        rot=Math.sin(t*3.0)*(0.05+0.06*v);
        swayX=Math.sin(t*2.4)*lampH*0.14*(0.35+v*0.65);
        trail.push({x:x,y:y,r:lampH*0.34});
        if(trail.length>28) trail.shift();
      }else{
        phase=3; lampH=24;
      }
      r=lampH*0.34;
    }else if(t<TT.ignite){
      var u0=t/TT.ignite;
      r=5+10*u0; bright=0.3+0.4*u0; phase=0;
    }else if(t<TT.near){
      var u1=(t-TT.ignite)/(TT.near-TT.ignite);
      var e=smooth(u1);
      r=15+(Rmax-15)*e;
      bright=0.72+0.28*e;
      y=tcy-H*0.05*e;
      phase=1;
    }else if(t<TT.land){
      v=(t-TT.near)/(TT.land-TT.near);
      var e2=1-Math.pow(1-v,2.2);
      r=Math.max(2.8,Rmax*Math.pow(1-e2,2.0)+2.5);
      x=tcx+(skyX-tcx)*e2;
      y=(tcy-H*0.05)+(skyY-(tcy-H*0.05))*e2;
      bright=0.95-0.15*v;
      phase=2;
      trail.push({x:x,y:y,r:r});
      if(trail.length>28) trail.shift();
    }else{
      phase=3;
    }

    /* 首屏“点亮”：旧版柔光波纹一层层向整屏荡开 */
    if(!wish){
      for(var wi=0;wi<waves.length;wi++){
        var wv=waves[wi];
        var wp=(t-wv.born)/wv.dur;
        if(wp<0||wp>=1) continue;
        var we=1-Math.pow(1-wp,3);
        var wrad=wv.r0+(wv.r1-wv.r0)*we;
        var wsize=wrad*2.2535;
        ctx.globalAlpha=Math.pow(1-wp,1.45)*0.52;
        ctx.drawImage(SPR.wave, tcx-wsize/2, tcy-wsize/2, wsize, wsize);
      }
    }

    /* 首屏“点亮”：整屏柔光闪亮一下 */
    if(!wish && t<1.05){
      var fa = t<0.14 ? t/0.14 : Math.pow(1-(t-0.14)/0.91,2);
      if(fa>0.008){
        ctx.globalAlpha=fa*0.46;
        ctx.drawImage(SPR.vig,0,0,W,H);
      }
    }

    /* 靠近途中：从光球处一圈圈荡开的小光波 */
    while(!wish && t>st.nextRing && phase<3){
      rings.push({born:t,x:x,y:y,r:Math.max(r*0.95,12),dur:wish?1.05:0.95});
      st.nextRing += wish?0.42:(g?0.26:0.34);
    }

    /* 1) 环境泛光：越靠近屏幕，画面被照得越亮 */
    if(phase>0 && phase<3){
      var near=wish?Math.min(1,lampH/Rmax):Math.min(1,r/Rmax);
      var va=(phase===1?0.24:0.24*Math.max(0,1-v*0.75))*Math.pow(near,1.5)*bright*(wish?0.62:1);
      if(va>0.006){
        ctx.globalAlpha=va;
        ctx.drawImage(SPR.vig,0,0,W,H);
      }
    }

    /* 2) 小光波圆环 */
    for(var ri=rings.length-1;ri>=0;ri--){
      var rg=rings[ri];
      var rp=(t-rg.born)/rg.dur;
      if(rp>=1){ rings.splice(ri,1); continue; }
      var rad=rg.r*(1+rp*1.5);
      ctx.globalAlpha=(1-rp)*0.36;
      var rsize=rad*2.2535;
      ctx.drawImage(SPR.wave, rg.x-rsize/2, rg.y-rsize/2, rsize, rsize);
    }

    /* 3) 升空拖尾：柔和的光尾，由淡到亮、由细到粗 */
    if(trail.length>1){
      var tf = phase===3 ? Math.max(0,1-(t-TT.land)/0.55) : 1;
      var L=trail.length;
      for(var ti=1;ti<L;ti+=2){
        var tp=trail[ti];
        var ratio=ti/L;
        var ta=Math.pow(ratio,1.7)*0.32*tf;
        if(ta<=0.008) continue;
        var ts=Math.max(3,tp.r*(0.22+0.36*ratio));
        ctx.globalAlpha=ta;
        ctx.drawImage(SPR.spark, tp.x-ts*1.5, tp.y-ts*1.5, ts*3, ts*3);
      }
    }

    /* 4) 环绕光球飞舞的光点 */
    if(phase<3){
      for(var oi=0;oi<orbits.length;oi++){
        var ob=orbits[oi];
        ob.ang += ob.spd*dt*(phase===1?1.15:0.45);
        var orbR=r*ob.rad*(phase===2?(1+v*0.7):1);
        var ox=x+Math.cos(ob.ang)*orbR;
        var oy=y+Math.sin(ob.ang)*orbR*0.86;
        var al=(phase===0?0.5:1)*(phase===2?Math.max(0,1-v*1.2):1)*(0.42+0.34*Math.sin(t*3.1+ob.hue*6.283));
        if(al<=0.03) continue;
        ctx.globalAlpha=Math.max(0,Math.min(1,al))*0.9;
        var osz=ob.sz*(1.4+1.2*Math.min(1,r/(Rmax*0.65)));
        ctx.drawImage(SPR.spark, ox-osz, oy-osz, osz*2, osz*2);
      }
    }

    /* 5) 光球本体 + 十字星芒（首屏“点亮第一束光”） */
    if(phase<3 && !wish){
      var orbSize=r*7;
      ctx.globalAlpha=Math.min(1,bright);
      ctx.drawImage(SPR.orb, x-orbSize/2, y-orbSize/2, orbSize, orbSize);
      var starSize=r*5.2*(1+0.05*Math.sin(t*2.4));
      ctx.globalAlpha=Math.min(1,bright*0.9);
      ctx.drawImage(SPR.star, x-starSize/2, y-starSize/2, starSize, starSize);
      /* 特别礼物：外侧缓缓转动的玫瑰金 / 冰蓝细环 */
      if(g && r>16){
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(-t*0.9);
        ctx.strokeStyle='rgba(255,206,224,'+(0.36*bright).toFixed(3)+')';
        ctx.lineWidth=Math.max(1,r*0.012);
        ctx.setLineDash([r*0.62,r*0.16]);
        ctx.beginPath(); ctx.arc(0,0,r*0.86,0,TAU*0.86); ctx.stroke();
        ctx.strokeStyle='rgba(206,226,255,'+(0.26*bright).toFixed(3)+')';
        ctx.setLineDash([r*0.3,r*0.42]);
        ctx.lineDashOffset=t*r*0.6;
        ctx.beginPath(); ctx.arc(0,0,r*1.0,0,TAU*0.7); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    /* 5b) 心愿灯：直接画万家灯火里的那盏灯（暖色灯体 + 小尾巴 + 柔光晕） */
    if(wish && phase<3){
      var lsize=lampH*(256/(21*2.4));
      ctx.globalCompositeOperation='source-over';
      ctx.globalAlpha=Math.min(1,bright);
      ctx.save();
      ctx.translate(x+swayX, y);
      ctx.rotate(rot);
      ctx.drawImage(SPR.lantern, -lsize/2, -lsize/2, lsize, lsize);
      ctx.restore();
      ctx.globalCompositeOperation='lighter';
    }

    /* 6) 溅出的细碎星火 */
    if(phase===1){
      if(Math.random()<0.6) emitSparks(x,y,r*0.9,(Math.random()-0.5)*0.6,-0.25-Math.random()*0.7,1,0.9,g);
    }else if(phase===2){
      for(var ei=0;ei<(g?3:2);ei++){
        emitSparks(x,y,r*0.6,(Math.random()-0.5)*1.0,-0.15+Math.random()*0.8,1,0.8,g);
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
      var ssz=s.sz*(1.1+0.9*sa);
      ctx.globalAlpha=Math.max(0,sa*(0.55+0.45*Math.sin(s.life*14+s.seed)));
      ctx.drawImage(SPR.spark, s.x-ssz, s.y-ssz, ssz*2, ssz*2);
    }

    /* 7) 抵达天空：落成一颗星 */
    if(t>=TT.land){
      if(!st.landed){
        st.landed=true;
        trail.length=0;
        document.body.classList.remove('lighting');
        if(!wish) rings.push({born:t,x:skyX,y:skyY,r:14,dur:1.2});
        emitSparks(skyX,skyY,4,0,0,wish?(g?12:8):(g?36:22),1.5,g);
        if(st.onLanded){ try{ st.onLanded(); }catch(err){} }
      }
      var age=t-TT.land;
      /* 心愿灯升空后直接悬在夜空里（不再淡入，避免闪一下），停留片刻后淡出 */
      var fade = wish ? (age>st.hold ? Math.max(0,1-(age-st.hold)/0.5) : 1)
                      : (age<0.3 ? age/0.3 : (age>st.hold ? Math.max(0,1-(age-st.hold)/0.5) : 1));
      if(fade>0){
        if(wish){
          var lsz=24*(256/(21*2.4));
          var lsw=Math.sin(t*2.4)*24*0.16;
          var lrot=Math.sin(t*2.8)*0.075;
          ctx.globalCompositeOperation='source-over';
          ctx.globalAlpha=fade;
          ctx.save();
          ctx.translate(skyX+lsw, skyY+Math.sin(t*1.7)*4);
          ctx.rotate(lrot);
          ctx.drawImage(SPR.lantern, -lsz/2, -lsz/2, lsz, lsz);
          ctx.restore();
          ctx.globalCompositeOperation='lighter';
        }else{
          var tw=0.76+0.24*Math.sin(t*5.2);
          var a=fade*tw;
          var R=g?92:70;
          ctx.globalAlpha=Math.min(1,a*0.8);
          var gs=R*3.2;
          ctx.drawImage(SPR.orb, skyX-gs/2, skyY-gs/2, gs, gs);
          var stSize=R*5.4;
          ctx.globalAlpha=Math.min(1,a);
          ctx.drawImage(SPR.star, skyX-stSize/2, skyY-stSize/2, stSize, stSize);
        }
      }
    }

    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';

    if(t>=TT.end){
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
    document.body.classList.remove('lighting');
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
    var mode = opts.mode==='wish' ? 'wish' : 'light';
    var TT = TIMES[mode];
    st={
      mode:mode,
      times:TT,
      grand:!!opts.grand,
      onLanded:opts.onLanded||null,
      onDone:opts.onDone||null,
      landed:false,
      hold: mode==='wish' ? 1.05 : 1.55,
      skyX:W*0.5,
      skyY:Math.max(76, H*(mode==='wish'?0.17:0.14)),
      nextRing:0.30
    };
    /* 首屏“点亮”才有整屏扩散的光波 */
    waves=[];
    if(mode!=='wish'){
      var waveN=st.grand?4:3;
      var r1=Math.max(W,H)*0.95;
      for(var i=0;i<waveN;i++){
        waves.push({born:0.02+i*0.28, dur:1.45+i*0.06, r0:22, r1:r1});
      }
    }
    orbits=makeOrbits(st.grand);
    sparks=[]; rings=[]; trail=[];
    document.body.classList.add('lighting');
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
