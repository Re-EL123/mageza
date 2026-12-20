// Original procedural vehicles: extruded side-profile bodies with bevels (no copied assets).
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Merge static submeshes by material into a handful of draw calls. Used for traffic/parked
// vehicles and pedestrians (hundreds of them); animated/lit parts are kept via `keep`.
export function mergeStaticMeshes(THREE, root, keep){
  if(!root||root.userData._merged) return;
  root.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups=new Map(), originals=[];
  root.traverse(o=>{
    if(!o.isMesh||Array.isArray(o.material)||keep?.has(o)||o.isInstancedMesh) return;
    let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const pa=g.attributes.position, vc=pa.count;
    const clean=new THREE.BufferGeometry();
    clean.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(pa.array),3));
    clean.setAttribute('normal',new THREE.Float32BufferAttribute(g.attributes.normal?new Float32Array(g.attributes.normal.array):new Float32Array(vc*3),3));
    if(!g.attributes.normal){ for(let i=0;i<vc;i++) clean.attributes.normal.setXYZ(i,0,1,0); }
    clean.setAttribute('uv',new THREE.Float32BufferAttribute(g.attributes.uv?new Float32Array(g.attributes.uv.array):new Float32Array(vc*2),2));
    let a=groups.get(o.material); if(!a){a=[];groups.set(o.material,a);} a.push({g:clean,owner:o}); originals.push(o);
  });
  for(const [mat,list] of groups){
    if(list.length<2){ list.forEach(x=>x.g.dispose()); continue; }
    const g=mergeGeometries(list.map(x=>x.g),false);
    if(g){ const m=new THREE.Mesh(g,mat); m.castShadow=true; root.add(m); list.forEach(x=>x.owner.removeFromParent()); }
    list.forEach(x=>x.g.dispose());
  }
  root.userData._merged=true;
}

export const VEHICLES = {
  quantum:{id:'quantum',name:'Toyota Quantum — Mageza Edition',short:'Quantum',cabOver:true,face:'modern',price:0,topKmh:150,accel:14,brake:26,grip:1.0,color:0xf5f5f4,len:5.3,wid:1.9,h:2.3,kind:'minibus',seats:15,sideLabel:'MAGEZA TAXI • 15 SEATER',destLabel:'MAGEZA'},
  hiace:{id:'hiace',name:"Toyota HiAce Ses'fikile",short:"HiAce Ses'fikile",cabOver:true,price:380000,topKmh:145,accel:13,brake:25,grip:1.0,color:0xe7e5e4,len:5.3,wid:1.9,h:2.3,kind:'minibus',seats:16,sideLabel:"HIACE SES'FIKILE • 16 SEATER",destLabel:"SES'FIKILE"},
  nv350:{id:'nv350',name:'Nissan NV350 Impendulo',short:'NV350 Impendulo',price:410000,topKmh:142,accel:12.5,brake:25,grip:1.0,color:0xd6d3d1,len:5.3,wid:1.9,h:2.3,kind:'minibus',seats:16,sideLabel:'NV350 IMPENDULO • 16 SEATER',destLabel:'IMPENDULO'},
  foton:{id:'foton',name:'Foton Asambe 16 (2.8 Diesel)',short:'Foton Asambe',price:265000,topKmh:138,accel:11.5,brake:24,grip:0.98,color:0xffffff,len:5.4,wid:1.95,h:2.45,kind:'minibus',seats:16,note:'Budget 16-seater challenger • diesel torque',sideLabel:'FOTON ASAMBE • 16 SEATER',destLabel:'ASAMBE'},
  sprinter:{id:'sprinter',name:'Mercedes-Benz Sprinter 22',short:'Sprinter 22',price:720000,topKmh:145,accel:10,brake:24,grip:0.95,color:0xdfe7ee,len:7.2,wid:2.0,h:2.8,kind:'minibus',seats:22,note:'22-seater • high-volume corridors & long-distance',sideLabel:'SPRINTER • 22 SEATER',destLabel:'SPRINTER 22'},
  daily:{id:'daily',name:'Iveco Daily 22',short:'Daily 22',price:685000,topKmh:138,accel:10.5,brake:24,grip:0.95,color:0xffffff,len:7.15,wid:2.0,h:2.9,kind:'minibus',seats:22,note:'22-seater • interprovincial workhorse',sideLabel:'IVECO DAILY • 22 SEATER',destLabel:'DAILY 22'},
  quantumNew:{id:'quantumNew',name:'Toyota Quantum New',short:'New Quantum',cabOver:true,face:'modern',price:445000,topKmh:148,accel:14,brake:26,grip:1.0,color:0xf5f5f4,len:5.3,wid:1.95,h:2.48,kind:'minibus',seats:16,note:'Flat-nose front • 16-seater',sideLabel:'QUANTUM NEW • 16 SEATER',destLabel:'QUANTUM'},
  inyathi:{id:'inyathi',name:'Inyathi 16-Seater',short:'Inyathi',cabOver:true,price:355000,topKmh:140,accel:12,brake:24,grip:0.97,color:0xffffff,len:5.0,wid:1.88,h:2.42,kind:'minibus',seats:16,note:'Flat-nose workhorse • 16-seater',sideLabel:'INYATHI • 16 SEATER',destLabel:'INYATHI'},
  caravelle:{id:'caravelle',name:'VW Caravelle T6 People Mover',short:'Caravelle',price:620000,topKmh:170,accel:17,brake:28,grip:1.05,color:0xcbd5e1,len:4.9,wid:1.9,h:1.98,kind:'minibus',seats:9,note:'People mover • 9 seats • not a taxi',sideLabel:'CARAVELLE • PEOPLE MOVER',destLabel:'PEOPLE MOVER'},
  zolabudd:{id:'zolabudd',name:"Toyota HiAce 'Zola Budd' (1979)",short:'Zola Budd',price:150000,topKmh:112,accel:10,brake:22,grip:0.92,color:0xf3e9d2,len:4.7,wid:1.8,h:1.95,kind:'minibus',seats:9,retro:'zola',accent:0xdc2626,note:'The original game-changer • 9-seater, endless runner',sideLabel:'ZOLA BUDD • EST. 1979',destLabel:'ZOLA BUDD'},
  supert:{id:'supert',name:"Toyota HiAce Super T 'Mbokodo' (1992)",short:'Super T Mbokodo',price:215000,topKmh:128,accel:12,brake:24,grip:0.95,color:0xffffff,len:5.0,wid:1.9,h:2.2,kind:'minibus',seats:15,retro:'supert',note:'Chrome bumpers • Excalibur alloys • 4Y muscle',sideLabel:'SUPER T • MBOKODO',destLabel:'MBOKODO'},
  siyaya:{id:'siyaya',name:'Toyota HiAce Siyaya Super 16 (2003)',short:'Siyaya',price:185000,topKmh:122,accel:11,brake:23,grip:0.94,color:0xf8fafc,len:5.1,wid:1.9,h:2.25,kind:'minibus',seats:16,retro:'siyaya',note:"Stripped, affordable, everywhere • the people's taxi",sideLabel:'SIYAYA SUPER 16',destLabel:'SIYAYA'},
  corolla:{id:'corolla',name:'Toyota Corolla',short:'Corolla',price:320000,topKmh:190,accel:17,brake:30,grip:1.12,color:0x1d4ed8,len:4.6,wid:1.8,h:1.45,kind:'car',seats:5,bodyStyle:'sedan'},
  polo:{id:'polo',name:'Volkswagen Polo',short:'Polo',price:280000,topKmh:185,accel:16,brake:29,grip:1.15,color:0xdc2626,len:4.1,wid:1.75,h:1.45,kind:'car',seats:5,bodyStyle:'hatch'},
  golf:{id:'golf',name:'Volkswagen Golf',short:'Golf',price:340000,topKmh:200,accel:18,brake:30,grip:1.15,color:0x2563eb,len:4.3,wid:1.8,h:1.5,kind:'car',seats:5,bodyStyle:'hatch'},
  hilux:{id:'hilux',name:'Toyota Hilux',short:'Hilux',price:520000,topKmh:175,accel:15,brake:26,grip:0.95,color:0xffffff,len:5.3,wid:1.9,h:1.9,kind:'bakkie',seats:5},
  ranger:{id:'ranger',name:'Ford Ranger',short:'Ranger',price:560000,topKmh:180,accel:15.5,brake:26,grip:0.95,color:0xf97316,len:5.4,wid:1.9,h:1.95,kind:'bakkie',seats:5},
  bus:{id:'bus',name:'Passenger Bus',short:'Bus',price:900000,topKmh:120,accel:8,brake:18,grip:0.85,color:0x16a34a,len:9,wid:2.5,h:3.1,kind:'bus',seats:40},
  truck:{id:'truck',name:'Delivery Truck',short:'Truck',price:750000,topKmh:130,accel:9,brake:19,grip:0.85,color:0x7c3aed,len:7.5,wid:2.4,h:3.0,kind:'truck',seats:2},
  police:{id:'police',name:'Metro Police Vehicle',short:'Police',price:0,topKmh:210,accel:19,brake:32,grip:1.15,color:0xffffff,len:4.7,wid:1.85,h:1.5,kind:'police',seats:5,bodyStyle:'sedan'},
};
const trim=[0x111827,0x374151,0xfacc15,0x16a34a,0xdc2626,0x2563eb,0xf97316];
const PLATES=['CA 452-789','GP 104-223','ND 778-410','CY 902-117','GP 555-001','NW 330-482'];
const DESTS=['JOBURG CBD','SOWETO','PRETORIA','GERMISTON','KEMPTON PK','TAXI • GP'];
const texCache=new Map(), geoCache=new Map();
function decalTex(THREE,key,w,h,draw){
  if(texCache.has(key)) return texCache.get(key);
  const c=document.createElement('canvas'); c.width=w; c.height=h; draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; texCache.set(key,t); return t;
}
function hashStr(s){ let h=0; for(const ch of String(s)) h=(h*31+ch.charCodeAt(0))>>>0; return h; }

