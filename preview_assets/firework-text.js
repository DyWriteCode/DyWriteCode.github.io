/* 烟花文字演出组件：升空 → 花火 → 粒子汇聚成字 → 星雨落幕
   用法：FireworkShow.show({ lines:['钟芯尔','新年快乐'], title:'...', caption:'...', onEnd:fn })
   依赖：无；自带全屏夜幕层，层级低于外观/返回导航按钮。 */
(function(){
  'use strict';
  if(window.FireworkShow) return;
  var overlay=null, canvas=null, ctx=null, hudTitle=null, hudCaption=null,
      btnSkip=null, btnAgain=null, btnClose=null, W=0, H=0, DPR=1;
  var running=false, raf=0, t0=0, lastT=0, hideTimer=0, events=[], sparks=[], rockets=[], letters=[], flashes=[];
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
      at(tt,function(){
        if(grand){
          shell(W*s[0]+(Math.random()-0.5)*30,H*s[1],PALETTES_GRAND[i%PALETTES_GRAND.length],0.9+Math.random()*0.4,i%4===0?'ring':'peony');
        }else{
          shell(W*s[0]+(Math.random()-0.5)*30,H*s[1],PALETTES[i%PALETTES.length],0.8+Math.random()*0.35);
        }
      });
    });
    if(grand){
      // 特别礼物：开场正中一轮双环金菊，两侧各自垂下一道金色柳瀑
      at(0.55,function(){ shell(W*0.5,H*0.24,PALETTES_GRAND[0],1.35,'ring'); });
      at(0.82,function(){ shell(W*0.22,H*0.34,PALETTES_GRAND[1],1.05,'willow'); shell(W*0.78,H*0.34,PALETTES_GRAND[6],1.05,'willow'); });
      at(1.15,function(){ shell(W*0.5,H*0.16,PALETTES_GRAND[7],1.1,'ring'); });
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
          flyDur:0.95+Math.random()*0.55, bend:9+Math.random()*7, bow:(Math.random()-0.5)*14,
          ctrl:false, sx:0, sy:0, vx0:0, vy0:0,
          tw0:Math.random()*6.283,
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
      at(4.2+ci*0.07,function(){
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
    at(5.0,function(){ hudCaption.classList.add('show'); });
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
    events=[]; sparks=[]; rockets=[]; letters=[]; flashes=[];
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
    sparks=[]; rockets=[]; letters=[]; flashes=[];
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
      if(ro.y<=ro.target){
        var bx=ro.x, by=ro.y, bcb=ro.cb, rtype=ro.type;
        rockets.splice(r,1);
        burst(bx,by,ro.pal,ro.scale,rtype);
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
          // 沿一条顺着飞散方向起笔的弧线匀速减到零地滑入字形，不甩尾不回弹
          var age=el-p.seekAt;
          if(!p.ctrl){ p.ctrl=true; p.sx=p.x; p.sy=p.y; p.vx0=p.vx; p.vy0=p.vy; }
          var tp=Math.min(1,age/p.flyDur);
          var u=1-Math.pow(1-tp,3);
          var iu=1-u;
          var cpx=p.sx+p.vx0*p.bend, cpy=p.sy+p.vy0*p.bend+p.bow;
          x=iu*iu*p.sx+2*iu*u*cpx+u*u*p.tx;
          y=iu*iu*p.sy+2*iu*u*cpy+u*u*p.ty;
          alpha=0.4+0.6*Math.min(1,u*1.08);
          glow=p.r*(2.05-0.5*u);
          trail=tp<0.985;
          if(tp>=1){
            p.mode='hold'; p.heldAt=el; p.x=p.tx; p.y=p.ty; p.px=p.tx; p.py=p.ty;
          }else{
            p.x=x; p.y=y;
          }
        }
        x=p.x; y=p.y;
      } else if(p.mode==='hold'){
        x=p.tx; y=p.ty;
        alpha=0.84+0.16*Math.sin(el*2.05+p.tw0);
        glow=p.r*(1.8+0.25*Math.sin(el*1.8+p.seed));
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
      dpr:DPR,degraded:degraded,
      spark:sparks[0],letter:letters[0],rocket:rockets[0],W:W,H:H,el:performance.now()-t0};
  }};
})();
