// Original low-poly vehicles modelled from boxes/cylinders (no copied commercial assets).
export const VEHICLES = {
  quantum:{id:'quantum',name:'Toyota Quantum — Mageza Edition',short:'Quantum',price:0,topKmh:150,accel:14,brake:26,grip:1.0,color:0xf5f5f4,len:5.6,wid:2.0,h:2.5,kind:'minibus',seats:15,sideLabel:"MAGEZA TAXI • 15 SEATER",destLabel:'MAGEZA'},
  hiace:{id:'hiace',name:"Toyota HiAce Ses'fikile",short:"HiAce Ses'fikile",price:380000,topKmh:145,accel:13,brake:25,grip:1.0,color:0xe7e5e4,len:5.2,wid:1.9,h:2.4,kind:'minibus',seats:16,sideLabel:"HIACE SES'FIKILE • 16 SEATER",destLabel:"SES'FIKILE"},
  nv350:{id:'nv350',name:'Nissan NV350 Impendulo',short:'NV350 Impendulo',price:410000,topKmh:142,accel:12.5,brake:25,grip:1.0,color:0xd6d3d1,len:5.3,wid:1.9,h:2.45,kind:'minibus',seats:16,sideLabel:'NV350 IMPENDULO • 16 SEATER',destLabel:'IMPENDULO'},
  foton:{id:'foton',name:'Foton Asambe 16 (2.8 Diesel)',short:'Foton Asambe',price:265000,topKmh:138,accel:11.5,brake:24,grip:0.98,color:0xffffff,len:5.4,wid:1.95,h:2.45,kind:'minibus',seats:16,note:'Budget 16-seater challenger • diesel torque',sideLabel:'FOTON ASAMBE • 16 SEATER',destLabel:'ASAMBE'},
  sprinter:{id:'sprinter',name:'Mercedes-Benz Sprinter 22',short:'Sprinter 22',price:720000,topKmh:145,accel:10,brake:24,grip:0.95,color:0xdfe7ee,len:6.9,wid:2.15,h:2.85,kind:'minibus',seats:22,note:'22-seater • high-volume corridors & long-distance',sideLabel:'SPRINTER • 22 SEATER',destLabel:'SPRINTER 22'},
  daily:{id:'daily',name:'Iveco Daily 22',short:'Daily 22',price:685000,topKmh:138,accel:10.5,brake:24,grip:0.95,color:0xffffff,len:6.7,wid:2.1,h:2.8,kind:'minibus',seats:22,note:'22-seater • interprovincial workhorse',sideLabel:'IVECO DAILY • 22 SEATER',destLabel:'DAILY 22'},
  zolabudd:{id:'zolabudd',name:"Toyota HiAce 'Zola Budd' (1979)",short:'Zola Budd',price:150000,topKmh:112,accel:10,brake:22,grip:0.92,color:0xf3e9d2,len:4.7,wid:1.8,h:1.95,kind:'minibus',seats:9,retro:'zola',accent:0xdc2626,note:'The original game-changer • 9-seater, endless runner',sideLabel:'ZOLA BUDD • EST. 1979',destLabel:'ZOLA BUDD'},
  supert:{id:'supert',name:"Toyota HiAce Super T 'Mbokodo' (1992)",short:'Super T Mbokodo',price:215000,topKmh:128,accel:12,brake:24,grip:0.95,color:0xffffff,len:5.0,wid:1.9,h:2.2,kind:'minibus',seats:15,retro:'supert',note:'Chrome bumpers • Excalibur alloys • 4Y muscle',sideLabel:'SUPER T • MBOKODO',destLabel:'MBOKODO'},
  siyaya:{id:'siyaya',name:'Toyota HiAce Siyaya Super 16 (2003)',short:'Siyaya',price:185000,topKmh:122,accel:11,brake:23,grip:0.94,color:0xf8fafc,len:5.1,wid:1.9,h:2.25,kind:'minibus',seats:16,retro:'siyaya',note:'Stripped, affordable, everywhere • the people\'s taxi',sideLabel:'SIYAYA SUPER 16',destLabel:'SIYAYA'},
  corolla:{id:'corolla',name:'Toyota Corolla',short:'Corolla',price:320000,topKmh:190,accel:17,brake:30,grip:1.12,color:0x1d4ed8,len:4.6,wid:1.8,h:1.45,kind:'car',seats:5},
  polo:{id:'polo',name:'Volkswagen Polo',short:'Polo',price:280000,topKmh:185,accel:16,brake:29,grip:1.15,color:0xdc2626,len:4.1,wid:1.75,h:1.45,kind:'car',seats:5},
  golf:{id:'golf',name:'Volkswagen Golf',short:'Golf',price:340000,topKmh:200,accel:18,brake:30,grip:1.15,color:0x2563eb,len:4.3,wid:1.8,h:1.5,kind:'car',seats:5},
  hilux:{id:'hilux',name:'Toyota Hilux',short:'Hilux',price:520000,topKmh:175,accel:15,brake:26,grip:0.95,color:0xffffff,len:5.3,wid:1.9,h:1.9,kind:'bakkie',seats:5},
  ranger:{id:'ranger',name:'Ford Ranger',short:'Ranger',price:560000,topKmh:180,accel:15.5,brake:26,grip:0.95,color:0xf97316,len:5.4,wid:1.9,h:1.95,kind:'bakkie',seats:5},
  bus:{id:'bus',name:'Passenger Bus',short:'Bus',price:900000,topKmh:120,accel:8,brake:18,grip:0.85,color:0x16a34a,len:9,wid:2.5,h:3.1,kind:'bus',seats:40},
  truck:{id:'truck',name:'Delivery Truck',short:'Truck',price:750000,topKmh:130,accel:9,brake:19,grip:0.85,color:0x7c3aed,len:7.5,wid:2.4,h:3.0,kind:'truck',seats:2},
  police:{id:'police',name:'Metro Police Vehicle',short:'Police',price:0,topKmh:210,accel:19,brake:32,grip:1.15,color:0xffffff,len:4.7,wid:1.85,h:1.5,kind:'police',seats:5},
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
  // SA minibus taxi stripe + name board — era/livery aware
  if(spec.kind==='minibus'){
    const chrome=new THREE.MeshStandardMaterial({color:0xdfe6ee,roughness:0.28,metalness:0.55});
    const stripeCol=spec.retro==='supert'?0xdfe6ee: spec.retro==='zola'?(spec.accent||0xdc2626): spec.retro==='siyaya'?0x9aa3ad:0xfacc15;
    const stripeH=spec.retro==='zola'?0.58:0.42;
    const winCount=L>6.3?5:4;
    for(const s of [-1,1]){
      if(spec.retro!=='siyaya'){ const stripe=new THREE.Mesh(new THREE.BoxGeometry(0.06,stripeH,L*0.92),new THREE.MeshStandardMaterial({color:stripeCol,roughness:spec.retro==='supert'?0.2:0.4,metalness:spec.retro==='supert'?0.5:0.25})); stripe.position.set(s*(W/2+0.02),1.15,0); g.add(stripe); }
      for(let i=0;i<winCount;i++){ const win=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.62,L*(0.62/winCount)),glass); win.position.set(s*(W/2+0.02),body.position.y+0.25,-L*0.34+i*(L*0.68/Math.max(1,winCount-1))); g.add(win); }
      // wheel-arch trims
      for(const az of [-L*0.32,L*0.32]){ const arch=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.52,L*0.17),dark); arch.position.set(s*(W/2+0.03),0.58,az); g.add(arch); }
    }
    if(spec.retro==='zola'){ const top=new THREE.Mesh(new THREE.BoxGeometry(W+0.03,bodyH*0.36,L+0.03),new THREE.MeshStandardMaterial({color:0xf8fafc,roughness:0.45,metalness:0.15})); top.position.set(0,body.position.y+bodyH*0.32,0); g.add(top); }
    // sliding-door outline (right/kerb side)
    { const dx=W/2+0.045, dz=-L*0.02, dw=L*0.2, dh=1.5, dy=1.32;
      const mk=(w2,h2,x,y,z)=>{ const b=new THREE.Mesh(new THREE.BoxGeometry(0.05,h2,w2),dark); b.position.set(x,y,z); g.add(b); };
      mk(dw,0.07,dx,dy+dh/2,dz); mk(dw,0.07,dx,dy-dh/2,dz); mk(0.07,dh,dx,dy,dz-dw/2); mk(0.07,dh,dx,dy,dz+dw/2); }
    // windshield + wipers + grille
    const shield=new THREE.Mesh(new THREE.BoxGeometry(W*0.84,0.72,0.06),glass); shield.position.set(0,body.position.y+0.72,-L/2-0.02); shield.rotation.x=-0.1; g.add(shield);
    for(const s of [-1,1]){ const wiper=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.52,0.03),dark); wiper.position.set(s*W*0.22,body.position.y+0.52,-L/2-0.07); wiper.rotation.z=s*0.55; g.add(wiper); }
    const grilleTex=decalTex(THREE,'grille-'+(spec.retro||typeId),512,192,(ctx,w,h)=>{ ctx.fillStyle='#111827'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#d1d5db'; for(let i=0;i<4;i++) ctx.fillRect(24,26+i*38,w-48,12); ctx.fillStyle='#facc15'; ctx.beginPath(); ctx.arc(w/2,h/2,26,0,7); ctx.fill(); });
    const grille=new THREE.Mesh(new THREE.PlaneGeometry(W*0.6,0.4),new THREE.MeshBasicMaterial({map:grilleTex})); grille.position.set(0,0.82,-L/2-0.045); grille.rotation.y=Math.PI; g.add(grille);
    // rear window
    const rearGlass=new THREE.Mesh(new THREE.BoxGeometry(W*0.66,0.66,0.05),glass); rearGlass.position.set(0,body.position.y+0.3,L/2+0.02); g.add(rearGlass);
    const board=new THREE.Mesh(new THREE.BoxGeometry(W*0.72,0.42,0.08),new THREE.MeshStandardMaterial({color:0x111827})); board.position.set(0,body.position.y+0.35,-L/2-0.03); g.add(board);
    const destText=opts.routeText||spec.destLabel||DESTS[seed%DESTS.length];
    const destTex=decalTex(THREE,'dest-'+destText,512,96,(ctx,w,h)=>{ ctx.fillStyle='#0a0a0a'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#ffb000'; ctx.font='900 52px monospace'; ctx.textAlign='center'; ctx.fillText(destText,w/2,66); });
    const destPlane=new THREE.Mesh(new THREE.PlaneGeometry(W*0.68,0.34),new THREE.MeshBasicMaterial({map:destTex})); destPlane.position.set(0,body.position.y+0.35,-L/2-0.08); destPlane.rotation.y=Math.PI; g.add(destPlane);
    const sideLabel=spec.sideLabel||'MAGEZA TAXI';
    const sideTex=decalTex(THREE,'side-'+typeId,1024,128,(ctx,w,h)=>{ ctx.clearRect(0,0,w,h); ctx.fillStyle='#111827'; ctx.font='900 58px Arial'; ctx.textAlign='center'; ctx.fillText(sideLabel,w/2,58); ctx.fillStyle='#b45309'; ctx.font='700 38px Arial'; ctx.fillText('GP • RANK ROUTES DAILY',w/2,108); });
    for(const sd of [-1,1]){ const sp=new THREE.Mesh(new THREE.PlaneGeometry(L*0.72,0.5),new THREE.MeshBasicMaterial({map:sideTex,transparent:true})); sp.position.set(sd*(W/2+0.075),0.72,0.4); sp.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(sp); }
    const bull=new THREE.Mesh(new THREE.BoxGeometry(W*0.8,0.5,0.12),spec.retro==='supert'?chrome:dark); bull.position.set(0,0.75,-L/2-0.08); g.add(bull);
  } else if(spec.kind==='car'||spec.kind==='police'){
    const cab=new THREE.Mesh(new THREE.BoxGeometry(W*0.86,H*0.42,L*0.45),glass); cab.position.set(0,0.55+bodyH+H*0.18,0.15); cab.castShadow=true; g.add(cab);
    const hood=new THREE.Mesh(new THREE.BoxGeometry(W*0.95,0.18,L*0.28),paint); hood.position.set(0,0.55+bodyH+0.05,-L*0.34); g.add(hood);
  } else if(spec.kind==='bakkie'){
    const cab=new THREE.Mesh(new THREE.BoxGeometry(W*0.9,H*0.42,L*0.38),glass); cab.position.set(0,0.55+bodyH+H*0.18,-L*0.08); g.add(cab);
    for(const s of [-1,1]){ const rail=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.09,L*0.34),dark); rail.position.set(s*W*0.3,0.55+bodyH+H*0.44,-L*0.08); g.add(rail); }
    const bed=new THREE.Mesh(new THREE.BoxGeometry(W*0.92,0.5,L*0.38),dark); bed.position.set(0,0.55+bodyH*0.85,L*0.28); g.add(bed);
    const tailTex=decalTex(THREE,'tail-bakkie',512,96,(ctx,w,h)=>{ ctx.fillStyle='#111827'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#facc15'; ctx.font='900 52px Arial'; ctx.textAlign='center'; ctx.fillText('MAGEZA 4×4 • GP',w/2,64); });
    const tail=new THREE.Mesh(new THREE.PlaneGeometry(W*0.8,0.34),new THREE.MeshBasicMaterial({map:tailTex})); tail.position.set(0,1.25,L/2+0.06); g.add(tail);
    // Bullbar
    const bbMat=new THREE.MeshStandardMaterial({color:0x1f2937,roughness:0.45,metalness:0.6});
    const bbTop=new THREE.Mesh(new THREE.BoxGeometry(W*0.86,0.1,0.1),bbMat); bbTop.position.set(0,1.15,-L/2-0.22); g.add(bbTop);
    const bbMid=bbTop.clone(); bbMid.position.y=0.72; g.add(bbMid);
    for(const s of [-1,1]){ const up=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.85,0.1),bbMat); up.position.set(s*W*0.38,0.85,-L/2-0.22); g.add(up); }
  } else { // bus/truck
    for(const s of [-1,1]) for(let i=0;i<6;i++){ const win=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.8,L*0.11),glass); win.position.set(s*(W/2+0.02),body.position.y+0.3,-L*0.38+i*L*0.15); g.add(win); }
    const adKey=spec.kind==='truck'?'truck-ad':'bus-ad';
    const adTex=decalTex(THREE,adKey,1024,256,(ctx,w,h)=>{ ctx.fillStyle=spec.kind==='truck'?'#ede9fe':'#dcfce7'; ctx.fillRect(0,0,w,h); ctx.strokeStyle=spec.kind==='truck'?'#7c3aed':'#16a34a'; ctx.lineWidth=14; ctx.strokeRect(14,14,w-28,h-28); ctx.fillStyle='#111827'; ctx.font='900 92px Arial'; ctx.textAlign='center'; ctx.fillText(spec.kind==='truck'?'MZANSI FREIGHT':'UBUNTU BANK',w/2,128); ctx.font='700 48px Arial'; ctx.fillStyle='#374151'; ctx.fillText(spec.kind==='truck'?'Nationwide • GP • 0861 MAGEZA':'Everyday banking for SA',w/2,202); });
    for(const sd of [-1,1]){ const ad=new THREE.Mesh(new THREE.PlaneGeometry(L*0.62,1.15),new THREE.MeshBasicMaterial({map:adTex})); ad.position.set(sd*(W/2+0.04),body.position.y-0.25,L*0.08); ad.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(ad); }
    if(spec.kind==='truck'){ const cab2=new THREE.Mesh(new THREE.BoxGeometry(W,1.4,1.8),paint); cab2.position.set(0,1.5,-L/2+0.9); g.add(cab2); }
  }
  // Bumpers (chrome on classics), mirrors, roof sign for modern taxis
  const bumperMat=spec.retro==='supert'||spec.retro==='zola'?new THREE.MeshStandardMaterial({color:0xdfe6ee,roughness:0.28,metalness:0.55}):dark;
  const bumperH=spec.retro?0.44:0.32;
  for(const s of [-1,1]){ const bump=new THREE.Mesh(new THREE.BoxGeometry(W*0.92,bumperH,0.18),bumperMat); bump.position.set(0,0.55,s*L/2*(s<0?1:-1)*-1); bump.position.z=s*L/2; g.add(bump);
    const mir=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.22,0.08),dark); mir.position.set(s*(W/2+0.22),1.55,-L*0.32); g.add(mir); }
  if(spec.kind==='minibus'&&!opts.plain&&!spec.retro){ const sign=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.3,0.15),new THREE.MeshStandardMaterial({color:0xfacc15,emissive:0x664d00})); sign.position.set(0,H+0.15,-L*0.1); g.add(sign);
    const taxiTex=decalTex(THREE,'roof-taxi',512,96,(ctx,w,h)=>{ ctx.fillStyle='#facc15'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#111827'; ctx.font='900 64px Arial'; ctx.textAlign='center'; ctx.fillText('TAXI',w/2,68); });
    for(const sd of [-1,1]){ const tp=new THREE.Mesh(new THREE.PlaneGeometry(1.44,0.27),new THREE.MeshBasicMaterial({map:taxiTex})); tp.position.set(0,H+0.15,-L*0.1+sd*0.085); if(sd<0)tp.rotation.y=Math.PI; g.add(tp); } }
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
  const wheelMat=new THREE.MeshStandardMaterial({color:0x0b0b0b,roughness:0.9});
  const hubMat=spec.retro==='supert'?new THREE.MeshStandardMaterial({color:0xe8edf2,metalness:0.65,roughness:0.25}): spec.retro==='zola'?new THREE.MeshStandardMaterial({color:0xb8bdc4,metalness:0.6,roughness:0.4}): spec.retro==='siyaya'?new THREE.MeshStandardMaterial({color:0x4b5563,metalness:0.4,roughness:0.6}):new THREE.MeshStandardMaterial({color:0xd1d5db,metalness:0.8,roughness:0.25});
  const hubR=spec.retro==='supert'?0.24: spec.retro?0.14:0.17;
  const positions=[[-W/2-0.05,-L*0.32],[W/2+0.05,-L*0.32],[-W/2-0.05,L*0.32],[W/2+0.05,L*0.32]];
  for(const [x,z] of positions){ const pivot=new THREE.Group(); pivot.position.set(x,0.38,z); const wm=new THREE.Mesh(wheelGeo,wheelMat); wm.castShadow=true; pivot.add(wm);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(hubR,hubR,0.36,10),hubMat); hub.geometry=hub.geometry.clone(); hub.rotation.z=Math.PI/2; pivot.add(hub); g.add(pivot); wheels.push({pivot,mesh:wm,front:z<0,x}); }
  // Lights: front (white emissive boxes), brake (red), indicators (amber)
  const mkLamp=(color,x,y,z,w=0.42,h=0.2)=>{ let m;
    if(spec.retro&&color===0xfff7cc){ const geo=new THREE.CylinderGeometry(0.17,0.17,0.1,14); geo.rotateX(Math.PI/2); m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0.15,roughness:0.25,metalness:0.4})); }
    else m=new THREE.Mesh(new THREE.BoxGeometry(w,h,0.08),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0.15}));
    m.position.set(x,y,z); g.add(m); return m; };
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
