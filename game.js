"use strict";

const fighters = [
  {id:"goku",name:"Goku",style:"Saiyan",color:"#ff8c4e",glow:"#a34d34"},
  {id:"gojo",name:"Gojo",style:"Limitless",color:"#9ebaff",glow:"#505d9d"},
  {id:"naruto",name:"Naruto",style:"Sage",color:"#ffb24e",glow:"#9c6035"},
  {id:"itachi",name:"Itachi",style:"Illusion",color:"#f06b82",glow:"#78344d"},
  {id:"pain",name:"Pain",style:"Deva",color:"#bd90ff",glow:"#65418e"},
  {id:"jiraiya",name:"Jiraiya",style:"Sannin",color:"#ff887b",glow:"#9c4a4f"},
  {id:"inosuke",name:"Inosuke",style:"Beast",color:"#76d9e9",glow:"#336a83"},
  {id:"vegeta",name:"Vegeta",style:"Ego",color:"#ba92ff",glow:"#65429b"},
  {id:"madara",name:"Madara",style:"Uchiha",color:"#e77968",glow:"#874338"}
];
const arenas = [
  {name:"Sunfall Ridge",sky:["#271b44","#67375c","#e87967","#ffba79"],sun:"#ffd191",far:"#925477",mid:"#603b66",near:"#3b2c50",floor:"#765064",edge:"#30263d",light:"#ff9c69",particle:"#ffd099"},
  {name:"Violet Citadel",sky:["#111b3d","#38305d","#97558e","#d98dab"],sun:"#eec7ff",far:"#655183",mid:"#443966",near:"#272b50",floor:"#514667",edge:"#23233c",light:"#d68bff",particle:"#e4b1ff"},
  {name:"Frost Basin",sky:["#17334a","#345b79","#80a8b5","#d2d9c7"],sun:"#fce7b0",far:"#66889d",mid:"#45677e",near:"#30485e",floor:"#556f7e",edge:"#273b50",light:"#8ce9f1",particle:"#d7fcff"}
];
const $ = id => document.getElementById(id);
const canvas = $("arena"), ctx = canvas.getContext("2d");
const sprites = {};
const poses = ["idle","punch","kick","charge","hit","step","step2"];
let player = 0, rival = 3, selectSide = "p1", mode = "explore", arena = 0;
let state = "menu", soundOn = false, audioCtx, lastTime = 0, elapsed = 0;
let W = 1200, H = 500, backdrop = null, backdropKey = "";
let keys = new Set(), pressed = new Set(), particles = [], shots = [], notices = [], actors = [], round = 1, wins = [0,0], remaining = 60, intro = 0, hitStop = 0, shake = 0, resultAction = "resume";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const rand = (a,b) => a + Math.random()*(b-a);
const sign = n => n < 0 ? -1 : 1;
function seedRandom(seed) {
  return () => { seed = (seed*1664525+1013904223) >>> 0; return seed/4294967296; };
}
for (const f of fighters) {
  sprites[f.id] = {};
  for (const pose of poses) {
    const im = new Image();
    im.src = "public/fighters/"+f.id+"/"+pose+".png";
    sprites[f.id][pose] = im;
    if (pose === "idle") im.addEventListener("load", () => drawPortrait(f.id));
  }
}
function sound(type) {
  if (!soundOn) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime, osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    const data = {select:[440,620,.07,"sine"],start:[230,690,.3,"triangle"],punch:[170,65,.1,"triangle"],kick:[110,42,.16,"triangle"],hit:[90,38,.14,"sawtooth"],special:[250,800,.28,"sine"],guard:[500,230,.09,"triangle"],jump:[220,390,.13,"sine"],end:[360,180,.35,"triangle"]}[type] || [300,400,.08,"sine"];
    osc.type = data[3]; osc.frequency.setValueAtTime(data[0],t); osc.frequency.exponentialRampToValueAtTime(data[1],t+data[2]);
    gain.gain.setValueAtTime(.0001,t); gain.gain.exponentialRampToValueAtTime(.045,t+.012); gain.gain.exponentialRampToValueAtTime(.0001,t+data[2]);
    osc.connect(gain); gain.connect(audioCtx.destination); osc.start(t); osc.stop(t+data[2]+.02);
  } catch (_) {}
}
function drawPortrait(id) {
  const el = document.querySelector('canvas[data-portrait="'+id+'"]');
  const im = sprites[id]?.idle;
  if (!el || !im?.complete || !im.naturalWidth) return;
  const c = el.getContext("2d");
  el.width = 240; el.height = 180;
  c.clearRect(0,0,240,180);
  c.drawImage(im,105,64,190,151,0,0,240,191);
}
function renderRoster() {
  const roster = $("roster");
  roster.innerHTML = "";
  fighters.forEach((f,i) => {
    const b = document.createElement("button");
    b.className = "roster-card"+(i===player?" selected":"")+(i===rival?" rival":"");
    b.setAttribute("aria-label",f.name+(i===player?", player 1":"")+(i===rival?", opponent":""));
    b.innerHTML = '<span class="portrait" style="--glow:'+f.glow+'"><canvas data-portrait="'+f.id+'"></canvas></span>'+
      '<span class="card-info"><strong>'+f.name+'</strong><span class="tag">'+f.style+'</span></span>'+
      (i===player?'<span class="card-flag">P1</span>':i===rival?'<span class="card-flag">CPU</span>':'');
    b.addEventListener("click", () => {
      if (state !== "menu" && state !== "world") return;
      if (selectSide === "p1") { if (i===rival) rival=player; player=i; }
      else { if (i===player) player=rival; rival=i; }
      if(mode==="explore")saveRealm();
      sound("select"); updateMenu(); renderRoster();
    });
    roster.append(b); drawPortrait(f.id);
  });
}
function updateMenu() {
  $("preview-p1").textContent = fighters[player].name;
  $("preview-p2").textContent = fighters[rival].name;
  $("arena-name").textContent = arenas[arena].name;
  $("stage-index").textContent = "ARENA 0"+(arena+1);
  document.querySelectorAll(".side").forEach(b => {
    b.classList.toggle("active",b.dataset.side===selectSide);
    b.setAttribute("aria-pressed",String(b.dataset.side===selectSide));
  });
  document.querySelectorAll(".mode").forEach(b => {
    b.classList.toggle("active",b.dataset.mode===mode);
    b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
  });
  $("start-label").textContent = state==="menu" ? (mode==="training"?"Start training":"Start fight") : "Restart match";
}
document.querySelectorAll(".side").forEach(b => b.addEventListener("click",()=>{ selectSide=b.dataset.side; sound("select"); updateMenu(); }));
document.querySelectorAll(".mode").forEach(b => b.addEventListener("click",()=>{
  mode=b.dataset.mode; selectSide="p1"; toMenu(); sound("select");
}));
$("change-arena").addEventListener("click",()=>{
  if(state!=="menu") return;
  arena=(arena+1)%arenas.length; backdropKey=""; updateMenu(); sound("select");
});
$("sound").addEventListener("click",()=>{
  soundOn=!soundOn; $("sound").setAttribute("aria-pressed",String(soundOn));
  $("sound-label").textContent=soundOn?"Sound on":"Sound off"; if(soundOn) sound("select");
});

