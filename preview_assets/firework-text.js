/* 烟花文字演出组件：升空 → 花火 → 粒子汇聚成字 → 星雨落幕
   用法：FireworkShow.show({ lines:['钟芯尔','新年快乐'], title:'...', caption:'...', onEnd:fn })
   依赖：无；自带全屏夜幕层，层级低于外观/返回导航按钮。 */
(function(){
  'use strict';
  if(window.FireworkShow) return;
  var overlay=null, canvas=null, ctx=null, hudTitle=null, hudCaption=null,
      btnSkip=null, btnAgain=null, btnClose=null, W=0, H=0, DPR=1;
  var running=false, raf=0, t0=0, lastT=0, hideTimer=0, events=[], sparks=[], rockets=[], letters=[], flashes=[];
  var reduce=false, opts=null, finished=false;

  var PALETTES=[
    ['#ffe4a3','#f0a66e','#fff6de'],
    ['#ffd6d6','#f59e9e','#fff0e6'],
    ['#cfe0ff','#f6d79b','#ffffff'],
    ['#ffe9b8','#d5a6f2','#fff6e8'],
    ['#ffdaae','#9fd8e8','#fff9ea']
  ];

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
      '#fwShow{position:fixed;inset:0;z-index:70;overflow:hidden;pointer-events:auto;',
      '  background:radial-gradient(ellipse 90% 55% at 50% 108%,rgba(214,138,86,.26),transparent 70%),',
      '  radial-gradient(ellipse 60% 40% at 20% 18%,rgba(108,132,206,.18),transparent 72%),',
      '  linear-gradient(180deg,#050a16 0%,#0c1730 58%,#172134 100%);',
      '  opacity:0;transition:opacity .7s ease;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}',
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
    ctx=canvas.getContext('2d');
    hudTitle=overlay.querySelector('.fw-title');
    hudCaption=overlay.querySelector('.fw-caption');
    btnSkip=overlay.querySelector('.fw-skip');
    btnAgain=overlay.querySelector('.fw-again');
    btnClose=overlay.querySelector('.fw-close');
    btnSkip.addEventListener('click',function(){ close(); });
    btnClose.addEventListener('click',function(){ close(); });
    btnAgain.addEventListener('click',function(){ if(opts) show(opts); });
    window.addEventListener('resize',resize);
    resize();
  }

  function resize(){
    if(!overlay) return;
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=window.innerWidth; H=window.innerHeight;
    canvas.width=W*DPR; canvas.height=H*DPR;
    canvas.style.width=W+'px'; canvas.style.height=H+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
    if(running && letters.length) rescaleLetters();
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
    var cap=W<480?850:1400;
    if(raw.length>cap){
      var stride=raw.length/cap, out=[];
      for(var k=0;k<cap;k++) out.push(raw[Math.floor(k*stride)]);
      raw=out;
    }
    var scale=Math.min(1,(W*0.9)/cw);
    var drawW=cw*scale, drawH=ch*scale;
    var ox=(W-drawW)/2, oy=Math.max(H*0.13,H*0.34-drawH/2);
    return raw.map(function(p){
      return {x:ox+p.x*scale, y:oy+p.y*scale, row:p.row};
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
      } else if(p.mode==='fly'){
        p.tx=t.x; p.ty=t.y;
      }
    });
  }

  function flash(x,y,color,strength){
    flashes.push({x:x,y:y,r:8,max:110*(strength||1),life:0,color:color||'rgba(255,236,196,'});
  }
  function burst(x,y,pal,scale){
    scale=scale||1;
    var n=Math.round((64+Math.random()*32)*scale);
    for(var i=0;i<n;i++){
      var ang=(Math.PI*2*i)/n+Math.random()*0.2;
      var sp=(1.4+Math.random()*3.5)*scale;
      sparks.push({
        x:x,y:y,px:x,py:y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,
        life:0,max:58+Math.random()*50,
        color:i%3===0?pal[2]:(i%2?pal[0]:pal[1]),
        r:(Math.random()*1.7+0.8)*scale,
        split:scale>0.7&&Math.random()<0.08,pal:pal
      });
    }
    sparks.push({x:x,y:y,px:x,py:y,vx:0,vy:0,life:0,max:16,color:'#fffaf0',r:4.5*scale,split:false,pal:pal});
    flash(x,y,'rgba(255,238,204,',scale);
  }
  function shell(x,targetY,pal,scale){
    if(reduce){ burst(x,targetY,pal||PALETTES[0],scale||0.8); return; }
    rockets.push({x:x,y:H+18,vy:-(8.4+Math.random()*2.8),target:targetY,pal:pal||PALETTES[0],scale:scale||1,trail:[]});
  }
  function at(sec,fn){ events.push({at:sec,fn:fn}); }
  function scheduleShow(){
    events=[];
    var slots=[[0.18,0.24],[0.42,0.18],[0.68,0.26],[0.86,0.22],[0.30,0.36],
               [0.55,0.38],[0.76,0.40],[0.12,0.42],[0.48,0.14],[0.64,0.30],
               [0.22,0.30],[0.82,0.34],[0.38,0.28],[0.58,0.22],[0.90,0.30],
               [0.15,0.20],[0.70,0.16],[0.34,0.20],[0.50,0.34]];
    slots.forEach(function(s,i){
      at(0.15+i*0.24,function(){
        shell(W*s[0]+(Math.random()-0.5)*30,H*s[1],PALETTES[i%PALETTES.length],0.8+Math.random()*0.35);
      });
    });
    // 文字烟花：几束细光柱升空后炸开，粒子再从爆点汇聚成字
    var pts=sampleLetters(opts.lines||['新年快乐']);
    var clusters=[];
    var cl=W<480?3:5;
    for(var i=0;i<cl;i++){
      clusters.push({x:W*(0.18+0.64*(i/(cl-1))),y:H*(0.20+Math.random()*0.16)});
    }
    at(4.3,function(){ clusters.forEach(function(c,i){ setTimeout(function(){ shell(c.x,c.y,PALETTES[i%PALETTES.length],0.55); },i*90); }); });
    at(5.05,function(){
      var born=(performance.now()-t0)/1000;
      letters=pts.map(function(p,idx){
        var c=clusters[idx%clusters.length];
        var ang=Math.random()*Math.PI*2, rad=42+Math.random()*95;
        var dist=Math.abs(p.x-W*0.5)/(W*0.5);            // 离画面中心越远越晚出发
        var stagger=dist*0.28+p.row*0.08+Math.random()*0.26;
        return {
          mode:'fly', x:c.x, y:c.y, px:undefined, py:undefined,
          sx:c.x+(Math.random()-0.5)*18, sy:c.y+(Math.random()-0.5)*18,
          tx:p.x, ty:p.y, row:p.row,
          ox:Math.cos(ang)*rad, oy:Math.sin(ang)*rad*0.82,
          born:born+stagger, heldAt:0, fellAt:0,
          fly:1.05+Math.random()*0.55, hold:3.55+Math.random()*0.5,
          amp:4+Math.random()*7, freq:1.05+Math.random()*0.95,
          color:idx%8===0?'#ffffff':(idx%3===0?'#ffd68a':'#ffeec8'),
          r:W<480?1.3:1.6, seed:Math.random()*6.283
        };
      });
      hudCaption.classList.add('show');
    });
    // 文字成形期间周围 continued 小烟花
    for(var t=5.6;t<10.8;t+=0.68){
      (function(k){
        at(k,function(){
          shell(W*(0.12+Math.random()*0.76),H*(0.14+Math.random()*0.36),PALETTES[Math.floor(Math.random()*PALETTES.length)],0.55);
        });
      })(t);
    }
    at(11.25,function(){
      var now=(performance.now()-t0)/1000;
      letters.forEach(function(p){ p.mode='fall'; p.fellAt=now; p.vx=(Math.random()-0.5)*0.9; p.vy=-0.3+Math.random()*0.5; });
    });
    at(11.35,function(){
      for(var i=0;i<7;i++){
        (function(k){ setTimeout(function(){ shell(W*(0.1+0.13*k),H*(0.22+Math.random()*0.24),PALETTES[k%PALETTES.length],0.95); },k*110); })(i);
      }
    });
    at(13.8,function(){ finish(); });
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
    overlay.classList.remove('on','done');
    events=[]; sparks=[]; rockets=[]; letters=[]; flashes=[];
    hudCaption.classList.remove('show');
    overlay.querySelector('.fw-controls').classList.remove('show');
    clearTimeout(hideTimer);
    hideTimer=setTimeout(function(){ if(!running) overlay.style.display='none'; },720);
  }
  function show(o){
    ensure();
    resize();
    clearTimeout(hideTimer);
    opts=o||{};
    overlay.style.display='block';
    void overlay.offsetWidth;
    overlay.classList.remove('done');
    overlay.classList.add('on');
    btnSkip.style.display='';
    hudTitle.textContent=opts.title||'✦ 这一场烟花，送给你 ✦';
    hudCaption.textContent=opts.caption||((opts.lines||[]).join(' · ')||'新年快乐');
    sparks=[]; rockets=[]; letters=[]; flashes=[];
    finished=false; running=true; t0=performance.now(); lastT=0;
    scheduleShow();
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(frame);
  }
  function frame(now){
    if(!running) return;
    var el=(now-t0)/1000;
    while(events.length && events[0].at<=el){ events.shift().fn(); }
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
    // 升空礼花
    for(var r=rockets.length-1;r>=0;r--){
      var ro=rockets[r];
      ro.trail.push({x:ro.x,y:ro.y});
      if(ro.trail.length>10) ro.trail.shift();
      for(var ti=1;ti<ro.trail.length;ti++){
        var aT=ti/ro.trail.length;
        ctx.strokeStyle='rgba(255,224,170,'+(aT*0.65).toFixed(3)+')';
        ctx.lineWidth=aT*2.3;
        ctx.beginPath();ctx.moveTo(ro.trail[ti-1].x,ro.trail[ti-1].y);ctx.lineTo(ro.trail[ti].x,ro.trail[ti].y);ctx.stroke();
      }
      ro.y+=ro.vy; ro.vy+=0.024;
      ctx.fillStyle='#fff8e4';
      ctx.beginPath();ctx.arc(ro.x,ro.y,2.2,0,Math.PI*2);ctx.fill();
      if(ro.y<=ro.target){ burst(ro.x,ro.y,ro.pal,ro.scale); rockets.splice(r,1); }
    }
    // 普通烟花粒子
    for(var s=sparks.length-1;s>=0;s--){
      var sp=sparks[s];
      sp.px=sp.x; sp.py=sp.y;
      sp.x+=sp.vx; sp.y+=sp.vy;
      sp.vx*=0.981; sp.vy*=0.981; sp.vy+=0.018; sp.life++;
      var a=Math.max(0,1-sp.life/sp.max);
      ctx.globalAlpha=a*a;
      ctx.strokeStyle=sp.color; ctx.lineWidth=Math.max(0.5,sp.r*0.9);
      ctx.beginPath();ctx.moveTo(sp.px,sp.py);ctx.lineTo(sp.x,sp.y);ctx.stroke();
      ctx.fillStyle=sp.color;
      ctx.beginPath();ctx.arc(sp.x,sp.y,sp.r*(0.35+0.65*a),0,Math.PI*2);ctx.fill();
      if(sp.split && sp.life===Math.round(sp.max*0.5) && sparks.length<1100){
        sp.split=false;
        for(var k=0;k<5;k++){
          var ka=Math.PI*2*k/5+Math.random()*0.4, ks=0.8+Math.random()*0.9;
          sparks.push({x:sp.x,y:sp.y,px:sp.x,py:sp.y,vx:Math.cos(ka)*ks,vy:Math.sin(ka)*ks,
            life:0,max:24+Math.random()*18,color:k%2?sp.pal[1]:sp.pal[0],r:0.85,split:false,pal:sp.pal});
        }
      }
      if(sp.life>=sp.max) sparks.splice(s,1);
    }
    // 文字粒子
    for(var l=letters.length-1;l>=0;l--){
      var p=letters[l], alpha=1, x=p.x, y=p.y, glow=p.r*2.5, trail=false;
      if(p.mode==='fly'){
        var u=(el-p.born)/p.fly;
        if(u<0) continue;
        if(u>1) u=1;
        // 先顺着烟花冲势散开，再被字形轻轻收拢：前快后慢 + 弧形摆动 + 缩放的光晕
        var e=1-Math.pow(1-u,2.35);
        var settle=Math.pow(1-u,1.75);
        var bloom=Math.pow(1-u,2.6);
        var waveX=Math.sin(u*Math.PI*p.freq+p.seed)*p.amp*settle;
        var waveY=Math.cos(u*Math.PI*p.freq*0.82+p.seed*1.31)*p.amp*0.72*settle;
        x=p.sx+(p.tx-p.sx)*e + p.ox*bloom*0.65 + waveX;
        y=p.sy+(p.ty-p.sy)*e + p.oy*bloom*0.65 + waveY;
        alpha=0.14+0.78*Math.pow(u,0.72);
        glow=p.r*(2.2+1.4*(1-u));
        trail=u>0.03&&u<0.97;
        if(u>=1){ p.mode='hold'; p.heldAt=el; p.x=p.tx; p.y=p.ty; p.px=x; p.py=y; }
      } else if(p.mode==='hold'){
        var breathe=Math.min(1,(el-p.heldAt)/0.9);
        x=p.tx+Math.sin(el*1.7+p.seed)*0.85*breathe;
        y=p.ty+Math.cos(el*1.45+p.seed)*0.85*breathe;
        alpha=0.74+0.26*Math.sin(el*2.15+p.seed);
        glow=p.r*2.35;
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
        glow=p.r*2.4;
        if(alpha<=0){ letters.splice(l,1); continue; }
      }
      if(trail && p.px!==undefined){
        ctx.globalAlpha=alpha*0.32;
        ctx.strokeStyle=p.color; ctx.lineWidth=Math.max(.6,p.r*0.85);
        ctx.beginPath(); ctx.moveTo(p.px,p.py); ctx.lineTo(x,y); ctx.stroke();
      }
      p.px=x; p.py=y;
      ctx.globalAlpha=Math.max(0,alpha*0.24);
      ctx.fillStyle=p.color;
      ctx.beginPath();ctx.arc(x,y,glow,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=alpha;
      ctx.beginPath();ctx.arc(x,y,p.r*(0.88+0.16*Math.min(1,alpha)),0,Math.PI*2);ctx.fill();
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
      spark:sparks[0],letter:letters[0],rocket:rockets[0],W:W,H:H,el:performance.now()-t0};
  }};
})();
