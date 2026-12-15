import { seededRandom, dist } from './logic.js';

// Scaled Gauteng geography (1 unit ≈ 12 m). Real relative positions of places,
// compressed for browser playability. Roads follow graph nodes, never straight teleport lines.
export const PLACES = {
  katlehong:{id:'katlehong',name:'Katlehong',x:-620,z:470,district:'township'},
  germiston:{id:'germiston',name:'Germiston',x:-330,z:240,district:'industrial'},
  joburg:{id:'joburg',name:'Johannesburg CBD',x:-90,z:-60,district:'cbd'},
  soweto:{id:'soweto',name:'Soweto',x:-560,z:-70,district:'township'},
  alberton:{id:'alberton',name:'Alberton',x:-430,z:360,district:'suburban'},
  tembisa:{id:'tembisa',name:'Tembisa',x:290,z:-640,district:'township'},
  pretoria:{id:'pretoria',name:'Pretoria',x:430,z:-940,district:'cbd'},
  alexandra:{id:'alexandra',name:'Alexandra',x:60,z:-340,district:'township'},
  sandton:{id:'sandton',name:'Sandton',x:-10,z:-460,district:'suburban'},
  benoni:{id:'benoni',name:'Benoni',x:-40,z:340,district:'suburban'},
  boksburg:{id:'boksburg',name:'Boksburg',x:-190,z:340,district:'industrial'},
  kempton:{id:'kempton',name:'Kempton Park',x:210,z:-500,district:'suburban'},
  randburg:{id:'randburg',name:'Randburg',x:-360,z:-360,district:'suburban'},
};
export const ROUTES = [
  {id:'kat-germ',from:'katlehong',to:'germiston',name:'Katlehong → Germiston',farePerKm:9},
  {id:'germ-job',from:'germiston',to:'joburg',name:'Germiston → Johannesburg CBD',farePerKm:9},
  {id:'sow-job',from:'soweto',to:'joburg',name:'Soweto → Johannesburg CBD',farePerKm:9},
  {id:'tem-pre',from:'tembisa',to:'pretoria',name:'Tembisa → Pretoria',farePerKm:9},
  {id:'alex-sand',from:'alexandra',to:'sandton',name:'Alexandra → Sandton',farePerKm:9},
  {id:'job-pre',from:'joburg',to:'pretoria',name:'Johannesburg → Pretoria (Ben Schoeman)',farePerKm:10},
  {id:'kat-job',from:'katlehong',to:'joburg',name:'Katlehong → Johannesburg CBD',farePerKm:9},
  {id:'sow-pre',from:'soweto',to:'pretoria',name:'Soweto → Pretoria',farePerKm:10},
];

export function buildGraph(){
  const graph={}, edges=[], surface={};
  const key=(a,b)=>[a,b].sort().join('|');
  const addEdge=(a,b,type='main')=>{ edges.push([a,b]); surface[key(a,b)]=type; };
  // Grid street network
  const xs=[-800,-600,-400,-200,0,200,400,600,800];
  const zs=[-1000,-800,-600,-400,-200,0,200,400,600];
  for(const x of xs) for(const z of zs) graph[`g_${x}_${z}`]={id:`g_${x}_${z}`,x,z};
  for(let i=0;i<xs.length;i++) for(let j=0;j<zs.length;j++){
    if(i<xs.length-1) addEdge(`g_${xs[i]}_${zs[j]}`,`g_${xs[i+1]}_${zs[j]}`, zs[j]>=400?'gravel':'main');
    if(j<zs.length-1) addEdge(`g_${xs[i]}_${zs[j]}`,`g_${xs[i]}_${zs[j+1]}`, xs[i]===-400&&zs[j]<0?'highway':'main');
  }
  // Named places connect to nearest grid nodes + arterials between towns
  for(const p of Object.values(PLACES)){
    graph[p.id]={id:p.id,x:p.x,z:p.z};
    let best=null,bd=1e9; for(const id of Object.keys(graph)){ if(id.startsWith('g_')){ const d=dist(p,graph[id]); if(d<bd){bd=d;best=id;} } }
    addEdge(p.id,best, p.district==='township'?'gravel':'main');
  }
  const arterial=[['katlehong','germiston'],['germiston','joburg'],['soweto','joburg'],['tembisa','pretoria'],['alexandra','sandton'],['joburg','pretoria'],['katlehong','alberton'],['alberton','germiston'],['benoni','boksburg'],['boksburg','germiston'],['kempton','tembisa'],['randburg','sandton'],['randburg','joburg'],['soweto','randburg']];
  for(const [a,b] of arterial) if(!surface[key(a,b)]) addEdge(a,b,'highway');
  // Extra gravel spurs (township / rural driving)
  graph['gravel1']={id:'gravel1',x:-720,z:620}; graph['gravel2']={id:'gravel2',x:-500,z:650}; graph['gravel3']={id:'gravel3',x:520,z:420}; graph['gravel4']={id:'gravel4',x:640,z:260};
  addEdge('gravel1','gravel2','gravel'); addEdge('gravel2','alberton','gravel'); addEdge('gravel3','gravel4','gravel'); addEdge('gravel4','benoni','gravel');
  return {graph,edges,surface};
}