// --- Side-profile body shapes (x = vehicle Z axis: -front .. +rear, y = height) ---
function buildProfile(THREE,spec,lenOverride){
  const key='prof-'+spec.id+(lenOverride?'-cab':'');
  if(geoCache.has(key)) return geoCache.get(key);
  const L=lenOverride||spec.len, H=spec.h, kind=spec.kind, style=spec.bodyStyle||'sedan';
  const sh=new THREE.Shape();
  const meta={beltY:1.02};
  const F=-L/2, R=L/2; // front / rear z
  if(kind==='minibus'||kind==='bus'){
    const flat=true; // the whole SA minibus series is cab-over: flat nose, upright screen, engine under the cabin
    const modernFace=spec.face==='modern'; // Quantum family: taller, bluffer face than the classic HiAce
    const nose=flat?L*0.035:(spec.shortNose?L*0.075:(spec.retro?L*0.09:(L>6.3?L*0.17:L*0.14)));
    const hoodY=Math.min(modernFace?1.42:1.34,H*0.54), shieldTopZ=F+(flat?(modernFace?0.42:0.52):spec.shortNose?nose+0.78:nose+(spec.retro?0.6:1.0));
    const shieldBaseZ=F+(flat?0.20:nose+(spec.retro?0.16:0.34));
    meta.beltY=1.18; meta.shieldBase={z:shieldBaseZ,y:flat?hoodY:hoodY+0.16}; meta.shieldTop={z:shieldTopZ,y:H-0.3}; meta.roofFrontZ=shieldTopZ+0.55;
    sh.moveTo(F+0.22,0.36);
    sh.lineTo(F+0.05,0.55);
    if(flat){
      if(modernFace){
        // tall bluff face: near-vertical screen with a hard shoulder over the headlights
        sh.quadraticCurveTo(F-0.03,1.10,F+0.08,1.32);
        sh.quadraticCurveTo(F+0.10,hoodY,F+0.18,hoodY+0.02);
        sh.quadraticCurveTo(F+0.28,H*0.84,shieldTopZ,H-0.3);
      } else {
        // flat cab-over face: short blunt nose, tall near-upright windscreen
        sh.quadraticCurveTo(F-0.02,1.05,F+0.10,1.24);
        sh.quadraticCurveTo(F+0.14,hoodY,F+0.22,hoodY+0.03);
        sh.quadraticCurveTo(F+0.38,H*0.80,shieldTopZ,H-0.3);
      }
    } else {
      sh.quadraticCurveTo(F,0.98,F+0.14,1.2);
      sh.quadraticCurveTo(F+nose*0.75,hoodY+0.06,F+nose,hoodY);
      // rounded bonnet crown, then a convex curved windscreen (no hard corner at the cowl)
      sh.quadraticCurveTo(F+nose+0.16,hoodY+0.15,shieldBaseZ,hoodY+0.16);
      sh.quadraticCurveTo(shieldBaseZ+(shieldTopZ-shieldBaseZ)*0.32,(hoodY+H-0.3)*0.55,shieldTopZ,H-0.3);
    }
    sh.quadraticCurveTo(shieldTopZ+0.18,H-0.03,shieldTopZ+0.6,H-0.04);
    sh.lineTo(R-0.85,H-0.03);
    sh.quadraticCurveTo(R-0.16,H-0.05,R-0.1,H-0.45);
    sh.lineTo(R-0.03,0.62); sh.quadraticCurveTo(R-0.02,0.42,R-0.22,0.38);
    sh.lineTo(F+0.3,0.34); sh.closePath();
  } else if(kind==='car'||kind==='police'){
    meta.beltY=0.99; meta.shieldBase={z:F+1.15,y:0.97};
    sh.moveTo(F+0.22,0.34);
    sh.lineTo(F+0.05,0.52); sh.quadraticCurveTo(F+0.02,0.8,F+0.3,0.87);
    sh.quadraticCurveTo(F+0.8,0.99,F+1.15,0.99);
    sh.quadraticCurveTo(F+1.5,1.3,F+1.82,H-0.1);
    sh.quadraticCurveTo(F+2.05,H+0.02,F+2.3,H);
    sh.lineTo(style==='hatch'?R-1.15:0.3,H);
    if(style==='hatch'){ sh.quadraticCurveTo(R-0.5,H-0.08,R-0.32,0.96); }
    else { sh.quadraticCurveTo(0.85,H-0.03,R-0.85,0.99); sh.lineTo(R-0.14,0.92); }
    sh.quadraticCurveTo(R-0.02,0.86,R-0.03,0.62);
    sh.lineTo(R-0.18,0.4); sh.lineTo(F+0.3,0.33); sh.closePath();
    meta.shieldTop={z:F+1.82,y:H-0.1}; meta.shieldCtrl={z:F+1.5,y:1.3}; meta.roofFrontZ=F+2.3; meta.roofRearZ=style==='hatch'?R-1.15:0.3; meta.rearGlassBaseZ=style==='hatch'?R-0.32:R-0.85;
  } else if(kind==='bakkie'){
    const bedY=H*0.64; meta.beltY=1.08; meta.bedY=bedY; meta.shieldBase={z:F+1.2,y:1.05};
    sh.moveTo(F+0.22,0.36);
    sh.lineTo(F+0.05,0.58); sh.quadraticCurveTo(F+0.02,0.92,F+0.32,1.02);
    sh.quadraticCurveTo(F+0.85,1.12,F+1.2,1.08);
    sh.quadraticCurveTo(F+1.55,1.5,F+1.85,H-0.09);
    sh.quadraticCurveTo(F+2.05,H+0.02,F+2.25,H);
    sh.lineTo(-L*0.03,H);
    sh.quadraticCurveTo(-L*0.03+0.12,bedY+0.12,-L*0.06,bedY); // cab rear down to bed floor
    sh.lineTo(R-0.55,bedY);
    sh.quadraticCurveTo(R-0.08,bedY+0.05,R-0.07,bedY+0.3);
    sh.lineTo(R-0.04,0.6); sh.lineTo(R-0.2,0.4); sh.lineTo(F+0.3,0.34); sh.closePath();
    meta.shieldTop={z:F+1.85,y:H-0.09}; meta.shieldCtrl={z:F+1.55,y:1.5}; meta.roofFrontZ=F+2.25; meta.roofRearZ=-L*0.03; meta.rearGlassBaseZ=-L*0.03; // vertical cab rear (else glasshouse closes as a thin diagonal wedge)
  } else { // truck cab (lenOverride = cab length, centred coords)
    meta.beltY=1.3; meta.shieldBase={z:F+0.95,y:1.32};
    sh.moveTo(F+0.2,0.4);
    sh.lineTo(F+0.06,0.62); sh.quadraticCurveTo(F+0.03,1.05,F+0.3,1.22);
    sh.quadraticCurveTo(F+0.7,1.34,F+0.95,1.32);
    sh.quadraticCurveTo(F+1.25,1.95,F+1.5,H-0.18);
    sh.quadraticCurveTo(F+1.66,H,F+1.9,H);
    sh.lineTo(R-0.05,H); sh.lineTo(R-0.03,0.65); sh.lineTo(R-0.18,0.42); sh.lineTo(F+0.3,0.36); sh.closePath();
    meta.shieldTop={z:F+1.5,y:H-0.18}; meta.roofFrontZ=F+1.9; meta.roofRearZ=R-0.05; meta.rearGlassBaseZ=R-0.05;
  }
  const width=spec.wid-(lenOverride?0.1:0.14);
  const geo=new THREE.ExtrudeGeometry(sh,{depth:Math.max(0.6,width),bevelEnabled:true,bevelThickness:0.07,bevelSize:0.07,bevelSegments:2,steps:1});
  geo.rotateY(-Math.PI/2);
  geo.computeBoundingBox(); const c=new THREE.Vector3(); geo.boundingBox.getCenter(c);
  geo.translate(-c.x,0,-c.z);
  const out={geo,meta};
  geoCache.set(key,out);
  return out;
}
function glasshouseGeo(THREE,spec,meta){
  const key='glass-'+spec.id; if(geoCache.has(key)) return geoCache.get(key);
  const L=spec.len,H=spec.h,belt=meta.beltY-0.03;
  const z1=meta.shieldBase.z+0.06, z2=meta.shieldTop.z, z3=meta.roofRearZ, z4=meta.rearGlassBaseZ??(meta.roofRearZ);
  const sh=new THREE.Shape();
  sh.moveTo(z1,belt);
  sh.quadraticCurveTo(z2-0.15,(belt+H)/2+0.05,z2,H-0.06);
  sh.quadraticCurveTo(z2+0.25,H+0.03,z3,H-0.02);
  if(meta.rearGlassBaseZ!==undefined) sh.quadraticCurveTo(z3+0.35,H-0.1,z4,belt+0.04); // defined (even == z3: vertical rear) -> rear glass edge; undefined -> diagonal close
  sh.lineTo(z1,belt); sh.closePath();
  const geo=new THREE.ExtrudeGeometry(sh,{depth:Math.max(0.5,spec.wid*1.0),bevelEnabled:true,bevelThickness:0.05,bevelSize:0.05,bevelSegments:2,steps:1}); // wider than the body slab so the glasshouse sides actually show
  geo.rotateY(-Math.PI/2); geo.computeBoundingBox(); const c=new THREE.Vector3(); geo.boundingBox.getCenter(c); geo.translate(-c.x,0,0); // centre ONLY across width: shape Z is vehicle Z (recentring Z shifted bakkie glass to mid-bed)
  geoCache.set(key,geo); return geo;
}

