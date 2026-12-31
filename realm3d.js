"use strict";

// The realm uses world coordinates in twentieths of a metre.
const R3U=.05;
const realmView={ready:false,gl:null,canvas:null,yaw:0,pitch:.38,distance:7.2,heading:Math.PI,
  drag:null,mesh:null,water:null,moba:[],models:{},textures:{},effects:null,vp:null,eye:[0,0,0]};
const r3Colors=new Map();
function r3Color(hex) {
  if(Array.isArray(hex))return hex;
  if(!r3Colors.has(hex)){
    const n=parseInt(hex.slice(1),16);
    r3Colors.set(hex,[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]);
  }
  return r3Colors.get(hex);
}
function r3Mix(a,b,t){a=r3Color(a);b=r3Color(b);return a.map((v,i)=>v+(b[i]-v)*t);}
function r3Smooth(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
function r3V(x,y,z){return [x,y,z];}
function r3Sub(a,b){return a.map((v,i)=>v-b[i]);}
function r3Dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function r3Cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function r3Norm(a){const d=Math.hypot(...a)||1;return a.map(x=>x/d);}
function r3Identity(){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);}
function r3Transform(x,y,z,yaw=0,scale=1) {
  const c=Math.cos(yaw)*scale,s=Math.sin(yaw)*scale;
  return new Float32Array([c,0,-s,0,0,scale,0,0,s,0,c,0,x,y,z,1]);
}
function r3Mul(a,b) {
  const o=new Float32Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];
  return o;
}
function r3Perspective(fov,aspect,near,far){
  const f=1/Math.tan(fov/2),nf=1/(near-far);
  return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);
}
function r3Look(eye,at) {
  const z=r3Norm(r3Sub(eye,at)),x=r3Norm(r3Cross([0,1,0],z)),y=r3Cross(z,x);
  return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-r3Dot(x,eye),-r3Dot(y,eye),-r3Dot(z,eye),1]);
}
function r3Project(p) {
  const m=realmView.vp;
  const q=[0,0,0,0];
  for(let i=0;i<4;i++)q[i]=m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]+m[12+i];
  if(q[3]<=0)return null;
  return [(q[0]/q[3]*.5+.5)*W,(.5-q[1]/q[3]*.5)*H];
}

class R3Mesh {
  constructor(){this.v=[];}
  tri(a,b,c,ca,cb=ca,cc=ca){
    for(const [p,col] of [[a,ca],[b,cb],[c,cc]])this.v.push(...p,0,0,...r3Color(col));
  }
  quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col);}
  box(x,y,z,w,h,d,col) {
    const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],e=[x-w/2,y,z+d/2];
    const A=[a[0],y+h,a[2]],B=[b[0],y+h,b[2]],C=[c[0],y+h,c[2]],E=[e[0],y+h,e[2]];
    this.quad(A,E,C,B,col);this.quad(e,E,A,a,col);this.quad(b,B,C,c,col);
    this.quad(a,A,B,b,col);this.quad(c,C,E,e,col);
  }
  cylinder(x,y,z,r0,r1,h,n,col) {
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      const p=[x+Math.cos(a)*r0,y,z+Math.sin(a)*r0],q=[x+Math.cos(b)*r0,y,z+Math.sin(b)*r0];
      const P=[x+Math.cos(a)*r1,y+h,z+Math.sin(a)*r1],Q=[x+Math.cos(b)*r1,y+h,z+Math.sin(b)*r1];
      this.quad(q,p,P,Q,col);this.tri([x,y+h,z],Q,P,col);
    }
  }
  ball(x,y,z,rx,ry,rz,col,n=8,rows=4) {
    const pt=(i,j)=>{
      const a=2*Math.PI*i/n,b=Math.PI*j/rows;
      return [x+rx*Math.sin(b)*Math.cos(a),y+ry*Math.cos(b),z+rz*Math.sin(b)*Math.sin(a)];
    };
    for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
      if(j>0)this.tri(pt(i,j),pt(i+1,j),pt(i,j+1),col);
      if(j<rows-1)this.tri(pt(i+1,j),pt(i+1,j+1),pt(i,j+1),col);
    }
  }
  ring(x,y,z,r0,r1,n,col) {
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      const p=(r,t)=>[x+r*Math.cos(t),y,z+r*Math.sin(t)];
      this.quad(p(r0,a),p(r0,b),p(r1,b),p(r1,a),col);
    }
  }
}

