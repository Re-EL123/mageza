// Original low-poly vehicles modelled from boxes/cylinders (no copied commercial assets).
export const VEHICLES = {
  quantum:{id:'quantum',name:'Toyota Quantum — Mageza Edition',short:'Quantum',price:0,topKmh:150,accel:14,brake:26,grip:1.0,accelCurve:1,color:0xf5f5f4,len:5.6,wid:2.0,h:2.5,kind:'minibus'},
  hiace:{id:'hiace',name:'Toyota HiAce',short:'HiAce',price:380000,topKmh:145,accel:13,brake:25,grip:1.0,color:0xe7e5e4,len:5.2,wid:1.9,h:2.4,kind:'minibus'},
  nv350:{id:'nv350',name:'Nissan NV350',short:'NV350',price:410000,topKmh:142,accel:12.5,brake:25,grip:1.0,color:0xd6d3d1,len:5.3,wid:1.9,h:2.45,kind:'minibus'},
  corolla:{id:'corolla',name:'Toyota Corolla',short:'Corolla',price:320000,topKmh:190,accel:17,brake:30,grip:1.12,color:0x1d4ed8,len:4.6,wid:1.8,h:1.45,kind:'car'},
  polo:{id:'polo',name:'Volkswagen Polo',short:'Polo',price:280000,topKmh:185,accel:16,brake:29,grip:1.15,color:0xdc2626,len:4.1,wid:1.75,h:1.45,kind:'car'},
  golf:{id:'golf',name:'Volkswagen Golf',short:'Golf',price:340000,topKmh:200,accel:18,brake:30,grip:1.15,color:0x2563eb,len:4.3,wid:1.8,h:1.5,kind:'car'},
  hilux:{id:'hilux',name:'Toyota Hilux',short:'Hilux',price:520000,topKmh:175,accel:15,brake:26,grip:0.95,color:0xffffff,len:5.3,wid:1.9,h:1.9,kind:'bakkie'},
  ranger:{id:'ranger',name:'Ford Ranger',short:'Ranger',price:560000,topKmh:180,accel:15.5,brake:26,grip:0.95,color:0xf97316,len:5.4,wid:1.9,h:1.95,kind:'bakkie'},
  bus:{id:'bus',name:'Passenger Bus',short:'Bus',price:900000,topKmh:120,accel:8,brake:18,grip:0.85,color:0x16a34a,len:9,wid:2.5,h:3.1,kind:'bus'},
  truck:{id:'truck',name:'Delivery Truck',short:'Truck',price:750000,topKmh:130,accel:9,brake:19,grip:0.85,color:0x7c3aed,len:7.5,wid:2.4,h:3.0,kind:'truck'},
  police:{id:'police',name:'Metro Police Vehicle',short:'Police',price:0,topKmh:210,accel:19,brake:32,grip:1.15,color:0xffffff,len:4.7,wid:1.85,h:1.5,kind:'police'},
};
const trim=[0x111827,0x374151,0xfacc15,0x16a34a,0xdc2626,0x2563eb,0xf97316];
const PLATES=['CA 452-789','GP 104-223','ND 778-410','CY 902-117','GP 555-001','NW 330-482'];
const DESTS=['JOBURG CBD','SOWETO','PRETORIA','GERMISTON','KEMPTON PK','TAXI • GP'];
const texCache=new Map();
function decalTex(THREE,key,w,h,draw){
  if(texCache.has(key)) return texCache.get(key);
  const c=document.createElement('canvas'); c.width=w; c.height=h; draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; texCache.set(key,t); return t;
}
function hashStr(s){ let h=0; for(const ch of String(s)) h=(h*31+ch.charCodeAt(0))>>>0; return h; }
export function buildVehicleMesh(THREE,typeId,opts={}){
  const spec=VEHICLES[typeId]||VEHICLES.quantum; const color=opts.color??spec.color;
  const g=new THREE.Group(); const L=spec.len,W=spec.wid,H=spec.h;
  const paint=new THREE.MeshStandardMaterial({color,roughness:0.42,metalness:0.18});
  const glass=new THREE.MeshStandardMaterial({color:0x2a4a5e,roughness:0.06,metalness:0.35,transparent:true,opacity:0.92});
  const seed=hashStr(typeId+':'+(opts.plateSeed??color));
  const dark=new THREE.MeshStandardMaterial({color:0x111827,roughness:0.6,metalness:0.3});
  const bodyH=spec.kind==='minibus'||spec.kind==='bus'?H*0.78:H*0.55;
  const body=new THREE.Mesh(new THREE.BoxGeometry(W,bodyH,L),paint); body.position.y=0.55+bodyH/2; body.castShadow=true; g.add(body);
  // SA minibus taxi stripe + name board
  if(spec.kind==='minibus'){
    for(const s of [-1,1]){ const stripe=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.42,L*0.92),new THREE.MeshStandardMaterial({color:0xfacc15,roughness:0.4})); stripe.position.set(s*(W/2+0.02),1.15,0); g.add(stripe);
      for(let i=0;i<4;i++){ const win=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.62,L*0.16),glass); win.position.set(s*(W/2+0.02),body.position.y+0.25,-L*0.32+i*L*0.2); g.add(win);} }
    const board=new THREE.Mesh(new THREE.BoxGeometry(W*0.72,0.42,0.08),new THREE.MeshStandardMaterial({color:0x111827})); board.position.set(0,body.position.y+0.35,-L/2-0.03); g.add(board);
    const destText=opts.routeText||DESTS[seed%DESTS.length];
    const destTex=decalTex(THREE,'dest-'+destText,512,96,(ctx,w,h)=>{ ctx.fillStyle='#0a0a0a'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#ffb000'; ctx.font='900 54px monospace'; ctx.textAlign='center'; ctx.fillText(destText,w/2,66); });
    const destPlane=new THREE.Mesh(new THREE.PlaneGeometry(W*0.68,0.34),new THREE.MeshBasicMaterial({map:destTex})); destPlane.position.set(0,body.position.y+0.35,-L/2-0.08); destPlane.rotation.y=Math.PI; g.add(destPlane);
    const sideTex=decalTex(THREE,'side-'+typeId,1024,128,(ctx,w,h)=>{ ctx.clearRect(0,0,w,h); ctx.fillStyle='#111827'; ctx.font='900 62px Arial'; ctx.textAlign='center'; ctx.fillText('MAGEZA TAXI • 15 SEATER',w/2,58); ctx.fillStyle='#b45309'; ctx.font='700 40px Arial'; ctx.fillText('GP • RANK ROUTES DAILY',w/2,108); });
    for(const sd of [-1,1]){ const sp=new THREE.Mesh(new THREE.PlaneGeometry(L*0.72,0.5),new THREE.MeshBasicMaterial({map:sideTex,transparent:true})); sp.position.set(sd*(W/2+0.075),0.72,0.4); sp.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(sp); }
    const bull=new THREE.Mesh(new THREE.BoxGeometry(W*0.8,0.5,0.12),dark); bull.position.set(0,0.75,-L/2-0.08); g.add(bull);
  } else if(spec.kind==='car'||spec.kind==='police'){
    const cab=new THREE.Mesh(new THREE.BoxGeometry(W*0.86,H*0.42,L*0.45),glass); cab.position.set(0,0.55+bodyH+H*0.18,0.15); cab.castShadow=true; g.add(cab);
    const hood=new THREE.Mesh(new THREE.BoxGeometry(W*0.95,0.18,L*0.28),paint); hood.position.set(0,0.55+bodyH+0.05,-L*0.34); g.add(hood);
  } else if(spec.kind==='bakkie'){
    const cab=new THREE.Mesh(new THREE.BoxGeometry(W*0.9,H*0.42,L*0.38),glass); cab.position.set(0,0.55+bodyH+H*0.18,-L*0.08); g.add(cab);
    for(const s of [-1,1]){ const rail=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.09,L*0.34),dark); rail.position.set(s*W*0.3,0.55+bodyH+H*0.44,-L*0.08); g.add(rail); }
    const bed=new THREE.Mesh(new THREE.BoxGeometry(W*0.92,0.5,L*0.38),dark); bed.position.set(0,0.55+bodyH*0.85,L*0.28); g.add(bed);
    const tailTex=decalTex(THREE,'tail-bakkie',512,96,(ctx,w,h)=>{ ctx.fillStyle='#111827'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#facc15'; ctx.font='900 52px Arial'; ctx.textAlign='center'; ctx.fillText('MAGEZA 4×4 • GP',w/2,64); });
    const tail=new THREE.Mesh(new THREE.PlaneGeometry(W*0.8,0.34),new THREE.MeshBasicMaterial({map:tailTex})); tail.position.set(0,1.25,L/2+0.06); g.add(tail);
  } else { // bus/truck
    for(const s of [-1,1]) for(let i=0;i<6;i++){ const win=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.8,L*0.11),glass); win.position.set(s*(W/2+0.02),body.position.y+0.3,-L*0.38+i*L*0.15); g.add(win); }
    const adKey=spec.kind==='truck'?'truck-ad':'bus-ad';
    const adTex=decalTex(THREE,adKey,1024,256,(ctx,w,h)=>{ ctx.fillStyle=spec.kind==='truck'?'#ede9fe':'#dcfce7'; ctx.fillRect(0,0,w,h); ctx.strokeStyle=spec.kind==='truck'?'#7c3aed':'#16a34a'; ctx.lineWidth=14; ctx.strokeRect(14,14,w-28,h-28); ctx.fillStyle='#111827'; ctx.font='900 92px Arial'; ctx.textAlign='center'; ctx.fillText(spec.kind==='truck'?'MZANSI FREIGHT':'UBUNTU BANK',w/2,128); ctx.font='700 48px Arial'; ctx.fillStyle='#374151'; ctx.fillText(spec.kind==='truck'?'Nationwide • GP • 0861 MAGEZA':'Everyday banking for SA',w/2,202); });
    for(const sd of [-1,1]){ const ad=new THREE.Mesh(new THREE.PlaneGeometry(L*0.62,1.15),new THREE.MeshBasicMaterial({map:adTex})); ad.position.set(sd*(W/2+0.04),body.position.y-0.25,L*0.08); ad.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(ad); }
    if(spec.kind==='truck'){ const cab2=new THREE.Mesh(new THREE.BoxGeometry(W,1.4,1.8),paint); cab2.position.set(0,1.5,-L/2+0.9); g.add(cab2); }
  }
  // Bumpers, mirrors, roof sign for taxis
  for(const s of [-1,1]){ const bump=new THREE.Mesh(new THREE.BoxGeometry(W*0.92,0.32,0.18),dark); bump.position.set(0,0.55,s*L/2*(s<0?1:-1)*-1); bump.position.z=s*L/2; g.add(bump);
    const mir=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.22,0.08),dark); mir.position.set(s*(W/2+0.22),1.55,-L*0.32); g.add(mir); }
  if(spec.kind==='minibus'&&!opts.plain){ const sign=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.3,0.15),new THREE.MeshStandardMaterial({color:0xfacc15,emissive:0x664d00})); sign.position.set(0,H+0.15,-L*0.1); g.add(sign); }
  if(spec.kind==='police'){
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(W+0.04,0.35,L*0.98),new THREE.MeshStandardMaterial({color:0x2563eb})); stripe.position.y=1.0; g.add(stripe);
    const polTex=decalTex(THREE,'police-side',1024,128,(ctx,w,h)=>{ ctx.clearRect(0,0,w,h); ctx.fillStyle='#1d4ed8'; ctx.font='900 76px Arial'; ctx.textAlign='center'; ctx.fillText('METRO POLICE',w/2,62); ctx.fillStyle='#111827'; ctx.font='700 38px Arial'; ctx.fillText('JMPD • GAUTENG',w/2,112); });
    for(const sd of [-1,1]){ const sp=new THREE.Mesh(new THREE.PlaneGeometry(L*0.7,0.5),new THREE.MeshBasicMaterial({map:polTex,transparent:true})); sp.position.set(sd*(W/2+0.05),1.32,0); sp.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(sp); }
    const lightbarB=new THREE.Mesh(new THREE.BoxGeometry(W*0.45,0.28,0.5),new THREE.MeshStandardMaterial({color:0x2563eb,emissive:0x0000ff,emissiveIntensity:1.4})); lightbarB.position.set(-W*0.22,H*0.75+0.35,0); g.add(lightbarB);
    const lightbarR=new THREE.Mesh(new THREE.BoxGeometry(W*0.45,0.28,0.5),new THREE.MeshStandardMaterial({color:0xef4444,emissive:0xff0000,emissiveIntensity:1.4})); lightbarR.position.set(W*0.22,H*0.75+0.35,0); g.add(lightbarR);
    g.userData.policeLights=[lightbarB,lightbarR];
  }
  // Number plates (front/rear) + exhaust
  { const plate=PLATES[seed%PLATES.length];
    const plateTex=decalTex(THREE,'plate-'+plate,512,160,(ctx,w,h)=>{ ctx.fillStyle='#f8fafc'; ctx.fillRect(0,0,w,h); ctx.strokeStyle='#1e3a8a'; ctx.lineWidth=10; ctx.strokeRect(8,8,w-16,h-16); ctx.fillStyle='#1e3a8a'; ctx.fillRect(18,18,74,h-36); ctx.fillStyle='#fff'; ctx.font='900 40px Arial'; ctx.textAlign='center'; ctx.fillText('GP',55,h-52); ctx.fillStyle='#111827'; ctx.font='900 72px Arial'; ctx.fillText(plate,w/2+30,h-48); });
    const mkPlate=(z,ry)=>{ const pl=new THREE.Mesh(new THREE.PlaneGeometry(1.05,0.33),new THREE.MeshBasicMaterial({map:plateTex})); pl.position.set(0,0.62,z); pl.rotation.y=ry; g.add(pl); };
    mkPlate(-L/2-0.14,Math.PI); mkPlate(L/2+0.14,0);
    const exh=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,0.5,8),new THREE.MeshStandardMaterial({color:0x9ca3af,metalness:0.8,roughness:0.35})); exh.rotation.x=Math.PI/2; exh.position.set(W*0.3,0.32,L/2+0.15); g.add(exh); }
  // Wheels
  const wheels=[]; const wheelGeo=new THREE.CylinderGeometry(spec.kind==='bus'||spec.kind==='truck'?0.55:0.38,spec.kind==='bus'||spec.kind==='truck'?0.55:0.38,0.32,14); wheelGeo.rotateZ(Math.PI/2);
  const wheelMat=new THREE.MeshStandardMaterial({color:0x0b0b0b,roughness:0.9}); const hubMat=new THREE.MeshStandardMaterial({color:0xd1d5db,metalness:0.8,roughness:0.25});
  const positions=[[-W/2-0.05,-L*0.32],[W/2+0.05,-L*0.32],[-W/2-0.05,L*0.32],[W/2+0.05,L*0.32]];
  for(const [x,z] of positions){ const pivot=new THREE.Group(); pivot.position.set(x,0.38,z); const wm=new THREE.Mesh(wheelGeo,wheelMat); wm.castShadow=true; pivot.add(wm);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.36,8),hubMat); hub.geometry=hub.geometry.clone(); hub.rotation.z=Math.PI/2; pivot.add(hub); g.add(pivot); wheels.push({pivot,mesh:wm,front:z<0,x}); }
  // Lights: front (white emissive boxes), brake (red), indicators (amber)
  const mkLamp=(color,x,y,z,w=0.42,h=0.2)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,0.08),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0.15})); m.position.set(x,y,z); g.add(m); return m; };
  const headL=mkLamp(0xfff7cc,-W*0.3,0.95,-L/2-0.04), headR=mkLamp(0xfff7cc,W*0.3,0.95,-L/2-0.04);
  const brakeL=mkLamp(0xff2222,-W*0.32,0.95,L/2+0.04), brakeR=mkLamp(0xff2222,W*0.32,0.95,L/2+0.04);
  const indFL=mkLamp(0xff9900,-W*0.44,0.95,-L/2-0.04,0.22,0.16), indFR=mkLamp(0xff9900,W*0.44,0.95,-L/2-0.04,0.22,0.16);
  const indRL=mkLamp(0xff9900,-W*0.44,0.95,L/2+0.04,0.22,0.16), indRR=mkLamp(0xff9900,W*0.44,0.95,L/2+0.04,0.22,0.16);
  // Interior dash for first person
  const dash=new THREE.Mesh(new THREE.BoxGeometry(W*0.8,0.35,0.6),dark); dash.position.set(0,1.25,-L*0.28); g.add(dash);
  const wheelT=new THREE.Mesh(new THREE.TorusGeometry(0.32,0.045,6,14),dark); wheelT.position.set(-W*0.22,1.45,-L*0.24); wheelT.rotation.x=0.5; g.add(wheelT);
  g.userData={spec,wheels,headLamps:[headL,headR],brakeLamps:[brakeL,brakeR],indicators:{FL:indFL,FR:indFR,RL:indRL,RR:indRR},dash,steeringWheel:wheelT,body};
  g.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
  return g;
}
export function groundHeightAt(x,z){
  // Gentle Highveld undulation, flattened near centre roads handled by caller smoothing
  return Math.sin(x*0.006)*Math.cos(z*0.005)*2.2 + Math.sin((x+z)*0.003)*1.4;
}