export function buildVehicleMesh(THREE,typeId,opts={}){
  const spec=VEHICLES[typeId]||VEHICLES.quantum; const color=opts.color??spec.color;
  const g=new THREE.Group(); const L=spec.len,W=spec.wid,H=spec.h;
  const envMap=opts.envMap||null;
  const paintBump=decalTex(THREE,'paint-peel',256,256,(ctx,w,h)=>{ ctx.fillStyle='#808080'; ctx.fillRect(0,0,w,h); for(let i=0;i<2600;i++){ const v=110+Math.floor(Math.random()*36); ctx.fillStyle=`rgb(${v},${v},${v})`; ctx.fillRect(Math.random()*w,Math.random()*h,2,2); } });
  paintBump.wrapS=paintBump.wrapT=THREE.RepeatWrapping; paintBump.repeat.set(6,6);
  const paint=new THREE.MeshPhysicalMaterial({color,roughness:0.3,metalness:0.12,clearcoat:0.85,clearcoatRoughness:0.14,bumpMap:paintBump,bumpScale:0.012,envMap,envMapIntensity:envMap?1.15:0});
  const glass=new THREE.MeshPhysicalMaterial({color:0x0a141f,roughness:0.32,metalness:0,transparent:true,opacity:0.95,clearcoat:0.5,clearcoatRoughness:0.3,envMap,envMapIntensity:envMap?0.35:0,side:THREE.DoubleSide}); // matte dark tint: reads as glass at every angle, never a sky mirror
  glass.userData.glass=true; // tagged so the interior camera can make it see-through from inside
  const dark=new THREE.MeshStandardMaterial({color:0x14181d,roughness:0.72,metalness:0.25});
  const chrome=new THREE.MeshStandardMaterial({color:0xdfe6ee,roughness:0.24,metalness:0.6,envMap,envMapIntensity:envMap?1.2:0});
  const seed=hashStr(typeId+':'+(opts.plateSeed??color));
  let meta=null, bodyMesh=null, policeLights=null;
  const wipers=[];

  // --- Shaped body ---
  if(spec.kind==='truck'){
    const cabLen=2.7; const prof=buildProfile(THREE,spec,cabLen); meta=prof.meta;
    const cab=new THREE.Mesh(prof.geo,paint); cab.position.z=-L/2+cabLen/2-0.05; g.add(cab); bodyMesh=cab;
    const gh=glasshouseGeo(THREE,{...spec,len:cabLen,wid:W},meta);
    const cabGlass=new THREE.Mesh(gh,glass); cabGlass.position.z=cab.position.z; g.add(cabGlass);
    const cargoLen=L-cabLen+0.35;
    const cargo=new THREE.Mesh(new RoundedBoxGeometry(W+0.06,2.45,cargoLen,3,0.09),new THREE.MeshStandardMaterial({color:0xf1f3f5,roughness:0.55,metalness:0.12,envMap,envMapIntensity:envMap?0.6:0}));
    cargo.position.set(0,1.72,-L/2+cabLen+cargoLen/2-0.12); g.add(cargo);
    const adTex=decalTex(THREE,'truck-ad2',1024,320,(ctx,w,h)=>{ ctx.fillStyle='#ede9fe'; ctx.fillRect(0,0,w,h); ctx.strokeStyle='#7c3aed'; ctx.lineWidth=14; ctx.strokeRect(14,14,w-28,h-28); ctx.fillStyle='#111827'; ctx.font='900 96px Arial'; ctx.textAlign='center'; ctx.fillText('MZANSI FREIGHT',w/2,150); ctx.font='700 52px Arial'; ctx.fillStyle='#374151'; ctx.fillText('Nationwide • GP • 0861 MAGEZA',w/2,240); });
    for(const sd of [-1,1]){ const ad=new THREE.Mesh(new THREE.PlaneGeometry(cargoLen*0.8,1.5),new THREE.MeshBasicMaterial({map:adTex})); ad.position.set(sd*(W/2+0.06),1.8,cargo.position.z); ad.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(ad); }
  } else {
    const prof=buildProfile(THREE,spec); meta=prof.meta;
    const body=new THREE.Mesh(prof.geo,paint); body.castShadow=true; g.add(body);
    bodyMesh=body;
    if(spec.kind==='car'||spec.kind==='police'||spec.kind==='bakkie'){
      const gh=new THREE.Mesh(glasshouseGeo(THREE,spec,meta),glass); g.add(gh);
      // B-pillar + chrome beltline trim over the glasshouse
      { const belt=meta.beltY, roofY=H-0.12, ph=Math.max(0.3,roofY-belt);
        for(const s of [-1,1]){ const pil=new THREE.Mesh(new THREE.BoxGeometry(0.12,ph,0.13),dark); pil.position.set(s*(W*0.49+0.01),(belt+roofY)/2,spec.kind==='bakkie'?-L*0.18:0.05); g.add(pil);
          const trim=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.05,L*0.42),chrome); trim.position.set(s*(W/2+0.02),belt+0.02,0); g.add(trim); } }
    }
    if(spec.kind==='bakkie'){
      const bedLen=L*0.44;
      const liner=new THREE.Mesh(new THREE.BoxGeometry(W*0.8,0.1,bedLen),dark); liner.position.set(0,meta.bedY+0.06,L/2-bedLen/2-0.45); g.add(liner);
      const tailTex=decalTex(THREE,'tail-bakkie',512,96,(ctx,w,h)=>{ ctx.fillStyle='#111827'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#facc15'; ctx.font='900 52px Arial'; ctx.textAlign='center'; ctx.fillText('MAGEZA 4×4 • GP',w/2,64); });
      const tail=new THREE.Mesh(new THREE.PlaneGeometry(W*0.8,0.34),new THREE.MeshBasicMaterial({map:tailTex})); tail.position.set(0,1.25,L/2+0.06); tail.rotation.y=0; g.add(tail);
      const bbMat=new THREE.MeshStandardMaterial({color:0x1f2937,roughness:0.45,metalness:0.6});
      const bbTop=new THREE.Mesh(new THREE.BoxGeometry(W*0.86,0.1,0.1),bbMat); bbTop.position.set(0,1.15,-L/2-0.22); g.add(bbTop);
      const bbMid=bbTop.clone(); bbMid.position.y=0.72; g.add(bbMid);
      for(const s of [-1,1]){ const up=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.85,0.1),bbMat); up.position.set(s*W*0.38,0.85,-L/2-0.22); g.add(up); }
    }
  }

  // --- Windshield plane matched to profile slope ---
  function addWindshield(z1,y1,z2,y2,widthScale=0.84,ctrl=null){
    const dz=z2-z1, dy=y2-y1, len=Math.hypot(dz,dy)||1, slope=Math.atan2(dz,dy);
    const nz=-dy/len, ny=dz/len; // outward normal in (z,y): toward the front and up
    const bendGeo=geo=>{ if(!ctrl) return geo; // push plane vertices out along local -Z by the curve's deviation from the straight shield line
      const hgt=geo.parameters.height, pa=geo.attributes.position;
      for(let vi=0;vi<pa.count;vi++){ const t=pa.getY(vi)/hgt+0.5;
        const bz=(1-t)*(1-t)*z1+2*(1-t)*t*ctrl.z+t*t*z2, by=(1-t)*(1-t)*y1+2*(1-t)*t*ctrl.y+t*t*y2;
        const dev=(bz-(z1+dz*t))*nz+(by-(y1+dy*t))*ny; pa.setZ(vi,pa.getZ(vi)-dev); }
      geo.computeVertexNormals(); return geo; };
    const mk=(off,wScale,lScale,mat)=>{ const m=new THREE.Mesh(bendGeo(new THREE.PlaneGeometry(W*wScale,len*lScale,1,6)),mat);
      m.position.set(0,(y1+y2)/2+ny*off,(z1+z2)/2+nz*off); m.rotation.x=slope; g.add(m); return m; };
    const sealMat=new THREE.MeshStandardMaterial({color:0x14181d,roughness:0.72,metalness:0.25,side:THREE.DoubleSide});
    mk(0.085,widthScale*1.05,0.99,sealMat).userData.interiorHide=true; // rubber seal backing (double-sided so the border shows from outside too) — hidden from the cabin camera
    return mk(0.105,widthScale,0.94,glass); // offsets clear the extrude bevel, which pushes the body slope ~0.07 beyond the nominal profile line
  }
  if(meta?.shieldBase&&meta?.shieldTop&&spec.kind!=='truck') addWindshield(meta.shieldBase.z,meta.shieldBase.y,meta.shieldTop.z,meta.shieldTop.y,0.84,meta.shieldCtrl||null); // bent to the body slope curve for cars/bakkies

  // --- Minibus / bus dressing ---
  if(spec.kind==='minibus'||spec.kind==='bus'){
    const stripeCol=spec.retro==='supert'?0xdfe6ee: spec.retro==='zola'?(spec.accent||0xdc2626): spec.retro==='siyaya'?0x9aa3ad:0xfacc15;
    const stripeH=spec.retro==='zola'?0.34:0.22; // slim livery line, not a wide slab
    const winCount=L>6.3?5:4;
    // Well-cut side glazing: front window is a trapezoid whose leading edge follows the A-pillar slope
    const sideWinGeo=pts=>{ const cut=[];
      for(let i=0;i<pts.length;i++){ const p=pts[i],pr=pts[(i-1+pts.length)%pts.length],nx=pts[(i+1)%pts.length];
        const d1=Math.hypot(p[0]-pr[0],p[1]-pr[1])||1, d2=Math.hypot(nx[0]-p[0],nx[1]-p[1])||1, c=Math.min(0.09,d1*0.3,d2*0.3);
        cut.push([p[0]+(pr[0]-p[0])/d1*c,p[1]+(pr[1]-p[1])/d1*c]); cut.push([p[0]+(nx[0]-p[0])/d2*c,p[1]+(nx[1]-p[1])/d2*c]); }
      const cen=cut.reduce((a,p)=>[a[0]+p[0]/cut.length,a[1]+p[1]/cut.length],[0,0]);
      const verts=[0,cen[1],cen[0]]; for(const p of cut) verts.push(0,p[1],p[0]);
      const idx=[]; for(let i=1;i<=cut.length;i++) idx.push(0,1+(i%cut.length),i);
      const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3)); geo.setIndex(idx); geo.computeVertexNormals(); return geo; };
    // HiAce reference (hiace_pwd.png): tall glazing and a long sliding-door window.
    // The modern Quantum face gets a deeper, near-continuous glazing band with slim black pillars.
    const modernGlass=spec.face==='modern';
    const winY0=modernGlass?1.24:spec.id==='hiace'?1.26:1.31, winY1=modernGlass?1.99:spec.id==='hiace'?1.97:1.93, winList=[];
    if(meta?.shieldBase&&meta?.shieldTop){
      const pzAt=y=>meta.shieldBase.z+(meta.shieldTop.z-meta.shieldBase.z)*((y-meta.shieldBase.y)/Math.max(0.1,meta.shieldTop.y-meta.shieldBase.y));
      const fBot=pzAt(winY0)+0.14, fTop=pzAt(winY1)+0.14;
      const fRearTop=fTop+Math.max(0.34,L*0.07), fRearBot=Math.min(fRearTop,fBot+0.85);
      winList.push([[fBot,winY0],[fTop,winY1],[fRearTop,winY1],[fRearBot,winY0]]);
      const bandStart=fRearTop+0.14, bandEnd=L*(spec.id==='hiace'?0.45:0.40), rem=Math.max(1,winCount-1), slot=(bandEnd-bandStart)/rem;
      for(let i=0;i<rem;i++){ const cz=bandStart+slot*(i+0.5), hw2=slot*(modernGlass?0.485:0.41);
        winList.push([[cz-hw2,winY0],[cz-hw2,winY1],[cz+hw2,winY1],[cz+hw2,winY0]]); } }
    for(const s of [-1,1]){
      if(spec.retro!=='siyaya'){ const stripeMat=new THREE.MeshStandardMaterial({color:stripeCol,roughness:spec.retro==='supert'?0.3:0.4,metalness:spec.retro==='supert'?0.5:0.25,envMap,envMapIntensity:envMap?0.8:0});
        // follow the body: one slim segment per side-window bay, so the line breaks at the pillars like real livery
        const segs=Math.max(3,winList.length||4), span=L*0.90/segs;
        for(let si=0;si<segs;si++){ const seg=new THREE.Mesh(new RoundedBoxGeometry(0.05,stripeH,span*0.92,2,0.02),stripeMat);
          seg.position.set(s*(W/2+0.008),1.02,-L*0.44+span*(si+0.5)); g.add(seg); } }
      for(const pts of winList){
        const cen=pts.reduce((a,p)=>[a[0]+p[0]/pts.length,a[1]+p[1]/pts.length],[0,0]);
        const sealPts=pts.map(p=>[cen[0]+(p[0]-cen[0])*1.07+(p[0]>=cen[0]?0.02:-0.02),cen[1]+(p[1]-cen[1])*1.07+(p[1]>=cen[1]?0.02:-0.02)]);
        const seal=new THREE.Mesh(sideWinGeo(sealPts),dark); seal.position.x=s*(W/2+0.028); seal.userData.interiorHide=true; g.add(seal);
        const win=new THREE.Mesh(sideWinGeo(pts),glass); win.position.x=s*(W/2+0.045); g.add(win); }
      { const wr=(spec.kind==='bus'||L>6.3)?0.55:0.39;
        for(const az of [-L*0.32,L*0.32]){ const arch=new THREE.Mesh(new THREE.TorusGeometry(wr+0.07,0.055,6,14,Math.PI),dark); arch.position.set(s*(W/2+0.01),wr,az); arch.rotation.y=Math.PI/2; g.add(arch); } }
      { const hd=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.05,0.26),dark); hd.position.set(s*(W/2+0.06),1.3,-L*0.3); g.add(hd); // front door handle
        const rub=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.09,L*0.8),dark); rub.position.set(s*(W/2+0.03),0.9,0); g.add(rub); } // rubbing strip
    }
    // sliding-door outline (kerb side)
    { const dx=-(W/2+0.055), dz=-L*0.02, dw=L*0.2, dh=1.5, dy=1.32; // left side: the sliding door
      const mk=(w2,h2,x,y,z)=>{ const b=new THREE.Mesh(new THREE.BoxGeometry(0.05,h2,w2),dark); b.position.set(x,y,z); g.add(b); };
      mk(dw,0.07,dx,dy+dh/2,dz); mk(dw,0.07,dx,dy-dh/2,dz); mk(0.07,dh,dx,dy,dz-dw/2); mk(0.07,dh,dx,dy,dz+dw/2); }
    // wipers + grille + rear glass
    if(meta?.shieldBase&&meta?.shieldTop){ const sdz=meta.shieldTop.z-meta.shieldBase.z, sdy=meta.shieldTop.y-meta.shieldBase.y, sl=Math.hypot(sdz,sdy)||1;
      const slope=Math.atan2(sdz,sdy), wnz=-sdy/sl, wny=sdz/sl, f=0.2;
      for(const s of [-1,1]){ const wiper=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.42,0.018),dark);
        wiper.position.set(s*W*0.22, meta.shieldBase.y+sdy*f+wny*0.13, meta.shieldBase.z+sdz*f+wnz*0.13);
        wiper.rotation.x=slope; wiper.rotateZ(s*0.38);
        wiper.userData={slope,baseZ:s*0.38,side:s}; wipers.push(wiper); g.add(wiper); } }
    const grilleTex=decalTex(THREE,'grille-'+(spec.face||spec.retro||typeId),512,192,(ctx,w,h)=>{
      ctx.fillStyle='#111827'; ctx.fillRect(0,0,w,h);
      if(spec.face==='modern'){ // Quantum face: wide black grille, two chrome slats, big badge
        ctx.fillStyle='#e5e7eb'; ctx.fillRect(30,54,w-60,14); ctx.fillRect(30,110,w-60,14);
        ctx.fillStyle='#facc15'; ctx.beginPath(); ctx.arc(w/2,h/2,34,0,7); ctx.fill();
        ctx.fillStyle='#1f2937'; ctx.beginPath(); ctx.arc(w/2,h/2,22,0,7); ctx.fill();
      } else {
        ctx.fillStyle='#d1d5db'; for(let i=0;i<4;i++) ctx.fillRect(24,26+i*38,w-48,12);
        ctx.fillStyle='#facc15'; ctx.beginPath(); ctx.arc(w/2,h/2,26,0,7); ctx.fill();
      } });
    const modernGrille=spec.face==='modern';
    const grille=new THREE.Mesh(new THREE.PlaneGeometry(modernGrille?W*0.76:W*0.58,modernGrille?0.52:0.38),new THREE.MeshBasicMaterial({map:grilleTex})); grille.position.set(0,modernGrille?0.88:0.8,-L/2-0.06); grille.rotation.y=Math.PI; g.add(grille);
    const rearGlass=new THREE.Mesh(new THREE.BoxGeometry(W*0.62,0.62,0.05),glass); rearGlass.position.set(0,1.62,L/2+0.03); g.add(rearGlass);
    { const seamMat=dark;
      for(const sx of [-0.3,0.3]){ const vs=new THREE.Mesh(new THREE.BoxGeometry(0.035,1.35,0.03),seamMat); vs.position.set(sx*W,1.25,L/2+0.045); g.add(vs); }
      const rh=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.05,0.04),seamMat); rh.position.set(0.18,1.25,L/2+0.05); g.add(rh); }
    // destination board
    const destText=opts.routeText||spec.destLabel||DESTS[seed%DESTS.length];
    const destTex=decalTex(THREE,'dest-'+destText,512,96,(ctx,w,h)=>{ ctx.fillStyle='#0a0a0a'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#ffb000'; ctx.font='900 50px monospace'; ctx.textAlign='center'; ctx.fillText(destText,w/2,66); });
    const dest=new THREE.Mesh(new THREE.PlaneGeometry(W*0.62,0.36),new THREE.MeshBasicMaterial({map:destTex}));
    if(meta?.shieldTop){ // mounted ON the windshield slope (was floating ~2u ahead of the glass like a flag)
      const sdz2=meta.shieldTop.z-meta.shieldBase.z, sdy2=meta.shieldTop.y-meta.shieldBase.y, sl2=Math.hypot(sdz2,sdy2)||1;
      const onz=-sdy2/sl2, ony=sdz2/sl2;
      dest.position.set(0,meta.shieldTop.y-0.16+ony*0.14,meta.shieldTop.z-0.06+onz*0.14);
      dest.lookAt(0,dest.position.y+ony,dest.position.z+onz); }
    else { dest.position.set(0,Math.min(H-0.32,1.95),-L/2-0.1); dest.rotation.y=Math.PI; }
    g.add(dest);
    const sideLabel=opts.association||spec.sideLabel||'MAGEZA TAXI';
    const sideTex=decalTex(THREE,'side-'+typeId+'-'+sideLabel,1024,128,(ctx,w,h)=>{ ctx.clearRect(0,0,w,h); ctx.fillStyle='#111827'; ctx.font='900 56px Arial'; ctx.textAlign='center'; ctx.fillText(sideLabel,w/2,58); ctx.fillStyle='#b45309'; ctx.font='700 38px Arial'; ctx.fillText('GP • RANK ROUTES DAILY',w/2,108); });
    for(const sd of [-1,1]){ const sp=new THREE.Mesh(new THREE.PlaneGeometry(L*0.7,0.48),new THREE.MeshBasicMaterial({map:sideTex,transparent:true})); sp.position.set(sd*(W/2+0.06),0.74,0.4); sp.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(sp); }
    // --- SA taxi identity: the details you actually recognise on the street ---
    { // two-tone lower band in the same livery colour as the waist stripe
      const bandMat=new THREE.MeshStandardMaterial({color:stripeCol,roughness:0.5,metalness:0.2,envMap,envMapIntensity:envMap?0.6:0});
      const amberMat=new THREE.MeshBasicMaterial({color:0xffaa22});
      for(const sd of [-1,1]){ const band=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.13,L*0.9),bandMat); band.position.set(sd*(W/2+0.01),0.62,0); g.add(band);
        // side repeater indicator on the front fender
        const rep2=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.08,0.14),amberMat); rep2.position.set(sd*(W/2+0.02),0.98,-L*0.40); g.add(rep2); }
      // five amber roof marker lights over the windscreen (very common on SA taxis)
      for(let i=-2;i<=2;i++){ const mk=new THREE.Mesh(new THREE.SphereGeometry(0.05,6,5),amberMat); mk.position.set(i*0.22,H+0.02,(meta?.roofFrontZ??-L*0.3)+0.35); g.add(mk); }
      // roof rack on some taxis
      if(seed%3===0){ const rackMat=new THREE.MeshStandardMaterial({color:0x3a3f45,roughness:0.5,metalness:0.6});
        for(const sd of [-1,1]){ const rail=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.07,L*0.5),rackMat); rail.position.set(sd*W*0.32,H+0.12,0.2); g.add(rail); }
        for(const dz of [-L*0.15,L*0.15]){ const bar=new THREE.Mesh(new THREE.BoxGeometry(W*0.6,0.05,0.06),rackMat); bar.position.set(0,H+0.16,dz); g.add(bar); } }
      // rear decal: the classic full-house / blessing / association combo
      const rearTex=decalTex(THREE,'taxi-rear-'+sideLabel,1024,192,(ctx,w,h)=>{ ctx.clearRect(0,0,w,h);
        ctx.fillStyle='#facc15'; ctx.font='900 64px Arial'; ctx.textAlign='center'; ctx.fillText('FULL HOUSE',w/2,64);
        ctx.fillStyle='#ffffff'; ctx.font='700 40px Arial'; ctx.fillText('In God we trust • '+sideLabel.slice(0,22),w/2,120);
        ctx.fillStyle='#f87171'; ctx.font='700 30px Arial'; ctx.fillText('GP • MAGEZA UNITED',w/2,164); });
      const rear=new THREE.Mesh(new THREE.PlaneGeometry(W*0.72,0.34),new THREE.MeshBasicMaterial({map:rearTex,transparent:true}));
      rear.position.set(0,1.02,L/2+0.07); g.add(rear);
      // seat count by the sliding door
      const seatTex=decalTex(THREE,'taxi-seats-'+spec.id,256,64,(ctx,w,h)=>{ ctx.clearRect(0,0,w,h); ctx.fillStyle='#111827'; ctx.font='900 40px Arial'; ctx.textAlign='center'; ctx.fillText((spec.seats||16)+' SEATER',w/2,44); });
      const seatP=new THREE.Mesh(new THREE.PlaneGeometry(1.6,0.4),new THREE.MeshBasicMaterial({map:seatTex,transparent:true}));
      seatP.position.set(-(W/2+0.07),1.01,-L*0.10); seatP.rotation.y=-Math.PI/2; g.add(seatP);
    }
    // --- wear & tear (seeded: the same taxi always looks the same) ---
    { const wr=seed%100;
      // lower-body grime along both sides and the tail
      const grimeMat=new THREE.MeshBasicMaterial({color:0x2b2620,transparent:true,opacity:0.16,depthWrite:false});
      for(const sd of [-1,1]){ const gr=new THREE.Mesh(new THREE.PlaneGeometry(L*0.85,0.34),grimeMat); gr.position.set(sd*(W/2+0.07),0.42,0.1); gr.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(gr); }
      const grR=new THREE.Mesh(new THREE.PlaneGeometry(W*0.8,0.3),grimeMat); grR.position.set(0,0.42,L/2+0.075); g.add(grR);
      // mismatched replacement panel (25% chance per the spec)
      if(wr%4===0){ const panel=new THREE.Mesh(new THREE.PlaneGeometry(L*0.22,0.9),new THREE.MeshStandardMaterial({color:0xdedbd4,roughness:0.55,metalness:0.1}));
        panel.position.set(-(W/2+0.066),1.0,-L*0.12); panel.rotation.y=-Math.PI/2; g.add(panel); }
      // scraped sliding door
      const scrMat=new THREE.MeshBasicMaterial({color:0xb9bec4,transparent:true,opacity:0.25,depthWrite:false});
      for(let i=0;i<3;i++){ const scr=new THREE.Mesh(new THREE.PlaneGeometry(0.9-i*0.2,0.03),scrMat);
        scr.position.set(-(W/2+0.069),0.85+i*0.12,-L*0.05); scr.rotation.y=-Math.PI/2; g.add(scr); }
    }
    if(spec.kind==='bus'){
      const adTex=decalTex(THREE,'bus-ad2',1024,256,(ctx,w,h)=>{ ctx.fillStyle='#dcfce7'; ctx.fillRect(0,0,w,h); ctx.strokeStyle='#16a34a'; ctx.lineWidth=14; ctx.strokeRect(14,14,w-28,h-28); ctx.fillStyle='#111827'; ctx.font='900 92px Arial'; ctx.textAlign='center'; ctx.fillText('UBUNTU BANK',w/2,128); ctx.font='700 48px Arial'; ctx.fillStyle='#374151'; ctx.fillText('Everyday banking for SA',w/2,202); });
      for(const sd of [-1,1]){ const ad=new THREE.Mesh(new THREE.PlaneGeometry(L*0.5,0.95),new THREE.MeshBasicMaterial({map:adTex})); ad.position.set(sd*(W/2+0.05),1.05,L*0.1); ad.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(ad); }
    }
  }

  // --- Car/bakkie dressing: door seams, handles, grille, spoiler/fin ---
  if(spec.kind==='car'||spec.kind==='police'||spec.kind==='bakkie'){
    const belt=meta?.beltY||1.0;
    for(const s of [-1,1]){
      for(const dz of [-0.15,0.72]){ const seam=new THREE.Mesh(new THREE.BoxGeometry(0.03,belt-0.45,0.035),dark); seam.position.set(s*(W/2+0.045),(belt+0.45)/2,dz); g.add(seam); }
      for(const dz of [0.05,0.92]){ const hd=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.05,0.22),chrome); hd.position.set(s*(W/2+0.05),belt-0.14,dz); g.add(hd); }
    }
    const grilleTex=decalTex(THREE,'grille-car',512,160,(ctx,w,h)=>{ ctx.fillStyle='#111827'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#c8cfd6'; for(let i=0;i<3;i++) ctx.fillRect(20,22+i*42,w-40,13); ctx.beginPath(); ctx.arc(w/2,h/2,20,0,7); ctx.fillStyle='#9aa3ad'; ctx.fill(); });
    const grille=new THREE.Mesh(new THREE.PlaneGeometry(W*0.52,0.24),new THREE.MeshBasicMaterial({map:grilleTex})); grille.position.set(0,0.66,-L/2-0.05); grille.rotation.y=Math.PI; g.add(grille);
    if(meta?.shieldBase){ for(const s of [-1,1]){ const wp=new THREE.Mesh(new THREE.BoxGeometry(0.52,0.025,0.035),dark); wp.position.set(s*W*0.22,belt+0.07,meta.shieldBase.z-0.07); wp.rotation.x=-0.48; wp.rotation.z=s*0.22; g.add(wp); } }
    if(spec.bodyStyle==='hatch'){ const sp=new THREE.Mesh(new RoundedBoxGeometry(W*0.8,0.07,0.42,2,0.03),paint); sp.position.set(0,H-0.06,L/2-0.42); sp.rotation.x=0.28; g.add(sp); }
    const fin=new THREE.Mesh(new THREE.ConeGeometry(0.09,0.28,4),paint); fin.scale.z=2.2; fin.position.set(0,H+0.08,(meta?.roofRearZ||0)-0.35); fin.rotation.y=Math.PI/2; g.add(fin);
    if(spec.kind==='bakkie'){ for(const s of [-1,1]){ const rail=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.09,L*0.3),dark); rail.position.set(s*W*0.3,H+0.08,-L*0.3); g.add(rail); } }
  }

  // --- Mirrors on stalks ---
  function addMirror(s,y,z){
    const stalk=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.34,6),dark); stalk.rotation.z=Math.PI/2; stalk.position.set(s*(W/2+0.14),y,z); g.add(stalk);
    const mir=new THREE.Mesh(new RoundedBoxGeometry(0.07,0.27,0.4,2,0.03),dark); mir.position.set(s*(W/2+0.33),y,z); g.add(mir);
    const gls=new THREE.Mesh(new THREE.PlaneGeometry(0.3,0.2),glass); gls.position.set(s*(W/2+0.37),y,z); gls.rotation.y=s>0?Math.PI/2:-Math.PI/2; g.add(gls);
  }
  const mirrorZ=(meta?.shieldBase?.z||-L*0.3)+0.25;
  addMirror(-1,Math.min(H-0.25,(meta?.beltY||1)+0.28),mirrorZ); addMirror(1,Math.min(H-0.25,(meta?.beltY||1)+0.28),mirrorZ);

  // --- Bumpers / valances ---
  const bumperMat=spec.retro==='supert'||spec.retro==='zola'?chrome:spec.id==='hiace'?paint:dark; // HiAce: body-coloured bumper over the black lower lip
  const bumperH=spec.retro?0.44:0.3;
  for(const s of [-1,1]){ const bump=new THREE.Mesh(new RoundedBoxGeometry(W*0.94,bumperH,0.22,2,0.07),bumperMat);
    if(s>0&&seed%3!==0){ bump.position.set(0.06,0.49,s*(L/2-0.02)); bump.rotation.z=0.02; bump.scale.x=0.985; } // dented rear bumper
    else bump.position.set(0,0.52,s*(L/2-0.02));
    g.add(bump); }
  if(spec.kind==='police'){
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(W+0.06,0.32,L*0.9),new THREE.MeshStandardMaterial({color:0x2563eb,roughness:0.4})); stripe.position.y=0.95; g.add(stripe);
    const polTex=decalTex(THREE,'police-side',1024,128,(ctx,w,h)=>{ ctx.clearRect(0,0,w,h); ctx.fillStyle='#1d4ed8'; ctx.font='900 72px Arial'; ctx.textAlign='center'; ctx.fillText('METRO POLICE',w/2,60); ctx.fillStyle='#111827'; ctx.font='700 36px Arial'; ctx.fillText('JMPD • GAUTENG',w/2,110); });
    for(const sd of [-1,1]){ const sp=new THREE.Mesh(new THREE.PlaneGeometry(L*0.66,0.46),new THREE.MeshBasicMaterial({map:polTex,transparent:true})); sp.position.set(sd*(W/2+0.05),1.22,0); sp.rotation.y=sd>0?Math.PI/2:-Math.PI/2; g.add(sp); }
    const lightbarB=new THREE.Mesh(new RoundedBoxGeometry(W*0.42,0.26,0.46,2,0.06),new THREE.MeshStandardMaterial({color:0x2563eb,emissive:0x0000ff,emissiveIntensity:1.4})); lightbarB.position.set(-W*0.21,H+0.18,0); g.add(lightbarB);
    const lightbarR=new THREE.Mesh(new RoundedBoxGeometry(W*0.42,0.26,0.46,2,0.06),new THREE.MeshStandardMaterial({color:0xef4444,emissive:0xff0000,emissiveIntensity:1.4})); lightbarR.position.set(W*0.21,H+0.18,0); g.add(lightbarR);
    policeLights=[lightbarB,lightbarR];
  }

  // --- Number plates + exhaust ---
  { const plate=PLATES[seed%PLATES.length];
    const plateTex=decalTex(THREE,'plate-'+plate,512,160,(ctx,w,h)=>{ ctx.fillStyle='#f8fafc'; ctx.fillRect(0,0,w,h); ctx.strokeStyle='#1e3a8a'; ctx.lineWidth=10; ctx.strokeRect(8,8,w-16,h-16); ctx.fillStyle='#1e3a8a'; ctx.fillRect(18,18,74,h-36); ctx.fillStyle='#fff'; ctx.font='900 40px Arial'; ctx.textAlign='center'; ctx.fillText('GP',55,h-52); ctx.fillStyle='#111827'; ctx.font='900 72px Arial'; ctx.fillText(plate,w/2+30,h-48); });
    const mkPlate=(z,ry)=>{ const pl=new THREE.Mesh(new THREE.PlaneGeometry(1.0,0.3),new THREE.MeshBasicMaterial({map:plateTex})); pl.position.set(0,0.6,z); pl.rotation.y=ry; g.add(pl); };
    mkPlate(-L/2-0.16,Math.PI); mkPlate(L/2+0.16,0);
    const exh=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.085,0.34,10),chrome); exh.rotation.x=Math.PI/2; exh.position.set(W*0.3,0.3,L/2+0.08); g.add(exh); }

  // --- Wheels: torus tyres with tread, spoke rims, dark wells ---
  const bigWheel=spec.kind==='bus'||spec.kind==='truck'||L>6.3;
  const outerR=bigWheel?0.55:0.39, tube=bigWheel?0.17:0.125, rimR=outerR*(bigWheel?0.52:0.5); // 15-16in commercial rims with tall tyres, never low-profile
  const treadTex=decalTex(THREE,'tread',256,64,(ctx,w,h)=>{ ctx.fillStyle='#151515'; ctx.fillRect(0,0,w,h); ctx.fillStyle='#262626'; for(let i=0;i<8;i++){ ctx.save(); ctx.translate(i*32+16,h/2); ctx.rotate(0.5); ctx.fillRect(-7,-h/2,14,h); ctx.restore(); } });
  treadTex.wrapS=THREE.RepeatWrapping; treadTex.repeat.set(3,1);
  const spokeKey=opts.rimStyle==='chrome'?'chrome':opts.rimStyle==='steel'?'steel':opts.rimStyle==='modern'?'modern':spec.retro==='supert'?'chrome':spec.retro?'steel':spec.id==='hiace'?'steel':'modern'; // HiAce: plain steel wheels with a small cap
  const spokeTex=decalTex(THREE,'rim-'+spokeKey,256,256,(ctx,w,h)=>{ ctx.fillStyle=spokeKey==='chrome'?'#d5dbe2':'#2b2f36'; ctx.beginPath(); ctx.arc(128,128,126,0,7); ctx.fill();
    ctx.fillStyle=spokeKey==='steel'?'#8a929c':'#c8cfd6'; for(let i=0;i<5;i++){ ctx.save(); ctx.translate(128,128); ctx.rotate(i/5*Math.PI*2); ctx.fillRect(-13,-118,26,86); ctx.restore(); }
    ctx.beginPath(); ctx.arc(128,128,34,0,7); ctx.fillStyle='#9aa3ad'; ctx.fill(); ctx.beginPath(); ctx.arc(128,128,15,0,7); ctx.fillStyle='#3a4048'; ctx.fill(); });
  const tyreGeo=new THREE.TorusGeometry(outerR-tube,tube,10,22); tyreGeo.rotateY(Math.PI/2);
  const rimGeo=new THREE.CylinderGeometry(rimR,rimR,0.3,18); rimGeo.rotateZ(Math.PI/2);
  const tyreMat=new THREE.MeshStandardMaterial({map:treadTex,bumpMap:treadTex,bumpScale:0.45,color:0xffffff,roughness:0.94,metalness:0});
  const discMat=new THREE.MeshStandardMaterial({color:0x5b6167,roughness:0.45,metalness:0.75,envMap,envMapIntensity:envMap?0.7:0});
  const rimSide=new THREE.MeshStandardMaterial({color:0x22262c,roughness:0.5,metalness:0.5});
  const rimCap=new THREE.MeshStandardMaterial({map:spokeTex,roughness:0.35,metalness:0.55,envMap,envMapIntensity:envMap?0.9:0});
  const wheels=[];
  const wellGeo=new THREE.CircleGeometry(outerR+0.09,18);
  for(const [x,z] of [[-1,-L*0.32],[1,-L*0.32],[-1,L*0.32],[1,L*0.32]]){
    const well=new THREE.Mesh(wellGeo,new THREE.MeshBasicMaterial({color:0x07080a,side:THREE.DoubleSide}));
    well.position.set(x*(W/2-0.05),outerR,z); well.rotation.y=x>0?Math.PI/2:-Math.PI/2; g.add(well);
    const pivot=new THREE.Group(); pivot.position.set(x*(W/2+0.01),outerR,z);
    const spinner=new THREE.Group(); pivot.add(spinner);
    const tyre=new THREE.Mesh(tyreGeo,tyreMat); tyre.castShadow=true; spinner.add(tyre);
    const rim=new THREE.Mesh(rimGeo,[rimSide,rimCap,rimCap]); spinner.add(rim);
    const discGeo=new THREE.CylinderGeometry(rimR*0.55,rimR*0.55,0.05,14); discGeo.rotateZ(Math.PI/2);
    const disc=new THREE.Mesh(discGeo,discMat); disc.position.x=-x*0.1; spinner.add(disc);
    g.add(pivot); wheels.push({pivot,mesh:spinner,front:z<0,x});
    // body-coloured wheel-arch flare (minibus/bus get their own dark trim above)
    if(spec.kind!=='minibus'&&spec.kind!=='bus'){ const arch=new THREE.Mesh(new THREE.TorusGeometry(outerR+0.06,0.045,6,14,Math.PI),paint);
      arch.position.set(x*(W/2+0.005),outerR,z); arch.rotation.y=Math.PI/2; g.add(arch); }
  }

  // --- Lamp clusters ---
  const lensMat=c=>new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:0.15,roughness:0.25,metalness:0.3,envMap,envMapIntensity:envMap?0.7:0});
  // front housings
  { const housing=new THREE.Mesh(new RoundedBoxGeometry(W*0.86,0.26,0.1,2,0.05),dark); housing.position.set(0,0.92,-L/2-0.03); housing.rotation.x=spec.kind==='minibus'||spec.kind==='bus'?-0.12:0; g.add(housing);
    const housingR=housing.clone(); housingR.position.z=L/2+0.03; g.add(housingR); }
  const mkLamp=(color,x,y,z,w=0.4,h=0.18,front=true)=>{
    let m;
    if(spec.retro&&front&&color===0xfff7cc){ const geo=new THREE.CylinderGeometry(0.16,0.16,0.1,14); geo.rotateX(Math.PI/2); m=new THREE.Mesh(geo,lensMat(color));
      const ring=new THREE.Mesh(new THREE.TorusGeometry(0.185,0.032,8,18),chrome); ring.position.set(x,y,z+(front?-0.03:0.03)); g.add(ring); }
    else m=new THREE.Mesh(new RoundedBoxGeometry(w,h,0.09,2,0.04),lensMat(color));
    m.position.set(x,y,z); g.add(m); return m; };
  const lampY=spec.kind==='minibus'||spec.kind==='bus'?0.95:0.82;
  const bigHead=spec.kind==='minibus'&&spec.face==='modern';
  const headL=mkLamp(0xfff7cc,-W*(bigHead?0.33:0.3),lampY,-L/2-0.09,bigHead?0.5:0.4,bigHead?0.24:0.18), headR=mkLamp(0xfff7cc,W*(bigHead?0.33:0.3),lampY,-L/2-0.09,bigHead?0.5:0.4,bigHead?0.24:0.18);
  const brakeL=mkLamp(0xff2222,-W*0.32,lampY,L/2+0.09,0.42,0.22,false), brakeR=mkLamp(0xff2222,W*0.32,lampY,L/2+0.09,0.42,0.22,false);
  const indFL=mkLamp(0xff9900,-W*0.43,lampY,-L/2-0.09,0.2,0.15), indFR=mkLamp(0xff9900,W*0.43,lampY,-L/2-0.09,0.2,0.15);
  const indRL=mkLamp(0xff9900,-W*0.43,lampY,L/2+0.09,0.2,0.15,false), indRR=mkLamp(0xff9900,W*0.43,lampY,L/2+0.09,0.2,0.15,false);
  if(!spec.retro){ const drl=new THREE.Mesh(new THREE.BoxGeometry(W*0.8,0.045,0.03),new THREE.MeshStandardMaterial({color:0xeaf2ff,emissive:0xcfe4ff,emissiveIntensity:0.65,roughness:0.3})); drl.position.set(0,lampY+0.19,-L/2-0.07); g.add(drl); }
  // Mudflaps behind rear wheels + whip antenna (bakkie/minibus) + fuel flap
  for(const s of [-1,1]){ const flap=new THREE.Mesh(new THREE.BoxGeometry(0.36,0.42,0.05),dark); flap.position.set(s*W*0.36,0.34,L*0.32+outerR+0.08); g.add(flap); }
  if(spec.kind==='bakkie'||spec.kind==='minibus'){ const ant=new THREE.Mesh(new THREE.CylinderGeometry(0.015,0.03,0.55,6),dark); ant.position.set(W*0.32,H+0.22,L*0.3); ant.rotation.z=-0.12; g.add(ant); }
  { const cap=new THREE.Mesh(new THREE.CylinderGeometry(0.11,0.11,0.04,12),chrome); cap.rotation.z=Math.PI/2; cap.position.set(W/2+0.03,(meta?.beltY||1)-0.12,L*0.26); g.add(cap); }
  // lower skirt / claddingline
  const skirt=new THREE.Mesh(new RoundedBoxGeometry(W+0.03,0.3,L*0.94,2,0.08),dark); skirt.position.y=0.42; g.add(skirt);
  // interior: dash + RHD steering wheel (South Africa)
  const dashZ=(meta?.shieldBase?.z??-L*0.3)+0.42;
  const trimMat=new THREE.MeshStandardMaterial({color:opts.trimColor??0x14181d,roughness:0.65,metalness:0.2});
  const dash=new THREE.Mesh(new RoundedBoxGeometry(W*0.82,0.32,0.55,2,0.1),trimMat); dash.position.set(0,(meta?.beltY||1)+0.08,dashZ); g.add(dash);
  const wheelT=new THREE.Mesh(new THREE.TorusGeometry(0.3,0.04,6,16),trimMat); wheelT.position.set(W*0.23,(meta?.beltY||1)+0.22,dashZ+0.28); wheelT.rotation.x=0.55; g.add(wheelT);
  g.userData={spec,wheels,wipers,headLamps:[headL,headR],brakeLamps:[brakeL,brakeR],indicators:{FL:indFL,FR:indFR,RL:indRL,RR:indRR},dash,steeringWheel:wheelT,body:bodyMesh,policeLights};
  g.traverse(o=>{ if(o.isMesh){ o.geometry.computeBoundingSphere(); o.castShadow=(o.geometry.boundingSphere?.radius||0)>0.22; } });
  if(opts.plain){
    const keep=new Set([...wheels.map(w=>w.mesh),dash,wheelT,bodyMesh,...wipers,headL,headR,brakeL,brakeR,
      ...(policeLights||[]),indFL,indFR,indRL,indRR]);
    mergeStaticMeshes(THREE,g,keep);
  }
  return g;
}
// --- Trains: Gautrain EMU / PRASA Metrorail EMU / Shosholoza Meyl loco + coaches ---
export function buildTrainMesh(THREE,type,carCount=4){
  const root=new THREE.Group(); const cars=[];
  const liv={ gautrain:{body:0xd3d8de,stripe:0x1d4ed8,rough:0.32,metal:0.35},
              metro:{body:0xb9bfc6,stripe:0x2563eb,rough:0.5,metal:0.35},
              shosholoza:{body:0xe6dcc4,stripe:0x14532d,rough:0.55,metal:0.15} }[type]||{body:0xd3d8de,stripe:0x2563eb,rough:0.4,metal:0.3};
  const darkMat=new THREE.MeshStandardMaterial({color:0x1c2126,roughness:0.6,metalness:0.4});
  const glassMat=new THREE.MeshPhysicalMaterial({color:0x0a141f,roughness:0.32,metalness:0,transparent:true,opacity:0.95,clearcoat:0.5,clearcoatRoughness:0.3,envMapIntensity:0.35,side:THREE.DoubleSide});
  function profileGeo(kind){
    const sh=new THREE.Shape();
    if(kind==='loco'){ // long hood, raised cab, rear hood (diesel-electric)
      sh.moveTo(-8.6,0.55); sh.lineTo(-8.8,1.9); sh.quadraticCurveTo(-8.7,2.25,-7.6,2.3); sh.lineTo(-3.4,2.35);
      sh.lineTo(-2.6,3.32); sh.quadraticCurveTo(-2.4,3.48,-1.8,3.48); sh.lineTo(1.8,3.48); sh.quadraticCurveTo(2.3,3.46,2.5,3.05);
      sh.lineTo(3.0,2.72); sh.lineTo(8.8,2.72); sh.quadraticCurveTo(9.4,2.68,9.4,1.9); sh.lineTo(9.4,0.7); sh.lineTo(-8.2,0.5); sh.closePath();
    } else if(kind==='nose'){ // EMU power car with sloped cab nose
      sh.moveTo(-9.5,0.55); sh.lineTo(-9.75,1.15); sh.quadraticCurveTo(-9.7,2.1,-8.4,2.65); sh.quadraticCurveTo(-7.6,2.95,-6.8,3.02);
      sh.lineTo(9.3,3.02); sh.quadraticCurveTo(9.65,3.0,9.65,2.2); sh.lineTo(9.65,0.7); sh.lineTo(-9.2,0.5); sh.closePath();
    } else { // coach / trailer car
      sh.moveTo(-9.5,0.55); sh.lineTo(-9.65,2.88); sh.quadraticCurveTo(-9.65,3.08,-9.3,3.1); sh.lineTo(9.3,3.1);
      sh.quadraticCurveTo(9.65,3.08,9.65,2.8); sh.lineTo(9.55,0.65); sh.lineTo(-9.2,0.5); sh.closePath();
    }
    const geo=new THREE.ExtrudeGeometry(sh,{depth:2.66,bevelEnabled:true,bevelThickness:0.07,bevelSize:0.07,bevelSegments:2,steps:1});
    geo.rotateY(-Math.PI/2); geo.computeBoundingBox(); const c=new THREE.Vector3(); geo.boundingBox.getCenter(c); geo.translate(-c.x,0,0);
    return geo;
  }
  const geos={nose:profileGeo('nose'),coach:profileGeo('coach'),loco:profileGeo('loco')};
  function makeCar(idx,total){
    const car=new THREE.Group();
    const isFront=idx===0, isRear=idx===total-1;
    const loco=type==='shosholoza'&&isFront;
    const bodyMat=new THREE.MeshStandardMaterial({color:liv.body,roughness:liv.rough,metalness:liv.metal,envMapIntensity:0.8});
    const emuRear=(type!=='shosholoza'&&isRear);
    const body=new THREE.Mesh(loco?geos.loco:((isFront||emuRear)?geos.nose:geos.coach),bodyMat);
    body.position.y=0.55; if(emuRear) body.rotation.y=Math.PI; // rear power car's nose faces outward (trailing end when outbound, leading cab when inbound)
    body.castShadow=true; car.add(body);
    const stripeMat=new THREE.MeshStandardMaterial({color:liv.stripe,roughness:0.42,metalness:0.2});
    for(const s of [-1,1]){
      const stripe=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.34,18.4),stripeMat); stripe.position.set(s*1.45,2.0,0); car.add(stripe);
      if(type==='shosholoza'&&!loco){ const st2=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.14,18.4),new THREE.MeshStandardMaterial({color:0xd97706,roughness:0.5})); st2.position.set(s*1.45,1.72,0); car.add(st2); }
      if(loco){ // diesel loco: cab side windows only (a full window band would float above the long hood)
        const cabW=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.72,1.7),glassMat); cabW.position.set(s*1.42,3.45,-0.4); car.add(cabW);
        const cabW2=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.66,1.2),glassMat); cabW2.position.set(s*1.42,3.45,1.35); car.add(cabW2);
      } else {
        const seal=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.95,16.8),darkMat); seal.position.set(s*1.42,2.9,0.3); car.add(seal);
        const win=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.82,16.2),glassMat); win.position.set(s*1.46,2.9,0.3); car.add(win);
        for(let wz=-7.6;wz<=7.61;wz+=3.05){ const pil=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.86,0.27),bodyMat); pil.position.set(s*1.5,2.9,wz+0.3); car.add(pil); } // body-coloured pillars proud of the glass: separate windows, no slab band
        for(const dz of [-6.2,6.2]){
          const seam=new THREE.Mesh(new THREE.BoxGeometry(0.04,2.1,0.07),darkMat); seam.position.set(s*1.45,2.4,dz); car.add(seam);
          const dw=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.8,0.9),glassMat); dw.position.set(s*1.46,2.9,dz); car.add(dw); } } }
    { if(!loco){ const roofPanel=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.1,17),new THREE.MeshStandardMaterial({color:0x8f979e,roughness:0.6,metalness:0.3})); roofPanel.position.set(0,3.72,0); car.add(roofPanel); }
      const skirtU=new THREE.Mesh(new THREE.BoxGeometry(2.5,0.55,18.4),darkMat); skirtU.position.set(0,1.3,0); car.add(skirtU);
      if(!isFront){ const bellows=new THREE.Mesh(new THREE.BoxGeometry(1.95,1.75,0.7),darkMat); bellows.position.set(0,2.35,-9.7); car.add(bellows); } }
    if(!loco){ const acBox=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.22,3.4),new THREE.MeshStandardMaterial({color:0x9aa1a8,roughness:0.55,metalness:0.35})); acBox.position.set(0,3.83,idx%2?2.5:-2.5); car.add(acBox); } // roof HVAC pod (light grey, not a black slab)
    if(type!=='shosholoza'&&idx%2===0){ // diamond pantograph folding along the track, strip touching the contact wire (group y+0.38 + strip 4.78 ≈ wire 5.15)
      for(const sx of [-0.45,0.45]) for(const sz2 of [-1,1]){ const arm=new THREE.Mesh(new THREE.BoxGeometry(0.06,1.35,0.06),darkMat); arm.position.set(sx,4.22,3.5+sz2*0.27); arm.rotation.x=sz2*0.42; car.add(arm); }
      const elbow=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.08,0.1),darkMat); elbow.position.set(0,4.3,3.5); car.add(elbow);
      const strip=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.06,0.26),darkMat); strip.position.set(0,4.78,3.5); car.add(strip); }
    if(loco){ for(const dz of [-5.5,-4.2]){ const stack=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.18,0.5,8),darkMat); stack.position.set(0,3.0,dz); car.add(stack); }
      const tank=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.8,5),darkMat); tank.position.set(0,0.55,0.5); car.add(tank); }
    for(const bz of [-6.3,6.3]){ // bogies: bolster + sideframes + visible wheels seated on the rail head
      const bogie=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.34,3.0),darkMat); bogie.position.set(0,1.22,bz); car.add(bogie);
      for(const s of [-1,1]){ const sf=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.3,2.7),darkMat); sf.position.set(s*0.82,1.2,bz); car.add(sf); }
      const wheelGeo=new THREE.CylinderGeometry(0.38,0.38,0.14,14); wheelGeo.rotateZ(Math.PI/2);
      const hubGeo=new THREE.CylinderGeometry(0.13,0.13,0.2,8); hubGeo.rotateZ(Math.PI/2);
      for(const wz of [-0.95,0.95]) for(const s of [-1,1]){
        const wh=new THREE.Mesh(wheelGeo,darkMat); wh.position.set(s*0.72,0.92,bz+wz); car.add(wh);
        const hb=new THREE.Mesh(hubGeo,stripeMat); hb.position.set(s*0.72,0.92,bz+wz); car.add(hb); } }
    if(isFront||emuRear){ // cab-end headlights (+ yellow warning panel on Metrorail): at each EMU nose
      const fz=isFront?-9.85:9.85;
      const shield=new THREE.Mesh(new THREE.BoxGeometry(1.95,0.68,0.07),glassMat); shield.position.set(0,3.02,fz>0?8.95:-8.95); shield.rotation.x=fz>0?0.5:-0.5; car.add(shield);
      if(type==='metro'){ const yp=new THREE.Mesh(new THREE.BoxGeometry(2.2,1.15,0.08),new THREE.MeshStandardMaterial({color:0xfacc15,roughness:0.5})); yp.position.set(0,2.15,fz+0.03); car.add(yp); }
      for(const s of [-1,1]){ const hl=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.1,10),new THREE.MeshStandardMaterial({color:0xfff6d8,emissive:0xfff2c0,emissiveIntensity:2.2})); hl.rotation.x=Math.PI/2; hl.position.set(s*0.85,1.95,fz); car.add(hl); } }
    if(isRear&&type==='shosholoza'){ for(const s of [-1,1]){ const tl=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.18,0.08),new THREE.MeshStandardMaterial({color:0xff2222,emissive:0xff0000,emissiveIntensity:1.6})); tl.position.set(s*0.85,2.0,9.78); car.add(tl); } }
    car.userData.len=19.4;
    return car;
  }
  for(let i=0;i<carCount;i++){ const car=makeCar(i,carCount); root.add(car); cars.push(car); }
  root.userData={cars,type};
  return {group:root,cars};
}
export function groundHeightAt(x,z){
  return Math.sin(x*0.006)*Math.cos(z*0.005)*2.2 + Math.sin((x+z)*0.003)*1.4;
}

