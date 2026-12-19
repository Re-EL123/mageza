import { buildVehicleMesh, VEHICLES, mergeStaticMeshes } from './vehicles.js';
import { shortestPath, seededRandom, dist, resolvePointOBB, colliderIndexFor } from './logic.js';
import { PERSONALITIES, personalityFor, CAUSES } from './drivefeel.js';
import { nearestRoadInfo, curvePoints } from './world.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Road users stand on the same lifted road surface the player does (not bare terrain).
const groundY=(world,x,z)=>(world.heightAt?world.heightAt(x,z):0)+(world.roadLiftAt?world.roadLiftAt(x,z):0);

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
let _fabricTex=null;
function fabricBump(THREE){
  if(_fabricTex) return _fabricTex;
  const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d');
  g.fillStyle='#8a8a8a'; g.fillRect(0,0,128,128);
  for(let y=0;y<128;y+=3) for(let x=0;x<128;x+=3){ g.fillStyle=((x+y)/3)%2?'#9a9a9a':'#767676'; g.fillRect(x,y,2,2); }
  for(let i=0;i<900;i++){ g.fillStyle=i%2?'#a5a5a5':'#6f6f6f'; g.fillRect(Math.random()*128,Math.random()*128,1.5,1.5); }
  const tex=new THREE.CanvasTexture(c); tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(3,3); _fabricTex=tex; return tex;
}
export function makePerson(THREE,seed=1){
  const rnd=seededRandom(seed*7919+13); const g=new THREE.Group();
  const skin=new THREE.MeshStandardMaterial({color:[0x5c3317,0x7a4a21,0x3d2314,0xa0714f,0x8a5a34][Math.floor(rnd()*5)],roughness:0.58,metalness:0});
  const shirt=new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.92,bumpMap:fabricBump(THREE),bumpScale:0.12});
  const pants=new THREE.MeshStandardMaterial({color:[0x1e3a5f,0x374151,0x78350f,0x111827,0x7f1d1d][Math.floor(rnd()*5)],roughness:0.94,bumpMap:fabricBump(THREE),bumpScale:0.12});
  const hairMat=new THREE.MeshStandardMaterial({color:[0x17110c,0x2e1c11,0x6b4423,0xb58a4a,0x8a8d91][Math.floor(rnd()*5)],roughness:0.88});
  const shoeMat=new THREE.MeshStandardMaterial({color:[0x111827,0xffffff,0xdc2626,0x374151][Math.floor(rnd()*4)],roughness:0.62});
  const soleMat=new THREE.MeshStandardMaterial({color:0xe8e6e1,roughness:0.85});
  const hasSkirt=rnd()<0.18; const shorts=!hasSkirt&&rnd()<0.28;
  // Torso: lathed profile (waist -> chest -> shoulders), flattened front-to-back, face is +Z
  const prof=[[0.02,0],[0.29,0.02],[0.305,0.16],[0.27,0.34],[0.26,0.5],[0.295,0.66],[0.27,0.78],[0.11,0.86]];
  const torso=new THREE.Mesh(new THREE.LatheGeometry(prof.map(q=>new THREE.Vector2(q[0],q[1])),11),shirt);
  torso.position.y=0.78; torso.scale.z=0.76; g.add(torso);
  const shoulders=new THREE.Mesh(new THREE.SphereGeometry(0.3,10,8),shirt); shoulders.scale.set(1.22,0.55,0.8); shoulders.position.y=1.44; g.add(shoulders);
  const pelvis=new THREE.Mesh(new THREE.CylinderGeometry(0.27,0.29,0.3,10),pants); pelvis.position.y=0.8; pelvis.scale.z=0.8; g.add(pelvis);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.1,0.16,8),skin); neck.position.y=1.54; g.add(neck);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.215,12,10),skin); head.scale.set(0.92,1.14,0.98); head.position.y=1.72; g.add(head);
  // Face: ears, brows, eyes, nose, mouth
  const darkMat=new THREE.MeshBasicMaterial({color:0x14100c});
  for(const s of [-1,1]){
    const ear=new THREE.Mesh(new THREE.SphereGeometry(0.045,6,5),skin); ear.position.set(s*0.195,1.71,0); ear.scale.set(0.6,1,0.8); g.add(ear);
    const eye=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.03,0.02),darkMat); eye.position.set(s*0.075,1.74,0.2); g.add(eye);
    const brow=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.016,0.02),hairMat); brow.position.set(s*0.078,1.795,0.195); brow.rotation.z=-s*0.14; g.add(brow); }
  const nose=new THREE.Mesh(new THREE.ConeGeometry(0.035,0.09,6),skin); nose.rotation.x=Math.PI/2.3; nose.position.set(0,1.68,0.21); g.add(nose);
  const mouth=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.015,0.015),new THREE.MeshStandardMaterial({color:0x6b3a2e,roughness:0.7})); mouth.position.set(0,1.615,0.2); g.add(mouth);
  // Hair: crop / afro / braids / beanie / bald / long
  const hairStyle=rnd();
  if(hairStyle<0.34){ const hair=new THREE.Mesh(new THREE.SphereGeometry(0.225,12,8,0,Math.PI*2,0,Math.PI*0.55),hairMat); hair.scale.set(0.96,1.05,1.02); hair.position.set(0,1.76,-0.015); g.add(hair);
    if(hairStyle>0.24){ const bun=new THREE.Mesh(new THREE.SphereGeometry(0.1,8,6),hairMat); bun.position.set(0,1.86,-0.16); g.add(bun); } }
  else if(hairStyle<0.46){ const af=new THREE.Mesh(new THREE.SphereGeometry(0.27,10,8),hairMat); af.scale.set(1.05,0.95,1.05); af.position.set(0,1.81,-0.02); g.add(af);
    for(let i=0;i<5;i++){ const pf=new THREE.Mesh(new THREE.SphereGeometry(0.11,7,6),hairMat); const a=i/5*Math.PI*2; pf.position.set(Math.cos(a)*0.17,1.9+(i%2)*0.05,Math.sin(a)*0.17-0.02); g.add(pf); } }
  else if(hairStyle<0.58){ const cap=new THREE.Mesh(new THREE.SphereGeometry(0.228,12,8,0,Math.PI*2,0,Math.PI*0.5),hairMat); cap.scale.set(0.97,1.02,1.03); cap.position.set(0,1.77,-0.015); g.add(cap);
    for(const s of [-1,1]){ const braid=new THREE.Mesh(new THREE.CapsuleGeometry(0.05,0.32,2,6),hairMat); braid.position.set(s*0.21,1.5,0.04); braid.rotation.z=s*0.1; g.add(braid);
      const bead=new THREE.Mesh(new THREE.SphereGeometry(0.038,6,5),new THREE.MeshStandardMaterial({color:0xd9a441,roughness:0.35,metalness:0.6})); bead.position.set(s*0.23,1.28,0.04); g.add(bead); } }
  else if(hairStyle<0.68){ const beanMat=new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.95,bumpMap:fabricBump(THREE),bumpScale:0.1});
    const bean=new THREE.Mesh(new THREE.SphereGeometry(0.232,12,8,0,Math.PI*2,0,Math.PI*0.52),beanMat); bean.scale.set(0.98,1.04,1.04); bean.position.set(0,1.75,-0.01); g.add(bean);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(0.205,0.045,6,14),beanMat); rim.rotation.x=Math.PI/2; rim.position.set(0,1.78,0); rim.scale.set(0.92,1,1); g.add(rim); }
  else if(hairStyle<0.76){ /* bald: bare head, skin does the work */ }
  else { const hair=new THREE.Mesh(new THREE.SphereGeometry(0.225,12,8,0,Math.PI*2,0,Math.PI*0.55),hairMat); hair.scale.set(0.96,1.05,1.02); hair.position.set(0,1.76,-0.015); g.add(hair);
    const back=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.4,0.1),hairMat); back.position.set(0,1.56,-0.17); g.add(back);
    if(rnd()<0.5){ const bun=new THREE.Mesh(new THREE.SphereGeometry(0.1,8,6),hairMat); bun.position.set(0,1.86,-0.16); g.add(bun); } }
  // Arms: sleeved upper arm + forearm (skin or sleeve) + hand with thumb
  const mkArm=s=>{ const pivot=new THREE.Group(); pivot.position.set(s*0.35,1.42,0);
    const longSleeve=rnd()<0.45;
    const upper=new THREE.Mesh(new THREE.CapsuleGeometry(0.078,longSleeve?0.3:0.15,2,7),shirt); upper.position.y=-0.17; pivot.add(upper);
    const elbow=new THREE.Group(); elbow.position.y=-0.33; pivot.add(elbow); // forearm and hand swing from here
    const fore=new THREE.Mesh(new THREE.CapsuleGeometry(0.062,0.24,2,7),longSleeve?shirt:skin); fore.position.y=-0.13; elbow.add(fore);
    const hand=new THREE.Group(); hand.position.y=-0.30; elbow.add(hand);
    const palm=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.11,0.04),skin); palm.position.y=-0.04; hand.add(palm);
    const thumb=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.07,0.035),skin); thumb.position.set(-s*0.05,-0.03,0.012); thumb.rotation.z=s*0.5; hand.add(thumb);
    for(let fi=0;fi<4;fi++){ const finger=new THREE.Mesh(new THREE.BoxGeometry(0.015,0.055,0.028),skin); finger.position.set(-0.026+fi*0.017,-0.105,0); hand.add(finger); }
    pivot.userData.elbow=elbow; g.add(pivot); return pivot; };
  const armL=mkArm(-1), armR=mkArm(1);
  // Legs: thigh + shin on a knee pivot + shoe with sole and toe (skin shins with shorts/skirt)
  const mkLeg=s=>{ const pivot=new THREE.Group(); pivot.position.set(s*0.14,0.82,0);
    const thigh=new THREE.Mesh(new THREE.CapsuleGeometry(0.105,0.28,2,7),pants); thigh.position.y=-0.19; pivot.add(thigh);
    const knee=new THREE.Group(); knee.position.y=-0.4; pivot.add(knee);
    const shin=new THREE.Mesh(new THREE.CapsuleGeometry(0.08,0.28,2,7),(shorts||hasSkirt)?skin:pants); shin.position.y=-0.18; knee.add(shin);
    const shoeG=new THREE.Group(); shoeG.position.set(0,-0.36,0.02); knee.add(shoeG); // ankle pivot: heel strike / toe-off
    const shoe=new THREE.Mesh(new THREE.BoxGeometry(0.11,0.075,0.26),shoeMat); shoe.position.set(0,0.01,0.02); shoeG.add(shoe);
    const sole=new THREE.Mesh(new THREE.BoxGeometry(0.115,0.032,0.285),soleMat); sole.position.set(0,-0.028,0.02); shoeG.add(sole);
    const toe=new THREE.Mesh(new THREE.SphereGeometry(0.058,7,6),shoeMat); toe.scale.set(0.95,0.65,1); toe.position.set(0,0.005,0.15); shoeG.add(toe);
    g.add(pivot); return {pivot,knee,ankle:shoeG}; };
  const ll=mkLeg(-1), lr=mkLeg(1);
  // Clothing variety: caps (brim forward +Z), carrying bags, dresses/skirts, backpacks (on the back, -Z)
  if(rnd()<0.3){ const capMat=new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.9});
    const cap=new THREE.Mesh(new THREE.SphereGeometry(0.23,10,6,0,Math.PI*2,0,Math.PI/2),capMat); cap.position.y=1.83; cap.scale.set(0.96,0.9,1.0); g.add(cap);
    const brim=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.035,0.26),capMat); brim.position.set(0,1.84,0.26); g.add(brim); }
  if(rnd()<0.28){ const bag=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.48,0.2),new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.85})); bag.position.set(0.08,-0.8,0.06); armR.add(bag); }
  if(hasSkirt){ const skirt=new THREE.Mesh(new THREE.CylinderGeometry(0.29,0.47,0.58,12,1,true),new THREE.MeshStandardMaterial({color:PED_COLOURS[Math.floor(rnd()*PED_COLOURS.length)],roughness:0.95,side:THREE.DoubleSide,bumpMap:fabricBump(THREE),bumpScale:0.1})); skirt.position.y=0.66; g.add(skirt); }
  if(rnd()<0.25){ const pack=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.52,0.2),new THREE.MeshStandardMaterial({color:[0x374151,0x92400e,0x1e3a8a][Math.floor(rnd()*3)],roughness:0.9})); pack.position.set(0,1.18,-0.3); g.add(pack); }
  if(rnd()<0.18){ const vest=new THREE.Mesh(new THREE.CylinderGeometry(0.27,0.33,0.3,10,1,true),new THREE.MeshStandardMaterial({color:0xf97316,roughness:0.8,side:THREE.DoubleSide})); vest.position.y=1.22; vest.scale.z=0.82; g.add(vest); }
  // Build + height variety (silhouette, not just colour)
  const widthS=0.9+rnd()*0.28, heightS=0.93+rnd()*0.15;
  g.scale.set(widthS,heightS,widthS);
  // Everything hangs off a body group so gait can add hip sway / bob / lean without fighting
  // the root transform that callers position and turn each frame.
  const body=new THREE.Group();
  for(const ch of [...g.children]) body.add(ch);
  g.add(body);
  g.userData={legL:ll.pivot,legR:lr.pivot,shinL:ll.knee,shinR:lr.knee,ankleL:ll.ankle,ankleR:lr.ankle,armL,armR,body,head,phase:rnd()*6,
    gait:0.88+rnd()*0.26, pace:0.9+rnd()*0.24,                      // each walker moves differently
    sway:0.028+rnd()*0.028, shoulder:0.035+rnd()*0.035, bob:0.02+rnd()*0.02,
    lean:0.025+rnd()*0.05, posture:(rnd()-0.5)*0.07, fidgetSeed:rnd()*100,
    turnRate:5.5+rnd()*3.5};
  // Merge static face/hair/shoe detail by material; keep every animated pivot.
  { const keep=new Set(Object.values(g.userData).filter(v=>v&&v.isObject3D));
    keep.add(body); mergeStaticMeshes(THREE,g,keep); }
  g.traverse(o=>{if(o.isMesh){ o.geometry.computeBoundingSphere(); o.castShadow=(o.geometry.boundingSphere?.radius||0)>0.16; }});
  return g;
}
const dampTo=(cur,tgt,k,dt)=>cur+(tgt-cur)*(1-Math.exp(-k*dt));
export function animatePerson(g,t,speedFactor=1){
  const u=g.userData; if(!u||!u.legL) return;
  const dt=Math.min(0.06,Math.max(0.001,t-(u._lastT??t))); u._lastT=t; // framerate-independent smoothing
  const mv=Math.min(1.25,speedFactor);
  const ph=t*(9*u.gait*u.pace)+u.phase, s=Math.sin(ph)*0.55*mv;
  u.legL.rotation.x=s; u.legR.rotation.x=-s;
  // arms counter-swing against the legs, with a little elbow follow-through
  u.armL.rotation.x=dampTo(u.armL.rotation.x,-s*0.8,14,dt);
  u.armR.rotation.x=dampTo(u.armR.rotation.x,s*0.8,14,dt);
  const c=Math.cos(ph); // heel-kick knee flex: only on the FORWARD swing (sin decreasing), or it reads as walking backwards
  const kneeL=Math.max(0,-c)*0.62*mv, kneeR=Math.max(0,c)*0.62*mv;
  if(u.shinL) u.shinL.rotation.x=kneeL;
  if(u.shinR) u.shinR.rotation.x=kneeR;
  // elbows follow through (bend most when the arm swings forward), ankles roll heel-strike -> toe-off
  if(u.armL.userData?.elbow) u.armL.userData.elbow.rotation.x=dampTo(u.armL.userData.elbow.rotation.x,-0.15-Math.max(0,-u.armL.rotation.x)*0.9,12,dt);
  if(u.armR.userData?.elbow) u.armR.userData.elbow.rotation.x=dampTo(u.armR.userData.elbow.rotation.x,-0.15-Math.max(0,-u.armR.rotation.x)*0.9,12,dt);
  if(u.ankleL) u.ankleL.rotation.x=dampTo(u.ankleL.rotation.x,Math.max(0,s)*0.35-kneeL*0.3,12,dt);
  if(u.ankleR) u.ankleR.rotation.x=dampTo(u.ankleR.rotation.x,Math.max(0,-s)*0.35-kneeR*0.3,12,dt);
  const b=u.body;
  if(b){
    b.rotation.z=u.sway*Math.sin(ph)*mv;                    // hip sway
    b.rotation.y=-u.shoulder*Math.sin(ph)*mv;               // shoulders counter-rotate
    b.position.y=Math.abs(Math.cos(ph))*u.bob*mv;           // vertical bob at double step rate
    b.position.x=0;
    b.rotation.x=u.posture+u.lean*mv;                       // forward lean scales with pace
    b.scale.y=1+Math.sin(t*1.7+u.fidgetSeed)*0.008*(1-Math.min(1,speedFactor*2)); // breathing
  }
  // Idle life: weight shifts, looking around, a phone check, a scratch. Blended by how still they are.
  const idle=1-Math.min(1,speedFactor*3);
  const h=u.head;
  if(idle>0.05&&b){
    const sd=u.fidgetSeed, cyc=(t*0.22+sd)%1;
    b.rotation.z+=Math.sin(t*0.9+sd)*0.03*idle;              // weight shift
    b.position.x=Math.sin(t*0.45+sd)*0.02*idle;
    if(h){
      let hy=Math.sin(t*0.5+sd)*0.45, hx=0;
      if(cyc<0.14){ hy=0; hx=0.5; }                           // phone check: head down
      else if(cyc<0.2){ hx=-0.1; hy=Math.sin(t*7)*0.2; }      // scratch: head jiggles
      else if(cyc<0.3){ hy=Math.sin(t*0.8+sd)*0.15; }         // glance about
      h.rotation.y=dampTo(h.rotation.y,hy*idle,4,dt);
      h.rotation.x=dampTo(h.rotation.x,hx*idle,5,dt);
      if(cyc<0.14) u.armR.rotation.x=dampTo(u.armR.rotation.x,-1.25,7,dt);
      else if(cyc<0.2) u.armR.rotation.x=dampTo(u.armR.rotation.x,-2.0,9,dt);
    }
  } else if(h){
    h.rotation.y=dampTo(h.rotation.y,0,4,dt); h.rotation.x=dampTo(h.rotation.x,0,4,dt);
    if(u.armR.rotation.x<-1.2) u.armR.rotation.x=dampTo(u.armR.rotation.x,0,6,dt);
  }
}
// Seated passengers: respond to real acceleration (pitch), cornering (roll), road bumps,
// head lurch on hard stops and nodding off on long steady hauls.
export function animateSeated(m,dt,opts={}){
  const u=m?.userData; if(!u||!u.body) return;
  const st=u.seatAnim||(u.seatAnim={pitch:0,roll:0,lurch:0,drowsy:0});
  const accel=opts.accel||0, lateral=opts.lateral||0, bump=opts.bump||0, speed=opts.speed||0, trip=opts.trip||0;
  st.pitch=dampTo(st.pitch,accel*0.012,5,dt);
  st.roll=dampTo(st.roll,lateral*0.014,4,dt);
  const shake=Math.sin((opts.time||0)*13+m.id)*bump*0.02*Math.min(1,speed/10);
  u.body.rotation.x=st.pitch+shake;
  u.body.rotation.z=st.roll+Math.sin((opts.time||0)*2.2+m.id)*0.006;
  // head: whiplash on deceleration, droop when tired and steady, snap awake on any change
  const h=u.head;
  if(h){
    st.lurch=dampTo(st.lurch,accel< -6?-0.4:accel>5?0.22:0,6,dt);
    const tired=Math.min(1,Math.max(0,(trip-90)/120));
    const steady=trip>120&&Math.abs(accel)<1.2?1:0;
    st.drowsy=dampTo(st.drowsy,tired*steady,0.35,dt);
    h.rotation.x=st.lurch-st.drowsy*0.55+Math.sin((opts.time||0)*0.7+m.id)*st.drowsy*0.08;
    h.rotation.z=st.drowsy*0.18+Math.sin((opts.time||0)*1.3+m.id)*0.01;
    h.rotation.y=dampTo(h.rotation.y,Math.sin((opts.time||0)*0.23+m.id)*(1-st.drowsy)*0.35,1.5,dt);
  }
  u.armL.rotation.x=dampTo(u.armL.rotation.x,-0.75+st.pitch*1.5,6,dt);
  u.armR.rotation.x=dampTo(u.armR.rotation.x,-0.9+st.pitch*1.5,6,dt);
}

