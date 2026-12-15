import { buildVehicleMesh, VEHICLES } from './vehicles.js';
import { shortestPath, seededRandom, dist } from './logic.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export const PHRASES = [
  {lang:'isiZulu',text:'Sawubona! Ngicela ukuya phambili, ngijahile.'},
  {lang:'isiXhosa',text:'Molo, ndicela ukuya edolophini.'},
  {lang:'Sesotho',text:'Dumela, ke kopa ho ya toropong.'},
  {lang:'Setswana',text:'Dumela, ke kopa goya toropong.'},
  {lang:'Afrikaans',text:'Goeie môre, ek soek asseblief sent toe.'},
  {lang:'English',text:'Morning! Pretoria side please, and shesha.'},
  {lang:'isiZulu',text:'Ngiyabonga, umshayeli omuhle!'},
  {lang:'English',text:'Sharp sharp — rank is full today!'},
];
const PED_COLOURS=[0xdc2626,0x2563eb,0xfacc15,0x16a34a,0xf97316,0xec4899,0x8b5cf6,0x14b8a6,0xffffff];
export function makePerson(THREE,seed=1){
  const rnd=seededRandom(seed*7919+13); const g=new THREE.Group();
  const skin=new THREE.MeshStandardMaterial({color:[0x5c3317,0x7a4a21,0x3d2314,0xa0714f][Math.floor(rnd()*4)],roughness:0.8});
  const shirt=new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.9});
  const pants=new THREE.MeshStandardMaterial({color:[0x1e3a5f,0x374151,0x78350f,0x111827][Math.floor(rnd()*4)],roughness:0.9});
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(0.32,0.65,3,8),shirt); torso.position.y=1.05; g.add(torso);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.26,10,8),skin); head.position.y=1.78; g.add(head);
  const hat=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.34,0.14,10),shirt); hat.position.y=1.97; g.add(hat);
  const legL=new THREE.Mesh(new THREE.CapsuleGeometry(0.13,0.5,2,6),pants); legL.position.set(-0.16,0.45,0); g.add(legL);
  const legR=legL.clone(); legR.position.x=0.16; g.add(legR);
  const armL=new THREE.Mesh(new THREE.CapsuleGeometry(0.09,0.45,2,6),shirt); armL.position.set(-0.44,1.1,0); g.add(armL);
  const armR=armL.clone(); armR.position.x=0.44; g.add(armR);
  // Clothing variety: caps, carrying bags, dresses/skirts, backpacks
  if(rnd()<0.4){ const cap=new THREE.Mesh(new THREE.SphereGeometry(0.29,10,6,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.9})); cap.position.y=1.86; g.add(cap);
    const brim=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.04,0.3),cap.material); brim.position.set(0,1.88,-0.3); g.add(brim); }
  if(rnd()<0.3){ const bag=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.5,0.2),new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.85})); bag.position.set(0.1,-0.62,0.05); armR.add(bag); }
  if(rnd()<0.22){ const skirt=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.46,0.55,10,1,true),new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.95,side:THREE.DoubleSide})); skirt.position.y=0.72; g.add(skirt); }
  if(rnd()<0.25){ const pack=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.55,0.22),new THREE.MeshStandardMaterial({color:[0x374151,0x92400e,0x1e3a8a][Math.floor(rnd()*3)],roughness:0.9})); pack.position.set(0,1.12,0.34); g.add(pack); }
  g.userData={legL,legR,armL,armR,phase:rnd()*6};
  g.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  return g;
}
export function animatePerson(g,t,speedFactor=1){
  const u=g.userData, s=Math.sin(t*9*u.phase+u.phase)*0.55*speedFactor;
  u.legL.rotation.x=s; u.legR.rotation.x=-s; u.armL.rotation.x=-s*0.7; u.armR.rotation.x=s*0.7;
}