// Scenery is painted once per arena and size.
function polygon(c,pts,fill) {
  c.beginPath(); c.moveTo(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length;i++) c.lineTo(pts[i][0],pts[i][1]);
  c.closePath(); c.fillStyle=fill; c.fill();
}
function line(c,x,y,xx,yy,color,width=1) {
  c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function pagoda(c,x,y,s,col) {
  c.save();c.translate(x,y);c.scale(s,s);c.fillStyle=col;
  c.fillRect(-19,-58,38,59); c.fillRect(-13,-91,26,35); c.fillRect(-8,-116,16,28);
  for(const [yy,ww] of [[-52,36],[-88,28],[-115,21]]) {
    polygon(c,[[-ww,yy+4],[-ww*.55,yy-2],[-ww*.24,yy-11],[0,yy-16],[ww*.24,yy-11],[ww*.55,yy-2],[ww,yy+4],[ww*.66,yy+6],[-ww*.66,yy+6]],col);
  }
  line(c,0,-130,0,-116,col,2);
  c.globalAlpha=.35; c.fillStyle="#f8b795";
  for(let yy=-43;yy<-8;yy+=16) {c.fillRect(-10,yy,4,7);c.fillRect(6,yy,4,7);}
  c.restore();
}
function tree(c,x,y,s,col) {
  c.save();c.translate(x,y);c.scale(s,s); c.fillStyle=col;c.fillRect(-1,-24,3,26);
  for(let k=0;k<4;k++){let yy=-12-k*7, ww=12-k*2;polygon(c,[[-ww,yy+4],[0,yy-12],[ww,yy+4]],col);}
  c.restore();
}
function paintBackdrop() {
  const a=arenas[arena], key=arena+":"+W+":"+H;
  if(key===backdropKey && backdrop) return;
  backdropKey=key;
  const b=document.createElement("canvas");b.width=Math.ceil(W);b.height=H;
  const c=b.getContext("2d"), r=seedRandom(370+arena*102);
  let g=c.createLinearGradient(0,0,0,365);
  [0,.37,.73,1].forEach((v,i)=>g.addColorStop(v,a.sky[i]));c.fillStyle=g;c.fillRect(0,0,W,H);
  // Broad light and thin atmospheric bands.
  const sx=W*.5, sy=195, sr=102;
  g=c.createRadialGradient(sx,sy,12,sx,sy,235);g.addColorStop(0,a.light+"99");g.addColorStop(1,a.light+"00");c.fillStyle=g;c.fillRect(0,0,W,380);
  c.save();c.beginPath();c.arc(sx,sy,sr,0,Math.PI*2);c.clip();
  g=c.createLinearGradient(0,sy-sr,0,sy+sr);g.addColorStop(0,a.sun);g.addColorStop(1,a.light);c.fillStyle=g;c.fillRect(sx-sr,sy-sr,sr*2,sr*2);
  c.globalAlpha=.22;
  for(let y=sy+20;y<sy+sr;y+=8) line(c,sx-sr,y,sx+sr,y,a.sky[1],2);
  c.restore();
  c.globalAlpha=.22;
  for(let i=0;i<26;i++) {
    const y=30+r()*230, x=r()*W, len=24+r()*130;
    polygon(c,[[x,y],[x+len*.6,y-2],[x+len,y],[x+len*.2,y+2]],a.sun);
  }
  c.globalAlpha=1;
  // Layered ridgelines, with facets and terraces.
  const layers=[{y:278,amp:70,col:a.far},{y:310,amp:65,col:a.mid},{y:352,amp:52,col:a.near}];
  layers.forEach((l,li)=>{
    const pts=[[0,H]], step=W/(10+li*3);
    for(let x=0;x<W+step;x+=step) {
      const centerDip=1-.55*Math.exp(-Math.pow((x/W-.5)*3,2));
      pts.push([x,l.y-(.25+r()*.85)*l.amp*centerDip]);
    }
    pts.push([W,H]);polygon(c,pts,l.col);
    c.globalAlpha=.18;
    for(let i=2;i<pts.length-2;i++) {
      const p=pts[i], q=pts[i+1];
      polygon(c,[p,[p[0]+(q[0]-p[0])*.38,l.y+18],q],li===0?a.sun:a.edge);
    }
    c.globalAlpha=1;
  });
  // Architecture on the cliffs.
  pagoda(c,W*.105,307,.87,a.near);pagoda(c,W*.17,310,.46,a.near);
  pagoda(c,W*.88,313,1.03,a.near);pagoda(c,W*.94,318,.54,a.near);
  for(let i=0;i<50;i++) {
    let x=r()*W;
    if(x>W*.24 && x<W*.76) continue;
    tree(c,x,333+r()*17,.35+r()*.62,a.near);
  }
  // Foreground stone platform.
  g=c.createLinearGradient(0,340,0,H);g.addColorStop(0,a.floor);g.addColorStop(.45,a.edge);g.addColorStop(1,"#201c30");
  polygon(c,[[0,351],[W*.18,340],[W*.5,338],[W*.82,340],[W,351],[W,H],[0,H]],g);
  c.globalAlpha=.6;
  line(c,0,352,W,352,a.light,2);
  line(c,0,361,W,361,a.floor,2);
  for(let i=-12;i<=12;i++) {
    line(c,W*.5+i*W*.014,341,W*.5+i*W*.105,H,a.floor,1.3);
  }
  for(let y of [369,382,402,430,466,495]) {
    line(c,0,y,W,y,a.floor,1.5);
    for(let x=-40;x<W;x+=78+(y-350)*.4) {
      const off=(Math.floor(y/10)%2)*38;
      line(c,x+off,y,x+off+7,y+6,a.edge,1);
    }
  }
  c.globalAlpha=1;
  // Grain and worn stone flecks.
  for(let i=0;i<Math.min(8000,W*8);i++) {
    const x=r()*W,y=r()*H;
    c.fillStyle=r()>.5?"#ffffff0b":"#110b220f";c.fillRect(x,y,1+r()*2,1);
  }
  g=c.createRadialGradient(W*.5,H*.42,H*.25,W*.5,H*.42,W*.66);
  g.addColorStop(0,"#130d2400");g.addColorStop(1,"#130d2470");c.fillStyle=g;c.fillRect(0,0,W,H);
  backdrop=b;
}
function resize() {
  const rect=canvas.getBoundingClientRect(), dpr=Math.min(devicePixelRatio||1,2);
  if(!rect.width||!rect.height) return;
  canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
  H=500; W=Math.max(mode==="explore"?420:620,Math.round(rect.width/rect.height*H));
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  backdropKey="";
}
new ResizeObserver(resize).observe(canvas);
function drawAir(t) {
  const a=arenas[arena];
  if(reduced) return;
  ctx.save();
  for(let i=0;i<42;i++) {
    let x=((i*137.51+t*(7+(i%4)*3))%(W+30))-15;
    let y=60+((i*71.27-t*(3+i%5))%330+330)%330;
    ctx.globalAlpha=.18+(i%5)*.09;
    ctx.fillStyle=a.particle;ctx.beginPath();ctx.ellipse(x,y,1.1+(i%3)*.45,.7+(i%2)*.4,-.5,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}
function drawFighter(fidx,pose,x,ground,face,scale=1,bob=0,aura=false) {
  const f=fighters[fidx], im=sprites[f.id][pose] || sprites[f.id].idle;
  if(!im?.complete||!im.naturalWidth) return;
  const s=.99*scale, sy=s*1.09, sx=s*1.16;
  ctx.save();
  ctx.globalAlpha=.46;ctx.fillStyle="#150e25";ctx.beginPath();ctx.ellipse(x,ground+2,61*scale,11*scale,0,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=1;
  if(aura) {
    ctx.save();ctx.translate(x,ground-120*scale);
    const g=ctx.createRadialGradient(0,0,20,0,0,120*scale);
    g.addColorStop(0,f.color+"42");g.addColorStop(1,f.color+"00");ctx.fillStyle=g;ctx.fillRect(-130,-160,260,290);
    ctx.strokeStyle=f.color+"77";ctx.lineWidth=2;
    for(let j=0;j<3;j++) {ctx.beginPath();ctx.ellipse(0,0,(48+j*9)*scale,(116+j*6)*scale,.08*j,Math.PI*.85,Math.PI*1.88);ctx.stroke();}
    ctx.restore();
  }
  ctx.translate(x,ground+bob);ctx.scale(face,1);
  ctx.shadowColor=f.color+"99";ctx.shadowBlur=15*scale;
  ctx.drawImage(im,-200*sx,-410*sy,400*sx,480*sy);
  ctx.shadowBlur=0;ctx.restore();
}
function menuScene(t) {
  const g=418;
  const bob=reduced?0:Math.sin(t*2.3)*1.6;
  const sc=Math.min(1.16,W/800*1.16);
  drawFighter(player,"idle",W*.285,g,1,sc,bob,true);
  drawFighter(rival,"idle",W*.715,g,-1,sc,-bob,true);
}
function actor(idx,x,face) {
  return {idx,x,y:0,vy:0,face,hp:100,energy:30,attack:null,attackTime:0,hitTime:0,guard:false,moving:false,aiTime:0,aiMove:0,cool:0};
}
function resetRound() {
  actors=[actor(player,265,1),actor(rival,735,-1)];
  shots=[];particles=[];notices=[];remaining=60;intro=1.35;hitStop=0;shake=0;keys.clear();pressed.clear();
}
function startMatch() {
  if(mode==="explore") {
    if(!realm.inDuel)return;
    ["world-top","world-hint","world-bar","world-keys","world-touch","world-map-overlay","world-dialog"].forEach(id=>$(id).classList.add("hidden"));
    ["arena-bar","fight-keys","fight-note"].forEach(id=>$(id).classList.remove("hidden"));
    $("page-title").innerHTML=realm.arenas[arena].name+'<span>.</span>';
    $("overlay-exit").textContent="Return to world";
  } else $("overlay-exit").textContent="Character select";
  state="fight";round=1;wins=[0,0];resetRound();
  $("hud-p1").textContent=fighters[player].name; $("hud-p2").textContent=fighters[rival].name;
  $("opponent-tag").textContent=mode==="training"?"DUMMY":"CPU";
  $("preview-top").classList.add("hidden");$("vs-mark").classList.add("hidden");$("preview-labels").classList.add("hidden");
  $("hud").classList.remove("hidden");$("pause").classList.remove("hidden");$("overlay").classList.add("hidden");
  $("roster-section").classList.add("hidden");$("touch-controls").classList.remove("hidden");
  $("change-arena").disabled=true; updateMenu();sound("start");
}
function toMenu() {
  leaveRealmUI();
  $("select-side").classList.remove("hidden");
  $("overlay-exit").textContent="Character select";
  state="menu";keys.clear();pressed.clear();shots=[];particles=[];notices=[];
  $("preview-top").classList.remove("hidden");$("vs-mark").classList.remove("hidden");$("preview-labels").classList.remove("hidden");
  ["hud","pause","overlay","touch-controls"].forEach(id=>$(id).classList.add("hidden"));
  $("roster-section").classList.remove("hidden");$("change-arena").disabled=false;updateMenu();
  if(mode==="explore")enterRealm();
  else resize();
}
$("start").addEventListener("click",startMatch);
function showOverlay(kind) {
  $("overlay").classList.remove("hidden");
  if(kind==="pause") {
    $("overlay-kicker").textContent="MATCH PAUSED";$("overlay-title").textContent="Paused";
    $("overlay-text").textContent="Take a moment. Your match is on hold.";
    $("overlay-main").textContent="Resume";resultAction="resume";
  } else {
    $("overlay-kicker").textContent=mode==="training"?"TRAINING COMPLETE":"MATCH COMPLETE";
    $("overlay-title").textContent=kind==="win"?"Victory":kind==="draw"?"Draw":"Defeat";
    $("overlay-text").textContent=mode==="training"?"Training session finished.":wins[0]+" – "+wins[1]+" · "+fighters[player].name+" vs "+fighters[rival].name;
    $("overlay-main").textContent="Play again";resultAction="restart";
  }
}
function togglePause() {
  if(state==="fight") {state="paused";keys.clear();pressed.clear();showOverlay("pause");}
  else if(state==="paused") {state="fight";$("overlay").classList.add("hidden");}
}
$("pause").addEventListener("click",togglePause);
$("overlay-main").addEventListener("click",()=>resultAction==="resume"?togglePause():startMatch());
$("overlay-exit").addEventListener("click",toMenu);
function endRound(winner) {
  if(winner>=0) wins[winner]++;
  if(mode==="training" || wins[0]>=2 || wins[1]>=2) {
    state="end";keys.clear();sound("end");showOverlay(winner===0?"win":winner===1?"loss":"draw");
    if(mode==="explore"&&realm.inDuel&&wins[0]>=2){
      realm.cleared.add(arena);saveRealm();
      $("overlay-text").textContent+=" · Arena cleared";
    }
  } else {
    round++;resetRound();intro=1.8; sound("start");
  }
}
function burst(x,y,color,count=18) {
  for(let i=0;i<count;i++) {
    const a=rand(0,Math.PI*2),v=rand(45,240),life=rand(.22,.58);
    particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life,max:life,color});
  }
}
function notice(text,x,y,color) {notices.push({text,x,y,color,life:.8});}
function attack(a,type) {
  if(a.attack || a.hitTime>0 || a.guard || a.cool>0) return;
  const spec={punch:[.34,.10,9,102],kick:[.51,.18,14,135],special:[.72,.28,19,0]}[type];
  if(type==="special" && a.energy<35) return;
  if(type==="special") a.energy-=35;
  a.attack={type,time:0,duration:spec[0],active:spec[1],damage:spec[2],range:spec[3],fired:false};
  a.attackTime=0;sound(type);
}
function damage(target,amount,dir,source) {
  const blocked=target.guard && target.face===-dir;
  const dealt=blocked?Math.max(1,Math.round(amount*.24)):amount;
  target.hp=Math.max(0,target.hp-dealt);target.hitTime=blocked?.08:.19;target.x=clamp(target.x+dir*(blocked?9:26),40,960);
  target.energy=clamp(target.energy+5,0,100);
  const col=blocked?"#b4ceff":fighters[source.idx].color;
  burst(target.x,target.y+115,col,blocked?10:24);notice(blocked?"GUARD":"−"+dealt,target.x,target.y+162,col);
  shake=blocked?2:5;hitStop=blocked?.025:.055;sound(blocked?"guard":"hit");
}
function thinkAI(a,b,dt) {
  if(mode==="training") {a.guard=false;a.aiMove=0;return;}
  a.aiTime-=dt;
  if(a.aiTime<=0) {
    const dist=Math.abs(a.x-b.x);a.aiTime=rand(.16,.36);a.guard=false;
    if(dist>122) {a.aiMove=sign(b.x-a.x);if(a.energy>=35 && dist<470 && Math.random()<.28){a.aiMove=0;attack(a,"special");}}
    else {
      a.aiMove=Math.random()<.19?-sign(b.x-a.x):0;
      if(b.attack && Math.random()<.44) a.guard=true;
      else attack(a,Math.random()<.42?"kick":"punch");
    }
  }
  a.x=clamp(a.x+a.aiMove*155*dt,40,960);
}
function updateFight(dt) {
  if(intro>0){intro-=dt;return;}
  if(hitStop>0){hitStop-=dt;return;}
  if(mode!=="training") remaining=Math.max(0,remaining-dt);
  const impulses=pressed;pressed=new Set();
  const [p,e]=actors;
  for(let i=0;i<2;i++) {
    const a=actors[i],b=actors[1-i];
    if(!a.attack) a.face=sign(b.x-a.x);
    a.energy=clamp(a.energy+dt*(mode==="training"?15:7),0,100);
    a.hitTime=Math.max(0,a.hitTime-dt);a.cool=Math.max(0,a.cool-dt);
    a.moving=false;
    if(i===0) {
      a.guard=keys.has("ShiftLeft")||keys.has("ShiftRight");
      if(!a.attack && a.hitTime<=0) {
        const move=(keys.has("KeyD")||keys.has("ArrowRight")?1:0)-(keys.has("KeyA")||keys.has("ArrowLeft")?1:0);
        a.moving=move!==0;
        a.x=clamp(a.x+move*(a.guard?100:265)*dt,40,960);
        if((keys.has("KeyW")||keys.has("ArrowUp")||impulses.has("KeyW")||impulses.has("ArrowUp"))&&a.y===0&&!a.guard){a.vy=490;a.y=.1;sound("jump");}
        if(keys.has("KeyJ")||impulses.has("KeyJ")) attack(a,"punch");
        else if(keys.has("KeyK")||impulses.has("KeyK")) attack(a,"kick");
        else if(keys.has("KeyL")||impulses.has("KeyL")) attack(a,"special");
      }
    } else {thinkAI(a,b,dt);a.moving=a.aiMove!==0;}
    if(a.y>0||a.vy>0){a.y+=a.vy*dt;a.vy-=1100*dt;if(a.y<=0){a.y=0;a.vy=0;}}
    if(a.attack) {
      const q=a.attack;q.time+=dt;a.attackTime=q.time;
      if(q.time>=q.active && !q.fired) {
        q.fired=true;
        if(q.type==="special") {
          shots.push({x:a.x+a.face*42,y:a.y+115,v:a.face*610,owner:i,life:1.8});
          burst(a.x+a.face*36,a.y+115,fighters[a.idx].color,12);
        } else if(Math.abs(b.x-a.x)<q.range && (b.x-a.x)*a.face>0 && Math.abs(b.y-a.y)<95) {
          damage(b,q.damage,a.face,a);
        }
      }
      if(q.time>=q.duration){a.attack=null;a.cool=.045;}
    }
  }
  if(Math.abs(p.x-e.x)<48 && Math.abs(p.y-e.y)<70) {
    const d=sign(p.x-e.x);p.x=clamp(p.x+d*40*dt,40,960);e.x=clamp(e.x-d*40*dt,40,960);
  }
  for(const s of shots) {
    s.x+=s.v*dt;s.life-=dt;
    const target=actors[1-s.owner];
    if(s.life>0 && Math.abs(s.x-target.x)<43 && Math.abs(s.y-(target.y+112))<65) {
      damage(target,19,sign(s.v),actors[s.owner]);s.life=0;
    }
  }
  shots=shots.filter(s=>s.life>0 && s.x>0 && s.x<1000);
  if(p.hp<=0 || e.hp<=0 || remaining<=0) {
    if(mode==="training") {e.hp=100;p.hp=100;notice("RESET",e.x,155,"#ffffff");}
    else {const winner=p.hp===e.hp?-1:p.hp>e.hp?0:1;endRound(winner);}
  }
}
function updateEffects(dt) {
  for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy-=260*dt;p.life-=dt;}
  particles=particles.filter(p=>p.life>0);
  for(const n of notices){n.y+=35*dt;n.life-=dt;}
  notices=notices.filter(n=>n.life>0);shake=Math.max(0,shake-dt*35);
}
function screenX(x){return W*(.09+.82*x/1000);}
function screenY(y){return 418-y*.88;}
function fightScene(t) {
  const scale=Math.min(1.08,W/800*1.08);
  const order=[0,1].sort((a,b)=>actors[a].y-actors[b].y);
  for(const i of order) {
    const a=actors[i];
    let pose=a.hitTime>0?"hit":a.attack?(a.attack.type==="special"?"charge":a.attack.type):"idle";
    if(pose==="idle" && a.moving && a.y===0 && !reduced) pose=Math.floor(t*8)%2?"step":"step2";
    const bob=pose==="idle"&&!reduced?Math.sin(t*3+i*2)*1.3:0;
    drawFighter(a.idx,pose,screenX(a.x),418-a.y*.88,a.face,scale,bob,a.attack?.type==="special"||a.guard);
  }
  for(const s of shots) {
    const x=screenX(s.x),y=screenY(s.y),f=fighters[actors[s.owner].idx];
    ctx.save();ctx.translate(x,y);ctx.scale(sign(s.v),1);
    const g=ctx.createRadialGradient(0,0,2,0,0,29);g.addColorStop(0,"#ffffff");g.addColorStop(.28,f.color);g.addColorStop(1,f.color+"00");
    ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(-8,0,38,26,0,0,Math.PI*2);ctx.fill();
    line(ctx,-48,0,-12,0,f.color+"aa",3);ctx.restore();
  }
  for(const p of particles) {
    ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(screenX(p.x),screenY(p.y),2.6,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;
  for(const n of notices) {
    ctx.globalAlpha=clamp(n.life*2,0,1);ctx.font="italic 900 24px Impact, Arial Black, sans-serif";ctx.textAlign="center";
    ctx.strokeStyle="#211329";ctx.lineWidth=4;ctx.strokeText(n.text,screenX(n.x),screenY(n.y));ctx.fillStyle=n.color;ctx.fillText(n.text,screenX(n.x),screenY(n.y));
  }
  ctx.globalAlpha=1;
  if(intro>0) {
    ctx.save();ctx.textAlign="center";ctx.font="italic 900 62px Impact, Arial Black, sans-serif";
    ctx.fillStyle="#fff0d6";ctx.shadowColor="#f6674b";ctx.shadowBlur=22;
    ctx.fillText(intro>.65?(mode==="training"?"TRAINING":"ROUND "+round):"FIGHT!",W/2,225);ctx.restore();
  }
}
function updateHUD() {
  if(!actors.length)return;
  $("hp1").style.width=actors[0].hp+"%";$("hp2").style.width=actors[1].hp+"%";
  $("en1").style.width=actors[0].energy+"%";$("en2").style.width=actors[1].energy+"%";
  $("timer").textContent=mode==="training"?"∞":String(Math.ceil(remaining));
  $("score").textContent=mode==="training"?"":wins[0]+" – "+wins[1];
  $("round-label").textContent=mode==="training"?"TRAINING":"ROUND "+round;
}
function frame(ms) {
  const dt=Math.min(.04,Math.max(0,(ms-(lastTime||ms))/1000));lastTime=ms;elapsed+=dt;
  if(state==="fight"){updateFight(dt);updateEffects(dt);updateHUD();}
  ctx.clearRect(0,0,W,H);
  ctx.save();
  if(shake>0&&!reduced)ctx.translate(rand(-shake,shake),rand(-shake,shake));
  if(state==="world"||state==="worldmap"||state==="worlddialog") {
    if(state==="world")updateRealm(dt);
    drawRealm(elapsed);
  } else {
    if(mode==="explore"&&realm.inDuel)drawRealm(elapsed,true);
    else {paintBackdrop();if(backdrop)ctx.drawImage(backdrop,0,0,W,H);}
    if(state==="menu") menuScene(elapsed); else if(actors.length) fightScene(elapsed);
    if(mode!=="explore")drawAir(elapsed);
  }
  ctx.restore();
  requestAnimationFrame(frame);
}
const gameKeys=new Set(["KeyA","KeyD","KeyW","KeyJ","KeyK","KeyL","ArrowLeft","ArrowRight","ArrowUp","ShiftLeft","ShiftRight"]);
window.addEventListener("keydown",e=>{
  if(worldHandleKey(e))return;
  if(e.code==="Escape" && (state==="fight"||state==="paused")){e.preventDefault();if(!e.repeat)togglePause();return;}
  if(state==="fight" && gameKeys.has(e.code)){e.preventDefault();keys.add(e.code);if(!e.repeat)pressed.add(e.code);}
});
window.addEventListener("keyup",e=>keys.delete(e.code));
window.addEventListener("blur",()=>{keys.clear();pressed.clear();if(state==="fight")togglePause();});
document.querySelectorAll("[data-key]").forEach(b=>{
  const release=e=>{e.preventDefault();keys.delete(b.dataset.key);};
  b.addEventListener("pointerdown",e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);pressed.add(b.dataset.key);});
  b.addEventListener("pointerup",release);b.addEventListener("pointercancel",release);b.addEventListener("lostpointercapture",release);
});
initRealmUI();enterRealm();resize();requestAnimationFrame(frame);
