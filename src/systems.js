import { buildVehicleMesh, VEHICLES } from './vehicles.js';
import { shortestPath, seededRandom, dist, resolvePointOBB } from './logic.js';
import { nearestRoadInfo, curvePoints } from './world.js';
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
  const skin=new THREE.MeshStandardMaterial({color:[0x5c3317,0x7a4a21,0x3d2314,0xa0714f][Math.floor(rnd()*4)],roughness:0.75});
  const shirt=new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.92});
  const pants=new THREE.MeshStandardMaterial({color:[0x1e3a5f,0x374151,0x78350f,0x111827,0x7f1d1d][Math.floor(rnd()*5)],roughness:0.92});
  const hairMat=new THREE.MeshStandardMaterial({color:[0x17110c,0x2e1c11,0x6b4423,0xb58a4a,0x8a8d91][Math.floor(rnd()*5)],roughness:0.95});
  const shoeMat=new THREE.MeshStandardMaterial({color:[0x111827,0xffffff,0xdc2626][Math.floor(rnd()*3)],roughness:0.7});
  // Torso: tapered trunk + shoulders + pelvis (face is +Z)
  const torso=new THREE.Mesh(new THREE.CylinderGeometry(0.23,0.31,0.62,10),shirt); torso.position.y=1.16; torso.scale.z=0.78; g.add(torso);
  const shoulders=new THREE.Mesh(new THREE.SphereGeometry(0.3,10,8),shirt); shoulders.scale.set(1.25,0.55,0.8); shoulders.position.y=1.44; g.add(shoulders);
  const pelvis=new THREE.Mesh(new THREE.CylinderGeometry(0.27,0.29,0.3,10),pants); pelvis.position.y=0.8; pelvis.scale.z=0.8; g.add(pelvis);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.1,0.16,8),skin); neck.position.y=1.54; g.add(neck);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.215,12,10),skin); head.scale.set(0.92,1.14,0.98); head.position.y=1.72; g.add(head);
  // Eyes + nose hint (front +Z)
  const eyeMat=new THREE.MeshBasicMaterial({color:0x14100c});
  for(const s of [-1,1]){ const eye=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.03,0.02),eyeMat); eye.position.set(s*0.075,1.74,0.2); g.add(eye); }
  const nose=new THREE.Mesh(new THREE.ConeGeometry(0.035,0.09,6),skin); nose.rotation.x=Math.PI/2.3; nose.position.set(0,1.68,0.21); g.add(nose);
  // Hair styles: crop / bun / long — or a cap
  const hairStyle=rnd();
  if(hairStyle<0.62){ const hair=new THREE.Mesh(new THREE.SphereGeometry(0.225,12,8,0,Math.PI*2,0,Math.PI*0.55),hairMat); hair.scale.set(0.96,1.05,1.02); hair.position.set(0,1.76,-0.015); g.add(hair);
    if(hairStyle>0.42){ const bun=new THREE.Mesh(new THREE.SphereGeometry(0.1,8,6),hairMat); bun.position.set(0,1.86,-0.16); g.add(bun); }
    if(hairStyle>0.52){ const back=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.4,0.1),hairMat); back.position.set(0,1.56,-0.17); g.add(back); } }
  const mkArm=s=>{ const pivot=new THREE.Group(); pivot.position.set(s*0.35,1.42,0);
    const arm=new THREE.Mesh(new THREE.CapsuleGeometry(0.075,0.42,2,7),shirt); arm.position.y=-0.28; pivot.add(arm);
    const hand=new THREE.Mesh(new THREE.SphereGeometry(0.075,7,6),skin); hand.position.y=-0.58; hand.scale.set(0.9,1.15,0.9); pivot.add(hand); g.add(pivot); return pivot; };
  const armL=mkArm(-1), armR=mkArm(1);
  const mkLeg=s=>{ const pivot=new THREE.Group(); pivot.position.set(s*0.14,0.82,0);
    const leg=new THREE.Mesh(new THREE.CapsuleGeometry(0.105,0.44,2,7),pants); leg.position.y=-0.3; pivot.add(leg);
    const shoe=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.08,0.28),shoeMat); shoe.position.set(0,-0.68,0.06); pivot.add(shoe); g.add(pivot); return pivot; };
  const legL=mkLeg(-1), legR=mkLeg(1);
  // Clothing variety: caps (brim forward +Z), carrying bags, dresses/skirts, backpacks (on the back, -Z)
  if(rnd()<0.38){ const cap=new THREE.Mesh(new THREE.SphereGeometry(0.23,10,6,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.9})); cap.position.y=1.83; cap.scale.set(0.96,0.9,1.0); g.add(cap);
    const brim=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.035,0.26),cap.material); brim.position.set(0,1.84,0.26); g.add(brim); }
  if(rnd()<0.3){ const bag=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.48,0.2),new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.85})); bag.position.set(0.08,-0.8,0.06); armR.add(bag); }
  if(rnd()<0.22){ const skirt=new THREE.Mesh(new THREE.CylinderGeometry(0.29,0.47,0.58,12,1,true),new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.95,side:THREE.DoubleSide})); skirt.position.y=0.66; g.add(skirt); }
  if(rnd()<0.25){ const pack=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.52,0.2),new THREE.MeshStandardMaterial({color:[0x374151,0x92400e,0x1e3a8a][Math.floor(rnd()*3)],roughness:0.9})); pack.position.set(0,1.18,-0.3); g.add(pack); }
  if(rnd()<0.18){ const vest=new THREE.Mesh(new THREE.CylinderGeometry(0.27,0.33,0.3,10,1,true),new THREE.MeshStandardMaterial({color:0xf97316,roughness:0.8,side:THREE.DoubleSide})); vest.position.y=1.22; vest.scale.z=0.82; g.add(vest); }
  g.scale.setScalar(0.93+rnd()*0.14);
  g.userData={legL,legR,armL,armR,phase:rnd()*6};
  g.traverse(o=>{if(o.isMesh){ o.geometry.computeBoundingSphere(); o.castShadow=(o.geometry.boundingSphere?.radius||0)>0.16; }});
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
    this.path=shortestPath(this.world.graph,this.world.edges,fromNode,dest); this.pathIdx=1; this._wpFor=-1;
  }
  update(dt,ctx){
    // ctx: {trafficLights, playerPos, others:[{x,z}], time}
    if(this.pathIdx>=this.path.length){ this.pickRoute(nearestNodeFor(this.world,this.pos.x,this.pos.z)); }
    const targetNode=this.world.graph[this.path[this.pathIdx]]; if(!targetNode) return;
    // Follow the road's curved alignment waypoint-by-waypoint
    if(this._wpFor!==this.pathIdx){ this.wp=curvePoints(this.world,this.path[this.pathIdx-1],this.path[this.pathIdx]).slice(1); this._wpFor=this.pathIdx; }
    if(!this.wp||!this.wp.length) this.wp=[targetNode];
    const wp0=this.wp[0];
    const dNode=Math.hypot(targetNode.x-this.pos.x,targetNode.z-this.pos.z);
    // Left-lane offset (South Africa drives on the left)
    const dx=wp0.x-this.pos.x, dz=wp0.z-this.pos.z, d=Math.hypot(dx,dz)||1;
    const ux=dx/d, uz=dz/d; const lft=leftOf(ux,uz), lx=lft.x, lz=lft.z; // LEFT lane (South Africa drives on the left)
    const tx=wp0.x+lx*3.2, tz=wp0.z+lz*3.2;
    const desired=Math.atan2(tx-this.pos.x, tz-this.pos.z); // heading where forward = -Z when rotation 0: we use rotation.y = atan2(dx,dz)+PI offset in mesh placement
    let diff=normAngle(desired - this.heading);
    // Cruise by road class: freeways faster (N-routes fastest), gravel slower
    const ekey=[this.path[this.pathIdx-1],this.path[this.pathIdx]].sort().join('|'); const em=this.world.meta?.[ekey];
    let cruiseEff=this.cruise;
    if(em?.freeway) cruiseEff=Math.min(36,this.cruise*(em.cls[0]==='N'?1.55:1.3));
    else if(em?.cls==='gravel'||this.world.surface?.[ekey]==='gravel') cruiseEff=this.cruise*0.55;
    // Red light stop: if approaching a signalised node within 16u and red for this phase
    let targetSpeed=cruiseEff;
    // React to the player's horn: brake, and occasionally honk back
    if(ctx.horn&&ctx.time-ctx.horn.at<0.7){ const hd=Math.hypot(ctx.horn.x-this.pos.x,ctx.horn.z-this.pos.z);
      if(hd<17){ targetSpeed=0; if(this._honkBackAt!==ctx.horn.at){ this._honkBackAt=ctx.horn.at; ctx.onHonkBack?.(); } } }
    const tl=ctx.trafficLights?.find(t=>t.nodeId===this.path[this.pathIdx]);
    if(tl && dNode<20){ const st=lightState(tl,ctx.time); if(st==='red') targetSpeed=0; else if(st==='amber') targetSpeed=Math.min(targetSpeed,8); }
    // Collision avoidance: vehicle ahead
    for(const o of ctx.others||[]){ if(o===this) continue; const ox=o.pos?o.pos.x:o.x, oz=o.pos?o.pos.z:o.z; const ahead=(ox-this.pos.x)*ux+(oz-this.pos.z)*uz; const side=Math.abs((ox-this.pos.x)*lx+(oz-this.pos.z)*lz);
      if(ahead>0&&ahead<11&&side<4){ targetSpeed=Math.min(targetSpeed,0); break; } }
    if(ctx.playerPos){ const ahead=(ctx.playerPos.x-this.pos.x)*ux+(ctx.playerPos.z-this.pos.z)*uz; const side=Math.abs((ctx.playerPos.x-this.pos.x)*lx+(ctx.playerPos.z-this.pos.z)*lz);
      if(ahead>0&&ahead<10&&side<3.5) targetSpeed=0; }
    this.speed += Math.sign(targetSpeed-this.speed)*Math.min(Math.abs(targetSpeed-this.speed), (targetSpeed>this.speed?9:22)*dt);
    this.heading += diff*Math.min(1,dt*3.2);
    this.pos.x += Math.sin(this.heading)*this.speed*dt; // heading defined so forward vector = (sin, cos) in xz; mesh rotation set accordingly
    this.pos.z += Math.cos(this.heading)*this.speed*dt;
    // Buildings are solid for traffic too: resolve the centre out of any OBB entered
    if(this.world.colliders){ const specO=this.mesh.userData.spec; const margin=specO?specO.len*0.3:1.5;
      for(const c of this.world.colliders){ if(c.circle) continue; const dx=c.x-this.pos.x,dz=c.z-this.pos.z; const bound=Math.hypot(c.hw,c.hd)+margin+1; if(Math.abs(dx)>bound||Math.abs(dz)>bound) continue;
        const rp=resolvePointOBB(this.pos.x,this.pos.z,c,margin); if(rp){ this.pos.x=rp.x; this.pos.z=rp.z; this.speed*=0.7; break; } } }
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
    if(Math.hypot(wp0.x-this.pos.x,wp0.z-this.pos.z)<6) this.wp.shift();
    if((!this.wp||this.wp.length===0)&&dNode<8){ this.pathIdx++; this._wpFor=-1; }
  }
}
export function lightState(tl,time){
  const cycle=24; const t=((time+tl.phase*6)%cycle+cycle)%cycle;
  return t<11?'green': t<14?'amber':'red';
}
export function nearestNodeFor(world,x,z){ let best=null,bd=1e18; for(const n of Object.values(world.graph)){ const d=(n.x-x)**2+(n.z-z)**2; if(d<bd){bd=d;best=n.id;} } return best; }
export function normAngle(a){ while(a>Math.PI)a-=Math.PI*2; while(a<-Math.PI)a+=Math.PI*2; return a; }
// Left of travel direction (ux,uz) in Three.js right-handed XZ (y-up). Heading north f=(0,-1) -> left=west=(-1,0); heading east f=(1,0) -> left=north=(0,-1). The old (-uz,ux) was the RIGHT side.
export function leftOf(ux,uz){ return {x:uz,z:-ux}; }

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
    // Freeways are no-pedestrian zones: step off the carriageway immediately
    { const info=nearestRoadInfo(this.world,this.pos.x,this.pos.z);
      if(info.freeway&&info.dist<13){ const sx=this.pos.x-info.px, sz=this.pos.z-info.pz, sl=Math.hypot(sx,sz)||1;
        this.pos.x+=sx/sl*7*dt; this.pos.z+=sz/sl*7*dt; this.pos.y=this.world.heightAt?this.world.heightAt(this.pos.x,this.pos.z):0;
        this.mesh.rotation.y=Math.atan2(sx,sz); this.target=null; animatePerson(this.mesh,t,1); return; } }
    if(!this.target) this.pickTarget();
    const dx=this.target.x-this.pos.x, dz=this.target.z-this.pos.z, d=Math.hypot(dx,dz);
    if(d<2){ this.pickTarget(); this.waitTime=Math.random()*2; return; }
    this.heading=Math.atan2(dx,dz);
    this.pos.x+=Math.sin(this.heading)*this.speed*dt; this.pos.z+=Math.cos(this.heading)*this.speed*dt; this.pos.y=this.world.heightAt?this.world.heightAt(this.pos.x,this.pos.z):0;
    this.mesh.rotation.y=this.heading;
    // Buildings are solid for pedestrians too
    if(this.world.colliders){ for(const c of this.world.colliders){ if(c.circle) continue; const dx=c.x-this.pos.x,dz=c.z-this.pos.z; const bound=Math.hypot(c.hw,c.hd)+1.5; if(Math.abs(dx)>bound||Math.abs(dz)>bound) continue;
      const rp=resolvePointOBB(this.pos.x,this.pos.z,c,0.45); if(rp){ this.pos.x=rp.x; this.pos.z=rp.z; this.pos.y=this.world.heightAt?this.world.heightAt(rp.x,rp.z):0; break; } } }
    animatePerson(this.mesh,t,1);
  }
}