// --- Full cabin interior for first-person driving (dashboard view) ---
// Built per player vehicle and attached in main. All parts are children of one group so it can be
// shown only in dashboard mode. Returns userData hooks for live gauges, GPS, mirror, indicators.
export function buildCabinInterior(THREE,spec){
  const g=new THREE.Group();
  const W=spec.wid,L=spec.len,H=spec.h;
  const F=-L/2;
  // windscreen base / top, matching the exterior glasshouse profile for this body style
  const frontZ=(spec.kind==='minibus'||spec.kind==='bus')?F+(spec.retro?L*0.09:(L>6.3?L*0.17:L*0.14))
    :(spec.kind==='car'||spec.kind==='police')?F+1.15
    :spec.kind==='bakkie'?F+1.2:F+0.95;
  const shieldTopZ=(spec.kind==='minibus'||spec.kind==='bus')?frontZ+(spec.retro?0.6:1.0)
    :(spec.kind==='car'||spec.kind==='police')?F+1.82
    :spec.kind==='bakkie'?F+1.85:F+1.5;
  const dashZ=frontZ+Math.max(0.30,L*0.06);              // anchor kept for the cabin camera code
  const headerZ=shieldTopZ+0.03;
  const eyeX=spec.eye?.x ?? W*0.22, eyeY=spec.eye?.y ?? Math.max(1.05,Math.min(1.55,H*0.58)), eyeZ=spec.eye?.z ?? shieldTopZ+Math.max(0.35,L*0.075); // per-vehicle seat/eye override, else derived posture
  const floorY=Math.max(0.40,H*0.19);
  const roofY=Math.min(H-0.12,eyeY+0.66);
  const beltY=Math.min(eyeY-0.20,Math.max(floorY+0.40,roofY-0.25)); // window sill
  const seatY=floorY+0.15;
  const dashTop=eyeY-0.22, dashFace=dashZ+0.14;
  const dashMat=new THREE.MeshStandardMaterial({color:0x24282e,roughness:0.74,metalness:0.06,emissive:0x030406});
  const padMat=new THREE.MeshStandardMaterial({color:0x2f343b,roughness:0.9,metalness:0.02,emissive:0x030405});
  const doorMat=new THREE.MeshStandardMaterial({color:0x3b4149,roughness:0.92,emissive:0x040507});
  const headMat=new THREE.MeshStandardMaterial({color:0xb7b5ae,roughness:0.97,emissive:0x060607});
  const floorMat=new THREE.MeshStandardMaterial({color:0x1b1e22,roughness:1});
  const darkMat=new THREE.MeshStandardMaterial({color:0x14171b,roughness:0.55,metalness:0.25,emissive:0x030405});
  const chromeMat=new THREE.MeshStandardMaterial({color:0xbfc7cf,roughness:0.25,metalness:0.85});
  const fabricMat=new THREE.MeshStandardMaterial({color:0x4a3f36,roughness:1,emissive:0x050404});
  const fabricMat2=new THREE.MeshStandardMaterial({color:0x3f4650,roughness:1,emissive:0x050404});
  const glassMat=new THREE.MeshStandardMaterial({color:0x0e1a24,roughness:0.08,metalness:0.6,transparent:true,opacity:0.85,side:THREE.DoubleSide}); // visible from inside and outside at every angle
  const screenMat=new THREE.MeshBasicMaterial({color:0x0e2a44});
  const box=(w,h,d,mat,x,y,z,rx=0,ry=0,rz=0)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(x,y,z); m.rotation.set(rx,ry,rz); g.add(m); return m; };
  const cyl=(rt,rb,h,seg,mat,x,y,z,rx=0,ry=0,rz=0)=>{ const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat); m.position.set(x,y,z); m.rotation.set(rx,ry,rz); g.add(m); return m; };

  // ---------- shell: floor, firewall, headliner, side walls ----------
  box(W-0.22,0.06,L-0.55,floorMat,0,floorY,0.30);                              // floor pan
  box(0.36,0.12,L-0.9,floorMat,0,floorY+0.06,0.25);                            // engine tunnel
  box(W-0.22,dashTop-floorY,0.06,darkMat,0,(dashTop+floorY)/2,dashZ-0.24,0.12);   // firewall / toe board (stops at the dash)
  box(W-0.28,0.10,0.55,floorMat,0,floorY+0.02,dashZ);                            // footwell mat
  box(W-0.16,0.05,L*0.66,headMat,0,roofY,0.55);                                // headliner
  for(const s of [-1,1]) box(0.20,0.05,L*0.66,headMat,s*(W/2-0.15),roofY-0.05,0.55,0,0,s*0.45); // side cove
  box(W-0.14,0.18,0.10,headMat,0,roofY-0.03,headerZ);                            // windscreen header
  for(const s of [-1,1]){
    const dx=s*(W/2-0.09);
    box(0.06,beltY-floorY,3.6,doorMat,dx,(beltY+floorY)/2,0.40);               // door card
    box(0.11,0.06,3.6,padMat,dx,beltY,0.40);                                   // window sill
    box(0.06,0.14,3.6,headMat,dx,roofY-0.07,0.40);                                 // window header
    (()=>{ const by=Math.max(beltY,dashTop), bz=frontZ+0.10, ty=roofY-0.02, tz=headerZ;   // A-pillar, raked with the windscreen
      box(0.10,Math.hypot(ty-by,tz-bz),0.16,padMat,dx,(by+ty)/2,(bz+tz)/2,Math.atan2(tz-bz,ty-by)); })()
    box(0.08,roofY-floorY,0.14,padMat,dx,(roofY+floorY)/2,0.42);               // B-pillar
    box(0.08,roofY-floorY,0.14,padMat,dx,(roofY+floorY)/2,1.70);               // C-pillar
    box(0.12,0.10,0.62,padMat,s*(W/2-0.14),floorY+0.52,-0.45);                 // front armrest
    box(0.13,0.08,0.50,padMat,s*(W/2-0.14),floorY+0.52,0.95);                  // sliding-door armrest
    box(0.10,0.03,0.16,chromeMat,s*(W/2-0.16),floorY+0.58,-0.30);              // inner handle
    cyl(0.055,0.055,0.03,14,darkMat,s*(W/2-0.15),floorY+0.42,-0.64,0,0,Math.PI/2); // speaker
    box(0.02,0.16,0.46,darkMat,s*(W/2-0.12),floorY+0.16,0.25);                 // door pocket
  }

  // ---------- dashboard: one continuous mass from A-pillar to A-pillar ----------
  box(W-0.12,0.34,0.46,dashMat,0,dashTop-0.17,dashZ);                          // main beam
  box(W-0.14,0.08,0.56,padMat,0,dashTop+0.01,dashZ-0.03);                      // top pad
  cyl(0.045,0.045,W-0.14,10,padMat,0,dashTop-0.03,dashZ-0.30,0,0,Math.PI/2);    // rounded leading edge
  box(W-0.18,0.06,0.24,darkMat,0,dashTop+0.03,dashZ-0.27);                        // cowl up to the windscreen
  box(W-0.20,0.20,0.16,darkMat,0,0.80,dashZ+0.06);                             // knee bolster
  box(0.54,0.18,0.32,padMat,eyeX,dashTop-0.09,dashZ-0.08);                     // cluster hood
  box(0.56,0.03,0.40,padMat,eyeX,dashTop-0.01,dashZ-0.10,-0.08);               // hood visor
  // centre stack: GPS, radio, vents, hazard
  box(0.34,0.46,0.10,darkMat,0,dashTop-0.40,dashFace+0.03);
  box(0.30,0.10,0.02,screenMat,0,dashTop-0.30,dashFace+0.09);
  for(const sx of [-0.10,0.10]) cyl(0.022,0.022,0.02,12,chromeMat,sx,dashTop-0.46,dashFace+0.09,Math.PI/2);
  box(0.05,0.04,0.02,new THREE.MeshBasicMaterial({color:0xdc2626}),0.12,dashTop-0.16,dashFace+0.09);
  for(const s of [-1,1]){
    cyl(0.055,0.055,0.03,16,darkMat,s*0.60,dashTop-0.10,dashFace+0.04,Math.PI/2);
    for(let i=-1;i<=1;i++) box(0.10,0.008,0.008,chromeMat,s*0.60,dashTop-0.10+i*0.02,dashFace+0.055);
  }
  // glovebox (left of the driver in a right-hand-drive cab) + passenger grab handle
  box(0.44,0.24,0.03,dashMat,-0.46,dashTop-0.36,dashFace+0.02);
  box(0.40,0.012,0.02,darkMat,-0.46,dashTop-0.25,dashFace+0.04);
  box(0.10,0.02,0.02,chromeMat,-0.46,dashTop-0.33,dashFace+0.05);
  box(0.30,0.04,0.04,padMat,-0.46,dashTop-0.05,dashFace+0.05);

  // ---------- instrument cluster: textured face + live needles ----------
  const gaugeTex=decalTex(THREE,'cabin-gauge-'+spec.id,512,192,(ctx,w,h)=>{
    ctx.fillStyle='#07090c'; ctx.fillRect(0,0,w,h);
    const bg=ctx.createLinearGradient(0,0,0,h); bg.addColorStop(0,'#14181e'); bg.addColorStop(1,'#05070a'); ctx.fillStyle=bg; ctx.fillRect(8,8,w-16,h-16);
    const dial=(cx,cy,r,major,label)=>{
      ctx.strokeStyle='#39414a'; ctx.lineWidth=9; ctx.beginPath(); ctx.arc(cx,cy,r,Math.PI*0.78,Math.PI*2.22); ctx.stroke();
      ctx.strokeStyle='#a7b2bd'; ctx.lineWidth=2.5;
      for(let i=0;i<=major;i++){ const a=Math.PI*0.78+i/major*Math.PI*1.44; const r0=r-8,r1=r-1;
        ctx.beginPath(); ctx.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0); ctx.lineTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1); ctx.stroke(); }
      ctx.fillStyle='#c7d1da'; ctx.font='bold 13px Arial'; ctx.textAlign='center'; ctx.fillText(label,cx,cy+r*0.52); };
    dial(150,100,78,10,'km/h'); dial(330,96,52,8,'r/min');
    ctx.strokeStyle='#4b5560'; ctx.lineWidth=6; ctx.beginPath(); ctx.arc(444,100,32,Math.PI*1.15,Math.PI*1.85); ctx.stroke();
    ctx.fillStyle='#7d8995'; ctx.font='11px Arial'; ctx.textAlign='center'; ctx.fillText('FUEL',444,136);
    ctx.strokeStyle='#4b5560'; ctx.lineWidth=5; ctx.beginPath(); ctx.arc(444,42,22,Math.PI*1.15,Math.PI*1.85); ctx.stroke();
    ctx.fillStyle='#7d8995'; ctx.fillText('TEMP',444,72);
    ctx.fillStyle='#9aa6b2'; ctx.font='12px monospace'; ctx.fillText('TEMBISA  0 1 2 4 6 8',256,176);
    ctx.fillStyle='#f59e0b'; ctx.fillRect(18,18,10,4);
  });
  const cluster=new THREE.Group(); cluster.position.set(eyeX,dashTop-0.13,dashFace-0.10); g.add(cluster);
  const face=new THREE.Mesh(new THREE.PlaneGeometry(0.40,0.15),new THREE.MeshBasicMaterial({map:gaugeTex})); face.position.set(0,0,0.05); cluster.add(face);
  const mkNeedle=(x,len,col,y=0)=>{ const p=new THREE.Group(); p.position.set(x,y,0.058); const n=new THREE.Mesh(new THREE.BoxGeometry(0.006,len,0.004),new THREE.MeshBasicMaterial({color:col})); n.position.y=len/2; p.add(n); cluster.add(p); return p; };
  const speedNeedle=mkNeedle(-0.083,0.061,0xff5a3c), rpmNeedle=mkNeedle(0.058,0.041,0xfbbf24), fuelNeedle=mkNeedle(0.147,0.025,0x60a5fa), tempNeedle=mkNeedle(0.147,0.018,0xf87171,0.045);
  fuelNeedle.rotation.z=Math.PI*0.55;
  // warning lamps: small icons under the dials, lit by main.js (startup check, battery, engine, brake, fuel)
  const lampTex=(name,draw)=>{ const cv=document.createElement('canvas'); cv.width=cv.height=64; const cx=cv.getContext('2d'); draw(cx); const tx=new THREE.CanvasTexture(cv); tx.colorSpace=THREE.SRGBColorSpace; tx.userData={name}; return tx; };
  const lampDefs={
    battery:g=>{ g.strokeStyle='#ef4444'; g.fillStyle='#ef4444'; g.lineWidth=5; g.strokeRect(10,22,34,22); g.fillRect(44,29,6,8); g.fillRect(16,17,10,5); g.fillRect(31,17,10,5); g.fillRect(16,26,8,3); g.fillRect(30,26,8,3); },
    engine:g=>{ g.fillStyle='#f59e0b'; g.fillRect(12,24,30,18); g.fillRect(42,28,10,8); g.fillRect(18,16,8,8); g.fillRect(32,16,8,8); g.strokeStyle='#f59e0b'; g.lineWidth=4; g.beginPath(); g.moveTo(22,42); g.lineTo(22,50); g.moveTo(36,42); g.lineTo(36,50); g.stroke(); },
    brake:g=>{ g.strokeStyle='#ef4444'; g.lineWidth=5; g.beginPath(); g.arc(32,32,20,0,7); g.stroke(); g.fillStyle='#ef4444'; g.fillRect(29,18,6,18); g.fillRect(29,41,6,6); },
    fuel:g=>{ g.strokeStyle='#f59e0b'; g.lineWidth=5; g.strokeRect(12,14,22,36); g.strokeRect(34,20,14,26); g.beginPath(); g.moveTo(34,26); g.lineTo(44,18); g.stroke(); g.fillStyle='#f59e0b'; g.fillRect(16,18,14,6); },
  };
  const lampMats={};
  Object.entries(lampDefs).forEach(([name,draw],i)=>{
    const mat=new THREE.MeshBasicMaterial({map:lampTex(name,draw),transparent:true,opacity:0,depthWrite:false});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(0.028,0.028),mat);
    m.position.set(-0.15+i*0.045,-0.052,0.056); cluster.add(m); lampMats[name]=mat; });

  // ---------- steering wheel, column and stalks ----------
  const wheel=new THREE.Group(); wheel.position.set(eyeX,eyeY-0.36,dashZ+0.36); wheel.rotation.x=-0.45; g.add(wheel);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(0.185,0.022,8,26),darkMat); wheel.add(rim);
  const sp1=new THREE.Mesh(new THREE.BoxGeometry(0.35,0.028,0.018),darkMat); wheel.add(sp1);
  const sp2=new THREE.Mesh(new THREE.BoxGeometry(0.028,0.17,0.018),darkMat); sp2.position.y=-0.085; wheel.add(sp2);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.06,0.03,14),chromeMat); hub.rotation.x=Math.PI/2; wheel.add(hub);
  const column=new THREE.Mesh(new THREE.CylinderGeometry(0.032,0.045,0.40,10),darkMat); column.rotation.x=Math.PI/2; column.position.z=-0.20; wheel.add(column);
  // the driver's hands on the rim, with sleeves - the wheel no longer turns alone
  const handMat=new THREE.MeshStandardMaterial({color:0x7a4a21,roughness:0.72});
  for(const sx of [-1,1]){
    const hand=new THREE.Mesh(new THREE.CapsuleGeometry(0.032,0.055,3,8),handMat);
    hand.position.set(sx*0.155,-0.095,0.014); hand.rotation.z=sx*0.95; wheel.add(hand);
    const sleeve=new THREE.Mesh(new THREE.CapsuleGeometry(0.042,0.15,3,8),darkMat);
    sleeve.position.set(sx*0.215,-0.17,-0.03); sleeve.rotation.z=sx*0.85; wheel.add(sleeve);
  }
  box(0.22,0.018,0.018,chromeMat,eyeX-0.15,eyeY-0.39,dashZ+0.26,0,0,0.10);
  box(0.20,0.018,0.018,chromeMat,eyeX+0.13,eyeY-0.41,dashZ+0.28,0,0,-0.08);

  // cluster indicator arrows
  const indMatL=new THREE.MeshBasicMaterial({color:0x23c55e,transparent:true,opacity:0.15});
  const indMatR=new THREE.MeshBasicMaterial({color:0x23c55e,transparent:true,opacity:0.15});
  const indL=new THREE.Mesh(new THREE.PlaneGeometry(0.035,0.03),indMatL); indL.position.set(eyeX-0.21,dashTop-0.16,dashFace+0.02); g.add(indL);
  const indR=new THREE.Mesh(new THREE.PlaneGeometry(0.035,0.03),indMatR); indR.position.set(eyeX+0.21,dashTop-0.16,dashFace+0.02); g.add(indR);
  // analogue tachometer + fuel/temperature gauges with warm backlight (Quantum cluster style)
  { const faceMat=new THREE.MeshStandardMaterial({color:0x0b0f14,emissive:0x22323d,emissiveIntensity:0.75,roughness:0.5});
    const needleMat=new THREE.MeshBasicMaterial({color:0xffa64d});
    const ringMat=new THREE.MeshStandardMaterial({color:0x9aa3ad,metalness:0.7,roughness:0.35});
    const tickMat=new THREE.MeshBasicMaterial({color:0xf8fafc});
    for(const [gx,gr] of [[eyeX-0.34,0.075],[eyeX-0.49,0.055]]){
      const face=new THREE.Mesh(new THREE.CircleGeometry(gr,20),faceMat); face.position.set(gx,dashTop-0.16,dashFace+0.012); g.add(face);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(gr,0.008,6,20),ringMat); ring.position.copy(face.position); g.add(ring);
      for(let k=0;k<7;k++){ const ang=-2.2+k*0.73; const tk=new THREE.Mesh(new THREE.PlaneGeometry(0.005,0.014),tickMat);
        tk.position.set(gx+Math.cos(ang)*gr*0.78,dashTop-0.16+Math.sin(ang)*gr*0.78,dashFace+0.016); tk.rotation.z=ang; g.add(tk); }
      const ndGeo=new THREE.BoxGeometry(gr*0.85,0.006,0.004); ndGeo.translate(gr*0.42,0,0);
      const nd=new THREE.Mesh(ndGeo,needleMat); nd.position.set(gx,dashTop-0.16,dashFace+0.018); nd.rotation.z=0.9; g.add(nd);
    } }

  // GPS screen (canvas texture updated from main)
  const gpsCanvas=document.createElement('canvas'); gpsCanvas.width=256; gpsCanvas.height=128;
  const gpsTex=new THREE.CanvasTexture(gpsCanvas); gpsTex.colorSpace=THREE.SRGBColorSpace;
  const gps=new THREE.Mesh(new THREE.PlaneGeometry(0.24,0.12),new THREE.MeshBasicMaterial({map:gpsTex}));
  gps.position.set(0,dashTop-0.08,dashFace+0.09); gps.rotation.x=-0.18; g.add(gps);

  // ---------- pedals, gear lever, handbrake: mounted, not floating ----------
  for(const [px,pw,ph] of [[eyeX-0.20,0.09,0.14],[eyeX-0.04,0.07,0.12],[eyeX+0.15,0.08,0.16]]){
    box(pw,ph,0.02,darkMat,px,floorY+0.14,dashZ-0.04,-0.45);
    box(0.02,0.30,0.02,chromeMat,px,floorY+0.30,dashZ-0.08,-0.30);
  }
  cyl(0.05,0.06,0.12,10,darkMat,0,floorY+0.07,dashZ+0.61);                       // gear boot
  const lever=new THREE.Mesh(new THREE.CylinderGeometry(0.015,0.02,0.34,8),chromeMat); lever.position.set(0,floorY+0.24,dashZ+0.61); lever.rotation.x=0.35; g.add(lever);
  const knob=new THREE.Mesh(new THREE.SphereGeometry(0.035,10,8),darkMat); knob.position.set(0,floorY+0.42,dashZ+0.57); g.add(knob);
  box(0.05,0.04,0.30,chromeMat,0.22,floorY+0.12,dashZ+1.01,0.5);

  // ---------- seats: driver, front passenger, second row, rear bench ----------
  const seat=(x,z,mat,width=0.50)=>{
    box(width,0.14,0.52,mat,x,seatY,z);
    box(0.34,seatY-floorY,0.40,darkMat,x,(seatY+floorY)/2,z);
    box(width,0.62,0.13,mat,x,seatY+0.35,z+0.30,0.12);
    box(0.26,0.17,0.11,mat,x,seatY+0.75,z+0.36,0.12);
  };
  seat(eyeX,eyeZ+0.30,fabricMat);
  seat(-W*0.20,eyeZ+0.30,fabricMat);
  seat(W*0.30,eyeZ+1.33,fabricMat2,0.46); seat(-W*0.30,eyeZ+1.33,fabricMat2,0.46);
  box(W*0.82,0.14,0.50,fabricMat,0,seatY,eyeZ+2.03);
  box(W*0.82,0.60,0.12,fabricMat,0,seatY+0.35,eyeZ+2.33,0.10);
  for(const hx of [-0.55,-0.18,0.18,0.55]) box(0.24,0.17,0.11,fabricMat,hx,seatY+0.75,eyeZ+2.39,0.10);

  // ---------- roof light, rear-view mirror, visors ----------
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.035,8,6),new THREE.MeshBasicMaterial({color:0xffe6c0})); bulb.position.set(0,roofY-0.06,eyeZ+0.78); g.add(bulb);
  const cabinLight=new THREE.PointLight(0xffe0b0,0.6,5.5,2); cabinLight.position.copy(bulb.position); g.add(cabinLight);
  const mirrorMat=new THREE.MeshBasicMaterial({color:0x1a232c});
  box(0.32,0.10,0.04,darkMat,0,roofY-0.14,headerZ+0.04);
  const mirror=new THREE.Mesh(new THREE.PlaneGeometry(0.28,0.075),mirrorMat); mirror.position.set(0,roofY-0.14,headerZ+0.065); g.add(mirror);
  box(0.03,0.10,0.03,darkMat,0,roofY-0.06,headerZ+0.02);
  for(const s of [-1,1]) box(0.56,0.025,0.24,headMat,s*0.42,roofY-0.10,headerZ+0.14,-0.22);

  // odometer + trip readout under the cluster (canvas texture updated by main.js)
  const odoCanvas=document.createElement('canvas'); odoCanvas.width=160; odoCanvas.height=32;
  const odoTex=new THREE.CanvasTexture(odoCanvas); odoTex.colorSpace=THREE.SRGBColorSpace;
  const odo=new THREE.Mesh(new THREE.PlaneGeometry(0.20,0.04),new THREE.MeshBasicMaterial({map:odoTex}));
  odo.position.set(eyeX,dashTop-0.215,dashFace-0.045); g.add(odo);
  // taxi clutter: fare tray with coins, handwritten notice, phone, licence disc, air freshener
  box(0.30,0.025,0.16,darkMat,eyeX-0.24,dashTop+0.055,dashZ+0.18);
  for(let i=0;i<4;i++) cyl(0.016,0.016,0.006,10,chromeMat,eyeX-0.33+i*0.045,dashTop+0.072,dashZ+0.17);
  const noticeTex=decalTex(THREE,'cabin-notice-'+spec.id,128,64,(ctx,w,h)=>{ ctx.fillStyle='#f5f0e1'; ctx.fillRect(0,0,w,h); ctx.strokeStyle='#9a3412'; ctx.lineWidth=4; ctx.strokeRect(4,4,w-8,h-8);
    ctx.fillStyle='#111827'; ctx.font='bold 15px Arial'; ctx.textAlign='center'; ctx.fillText('PAY BEFORE',w/2,28); ctx.fillText('YOU ALIGHT',w/2,48); });
  const notice=new THREE.Mesh(new THREE.PlaneGeometry(0.17,0.09),new THREE.MeshBasicMaterial({map:noticeTex})); notice.position.set(-0.10,dashTop+0.075,dashZ+0.06); notice.rotation.set(-1.05,0.12,0); g.add(notice);
  box(0.07,0.012,0.12,darkMat,0.20,dashTop+0.055,dashZ+0.22);
  const phone=new THREE.Mesh(new THREE.PlaneGeometry(0.06,0.10),new THREE.MeshBasicMaterial({color:0x0b1220})); phone.position.set(0.20,dashTop+0.062,dashZ+0.22); phone.rotation.x=-Math.PI/2; g.add(phone);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(0.065,18),new THREE.MeshBasicMaterial({color:0xe8eef5})); disc.position.set(-W*0.30,dashTop+0.20,dashZ-0.20); disc.rotation.x=-0.35; g.add(disc);
  cyl(0.004,0.004,0.10,6,darkMat,0.05,roofY-0.24,headerZ+0.10);
  box(0.045,0.06,0.012,new THREE.MeshBasicMaterial({color:0xf97316}),0.05,roofY-0.33,headerZ+0.10,0,0,0.15);
  // exterior side mirrors, glass angled toward the driver
  for(const s of [-1,1]){
    box(0.14,0.10,0.06,darkMat,s*(W/2+0.10),eyeY-0.12,-1.30);
    const gl=new THREE.Mesh(new THREE.PlaneGeometry(0.12,0.08),glassMat); gl.position.set(s*(W/2+0.10),eyeY-0.12,-1.268); gl.rotation.y=-s*0.55; g.add(gl);
  }

  g.userData={specId:spec.id,eye:{x:eyeX,y:eyeY,z:eyeZ},dashZ,roofY,wheel,needles:{speed:speedNeedle,rpm:rpmNeedle,fuel:fuelNeedle,temp:tempNeedle},gaugeFaceMat:face.material,lamps:lampMats,odo:{canvas:odoCanvas,ctx:odoCanvas.getContext('2d'),tex:odoTex},
    gps:{canvas:gpsCanvas,ctx:gpsCanvas.getContext('2d'),tex:gpsTex},mirror,mirrorMat,indL,indR,indMats:[indMatL,indMatR],cabinLight};
  g.traverse(o=>{ if(o.isMesh){ o.castShadow=false; o.receiveShadow=false; } });
  return g;
}