function r3Terrain(x,z) {
  const g=(cx,cz,wx,wz,h)=>h*Math.exp(-(((x-cx)/wx)**2+((z-cz)/wz)**2));
  let y=1.65+.33*Math.sin(x*.012)*Math.cos(z*.011)+.22*Math.sin((x+z)*.018);
  y+=g(480,40,310,190,28)+g(1150,20,340,200,32)+g(2300,45,330,210,37)
    +g(2830,10,390,220,48)+g(3330,75,340,220,38);
  y+=g(-400,900,300,1000,27)+g(4050,950,280,1000,32)+g(1600,2700,1600,260,24);
  const d=Math.abs(z-riverAt(x)),land=r3Smooth(65,145,d);
  y=-1.15*(1-land)+y*land;
  for(const a of realm.arenas){
    const f=1-r3Smooth(355,485,worldDistance(x,z,a.x,a.z));
    y=y*(1-f)+1.65*f;
  }
  return y;
}
function r3BridgeY(b,z) {
  const c=riverAt(b),t=clamp((z-c+122)/244,0,1);
  return r3Terrain(b,c-122)*(1-t)+r3Terrain(b,c+122)*t+.65*Math.sin(Math.PI*t)+.09;
}
function r3Ground(x,z) {
  for(const b of realm.bridges)if(Math.abs(x-b)<38&&Math.abs(z-riverAt(b))<125)return r3BridgeY(b,z)+.04;
  let y=r3Terrain(x,z);
  for(const a of realm.arenas)if(worldDistance(x,z,a.x,a.z)<340)y=Math.max(y,2.23);
  return y;
}
function r3Point(x,y,z){return [x*R3U,y,z*R3U];}
function r3LandColor(x,z,y) {
  if(y<.25)return r3Mix("#52665c","#82917c",clamp(y+.9,0,1));
  const n=clamp(.5+.25*Math.sin(x*.025+z*.012)+.2*Math.cos(z*.031-x*.008),0,1);
  const green=r3Mix("#4b7951","#82a66b",n);
  const violet=r3Smooth(2300,2850,x)*r3Smooth(1200,1600,z);
  let col=r3Mix(green,r3Mix("#605979","#82769a",n),violet*.85);
  const rock=r3Smooth(5,13,y);
  col=r3Mix(col,r3Mix("#657b7a","#899594",n),rock);
  return r3Mix(col,"#e1e6d9",r3Smooth(18,26,y));
}
function r3House(m,o) {
  const x=o.x*R3U,z=(o.z-13)*R3U,y=r3Terrain(o.x,o.z)-.22,w=o.w*R3U,d=2.5,h=o.h*R3U;
  m.box(x,y-.32,z,w+.25,.42,d+.25,"#706657");
  m.box(x,y,z,w,h,d,"#b99a70");
  for(const xx of [-w/2,w/2])for(const zz of [-d/2,d/2])m.box(x+xx,y,z+zz,.16,h,.16,"#5d4434");
  for(let xx=-w/2+.55;xx<w/2-.35;xx+=1.05){
    m.box(x+xx,y+h*.36,z+d/2+.025,.74,h*.43,.055,"#70503a");
    m.box(x+xx,y+h*.40,z+d/2+.06,.58,h*.34,.06,"#e6c584");
    m.box(x+xx,y+h*.40,z+d/2+.10,.045,h*.34,.07,"#74563c");
  }
  m.box(x,y,z+d/2+.08,.77,1.8,.10,"#503a2d");
  const e=y+h,top=e+1.25,ww=w/2+.52,dd=d/2+.48,ridge=Math.max(.4,ww-.78);
  const A=[x-ww,e,z-dd],B=[x+ww,e,z-dd],C=[x+ww,e,z+dd],D=[x-ww,e,z+dd];
  const L=[x-ridge,top,z],R=[x+ridge,top,z];
  m.quad(D,C,R,L,"#426475");m.quad(B,A,L,R,"#38576a");
  m.tri(A,D,L,"#345161");m.tri(C,B,R,"#345161");
  m.box(x,top-.04,z,ridge*2+.28,.13,.20,"#2d4656");
  m.box(x,e-.11,z+dd,ww*2,.15,.16,"#304957");
  for(let xx=-ridge;xx<ridge;xx+=.43){
    const a=x+xx;
    m.quad([a,e+.012,z+dd],[a+.035,e+.012,z+dd],[a+.035,top+.012,z],[a,top+.012,z],"#587784");
  }
  for(const xx of [-w/2+.18,w/2-.18]){
    m.cylinder(x+xx,y+h*.55,z+d/2+.24,.13,.13,.36,6,"#e9a554");
  }
}
function r3Tree(m,o) {
  const x=o.x*R3U,z=o.z*R3U,y=r3Terrain(o.x,o.z),s=o.s||1;
  m.cylinder(x,y-.15,z,.19*s,.12*s,2.3*s,6,"#69503c");
  if(o.kind==="blossom"){
    for(const [dx,dy,dz,r,col] of [[0,3.5,0,1.55,"#dc969c"],[-1.1,3.0,.3,1.15,"#c27d89"],[1.1,3.2,.2,1.2,"#e4a5a9"],[.2,4.2,-.5,1,"#efb8b2"]])
      m.ball(x+dx*s,y+dy*s,z+dz*s,r*s,r*.76*s,r*s,col,7,3);
  }else{
    const frost=o.x>2050&&o.z<850,violet=o.x>2500&&o.z>1250;
    const col=frost?"#587d7c":violet?"#61577d":"#38684c";
    for(let i=0;i<3;i++){
      m.cylinder(x,y+(1.2+i*1.13)*s,z,(1.48-i*.25)*s,.06*s,2.3*s,7,col);
      if(frost)m.cylinder(x,y+(2.65+i*1.13)*s,z,(.56-i*.10)*s,.03*s,.86*s,7,"#cbdcd0");
    }
  }
}
function r3Gate(m,x,y,z,theme) {
  const col=["#b95438","#79599d","#568993","#a47b48"][theme]||"#a47b48";
  for(const dx of [-2.05,2.05]){
    m.cylinder(x+dx,y,z,.32,.25,.32,7,"#514038");
    m.cylinder(x+dx,y+.25,z,.22,.19,3.7,7,col);
  }
  m.box(x,y+2.75,z,5.1,.25,.28,col);
  m.box(x,y+3.75,z,5.7,.33,.42,"#493b3c");
  m.box(x,y+4.06,z,6.05,.16,.5,"#604447");
  m.box(x,y+2.9,z,.23,.85,.25,col);
}
function r3Arena(m,a) {
  const x=a.x*R3U,z=a.z*R3U,col=["#ac825e","#796993","#77999e","#9d7956"][a.theme];
  const edge=["#e7b876","#bd9cdb","#b6e2df","#dcad68"][a.theme];
  m.cylinder(x,1.58,z,17.25,17.25,.62,64,"#625348");
  m.cylinder(x,2.15,z,17.12,17.12,.06,64,col);
  m.ring(x,2.225,z,16.35,16.55,64,edge);m.ring(x,2.225,z,13.2,13.38,64,edge);
  for(let i=0;i<32;i++){
    const t=i*Math.PI/16,xx=x+15.1*Math.cos(t),zz=z+15.1*Math.sin(t);
    m.cylinder(xx,2.225,zz,.20,.20,.018,4,edge);
  }
  r3Gate(m,x,2.22,z+230*R3U,a.theme);
}
function r3Bridge(m,b) {
  const c=riverAt(b),x=b*R3U;
  for(let z=c-120;z<=c+120;z+=11){
    const y=r3BridgeY(b,z);
    m.box(x,y-.16,z*R3U,3.65,.18,.51,Math.round(z)%2?"#a77950":"#b2875b");
  }
  for(const dx of [-1.74,1.74]){
    for(let z=c-120;z<=c+120;z+=40){
      const y=r3BridgeY(b,z);
      m.box(x+dx,y-.3,z*R3U,.14,1.24,.14,"#64452f");
      if(z<c+120){
        const z1=(z+40)*R3U,y1=r3BridgeY(b,z+40)+.78,z0=z*R3U,y0=y+.78;
        m.quad([x+dx-.07,y0,z0],[x+dx+.07,y0,z0],[x+dx+.07,y1,z1],[x+dx-.07,y1,z1],"#765239");
        m.quad([x+dx,y0-.10,z0],[x+dx,y0+.08,z0],[x+dx,y1+.08,z1],[x+dx,y1-.10,z1],"#765239");
      }
    }
  }
}