// Bicycle + rider: local/gravel roads only (bicycles are prohibited on freeways in SA)
export function makeBicycle(THREE,seed=5){
  const g=new THREE.Group();
  const frameM=new THREE.MeshStandardMaterial({color:[0xdc2626,0x2563eb,0x16a34a,0xf97316][Math.floor(Math.random()*4)],roughness:0.4,metalness:0.5});
  const tyreM=new THREE.MeshStandardMaterial({color:0x151515,roughness:0.9});
  const metalM=new THREE.MeshStandardMaterial({color:0xb8bec6,roughness:0.35,metalness:0.7});
  const wheels=[];
  for(const wz of [-0.55,0.55]){ const spin=new THREE.Group(); spin.position.set(0,0.34,wz);
    const tyre=new THREE.Mesh(new THREE.TorusGeometry(0.3,0.045,6,16),tyreM); tyre.rotation.y=Math.PI/2; spin.add(tyre);
    for(let si=0;si<3;si++){ const spoke=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.58,0.03),metalM); spoke.rotation.x=si*Math.PI/3; spin.add(spoke); }
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.1,8),metalM); hub.rotation.z=Math.PI/2; spin.add(hub);
    g.add(spin); wheels.push(spin); }
  const tube=(x,y,z,len,rx,rz=0)=>{ const m=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,len,7),frameM); m.position.set(x,y,z); m.rotation.x=rx; m.rotation.z=rz; g.add(m); return m; };
  tube(0,0.58,-0.22,0.72,1.15);            // down tube (head->bottom bracket, approx)
  tube(0,0.8,-0.02,0.62,Math.PI/2.15);     // top tube
  tube(0,0.55,0.24,0.55,0.5);              // seat tube
  tube(0,0.52,0.42,0.62,0.95);             // seat stay
  tube(0,0.5,-0.44,0.66,0.35);             // fork
  const bars=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,0.5,7),metalM); bars.rotation.z=Math.PI/2; bars.position.set(0,0.92,-0.5); g.add(bars);
  const seat=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.06,0.3),new THREE.MeshStandardMaterial({color:0x111827,roughness:0.8})); seat.position.set(0,0.84,0.2); g.add(seat);
  const rider=makePerson(THREE,seed); rider.position.set(0,0.5,0.18); rider.rotation.y=Math.PI; g.add(rider);
  if(rider.userData.armL){ rider.userData.armL.rotation.x=0.95; rider.userData.armR.rotation.x=0.95; }
  g.userData={wheels,rider};
  g.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  return g;
}
export class Bicycle{
  constructor(THREE,world,scene,x,z){
    this.mesh=makeBicycle(THREE,Math.floor(Math.random()*9999)+3); this.mesh.position.set(x,0,z); scene.add(this.mesh);
    this.world=world; this.pos=this.mesh.position; this.heading=0; this.speed=4.2+Math.random()*1.8;
    this.edgesF=world.edges.filter(([a,b])=>!world.meta?.[[a,b].sort().join('|')]?.freeway);
    this.nodesF=[...new Set(this.edgesF.flat())];
    this.path=[]; this.pathIdx=0; this.pickPath(nearestNodeFor(world,x,z));
  }
  pickPath(from){ const dest=this.nodesF[Math.floor(Math.random()*this.nodesF.length)]; this.path=shortestPath(this.world.graph,this.edgesF,from,dest); this.pathIdx=1; this._wpFor=-1; }
  update(dt,t){
    if(this.pathIdx>=this.path.length) this.pickPath(nearestNodeFor(this.world,this.pos.x,this.pos.z));
    const node=this.world.graph[this.path[this.pathIdx]]; if(!node) return;
    if(this._wpFor!==this.pathIdx){ this.wp=curvePoints(this.world,this.path[this.pathIdx-1],this.path[this.pathIdx]).slice(1); this._wpFor=this.pathIdx; }
    if(!this.wp||!this.wp.length) this.wp=[node];
    const wp0=this.wp[0];
    const dx=wp0.x-this.pos.x, dz=wp0.z-this.pos.z, d=Math.hypot(dx,dz)||1;
    const dNode=Math.hypot(node.x-this.pos.x,node.z-this.pos.z);
    const ux=dx/d, uz=dz/d; const lft=leftOf(ux,uz), lx=lft.x, lz=lft.z; // keep LEFT (SA side of the road, near the edge)
    const tx=wp0.x+lx*3.8, tz=wp0.z+lz*3.8;
    this.heading=Math.atan2(tx-this.pos.x,tz-this.pos.z);
    this.pos.x+=Math.sin(this.heading)*this.speed*dt; this.pos.z+=Math.cos(this.heading)*this.speed*dt;
    this.pos.y=this.world.heightAt?this.world.heightAt(this.pos.x,this.pos.z):0;
    this.mesh.rotation.y=this.heading+Math.PI;
    this.mesh.rotation.z=clamp(-normAngle(this.heading-(this._ph||0))*1.4,-0.18,0.18); this._ph=this.heading;
    for(const w of this.mesh.userData.wheels) w.rotation.x+=this.speed*dt/0.34;
    const r=this.mesh.userData.rider;
    if(r?.userData?.legL){ const p=Math.sin(t*7+this.speed); r.userData.legL.rotation.x=0.8+p*0.45; r.userData.legR.rotation.x=0.8-p*0.45; r.position.y=0.5+Math.abs(Math.sin(t*7))*0.035; }
    if(Math.hypot(wp0.x-this.pos.x,wp0.z-this.pos.z)<5) this.wp.shift();
    if((!this.wp||this.wp.length===0)&&dNode<7){ this.pathIdx++; this._wpFor=-1; }
  }
}

// Procedural WebAudio: engine, horn, siren, radio (original synth loops — no copyrighted music)
export class AudioEngine{
  constructor(){ this.ctx=null; this.muted=false; this.radioOn=false; this.radioTimer=null; this.step=0; }
  init(){ if(this.ctx) return; try{ this.ctx=new (window.AudioContext||window.webkitAudioContext)(); this.master=this.ctx.createGain(); this.master.gain.value=this.soundBoost?0.85:0.5; this.master.connect(this.ctx.destination);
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