// Earliest vehicle whose swept path comes within minD of (x,z) within lookT seconds.
// list entries: {x,z,vx,vz,ref?}; skip = own entry to ignore (bicycles are in the list too).
export function threatAt(list,x,z,lookT=1.3,minD=3,skip=null){
  let worst=null;
  for(const v of list||[]){ if(skip&&v.ref===skip) continue; const sp2=v.vx*v.vx+v.vz*v.vz; if(sp2<1) continue;
    const rx=x-v.x, rz=z-v.z; let tt=(rx*v.vx+rz*v.vz)/sp2; tt=tt<0?0:tt>lookT?lookT:tt; // time of closest approach in [0,lookT]
    const cxp=v.x+v.vx*tt, czp=v.z+v.vz*tt; const d=Math.hypot(x-cxp,z-czp);
    if(d<minD&&(!worst||tt<worst.tt)) worst={tt,d,v}; }
  return worst;
}
export class TrafficCar{
  constructor(THREE,world,scene,typeId,color){
    this.mesh=buildVehicleMesh(THREE,typeId,{color,plain:true,envMap:world.envMap||null}); scene.add(this.mesh);
    this.world=world; this.speed=0; this.heading=0; this.pos=this.mesh.position;
    this.path=[]; this.pathIdx=0; this.cruise=11+Math.random()*10; this.wait=0; this.laneOff=3.2; this._overtaking=false; this._overtakeT=0; this._blockedT=0;
    this.key=Math.random();
    this.personality=personalityFor(Math.floor(this.key*1e6)); this.pm=PERSONALITIES[this.personality];
  }
  setPos(x,z){ this.pos.set(x,0,z); }
  pickRoute(fromNode){
    // Destination weighted by SA road class (TRH26 volumes): freeway/arterial nodes attract most trips,
    // locals and gravel least — traffic concentrates where real SA traffic concentrates.
    const w=this.world;
    if(!w._destW){ const ids=Object.keys(w.graph); const cum=[]; let tot=0;
      const weightOf=id=>{ let m=0.35; for(const [a,b] of w.edges){ if(a!==id&&b!==id) continue; const ek=[a,b].sort().join('|'); const em=w.meta?.[ek]; if(!em) continue;
        const gravel=em.cls==='gravel'||w.surface?.[ek]==='gravel';
        const v=em.freeway?((em.cls||'')[0]==='N'?6:4.5):(em.cls||'').startsWith('R')?3.2:(em.cls||'').startsWith('M')?2.4:gravel?0.4:1;
        if(v>m) m=v; } return m; };
      for(const id of ids){ tot+=weightOf(id); cum.push(tot); }
      w._destW={ids,cum,tot}; }
    let r=Math.random()*w._destW.tot, lo=0, hi=w._destW.cum.length-1;
    while(lo<hi){ const mid=(lo+hi)>>1; if(w._destW.cum[mid]<r) lo=mid+1; else hi=mid; }
    const dest=w._destW.ids[lo];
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
    // Left-lane travel (South Africa drives on the left) with an awareness layer on top
    const dx=wp0.x-this.pos.x, dz=wp0.z-this.pos.z, d=Math.hypot(dx,dz)||1;
    const ux=dx/d, uz=dz/d; const lft=leftOf(ux,uz), lx=lft.x, lz=lft.z;
    // Cruise by road class: freeways faster (N-routes fastest), gravel slower
    const ekey=[this.path[this.pathIdx-1],this.path[this.pathIdx]].sort().join('|'); const em=this.world.meta?.[ekey];
    let cruiseEff=this.cruise*this.pm.cruise;
    // visible congestion cause slows the approach to a known blockage
    if(ctx.causes){ for(const c of ctx.causes){ const dd=Math.hypot(c.x-this.pos.x,c.z-this.pos.z); if(dd<c.r) cruiseEff*=CAUSES[c.type]?.slow||0.7; } }
    if(em?.freeway) cruiseEff=Math.min(36,this.cruise*(em.cls[0]==='N'?1.55:1.3)*this.pm.cruise);
    else if(em?.cls==='gravel'||this.world.surface?.[ekey]==='gravel') cruiseEff=this.cruise*0.55;
    let targetSpeed=cruiseEff;
    // --- Signalised junction: stop at the line, never inside the box ---
    const tl=ctx.trafficLights?.find(t=>t.nodeId===this.path[this.pathIdx]);
    const halfLen=(this.mesh.userData.spec?.len||5)/2;
    let heldForSignal=false;
    if(tl){
      const st=lightState(tl,ctx.time,tl.approachGroup?.[this.path[this.pathIdx-1]]||0);
      const dStop=dNode-(halfLen+2.5);                 // front bumper to the stop line
      const brakeDist=this.speed*this.speed/(2*20)+1.2;
      if(st!=='green'&&dStop>0&&dStop<45&&dStop>brakeDist){
        targetSpeed=Math.min(targetSpeed,Math.max(0,(dStop-0.6)*0.9)); // roll to the line
        if(dStop<2.2) targetSpeed=0;
        heldForSignal=true;
      }
      // Don't enter the box if the far side is blocked (gridlock prevention)
      if(dStop>0&&dStop<10){
        for(const o of ctx.others||[]){ if(o===this||!o.pos||(o.speed||0)>3) continue;
          if(Math.hypot(o.pos.x-targetNode.x,o.pos.z-targetNode.z)<16){ targetSpeed=Math.min(targetSpeed,Math.max(0,dStop*0.8)); break; } }
      }
    }
    // --- Perception: other drivers, the player (predicted), pedestrians and cyclists ---
    const fx0=Math.sin(this.heading), fz0=Math.cos(this.heading);
    const lookahead=12+this.speed*0.85;
    let slowAhead=null;
    for(const o of ctx.others||[]){ if(o===this||!o.pos) continue;
      const rx=o.pos.x-this.pos.x, rz=o.pos.z-this.pos.z;
      const ahead=rx*fx0+rz*fz0, side=rx*lx+rz*lz;
      const ofx=Math.sin(o.heading||0), ofz=Math.cos(o.heading||0); const dot=fx0*ofx+fz0*ofz;
      const oSpeed=o.speed||0; const oHalf=(o.mesh?.userData?.spec?.len||5)/2;
      const gap=ahead-halfLen-oHalf;
      if(dot>0.35&&ahead>0&&ahead<lookahead&&Math.abs(side)<3.1){ // same lane, same direction
        if(!slowAhead||gap<slowAhead.gap) slowAhead={ahead,gap,speed:oSpeed,side,ref:o};
        const closing=Math.max(0,this.speed-oSpeed);
        const safe=(3.5+closing*0.8+this.speed*0.22)*this.pm.follow;
        if(gap<1.6) targetSpeed=0;
        else if(gap<safe) targetSpeed=Math.min(targetSpeed,Math.max(0,oSpeed*0.85));
        else targetSpeed=Math.min(targetSpeed,oSpeed+Math.max(0,gap-safe)*0.8); }
      if(dNode<36&&Math.abs(dot)<0.9){ const od=Math.hypot(targetNode.x-o.pos.x,targetNode.z-o.pos.z); // crossing traffic at the junction
        const inBox=od<14; // already in the box: always yield, whoever is closer
        if(od<24&&(inBox||od<dNode-2)&&oSpeed>0.5){ targetSpeed=Math.min(targetSpeed,Math.max(0,(dNode-12)*0.8)); if(dNode<15) targetSpeed=0; } }
      if(dot<-0.5&&ahead>0&&ahead<lookahead+8&&side>-3.2&&side<2.8){ // oncoming in my lane: ease off
        targetSpeed=Math.min(targetSpeed,Math.max(0,oSpeed*0.6)); if(ahead<7) targetSpeed=0; } }
    if(ctx.playerPos){ const pvx=ctx.playerVel?.x||0, pvz=ctx.playerVel?.z||0;
      const pSpeed=Math.hypot(pvx,pvz), phalf=ctx.playerHalfLen||3, phw=ctx.playerHalfWid||1.2;
      for(const [tx2,tz2] of [[ctx.playerPos.x,ctx.playerPos.z],[ctx.playerPos.x+pvx*0.5,ctx.playerPos.z+pvz*0.5]]){ // now + half a second ahead
        const rx=tx2-this.pos.x, rz=tz2-this.pos.z;
        const ahead=rx*fx0+rz*fz0, side=rx*lx+rz*lz;
        if(ahead<-1||ahead>lookahead+5||Math.abs(side)>2.4+phw) continue;
        const gap=ahead-halfLen-phalf;
        const closing=Math.max(0,this.speed-(pvx*fx0+pvz*fz0));
        const safe=3+closing*0.9;
        if(gap<2) targetSpeed=0;
        else if(gap<safe) targetSpeed=Math.min(targetSpeed,Math.max(0,pSpeed*0.7));
        else targetSpeed=Math.min(targetSpeed,pSpeed+Math.max(0,gap-safe)*0.8);
        if(gap<7) targetSpeed=Math.min(targetSpeed,Math.max(0,gap*0.8)); // hard approach cap
        if(!slowAhead||gap<slowAhead.gap) slowAhead={ahead,gap,speed:pSpeed,side,player:true};
      }
      if(dNode<30){ const pd=Math.hypot(targetNode.x-ctx.playerPos.x,targetNode.z-ctx.playerPos.z);
        if(pd<22&&(pd<14||pd<dNode-2)) targetSpeed=Math.min(targetSpeed,Math.max(0,(dNode-12)*0.8)); } }
    for(const u of ctx.roadUsers||[]){ const rx=u.x-this.pos.x, rz=u.z-this.pos.z;
      const ahead=rx*fx0+rz*fz0, side=rx*lx+rz*lz;
      if(ahead>0&&ahead<13&&Math.abs(side)<2.6){
        if(u.kind==='bike'){ const bSpeed=Math.hypot(u.vx,u.vz); if(ahead<4) targetSpeed=Math.min(targetSpeed,bSpeed*0.9); else if(!slowAhead) slowAhead={ahead,speed:bSpeed,side}; }
        else targetSpeed=0; } } // a pedestrian in the lane: full stop, always
    // Strategic jam awareness: sense a queue ahead (not just the nearest car) and copy the
    // leader's movement after a short human reaction delay, producing natural stop-and-go waves.
    let queue=0;
    for(const o of ctx.others||[]){ if(o===this||!o.pos) continue; const rx=o.pos.x-this.pos.x, rz=o.pos.z-this.pos.z;
      const ahead=rx*fx0+rz*fz0, side=rx*lx+rz*lz;
      if(ahead>0&&ahead<45&&Math.abs(side)<3.4&&(o.speed||0)<4) queue++; }
    this._queue=queue;
    const lead=slowAhead?.ref;
    if(lead){ const leadMoving=(lead.speed||0)>0.8;
      if(leadMoving&&this._reactT===undefined) this._reactT=0.25+Math.random()*0.45; // reaction delay before creeping
      if(!leadMoving) this._reactT=0; }
    if(this._reactT>0){ this._reactT-=dt; if(targetSpeed>0.5) targetSpeed=0.5; } // inch forward only after reacting
    // Overtaking (on the right, SA style) when held up, the road ahead is long, and oncoming is clear.
    // Works from a standstill too: a car stuck behind a stopped player or taxi will go around.
    this._overtakeT=Math.max(0,(this._overtakeT||0)-dt);
    if(this._overtaking&&((this._overtakeT||0)<=0||!slowAhead||slowAhead.gap<-4)) this._overtaking=false;
    const heldUp=slowAhead&&((slowAhead.speed<this.cruise*0.8&&this.speed>4&&slowAhead.gap>2&&slowAhead.gap<16)||(slowAhead.speed<3&&slowAhead.gap<9));
    if(!this._overtaking&&heldUp&&dNode>28&&!em?.freeway&&Math.random()<this.pm.overtake){
      let clear=true;
      const oncomingClear=(ox,oz)=>{ const rx=ox-this.pos.x,rz=oz-this.pos.z; const ahead=rx*fx0+rz*fz0, side=rx*lx+rz*lz;
        return !(ahead>-4&&ahead<55&&side>-9.5&&side<-2.5); };
      for(const o of ctx.others||[]){ if(o===this||!o.pos) continue; const ofx=Math.sin(o.heading||0),ofz=Math.cos(o.heading||0);
        const rx=o.pos.x-this.pos.x, rz=o.pos.z-this.pos.z, ahead=rx*fx0+rz*fz0, side=rx*lx+rz*lz;
        if(fx0*ofx+fz0*ofz>0.4){ // SAME direction: is the passing lane (my right) occupied alongside/ahead?
          if(ahead>-7&&ahead<26&&side<-2.2&&side>-10){ clear=false; break; } continue; }
        if(!oncomingClear(o.pos.x,o.pos.z)) { clear=false; break; } }
      if(clear&&ctx.playerPos){ const rx=ctx.playerPos.x-this.pos.x, rz=ctx.playerPos.z-this.pos.z;
        const ahead=rx*fx0+rz*fz0, side=rx*lx+rz*lz;
        if(!oncomingClear(ctx.playerPos.x,ctx.playerPos.z)) clear=false; // a car in the oncoming lane blocks a pass
        else if(ahead>-7&&ahead<26&&side<-2.2&&side>-10) clear=false; } // so does one in the passing lane
      // A long queue needs a longer clear stretch; short queues can be passed on a brief gap.
      if(clear&&this._queue>=3){ for(const o of ctx.others||[]){ if(o===this||!o.pos) continue;
        const rx=o.pos.x-this.pos.x, rz=o.pos.z-this.pos.z, ahead=rx*fx0+rz*fz0, side=rx*lx+rz*lz;
        if(ahead>26&&ahead<70&&side<-2.2&&side>-10){ clear=false; break; } } }
      if(clear){ this._overtaking=true; this._overtakeT=this._queue>=3?9:6; } }
    if(this._overtaking&&slowAhead){
      if(slowAhead.side>1.5) targetSpeed=Math.max(targetSpeed,Math.min(cruiseEff,slowAhead.speed+8));
      else if(slowAhead.speed<2&&slowAhead.gap>4) targetSpeed=Math.max(targetSpeed,Math.min(cruiseEff,6)); }
    // Horn reaction last so nothing overrides a brake for the horn
    if(ctx.horn&&ctx.time-ctx.horn.at<0.7){ const hd=Math.hypot(ctx.horn.x-this.pos.x,ctx.horn.z-this.pos.z);
      if(hd<17){ targetSpeed=0; if(this._honkBackAt!==ctx.horn.at){ this._honkBackAt=ctx.horn.at; ctx.onHonkBack?.(); } } }
    // Blocked too long? A short hoot (rate-limited) warns whoever is in the way - but not at a red light
    if(targetSpeed<0.5&&this.speed<0.5&&!heldForSignal){ this._blockedT=(this._blockedT||0)+dt;
      if(this._blockedT>2.5&&ctx.time-(this._honkAt||-9)>5){ this._honkAt=ctx.time; ctx.onHonkBack?.(); } }
    else this._blockedT=0;
    // Ease toward the (possibly overtaking) lane offset
    this.laneOff+=((this._overtaking?-3.2:3.2)-(this.laneOff||3.2))*Math.min(1,dt*2.2);
    const tx=wp0.x+lx*this.laneOff, tz=wp0.z+lz*this.laneOff;
    const desired=Math.atan2(tx-this.pos.x, tz-this.pos.z);
    let diff=normAngle(desired - this.heading);
    this.speed += Math.sign(targetSpeed-this.speed)*Math.min(Math.abs(targetSpeed-this.speed), (targetSpeed>this.speed?9:26)*dt);
    this.heading += diff*Math.min(1,dt*3.2);
    this.pos.x += Math.sin(this.heading)*this.speed*dt; // heading defined so forward vector = (sin, cos) in xz; mesh rotation set accordingly
    this.pos.z += Math.cos(this.heading)*this.speed*dt;
    // Buildings are solid for traffic too: resolve the centre out of any OBB entered
    if(this.world.colliders){ const specO=this.mesh.userData.spec; const margin=specO?specO.len*0.3:1.5;
      colliderIndexFor(this.world.colliders).query(this.pos.x,this.pos.z,margin+2,c=>{ if(c.circle) return false;
        if(c.y0!==undefined&&(this.pos.y+(specO?.h||2.4))<c.y0) return false; // elevated platform overhead: drive under freely
        const rp=resolvePointOBB(this.pos.x,this.pos.z,c,margin); if(rp){ this.pos.x=rp.x; this.pos.z=rp.z; this.speed*=0.7; return true; } return false; }); }
    if(this.world.heightAt){ const fx=Math.sin(this.heading),fz=Math.cos(this.heading);
      const hC=groundY(this.world,this.pos.x,this.pos.z), hF=groundY(this.world,this.pos.x+fx*2.2,this.pos.z+fz*2.2), hB=groundY(this.world,this.pos.x-fx*2.2,this.pos.z-fz*2.2);
      // Suspension: the body lags the road with a spring-damper, so it pitches and rolls
      // smoothly over crests and into corners instead of snapping to the slope.
      const pitchT=Math.atan2(hF-hB,4.4)*0.8, rollT=clamp(-diff*Math.abs(this.speed)*0.004,-0.06,0.06);
      const su=this._susp||(this._susp={p:0,pv:0,r:0,rv:0});
      const dtc=Math.min(0.05,dt);
      const k=90, c=9; // natural frequency a few Hz, well damped
      su.pv+=((pitchT-su.p)*k-su.pv*c)*dtc; su.p+=su.pv*dtc;
      su.rv+=((rollT-su.r)*k-su.rv*c)*dtc; su.r+=su.rv*dtc;
      this.pos.y=hC; this.mesh.rotation.x=su.p; this.mesh.rotation.z=su.r; }
    else this.pos.y=0;
    this.mesh.rotation.y=this.heading+Math.PI; // vehicle model front is -Z
    // Brake lights when slowing/stopped, indicators when turning, headlights at night
    { const u=this.mesh.userData; const braking=targetSpeed<this.speed-0.4||targetSpeed===0;
      u.brakeLamps?.forEach(l=>l.material.emissiveIntensity=braking?2.4:0.25);
      u.headLamps?.forEach(l=>l.material.emissiveIntensity=ctx.night?2.2:0.15);
      const blink=Math.floor((ctx.time||0)*1.6)%2===0; const ind=u.indicators;
      if(ind){ const turning=Math.abs(diff)>0.28&&this.speed>2;
        // Moving right into the passing lane (or back left) signals before the manoeuvre completes.
        const passRight=this._overtaking&&this.laneOff>-3;
        const passLeft=!this._overtaking&&this.laneOff<-0.4;
        const right=turning&&diff<0||passRight, left=turning&&diff>0||passLeft;
        ind.FL.material.emissiveIntensity=left&&blink?2.4:0.1; ind.RL.material.emissiveIntensity=ind.FL.material.emissiveIntensity;
        ind.FR.material.emissiveIntensity=right&&blink?2.4:0.1; ind.RR.material.emissiveIntensity=ind.FR.material.emissiveIntensity; } }
    // wheels
    const spin=this.speed*dt/0.38; for(const w of this.mesh.userData.wheels){ w.mesh.rotation.x+=spin; if(w.front) w.pivot.rotation.y=-diff*0.35; }
    if(Math.hypot(wp0.x-this.pos.x,wp0.z-this.pos.z)<6) this.wp.shift();
    if((!this.wp||this.wp.length===0)&&dNode<8){ this.pathIdx++; this._wpFor=-1; }
  }
}
export function lightStateInfo(tl,time,group=0){
  // Multi-phase: each road-axis group gets its own green + amber window, with an all-red gap
  // between phases. The cycle stays ~28 s regardless of how many axes a junction has.
  const n=Math.max(1,tl.groups||1);
  if(n===1) return {state:'green',remaining:999};
  const slot=Math.max(9,Math.min(14,28/n)); // keep at least 5 s of green even at 5-way junctions
  const cycle=n*slot;
  const t=((time+tl.phase*6)%cycle+cycle)%cycle;
  const idx=Math.floor(t/slot);
  if(idx!==group) return {state:'red',remaining:Math.max(0,((group-idx+n)%n)*slot-(t-idx*slot))};
  const lt=t-idx*slot, green=slot-4;
  const state=lt<green?'green': lt<green+2?'amber':'red';
  const remaining=state==='green'?green-lt: state==='amber'?green+2-lt : slot-lt;
  return {state,remaining};
}
export function lightState(tl,time,group=0){ return lightStateInfo(tl,time,group).state; }
function roadHalfFor(info){ return info.freeway?((info.cls||'')[0]==='N'?11:9.5):(info.cls||'').startsWith('R')?7.5:(info.cls||'').startsWith('M')?7:info.surf==='gravel'?4.5:6; }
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
  turnTo(h,dt){ // damped facing: people pivot, they never snap 180°
    if(this.visHeading===undefined) this.visHeading=this.heading;
    let d=h-this.visHeading; while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2;
    this.visHeading+=d*(1-Math.exp(-(this.mesh.userData?.turnRate||7)*dt));
    this.mesh.rotation.y=this.visHeading; }
  update(dt,t,ctx){
    if(this.startle>0){ this.startle=Math.max(0,this.startle-dt*1.5); this.heading=this.startleDir; this.turnTo(this.heading,dt);
      const hop=Math.sin((1-this.startle)*Math.PI)*0.22; this.pos.y=groundY(this.world,this.pos.x,this.pos.z)+hop;
      animatePerson(this.mesh,t,0.25); this.waitTime=Math.max(this.waitTime,0.3); return; }
    // Aware of traffic: if a vehicle's swept path will pass within 4u of me in <1.8 s, step clear
    if(ctx?.vehicles){ const th=threatAt(ctx.vehicles,this.pos.x,this.pos.z,1.8,4.0);
      if(th){ const v=th.v, sp=Math.hypot(v.vx,v.vz)||1; let px=-v.vz/sp, pz=v.vx/sp;
        const sgn=((this.pos.x-v.x)*px+(this.pos.z-v.z)*pz)>=0?1:-1; px*=sgn; pz*=sgn;
        this._dodgeT=Math.max(this._dodgeT||0,0.7); this._dodgeX=px; this._dodgeZ=pz; } }
    if((this._dodgeT||0)>0){ this._dodgeT-=dt; const dsp=this.speed*2.3;
      this.pos.x+=this._dodgeX*dsp*dt; this.pos.z+=this._dodgeZ*dsp*dt;
      this.heading=Math.atan2(this._dodgeX,this._dodgeZ); this.turnTo(this.heading,dt);
      this.pos.y=groundY(this.world,this.pos.x,this.pos.z);
      this.target=null; animatePerson(this.mesh,t,1.5); return; }
    // Never loiter in a carriageway: drift to the verge while waiting (checked at 2 Hz)
    if(t-(this._vergeT||0)>0.5){ this._vergeT=t; const info=nearestRoadInfo(this.world,this.pos.x,this.pos.z); const half=roadHalfFor(info);
      if(info.dist<half+0.8&&this.waitTime>0){ const sx=this.pos.x-info.px, sz=this.pos.z-info.pz, sl=Math.hypot(sx,sz)||1;
        const step=Math.min(2.5,half+2-info.dist);
        this.pos.x+=sx/sl*step; this.pos.z+=sz/sl*step; this.pos.y=groundY(this.world,this.pos.x,this.pos.z); } }
    if(this.waitTime>0){ this.waitTime-=dt; animatePerson(this.mesh,t,0.15); return; }
    // Freeways are no-pedestrian zones: step off the carriageway immediately (checked at 2.5 Hz)
    if(t-(this._fwT||0)>0.4){ this._fwT=t; const info=nearestRoadInfo(this.world,this.pos.x,this.pos.z);
      if(info.freeway&&info.dist<13){ const sx=this.pos.x-info.px, sz=this.pos.z-info.pz, sl=Math.hypot(sx,sz)||1;
        this.pos.x+=sx/sl*7*dt; this.pos.z+=sz/sl*7*dt; this.pos.y=groundY(this.world,this.pos.x,this.pos.z);
        this.turnTo(Math.atan2(sx,sz),dt); this.target=null; animatePerson(this.mesh,t,1); return; } }
    // Look before stepping off the pavement into a live lane
    if(ctx?.vehicles){ const npx=this.pos.x+Math.sin(this.heading)*2.4, npz=this.pos.z+Math.cos(this.heading)*2.4;
      const ni=nearestRoadInfo(this.world,npx,npz);
      if(ni.dist<roadHalfFor(ni)+0.6){ const th2=threatAt(ctx.vehicles,npx,npz,1.3,2.8);
        if(th2){ this.waitTime=Math.max(this.waitTime,0.35); this.heading=Math.atan2(th2.v.x-this.pos.x,th2.v.z-this.pos.z); this.turnTo(this.heading,dt); animatePerson(this.mesh,t,0.2); return; } } }
    if(!this.target) this.pickTarget();
    const dx=this.target.x-this.pos.x, dz=this.target.z-this.pos.z, d=Math.hypot(dx,dz);
    if(d<2){ this.pickTarget(); this.waitTime=Math.random()*2; return; }
    this.heading=Math.atan2(dx,dz);
    this.pos.x+=Math.sin(this.heading)*this.speed*dt; this.pos.z+=Math.cos(this.heading)*this.speed*dt; this.pos.y=groundY(this.world,this.pos.x,this.pos.z);
    this.turnTo(this.heading,dt);
    // Buildings are solid for pedestrians too
    if(this.world.colliders){ colliderIndexFor(this.world.colliders).query(this.pos.x,this.pos.z,2.5,c=>{ if(c.circle) return false;
      if(c.y0!==undefined&&(this.pos.y+1.8)<c.y0) return false; // elevated platform overhead: walk under freely
      const rp=resolvePointOBB(this.pos.x,this.pos.z,c,0.45); if(rp){ this.pos.x=rp.x; this.pos.z=rp.z; this.pos.y=groundY(this.world,rp.x,rp.z); return true; } return false; }); }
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
    this.world=world; this.pos=this.mesh.position; this.heading=0; this.speed=4.2+Math.random()*1.8; this._cruise=this.speed;
    this.edgesF=world.edges.filter(([a,b])=>!world.meta?.[[a,b].sort().join('|')]?.freeway);
    this.nodesF=[...new Set(this.edgesF.flat())];
    this.path=[]; this.pathIdx=0; this.pickPath(nearestNodeFor(world,x,z));
  }
  pickPath(from){ const dest=this.nodesF[Math.floor(Math.random()*this.nodesF.length)]; this.path=shortestPath(this.world.graph,this.edgesF,from,dest); this.pathIdx=1; this._wpFor=-1; }
  update(dt,t,ctx){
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
    { let spdT=this._cruise||this.speed; // aware cyclist: ease off when a vehicle's path crosses ahead
      if(ctx?.vehicles){ const th=threatAt(ctx.vehicles,this.pos.x+Math.sin(this.heading)*5,this.pos.z+Math.cos(this.heading)*5,1.0,3.2,this); if(th) spdT=1.3; }
      this.speed+=Math.max(-10*dt,Math.min(3*dt,spdT-this.speed)); }
    this.pos.x+=Math.sin(this.heading)*this.speed*dt; this.pos.z+=Math.cos(this.heading)*this.speed*dt;
    // Cyclists are solid too: resolve out of any building / wall / pole they ride into.
    if(this.world.colliders){ colliderIndexFor(this.world.colliders).query(this.pos.x,this.pos.z,2.2,c=>{
      if(c.circle){ const rr=(c.r||0.3)+0.5, dd=Math.hypot(this.pos.x-c.x,this.pos.z-c.z);
        if(dd<rr){ const s=rr/(dd||1); this.pos.x=c.x+(this.pos.x-c.x)*s; this.pos.z=c.z+(this.pos.z-c.z)*s; this.speed*=0.7; } return false; }
      if(c.y0!==undefined&&(this.pos.y+1.8)<c.y0) return false; // under an elevated deck
      const rp=resolvePointOBB(this.pos.x,this.pos.z,c,0.5); if(rp){ this.pos.x=rp.x; this.pos.z=rp.z; this.speed*=0.65; return true; } return false; }); }
    this.pos.y=groundY(this.world,this.pos.x,this.pos.z);
    this.mesh.rotation.y=this.heading+Math.PI;
    this.mesh.rotation.z=clamp(-normAngle(this.heading-(this._ph||0))*1.4,-0.18,0.18); this._ph=this.heading;
    for(const w of this.mesh.userData.wheels) w.rotation.x+=this.speed*dt/0.34;
    const r=this.mesh.userData.rider;
    if(r?.userData?.legL){ const p=Math.sin(t*7+this.speed); r.userData.legL.rotation.x=0.8+p*0.45; r.userData.legR.rotation.x=0.8-p*0.45; r.position.y=0.5+Math.abs(Math.sin(t*7))*0.035;
      if(r.userData.shinL) r.userData.shinL.rotation.x=0.75+Math.max(0,p)*0.55; if(r.userData.shinR) r.userData.shinR.rotation.x=0.75+Math.max(0,-p)*0.55; }
    if(Math.hypot(wp0.x-this.pos.x,wp0.z-this.pos.z)<5) this.wp.shift();
    if((!this.wp||this.wp.length===0)&&dNode<7){ this.pathIdx++; this._wpFor=-1; }
  }
}