function r3BuildWorld() {
  const m=new R3Mesh(),water=new R3Mesh();
  const x0=-1500,x1=5100,z0=-1200,z1=3600,step=30,rows=[];
  for(let z=z0;z<=z1;z+=step){
    const row=[];
    for(let x=x0;x<=x1;x+=step){
      const y=r3Terrain(x,z);
      row.push({p:r3Point(x,y,z),c:r3LandColor(x,z,y)});
    }
    rows.push(row);
  }
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<rows[j].length-1;i++){
    const a=rows[j][i],b=rows[j][i+1],c=rows[j+1][i],d=rows[j+1][i+1];
    if((i+j)%2){m.tri(a.p,c.p,b.p,a.c,c.c,b.c);m.tri(b.p,c.p,d.p,b.c,c.c,d.c);}
    else {m.tri(a.p,c.p,d.p,a.c,c.c,d.c);m.tri(a.p,d.p,b.p,a.c,d.c,b.c);}
  }
  for(const path of realm.paths){
    const samples=[];
    for(let i=0;i<path.length-1;i++){
      const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(path.length-1,i+2)];
      const count=Math.max(4,Math.ceil(worldDistance(b[0],b[1],c[0],c[1])/22));
      for(let k=0;k<count;k++){
        const t=k/count,t2=t*t,t3=t2*t;
        const v=j=>.5*((2*b[j])+(-a[j]+c[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(-a[j]+3*b[j]-3*c[j]+d[j])*t3);
        samples.push([v(0),v(1)]);
      }
    }
    samples.push(path[path.length-1]);
    const edge=(i,width)=>{
      const p=samples[i],a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
      const x=p[0]-dz/len*width,z=p[1]+dx/len*width;
      return r3Point(x,r3Terrain(x,z)+.16,z);
    };
    for(let i=0;i<samples.length-1;i++){
      const [x,z]=samples[i];
      if(Math.abs(z-riverAt(x))<120)continue;
      m.quad(edge(i,-28),edge(i+1,-28),edge(i+1,28),edge(i,28),"#8e8061");
      const lift=p=>[p[0],p[1]+.025,p[2]];
      m.quad(lift(edge(i,-20)),lift(edge(i+1,-20)),lift(edge(i+1,20)),lift(edge(i,20)),"#b2a17a");
    }
  }
  for(let x=-350;x<3950;x+=14){
    const p=(xx,side)=>r3Point(xx,.10,riverAt(xx)+side*86);
    water.quad(p(x,-1),p(x,1),p(x+14,1),p(x+14,-1),"#3696a5");
  }
  for(const o of realm.objects){
    if(o.kind==="house")r3House(m,o);
    else if(o.kind==="pine"||o.kind==="blossom")r3Tree(m,o);
    else if(o.kind==="notice"){
      const x=o.x*R3U,z=o.z*R3U,y=r3Terrain(o.x,o.z);
      for(const dx of [-.55,.55])m.box(x+dx,y-.1,z,.13,1.65,.13,"#69472f");
      m.box(x,y+.65,z,1.65,.86,.16,"#94683e");m.box(x,y+.75,z+.09,1.36,.63,.03,"#ddc38a");
      m.box(x,y+1.5,z,1.9,.15,.45,"#405966");
    }
  }
  for(const a of realm.arenas)r3Arena(m,a);
  for(const b of realm.bridges)r3Bridge(m,b);
  for(const o of realm.grass){
    const x=o.x,z=o.z;
    if(o.k>.74||Math.abs(z-riverAt(x))<145||realm.arenas.some(a=>worldDistance(x,z,a.x,a.z)<350))continue;
    const p=r3Point(x,r3Terrain(x,z)+.025,z),s=.12*o.s,col=o.k<.07?"#d8b875":"#668a50";
    m.tri([p[0]-s,p[1],p[2]],[p[0],p[1]+s*2,p[2]],[p[0]+s*.3,p[1],p[2]],col);
    m.tri([p[0],p[1],p[2]-s],[p[0]+s*.5,p[1]+s*1.6,p[2]],[p[0],p[1],p[2]+s],col);
  }
  return [m,water];
}