export class TrafficCar{
  constructor(THREE,world,scene,typeId,color){
    this.mesh=buildVehicleMesh(THREE,typeId,{color,plain:true,envMap:world.envMap||null}); scene.add(this.mesh);
    this.world=world; this.speed=0; this.heading=0; this.pos=this.mesh.position;
    this.path=[]; this.pathIdx=0; this.cruise=11+Math.random()*10; this.wait=0;
    this.key=Math.random();
  }
  setPos(x,z){ this.pos.set(x,0,z); }
  pickRoute(fromNode){
    const ids=Object.keys(this.world.graph); const dest=ids[Math.floor(Math.random()*ids.length)];
    this.path=shortestPath(this.world.graph,this.world.edges,fromNode,dest); this.pathIdx=1;
  }
  update(dt,ctx){
    // ctx: {trafficLights, playerPos, others:[{x,z}], time}
    if(this.pathIdx>=this.path.length){ this.pickRoute(nearestNodeFor(this.world,this.pos.x,this.pos.z)); }
    const targetNode=this.world.graph[this.path[this.pathIdx]]; if(!targetNode) return;
    // Left-lane offset (South Africa drives on the left)
    const dx=targetNode.x-this.pos.x, dz=targetNode.z-this.pos.z, d=Math.hypot(dx,dz)||1;
    const ux=dx/d, uz=dz/d; const lx=-uz, lz=ux; // left of travel direction in XZ (y-up, forward -Z convention handled below)
    const tx=targetNode.x+lx*3.2, tz=targetNode.z+lz*3.2;
    const desired=Math.atan2(tx-this.pos.x, tz-this.pos.z); // heading where forward = -Z when rotation 0: we use rotation.y = atan2(dx,dz)+PI offset in mesh placement
    let diff=normAngle(desired - this.heading);
    // Red light stop: if approaching a signalised node within 16u and red for this phase
    let targetSpeed=this.cruise;
    // React to the player's horn: brake, and occasionally honk back
    if(ctx.horn&&ctx.time-ctx.horn.at<0.7){ const hd=Math.hypot(ctx.horn.x-this.pos.x,ctx.horn.z-this.pos.z);
      if(hd<17){ targetSpeed=0; if(this._honkBackAt!==ctx.horn.at){ this._honkBackAt=ctx.horn.at; ctx.onHonkBack?.(); } } }
    const tl=ctx.trafficLights?.find(t=>t.nodeId===this.path[this.pathIdx]);
    if(tl && d<20){ const st=lightState(tl,ctx.time); if(st==='red') targetSpeed=0; else if(st==='amber') targetSpeed=Math.min(targetSpeed,8); }
    // Collision avoidance: vehicle ahead
    for(const o of ctx.others||[]){ if(o===this) continue; const ox=o.pos?o.pos.x:o.x, oz=o.pos?o.pos.z:o.z; const ahead=(ox-this.pos.x)*ux+(oz-this.pos.z)*uz; const side=Math.abs((ox-this.pos.x)*lx+(oz-this.pos.z)*lz);
      if(ahead>0&&ahead<11&&side<4){ targetSpeed=Math.min(targetSpeed,0); break; } }
    if(ctx.playerPos){ const ahead=(ctx.playerPos.x-this.pos.x)*ux+(ctx.playerPos.z-this.pos.z)*uz; const side=Math.abs((ctx.playerPos.x-this.pos.x)*lx+(ctx.playerPos.z-this.pos.z)*lz);
      if(ahead>0&&ahead<10&&side<3.5) targetSpeed=0; }
    this.speed += Math.sign(targetSpeed-this.speed)*Math.min(Math.abs(targetSpeed-this.speed), (targetSpeed>this.speed?9:22)*dt);
    this.heading += diff*Math.min(1,dt*3.2);
    this.pos.x += Math.sin(this.heading)*this.speed*dt; // heading defined so forward vector = (sin, cos) in xz; mesh rotation set accordingly
    this.pos.z += Math.cos(this.heading)*this.speed*dt;
    const hAt=this.world.heightAt;
    if(hAt){ const fx=Math.sin(this.heading),fz=Math.cos(this.heading); const hC=hAt(this.pos.x,this.pos.z), hF=hAt(this.pos.x+fx*2.2,this.pos.z+fz*2.2), hB=hAt(this.pos.x-fx*2.2,this.pos.z-fz*2.2);
      this.pos.y=hC; this.mesh.rotation.x=Math.atan2(hF-hB,4.4)*0.8; this.mesh.rotation.z=clamp(-diff*Math.abs(this.speed)*0.004,-0.06,0.06); }
    else this.pos.y=0;
    this.mesh.rotation.y=this.heading+Math.PI; // vehicle model front is -Z
    // Brake lights when slowing/stopped, indicators when turning, headlights at night
    { const u=this.mesh.userData; const braking=targetSpeed<this.speed-0.4||targetSpeed===0;
      u.brakeLamps?.forEach(l=>l.material.emissiveIntensity=braking?2.4:0.25);
      u.headLamps?.forEach(l=>l.material.emissiveIntensity=ctx.night?2.2:0.15);
      const blink=Math.floor((ctx.time||0)*1.6)%2===0; const ind=u.indicators;
      if(ind){ const turning=Math.abs(diff)>0.28&&this.speed>2;
        ind.FL.material.emissiveIntensity=turning&&diff>0&&blink?2.4:0.1; ind.RL.material.emissiveIntensity=ind.FL.material.emissiveIntensity;
        ind.FR.material.emissiveIntensity=turning&&diff<0&&blink?2.4:0.1; ind.RR.material.emissiveIntensity=ind.FR.material.emissiveIntensity; } }
    // wheels
    const spin=this.speed*dt/0.38; for(const w of this.mesh.userData.wheels){ w.mesh.rotation.x+=spin; if(w.front) w.pivot.rotation.y=-diff*0.35; }
    if(d<7) this.pathIdx++;
  }
}
export function lightState(tl,time){
  const cycle=24; const t=((time+tl.phase*6)%cycle+cycle)%cycle;
  return t<11?'green': t<14?'amber':'red';
}
export function nearestNodeFor(world,x,z){ let best=null,bd=1e18; for(const n of Object.values(world.graph)){ const d=(n.x-x)**2+(n.z-z)**2; if(d<bd){bd=d;best=n.id;} } return best; }
export function normAngle(a){ while(a>Math.PI)a-=Math.PI*2; while(a<-Math.PI)a+=Math.PI*2; return a; }

