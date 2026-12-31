const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
class Classes {
  constructor(){this.values=new Set();}
  add(v){this.values.add(v);}
  remove(v){this.values.delete(v);}
  toggle(v,on){on?this.add(v):this.remove(v);}
}
const handlers={}, elements=new Map();
const gradient={addColorStop(){}};
const context=new Proxy({}, {get(t,k){if(k in t)return t[k]; if(k==="measureText")return s=>({width:s.length*7}); if(k.startsWith("create"))return ()=>gradient;return ()=>{};},set(t,k,v){t[k]=v;return true;}});
class Element {
  constructor(id=""){this.id=id;this.classList=new Classes();this.style={};this.dataset={};this.children=[];this.events={};this.width=1200;this.height=500;}
  addEventListener(k,f){this.events[k]=f;}
  setAttribute(k,v){this[k]=v;}
  append(v){this.children.push(v);}
  getContext(){return context;}
  getBoundingClientRect(){return {width:1200,height:450};}
  setPointerCapture(){}
  focus(){}
  click(){this.events.click?.({});}
}
const modes=["explore","versus","training"].map(m=>Object.assign(new Element(),{dataset:{mode:m}}));
const sides=["p1","p2"].map(m=>Object.assign(new Element(),{dataset:{side:m}}));
const document={
  getElementById(id){if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id);},
  querySelectorAll(q){return q===".mode"?modes:q===".side"?sides:[];},
  querySelector(){return null;},
  createElement(){return new Element();}
};
const sandbox={
  document,console,Math,Set,localStorage:{getItem(){return null;},setItem(){}},Image:class{constructor(){this.complete=true;this.naturalWidth=400;}addEventListener(){}},
  ResizeObserver:class{observe(){}},matchMedia:()=>({matches:false}),devicePixelRatio:1,
  window:{addEventListener(k,f){handlers[k]=f;}},requestAnimationFrame(f){sandbox.next=f;}
};
vm.createContext(sandbox);
if(process.argv.includes("--bundle")) {
  const html=fs.readFileSync(__dirname+"/Rift Arena.html","utf8");
  vm.runInContext(html.slice(html.indexOf("<script>")+8,html.lastIndexOf("</script>")),sandbox);
} else {
  vm.runInContext(fs.readFileSync(__dirname+"/world.js","utf8"),sandbox);
  vm.runInContext(fs.readFileSync(__dirname+"/game.js","utf8"),sandbox);
}
const run=s=>vm.runInContext(s,sandbox);
const key=(code,down=true)=>handlers[down?"keydown":"keyup"]({code,repeat:false,preventDefault(){}});
const click=id=>document.getElementById(id).click();
assert.equal(run("fighters.length"),9);
assert.equal(document.getElementById("roster").children.length,9);
assert.equal(run("state"),"world");
assert.equal(run("worldPassable(1200,riverAt(1200))"),false,"River blocks crossing away from bridges");
assert.equal(run("worldPassable(750,riverAt(750))"),true,"Bridge permits crossing");
assert.equal(run("worldTarget().kind"),"notice");
key("KeyE");assert.equal(run("state"),"worlddialog");
key("Escape");assert.equal(run("state"),"world");
key("KeyM");assert.equal(run("state"),"worldmap");
key("Escape");assert.equal(run("state"),"world");
key("KeyD");run("updateRealm(.04)");key("KeyD",false);
assert.ok(run("realm.x")>680,"Exploration movement should work");
run("realm.x=680;realm.z=760;frame(1000);");
// Flood-fill the walkable realm to verify each arena can be reached via a bridge.
const reachable=run(`(() => {
  const step=20, queue=[[680,760]], seen=new Set(["680,760"]), found=new Set();
  for(let i=0;i<queue.length;i++){
    const [x,z]=queue[i];
    for(const a of realm.arenas)if(worldDistance(x,z,a.x,a.z)<100)found.add(a.theme);
    for(const [dx,dz] of [[step,0],[-step,0],[0,step],[0,-step]]){
      const xx=x+dx,zz=z+dz,k=xx+","+zz;
      if(!seen.has(k)&&worldPassable(xx,zz)){seen.add(k);queue.push([xx,zz]);}
    }
  }
  return found.size;
})()`);
assert.equal(reachable,3,"All three arenas must be reachable");
run("realm.x=realm.arenas[0].x;realm.z=realm.arenas[0].z;");
key("KeyE");assert.equal(run("state"),"fight");
run("frame(1016)");
run("endRound(0);endRound(0);");assert.ok(run("realm.cleared.has(0)"));
click("overlay-exit");assert.equal(run("state"),"world");
modes[1].click();assert.equal(run("state"),"menu");
click("change-arena");assert.equal(run("arena"),1);
sides[1].click();document.getElementById("roster").children[8].click();
assert.equal(run("fighters[rival].name"),"Madara");
click("start");assert.equal(run("state"),"fight");
run("intro=0; actors[0].x=400; actors[1].x=480; actors[1].aiTime=10;");
key("KeyJ");key("KeyJ",false);
for(let i=0;i<12;i++)run("updateFight(1/60);");
assert.ok(run("actors[1].hp")<100,"A tapped strike should deal damage");
run("actors[0].attack=null; actors[0].cool=0; actors[0].energy=100; actors[1].x=800;");
key("KeyL");key("KeyL",false);
for(let i=0;i<22;i++)run("updateFight(1/60);");
assert.ok(run("shots.length")>0,"Special should launch a projectile");
key("Escape");assert.equal(run("state"),"paused");
click("overlay-main");assert.equal(run("state"),"fight");
run("endRound(0);");assert.equal(run("round"),2);
run("endRound(0);");assert.equal(run("state"),"end");
click("overlay-exit");assert.equal(run("state"),"menu");
modes[2].click();click("start");
assert.equal(run("mode"),"training");
run("intro=0; actors[1].hp=0; updateFight(1/60);");
assert.equal(run("actors[1].hp"),100);
run("frame(1000);frame(1016);");
for(const f of run("fighters.map(f=>f.id)"))for(const p of run("poses"))assert.ok(fs.existsSync(__dirname+"/public/fighters/"+f+"/"+p+".png"),f+"/"+p);
console.log("Passed exploration, bridge and arena routes, world duels, roster, combat, training and 63 asset checks.");