// --- Street animals: dogs and cats (built facing +Z, legs/tail pivots in userData) ---
export function buildAnimalMesh(THREE,kind,opts={}){
  const g=new THREE.Group();
  const cat=kind==='cat';
  const coat=opts.color??(cat?[0x8a8d91,0xb56a32,0x2b2b2e,0xd8d3c3][Math.floor(Math.random()*4)]:[0x8a5a34,0x3a3f45,0xd8cfc0,0x6b4a2f,0x222222][Math.floor(Math.random()*5)]);
  const coatMat=new THREE.MeshStandardMaterial({color:coat,roughness:0.95});
  const darkMat=new THREE.MeshStandardMaterial({color:0x1c1e20,roughness:0.9});
  const L=cat?0.42:0.58;            // body length
  const shoulder=cat?0.30:0.58;     // leg length to the shoulder line
  const bodyY=shoulder;
  const bodyGeo=new THREE.CapsuleGeometry(cat?0.085:0.13,L*(cat?0.55:0.5),4,10); bodyGeo.rotateX(Math.PI/2);
  const body=new THREE.Mesh(bodyGeo,coatMat); body.position.y=bodyY; body.castShadow=true; g.add(body);
  const head=new THREE.Group(); head.position.set(0,bodyY+(cat?0.13:0.17),L*0.62); g.add(head);
  const skull=new THREE.Mesh(new THREE.SphereGeometry(cat?0.085:0.12,10,8),coatMat); skull.scale.set(1,0.9,1.05); head.add(skull);
  const snout=new THREE.Mesh(new THREE.BoxGeometry(cat?0.07:0.11,cat?0.05:0.08,cat?0.09:0.14),coatMat); snout.position.set(0,-0.02,cat?0.09:0.13); head.add(snout);
  const nose=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.025,0.02),darkMat); nose.position.set(0,0.005,(cat?0.14:0.21)); head.add(nose);
  for(const s of [-1,1]){
    const ear=new THREE.Mesh(cat?new THREE.ConeGeometry(0.035,0.09,6):new THREE.BoxGeometry(0.035,0.13,0.07),coatMat);
    ear.position.set(s*(cat?0.055:0.10),cat?0.10:0.05,-0.01); ear.rotation.z=s*(cat?0.25:0.5); ear.rotation.x=cat?0:0.15; head.add(ear);
    const eye=new THREE.Mesh(new THREE.SphereGeometry(cat?0.016:0.02,6,5),darkMat); eye.position.set(s*(cat?0.045:0.07),0.02,cat?0.065:0.10); head.add(eye);
  }
  const tail=new THREE.Group(); tail.position.set(0,bodyY+(cat?0.05:0.08),-L*0.58); g.add(tail);
  const tailLen=cat?0.42:0.34;
  const tailSeg=new THREE.Mesh(new THREE.CylinderGeometry(cat?0.016:0.026,cat?0.012:0.018,tailLen,6),coatMat);
  tailSeg.position.y=tailLen/2; tail.add(tailSeg); tail.rotation.x=cat?-0.9:-1.15; // carried up/back
  const legs=[];
  const upperLen=shoulder*0.52, lowerLen=shoulder*0.40;
  for(const [lx,lz] of [[-1,1],[1,1],[-1,-1],[1,-1]]){
    const hip=new THREE.Group(); hip.position.set(lx*(cat?0.055:0.085),shoulder,lz*L*0.34); g.add(hip);
    const upper=new THREE.Mesh(new THREE.CapsuleGeometry(cat?0.022:0.035,upperLen,3,8),coatMat);
    upper.position.y=-upperLen/2; upper.castShadow=true; hip.add(upper);
    const knee=new THREE.Group(); knee.position.y=-upperLen; hip.add(knee); // knee / hock joint
    const lower=new THREE.Mesh(new THREE.CapsuleGeometry(cat?0.018:0.028,lowerLen,3,8),coatMat);
    lower.position.y=-lowerLen/2; knee.add(lower);
    const paw=new THREE.Mesh(new THREE.SphereGeometry(cat?0.028:0.042,6,5),coatMat); paw.position.y=-lowerLen; paw.scale.z=1.3; knee.add(paw);
    hip.userData.knee=knee; legs.push(hip);
  }
  const ears=[];
  for(const s of [-1,1]){
    const ear=new THREE.Mesh(cat?new THREE.ConeGeometry(0.04,0.10,5):new THREE.ConeGeometry(0.05,0.11,5),coatMat);
    ear.position.set(s*(cat?0.055:0.075),(cat?0.10:0.13),-0.015); ear.rotation.z=s*-0.25; ear.rotation.x=-0.2; head.add(ear); ears.push(ear);
  }
  g.userData={kind,legs,tail,head,body,ears};
  return g;
}