export class Pedestrian{
  constructor(THREE,world,scene,x,z){
    this.mesh=makePerson(THREE,Math.floor(Math.random()*9999)+1); this.mesh.position.set(x,0,z); scene.add(this.mesh);
    this.world=world; this.pos=this.mesh.position; this.heading=Math.random()*Math.PI*2; this.speed=2.4+Math.random()*1.8;
    this.target=null; this.waitTime=0; this.state='walk'; this.startle=0; this.startleDir=0;
  }
  pickTarget(){ const near=Object.values(this.world.graph).filter(n=>Math.hypot(n.x-this.pos.x,n.z-this.pos.z)<380);
    const pool=near.length?near:Object.values(this.world.graph); const n=pool[Math.floor(Math.random()*pool.length)];
    // pavements/shoulders at the roadside rather than across the veld
    this.target={x:n.x+(Math.random()*16-8),z:n.z+(Math.random()*16-8)}; }
  update(dt,t){
    if(this.startle>0){ this.startle=Math.max(0,this.startle-dt*1.5); this.heading=this.startleDir; this.mesh.rotation.y=this.heading;
      const hop=Math.sin((1-this.startle)*Math.PI)*0.22; this.pos.y=(this.world.heightAt?this.world.heightAt(this.pos.x,this.pos.z):0)+hop;
      animatePerson(this.mesh,t,0.25); this.waitTime=Math.max(this.waitTime,0.3); return; }
    if(this.waitTime>0){ this.waitTime-=dt; animatePerson(this.mesh,t,0.15); return; }
    if(!this.target) this.pickTarget();
    const dx=this.target.x-this.pos.x, dz=this.target.z-this.pos.z, d=Math.hypot(dx,dz);
    if(d<2){ this.pickTarget(); this.waitTime=Math.random()*2; return; }
    this.heading=Math.atan2(dx,dz);
    this.pos.x+=Math.sin(this.heading)*this.speed*dt; this.pos.z+=Math.cos(this.heading)*this.speed*dt; this.pos.y=this.world.heightAt?this.world.heightAt(this.pos.x,this.pos.z):0;
    this.mesh.rotation.y=this.heading;
    animatePerson(this.mesh,t,1);
  }
}