// Procedural WebAudio: engine, horn, siren, radio (original synth loops — no copyrighted music)
export class AudioEngine{
  constructor(){ this.ctx=null; this.muted=false; this.radioOn=false; this.radioTimer=null; this.step=0; }
  init(){ if(this.ctx) return; try{ this.ctx=new (window.AudioContext||window.webkitAudioContext)(); this.master=this.ctx.createGain(); this.master.gain.value=this.soundBoost?0.85:0.5; this.master.connect(this.ctx.destination);
    this.engineOsc=this.ctx.createOscillator(); this.engineOsc.type='sawtooth'; this.engineFilter=this.ctx.createBiquadFilter(); this.engineFilter.type='lowpass'; this.engineFilter.frequency.value=420;
    this.engineGain=this.ctx.createGain(); this.engineGain.gain.value=0; this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master); this.engineOsc.start();
    // Continuous road/tyre/wind noise: one white-noise buffer, three filtered chains + a rattle.
    const dur=2, sr=this.ctx.sampleRate, buf=this.ctx.createBuffer(1,sr*dur,sr), d=buf.getChannelData(0);
    let last=0; for(let i=0;i<d.length;i++){ const w=Math.random()*2-1; last=(last+0.03*w)/1.03; d[i]=last*3.2; }
    this.noiseBuffer=buf;
    this.cabinFilter=this.ctx.createBiquadFilter(); this.cabinFilter.type='lowpass'; this.cabinFilter.frequency.value=14000; this.cabinFilter.connect(this.master);
    const chain=(type,freq,q)=>{ const src=this.ctx.createBufferSource(); src.buffer=buf; src.loop=true;
      const f=this.ctx.createBiquadFilter(); f.type=type; f.frequency.value=freq; f.Q.value=q;
      const g=this.ctx.createGain(); g.gain.value=0; src.connect(f).connect(g).connect(this.cabinFilter); src.start(); return {src,f,g}; };
    this.tyreNoise=chain('bandpass',900,0.7);
    this.roadNoise=chain('lowpass',260,0.5);
    this.windNoise=chain('bandpass',500,0.4);
    this.rattleOsc=this.ctx.createOscillator(); this.rattleOsc.type='sawtooth'; this.rattleOsc.frequency.value=46;
    this.rattleGain=this.ctx.createGain(); this.rattleGain.gain.value=0;
    this.rattleFilter=this.ctx.createBiquadFilter(); this.rattleFilter.type='bandpass'; this.rattleFilter.frequency.value=320; this.rattleFilter.Q.value=4;
    this.rattleOsc.connect(this.rattleFilter).connect(this.rattleGain).connect(this.cabinFilter); this.rattleOsc.start();
    }catch(e){} }
  setEngine(rpm01,running,speedKmh){ if(!this.ctx||this.muted) return; const f=running?55+rpm01*165+(speedKmh||0)*0.4:0; this.engineOsc.frequency.setTargetAtTime(f,this.ctx.currentTime,0.06); this.engineGain.gain.setTargetAtTime(running?0.06+rpm01*0.05:0,this.ctx.currentTime,0.08); }
  // Continuous driving feel: tyre squeal before the limit, road texture by surface, wind by
  // speed, rattles from roughness/damage. inCabin muffles everything through cabinFilter.
  setDrive({speed=0,surface='asphalt',slip=0,damage=0,inCabin=false,wet=false,throttle=0,rpm=0}={}){
    if(!this.ctx||this.muted) return; const now=this.ctx.currentTime, v=Math.abs(speed)||0;
    const set=(n,g,f)=>{ n.g.gain.setTargetAtTime(g,now,0.12); if(f) n.f.frequency.setTargetAtTime(f,now,0.12); };
    this.cabinFilter.frequency.setTargetAtTime(inCabin?700:14000,now,0.15);
    const surf={asphalt:[0.16,900],highway:[0.10,1100],wet:[0.10,620],gravel:[0.52,420],dirt:[0.48,340],mud:[0.42,280],offroad:[0.46,380]}[surface]||[0.16,900];
    const spd=Math.min(1,v/60);
    set(this.roadNoise, (0.012+surf[0]*0.05)*Math.min(1,v/12), surf[1]);      // concrete thump / gravel roar
    const squeal=Math.max(0,slip-0.08)*0.9;                                    // rises before the grip limit
    set(this.tyreNoise, squeal*Math.min(1,0.25+v/18), 780+squeal*900);
    set(this.windNoise, 0.003+spd*spd*0.05, 380+spd*520);                     // wind rises with speed
    const rough=(surface==='gravel'||surface==='dirt'||surface==='offroad')?1:0.18;
    const rattle=(0.0008+rough*spd*0.004+Math.max(0,damage-30)/100*spd*0.02)*(inCabin?1:0.4);
    this.rattleGain.gain.setTargetAtTime(rattle,now,0.15);
    this.rattleOsc.frequency.setTargetAtTime(34+v*1.4+Math.max(0,damage-40)*0.3,now,0.1);
  }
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
