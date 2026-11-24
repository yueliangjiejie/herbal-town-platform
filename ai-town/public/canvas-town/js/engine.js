/* 药膳小镇 — Canvas 2D 渲染引擎
   基于 pixel-city-walk 架构，适配 AI 生成城市地图 + TCM 主题
   支持 4 城切换：南宁、防城港、桂林、玉林 */
(function(){
  'use strict';

  // 静态资源版本号：构建时由 scripts/stamp-asset-versions.mjs 注入内容 hash。
  // 城市 JSON / npc-spawns 等 fetch 带 ?v=，避免 CDN 24h 缓存导致上线后旧数据不生效。
  // 本地 dev 未 stamp 时为占位符，query 值无害（服务端忽略）。
  const ASSET_V='__ASSET_V__';
  const assetUrl=(p)=>p+(p.includes('?')?'&':'?')+'v='+encodeURIComponent(ASSET_V);

  let city=null,WORLD={w:1216,h:832},zones={},waters=[],walkable=null,tileDim=32,npcSpawns=[],nearNpc=null;
  const sceneContents=new Map();
  const keys=new Set(),visited=new Set(),route=[];

  const worldImage=new Image();
  const ticketImage=new Image();
  const sprite=new Image();

  const canvas=document.querySelector('#game');
  const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
  const overview=document.querySelector('#overview');
  const onboarding=document.querySelector('#onboarding');
  const mapViewport=document.querySelector('#mapViewport');
  const mapCanvas=document.querySelector('#mapCanvas');

  const player={x:608,y:416,dir:'down',frame:1,anim:0,steps:0,moving:false,target:null,path:[],character:'f5'};
  const camera={x:0,y:0,zoom:1.65};
  let currentZone=null,nearScene=null,activeScene=null,playerName='旅行者',guideIndex=0,mapScale=1,mapX=0,mapY=0,mapDrag=null,last=performance.now(),currentCityId='nanning';

  // API 地址：生产环境同源 /api，开发环境可配置
  const servedUnderTown = location.pathname.startsWith('/town/');
  const isLocalDev = location.protocol==='file:' || location.origin.startsWith('http://127.0.0.1:') || location.origin.startsWith('http://localhost:');
  const API_BASE = servedUnderTown ? '' : isLocalDev
    ? (window.TOWN_API_BASE || 'http://127.0.0.1:8000')  // 开发环境指向 FastAPI
    : '';  // 生产环境同源 /api
  // 医馆入口：只使用一次性票据跳转，不保留嵌入页通道
  const CLINIC_ENTRY_URL = servedUnderTown ? '/clinic/' : isLocalDev
    ? (window.CLINIC_FRONTEND_URL || 'http://127.0.0.1:3000')
    : '/clinic/';  // 生产环境同域
  // HTML 转义
  function esc(s){if(!s)return'';return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
  // Toast 轻提示
  let toastTimer=null;
  function toast(msg){const t=$('#toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2400)}
  // 问诊按钮始终由李时珍接诊；区域 NPC 映射保留供后续扩展
  const NPC_MAP={
    'shuyuan':'李时珍','yaoshanguan':'药膳掌柜','baicaoyuan':'老药工',
    'yeshi':'食养师','yaopu':'老药工','jiangbian':'食养师',
    'jyiguan':'经方先生',
  };
  const NPC_ICONS={'李时珍':'📜','老药工':'🌿','食养师':'🍲','经方先生':'🏥','药膳掌柜':'🍳','安全巡检官':'⚠️'};
  const NPC_ROLES={'李时珍':'本草书院主人','老药工':'中药房掌柜','食养师':'药膳美食顾问','经方先生':'经方辨证专家','药膳掌柜':'药膳馆掌柜','安全巡检官':'配伍安全巡检'};
  const NPC_AGENT_IDS={'李时珍':'li-shizhen','老药工':'old-herbalist','食养师':'seasonal-dietitian','经方先生':'clinic-guide','药膳掌柜':'diet-kitchenkeeper','安全巡检官':'safety-inspector'};
  let npcChatHistory=[];

  function session(){try{return {token:localStorage.getItem('token')||'',user:JSON.parse(localStorage.getItem('user')||'null')}}catch{return {token:'',user:null}}}
  function characterFromToken(token){let hash=0;for(const char of token)hash=(hash*31+char.charCodeAt(0))>>>0;return `f${hash%8+1}`}
  function humanSession(){
    const key='herbal-town-human-session';
    try{
      const saved=JSON.parse(localStorage.getItem(key)||'null');
      if(saved&&saved.tokenIdentifier&&saved.name){
        saved.character=saved.character||characterFromToken(saved.tokenIdentifier);
        localStorage.setItem(key,JSON.stringify(saved));
        return saved;
      }
      const id=crypto.randomUUID();
      const created={tokenIdentifier:`browser:${id}`,name:playerName,character:characterFromToken(`browser:${id}`)};
      localStorage.setItem(key,JSON.stringify(created));
      return created;
    }catch{return {name:playerName,character:'f5'}}
  }
  function syncHumanSessionName(name){
    try{const current=humanSession();localStorage.setItem('herbal-town-human-session',JSON.stringify({...current,name}))}catch{}
  }
  function npcHistoryKey(npcName){return `herbal-town:npc-history:${humanSession().tokenIdentifier}:${NPC_AGENT_IDS[npcName]||'li-shizhen'}`}
  function loadNpcHistory(npcName){
    try{const saved=JSON.parse(localStorage.getItem(npcHistoryKey(npcName))||'[]');return Array.isArray(saved)?saved.slice(-6):[]}catch{return []}
  }
  function saveNpcHistory(npcName){
    try{localStorage.setItem(npcHistoryKey(npcName),JSON.stringify(npcChatHistory.slice(-6)))}catch{}
  }
  function clinicAuthUrl(page='login'){
    const base=servedUnderTown?'/clinic':CLINIC_ENTRY_URL.replace(/\/$/,'');
    return `${base}/${page}?redirect=${encodeURIComponent('/town/canvas-town/')}&source=herbal-town`;
  }
  function totalScenes(){return Object.values(zones).reduce((sum,zone)=>sum+(zone.scenes?.length||0),0)}

  /* ---- city loading ---- */
  async function loadCity(path){
    const res=await fetch(assetUrl(path));
    if(!res.ok)throw new Error('city.json '+res.status);
    return res.json();
  }

  async function loadNpcSpawns(cityData){
    if(Array.isArray(cityData.npcSpawns)){
      npcSpawns=cityData.npcSpawns;
      return;
    }
    const res=await fetch(assetUrl('./npc-spawns.json'));
    if(!res.ok)throw new Error('npc-spawns.json '+res.status);
    npcSpawns=await res.json();
  }

  async function loadSceneContents(cityId){
    sceneContents.clear();
    if(isLocalDev&&window.TOWN_CANDIDATE_PREVIEW_URL){
      const res=await fetch(window.TOWN_CANDIDATE_PREVIEW_URL);
      if(!res.ok)throw new Error('candidate content '+res.status);
      const data=await res.json();
      if(data.city_id!==cityId||data.status!=='pending_review')throw new Error('candidate content city/status mismatch');
      (data.items||[]).forEach(item=>sceneContents.set(`${item.zone_id}:${item.scene_index}`,{...item,safety_notice:data.safety_notice}));
      $('#promptLabel').textContent='查看待审手账';
      return;
    }
    try{
      const res=await fetch(`${API_BASE}/api/town/content/${encodeURIComponent(cityId)}`);
      if(!res.ok)return;
      const data=await res.json();
      (data.data?.items||[]).forEach(item=>sceneContents.set(`${item.zone_id}:${item.scene_index}`,item));
    }catch(err){console.warn('已审核采集点暂不可用，仅展示学习场景占位',err)}
  }

  async function consumeMiniProgramEntry(){
    const ticket=new URLSearchParams(location.search).get('ticket');
    if(!ticket||session().token)return;
    try{
      const res=await fetch(`${API_BASE}/api/town/town-entry/consume`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket})});
      if(!res.ok)throw new Error(`ticket ${res.status}`);
      const payload=await res.json();
      const data=payload.data||{};
      if(data.token){localStorage.setItem('token',data.token);if(data.user)localStorage.setItem('user',JSON.stringify(data.user));}
      history.replaceState({},'',location.pathname+location.hash);
    }catch(err){console.warn('小程序入口票据兑换失败，继续游客模式',err);}
  }

  function applyCity(c){
    // 格式兼容：确保必要字段存在
    if(!c||!c.world||!c.zones||!c.assets||!c.theme){
      console.error('city.json 格式不完整，缺少必要字段',c&&c.id);
      const warn=document.querySelector('#serverWarning');
      if(warn)warn.classList.add('open');
      return;
    }
    city=c;WORLD=c.world;zones=c.zones;waters=c.waters||[];
    walkable=c.walkable||null;tileDim=c.tileDim||32;
    player.x=c.player&&c.player.startX||608;player.y=c.player&&c.player.startY||416;
    camera.zoom=c.camera&&c.camera.zoom||1.65;
    // 地图/角色/票根图片必须带内容版本号：否则浏览器/CDN 会继续用 24h 前的旧图
    // （2026-11-24 实测：桂林切换后仍是旧候选地图）。
    worldImage.src=assetUrl(c.assets.map);ticketImage.src=assetUrl(c.assets.ticketBase||c.assets.map);
    sprite.src=assetUrl(c.assets.sprite||'../assets/chinese-town-characters.png');
    player.character=humanSession().character;

    const root=document.documentElement,t=c.theme,set=(k,v)=>root.style.setProperty(k,v);
    set('--map-ratio',String(WORLD.w/WORLD.h));
    set('--ink',t.ink);set('--paper',t.paper);set('--deep',t.deep);
    set('--jade',t.jade);set('--mint',t.mint);set('--gold',t.gold);
    set('--red',t.red);set('--water',t.water);
    const absUrl=p=>new URL(p,document.baseURI).href;
    set('--city-map-url',`url('${absUrl(assetUrl(c.assets.map))}')`);
    set('--sprite-url',`url('${absUrl(assetUrl(c.assets.sprite))}')`);

    const npcSprite=document.querySelector('.npc-sprite');
    if(c.npc.spriteFilter)npcSprite.style.filter=c.npc.spriteFilter;

    document.querySelector('.brandmark').textContent=c.brandmark;
    document.title=`${c.subtitle} · ${c.name}像素世界`;

    const mapImg=mapCanvas.querySelector('img');
    mapImg.src=assetUrl(c.assets.map);mapImg.alt=`${c.name}像素药膳小镇地图`;

    const credit=document.querySelector('.asset-credit');
    if(c.ui.assetCredit)credit.textContent=c.ui.assetCredit;

    $('#currentCityLabel').textContent=`${c.name} · ${window.TOWN_CANDIDATE_PREVIEW_URL&&currentCityId!=='nanning'?'本机预览':'已开放'} ▾`;
    document.querySelectorAll('.city-option').forEach(option=>{
      if(option.dataset.city===currentCityId&&window.TOWN_CANDIDATE_PREVIEW_URL)option.querySelector('small').textContent='本机预览';
    });
    // active city button
    document.querySelectorAll('.city-btn').forEach(b=>{
      b.classList.toggle('active',b.dataset.city===currentCityId);
    });
  }

  /* ---- helpers ---- */
  const $=s=>document.querySelector(s);
  const fmt=(tpl,name)=>tpl.replace(/\{name\}/g,name);
  const themeColor=(k,fallback)=>city?city.theme[k]||fallback:fallback;

  /* ---- progress persistence ---- */
  let saveKey='tcm:nanning';
  function saveProgress(){try{localStorage.setItem(saveKey,JSON.stringify({v:1,name:playerName,visited:[...visited],route:[...route],steps:Math.floor(player.steps)}))}catch(e){}}
  function loadProgress(){try{const raw=localStorage.getItem(saveKey);if(!raw)return null;const s=JSON.parse(raw);return s&&s.v===1&&typeof s.name==='string'?s:null}catch(e){return null}}
  function clearProgress(){try{localStorage.removeItem(saveKey)}catch(e){}}

  /* ---- map transforms ---- */
  function clampMapPosition(){const maxX=Math.max(0,(mapCanvas.offsetWidth*mapScale-mapViewport.clientWidth)/2),maxY=Math.max(0,(mapCanvas.offsetHeight*mapScale-mapViewport.clientHeight)/2);mapX=Math.max(-maxX,Math.min(maxX,mapX));mapY=Math.max(-maxY,Math.min(maxY,mapY))}
  function applyMapTransform(){clampMapPosition();mapCanvas.style.transform=`translate3d(${mapX}px,${mapY}px,0) scale(${mapScale})`;if(city&&city.pins)$('.map-drag-tip').textContent=mapScale>1?city.pins.tipDrag:city.pins.tipZoom}
  function setMapZoom(value){mapScale=Math.max(1,Math.min(2.4,value));if(mapScale===1){mapX=0;mapY=0}applyMapTransform()}
  function resetMapView(){mapScale=1;mapX=0;mapY=0;applyMapTransform()}
  function fit(){const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(r.width*d);canvas.height=Math.round(r.height*d);ctx.setTransform(d,0,0,d,0,0);ctx.imageSmoothingEnabled=false}
  function view(){const w=canvas.clientWidth/camera.zoom,h=canvas.clientHeight/camera.zoom;return{x:Math.max(0,Math.min(WORLD.w-w,camera.x)),y:Math.max(0,Math.min(WORLD.h-h,camera.y)),w,h}}

  /* ---- drawing ---- */
  function drawMarker(s,i){
    const gold=themeColor('gold','#e8b84f'),mint=themeColor('mint','#7dc890'),ink=themeColor('ink','#1a2e1a'),paper=themeColor('paper','#f5f0e0');
    const pulse=1+Math.sin(performance.now()/220+i)*.08;
    ctx.save();ctx.translate(s.x,s.y);ctx.scale(pulse,pulse);
    ctx.fillStyle=visited.has(currentZone+':'+i)?mint:gold;
    ctx.strokeStyle=ink;ctx.lineWidth=3/camera.zoom;
    ctx.beginPath();ctx.arc(0,0,14/camera.zoom,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle=ink;ctx.font=`900 ${13/camera.zoom}px sans-serif`;ctx.textAlign='center';ctx.fillText('✦',0,4/camera.zoom);
    ctx.restore();
    ctx.font=`900 ${10/camera.zoom}px sans-serif`;ctx.textAlign='center';
    const tw=ctx.measureText(s.name).width+12/camera.zoom;
    ctx.fillStyle=paper;ctx.strokeStyle=ink;ctx.lineWidth=2/camera.zoom;
    ctx.fillRect(s.x-tw/2,s.y+18/camera.zoom,tw,20/camera.zoom);
    ctx.strokeRect(s.x-tw/2,s.y+18/camera.zoom,tw,20/camera.zoom);
    ctx.fillStyle=ink;ctx.fillText(s.name,s.x,s.y+32/camera.zoom);
  }

  function atlasFrame(character,dir,frame){
    const index=Math.max(0,Math.min(7,(Number(character?.slice(1))||1)-1));
    const directionRow={down:0,left:1,right:2,up:3}[dir]??0;
    return {sx:index%4*96+frame%3*32,sy:Math.floor(index/4)*128+directionRow*32};
  }

  function drawPlayer(){
    const frame=player.moving?player.frame%3:0;
    const source=atlasFrame(player.character,player.dir,frame);
    const spriteW=46/camera.zoom,spriteH=46/camera.zoom,bob=player.moving&&frame%2===0?-1/camera.zoom:0;
    ctx.save();ctx.translate(Math.round(player.x),Math.round(player.y+bob));
    ctx.fillStyle='rgba(3,12,8,.3)';ctx.beginPath();ctx.ellipse(0,8/camera.zoom,8/camera.zoom,3/camera.zoom,0,0,Math.PI*2);ctx.fill();
    ctx.imageSmoothingEnabled=false;
    if(sprite.complete&&sprite.naturalWidth){
      ctx.drawImage(sprite,source.sx,source.sy,32,32,-spriteW/2,-spriteH+9/camera.zoom,spriteW,spriteH);
    }else{
      // fallback: draw a simple colored rect
      ctx.fillStyle=themeColor('jade','#2d8048');
      ctx.fillRect(-spriteW/2,-spriteH+9/camera.zoom,spriteW,spriteH);
    }
    ctx.restore();
  }

  function drawNpcs(){
    npcSpawns.forEach(npc=>{
      const x=npc.pixelX??npc.x*tileDim+tileDim/2,y=npc.pixelY??npc.y*tileDim+tileDim/2;
      const active=nearNpc===npc;
      ctx.save();ctx.translate(x,y);
      const size=44/camera.zoom,source=atlasFrame(npc.character||'f1','down',Math.floor(performance.now()/450)%3);
      ctx.fillStyle='rgba(3,12,8,.3)';ctx.beginPath();ctx.ellipse(0,8/camera.zoom,8/camera.zoom,3/camera.zoom,0,0,Math.PI*2);ctx.fill();
      if(active){ctx.strokeStyle='#fff2a8';ctx.lineWidth=4/camera.zoom;ctx.beginPath();ctx.arc(0,-10/camera.zoom,24/camera.zoom,0,Math.PI*2);ctx.stroke()}
      if(sprite.complete&&sprite.naturalWidth)ctx.drawImage(sprite,source.sx,source.sy,32,32,-size/2,-size+9/camera.zoom,size,size);
      ctx.textAlign='center';
      ctx.font=`900 ${10/camera.zoom}px sans-serif`;
      const label=`${npc.name} · 可交谈`,tw=ctx.measureText(label).width+12/camera.zoom;
      ctx.fillStyle='#f5f0e0';ctx.fillRect(-tw/2,8/camera.zoom,tw,19/camera.zoom);
      ctx.strokeRect(-tw/2,8/camera.zoom,tw,19/camera.zoom);ctx.fillStyle=themeColor('ink','#1a2e1a');ctx.fillText(label,0,21/camera.zoom);
      ctx.restore();
    });
  }

  function draw(){
    const cw=canvas.clientWidth,ch=canvas.clientHeight;ctx.clearRect(0,0,cw,ch);
    if(!currentZone||!worldImage.complete)return;
    const v=view();ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-v.x,-v.y);
    ctx.drawImage(worldImage,0,0,WORLD.w,WORLD.h);
    ctx.fillStyle='rgba(8,36,23,.05)';ctx.fillRect(0,0,WORLD.w,WORLD.h);
    zones[currentZone].scenes.forEach((s,i)=>drawMarker(s,i));
    drawNpcs();
    drawPlayer();ctx.restore();
  }

  /* ---- collision detection ---- */
  const PLAYER_RADIUS=10;
  function inWater(x,y){
    for(let i=0;i<waters.length;i++){
      const w=waters[i];
      if(x+PLAYER_RADIUS>w.x&&x-PLAYER_RADIUS<w.x+w.w&&y+PLAYER_RADIUS>w.y&&y-PLAYER_RADIUS<w.y+w.h)return true;
    }
    return false;
  }
  function isBlocked(x,y){
    // 1. 水域碰撞
    if(inWater(x,y))return true;
    // 2. walkable 网格碰撞（如果存在）
    if(walkable&&walkable.length>0){
      const col=Math.floor(x/tileDim),row=Math.floor(y/tileDim);
      if(row<0||row>=walkable.length||col<0||col>=(walkable[row]||[]).length)return true;
      return walkable[row][col]===0; // 0 = 不可走
    }
    return false;
  }

  /* ---- BFS 寻路 ---- */
  const gridSize=()=>({cols:walkable?.[0]?.length||0,rows:walkable?.length||0});
  function nearestWalkableTile(x,y){
    if(!walkable||!walkable.length)return{x,y};
    const {cols,rows}=gridSize();
    const gx=Math.floor(x/tileDim),gy=Math.floor(y/tileDim);
    for(let r=0;r<8;r++){
      for(let dy=-r;dy<=r;dy++){
        for(let dx=-r;dx<=r;dx++){
          const nx=gx+dx,ny=gy+dy;
          if(nx>=0&&nx<cols&&ny>=0&&ny<rows&&walkable[ny]&&walkable[ny][nx]===1){
            return{x:nx*tileDim+tileDim/2,y:ny*tileDim+tileDim/2};
          }
        }
      }
    }
    return null;
  }
  function findPath(targetX,targetY){
    if(!walkable||!walkable.length)return null;
    const {cols,rows}=gridSize();
    const start=nearestWalkableTile(player.x,player.y);
    if(!start)return null;
    const target=nearestWalkableTile(targetX,targetY);
    if(!target)return null;
    const sx=Math.floor(start.x/tileDim),sy=Math.floor(start.y/tileDim);
    const tx=Math.floor(target.x/tileDim),ty=Math.floor(target.y/tileDim);
    if(sx===tx&&sy===ty)return[{x:target.x,y:target.y}];
    const startIdx=sy*cols+sx,targetIdx=ty*cols+tx;
    const prev=new Int32Array(cols*rows).fill(-2);
    const queue=[startIdx];
    prev[startIdx]=-1;
    let cursor=0;
    while(cursor<queue.length&&prev[targetIdx]===-2){
      const idx=queue[cursor++],cx=idx%cols,cy=Math.floor(idx/cols);
      for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=cx+dx,ny=cy+dy,next=ny*cols+nx;
        if(nx>=0&&nx<cols&&ny>=0&&ny<rows&&walkable[ny]&&walkable[ny][nx]===1&&prev[next]===-2){
          prev[next]=idx;queue.push(next);
        }
      }
    }
    if(prev[targetIdx]===-2)return null;
    const path=[];
    for(let idx=targetIdx;idx!==-1;idx=prev[idx]){
      path.unshift({x:(idx%cols)*tileDim+tileDim/2,y:Math.floor(idx/cols)*tileDim+tileDim/2});
    }
    return path;
  }
  function setPathTarget(x,y){
    const path=findPath(x,y);
    if(!path||path.length<2){
      toast('附近没有可通行道路');
      return false;
    }
    player.path=path.slice(1); // 跳过起点
    player.target=player.path.shift();
    return true;
  }

  /* ---- zones ---- */
  function nearestZoneId(x,y){return Object.entries(zones).reduce((best,[id,z])=>{const distance=(z.x-x)**2+(z.y-y)**2;return distance<best.distance?{id,distance}:best},{id:null,distance:Infinity}).id}
  function setCurrentZone(id,record=true){if(!id||!zones[id])return;currentZone=id;const z=zones[id];$('#zoneName').textContent=z.name;$('#zoneIcon').textContent=z.icon;if(record&&route.at(-1)!==id){route.push(id);saveProgress()}}
  function enterZone(id){const z=zones[id];if(!z)return;let tx=z.x,ty=z.y;if(isBlocked(tx,ty)){let found=false;for(let r=20;r<200;r+=10){for(let a=0;a<360;a+=45){const rx=tx+Math.cos(a*Math.PI/180)*r,ry=ty+Math.sin(a*Math.PI/180)*r;if(!isBlocked(rx,ry)){tx=rx;ty=ry;found=true;break}}if(found)break}if(!found){console.warn('enterZone: no walkable position found near zone',id,'forcing placement')}}player.x=tx;player.y=ty;player.target=null;player.path=[];if(route.length===0)player.steps=0;player.dir='down';camera.x=tx-canvas.clientWidth/camera.zoom/2;camera.y=ty-canvas.clientHeight/camera.zoom/2;setCurrentZone(id,true);overview.classList.add('hidden');$('#back').hidden=false;$('#finishTrip').hidden=false;canvas.focus();toast(`已进入「${z.name}」`);draw()}
  function showOverview(){overview.classList.remove('hidden');currentZone=null;player.target=null;nearScene=null;$('#back').hidden=true;$('#finishTrip').hidden=route.length===0;if(city&&city.ui){$('#zoneName').textContent=city.ui.zoneWaitName;$('#zoneIcon').textContent=city.ui.zoneWaitIcon}}

  /* ---- update loop ---- */
  function update(dt){
    if(!currentZone)return;
    let dx=0,dy=0;
    if(keys.has('w')||keys.has('arrowup'))dy--;
    if(keys.has('s')||keys.has('arrowdown'))dy++;
    if(keys.has('a')||keys.has('arrowleft'))dx--;
    if(keys.has('d')||keys.has('arrowright'))dx++;
    // 寻路路径跟随
    if(!dx&&!dy&&player.target){
      dx=player.target.x-player.x;dy=player.target.y-player.y;
      if(Math.hypot(dx,dy)<7){
        player.target=player.path.length>0?player.path.shift():null;
        dx=0;dy=0;
      }
    }
    player.moving=!!(dx||dy);
    if(player.moving){
      const beforeX=player.x,beforeY=player.y;
      const len=Math.hypot(dx,dy),dist=Math.min(2.8,dt*.16);
      dx=dx/len*dist;dy=dy/len*dist;
      const nextX=Math.max(24,Math.min(WORLD.w-24,player.x+dx));
      const nextY=Math.max(24,Math.min(WORLD.h-24,player.y+dy));
      if(!isBlocked(nextX,player.y))player.x=nextX;else dx=0;
      if(!isBlocked(player.x,nextY))player.y=nextY;else dy=0;
      player.moving=player.x!==beforeX||player.y!==beforeY;
      if(!player.moving)player.target=null;
      player.steps+=Math.hypot(player.x-beforeX,player.y-beforeY)/3;
      if(player.moving)player.anim+=dt;
      if(player.anim>=105){player.anim%=105;player.frame=(player.frame+1)%4}
      if(Math.abs(dx)>Math.abs(dy))player.dir=dx<0?'left':'right';else if(dy!==0)player.dir=dy<0?'up':'down';
      const nextZone=nearestZoneId(player.x,player.y);
      if(nextZone!==currentZone)setCurrentZone(nextZone,true);
      $('#walkState').textContent=player.moving?'行走中':'站立';$('#steps').textContent=Math.floor(player.steps);$('#frameNo').textContent=player.frame+1;
    }else{
      player.anim=0;player.frame=0;
      $('#walkState').textContent='站立';$('#frameNo').textContent='1';
    }
    const vw=canvas.clientWidth/camera.zoom,vh=canvas.clientHeight/camera.zoom;
    const tx=player.x-vw/2,ty=player.y-vh/2;
    camera.x+=(tx-camera.x)*Math.min(1,dt*.008);
    camera.y+=(ty-camera.y)*Math.min(1,dt*.008);
    detectScene();draw();
  }

  function detectScene(){
    let best=null,min=Infinity;
    zones[currentZone].scenes.forEach((s,i)=>{const d=Math.hypot(player.x-s.x,player.y-s.y);if(d<min){min=d;best=i}});
    nearScene=min<80?best:null;
    nearNpc=null;let npcDistance=Infinity;
    npcSpawns.forEach(npc=>{const x=npc.pixelX??npc.x*tileDim+tileDim/2,y=npc.pixelY??npc.y*tileDim+tileDim/2,d=Math.hypot(player.x-x,player.y-y);if(d<npcDistance){npcDistance=d;nearNpc=npc}});
    if(npcDistance>=92)nearNpc=null;
    $('#prompt').classList.toggle('show',nearScene!==null);
    $('#look').style.opacity=nearScene!==null?'1':'.45';
    $('#npcTalk').textContent=nearNpc?`与${nearNpc.name}交谈`:'查看人物';
  }

  function openScene(i){
    if(i===null||i===undefined||!currentZone)return;
    activeScene=i;const s=zones[currentZone].scenes[i],content=sceneContents.get(`${currentZone}:${i}`);
    const candidate=content?.status==='pending_review';
    const approved=content?.status===2;
    const learningVenue=currentZone==='yaoshanguan'||currentZone==='yeshi';
    $('#storyTitle').textContent=content?.dish_title?content.dish_title:s.name;
    $('#storyKicker').textContent=candidate?'待审内容 · 本机预览':city.ui.storyKicker;
    $('#storyText').textContent=(learningVenue?'文化学习场景，暂无商家入驻。':'')+(content?.summary||'此处内容正在核对来源与事实，审核通过后展示。');
    $('#factA').textContent=currentCityId==='guilin'?'文化依据':'食材 / 来源';
    $('#factAText').textContent=content?(content.ingredients.length?content.ingredients.join('、'):content.source):'尚无已审核内容';
    $('#factB').textContent=currentCityId==='guilin'?'观察与提问':'做法与边界';
    $('#factBText').textContent=content?content.preparation:'内容仍在整理，欢迎继续漫游。';
    // story art: 地图裁剪背景 + 药膳 emoji 插图叠加
    const art=$('#storyArt');
    art.style.backgroundSize='300% auto';
    art.style.backgroundPosition=s.artFocus?.position||`${s.x/WORLD.w*100}% ${s.y/WORLD.h*100}%`;
    art.style.backgroundImage=`var(--city-map-url)`;
    // 添加药膳食材插图（emoji 叠加在地图裁剪上）
    let artOverlay=art.querySelector('.art-emoji');
    if(!artOverlay){
      artOverlay=document.createElement('div');
      artOverlay.className='art-emoji';
      art.appendChild(artOverlay);
    }
    artOverlay.textContent=s.artFocus?.showIcon===false?'':(s.art||'🏥');
    $('#collect').textContent=candidate?'待审核，暂不可收录':visited.has(currentZone+':'+i)?(city&&city.ui?city.ui.collectedLabel:'已收集'):(city&&city.ui?city.ui.collectLabel:'收藏');
    $('#collect').disabled=!approved;

    // 医馆入口：只使用一次性票据跳转
    const clinicBtn=$('#clinicEnter');
    if(s.clinic){
      clinicBtn.hidden=false;
      clinicBtn.textContent=s.clinicLabel||'进入医馆';
      clinicBtn.onclick=async()=>{
        // 调用平台票据签发接口
        const token = localStorage.getItem('token') || '';
        if(!token){
          const base=CLINIC_ENTRY_URL.replace(/\/$/,'');
          const loginUrl=`${base}/login?redirect=${encodeURIComponent('/clinic/entry')}&scene_id=clinic&source=herbal-town`;
          toast('正在前往登录，完成后继续进入医馆');
          setTimeout(()=>{location.href=loginUrl},350);
          return;
        }
        try{
          const res=await fetch(`${API_BASE}/api/town/clinic-entry?scene_id=clinic`,{
            method:'POST',
            headers:{'Authorization':`Bearer ${token}`},
          });
          if(!res.ok)throw new Error('票据签发失败: '+res.status);
          const data=await res.json();
          if(data.data&&data.data.url){
            // 跳转到医馆前端，携带一次性票据
            location.href = data.data.url;
          }
        }catch(err){
          toast('医馆入口暂不可用：'+(err.message||''));
        }
      };
    }else{
      clinicBtn.hidden=true;
    }

    $('#story').classList.add('open');
  }

  /* ---- map pins ---- */
  function buildPins(){
    $('#pins').innerHTML=Object.entries(zones).map(([id,z])=>{
      const vis=route.includes(id)?' visited':'';
      // 标签自动避让：根据 pin 位置选择标签方向
      const xPct=z.x/WORLD.w*100,yPct=z.y/WORLD.h*100;
      let labelDir='right';
      if(xPct>70)labelDir='left';
      else if(yPct<25)labelDir='down';
      else if(yPct>75)labelDir='up';
      return `<button class="pin${vis}" data-zone="${esc(id)}" style="left:${xPct}%;top:${yPct}%"><span>${esc(z.icon)}</span><b class="pin-label-${labelDir}">${esc(z.name)}</b></button>`;
    }).join('');
    document.querySelectorAll('[data-zone]').forEach(b=>b.onclick=()=>enterZone(b.dataset.zone));
  }

  /* ---- postcard ---- */
  function collectedSceneNames(){return [...visited].map(key=>{const [zoneId,index]=key.split(':');return zones[zoneId]?.scenes[Number(index)]?.name}).filter(Boolean)}
  function overlayText(tpl,data){return tpl.replace(/\{(\w+)\}/g,(_,k)=>data[k]??'')}
  function fitText(g,text,font,maxWidth){
    const m=font.match(/(\d+(?:\.\d+)?)px/);if(!m)return font;
    let size=parseFloat(m[1]);g.font=font;
    while(size>10&&g.measureText(text).width>maxWidth){size-=1;g.font=font.replace(/\d+(?:\.\d+)?px/,size+'px')}
    return g.font;
  }
  function drawCardOverlay(g,card,uniqueZones,finds){
    if(!city||!city.postcard||!city.postcard.overlay)return;
    const o=city.postcard.overlay;
    const today=new Date();
    const mm=String(today.getMonth()+1).padStart(2,'0'),dd=String(today.getDate()).padStart(2,'0');
    const data={name:playerName,city:city.name,date:`${today.getFullYear()}-${mm}-${dd}`,mmdd:mm+dd,zones:uniqueZones.length,finds:finds.length,steps:Math.floor(player.steps),route:uniqueZones.map(id=>zones[id].name).join(' → ')};
    if(o.panel){const p=o.panel;g.save();g.fillStyle=p.bg;g.strokeStyle=p.border;g.lineWidth=p.borderWidth||3;if(g.roundRect){g.beginPath();g.roundRect(p.x,p.y,p.w,p.h,p.radius||14);g.fill();g.stroke()}else{g.fillRect(p.x,p.y,p.w,p.h);g.strokeRect(p.x,p.y,p.w,p.h)}g.restore()}
    g.save();g.textAlign='left';g.textBaseline='alphabetic';
    (o.lines||[]).forEach(line=>{const text=overlayText(line.text,data);if(!text.trim())return;g.fillStyle=line.color;if('letterSpacing' in g)g.letterSpacing=line.letterSpacing||'0px';g.font=line.maxWidth?fitText(g,text,line.font,line.maxWidth):line.font;if(line.align)g.textAlign=line.align;else g.textAlign='left';g.fillText(text,line.x,line.y)});
    if('letterSpacing' in g)g.letterSpacing='0px';
    if(o.footer){const f=o.footer;g.fillStyle=f.color;g.font=f.font;g.textAlign=f.align||'center';g.fillText(overlayText(f.text,data),f.x,f.y)}
    g.restore();
  }
  function drawTravelCard(){
    if(!city)return;
    const card=$('#travelCard'),g=card.getContext('2d');
    const uniqueZones=[...new Set(route)].filter(id=>zones[id]),finds=collectedSceneNames();
    g.clearRect(0,0,card.width,card.height);
    if(ticketImage.complete&&ticketImage.naturalWidth){g.drawImage(ticketImage,0,0,card.width,card.height)}else{g.fillStyle='#f5f0e0';g.fillRect(0,0,card.width,card.height);g.fillStyle='#1a2e1a';g.textAlign='center';g.font='800 34px "Microsoft YaHei",sans-serif';g.fillText(city.postcard?city.postcard.loadingText:'加载中...',card.width/2,card.height/2)}
    drawCardOverlay(g,card,uniqueZones,finds);
    const total=totalScenes(),rate=total?Math.round(finds.length/total*100):0;
    const badge=rate===100?'本草全城探索家':rate>=50?'药膳寻味达人':finds.length?'本草初探者':'漫游启程者';
    const palette=['#1f5a45','#9b553b','#496b8a'];
    const accent=palette[finds.join('|').split('').reduce((sum,ch)=>sum+ch.charCodeAt(0),0)%palette.length];
    g.save();g.globalAlpha=.94;g.fillStyle='#fffaf0';g.fillRect(70,675,1460,165);g.globalAlpha=1;g.fillStyle=accent;g.fillRect(70,675,18,165);
    g.fillStyle='#18291f';g.textAlign='left';g.font='800 28px "Microsoft YaHei",sans-serif';g.fillText(`${playerName} · ${badge} · 完成 ${rate}%`,115,720);
    g.font='600 20px "Microsoft YaHei",sans-serif';g.fillStyle='#4b5c53';
    const achievement=finds.length?`本次收录：${finds.slice(0,5).join(' · ')}${finds.length>5?` 等 ${finds.length} 处`:''}`:'尚未收录采集点，继续探索可点亮个人成果';
    fitText(g,achievement,g.font,1370);g.fillText(achievement,115,765);
    g.font='18px "Microsoft YaHei",sans-serif';g.fillText(`走过 ${uniqueZones.length} 个区域 · ${Math.floor(player.steps)} 步 · 每位旅行者的成果独立生成`,115,810);g.restore();
    $('#resultTitle').textContent=fmt(city.ui.resultTitle,playerName);
    $('#resultZones').textContent=uniqueZones.length;
    $('#resultFinds').textContent=finds.length;
    return card;
  }
  async function finishTrip(){keys.clear();saveProgress();if(!ticketImage.complete)await ticketImage.decode().catch(()=>{});drawTravelCard();$('#tripEnd').classList.add('open')}

  /* ---- guide ---- */
  function renderGuide(){
    if(!city||!city.npc||!city.npc.guide)return;
    const g=city.npc.guide[guideIndex];
    $('#guideTitle').textContent=fmt(g.title,playerName);
    $('#guideText').textContent=fmt(g.text,playerName);
    $('#guideProgress').innerHTML=city.npc.guide.map((_,i)=>`<i class="${i<=guideIndex?'active':''}"></i>`).join('');
    $('#guideNext').textContent=guideIndex===city.npc.guide.length-1?city.npc.guideStartLabel:city.npc.guideNextLabel;
  }

  /* ---- events ---- */
  function bindEvents(){
    $('#mapZoomIn').onclick=()=>setMapZoom(mapScale+.35);
    $('#mapZoomOut').onclick=()=>setMapZoom(mapScale-.35);
    $('#mapReset').onclick=resetMapView;

    mapViewport.addEventListener('pointerdown',e=>{if(e.target.closest('.pin,.map-controls'))return;if(mapScale<=1)return;mapDrag={pointerId:e.pointerId,x:e.clientX,y:e.clientY,mapX,mapY};mapCanvas.classList.add('dragging');mapViewport.setPointerCapture?.(e.pointerId)});
    mapViewport.addEventListener('pointermove',e=>{if(!mapDrag||mapDrag.pointerId!==e.pointerId)return;mapX=mapDrag.mapX+e.clientX-mapDrag.x;mapY=mapDrag.mapY+e.clientY-mapDrag.y;applyMapTransform()});
    function endMapDrag(e){if(!mapDrag||e.pointerId!==mapDrag.pointerId)return;mapDrag=null;mapCanvas.classList.remove('dragging')}
    mapViewport.addEventListener('pointerup',endMapDrag);
    mapViewport.addEventListener('pointercancel',endMapDrag);
    mapViewport.addEventListener('wheel',e=>{if(!overview.classList.contains('hidden')){e.preventDefault();setMapZoom(mapScale+(e.deltaY<0?.2:-.2))}},{passive:false});

    addEventListener('keydown',e=>{if(onboarding.classList.contains('open'))return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){keys.add(k);player.target=null;player.path=[];e.preventDefault()}if(k==='e'&&nearScene!==null)openScene(nearScene)});
    addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
    addEventListener('blur',()=>keys.clear());

    canvas.addEventListener('pointerdown',e=>{if(!currentZone)return;const r=canvas.getBoundingClientRect(),v=view(),worldX=v.x+(e.clientX-r.left)/camera.zoom,worldY=v.y+(e.clientY-r.top)/camera.zoom,hitRadius=(innerWidth<=850?32:26)/camera.zoom;let target=null,min=hitRadius;npcSpawns.forEach(npc=>{const x=npc.pixelX??npc.x*tileDim+tileDim/2,y=npc.pixelY??npc.y*tileDim+tileDim/2,d=Math.hypot(worldX-x,worldY-y);if(d<min){min=d;target={type:'npc',npc}}});zones[currentZone].scenes.forEach((scene,index)=>{const d=Math.hypot(worldX-scene.x,worldY-scene.y);if(d<min){min=d;target={type:'scene',index}}});if(target?.type==='npc'){openNpcChat(target.npc.name);return}if(target?.type==='scene'){player.target=null;player.path=[];openScene(target.index);return}// 使用 BFS 寻路
      if(walkable&&walkable.length>0){
        setPathTarget(worldX,worldY);
      }else{
        player.path=[];player.target={x:worldX,y:worldY};
      }
      canvas.focus()});

    document.querySelectorAll('.dpad button').forEach(b=>{const k=b.dataset.key;b.onpointerdown=e=>{e.preventDefault();keys.add(k);player.target=null;player.path=[]};b.onpointerup=b.onpointercancel=b.onpointerleave=()=>keys.delete(k)});

    $('#nameForm').onsubmit=e=>{e.preventDefault();playerName=$('#playerName').value.trim()||'旅行者';syncHumanSessionName(playerName);$('#nameStep').hidden=true;$('#guideStep').hidden=false;$('#playerGreeting').textContent=playerName+city.ui.greetingSuffix;$('#mapWelcome').textContent=fmt(city.ui.mapWaitTitle,playerName);saveProgress();renderGuide()};

    const portraitPhone=matchMedia('(max-width:850px) and (orientation:portrait)');
    function beginMapExperience(){$('#rotateHint').classList.remove('open');if(portraitPhone.matches)setMapZoom(1.5);else resetMapView();setTimeout(()=>{fit();canvas.focus()},80)}
    $('#guideNext').onclick=()=>{if(guideIndex<city.npc.guide.length-1){guideIndex++;renderGuide();return}onboarding.classList.remove('open');if(portraitPhone.matches)$('#rotateHint').classList.add('open');else beginMapExperience()};
    $('#continuePortrait').onclick=beginMapExperience;
    portraitPhone.addEventListener?.('change',e=>{if(!e.matches&&$('#rotateHint').classList.contains('open'))beginMapExperience()});

    $('#back').onclick=showOverview;
    $('#finishTrip').onclick=finishTrip;
    $('#continueTrip').onclick=()=>$('#tripEnd').classList.remove('open');
    $('#tripEnd').onclick=e=>{if(e.target.id==='tripEnd')$('#tripEnd').classList.remove('open')};
    $('#downloadCard').onclick=async()=>{if(!ticketImage.complete)await ticketImage.decode().catch(()=>{});const card=drawTravelCard();card.toBlob(blob=>{const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=`${playerName.replace(/[\\/:*?"<>|]/g,'_')}-${city.postcard.downloadPrefix}.png`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)},'image/png')};
    $('#look').onclick=()=>{if(nearScene!==null)openScene(nearScene)};
    $('#prompt').onclick=()=>{if(nearScene!==null)openScene(nearScene)};
    $('#prompt').style.cursor='pointer';
    $('#close').onclick=()=>$('#story').classList.remove('open');
    $('#story').onclick=e=>{if(e.target.id==='story')$('#story').classList.remove('open')};
    $('#collect').onclick=()=>{if(activeScene===null)return;visited.add(currentZone+':'+activeScene);$('#collect').textContent=city.ui.collectedLabel;saveProgress();toast(`已收录：${zones[currentZone].scenes[activeScene].name}`)};

    // city switcher
    document.querySelectorAll('.city-btn').forEach(b=>{
      b.onclick=()=>{$('#cityPicker').open=false;switchCity(b.dataset.city)};
    });

    // disclaimer dismiss
    const disclaimer=$('#disclaimer');
    $('#disclaimerClose').onclick=()=>{disclaimer.classList.add('hidden')};
    setTimeout(()=>{disclaimer.classList.add('hidden')},8000);

    // NPC chat
    $('#npcTalk').onclick=()=>openNpcChat(nearNpc?.name||'李时珍');
    $('#npcChatClose').onclick=()=>{$('#npcChat').classList.remove('open');canvas.focus()};
    $('#npcChatSend').onclick=sendNpcMessage;
    $('#npcChatInput').addEventListener('keydown',e=>{if(e.key==='Enter')sendNpcMessage()});
    $('#npcChatLookup').onclick=lookupApprovedKnowledge;
    $('#authLogin').onclick=()=>location.href=clinicAuthUrl('login');
    $('#npcLogin').onclick=()=>location.href=clinicAuthUrl('login');
    $('#profileLogin').onclick=()=>location.href=clinicAuthUrl('login');
    $('#profileOpen').onclick=openProfile;
    $('#profileClose').onclick=()=>$('#profilePanel').classList.remove('open');
    $('#profileLogout').onclick=()=>{localStorage.removeItem('token');localStorage.removeItem('user');updateAuthUi();openProfile()};

    addEventListener('resize',()=>{fit();draw();applyMapTransform()});
    fit();showOverview();resetMapView();requestAnimationFrame(loop);
  }

  /* ---- NPC chat ---- */
  function openNpcChat(npcName='李时珍'){
    npcChatHistory=loadNpcHistory(npcName);
    $('#npcChatIcon').textContent=NPC_ICONS[npcName]||'📜';
    $('#npcChatName').textContent=npcName;
    $('#npcChatRole').textContent=NPC_ROLES[npcName]||'';
    const prior=npcChatHistory.map(item=>`<div class="npc-msg ${item.role==='user'?'npc-user':'npc-bot'}">${esc(item.text)}</div>`).join('');
    const previewNotice=window.TOWN_LIVE_NPC_PREVIEW?'<div class="npc-msg npc-bot">本机预览已连接线上问答；发送的文字会传至 healgardens.com。</div>':'';
    $('#npcChatMessages').innerHTML=previewNotice+(prior||`<div class="npc-msg npc-bot">你好，我是${npcName}。${NPC_ROLES[npcName]||'欢迎来到药膳小镇'}。请问你想了解什么？</div>`);
    $('#npcChatSources').innerHTML='';
    $('#npcChatKnowledge').innerHTML='';
    knowledgeResults=[];
    $('#npcAuthHint').hidden=Boolean(session().token);
    $('#npcChat').classList.add('open');
    setTimeout(()=>$('#npcChatInput').focus(),100);
  }

  // 已审核知识检索：与 npc 同场景的知识上下文接口（只出已审核卡），并把学习足迹/成果草稿落库
  let knowledgeResults=[];
  const NPC_SCENE_IDS={'li-shizhen':'classic-school','old-herbalist':'herb-garden','seasonal-dietitian':'food-kitchen','diet-kitchenkeeper':'food-kitchen','clinic-guide':'clinic','safety-inspector':'herb-market'};
  async function lookupApprovedKnowledge(){
    const box=$('#npcChatKnowledge'),npcName=$('#npcChatName').textContent;
    const keyword=[...npcChatHistory].reverse().find(m=>m.role==='user')?.text||'';
    box.innerHTML='<div class="knowledge-item"><small>正在检索已审核知识…</small></div>';
    try{
      const res=await fetch(`${API_BASE}/api/town/knowledge-context?scene_id=${NPC_SCENE_IDS[NPC_AGENT_IDS[npcName]]||'classic-school'}&keyword=${encodeURIComponent(keyword)}`);
      if(!res.ok)throw new Error('knowledge lookup '+res.status);
      const data=(await res.json()).data||{};
      const items=(data.items||[]).slice(0,3);
      knowledgeResults=items;
      if(!items.length){box.innerHTML=`<div class="knowledge-item"><small>${esc(data.notice||'未找到匹配的已审核知识。')}</small></div>`;return;}
      const loggedIn=Boolean(session().token);
      box.innerHTML=`<div class="knowledge-item"><small>${esc(data.notice||'以下内容仅来自已审核知识，用于文化学习，不构成诊断或用药建议。')}</small></div>`+items.map((item,i)=>`<div class="knowledge-item"><b>${esc(item.title)}</b><br>${esc(item.summary||'')}<br><small>来源：${esc(item.source||'未标注来源')}${loggedIn?` · <button class="knowledge-save" data-index="${i}">生成学习成果草稿</button>`:' · 登录后可保存学习足迹并生成成果草稿'}</small></div>`).join('');
      if(!loggedIn)return;
      // 查阅即记学习足迹：只保存知识标题与来源，不保存原始提问（健康资料不入 NPC 记忆）
      fetch(`${API_BASE}/api/town/learning-records`,{method:'POST',headers:{'Authorization':`Bearer ${session().token}`,'Content-Type':'application/json'},body:JSON.stringify({city_id:currentCityId,npc_name:npcName,knowledge_titles:items.map(i=>i.title),sources:items.map(i=>i.source||'未标注来源')})}).catch(()=>{});
      box.querySelectorAll('.knowledge-save').forEach(btn=>{btn.onclick=async()=>{
        const item=knowledgeResults[Number(btn.dataset.index)];
        if(!item)return;
        btn.disabled=true;btn.textContent='保存中…';
        try{
          const res=await fetch(`${API_BASE}/api/town/learning-records/knowledge-output-candidates`,{method:'POST',headers:{'Authorization':`Bearer ${session().token}`,'Content-Type':'application/json'},body:JSON.stringify({city_id:currentCityId,npc_name:npcName,title:`「${item.title}」学习小结`,output_text:`${item.title}\n${item.summary||''}\n来源：${item.source||'未标注来源'}\n学习场景：在${city.name}像素小镇与${npcName}交谈后检索到本知识卡，整理为个人学习成果草稿。`,knowledge_ids:[item.id]})});
          if(!res.ok)throw new Error('candidate save '+res.status);
          btn.textContent='已存为成果草稿，可在"我的小镇"查看';
        }catch{btn.disabled=false;btn.textContent='保存失败，请重试';}
      };});
    }catch{box.innerHTML='<div class="knowledge-item"><small>检索失败，请稍后重试。</small></div>'}
  }

  async function sendNpcMessage(){
    const input=$('#npcChatInput');
    const msg=input.value.trim();
    if(!msg)return;
    const npcName=$('#npcChatName').textContent;
    const messages=$('#npcChatMessages');
    // user message
    messages.insertAdjacentHTML('beforeend',`<div class="npc-msg npc-user">${esc(msg)}</div>`);
    input.value='';
    // loading
    const loadingId='loading-'+Date.now();
    messages.insertAdjacentHTML('beforeend',`<div id="${loadingId}" class="npc-msg npc-bot npc-loading">${npcName}正在查阅典籍...</div>`);
    messages.scrollTop=messages.scrollHeight;

    try{
      let reply='',refs=[];
      const token = localStorage.getItem('token') || '';
      const res=await fetch(`${API_BASE}/api/town/npc-chat`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({npc_id:NPC_AGENT_IDS[npcName]||'li-shizhen',message:msg,history:npcChatHistory.slice(-6)})});
      if(!res.ok)throw new Error('NPC chat API error: '+res.status);
      const data=(await res.json()).data||{};
      reply=data.reply||'暂时没有可展示的回答。';
      refs=data.sources||[];
      if(token&&data.knowledge_titles?.length){
        await fetch(`${API_BASE}/api/town/learning-records`,{method:'POST',headers:{'Authorization':`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({city_id:currentCityId,npc_name:npcName,knowledge_titles:data.knowledge_titles,sources:refs})});
      }
      npcChatHistory.push({role:'user',text:msg},{role:'assistant',text:reply});
      npcChatHistory=npcChatHistory.slice(-6);
      saveNpcHistory(npcName);

      const loading=document.getElementById(loadingId);
      if(loading)loading.remove();
      messages.insertAdjacentHTML('beforeend',`<div class="npc-msg npc-bot">${esc(reply)}</div>`);
      // show sources
      if(refs&&refs.length>0){
        const refHtml=refs.filter(r=>r&&r.trim()).map(r=>esc(r)).join('<br>');
        $('#npcChatSources').innerHTML=`<b>来源参考:</b><br>${refHtml}`;
      }else{
        $('#npcChatSources').innerHTML='';
      }
    }catch(err){
      console.warn('NPC 已审核知识查询失败',err);
      const loading=document.getElementById(loadingId);
      if(loading)loading.remove();
      messages.insertAdjacentHTML('beforeend',`<div class="npc-msg npc-bot">暂时无法查阅已审核知识，请稍后重试。</div>`);
    }
    messages.scrollTop=messages.scrollHeight;
  }

  function updateAuthUi(){
    const s=session();$('#authLogin').hidden=Boolean(s.token);$('#profileOpen').hidden=!s.token;
    $('#profileOpen').textContent=s.user?.real_name?`${s.user.real_name} · 我的小镇`:'我的小镇';
  }

  async function openProfile(){
    const s=session(),finds=collectedSceneNames(),total=totalScenes();
    $('#profileName').textContent=s.user?.real_name?`${s.user.real_name}的小镇档案`:`${playerName}的小镇档案`;
    $('#profileFinds').textContent=finds.length;$('#profileRate').textContent=(total?Math.round(finds.length/total*100):0)+'%';$('#profileSteps').textContent=Math.floor(player.steps);
    $('#profileLogin').hidden=Boolean(s.token);$('#profileLogout').hidden=!s.token;
    loadSeasonalCard();
    const box=$('#learningRecords');
    if(!s.token)box.textContent='登录后可检索已审核知识，并在这里查看学习记录。';
    else try{
      box.textContent='正在加载学习记录…';
      const res=await fetch(`${API_BASE}/api/town/learning-records`,{headers:{'Authorization':`Bearer ${s.token}`}}),data=await res.json(),items=data.data?.items||[];
      box.innerHTML=items.length?items.map(item=>`<div class="learning-record"><b>${esc(item.npc_name)}</b> · ${esc(item.knowledge_titles.join('、'))}<br><small>${esc(item.created_at.replace('T',' ').slice(0,16))}</small></div>`).join(''):'还没有 NPC 学习记录。与人物交谈并检索到知识卡后，会自动记在这里。';
    }catch{box.textContent='学习记录暂时无法加载，请检查服务后重试。'}
    // 学习成果（草稿→审核）：只展示服务端已核验的成果与状态链，不在前端保存任何个人健康资料
    const outputs=$('#outputCandidates');
    if(!s.token)outputs.textContent='登录后可查看学习成果与审核状态。';
    else try{
      outputs.textContent='正在加载学习成果…';
      const ores=await fetch(`${API_BASE}/api/town/learning-records/knowledge-output-candidates`,{headers:{'Authorization':`Bearer ${s.token}`}}),odata=await ores.json(),oitems=odata.data?.items||[];
      outputs.innerHTML=oitems.length?oitems.map(item=>`<div class="learning-record"><b>${esc(item.title)}</b> · ${esc(item.status_label||'草稿')}<br>${esc((item.source_titles||[]).join('、')||'未标注来源')}<br><small>${esc(item.created_at.replace('T',' ').slice(0,16))} · 成果草稿仅自己可见，审核通过后才进入知识库</small>${item.status===0?`<br><button class="candidate-submit" data-id="${item.id}">提交运营审核</button>`:''}</div>`).join(''):'还没有学习成果草稿。成果会由学习整理流程先生成草稿并附知识来源，审核通过后才进入知识库。';
      outputs.querySelectorAll('.candidate-submit').forEach(btn=>{btn.onclick=async()=>{
        btn.disabled=true;btn.textContent='提交中…';
        try{
          const res=await fetch(`${API_BASE}/api/town/learning-records/knowledge-output-candidates/${btn.dataset.id}/submit`,{method:'POST',headers:{'Authorization':`Bearer ${s.token}`}});
          if(!res.ok)throw new Error('submit '+res.status);
          btn.textContent='已提交运营审核';
        }catch{btn.disabled=false;btn.textContent='提交失败，请重试';}
      };});
    }catch{outputs.textContent='学习成果暂时无法加载，请稍后重试。'}
    $('#profilePanel').classList.add('open');
  }

  /* ---- 当前节气当令推荐（仅展示后端已审核卡；无卡时展示降级说明） ---- */
  let solarInfo=null;
  async function loadSeasonalCard(){
    const box=$('#profileSeasonal');
    try{
      if(!solarInfo){
        const res=await fetch(`${API_BASE}/api/town/public/solar-term`);
        if(!res.ok)throw new Error('solar '+res.status);
        solarInfo=(await res.json()).data||{};
      }
      const card=solarInfo.seasonal_card;
      if(card){
        box.innerHTML=`<div class="learning-record"><b>${esc(card.title)}</b><br>${esc(card.summary||'')}${card.foods&&card.foods.length?`<br>当令食材：${esc(card.foods.join('、'))}`:''}${card.dish_name?`<br>家常做法：${esc(card.dish_name)}`:''}<br><small>${esc(card.safety_notice||'文化学习参考，不构成诊断或处方建议。')}</small>${card.page_url?`<br><a href="${esc(card.page_url)}" target="_blank" rel="noopener">阅读完整卡片 ›</a>`:''}</div>`;
      }else{
        box.textContent=solarInfo.seasonal_notice||'当前节气的当令食养卡整理中，审核通过后在此展示。';
      }
    }catch{box.textContent='节气信息暂时无法加载，请稍后重试。'}
  }

  function loop(now){const dt=Math.min(32,now-last);last=now;update(dt);requestAnimationFrame(loop)}

  /* ---- city switching ---- */
  const publishedCities=new Set(['nanning','guilin','fangchenggang','yulin']);
  let switching=false;
  async function switchCity(cityId){
    if(!publishedCities.has(cityId)){
      toast('该城市正在进行版权、事实与运营审核，暂未开放');
      return;
    }
    if(cityId===currentCityId||switching)return;
    switching=true;
    // 禁用所有城市按钮，防止重复点击
    document.querySelectorAll('.city-btn').forEach(b=>b.disabled=true);
    currentCityId=cityId;
    // reset state
    keys.clear();visited.clear();route.length=0;
    currentZone=null;nearScene=null;activeScene=null;guideIndex=0;
    mapScale=1;mapX=0;mapY=0;
    saveKey=`tcm:${cityId}`;
    try{
      const c=await loadCity(`./cities/${cityId}.json`);
      applyCity(c);
      // 检查 applyCity 是否成功设置了 city
      if(!city){
        console.error('applyCity failed for',cityId);
        toast('城市数据加载失败');
        currentCityId=cityId==='nanning'?'fangchenggang':'nanning';
        return;
      }
      await Promise.all([loadNpcSpawns(c),loadSceneContents(cityId)]);
      const ui=c.ui;
      $('#playerGreeting').textContent=`一个像素${c.name}药膳小镇`;
      $('#mapWaitKicker').textContent=ui.mapWaitKicker;
      $('#mapWelcome').textContent=fmt(ui.mapWaitTitle,'旅行者');
      $('#mapWaitHint').textContent=ui.mapWaitHint;
      $('#npcName').textContent=c.npc.name;
      $('#npcRole').textContent=c.npc.role;
      $('#welcomeKicker').textContent=c.npc.welcome.kicker;
      $('#welcomeTitle').textContent=c.npc.welcome.title;
      $('#welcomeText').textContent=c.npc.welcome.text;
      $('#playerName').placeholder=c.npc.welcome.inputPlaceholder;
      $('#nameSubmit').textContent=c.npc.welcome.submitLabel;
      $('#storyKicker').textContent=ui.storyKicker;
      $('#finishTrip').textContent=ui.finishLabel;
      $('#back').textContent=ui.backLabel;
      $('#look').textContent=ui.lookLabel;
      $('#collect').textContent=ui.collectLabel;
      $('#close').textContent=ui.continueLabel;
      $('#continueTrip').textContent=ui.continueTripLabel;
      $('#downloadCard').textContent=ui.downloadLabel;
      $('#resultKicker').textContent=ui.resultKicker;
      $('#resultDesc').textContent=ui.resultDesc;
      $('#statZonesLabel').textContent=ui.statZonesLabel;
      $('#statFindsLabel').textContent=ui.statFindsLabel;
      $('#promptLabel').textContent=ui.promptLabel;
      $('#rotateKicker').textContent=ui.rotateKicker;
      $('#rotateTitle').textContent=ui.rotateTitle;
      $('#rotateText').textContent=ui.rotateText;
      $('#continuePortrait').textContent=ui.rotateButton;

      const saved=loadProgress();
      if(saved){
        playerName=saved.name;
        (saved.visited||[]).forEach(k=>typeof k==='string'&&visited.add(k));
        (saved.route||[]).forEach(id=>{if(zones[id]&&route.at(-1)!==id)route.push(id)});
        player.steps=saved.steps||0;
        $('#steps').textContent=Math.floor(player.steps);
        $('#playerGreeting').textContent=playerName+ui.greetingSuffix;
        $('#mapWelcome').textContent=fmt(ui.mapWaitTitle,playerName);
        onboarding.classList.remove('open');
        $('#resetTrip').hidden=false;
      }else{
        $('#nameStep').hidden=false;
        $('#guideStep').hidden=true;
        onboarding.classList.add('open');
        $('#resetTrip').hidden=true;
        setTimeout(()=>$('#playerName').focus(),120);
      }

      buildPins();
      showOverview();
      fit();draw();resetMapView();
    }catch(err){
      console.error('Failed to switch city:',err);
      toast('切换城市失败：'+(err.message||'未知错误'));
    }finally{
      switching=false;
      document.querySelectorAll('.city-btn').forEach(b=>b.disabled=false);
    }
  }

  /* ---- bootstrap ---- */
  async function init(){
    await consumeMiniProgramEntry();
    const params=new URLSearchParams(location.search);
    currentCityId=params.get('city')||'nanning';
    if(!publishedCities.has(currentCityId)){
      currentCityId='nanning';
      toast('所选城市尚未通过发布审核，已为你打开南宁');
    }
    try{
      const c=await loadCity(`./cities/${currentCityId}.json`);
      applyCity(c);
      await Promise.all([loadNpcSpawns(c),loadSceneContents(currentCityId)]);
      const ui=c.ui;
      $('#playerGreeting').textContent=`一个像素${c.name}药膳小镇`;
      $('#mapWaitKicker').textContent=ui.mapWaitKicker;
      $('#mapWelcome').textContent=fmt(ui.mapWaitTitle,'旅行者');
      $('#mapWaitHint').textContent=ui.mapWaitHint;
      $('#npcName').textContent=c.npc.name;
      $('#npcRole').textContent=c.npc.role;
      $('#welcomeKicker').textContent=c.npc.welcome.kicker;
      $('#welcomeTitle').textContent=c.npc.welcome.title;
      $('#welcomeText').textContent=c.npc.welcome.text;
      $('#playerName').placeholder=c.npc.welcome.inputPlaceholder;
      $('#nameSubmit').textContent=c.npc.welcome.submitLabel;
      $('#storyKicker').textContent=ui.storyKicker;
      $('#finishTrip').textContent=ui.finishLabel;
      $('#back').textContent=ui.backLabel;
      $('#look').textContent=ui.lookLabel;
      $('#collect').textContent=ui.collectLabel;
      $('#close').textContent=ui.continueLabel;
      $('#continueTrip').textContent=ui.continueTripLabel;
      $('#downloadCard').textContent=ui.downloadLabel;
      $('#resultKicker').textContent=ui.resultKicker;
      $('#resultDesc').textContent=ui.resultDesc;
      $('#statZonesLabel').textContent=ui.statZonesLabel;
      $('#statFindsLabel').textContent=ui.statFindsLabel;
      $('#promptLabel').textContent=ui.promptLabel;
      $('#rotateKicker').textContent=ui.rotateKicker;
      $('#rotateTitle').textContent=ui.rotateTitle;
      $('#rotateText').textContent=ui.rotateText;
      $('#continuePortrait').textContent=ui.rotateButton;

      saveKey=`tcm:${currentCityId}`;

      const resetBtn=$('#resetTrip');
      if(resetBtn){resetBtn.textContent=ui.resetLabel||resetBtn.textContent;resetBtn.onclick=()=>{clearProgress();location.reload()}}

      const saved=loadProgress();
      if(saved){
        playerName=saved.name;
        (saved.visited||[]).forEach(k=>typeof k==='string'&&visited.add(k));
        (saved.route||[]).forEach(id=>{if(zones[id]&&route.at(-1)!==id)route.push(id)});
        player.steps=saved.steps||0;
        $('#steps').textContent=Math.floor(player.steps);
        $('#playerGreeting').textContent=playerName+ui.greetingSuffix;
        $('#mapWelcome').textContent=fmt(ui.mapWaitTitle,playerName);
        onboarding.classList.remove('open');
        if(resetBtn)resetBtn.hidden=false;
      }

      buildPins();
      bindEvents();
      updateAuthUi();
      if(saved){
        if(matchMedia('(max-width:850px) and (orientation:portrait)').matches)setMapZoom(1.5);
      }else{
        setTimeout(()=>$('#playerName').focus(),120);
      }
    }catch(err){
      const warn=document.querySelector('#serverWarning');
      if(warn)warn.classList.add('open');
      console.error('Failed to load city.json:',err);
    }
  }

  init();
})();
