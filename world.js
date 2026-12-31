"use strict";

// World coordinates use x for east and z for south.
const realm = {
  width:3600, depth:2300, x:680, z:760, facing:1, inDuel:false, moving:false,
  bridges:[750,1850,2950],
  arenas:[
    {name:"Sunfall Arena",x:1450,z:1770,theme:0},
    {name:"Violet Citadel",x:2940,z:1650,theme:1},
    {name:"Frost Basin",x:2820,z:560,theme:2}
  ],
  notice:{x:690,z:790}, objects:[], grass:[], patches:[], paths:[], nearest:null, zoom:1, cleared:new Set(), restored:false, saveTime:0
};
const riverAt = x => 1110 + 145*Math.sin(x/440) + 75*Math.sin(x/205);
const worldDistance = (x,z,xx,zz) => Math.hypot(x-xx,z-zz);
function buildRealm() {
  const r=seedRandom(41983);
  const homes=[
    [350,520,122,58],[510,480,138,67],[680,485,124,61],[850,500,130,63],
    [1000,560,115,56],[420,690,135,67],[550,635,112,55],[835,665,128,60],
    [1000,750,126,65],[360,855,115,54]
  ];
  for(const [x,z,w,h] of homes) realm.objects.push({kind:"house",x,z,w,h});
  for(const [x,z] of [[260,620],[300,755],[465,410],[775,430],[920,435],[1100,650],[1090,830],[470,825],[925,870]]) {
    realm.objects.push({kind:"blossom",x,z,s:.85+r()*.35});
  }
  realm.objects.push({kind:"notice",...realm.notice});
  realm.objects.push({kind:"mountain",x:2420,z:195,s:1.1});
  realm.objects.push({kind:"mountain",x:3150,z:165,s:.78});
  for(const a of realm.arenas) realm.objects.push({kind:"gate",x:a.x,z:a.z+230,theme:a.theme});
  for(let i=0;i<300;i++) {
    const x=40+r()*(realm.width-80),z=130+r()*(realm.depth-180);
    if(Math.abs(z-riverAt(x))<145 || (x>190&&x<1170&&z>340&&z<950))continue;
    if(realm.arenas.some(a=>worldDistance(x,z,a.x,a.z)<430))continue;
    if(realm.bridges.some(b=>Math.abs(x-b)<90&&Math.abs(z-riverAt(b))<270))continue;
    realm.objects.push({kind:r()<.12?"blossom":"pine",x,z,s:.65+r()*.75});
  }
  for(let i=0;i<6200;i++) realm.grass.push({x:r()*realm.width,z:r()*realm.depth,k:r(),s:.55+r()*.8});
  for(let i=0;i<260;i++) {
    const frost=i<150;
    realm.patches.push({x:2050+r()*1510,z:frost?70+r()*740:1320+r()*920,
      w:24+r()*75,d:17+r()*45,frost,k:r()});
  }
  realm.paths=[
    [[0,760],[350,745],[680,760],[1030,810],[1340,920],[1850,riverAt(1850)-155],[2260,740],[2820,560]],
    [[680,760],[730,950],[750,riverAt(750)-140],[750,riverAt(750)+145],[960,1500],[1450,1770]],
    [[1340,920],[1600,1000],[1850,riverAt(1850)-135],[1850,riverAt(1850)+145],[2100,1500],[2520,1630],[2940,1650]],
    [[2260,740],[2600,800],[2950,riverAt(2950)-140],[2950,riverAt(2950)+140],[2940,1650]],
    [[2260,740],[2380,440],[2420,230]]
  ];
  const nearTrail=(x,z,path)=>{
    for(let i=1;i<path.length;i++){
      const [ax,az]=path[i-1],[bx,bz]=path[i],dx=bx-ax,dz=bz-az;
      const t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1);
      if(worldDistance(x,z,ax+t*dx,az+t*dz)<65)return true;
    }
    return false;
  };
  realm.objects=realm.objects.filter(o=>!["pine","blossom"].includes(o.kind)||!realm.paths.some(path=>nearTrail(o.x,o.z,path)));
}
function worldProjection(cx,cz,anchor,zoom) {
  return {cx,cz,anchor,zoom,
    x:x=>W/2+(x-cx)*zoom,
    y:z=>anchor+(z-cz)*.62*zoom
  };
}
function worldSky(p,t) {
  const palette=p.theme===0?["#392b50","#a76571","#ffd09a"]:p.theme===1?["#27264e","#765e94","#e3acd6"]:p.theme===2?["#254765","#789cab","#e0ebd1"]:["#253a61","#7e829d","#ffd3a0"];
  let g=ctx.createLinearGradient(0,0,0,185);
  g.addColorStop(0,palette[0]);g.addColorStop(.55,palette[1]);g.addColorStop(1,palette[2]);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  const sunX=W*.76-(p.cx-680)*.018;
  g=ctx.createRadialGradient(sunX,70,8,sunX,70,100);
  g.addColorStop(0,"#fff1c4aa");g.addColorStop(1,"#fff1c400");
  ctx.fillStyle=g;ctx.fillRect(sunX-105,0,210,175);
  ctx.fillStyle="#ffe5b3";ctx.beginPath();ctx.arc(sunX,70,24,0,Math.PI*2);ctx.fill();
  ctx.globalAlpha=.32;
  for(let i=0;i<8;i++){
    const x=((i*197-p.cx*.04)%(W+120)+W+120)%(W+120)-60,y=18+(i*29)%66;
    polygon(ctx,[[x,y],[x+34,y-3],[x+75,y-1],[x+105,y+2],[x+20,y+3]],"#fff1dc");
  }
  ctx.globalAlpha=1;
  for(let layer=0;layer<3;layer++) {
    const col=["#8694a7","#697e92","#536f79"][layer], base=118+layer*12;
    const points=[[0,190]], step=65-layer*10, shift=(p.cx*(.025+layer*.025))%step;
    for(let x=-step-shift;x<W+step;x+=step) {
      const n=Math.abs(Math.sin((x+shift)*.029+layer*5)*Math.cos((x+shift)*.012+2));
      points.push([x,base-(.2+n)*[66,42,26][layer]]);
    }
    points.push([W,190]);polygon(ctx,points,col);
    ctx.globalAlpha=.24;
    for(let i=2;i<points.length-2;i++) {
      const a=points[i],b=points[i+1];
      polygon(ctx,[a,[(a[0]+b[0])*.5,base+6],b],layer===0?"#e7c1b3":"#334f62");
    }
    ctx.globalAlpha=1;
  }
}
function worldGround(p,t) {
  let g=ctx.createLinearGradient(0,130,0,H);
  const ground=p.theme===0?["#9b8467","#947750","#604f3c"]:p.theme===1?["#807298","#6e6584","#474661"]:p.theme===2?["#a4b9ba","#829fa3","#536d78"]:["#708c76","#65875d","#385e49"];
  g.addColorStop(0,ground[0]);g.addColorStop(.35,ground[1]);g.addColorStop(1,ground[2]);
  ctx.fillStyle=g;ctx.fillRect(0,140,W,H-140);
  ctx.save();ctx.beginPath();ctx.rect(0,140,W,H-140);ctx.clip();
  for(const a of realm.patches){
    const x=p.x(a.x),y=p.y(a.z),w=a.w*p.zoom,h=a.d*.62*p.zoom;
    if(x<-w||x>W+w||y<140-h||y>H+h)continue;
    ctx.fillStyle=a.frost?(a.k>.5?"#b3c7bf":"#9fb8ae"):(a.k>.5?"#77648b":"#665777");
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fill();
    if(a.frost){ctx.fillStyle="#d7dfce88";ctx.beginPath();ctx.ellipse(x-w*.15,y-h*.16,w*.65,h*.5,0,0,Math.PI*2);ctx.fill();}
  }
  // Small, world-anchored strokes keep the ground stable as the camera moves.
  for(const a of realm.grass) {
    const x=p.x(a.x),y=p.y(a.z);
    if(x<-8||x>W+8||y<143||y>H+8)continue;
    ctx.globalAlpha=.19+a.k*.22;
    if(a.k<.08) {
      ctx.fillStyle="#e6c985";ctx.beginPath();ctx.arc(x,y,1.5*a.s,0,Math.PI*2);ctx.fill();
    } else {
      const col=a.k>.56?"#a5b47b":"#304f42";
      line(ctx,x-2*a.s,y,x+2*a.s,y-3*a.s,col,1.2);
      if(a.k>.78)line(ctx,x,y,x+4*a.s,y-1,col,1);
    }
  }
  ctx.globalAlpha=1;
  for(const path of realm.paths) {
    const trace=()=>{
      ctx.beginPath();
      const [x,z]=path[0];ctx.moveTo(p.x(x),p.y(z));
      for(let i=1;i<path.length-1;i++){
        const [a,b]=path[i], [c,d]=path[i+1];
        ctx.quadraticCurveTo(p.x(a),p.y(b),p.x((a+c)/2),p.y((b+d)/2));
      }
      const end=path[path.length-1];ctx.lineTo(p.x(end[0]),p.y(end[1]));
    };
    ctx.lineCap="round";ctx.lineJoin="round";trace();ctx.strokeStyle="#51654c";ctx.lineWidth=57*p.zoom;ctx.stroke();
    trace();ctx.strokeStyle="#a4946d";ctx.lineWidth=46*p.zoom;ctx.stroke();
    trace();ctx.strokeStyle="#b1a17c";ctx.lineWidth=30*p.zoom;ctx.stroke();
  }
  // River banks and water are drawn over the paths.
  const start=Math.max(-250,p.cx-W/(2*p.zoom)-80), stop=Math.min(realm.width+250,p.cx+W/(2*p.zoom)+80);
  if(start<stop) {
    const strip=(half)=>{
      const pts=[];
      for(let x=start;x<=stop+25;x+=25)pts.push([p.x(x),p.y(riverAt(x)-half)]);
      for(let x=stop+25;x>=start;x-=25)pts.push([p.x(x),p.y(riverAt(x)+half)]);
      return pts;
    };
    polygon(ctx,strip(113),"#526e61");polygon(ctx,strip(103),"#c3ac7d");polygon(ctx,strip(88),"#285d70");
    g=ctx.createLinearGradient(0,200,0,470);g.addColorStop(0,"#64aeb5");g.addColorStop(.5,"#388b9e");g.addColorStop(1,"#23677f");
    polygon(ctx,strip(82),g);
    for(let x=Math.floor(start/38)*38;x<stop;x+=38) {
      for(let j=0;j<3;j++) {
        const z=riverAt(x)-55+j*48+Math.sin(x*.071+j*7)*11;
        const xx=p.x(x+Math.sin(t*.8+x*.03+j)*5), yy=p.y(z);
        if(yy<142||yy>H)continue;
        ctx.globalAlpha=.34+.12*Math.sin(t*1.6+x*.07+j);
        line(ctx,xx,yy,xx+13*p.zoom,yy,"#b1e5d7",1.6);
      }
    }
    ctx.globalAlpha=1;
    for(const x of realm.bridges) {
      if(x<start-60||x>stop+60)continue;
      const z=riverAt(x), a=x-36,b=x+36,top=z-122,bot=z+122;
      polygon(ctx,[[p.x(a-5),p.y(top)],[p.x(b+5),p.y(top)],[p.x(b+5),p.y(bot)],[p.x(a-5),p.y(bot)]],"#593d32");
      polygon(ctx,[[p.x(a),p.y(top)],[p.x(b),p.y(top)],[p.x(b),p.y(bot)],[p.x(a),p.y(bot)]],"#ab7950");
      for(let zz=top;zz<bot;zz+=13)line(ctx,p.x(a),p.y(zz),p.x(b),p.y(zz),"#694932",2*p.zoom);
      for(const xx of [a,b]) {
        line(ctx,p.x(xx),p.y(top)-13*p.zoom,p.x(xx),p.y(bot)-13*p.zoom,"#664633",5*p.zoom);
        for(let zz=top;zz<=bot;zz+=40)line(ctx,p.x(xx),p.y(zz),p.x(xx),p.y(zz)-16*p.zoom,"#69452d",4*p.zoom);
      }
    }
  }
  // Boundaries fade into the surrounding highlands.
  if(p.cx-W/(2*p.zoom)<0 || p.cx+W/(2*p.zoom)>realm.width) {
    const left=p.x(0),right=p.x(realm.width);
    ctx.fillStyle="#263e39a0";
    if(left>0)ctx.fillRect(0,140,left,H-140);
    if(right<W)ctx.fillRect(right,140,W-right,H-140);
  }
  ctx.restore();
}
function worldPlatform(p,a) {
  const x=p.x(a.x),y=p.y(a.z),s=p.zoom, colors=[["#b78055","#774b38","#ffca78"],["#8271a0","#4e416b","#d5a9ff"],["#769da4","#426b78","#b9f1ee"]][a.theme];
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ctx.fillStyle=colors[1];ctx.beginPath();ctx.ellipse(0,8,345,214,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=colors[0];ctx.beginPath();ctx.ellipse(0,0,345,208,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=colors[2];ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,328,196,0,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle=colors[1];ctx.lineWidth=2;
  for(let i=0;i<32;i++) {
    const a=i*Math.PI*2/32;
    line(ctx,Math.cos(a)*290,Math.sin(a)*174,Math.cos(a)*326,Math.sin(a)*194,colors[1],3);
  }
  ctx.beginPath();ctx.ellipse(0,0,270,160,0,0,Math.PI*2);ctx.stroke();
  for(let i=-3;i<=3;i++)line(ctx,-230,i*37,230,i*37,colors[1],1);
  ctx.restore();
}
function worldHouse(o) {
  const w=o.w,h=o.h,side=19,roof=29;
  ctx.fillStyle="#263d3280";ctx.beginPath();ctx.ellipse(5,2,w*.61,12,0,0,Math.PI*2);ctx.fill();
  polygon(ctx,[[-w/2,-h],[w/2,-h],[w/2,0],[-w/2,0]],"#a78058");
  polygon(ctx,[[w/2,-h],[w/2+side,-h-10],[w/2+side,-10],[w/2,0]],"#765b42");
  ctx.fillStyle="#4e392c";ctx.fillRect(-w/2,-h,5,h);ctx.fillRect(w/2-5,-h,5,h);
  for(let xx=-w/2+9;xx<w/2-8;xx+=25) {
    ctx.fillStyle="#5c4632";ctx.fillRect(xx,-h+8,19,24);
    ctx.fillStyle="#d6b67a";ctx.fillRect(xx+2,-h+10,15,20);
    line(ctx,xx+9,-h+10,xx+9,-h+30,"#78593c",2);
    line(ctx,xx+2,-h+20,xx+17,-h+20,"#78593c",1);
  }
  ctx.fillStyle="#49372c";ctx.fillRect(-9,-25,18,25);
  line(ctx,-w/2,-5,w/2,-5,"#614933",3);
  polygon(ctx,[[-w/2-13,-h+1],[-w/2+8,-h-roof],[w/2-5,-h-roof],[w/2+side+12,-h-9],[w/2+10,-h+2]],"#304959");
  polygon(ctx,[[-w/2-13,-h+1],[-w/2+8,-h-roof],[w/2-5,-h-roof],[w/2+10,-h+1]],"#405e69");
  for(let xx=-w/2+8;xx<w/2;xx+=9)line(ctx,xx,-h-roof+2,xx-12,-h,"#66808a",1.3);
  line(ctx,-w/2-15,-h+2,w/2+12,-h+2,"#263d48",4);
  line(ctx,-w/2+7,-h-roof,w/2-4,-h-roof,"#283e49",4);
  ctx.fillStyle="#f6b45d";ctx.beginPath();ctx.ellipse(w/2-10,-h+12,4,7,0,0,Math.PI*2);ctx.fill();
}
function worldTree(blossom,s,biome) {
  ctx.fillStyle="#243c3266";ctx.beginPath();ctx.ellipse(4,2,24*s,7*s,0,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.scale(s,s);
  if(blossom) {
    line(ctx,0,0,-3,-48,"#65513b",7);line(ctx,-2,-24,-19,-43,"#65513b",4);line(ctx,-1,-33,19,-54,"#65513b",4);
    for(const [x,y,r,col] of [[-18,-48,17,"#bd7880"],[14,-54,19,"#c9848d"],[0,-65,20,"#e4a0a2"],[-22,-59,14,"#da9198"],[20,-67,12,"#efb0ac"],[-2,-73,13,"#f3b9ae"]]) {
      ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    }
  } else {
    ctx.fillStyle="#65523b";ctx.fillRect(-3,-35,6,35);
    for(let i=0;i<5;i++){
      const y=-17-i*11, w=24-i*3.5;
      const col=biome==="frost"?(i%2?"#638384":"#476a70"):biome==="violet"?(i%2?"#594b71":"#413a60"):(i%2?"#345f4b":"#284d40");
      polygon(ctx,[[-w,y+3],[0,y-28],[w,y+3]],col);
      line(ctx,-w,y+3,0,y-24,biome==="frost"?"#d5dfd3":"#729075",1.5);
    }
  }
  ctx.restore();
}
function worldGate(theme) {
  const c=["#b75536","#79609a","#548291"][theme], dark="#49352f";
  for(const x of [-45,45]) {
    ctx.fillStyle=dark;ctx.fillRect(x-7,-8,14,10);
    ctx.fillStyle=c;ctx.fillRect(x-5,-83,10,77);
  }
  ctx.fillStyle=c;ctx.fillRect(-58,-62,116,7);ctx.fillRect(-5,-79,10,21);
  polygon(ctx,[[-66,-85],[-41,-80],[41,-80],[66,-85],[59,-72],[-59,-72]],dark);
  line(ctx,-60,-84,60,-84,"#e0b18a",2);
}
function worldMountain(s) {
  ctx.save();ctx.scale(s,s);
  const pts=[[-240,0],[-170,-86],[-121,-111],[-66,-210],[-16,-255],[27,-218],[69,-154],[125,-124],[236,0]];
  polygon(ctx,pts,"#596e7e");
  polygon(ctx,[[-240,0],[-121,-111],[-66,-210],[-16,-255],[-44,-110],[-100,0]],"#748894");
  polygon(ctx,[[-16,-255],[27,-218],[69,-154],[125,-124],[236,0],[40,-58]],"#485e6e");
  polygon(ctx,[[-66,-210],[-16,-255],[27,-218],[49,-179],[18,-190],[1,-174],[-19,-194],[-42,-177]],"#e2dfcf");
  line(ctx,-121,-111,-70,-76,"#89969a",2);line(ctx,27,-218,67,-120,"#788895",2);
  ctx.restore();
}
function worldObjects(p,t,duel=false) {
  for(const a of realm.arenas) if(p.y(a.z)>105&&p.y(a.z)<H+250)worldPlatform(p,a);
  const objects=realm.objects.filter(o=>p.x(o.x)>-310*p.zoom&&p.x(o.x)<W+310*p.zoom&&p.y(o.z)>125&&p.y(o.z)<H+270*p.zoom);
  if(!duel)objects.push({kind:"player",x:realm.x,z:realm.z});
  objects.sort((a,b)=>a.z-b.z);
  for(const o of objects) {
    const x=p.x(o.x),y=p.y(o.z);
    if(o.kind==="player") {
      const pose=realm.moving&&!reduced?(Math.floor(t*8)%2?"step":"step2"):"idle";
      drawFighter(player,pose,x,y,realm.facing,.37*p.zoom,0,false);
      continue;
    }
    ctx.save();ctx.translate(x,y);ctx.scale(p.zoom,p.zoom);
    if(o.kind==="house")worldHouse(o);
    else if(o.kind==="pine"||o.kind==="blossom")worldTree(o.kind==="blossom",o.s,o.x>2050&&o.z<850?"frost":o.x>2500&&o.z>1250?"violet":"green");
    else if(o.kind==="gate"){
      worldGate(o.theme);
      const a=realm.arenas[o.theme];
      if(!duel&&worldDistance(realm.x,realm.z,a.x,a.z)<700){
        const title=a.name+(realm.cleared.has(a.theme)?" ✓":"");
        ctx.font="bold 13px Segoe UI, Arial";ctx.textAlign="center";
        const width=ctx.measureText(title).width+18;
        ctx.fillStyle="#23312ce8";ctx.fillRect(-width/2,-109,width,21);
        ctx.fillStyle="#ffe4b8";ctx.fillText(title,0,-94);
      }
    }
    else if(o.kind==="mountain")worldMountain(o.s);
    else if(o.kind==="notice"){
      ctx.fillStyle="#62432e";ctx.fillRect(-3,-34,6,34);
      ctx.fillStyle="#96724b";ctx.fillRect(-17,-40,34,22);
      ctx.fillStyle="#d4b783";ctx.fillRect(-13,-36,26,14);
      line(ctx,-8,-31,8,-31,"#775c40",2);line(ctx,-8,-27,5,-27,"#775c40",1);
      polygon(ctx,[[-21,-40],[0,-49],[21,-40]],"#455f63");
    }
    ctx.restore();
  }
}
function drawRealm(t,duel=false) {
  const a=realm.arenas.find(a=>a.theme===arena)||realm.arenas[0];
  const zoom=duel?clamp(W/1100,.82,1.3):1;
  const p=worldProjection(duel?a.x:realm.x,duel?a.z:realm.z,duel?418:300,zoom);
  p.theme=duel?a.theme:null;
  worldSky(p,t);worldGround(p,t);worldObjects(p,t,duel);
}
function worldRegion() {
  if(realm.x<1160&&realm.z<950)return "Maple Village";
  if(Math.abs(realm.z-riverAt(realm.x))<230)return "Silver River";
  if(realm.x>2050&&realm.z<450)return "Snowpeak Mountains";
  const a=realm.arenas.find(a=>worldDistance(realm.x,realm.z,a.x,a.z)<410);
  return a?a.name:"Rift Highlands";
}
function worldTarget() {
  if(worldDistance(realm.x,realm.z,realm.notice.x,realm.notice.z)<92)return {kind:"notice",name:"Read notice"};
  const a=realm.arenas.find(a=>worldDistance(realm.x,realm.z,a.x,a.z)<240);
  return a?{kind:"arena",name:"Enter "+a.name,arena:a}:null;
}
function worldPassable(x,z) {
  if(x<35||x>realm.width-35||z<55||z>realm.depth-35)return false;
  if(Math.abs(z-riverAt(x))<100 && !realm.bridges.some(b=>Math.abs(x-b)<33))return false;
  return !realm.objects.some(o=>{
    if(o.kind==="house")return Math.abs(x-o.x)<o.w/2+12&&z>o.z-38&&z<o.z+12;
    if(o.kind==="pine"||o.kind==="blossom")return worldDistance(x,z,o.x,o.z)<12*o.s;
    if(o.kind==="mountain")return Math.abs(x-o.x)<145*o.s&&z<o.z+15;
    return false;
  });
}
function updateRealm(dt) {
  let dx=(keys.has("KeyD")||keys.has("ArrowRight")?1:0)-(keys.has("KeyA")||keys.has("ArrowLeft")?1:0);
  let dz=(keys.has("KeyS")||keys.has("ArrowDown")?1:0)-(keys.has("KeyW")||keys.has("ArrowUp")?1:0);
  const n=Math.hypot(dx,dz);realm.moving=n>0;
  if(n){dx=dx/n*245*dt;dz=dz/n*245*dt;
    if(dx)realm.facing=sign(dx);
    if(worldPassable(realm.x+dx,realm.z))realm.x+=dx;
    if(worldPassable(realm.x,realm.z+dz))realm.z+=dz;
  }
  if(realm.moving){realm.saveTime+=dt;if(realm.saveTime>2){saveRealm();realm.saveTime=0;}}
  realm.nearest=worldTarget();
  const name=worldRegion();
  if($("world-location").textContent!==name)$("world-location").textContent=name;
  $("world-region").textContent=name.toUpperCase();
  $("world-action").disabled=!realm.nearest;
  $("world-action").textContent=realm.nearest?realm.nearest.name+" [E]":"Interact [E]";
  $("world-hint").textContent=realm.nearest?"E · "+realm.nearest.name:"W A S D · Explore";
}
function drawRealmMap() {
  const c=$("world-map-canvas"), g=c.getContext("2d"), sx=c.width/realm.width, sy=c.height/realm.depth;
  g.fillStyle="#567b59";g.fillRect(0,0,c.width,c.height);
  g.save();g.scale(sx,sy);
  g.fillStyle="#647a82";g.fillRect(0,0,realm.width,310);
  for(let x=0;x<realm.width;x+=120) {
    const y=110+Math.sin(x*.014)*55;
    polygon(g,[[x-100,300],[x,y],[x+130,300]],"#899a9c");
    polygon(g,[[x-35,y+44],[x,y],[x+38,y+47],[x,y+34]],"#d5d9cc");
  }
  g.beginPath();
  for(let x=0;x<=realm.width;x+=25){const y=riverAt(x)-90;x?g.lineTo(x,y):g.moveTo(x,y);}
  for(let x=realm.width;x>=0;x-=25)g.lineTo(x,riverAt(x)+90);
  g.closePath();g.fillStyle="#429aac";g.fill();
  for(const path of realm.paths) {
    g.beginPath();path.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));
    g.strokeStyle="#bdab79";g.lineWidth=25;g.stroke();
  }
  for(const b of realm.bridges){g.fillStyle="#805538";g.fillRect(b-35,riverAt(b)-125,70,250);}
  for(const o of realm.objects)if(o.kind==="house"){g.fillStyle="#654a37";g.fillRect(o.x-o.w/2,o.z-35,o.w,70);}
  g.restore();
  const label=(text,x,z,color)=>{
    const xx=x*sx,yy=z*sy;g.font="bold 13px Segoe UI, Arial";g.textAlign="center";
    g.lineWidth=4;g.strokeStyle="#26362e";g.strokeText(text,xx,yy);g.fillStyle=color;g.fillText(text,xx,yy);
  };
  label("Snowpeak Mountains",2480,250,"#e7f0e6");label("Maple Village",670,875,"#fff0ca");
  label("Silver River",1370,riverAt(1370),"#d4ffff");
  for(const a of realm.arenas) {
    const x=a.x*sx,y=a.z*sy;
    polygon(g,[[x,y-7],[x+7,y],[x,y+7],[x-7,y]],["#ffbc70","#d5a0ff","#a3e5ef"][a.theme]);
    label(a.name+(realm.cleared.has(a.theme)?" ✓":""),a.x,a.z+78,"#fff1d3");
  }
  const x=realm.x*sx,y=realm.z*sy;
  g.fillStyle="#fff";g.beginPath();g.arc(x,y,6,0,Math.PI*2);g.fill();
  g.strokeStyle="#ff754c";g.lineWidth=3;g.stroke();
}
function saveRealm() {
  try{
    localStorage.setItem("rift-realm-v1",JSON.stringify({x:realm.x,z:realm.z,player,rival,cleared:[...realm.cleared]}));
  }catch(_){}
}
function restoreRealm() {
  if(realm.restored)return;
  realm.restored=true;
  try{
    const data=JSON.parse(localStorage.getItem("rift-realm-v1")||"null");
    if(!data)return;
    if(Number.isFinite(data.x)&&Number.isFinite(data.z)&&worldPassable(data.x,data.z)){realm.x=data.x;realm.z=data.z;}
    if(Number.isInteger(data.player)&&data.player>=0&&data.player<fighters.length)player=data.player;
    if(Number.isInteger(data.rival)&&data.rival>=0&&data.rival<fighters.length&&data.rival!==player)rival=data.rival;
    if(rival===player)rival=(player+1)%fighters.length;
    if(Array.isArray(data.cleared))for(const n of data.cleared)if(Number.isInteger(n)&&n>=0&&n<realm.arenas.length)realm.cleared.add(n);
  }catch(_){}
}
function enterRealm() {
  if(!realm.objects.length)buildRealm();
  restoreRealm();
  state="world";realm.inDuel=false;keys.clear();pressed.clear();
  $("stage").classList.add("world-viewport");
  ["preview-top","vs-mark","preview-labels","hud","pause","overlay","arena-bar","touch-controls","fight-keys","fight-note"].forEach(id=>$(id).classList.add("hidden"));
  ["world-top","world-hint","world-bar","world-keys","world-touch","roster-section","select-side"].forEach(id=>$(id).classList.remove("hidden"));
  $("page-title").innerHTML='Explore the realm<span>.</span>';
  $("select-title").textContent="Choose your fighters";
  updateRealm(0);renderRoster();updateMenu();resize();
}
function leaveRealmUI() {
  $("stage").classList.remove("world-viewport");
  ["world-top","world-hint","world-bar","world-keys","world-touch","world-map-overlay","world-dialog"].forEach(id=>$(id).classList.add("hidden"));
  ["arena-bar","fight-keys","fight-note","select-side"].forEach(id=>$(id).classList.remove("hidden"));
  $("page-title").innerHTML='Enter the arena<span>.</span>';
  $("select-title").textContent="Choose your fighter";
  realm.inDuel=false;
}
function openRealmMap() {
  if(state!=="world")return;
  state="worldmap";keys.clear();pressed.clear();drawRealmMap();
  $("world-map-overlay").classList.remove("hidden");$("close-map").focus();
}
function closeRealmMap() {
  if(state!=="worldmap")return;
  state="world";$("world-map-overlay").classList.add("hidden");$("open-map").focus();
}
function closeRealmDialog() {
  if(state!=="worlddialog")return;
  state="world";$("world-dialog").classList.add("hidden");
}
function interactRealm() {
  if(state!=="world")return;
  const target=worldTarget();if(!target)return;
  keys.clear();pressed.clear();saveRealm();
  if(target.kind==="notice") {
    state="worlddialog";$("world-dialog").classList.remove("hidden");$("close-dialog").focus();sound("select");
  } else {
    arena=target.arena.theme;realm.inDuel=true;startMatch();
  }
}
function worldHandleKey(e) {
  if(state==="worldmap"||state==="worlddialog") {
    if(e.code==="Escape"||e.code==="KeyM"||e.code==="KeyE") {
      e.preventDefault();if(!e.repeat){if(state==="worldmap")closeRealmMap();else closeRealmDialog();}return true;
    }
    return false;
  }
  if(state!=="world")return false;
  const moveKeys=["KeyA","KeyD","KeyW","KeyS","ArrowLeft","ArrowRight","ArrowUp","ArrowDown"];
  if(moveKeys.includes(e.code)){e.preventDefault();keys.add(e.code);return true;}
  if(e.code==="KeyM"||e.code==="KeyE"){
    e.preventDefault();if(!e.repeat){if(e.code==="KeyM")openRealmMap();else interactRealm();}return true;
  }
  return false;
}
function initRealmUI() {
  window.addEventListener("pagehide",()=>{if(mode==="explore")saveRealm();});
  $("open-map").addEventListener("click",openRealmMap);
  $("close-map").addEventListener("click",closeRealmMap);
  $("world-action").addEventListener("click",interactRealm);
  $("touch-interact").addEventListener("click",interactRealm);
  $("touch-map").addEventListener("click",openRealmMap);
  $("close-dialog").addEventListener("click",closeRealmDialog);
  document.querySelectorAll("[data-world-key]").forEach(b=>{
    const release=e=>{e.preventDefault();keys.delete(b.dataset.worldKey);};
    b.addEventListener("pointerdown",e=>{if(state!=="world")return;e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.worldKey);});
    ["pointerup","pointercancel","lostpointercapture"].forEach(k=>b.addEventListener(k,release));
  });
}
