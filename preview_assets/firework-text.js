/* 烟花文字演出组件：升空 → 花火 → 粒子汇聚成字 → 星雨落幕
   用法：FireworkShow.show({ lines:['钟芯尔','新年快乐'], title:'...', caption:'...', onEnd:fn })
   依赖：无；自带全屏夜幕层，层级低于外观/返回导航按钮。 */
(function(){
  'use strict';
  if(window.FireworkShow) return;
  var overlay=null, canvas=null, ctx=null, hudTitle=null, hudCaption=null,
      btnSkip=null, btnAgain=null, btnClose=null, W=0, H=0, DPR=1;
  var running=false, raf=0, t0=0, lastT=0, hideTimer=0, events=[], sparks=[], rockets=[], letters=[], flashes=[];
  var heart=null;
  var dprCap=2, degraded=false, perfAcc=0, perfN=0;
  var reduce=false, opts=null, finished=false, grand=false;

  var PALETTES=[
    ['#ffe4a3','#f0a66e','#fff6de'],
    ['#ffd6d6','#f59e9e','#fff0e6'],
    ['#cfe0ff','#f6d79b','#ffffff'],
    ['#ffe9b8','#d5a6f2','#fff6e8'],
    ['#ffdaae','#9fd8e8','#fff9ea']
  ];
  /* 特别礼物专属：在暖金基础上加入玫瑰粉、冰蓝、淡紫、蜜橙与薄荷绿 */
  var PALETTES_GRAND=PALETTES.concat([
    ['#ffd1e0','#ff8fb1','#fff0f5'],
    ['#c9e4ff','#8fc7ff','#ffffff'],
    ['#e6ccff','#b58cf0','#fff6ff'],
    ['#ffe2a8','#ff9d6b','#fff3dd'],
    ['#c8f5e4','#7fd8c0','#f2fffb']
  ]);

  function ensure(){
    if(overlay) return;
    reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    overlay=document.createElement('div');
    overlay.id='fwShow';
    overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-label','新年烟花秀');
    overlay.innerHTML=
      '<canvas id="fwCanvas"></canvas>'+
      '<div class="fw-hud-top"><span class="fw-title"></span><button type="button" class="fw-btn fw-skip">跳过演出</button></div>'+
      '<div class="fw-hud-bottom"><div class="fw-caption"></div>'+
      '<div class="fw-controls"><button type="button" class="fw-btn fw-again">再看一场 ✦</button>'+
      '<button type="button" class="fw-btn fw-close">收下这份祝福</button></div></div>';
    var st=document.createElement('style');
    st.textContent=[
      '#fwShow{position:fixed;inset:0;width:100%;height:100vh;height:100dvh;z-index:120;overflow:hidden;pointer-events:auto;',
      '  background:radial-gradient(ellipse 90% 55% at 50% 108%,rgba(214,138,86,.26),transparent 70%),',
      '  radial-gradient(ellipse 60% 40% at 20% 18%,rgba(108,132,206,.18),transparent 72%),',
      '  linear-gradient(180deg,#050a16 0%,#0c1730 58%,#172134 100%);',
      '  opacity:0;transition:opacity .7s ease;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}',
      'html.fw-lock,html.fw-lock body{overflow:hidden !important;overscroll-behavior:none}',
      '#fwShow.on{opacity:1}',
      '#fwShow canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
      '#fwShow .fw-hud-top{position:absolute;top:calc(18px + env(safe-area-inset-top));left:0;right:0;',
      '  display:flex;align-items:center;justify-content:center;gap:14px;padding:0 92px;pointer-events:none}',
      '#fwShow .fw-title{font-family:"Songti SC","STSong","Noto Serif CJK SC",Georgia,serif;',
      '  font-size:clamp(12px,2.6vw,15px);letter-spacing:.2em;color:rgba(255,238,210,.82);text-shadow:0 2px 12px rgba(0,0,0,.6)}',
      '#fwShow .fw-btn{border:0 !important;outline:none;border-radius:999px;cursor:pointer;',
      '  padding:8px 16px;font-size:12px;letter-spacing:.08em;color:#fff2dc;',
      '  background:rgba(20,28,48,.66);backdrop-filter:blur(8px);pointer-events:auto;transition:.25s;',
      '  box-shadow:0 8px 22px rgba(0,0,0,.28);-webkit-appearance:none;appearance:none}',
      '#fwShow .fw-btn:hover{background:rgba(48,52,78,.9);color:#ffdca8}',
      '#fwShow .fw-skip{position:absolute;right:0;top:0;padding:6px 13px;font-size:11px;opacity:.78}',
      '#fwShow .fw-hud-bottom{position:absolute;left:0;right:0;bottom:calc(96px + env(safe-area-inset-bottom));',
      '  display:flex;flex-direction:column;align-items:center;gap:14px;padding:0 18px;pointer-events:none}',
      '#fwShow .fw-caption{font-family:"Songti SC","STSong","Noto Serif CJK SC",Georgia,serif;',
      '  font-size:clamp(15px,3.4vw,22px);letter-spacing:.22em;color:#ffe9c4;',
      '  text-shadow:0 0 22px rgba(255,196,120,.65),0 2px 10px rgba(0,0,0,.7);',
      '  opacity:0;transform:translateY(8px);transition:opacity 1s ease,transform 1s ease;text-align:center}',
      '#fwShow .fw-caption.show{opacity:1;transform:none}',
      '#fwShow .fw-controls{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;opacity:0;',
      '  transform:translateY(8px);transition:opacity .5s ease,transform .5s ease;pointer-events:none}',
      '#fwShow .fw-controls.show{opacity:1;transform:none;pointer-events:auto}',
      '#fwShow .fw-again,#fwShow .fw-close{display:none}',
      '#fwShow.done .fw-skip{display:none}',
      '#fwShow.done .fw-again,#fwShow.done .fw-close{display:inline-block}',
      '@media(max-width:540px){#fwShow .fw-hud-top{padding:0 92px 0 76px}#fwShow .fw-title{font-size:11px;letter-spacing:.12em}}',
      '@media(prefers-reduced-motion:reduce){#fwShow{transition:none}}'
    ].join('');
    document.head.appendChild(st);
    document.body.appendChild(overlay);
    canvas=document.getElementById('fwCanvas');
    var c2d=(canvas&&canvas.getContext)?canvas.getContext('2d'):null;
    ctx=c2d||null;
    hudTitle=overlay.querySelector('.fw-title');
    hudCaption=overlay.querySelector('.fw-caption');
    btnSkip=overlay.querySelector('.fw-skip');
    btnAgain=overlay.querySelector('.fw-again');
    btnClose=overlay.querySelector('.fw-close');
    btnSkip.addEventListener('click',function(){ close(); });
    btnClose.addEventListener('click',function(){ close(); });
    btnAgain.addEventListener('click',function(){ if(opts) show(opts); });
    window.addEventListener('resize',resize);
    window.addEventListener('orientationchange',resize);
    if(window.visualViewport){
      window.visualViewport.addEventListener('resize',resize);
      window.visualViewport.addEventListener('scroll',resize);
    }
    resize();
  }

  function resize(){
    if(!overlay) return;
    var nw=overlay.clientWidth||window.innerWidth;
    var nh=overlay.clientHeight||window.innerHeight;
    var cap=dprCap;
    if(nw<600 && cap>1.5) cap=1.5;
    var ndpr=Math.min(window.devicePixelRatio||1, Math.max(1,cap));
    if(W===nw && H===nh && DPR===ndpr &&
       canvas.width===Math.round(nw*ndpr) && canvas.height===Math.round(nh*ndpr)) return;
    W=nw; H=nh; DPR=ndpr;
    canvas.width=Math.round(W*DPR); canvas.height=Math.round(H*DPR);
    canvas.style.width=W+'px'; canvas.style.height=H+'px';
    if(!ctx) return;
    ctx.setTransform(DPR,0,0,DPR,0,0);
    if(running && letters.length) rescaleLetters();
    if(running && heart){ layoutHeart(); buildHeartCloud(); }
  }

  /* 文字采样：离屏 canvas 渲染后按网格取点，映射到屏幕中上部 */
  function sampleLetters(lines){
    var off=document.createElement('canvas');
    var octx=off.getContext('2d');
    var maxW=Math.min(W*0.9,920), maxH=H*0.42;
    var n=Math.max(1,lines.length);
    var size=Math.floor(Math.min(maxW/(Math.max.apply(null,lines.map(function(s){return s.length}))*1.02), maxH/(n*1.28), W<480?86:110));
    size=Math.max(26,size);
    var family='"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC","PingFang SC","Microsoft YaHei",serif';
    octx.font='700 '+size+'px '+family;
    var widths=lines.map(function(s){return octx.measureText(s).width;});
    var cw=Math.ceil(Math.max.apply(null,widths)+size*0.5);
    var ch=Math.ceil(size*n*1.24+size*0.2);
    off.width=cw; off.height=ch;
    octx=off.getContext('2d');
    octx.font='700 '+size+'px '+family;
    octx.textAlign='center'; octx.textBaseline='middle';
    octx.fillStyle='#fff';
    for(var i=0;i<lines.length;i++){
      octx.fillText(lines[i],cw/2,size*0.62+i*size*1.24);
    }
    var img=octx.getImageData(0,0,cw,ch).data;
    var step=W<480?4:(W<900?4:5);
    var raw=[];
    for(var y=0;y<ch;y+=step){
      for(var x=0;x<cw;x+=step){
        if(img[(y*cw+x)*4+3]>120) raw.push({x:x,y:y,row:y<ch/n?0:1});
      }
    }
    // 限制粒子数量，保证手机流畅
    var cap=W<480?(grand?1000:850):(grand?1800:1400);
    if(raw.length>cap){
      var stride=raw.length/cap, out=[];
      for(var k=0;k<cap;k++) out.push(raw[Math.floor(k*stride)]);
      raw=out;
    }
    var scale=Math.min(1,(W*0.9)/cw);
    var drawW=cw*scale, drawH=ch*scale;
    var ox=(W-drawW)/2, oy=Math.max(H*0.13,H*0.32-drawH/2);
    /* 整体沿一道上拱的弧线排布：中间高、两端低，不再是死板的水平直线 */
    var arcAmp=Math.min(82,Math.max(26,W*0.07));
    var halfW=Math.max(140,drawW/2);
    return raw.map(function(p){
      var px=ox+p.x*scale;
      var py=oy+p.y*scale;
      var dx=(px-W/2)/halfW;
      if(dx<-1.25) dx=-1.25;
      if(dx>1.25) dx=1.25;
      py += (dx*dx-0.32)*arcAmp;
      py -= dx*arcAmp*0.07;
      return {x:px, y:py, row:p.row};
    });
  }

  function rescaleLetters(){
    if(!opts||!opts.lines) return;
    var pts=sampleLetters(opts.lines);
    letters.forEach(function(p,i){
      var t=pts[i%pts.length];
      if(p.mode==='hold'||p.mode==='fall'){
        p.tx=t.x; p.ty=t.y;
        if(p.mode==='hold'){p.x=t.x;p.y=t.y;}
      } else if(p.mode==='fly'||p.mode==='wait'){
        p.tx=t.x; p.ty=t.y;
      }
    });
  }

  function flash(x,y,color,strength){
    flashes.push({x:x,y:y,r:8,max:110*(strength||1),life:0,color:color||'rgba(255,236,196,'});
  }
  function burst(x,y,pal,scale,type){
    scale=scale||1;
    if(type==='ring'){
      /* 双环金菊：内外两圈同速、同角度均匀排开，炸出一朵规整的圆花 */
      var ringsDef=[[58,1.0,84],[34,0.5,72]];
      for(var ri=0;ri<ringsDef.length;ri++){
        var cnt=Math.round(ringsDef[ri][0]*scale);
        var kk=ringsDef[ri][1];
        for(var j=0;j<cnt;j++){
          var ang=(Math.PI*2*j)/cnt+(ri?Math.PI/cnt:0)+(Math.random()-0.5)*0.04;
          var sp=(2.5+Math.random()*0.2)*kk*scale;
          sparks.push({
            x:x,y:y,px:x,py:y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,
            life:0,max:ringsDef[ri][2]+Math.random()*20,
            color:j%3===0?pal[2]:(j%2?pal[0]:pal[1]),
            r:(Math.random()*0.55+0.72)*scale,
            split:false,pal:pal,g:0.015,drag:0.983
          });
        }
      }
    }else if(type==='willow'){
      /* 金色垂柳：慢速散开后象金丝一样缓缓垂落，拖出长长的光丝 */
      var cn=Math.round(54*scale);
      for(var w=0;w<cn;w++){
        var wa=(Math.PI*2*w)/cn+Math.random()*0.24;
        var ws=(1.15+Math.random()*1.55)*scale;
        sparks.push({
          x:x,y:y,px:x,py:y,
          vx:Math.cos(wa)*ws, vy:Math.sin(wa)*ws*0.72-0.5,
          life:0,max:98+Math.random()*56,
          color:w%4===0?pal[2]:(w%2?pal[0]:pal[1]),
          r:(Math.random()*0.75+0.8)*scale,
          split:false,pal:pal,g:0.011,drag:0.987
        });
      }
    }else{
      var n=Math.round((64+Math.random()*32)*scale);
      for(var i=0;i<n;i++){
        var ang2=(Math.PI*2*i)/n+Math.random()*0.2;
        var sp2=(1.4+Math.random()*3.5)*scale;
        sparks.push({
          x:x,y:y,px:x,py:y,vx:Math.cos(ang2)*sp2,vy:Math.sin(ang2)*sp2,
          life:0,max:58+Math.random()*50,
          color:i%3===0?pal[2]:(i%2?pal[0]:pal[1]),
          r:(Math.random()*1.7+0.8)*scale,
          split:scale>0.7&&Math.random()<0.08,pal:pal
        });
      }
    }
    sparks.push({x:x,y:y,px:x,py:y,vx:0,vy:0,life:0,max:16,color:'#fffaf0',r:4.5*scale,split:false,pal:pal});
    flash(x,y,'rgba(255,238,204,',scale);
  }
  /* ================= 心形烟花：蓝白星云 → 粉紫星云，旋转星系与星尘 =================
     性能取舍：光点全部用预渲染的 32px 柔光 sprite，每帧只做 drawImage；
     星云底图与柔光在换色/变形时离屏生成，每帧不再新建渐变；粒子数维持在两三百。 */
  var HEART_PAIRS=[
    ['#cfeaff','#ffd2f2'],   /* 主亮 */
    ['#7cc8ff','#ff8ad8'],   /* 主色 */
    ['#ffffff','#ffffff'],   /* 纯白 */
    ['#b79cff','#b79cff'],   /* 紫 */
    ['#46a8ff','#ff5cbc']    /* 深色 */
  ];
  var HEART_CLOUD_BLUE=['#9fd8ff','#5cb8ff','#ffffff','#b9a8ff'];
  var HEART_CLOUD_PINK=['#ffc7ee','#ff7fd0','#ffffff','#d0a6ff'];
  var HEART_X=1.12;               /* 横向压扁一点，让心形更饱满 */
  var HEART_POLY=null;
  var SPRITE_CACHE={}, HALO_CACHE={};
  function hexRgb(h){ return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]; }
  function toHex2(n){ var s=Math.max(0,Math.min(255,Math.round(n))).toString(16); return s.length<2?'0'+s:s; }
  function mixColor(a,b,t){
    var A=hexRgb(a), B=hexRgb(b);
    return '#'+toHex2(A[0]+(B[0]-A[0])*t)+toHex2(A[1]+(B[1]-A[1])*t)+toHex2(A[2]+(B[2]-A[2])*t);
  }
  /* 单颗柔光点：中心近白、外圈带色晕，缩放到不同大小即为粒子/星尘 */
  function colorSprite(col){
    var cv=SPRITE_CACHE[col]; if(cv) return cv;
    var S=32; cv=document.createElement('canvas'); cv.width=S; cv.height=S;
    var c=cv.getContext('2d');
    if(c){
      var rgb=hexRgb(col), h=S/2;
      var g=c.createRadialGradient(h,h,0,h,h,h);
      g.addColorStop(0,'rgba(255,255,255,0.88)');
      g.addColorStop(0.14,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.86)');
      g.addColorStop(0.45,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.3)');
      g.addColorStop(1,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0)');
      c.fillStyle=g; c.beginPath(); c.arc(h,h,h,0,Math.PI*2); c.fill();
    }
    SPRITE_CACHE[col]=cv; return cv;
  }
  /* 大范围柔光（代替每帧 createRadialGradient） */
  function haloSprite(col){
    var cv=HALO_CACHE[col]; if(cv) return cv;
    var S=128; cv=document.createElement('canvas'); cv.width=S; cv.height=S;
    var c=cv.getContext('2d');
    if(c){
      var rgb=hexRgb(col), h=S/2;
      var g=c.createRadialGradient(h,h,0,h,h,h);
      g.addColorStop(0,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.5)');
      g.addColorStop(0.4,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.2)');
      g.addColorStop(0.75,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.06)');
      g.addColorStop(1,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0)');
      c.fillStyle=g; c.beginPath(); c.arc(h,h,h,0,Math.PI*2); c.fill();
    }
    HALO_CACHE[col]=cv; return cv;
  }
  function heartFormula(t){
    var st=Math.sin(t), ct=Math.cos(t);
    return {x:16*st*st*st, y:13*ct-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)};
  }
  function heartPoly(){
    if(HEART_POLY) return HEART_POLY;
    var N=220, pts=[], cum=[0], total=0, i, p;
    for(i=0;i<N;i++){
      p=heartFormula(i/N*Math.PI*2);
      pts.push({x:p.x*HEART_X, y:-p.y});
    }
    var minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
    for(i=0;i<N;i++){
      var a=pts[i], b=pts[(i+1)%N];
      total+=Math.sqrt((b.x-a.x)*(b.x-a.x)+(b.y-a.y)*(b.y-a.y));
      cum.push(total);
      if(a.x<minX)minX=a.x; if(a.x>maxX)maxX=a.x; if(a.y<minY)minY=a.y; if(a.y>maxY)maxY=a.y;
    }
    HEART_POLY={pts:pts,cum:cum,total:total,minX:minX,maxX:maxX,minY:minY,maxY:maxY};
    return HEART_POLY;
  }
  function heartInside(x,y){
    var poly=heartPoly(), pts=poly.pts, n=pts.length, inside=false;
    for(var i=0,j=n-1;i<n;j=i++){
      var xi=pts[i].x, yi=pts[i].y, xj=pts[j].x, yj=pts[j].y;
      if(((yi>y)!==(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) inside=!inside;
    }
    return inside;
  }
  function heartEdgePoint(){
    var poly=heartPoly(), u=Math.random()*poly.total, lo=0, hi=poly.cum.length-1;
    while(lo<hi-1){ var mid=(lo+hi)>>1; if(poly.cum[mid]<u) lo=mid; else hi=mid; }
    var seg=poly.cum[hi]-poly.cum[lo] || 1, f=(u-poly.cum[lo])/seg;
    var a=poly.pts[lo%poly.pts.length], b=poly.pts[hi%poly.pts.length];
    var k=0.94+Math.random()*0.06;
    return {x:(a.x+(b.x-a.x)*f)*k, y:(a.y+(b.y-a.y)*f)*k};
  }
  function heartPointAt(u){
    var poly=heartPoly(), cum=poly.cum;
    u=((u%1)+1)%1;
    var target=u*poly.total, lo=0, hi=cum.length-1;
    while(lo<hi-1){ var mid=(lo+hi)>>1; if(cum[mid]<target) lo=mid; else hi=mid; }
    var seg=cum[hi]-cum[lo] || 1, f=(target-cum[lo])/seg;
    var a=poly.pts[lo%poly.pts.length], b=poly.pts[hi%poly.pts.length];
    return {x:a.x+(b.x-a.x)*f, y:a.y+(b.y-a.y)*f};
  }
  function heartFillPoint(){
    var poly=heartPoly();
    for(var tries=0;tries<60;tries++){
      var x=poly.minX+Math.random()*(poly.maxX-poly.minX);
      var y=poly.minY+Math.random()*(poly.maxY-poly.minY);
      if(heartInside(x,y)) return {x:x,y:y};
    }
    return {x:(Math.random()-0.5)*4,y:6+Math.random()*4};
  }
  function layoutHeart(){
    if(!heart) return;
    heart.cx=W*0.5;
    heart.cy=Math.max(H*0.18, Math.min(H*0.33, H*0.285));
    heart.scale=Math.min(W*(heart.grand?0.84:0.80)/35.8, H*(heart.grand?0.52:0.48)/29);
    heart.swX=-5.8; heart.swY=-5.0;
  }
  /* 离屏星云：心形内淡星云 + 散落光斑 + 轮廓柔光；半分辨率绘制，省填充开销 */
  function makeHeartCloud(cols){
    var q=0.6, pad=heart.scale*7;
    var LW=35.8*heart.scale+pad*2, LH=29*heart.scale+pad*2;
    var w=Math.max(8,Math.round(LW*q)), h=Math.max(8,Math.round(LH*q));
    var cv=document.createElement('canvas'); cv.width=w; cv.height=h;
    var c=cv.getContext('2d');
    if(!c) return {cv:cv,LW:LW,LH:LH};
    var s=heart.scale*q, ox=w/2, oy=h/2, i;
    var poly=heartPoly(), pts=poly.pts;
    c.globalCompositeOperation='lighter';
    c.save();
    c.beginPath();
    for(i=0;i<pts.length;i++){
      var px=ox+pts[i].x*s, py=oy+pts[i].y*s;
      if(i===0) c.moveTo(px,py); else c.lineTo(px,py);
    }
    c.closePath(); c.clip();
    var rgb=hexRgb(cols[1]);
    var gr=c.createRadialGradient(ox,oy,0,ox,oy,s*17);
    gr.addColorStop(0,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.13)');
    gr.addColorStop(0.5,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.065)');
    gr.addColorStop(1,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.015)');
    c.fillStyle=gr; c.fillRect(0,0,w,h);
    for(i=0;i<360;i++){
      var lp=heartFillPoint();
      var sz=(1+Math.random()*2.6)*s*2;
      c.globalAlpha=0.05+Math.random()*0.1;
      c.drawImage(colorSprite(cols[(Math.random()*cols.length)|0]), ox+lp.x*s-sz/2, oy+lp.y*s-sz/2, sz, sz);
    }
    c.restore();
    c.globalAlpha=1;
    c.beginPath();
    for(i=0;i<pts.length;i++){
      var ex=ox+pts[i].x*s, ey=oy+pts[i].y*s;
      if(i===0) c.moveTo(ex,ey); else c.lineTo(ex,ey);
    }
    c.closePath();
    c.lineJoin='round'; c.lineCap='round';
    c.strokeStyle=cols[0];
    c.globalAlpha=0.11; c.lineWidth=s*1.4; c.stroke();
    c.globalAlpha=1;
    return {cv:cv,LW:LW,LH:LH};
  }
  function buildHeartCloud(){
    if(!heart) return;
    var b=makeHeartCloud(HEART_CLOUD_BLUE), p=makeHeartCloud(HEART_CLOUD_PINK);
    heart.cloudBlue=b.cv; heart.cloudPink=p.cv;
    heart.cloudLW=b.LW; heart.cloudLH=b.LH;
    heart.haloBlue=haloSprite('#a6d6ff');
    heart.haloPink=haloSprite('#ffa2e1');
  }
  function startHeart(bx,by,el){
    var g=grand;
    var nBody=Math.round(W<480?(g?300:250):(g?450:370));
    var nSwirl=Math.round(W<480?(g?86:72):(g?128:108));
    heart={burstT:el, disp:el+(g?3.15:2.95), cx:W*0.5, cy:H*0.285, scale:8, grand:g,
      bx:bx, by:by, parts:[], spin:[], dust:[], dustAcc:0, rings:[],
      cStep:-1, cols:[], spr:[], cloudBlue:null, cloudPink:null, cloudLW:0, cloudLH:0,
      haloBlue:null, haloPink:null};
    layoutHeart();
    var i,lp,dist,tries;
    for(i=0;i<nBody;i++){
      var edge=(i%2===0);
      lp=null;
      for(tries=0;tries<8;tries++){
        lp=edge?heartEdgePoint():heartFillPoint();
        /* 给漩涡留白，让旋臂看得清 */
        if(Math.sqrt((lp.x+heart.swX)*(lp.x+heart.swX)+(lp.y+heart.swY)*(lp.y+heart.swY))>=4.7) break;
        lp=null;
      }
      if(!lp) continue;
      dist=Math.sqrt(lp.x*lp.x+lp.y*lp.y);
      var ci;
      if(edge){ var q=Math.random(); ci=q<0.42?0:(q<0.72?2:(q<0.9?4:3)); }
      else ci=Math.floor(Math.random()*5);
      heart.parts.push({
        lx:lp.x, ly:lp.y,
        delay:Math.random()*0.2,
        dur:0.55+Math.random()*0.42+Math.min(0.4,dist*0.012),
        arc:-(4+Math.random()*14),
        ci:ci,
        size:edge?5.4+Math.random()*4.2:4.2+Math.random()*4.4,
        tw:1.8+Math.random()*4.2, ph:Math.random()*6.283,
        dvx:(Math.random()-0.5)*1.1, dvy:(Math.random()-0.5)*0.9
      });
    }
    /* 漩涡：两条旋臂，内圈转得快 */
    var arms=Math.ceil(nSwirl/2);
    for(i=0;i<nSwirl;i++){
      var ts=(i%arms+0.35)/arms;
      var jr=(Math.random()-0.5)*0.22*(0.4+ts*0.6);
      heart.spin.push({
        rad:0.35+5.2*Math.pow(ts,0.92)+jr,
        th:(i<arms?0:Math.PI)+ts*2.6*Math.PI*2+(Math.random()-0.5)*0.12,
        spin:1.85-0.75*ts,
        delay:Math.random()*0.22,
        dur:0.5+Math.random()*0.4,
        ci:(i%5===0)?2:(i%5===1?0:(i%5===2?4:(i%5===3?3:1))),
        size:4.2+Math.random()*3.8,
        tw:2.4+Math.random()*4.5, ph:Math.random()*6.283
      });
    }
    buildHeartCloud();
    flash(bx,by,'rgba(206,232,255,',1.6);
  }
  function drawHeart(el,dtF){
    if(!heart) return;
    var td=el-heart.disp;
    if(td>1.05){ heart=null; return; }
    var fade=td>0?Math.max(0,1-td/0.9):1;
    var since=el-heart.burstT;
    var span=Math.max(0.1,(heart.disp-heart.burstT)-0.75);
    var ph=Math.max(0,Math.min(1,(since-0.75)/span));
    var step=Math.round(ph*12);
    if(step!==heart.cStep){
      heart.cStep=step;
      for(var c=0;c<HEART_PAIRS.length;c++){
        heart.cols[c]=mixColor(HEART_PAIRS[c][0],HEART_PAIRS[c][1],step/12);
        heart.spr[c]=colorSprite(heart.cols[c]);
      }
    }
    /* 心跳：两下轻鼓，整体微微呼吸 */
    var bp0=since%1.05;
    var beat=1+0.032*(Math.exp(-Math.pow((bp0-0.07)/0.065,2))+0.62*Math.exp(-Math.pow((bp0-0.25)/0.075,2)));
    var grow=Math.max(0,Math.min(1,(since-0.1)/0.55));
    var sc=heart.scale*beat;
    var cx=heart.cx, cy=heart.cy;
    var i,sz,x,y,ang,rad,aa,tw;

    /* 中心柔光 */
    if(heart.haloBlue){
      var hr=sc*(heart.grand?20.5:18.5);
      ctx.globalAlpha=Math.min(1,fade*(0.4+0.26*beat)*(1-ph*0.6));
      ctx.drawImage(heart.haloBlue, cx-hr, cy-hr, hr*2, hr*2);
      if(ph>0.02){
        ctx.globalAlpha=Math.min(1,fade*(0.4+0.26*beat)*ph);
        ctx.drawImage(heart.haloPink, cx-hr, cy-hr, hr*2, hr*2);
      }
    }
    /* 星云底图：蓝白 → 粉紫交叉淡入 */
    if(heart.cloudBlue){
      var cw=heart.cloudLW*beat, ch=heart.cloudLH*beat;
      var dx0=cx-cw*0.5, dy0=cy-ch*0.5;
      var ca=Math.min(1,fade*(0.3+0.7*grow))*0.9;
      ctx.globalAlpha=ca*(1-ph);
      ctx.drawImage(heart.cloudBlue, dx0, dy0, cw, ch);
      if(ph>0.02){
        ctx.globalAlpha=ca*ph;
        ctx.drawImage(heart.cloudPink, dx0, dy0, cw, ch);
      }
    }
    /* 轮廓流光：两道亮弧沿心形一顺一逆地环绕 */
    if(heart.cols.length && since>0.5){
      var flowA=fade*Math.min(1,(since-0.5)/0.6)*(0.42+0.3*beat);
      var tailLen=0.24, chunks=8, ptsPer=3;
      for(var run=0;run<2;run++){
        var head=run? -(el*0.3+0.32) : (el*0.34+0.12);
        var runA=flowA*(run?0.62:1);
        for(var g=0;g<chunks;g++){
          var uA=head+(run?1:-1)*tailLen*(1-g/chunks);
          var uB=head+(run?1:-1)*tailLen*(1-(g+1)/chunks);
          ctx.beginPath();
          for(var j=0;j<=ptsPer;j++){
            var q=heartPointAt(uA+(uB-uA)*j/ptsPer);
            var qx=cx+q.x*sc, qy=cy+q.y*sc;
            if(j===0) ctx.moveTo(qx,qy); else ctx.lineTo(qx,qy);
          }
          var kf=(g+0.5)/chunks;
          ctx.lineJoin='round'; ctx.lineCap='round';
          ctx.strokeStyle=heart.cols[0];
          ctx.globalAlpha=runA*kf*0.32; ctx.lineWidth=4.2; ctx.stroke();
          ctx.globalAlpha=runA*kf*0.98; ctx.strokeStyle='#ffffff'; ctx.lineWidth=1.4; ctx.stroke();
        }
      }
    }
    /* 心形波纹：每隔约一秒向外扩散一圈 */
    if(since>0.55 && td<0.25 && heart.cols.length){
      if(!heart.rings.length || el-heart.rings[heart.rings.length-1]>0.9){
        heart.rings.push(el);
        if(heart.rings.length>3) heart.rings.shift();
      }
      var poly=heartPoly().pts;
      for(var ri=heart.rings.length-1;ri>=0;ri--){
        var age=el-heart.rings[ri];
        if(age>1.15){ heart.rings.splice(ri,1); continue; }
        if(age<0) continue;
        var rk=1+0.36*(age/1.15);
        var ra=fade*0.17*(1-age/1.15);
        ctx.beginPath();
        for(var pi=0;pi<poly.length;pi++){
          var rx=cx+poly[pi].x*heart.scale*rk, ry=cy+poly[pi].y*heart.scale*rk;
          if(pi===0) ctx.moveTo(rx,ry); else ctx.lineTo(rx,ry);
        }
        ctx.closePath();
        ctx.lineJoin='round';
        ctx.strokeStyle=heart.cols[0];
        ctx.globalAlpha=ra*0.5; ctx.lineWidth=4.5; ctx.stroke();
        ctx.globalAlpha=ra; ctx.lineWidth=1.3; ctx.stroke();
      }
    }
    /* 漩涡星系 */
    var swCx=cx+heart.swX*sc, swCy=cy+heart.swY*sc;
    if(heart.haloBlue){
      var sr=sc*5.6;
      ctx.globalAlpha=Math.min(1,fade*(0.4+0.22*beat)*(1-ph*0.5));
      ctx.drawImage(heart.haloBlue, swCx-sr, swCy-sr, sr*2, sr*2);
      if(ph>0.02){
        ctx.globalAlpha=Math.min(1,fade*(0.4+0.22*beat)*ph);
        ctx.drawImage(heart.haloPink, swCx-sr, swCy-sr, sr*2, sr*2);
      }
    }
    for(i=0;i<heart.spin.length;i++){
      var p=heart.spin[i];
      var t2=since-p.delay;
      if(t2<0) continue;
      ang=p.th+t2*p.spin;
      rad=(p.rad+0.08*Math.sin(el*1.9+p.ph))*sc;
      x=swCx+Math.cos(ang)*rad; y=swCy+Math.sin(ang)*rad*0.9;
      aa=1;
      if(t2<p.dur){
        var e2=1-Math.pow(1-t2/p.dur,3);
        x=heart.bx+(x-heart.bx)*e2;
        y=heart.by+(y-heart.by)*e2;
        aa=0.25+0.75*e2;
      }
      tw=0.58+0.42*Math.sin(el*p.tw+p.ph);
      sz=p.size*(1.15+0.75*tw);
      ctx.globalAlpha=Math.min(1,fade*aa*(0.55+0.45*tw));
      ctx.drawImage(heart.spr[p.ci], x-sz*0.5, y-sz*0.5, sz, sz);
    }
    /* 心形光点：从爆心飞向心形轨迹，随后闪烁呼吸 */
    for(i=0;i<heart.parts.length;i++){
      var hp=heart.parts[i];
      var s2=since-hp.delay;
      if(s2<0) continue;
      var pr=Math.min(1,s2/hp.dur);
      if(pr<1){
        var e3=1-Math.pow(1-pr,3);
        var gx=cx+hp.lx*sc, gy=cy+hp.ly*sc;
        x=heart.bx+(gx-heart.bx)*e3;
        y=heart.by+(gy-heart.by)*e3+hp.arc*Math.sin(pr*Math.PI);
        if(hp.px!==undefined){
          ctx.globalAlpha=fade*0.48*pr;
          ctx.strokeStyle=heart.cols[hp.ci];
          ctx.lineWidth=Math.max(0.7,hp.size*0.32);
          ctx.beginPath(); ctx.moveTo(hp.px,hp.py); ctx.lineTo(x,y); ctx.stroke();
        }
        hp.px=x; hp.py=y;
        sz=hp.size*(0.55+0.45*pr);
        ctx.globalAlpha=Math.min(1,fade*(0.35+0.65*pr)*(0.72+0.28*Math.sin(el*4+hp.ph)));
        ctx.drawImage(heart.spr[hp.ci], x-sz*0.5, y-sz*0.5, sz, sz);
      }else{
        x=cx+hp.lx*sc+Math.sin(el*1.3+hp.ph)*0.7;
        y=cy+hp.ly*sc+Math.cos(el*1.15+hp.ph)*0.7;
        if(td>0){
          var k=Math.min(1.6,td);
          x+=(hp.lx*0.28+hp.dvx)*k*sc*0.2+hp.dvx*td*15;
          y+=(hp.ly*0.28+hp.dvy)*k*sc*0.2-12*td*td+hp.dvy*td*10;
        }
        if(hp.px!==undefined){ hp.px=undefined; hp.py=undefined; }
        tw=0.55+0.45*Math.sin(el*hp.tw+hp.ph);
        sz=hp.size*(1.12+0.78*tw);
        ctx.globalAlpha=Math.min(1,fade*(0.58+0.42*tw));
        ctx.drawImage(heart.spr[hp.ci], x-sz*0.5, y-sz*0.5, sz, sz);
      }
    }
    /* 星尘：从心形表面升起并渐隐 */
    if(since>0.55 && td<0 && heart.parts.length){
      heart.dustAcc+=dtF*(W<480?22:30);
      var maxD=W<480?34:46;
      while(heart.dustAcc>=1){
        heart.dustAcc-=1;
        if(heart.dust.length>=maxD) continue;
        var dp=heart.parts[(Math.random()*heart.parts.length)|0];
        heart.dust.push({
          x:cx+dp.lx*sc, y:cy+dp.ly*sc,
          vx:(Math.random()-0.5)*24, vy:-(10+Math.random()*28),
          life:0, max:0.8+Math.random()*0.9, ci:dp.ci,
          size:2.8+Math.random()*3.2, ph:Math.random()*6.283
        });
      }
    }
    for(i=heart.dust.length-1;i>=0;i--){
      var d=heart.dust[i];
      d.life+=dtF;
      if(d.life>=d.max){ heart.dust.splice(i,1); continue; }
      d.x+=d.vx*dtF; d.y+=d.vy*dtF; d.vy+=7*dtF; d.vx*=0.988;
      var dk=1-d.life/d.max;
      sz=d.size*(0.55+0.65*dk);
      ctx.globalAlpha=Math.min(1,fade*dk*0.8*(0.7+0.3*Math.sin(el*5+d.ph)));
      ctx.drawImage(heart.spr[d.ci], d.x-sz*0.5, d.y-sz*0.5, sz, sz);
    }
    ctx.globalAlpha=1;
  }
  function shell(x,targetY,pal,scale,type,cb){
    if(reduce){ burst(x,targetY,pal||PALETTES[0],scale||0.8,type); if(cb) cb(x,targetY,0); return; }
    rockets.push({x:x,y:H+18,vy:-(8.4+Math.random()*2.8),target:targetY,pal:pal||PALETTES[0],scale:scale||1,type:type||'peony',trail:[],cb:cb||null});
  }
  function at(sec,fn){ events.push({at:sec,fn:fn}); }
  function scheduleShow(){
    events=[];
    var slots=[[0.18,0.24],[0.42,0.18],[0.68,0.26],[0.86,0.22],[0.30,0.36],
               [0.55,0.38],[0.76,0.40],[0.12,0.42],[0.48,0.14],[0.64,0.30],
               [0.22,0.30],[0.82,0.34],[0.38,0.28],[0.58,0.22],[0.90,0.30],
               [0.15,0.20],[0.70,0.16],[0.34,0.20],[0.50,0.34]];
    slots.forEach(function(s,i){
      var tt=0.15+i*0.24;
      /* 让开心形烟花升空、绽放、成形的那两秒留白，丝带般的其他礼花挪到心形成形之后 */
      if(tt>0.7 && tt<2.55) tt+=1.95;
      at(tt,function(){
        if(grand){
          shell(W*s[0]+(Math.random()-0.5)*30,H*s[1],PALETTES_GRAND[i%PALETTES_GRAND.length],0.9+Math.random()*0.4,i%4===0?'ring':'peony');
        }else{
          shell(W*s[0]+(Math.random()-0.5)*30,H*s[1],PALETTES[i%PALETTES.length],0.8+Math.random()*0.35);
        }
      });
    });
    /* 开场重头戏：一团星火升空，炸成一颗巨大心形烟花（蓝白 → 粉紫，带漩涡与电弧） */
    if(!reduce){
      at(0.12,function(){ shell(W*0.5,H*0.29,PALETTES_GRAND[1],1,'heart'); });
    }
    if(grand){
      // 特别礼物：开场正中一轮双环金菊，两侧各自垂下一道金色柳瀑
      at(0.55,function(){ shell(W*0.5,H*0.24,PALETTES_GRAND[0],1.35,'ring'); });
      at(2.75,function(){ shell(W*0.22,H*0.34,PALETTES_GRAND[1],1.05,'willow'); shell(W*0.78,H*0.34,PALETTES_GRAND[6],1.05,'willow'); });
      at(3.15,function(){ shell(W*0.5,H*0.16,PALETTES_GRAND[7],1.1,'ring'); });
      // 中段：双环与垂柳交错，层层叠满整片夜空
      at(2.45,function(){ shell(W*0.33,H*0.22,PALETTES_GRAND[2],1.0,'ring'); shell(W*0.67,H*0.22,PALETTES_GRAND[3],1.0,'ring'); });
      at(2.95,function(){ shell(W*0.5,H*0.3,PALETTES_GRAND[4],1.15,'willow'); });
      at(3.45,function(){ shell(W*0.14,H*0.3,PALETTES_GRAND[5],0.95,'ring'); shell(W*0.86,H*0.3,PALETTES_GRAND[0],0.95,'ring'); });
      // 文字成形期间，左右再垂两帘金色柳瀑
      at(8.75,function(){ shell(W*0.18,H*0.26,PALETTES_GRAND[2],1.05,'willow'); shell(W*0.82,H*0.26,PALETTES_GRAND[5],1.05,'willow'); });
      at(9.35,function(){ shell(W*0.5,H*0.18,PALETTES_GRAND[3],1.2,'ring'); });
    }
    // 文字烟花：按字块升起一朵朵礼花，礼花绽放后的火星慢慢靠拢、排列成文字
    var pts=sampleLetters(opts.lines||['新年快乐']);
    var lineN=Math.max(1,(opts.lines||[]).length);
    var cols=W<480?3:4;
    var clumps=[];
    for(var rr=0;rr<lineN;rr++){
      for(var cc=0;cc<cols;cc++) clumps.push({row:rr,col:cc,pts:[]});
    }
    pts.forEach(function(p){
      var ci=p.row*cols+Math.min(cols-1,Math.floor((p.x/W)*cols));
      if(clumps[ci]) clumps[ci].pts.push(p);
    });
    clumps=clumps.filter(function(c){ return c.pts.length>0; });
    letters=[];
    clumps.forEach(function(c){
      var sx=0, sy=0;
      c.pts.forEach(function(p){ sx+=p.x; sy+=p.y; });
      c.cx=sx/c.pts.length; c.cy=sy/c.pts.length;
      c.list=[];
      c.pts.forEach(function(p){
        var pick=Math.random();
        var lp={
          mode:'wait', x:p.x, y:p.y, px:p.x, py:p.y,
          vx:0, vy:0, tx:p.x, ty:p.y, row:p.row,
          born:0, seekAt:0,
          k:(0.032+Math.random()*0.020)*(W>900?1.25:1),
          damp:0.896+Math.random()*0.032,
          tw:0.8+Math.random()*2.2, tw0:Math.random()*6.283,
          jit:0.5+Math.random()*1.2,
          heldAt:0, fellAt:0, hold:99,
          color:pick<0.56?'#ffe9c0':(pick<0.82?'#ffd184':(pick<0.94?'#fff8ea':'#ffe0c2')),
          r:W<480?1.32:1.68, seed:Math.random()*6.283
        };
        letters.push(lp);
        c.list.push(lp);
      });
    });
    /* 每朵礼花从画面下方升起，齐射炸开的一瞬间，属于文字的那批火星从爆心均匀散开 */
    clumps.forEach(function(c,ci){
      at(4.65+ci*0.07,function(){
        var pal=PALETTES[(ci+1)%PALETTES.length];
        shell(c.cx, c.cy, pal, 0.72, 'peony', function(bx,by,el){
          burst(bx,by,pal,0.5);
          var list=c.list, n=list.length;
          var now=(el===undefined||el===null)?(performance.now()-t0)/1000:el;
          for(var i=0;i<n;i++){
            var p=list[i];
            var ang=(Math.PI*2*i)/n+(Math.random()-0.5)*0.5;
            var sp=0.9+Math.random()*1.9+Math.random()*Math.random()*1.2;
            p.mode='fly';
            p.x=bx+(Math.random()-0.5)*5;
            p.y=by+(Math.random()-0.5)*5;
            p.px=p.x; p.py=p.y;
            p.vx=Math.cos(ang)*sp;
            p.vy=Math.sin(ang)*sp*0.92-0.3;
            p.born=now+Math.random()*0.05;
            p.seekAt=p.born+0.42+Math.random()*0.36;
          }
        });
      });
    });
    at(5.3,function(){ hudCaption.classList.add('show'); });
    // 文字成形期间周围 continued 小烟花
    var aroundEnd=grand?12.0:11.6;
    var aroundGap=grand?0.58:0.68;
    for(var t=5.6;t<aroundEnd;t+=aroundGap){
      (function(k,seq){
        at(k,function(){
          var pl=grand?PALETTES_GRAND[seq%PALETTES_GRAND.length]:PALETTES[Math.floor(Math.random()*PALETTES.length)];
          shell(W*(0.12+Math.random()*0.76),H*(0.14+Math.random()*0.36),pl,grand?0.72:0.55,grand&&seq%3===0?'ring':undefined);
        });
      })(t,Math.round(t*100));
    }
    at(12.0,function(){
      var now=(performance.now()-t0)/1000;
      letters.forEach(function(p){ p.mode='fall'; p.fellAt=now; p.vx=(Math.random()-0.5)*0.9; p.vy=-0.3+Math.random()*0.5; });
    });
    at(12.1,function(){
      var n=grand?12:7;
      for(var i=0;i<n;i++){
        (function(k){
          setTimeout(function(){
            var sx=W*(0.08+0.84*k/Math.max(1,n-1)), sy=H*(0.2+Math.random()*0.26);
            if(grand){
              var gpal=PALETTES_GRAND[Math.floor(Math.random()*PALETTES_GRAND.length)];
              var gtype=k%3===1?'ring':(k%3===2?'willow':'peony');
              shell(sx,sy,gpal,1.15,gtype);
            }else{
              shell(sx,sy,PALETTES[k%PALETTES.length],0.95);
            }
          },k*(grand?118:105));
        })(i);
      }
    });
    if(grand){
      // 特别礼物的终章：中央巨型金柳垂落，左右双环齐放，正中再补两轮金菊收尾
      at(13.15,function(){ shell(W*0.5,H*0.18,PALETTES_GRAND[0],1.5,'willow'); });
      at(13.65,function(){ shell(W*0.24,H*0.28,PALETTES_GRAND[2],1.15,'ring'); shell(W*0.76,H*0.28,PALETTES_GRAND[5],1.15,'ring'); });
      at(14.15,function(){ shell(W*0.38,H*0.2,PALETTES_GRAND[3],1.0,'ring'); shell(W*0.62,H*0.2,PALETTES_GRAND[1],1.0,'ring'); });
      at(14.75,function(){ shell(W*0.5,H*0.24,PALETTES_GRAND[7],1.35,'willow'); });
    }
    at(grand?16.4:14.6,function(){ finish(); });
    events.sort(function(a,b){ return a.at-b.at; });
  }

  function finish(){
    if(finished) return;
    finished=true;
    overlay.classList.add('done');
    btnSkip.style.display='none';
    if(opts&&opts.onEnd) opts.onEnd();
  }
  function close(){
    stop();
    if(opts&&opts.onClose) opts.onClose();
  }
  function stop(){
    if(!overlay) return;
    running=false;
    cancelAnimationFrame(raf);
    document.documentElement.classList.remove('fw-lock');
    overlay.classList.remove('on','done');
    events=[]; sparks=[]; rockets=[]; letters=[]; flashes=[]; heart=null;
    hudCaption.classList.remove('show');
    overlay.querySelector('.fw-controls').classList.remove('show');
    clearTimeout(hideTimer);
    hideTimer=setTimeout(function(){ if(!running) overlay.style.display='none'; },720);
  }
  function show(o){
    ensure();
    clearTimeout(hideTimer);
    opts=o||{};
    overlay.style.display='block';
    document.documentElement.classList.add('fw-lock');
    void overlay.offsetWidth;
    resize();
    overlay.classList.remove('done');
    overlay.classList.add('on');
    btnSkip.style.display='';
    hudTitle.textContent=opts.title||'✦ 这一场烟花，送给你 ✦';
    hudCaption.textContent=opts.caption||((opts.lines||[]).join(' · ')||'新年快乐');
    sparks=[]; rockets=[]; letters=[]; flashes=[]; heart=null;
    finished=false; running=true; grand=!!opts.grand; t0=performance.now(); lastT=0;
    scheduleShow();
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(frame);
  }
  function frame(now){
    if(!running) return;
    var el=(now-t0)/1000;
    var rawDt=lastT?el-lastT:0;
    var dtF=rawDt?Math.min(0.05,rawDt):0.016;
    /* 帧率兜底：连续掉帧时把画布像素比降到 1，优先保流畅 */
    if(rawDt>0.001 && rawDt<0.2 && !degraded){
      perfAcc+=rawDt; perfN++;
      if(perfN>=36){
        if(perfAcc/perfN>0.028 && DPR>1){ degraded=true; dprCap=1; resize(); }
        perfAcc=0; perfN=0;
      }
    }
    lastT=el;
    while(events.length && events[0].at<=el){ events.shift().fn(); }
    if(!ctx){ raf=requestAnimationFrame(frame); return; }
    ctx.clearRect(0,0,W,H);
    ctx.globalCompositeOperation='lighter';

    // 光晕闪
    for(var f=flashes.length-1;f>=0;f--){
      var fl=flashes[f]; fl.life++;
      var t=fl.life/20;
      if(t>=1){ flashes.splice(f,1); continue; }
      var gr=ctx.createRadialGradient(fl.x,fl.y,0,fl.x,fl.y,fl.max*t+10);
      gr.addColorStop(0,fl.color+(0.42*(1-t)).toFixed(3)+')');
      gr.addColorStop(1,fl.color+'0)');
      ctx.fillStyle=gr;
      ctx.beginPath();ctx.arc(fl.x,fl.y,fl.max*t+10,0,Math.PI*2);ctx.fill();
    }
    // 心形烟花（开场重头戏）
    drawHeart(el,dtF);
    // 升空礼花
    for(var r=rockets.length-1;r>=0;r--){
      var ro=rockets[r];
      ro.trail.push({x:ro.x,y:ro.y});
      if(ro.trail.length>(ro.type==='heart'?16:10)) ro.trail.shift();
      for(var ti=1;ti<ro.trail.length;ti++){
        var aT=ti/ro.trail.length;
        ctx.strokeStyle='rgba(255,224,170,'+(aT*0.65).toFixed(3)+')';
        ctx.lineWidth=aT*2.3;
        ctx.beginPath();ctx.moveTo(ro.trail[ti-1].x,ro.trail[ti-1].y);ctx.lineTo(ro.trail[ti].x,ro.trail[ti].y);ctx.stroke();
      }
      ro.y+=ro.vy; ro.vy+=0.024;
      ctx.fillStyle='#fff8e4';
      ctx.beginPath();ctx.arc(ro.x,ro.y,2.2,0,Math.PI*2);ctx.fill();
      if(ro.y<=ro.target){
        var bx=ro.x, by=ro.y, bcb=ro.cb, rtype=ro.type;
        rockets.splice(r,1);
        if(rtype==='heart'){ startHeart(bx,by,el); }
        else { burst(bx,by,ro.pal,ro.scale,rtype); }
        if(bcb) bcb(bx,by,el);
      }
    }
    // 普通烟花粒子
    for(var s=sparks.length-1;s>=0;s--){
      var sp=sparks[s];
      sp.px=sp.x; sp.py=sp.y;
      var sdr=sp.drag||0.981, sgr=(sp.g===undefined?0.018:sp.g);
      sp.x+=sp.vx; sp.y+=sp.vy;
      sp.vx*=sdr; sp.vy=sp.vy*sdr+sgr; sp.life++;
      var a=Math.max(0,1-sp.life/sp.max);
      ctx.globalAlpha=a*a;
      ctx.strokeStyle=sp.color; ctx.lineWidth=Math.max(0.5,sp.r*0.9);
      if(sp.g!==undefined && sp.g<0.014){
        /* 垂柳金丝：多拖出一小截光尾 */
        ctx.beginPath();ctx.moveTo(sp.x-sp.vx*2.6,sp.y-sp.vy*2.6);ctx.lineTo(sp.x,sp.y);ctx.stroke();
      }else{
        ctx.beginPath();ctx.moveTo(sp.px,sp.py);ctx.lineTo(sp.x,sp.y);ctx.stroke();
      }
      ctx.fillStyle=sp.color;
      ctx.beginPath();ctx.arc(sp.x,sp.y,sp.r*(0.35+0.65*a),0,Math.PI*2);ctx.fill();
      if(sp.split && sp.life===Math.round(sp.max*0.5) && sparks.length<(grand?1280:940)){
        sp.split=false;
        for(var k=0;k<5;k++){
          var ka=Math.PI*2*k/5+Math.random()*0.4, ks=0.8+Math.random()*0.9;
          sparks.push({x:sp.x,y:sp.y,px:sp.x,py:sp.y,vx:Math.cos(ka)*ks,vy:Math.sin(ka)*ks,
            life:0,max:24+Math.random()*18,color:k%2?sp.pal[1]:sp.pal[0],r:0.85,split:false,pal:sp.pal});
        }
      }
      if(sp.life>=sp.max) sparks.splice(s,1);
    }
    // 文字粒子：从绽放的礼花火星出发，飞散后沿弧线慢慢收拢，排列成字
    for(var l=letters.length-1;l>=0;l--){
      var p=letters[l];
      if(p.mode==='wait') continue;
      var alpha=1, x=p.x, y=p.y, glow=p.r*2.5, trail=false;
      if(p.mode==='fly'){
        if(el<p.born){ continue; }
        p.px=p.x; p.py=p.y;
        if(el<p.seekAt){
          // 绽放飞散：礼花的初速度 + 轻微重力 + 空气阻力
          p.x+=p.vx; p.y+=p.vy;
          p.vx*=0.968; p.vy=p.vy*0.968+0.05;
          alpha=0.34+0.34*Math.min(1,(el-p.born)/Math.max(0.001,(p.seekAt-p.born)));
          glow=p.r*1.8;
          trail=true;
        }else{
          // 字形轻轻牵引：引力由弱渐强，轨迹自然弯曲，不突兀
          var dx=p.tx-p.x, dy=p.ty-p.y;
          var dist=Math.sqrt(dx*dx+dy*dy);
          var age=el-p.seekAt;
          var ramp=Math.min(1,age/0.55);
          var kk=p.k*ramp*(0.78+age*0.55);
          p.vx=(p.vx+dx*kk)*p.damp + Math.sin(el*2.1+p.seed)*0.032*p.jit;
          p.vy=(p.vy+dy*kk)*p.damp + Math.cos(el*1.8+p.seed*1.3)*0.032*p.jit;
          p.x+=p.vx; p.y+=p.vy;
          var gathered=Math.max(0,1-dist/56);
          alpha=0.42+0.52*Math.pow(gathered,0.6);
          glow=p.r*(1.8+1.0*(1-gathered));
          trail=dist>2.2;
          if(dist<1.15 && Math.abs(p.vx)+Math.abs(p.vy)<1.3){
            p.mode='hold'; p.heldAt=el; p.x=p.tx; p.y=p.ty; p.px=p.tx; p.py=p.ty;
          }else if(age>2.3){
            p.x+=dx*0.2; p.y+=dy*0.2;
          }
        }
        x=p.x; y=p.y;
      } else if(p.mode==='hold'){
        var breathe=Math.min(1,(el-p.heldAt)/1.0);
        x=p.tx+Math.sin(el*1.55+p.seed)*(0.28+0.16*p.jit)*breathe;
        y=p.ty+Math.cos(el*1.32+p.seed)*0.26*breathe;
        alpha=(0.8+0.2*Math.sin(el*2.05+p.tw0))*Math.min(1,0.62+breathe*0.38);
        glow=p.r*(1.95+0.3*Math.sin(el*1.8+p.seed));
        if(el-p.heldAt>p.hold){
          p.mode='fall'; p.fellAt=el; p.x=p.tx; p.y=p.ty;
          p.px=p.tx; p.py=p.ty;
          p.vx=(Math.random()-0.5)*0.9; p.vy=-0.3+Math.random()*0.5;
          x=p.tx; y=p.ty;
        }
      } else {
        p.vy+=0.018; p.vx*=0.992;
        p.x+=p.vx; p.y+=p.vy;
        x=p.x; y=p.y;
        alpha=Math.max(0,1-(el-p.fellAt)/2.5);
        glow=p.r*2.2;
        if(alpha<=0){ letters.splice(l,1); continue; }
      }
      if(trail && p.px!==undefined){
        ctx.globalAlpha=alpha*0.26;
        ctx.strokeStyle=p.color; ctx.lineWidth=Math.max(.6,p.r*0.8);
        ctx.beginPath(); ctx.moveTo(p.px,p.py); ctx.lineTo(x,y); ctx.stroke();
      }
      p.px=x; p.py=y;
      ctx.globalAlpha=Math.max(0,alpha*0.22);
      ctx.fillStyle=p.color;
      ctx.beginPath();ctx.arc(x,y,glow,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=alpha;
      ctx.beginPath();ctx.arc(x,y,p.r*(0.86+0.14*Math.min(1,alpha)),0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';
    if(finished && !rockets.length && !sparks.length && letters.length<30){
      overlay.querySelector('.fw-controls').classList.add('show');
    }
    raf=requestAnimationFrame(frame);
  }

  window.FireworkShow={show:show,stop:stop,debug:function(){
    return {sparks:sparks.length,letters:letters.length,rockets:rockets.length,
      heart:heart?{parts:heart.parts.length,spin:heart.spin.length,dust:heart.dust.length,
        burstT:heart.burstT,disp:heart.disp}:null,
      dpr:DPR,degraded:degraded,
      spark:sparks[0],letter:letters[0],rocket:rockets[0],W:W,H:H,el:performance.now()-t0};
  }};
})();