// Procedural WebAudio: engine, horn, siren, radio (original synth loops — no copyrighted music)
export class AudioEngine{
  constructor(){ this.ctx=null; this.muted=false; this.radioOn=false; this.radioTimer=null; this.step=0; }
  init(){ if(this.ctx) return; try{ this.ctx=new (window.AudioContext||window.webkitAudioContext)(); this.master=this.ctx.createGain(); this.master.gain.value=0.5; this.master.connect(this.ctx.destination);
    this.engineOsc=this.ctx.createOscillator(); this.engineOsc.type='sawtooth'; this.engineFilter=this.ctx.createBiquadFilter(); this.engineFilter.type='lowpass'; this.engineFilter.frequency.value=420;
    this.engineGain=this.ctx.createGain(); this.engineGain.gain.value=0; this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master); this.engineOsc.start(); }catch(e){} }
  setEngine(rpm01,running,speedKmh){ if(!this.ctx||this.muted) return; const f=running?55+rpm01*165+(speedKmh||0)*0.4:0; this.engineOsc.frequency.setTargetAtTime(f,this.ctx.currentTime,0.06); this.engineGain.gain.setTargetAtTime(running?0.06+rpm01*0.05:0,this.ctx.currentTime,0.08); }
  beep(freq=760,dur=0.12,type='square',vol=0.15){ if(!this.ctx||this.muted)return; const o=this.ctx.createOscillator(),gn=this.ctx.createGain(); o.type=type;o.frequency.value=freq; gn.gain.setValueAtTime(vol,this.ctx.currentTime); gn.gain.exponentialRampToValueAtTime(0.001,this.ctx.currentTime+dur); o.connect(gn).connect(this.master); o.start(); o.stop(this.ctx.currentTime+dur); }
  horn(){ this.beep(370,0.45,'square',0.22); this.beep(440,0.45,'square',0.18); }
  click(){ this.beep(1200,0.05,'square',0.06); }
  cash(){ [880,1174,1568].forEach((f,i)=>setTimeout(()=>this.beep(f,0.14,'sine',0.16),i*80)); }
  fine(){ this.beep(220,0.3,'square',0.18); setTimeout(()=>this.beep(185,0.4,'square',0.18),160); }
  sirenTick(alt){ this.beep(alt?820:620,0.22,'triangle',0.08); }
  thunder(){ if(!this.ctx||this.muted) return; try{ const dur=1.4, buf=this.ctx.createBuffer(1,this.ctx.sampleRate*dur,this.ctx.sampleRate); const d=buf.getChannelData(0); let last=0;
    for(let i=0;i<d.length;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*3.2*(1-i/d.length); }
    const src=this.ctx.createBufferSource(); src.buffer=buf; const f=this.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=380;
    const gn=this.ctx.createGain(); gn.gain.setValueAtTime(0.7,this.ctx.currentTime); gn.gain.exponentialRampToValueAtTime(0.02,this.ctx.currentTime+dur);
    src.connect(f).connect(gn).connect(this.master); src.start(); }catch(e){} }
  startRadio(station){ this.stopRadio(); if(!this.ctx||this.muted) return; this.radioOn=true;
    const bassNotes={kasi:[55,55,65.4,49],yfm:[49,49,58.3,73.4],metro:[58.3,65.4,55,49]}[station]||[55,55,65.4,49];
    this.radioTimer=setInterval(()=>{ if(this.muted||!this.radioOn) return; const s=this.step++%16;
      if(s%4===0) this.beep(bassNotes[Math.floor(s/4)%4],0.28,'sine',0.22); // amapiano-ish kick/bass pulse (original pattern)
      if(s%2===1) this.beep(6000,0.03,'square',0.015); // hat tick
      if(s===6||s===14) this.beep(330+ (s===14?110:0),0.18,'triangle',0.07);
    },300); }
  stopRadio(){ if(this.radioTimer) clearInterval(this.radioTimer); this.radioOn=false; }
}