export function nearestNode(graph,x,z){ let best=null,bd=1e18; for(const n of Object.values(graph)){ const d=(n.x-x)**2+(n.z-z)**2; if(d<bd){bd=d;best=n.id;} } return best; }
export function nearestRoadSurface(world,x,z){
  let best=1e18,surf=null;
  for(const [a,b] of world.edges){ const A=world.graph[a],B=world.graph[b]; if(!A||!B) continue;
    const vx=B.x-A.x,vz=B.z-A.z,L2=vx*vx+vz*vz||1; let t=((x-A.x)*vx+(z-A.z)*vz)/L2; t=Math.max(0,Math.min(1,t));
    const dx=x-(A.x+vx*t),dz=z-(A.z+vz*t),d=dx*dx+dz*dz; if(d<best){best=d; surf=world.surface[[a,b].sort().join('|')];} }
  return Math.sqrt(best)<11 ? (surf||'asphalt') : 'offroad';
}
export function distToSegment(px,pz,a,b){ const vx=b.x-a.x,vz=b.z-a.z,L2=vx*vx+vz*vz||1; let t=((px-a.x)*vx+(pz-a.z)*vz)/L2; t=Math.max(0,Math.min(1,t)); return Math.hypot(px-(a.x+vx*t),pz-(a.z+vz*t)); }

let THREE_R=null;
function canvasTexture(w,h,draw){ const c=document.createElement('canvas'); c.width=w;c.height=h; draw(c.getContext('2d'),w,h); const t=new THREE_R.Texture(c); t.colorSpace=THREE_R.SRGBColorSpace; return t; }