const R3_VERTEX=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUV;
layout(location=2) in vec3 aColor;
uniform mat4 uVP, uModel;
uniform float uTime, uWater;
out vec3 vWorld, vColor;
out vec2 vUV;
void main(){
  vec4 p=uModel*vec4(aPos,1.0);
  p.y+=uWater*(sin(p.x*2.2+p.z*1.3+uTime*1.8)*.025+sin(p.z*3.1-uTime*1.4)*.018);
  vWorld=p.xyz;vColor=aColor;vUV=aUV;gl_Position=uVP*p;
}`;
const R3_FRAGMENT=`#version 300 es
precision highp float;
in vec3 vWorld, vColor;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec3 uColor, uEye;
uniform float uTextured, uAlpha, uWater, uGlow;
out vec4 outColor;
void main(){
  vec4 tex=texture(uTex,vUV);
  float alpha=mix(1.0,tex.a,uTextured)*uAlpha;
  if(alpha<.28)discard;
  vec3 base=vColor*uColor*mix(vec3(1.0),tex.rgb,uTextured);
  vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  if(!gl_FrontFacing)n=-n;
  vec3 light=normalize(vec3(-.42,.86,.38));
  float diffuse=max(dot(n,light),0.0);
  float band=mix(diffuse,floor(diffuse*5.0+.5)/5.0,.55);
  vec3 lit=base*(vec3(.56,.62,.65)+vec3(.49,.43,.33)*band);
  vec3 view=normalize(uEye-vWorld);
  float spec=pow(max(dot(reflect(-light,n),view),0.0),24.0)*uWater;
  lit+=vec3(.60,.84,.83)*spec*.6;
  lit=mix(lit,base,uGlow);
  float fog=smoothstep(75.0,180.0,distance(uEye,vWorld));
  lit=mix(lit,vec3(.68,.79,.82),fog*.88);
  outColor=vec4(lit,alpha);
}`;
const R3_SKY_V=`#version 300 es
precision highp float;
out vec2 v;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);v=p;gl_Position=vec4(p*2.0-1.0,1.0,1.0);}`;
const R3_SKY_F=`#version 300 es
precision highp float;
in vec2 v;
uniform float uYaw, uTime, uAspect;
out vec4 outColor;
void main(){
  vec2 uv=clamp(v,0.0,1.0);
  vec3 sky=mix(vec3(.79,.85,.78),vec3(.23,.48,.72),smoothstep(.25,1.0,uv.y));
  vec2 sun=vec2(.74+sin(uYaw)*.13,.76);
  float d=length((uv-sun)*vec2(uAspect,1.0));
  sky+=vec3(1.0,.79,.43)*(.25*exp(-d*8.0)+.85*(1.0-smoothstep(.035,.042,d)));
  float cloud=sin(uv.x*23.0+uYaw*2.0+uTime*.015)+sin(uv.x*11.0-uv.y*30.0);
  float veil=smoothstep(1.25,1.9,cloud)*smoothstep(.50,.70,uv.y)*.13;
  outColor=vec4(mix(sky,vec3(1.0,.95,.84),veil),1.0);
}`;