// --- Aircraft: airliner, light prop plane, helicopter (built nose toward -Z) ---
export function buildAircraftMesh(THREE,kind){
  const g=new THREE.Group(); g.rotation.order='YXZ';
  const white=new THREE.MeshStandardMaterial({color:0xf2f4f6,roughness:0.35,metalness:0.35});
  const dark=new THREE.MeshStandardMaterial({color:0x141c26,roughness:0.3,metalness:0.4});
  const accent=new THREE.MeshStandardMaterial({color:0x1d4ed8,roughness:0.4,metalness:0.3});
  const beaconMat=new THREE.MeshStandardMaterial({color:0xff2222,emissive:0xff2222,emissiveIntensity:2});
  const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6),beaconMat); beacon.position.y=1.7; g.add(beacon);
  let rotor=null, tailRotor=null, prop=null;
  if(kind==='heli'){
    const body=new THREE.Mesh(new THREE.SphereGeometry(1.1,14,10),white); body.scale.set(1,0.95,1.7); g.add(body);
    const glass=new THREE.Mesh(new THREE.SphereGeometry(0.92,12,8),dark); glass.scale.set(0.95,0.8,0.9); glass.position.set(0,0.15,-1.15); g.add(glass);
    const boomGeo=new THREE.CylinderGeometry(0.22,0.42,4.6,10); boomGeo.rotateX(Math.PI/2);
    const boom=new THREE.Mesh(boomGeo,white); boom.position.set(0,0.35,3.4); g.add(boom);
    const fin=new THREE.Mesh(new THREE.BoxGeometry(0.08,1.1,0.7),accent); fin.position.set(0,0.75,5.6); g.add(fin);
    rotor=new THREE.Group(); rotor.position.y=1.35; g.add(rotor);
    for(const a of [0,Math.PI/2]){ const bl=new THREE.Mesh(new THREE.BoxGeometry(7.6,0.05,0.32),dark); bl.rotation.y=a; rotor.add(bl); }
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,0.5,8),dark); mast.position.y=1.15; g.add(mast);
    tailRotor=new THREE.Group(); tailRotor.position.set(0.22,0.75,5.6); g.add(tailRotor);
    for(const a of [0,Math.PI/2]){ const bl=new THREE.Mesh(new THREE.BoxGeometry(0.04,1.1,0.16),dark); bl.rotation.x=a; tailRotor.add(bl); }
    for(const s of [-1,1]){ const skid=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,2.8,6),dark); skid.rotation.x=Math.PI/2; skid.position.set(s*0.75,-1.25,0.2); g.add(skid); }
  } else if(kind==='prop'){
    const fuseGeo=new THREE.CapsuleGeometry(0.62,4.6,4,12); fuseGeo.rotateX(Math.PI/2);
    const fuse=new THREE.Mesh(fuseGeo,white); g.add(fuse);
    const cab=new THREE.Mesh(new THREE.BoxGeometry(1.15,0.55,1.7),dark); cab.position.set(0,0.55,-0.9); g.add(cab);
    const wing=new THREE.Mesh(new THREE.BoxGeometry(9.5,0.12,1.35),white); wing.position.set(0,0.82,-0.8); g.add(wing);
    const fin=new THREE.Mesh(new THREE.BoxGeometry(0.1,1.25,1.0),accent); fin.position.set(0,0.7,3.0); g.add(fin);
    const stab=new THREE.Mesh(new THREE.BoxGeometry(3.1,0.09,0.8),white); stab.position.set(0,0.25,3.05); g.add(stab);
    prop=new THREE.Group(); prop.position.set(0,0,-3.1); g.add(prop);
    const disc=new THREE.Mesh(new THREE.CircleGeometry(1.15,20),new THREE.MeshBasicMaterial({color:0x222222,transparent:true,opacity:0.28,side:THREE.DoubleSide})); prop.add(disc);
    const blade=new THREE.Mesh(new THREE.BoxGeometry(0.09,2.1,0.04),dark); prop.add(blade);
    for(const s of [-1,1]) for(const zz of [-1.3,0.9]){ const wh=new THREE.Mesh(new THREE.SphereGeometry(0.22,8,6),dark); wh.position.set(s*0.62,-0.85,zz); g.add(wh); }
  } else { // jet airliner
    const fuseGeo=new THREE.CylinderGeometry(1.15,1.15,13,16); fuseGeo.rotateX(Math.PI/2);
    const fuse=new THREE.Mesh(fuseGeo,white); g.add(fuse);
    const nose=new THREE.Mesh(new THREE.SphereGeometry(1.15,14,10),white); nose.scale.set(1,1,1.9); nose.position.z=-6.6; g.add(nose);
    const tailCone=new THREE.Mesh(new THREE.CylinderGeometry(0.45,1.15,3.2,16),white); tailCone.geometry.rotateX(Math.PI/2); tailCone.position.z=8.0; g.add(tailCone);
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(2.34,0.4,11),accent); stripe.position.y=-0.05; g.add(stripe);
    const winBand=new THREE.Mesh(new THREE.BoxGeometry(2.32,0.38,9.5),dark); winBand.position.set(0,0.35,-0.6); g.add(winBand);
    for(const s of [-1,1]){
      const wing=new THREE.Mesh(new THREE.BoxGeometry(7.2,0.16,2.1),white); wing.position.set(s*4.1,-0.55,0.9); wing.rotation.y=s*0.42; wing.rotation.z=s*0.10; g.add(wing);
      const engGeo=new THREE.CylinderGeometry(0.55,0.5,1.7,12); engGeo.rotateX(Math.PI/2);
      const eng=new THREE.Mesh(engGeo,dark); eng.position.set(s*3.1,-1.1,-0.5); g.add(eng);
    }
    const fin=new THREE.Mesh(new THREE.BoxGeometry(0.16,2.6,2.2),accent); fin.position.set(0,1.8,8.4); fin.rotation.x=0.28; g.add(fin);
    const stab=new THREE.Mesh(new THREE.BoxGeometry(4.6,0.14,1.3),white); stab.position.set(0,0.55,9.0); g.add(stab);
  }
  g.traverse(o=>{ if(o.isMesh){ o.castShadow=false; o.receiveShadow=false; } });
  g.userData={kind,rotor,tailRotor,prop,beaconMat};
  return g;
}