export function buildWorld(THREE, scene){
  THREE_R=THREE;
  const worldBits={trafficLights:[],ranks:[],petrols:[],colliders:[],lamps:null,signs:[]};
  const rnd=seededRandom(20261215);
  // --- Ground with procedural dry Highveld texture ---
  const groundTex=canvasTexture(512,512,(g,w,h)=>{ g.fillStyle='#7d8f4e'; g.fillRect(0,0,w,h);
    for(let i=0;i<9000;i++){ g.fillStyle=['#8aa05a','#6f8145','#97a86b','#a89a6a'][i%4]; g.fillRect(rnd()*w,rnd()*h,2+rnd()*4,2+rnd()*3);} });
  groundTex.wrapS=groundTex.wrapT=THREE.RepeatWrapping; groundTex.repeat.set(60,60);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(3400,3400,64,64), new THREE.MeshStandardMaterial({map:groundTex,roughness:1}));
  ground.rotation.x=-Math.PI/2; ground.position.set(0,0,-150); ground.receiveShadow=true; scene.add(ground);
  // Farm / veld patches
  const patchCols=[0xb7a06a,0x6d8a4a,0xc2b280,0x87a05e];
  for(let i=0;i<40;i++){ const m=new THREE.Mesh(new THREE.PlaneGeometry(120+rnd()*260,90+rnd()*200), new THREE.MeshStandardMaterial({color:patchCols[i%4],roughness:1}));
    m.rotation.x=-Math.PI/2; m.rotation.z=rnd()*Math.PI; m.position.set(-1400+rnd()*2800,0.02,-1250+rnd()*2300); m.receiveShadow=true; scene.add(m); }

  const {graph,edges,surface}=buildGraph(); const world={graph,edges,surface};
  worldBits.world=world;

  // --- Roads as merged ribbons with vertex colours ---
  const pos=[],col=[],idx=[]; let vi=0;
  const linePos=[],lineCol=[],lineIdx=[]; let li=0;
  const pushQuad=(arrP,arrC,arrI,center,dirx,dirz,w,y,color)=>{
    const nx=-dirz,nz=dirx; const corners=[[center.x+nx*w/2,center.z+nz*w/2],[center.x-nx*w/2,center.z-nz*w/2]];
    for(const [x,z] of corners){ arrP.push(x,y,z); arrC.push(color.r,color.g,color.b); }
    arrI.push(li0(arrP),li0(arrP)+1,li0(arrP)+2, li0(arrP)+1,li0(arrP)+3,li0(arrP)+2);
    function li0(a){ return a.length/3-2; }
  };
  // Simpler explicit road builder
  pos.length=0;col.length=0;idx.length=0;vi=0;
  const cAsphalt=new THREE.Color(0x33363a), cHighway=new THREE.Color(0x2b2e33), cGravel=new THREE.Color(0x9a7d55), cLine=new THREE.Color(0xf2e6b8), cWhite=new THREE.Color(0xe8e8e8);
  for(const [a,b] of edges){ const A=graph[a],B=graph[b]; if(!A||!B) continue;
    const type=surface[[a,b].sort().join('|')];
    const w= type==='highway'?20: type==='gravel'?8:13;
    const dx=B.x-A.x,dz=B.z-A.z,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,nx=-uz,nz=ux;
    const segs=Math.max(1,Math.round(len/40));
    for(let s=0;s<segs;s++){ const t0=s/segs,t1=(s+1)/segs;
      const p0={x:A.x+dx*t0,z:A.z+dz*t0},p1={x:A.x+dx*t1,z:A.z+dz*t1};
      const c= type==='gravel'?cGravel: type==='highway'?cHighway:cAsphalt;
      pos.push(p0.x+nx*w/2,0.06,p0.z+nz*w/2, p0.x-nx*w/2,0.06,p0.z-nz*w/2, p1.x+nx*w/2,0.06,p1.z+nz*w/2, p1.x-nx*w/2,0.06,p1.z-nz*w/2);
      for(let k=0;k<4;k++) col.push(c.r,c.g,c.b);
      idx.push(vi,vi+1,vi+2, vi+1,vi+3,vi+2); vi+=4;
      // centre line dashes
      if(type!=='gravel' && s%2===0){ const mx=(p0.x+p1.x)/2,mz=(p0.z+p1.z)/2,lw=type==='highway'?0.5:0.35,ll=Math.min(14,len/segs*0.45);
        linePos.push(mx+nx*lw,0.09,mz+nz*lw, mx-nx*lw,0.09,mz-nz*lw, mx+ux*ll+nx*lw,0.09,mz+uz*ll+nz*lw, mx+ux*ll-nx*lw,0.09,mz+uz*ll-nz*lw);
        const lc= type==='highway'?cLine:cWhite; for(let k=0;k<4;k++) lineCol.push(lc.r,lc.g,lc.b);
        lineIdx.push(li,li+1,li+2, li+1,li+3,li+2); li+=4; }
    }
  }
  const roadGeo=new THREE.BufferGeometry(); roadGeo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); roadGeo.setAttribute('color',new THREE.Float32BufferAttribute(col,3)); roadGeo.setIndex(idx); roadGeo.computeVertexNormals();
  const roads=new THREE.Mesh(roadGeo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.95,side:THREE.DoubleSide})); roads.receiveShadow=true; scene.add(roads);
  const lineGeo=new THREE.BufferGeometry(); lineGeo.setAttribute('position',new THREE.Float32BufferAttribute(linePos,3)); lineGeo.setAttribute('color',new THREE.Float32BufferAttribute(lineCol,3)); lineGeo.setIndex(lineIdx);
  scene.add(new THREE.Mesh(lineGeo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide})));

  // --- Buildings: instanced, district-aware, kept off roads ---
  const colliders=[];
  const addColliders=(x,z,w,d)=>colliders.push({x,z,hw:w/2+1.2,hd:d/2+1.2});
  const dummy=new THREE.Object3D();
  function scatter(count, placer){
    const items=[]; let guard=0;
    while(items.length<count && guard<count*30){ guard++;
      const it=placer(); if(!it) continue;
      let ok=true; const need=Math.max(it.clear||22, Math.max(it.w||6,it.d||6)/2+13); for(const [a,b] of edges){ const A=graph[a],B=graph[b]; if(A&&B&&distToSegment(it.x,it.z,A,B)<need){ ok=false; break; } }
      if(!ok) continue; items.push(it);
    } return items;
  }
  const clusters=[...Object.values(PLACES),
    {x:-150,z:80,district:'industrial'},{x:150,z:-150,district:'suburban'},{x:-500,z:200,district:'township'}];
  function clusterItem(){
    const c=clusters[Math.floor(rnd()*clusters.length)]; const ang=rnd()*Math.PI*2, r=30+rnd()*210;
    const x=c.x+Math.cos(ang)*r, z=c.z+Math.sin(ang)*r;
    if(c.district==='cbd') return {x,z,w:18+rnd()*22,d:18+rnd()*22,h:30+rnd()*95,rot:Math.floor(rnd()*4)*Math.PI/2,district:'cbd'};
    if(c.district==='township') return {x,z,w:5+rnd()*5,d:5+rnd()*5,h:2.6+rnd()*1.6,rot:rnd()*Math.PI,district:'township'};
    if(c.district==='industrial') return {x,z,w:22+rnd()*30,d:16+rnd()*22,h:7+rnd()*8,rot:(rnd()*0.4-0.2),district:'industrial'};
    return {x,z,w:9+rnd()*6,d:8+rnd()*5,h:3.5+rnd()*3,rot:rnd()*Math.PI,district:'suburban'};
  }
  const buildings=scatter(900,clusterItem);
  const boxGeo=new THREE.BoxGeometry(1,1,1); boxGeo.translate(0,0.5,0);
  const bMat=new THREE.MeshStandardMaterial({roughness:0.85,metalness:0.05});
  const bMesh=new THREE.InstancedMesh(boxGeo,bMat,buildings.length); bMesh.castShadow=true; bMesh.receiveShadow=true;
  const roofMesh=new THREE.InstancedMesh(new THREE.ConeGeometry(0.72,0.32,4),new THREE.MeshStandardMaterial({roughness:0.9}),buildings.length);
  const palettes={
    cbd:[0x9db4c8,0xb8c4cc,0x8fa3b5,0xc7b299,0x7e8fa3],
    township:[0xd96c47,0xe0a458,0x7fb069,0x5b8e7d,0xf2cc8f,0xbc4749,0x8ecae6,0xe9c46a],
    industrial:[0xa8a29e,0x9c8f7d,0x8d99ae,0xb5b0a1],
    suburban:[0xf1e3c8,0xe6ccb2,0xffffff,0xf5d5a0,0xd9c7a7,0xc9ada7],
  };
  buildings.forEach((b,i)=>{ dummy.position.set(b.x,0,b.z); dummy.rotation.set(0,b.rot,0); dummy.scale.set(b.w,b.h,b.d); dummy.updateMatrix(); bMesh.setMatrixAt(i,dummy.matrix);
    const pal=palettes[b.district]; bMesh.setColorAt(i,new THREE.Color(pal[Math.floor(rnd()*pal.length)]));
    dummy.position.set(b.x,b.h,b.z); dummy.scale.set(b.w*1.25,b.h*0.22+2,b.d*1.25); dummy.updateMatrix(); roofMesh.setMatrixAt(i,dummy.matrix);
    roofMesh.setColorAt(i,new THREE.Color(b.district==='township'?[0x8d0801,0x6a040f,0x370617][Math.floor(rnd()*3)]: b.district==='cbd'?0x495057:0x7f4f24));
    addColliders(b.x,b.z,Math.max(b.w,b.d),Math.max(b.w,b.d));
  });
  scene.add(bMesh); scene.add(roofMesh); worldBits.colliders=colliders;

  // Trees (instanced trunk+canopy merged via two instanced meshes)
  const trees=scatter(700,()=>({x:-1200+rnd()*2400,z:-1200+rnd()*2400,clear:14}));
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25,0.4,3,5),new THREE.MeshStandardMaterial({color:0x6b4226,roughness:1}),trees.length);
  const canopy=new THREE.InstancedMesh(new THREE.SphereGeometry(2.6,7,6),new THREE.MeshStandardMaterial({color:0x4a7038,roughness:1}),trees.length);
  trees.forEach((t,i)=>{ dummy.rotation.set(0,rnd()*Math.PI,0); dummy.position.set(t.x,1.5,t.z); dummy.scale.set(1,1,1); dummy.updateMatrix(); trunk.setMatrixAt(i,dummy.matrix);
    dummy.position.set(t.x,4.4,t.z); const s=0.7+rnd()*0.9; dummy.scale.set(s,s*0.8,s); dummy.updateMatrix(); canopy.setMatrixAt(i,dummy.matrix); });
  canopy.castShadow=true; scene.add(trunk,canopy);

  // Streetlights along roads (instanced poles + lamp heads emissive at night)
  const lampPts=[];
  for(const [a,b] of edges){ const A=graph[a],B=graph[b]; if(!A||!B) continue; const len=dist(A,B); const n=Math.floor(len/90);
    for(let i=1;i<n;i++){ const t=i/n; lampPts.push({x:A.x+(B.x-A.x)*t+8,z:A.z+(B.z-A.z)*t}); } }
  const poleMesh=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12,0.18,6,5),new THREE.MeshStandardMaterial({color:0x555f66,roughness:0.6,metalness:0.5}),lampPts.length);
  const lampMat=new THREE.MeshStandardMaterial({color:0xffd98a,emissive:0x000000});
  const lampMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.45,8,6),lampMat,lampPts.length);
  lampPts.slice(0,4000).forEach((p,i)=>{ dummy.rotation.set(0,0,0); dummy.position.set(p.x,3,p.z); dummy.scale.set(1,1,1); dummy.updateMatrix(); poleMesh.setMatrixAt(i%poleMesh.count,dummy.matrix); dummy.position.set(p.x,6.1,p.z); dummy.updateMatrix(); lampMesh.setMatrixAt(i%lampMesh.count,dummy.matrix); });
  scene.add(poleMesh,lampMesh); worldBits.lampMaterial=lampMat;

  // --- Signs, taxi ranks, petrol stations, traffic lights ---
  function signPlane(text,sub,w=18,h=5,bg='#0b6e2f',fg='#fff'){
    const tex=canvasTexture(512,144,(g,cw,ch)=>{ g.fillStyle=bg; g.fillRect(0,0,cw,ch); g.fillStyle=fg; g.textAlign='center'; g.font='bold 52px Arial'; g.fillText(text,cw/2,62); g.font='28px Arial'; g.fillText(sub,cw/2,108); });
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
    return m;
  }
  for(const p of Object.values(PLACES)){
    const s=signPlane(p.name, p.district==='cbd'?'GAUTENG':p.district.toUpperCase()+' • SOUTH AFRICA',22,6, p.district==='township'?'#b45309':'#14532d');
    s.position.set(p.x+16,8,p.z-14); s.rotation.y=Math.atan2(p.x,p.z); scene.add(s); worldBits.signs.push(s);
    // Rank for every named place
    const rank={placeId:p.id,name:p.name,x:p.x+14,z:p.z+16};
    const canopyM=new THREE.Mesh(new THREE.BoxGeometry(26,0.5,14),new THREE.MeshStandardMaterial({color:0xfacc15,roughness:0.7}));
    canopyM.position.set(rank.x,5.2,rank.z); canopyM.castShadow=true; scene.add(canopyM);
    for(const [dx,dz] of [[-11,-6],[11,-6],[-11,6],[11,6]]){ const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.25,0.25,5.2,6),new THREE.MeshStandardMaterial({color:0x374151})); pole.position.set(rank.x+dx,2.6,rank.z+dz); scene.add(pole); }
    const rs=signPlane('TAXI RANK',p.name+' • ROUTES',20,4.5,'#111827','#facc15'); rs.position.set(rank.x,6.4,rank.z-7.2); scene.add(rs);
    const bench=new THREE.Mesh(new THREE.BoxGeometry(18,0.6,2),new THREE.MeshStandardMaterial({color:0x92400e})); bench.position.set(rank.x,0.8,rank.z+3); scene.add(bench);
    worldBits.ranks.push(rank); addColliders(rank.x,rank.z,4,4);
  }
  const petrolDefs=[['joburg',-40],['germiston',30],['soweto',20],['pretoria',-30],['tembisa',10],['sandton',15],['katlehong',-15]];
  for(const [pid,off] of petrolDefs){ const p=PLACES[pid]; const x=p.x+off,z=p.z-30;
    const can=new THREE.Mesh(new THREE.BoxGeometry(20,0.6,12),new THREE.MeshStandardMaterial({color:0xdc2626,roughness:0.6})); can.position.set(x,5,z); can.castShadow=true; scene.add(can);
    const ps=signPlane('PETROL ⛽','OPEN 24H • DIESEL • LPG',18,4,'#dc2626'); ps.position.set(x,6.8,z-6.2); scene.add(ps);
    for(let i=-1;i<=1;i++){ const pump=new THREE.Mesh(new THREE.BoxGeometry(1.2,2.4,0.9),new THREE.MeshStandardMaterial({color:0xef4444,roughness:0.4,metalness:0.3})); pump.position.set(x+i*6,1.2,z); pump.castShadow=true; scene.add(pump); addColliders(x+i*6,z,1.6,1.2); }
    for(const [dx,dz] of [[-9,-5],[9,-5],[-9,5],[9,5]]){ const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.25,0.25,5,6),new THREE.MeshStandardMaterial({color:0x374151})); pole.position.set(x+dx,2.5,z+dz); scene.add(pole); }
    worldBits.petrols.push({placeId:pid,name:p.name+' Petrol',x,z}); }
  // Traffic lights at selected intersections
  const tlNodes=['joburg','germiston','soweto','pretoria','tembisa','sandton','g_0_0','g_-200_-200','g_200_200','g_-400_200','g_0_-400'];
  tlNodes.forEach((nid,ti)=>{ const n=graph[nid]; if(!n) return;
    const group=new THREE.Group(); group.position.set(n.x+9,0,n.z+9);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.22,6.4,6),new THREE.MeshStandardMaterial({color:0x1f2937})); pole.position.y=3.2; group.add(pole);
    const box=new THREE.Mesh(new THREE.BoxGeometry(1,2.6,0.5),new THREE.MeshStandardMaterial({color:0x111827})); box.position.y=6.4; group.add(box);
    const cols=[0xff2222,0xffaa00,0x22ff44]; const lamps=cols.map((c,i)=>{ const l=new THREE.Mesh(new THREE.SphereGeometry(0.3,8,8),new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:0})); l.position.set(0,7.3-i*0.85,0.3); group.add(l); return l; });
    scene.add(group); worldBits.trafficLights.push({nodeId:nid,x:n.x,z:n.z,lamps,phase:(ti%4),group});
  });
  // Speed camera poles on highway
  worldBits.cameras=[{x:-180,z:-260,limitKmh:100},{x:180,z:-760,limitKmh:100},{x:-470,z:120,limitKmh:80}];
  for(const cam of worldBits.cameras){ const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.25,7,6),new THREE.MeshStandardMaterial({color:0xf3f4f6})); pole.position.set(cam.x,3.5,cam.z); const box=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.6,0.6),new THREE.MeshStandardMaterial({color:0xfacc15})); box.position.set(cam.x,6.8,cam.z); scene.add(pole,box); }
  // Roadblock cones on Joburg→Pretoria highway
  worldBits.roadblock={x:-30,z:-300};
  for(let i=0;i<8;i++){ const cone=new THREE.Mesh(new THREE.ConeGeometry(0.55,1.3,8),new THREE.MeshStandardMaterial({color:0xf97316})); cone.position.set(worldBits.roadblock.x-7+i*2,0.65,worldBits.roadblock.z); scene.add(cone); }
  return {world,...worldBits};
}
