import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { buildWorld, PLACES, ROUTES, nearestRoadSurface, nearestRoadInfo, nearestNode, distToSegment, curvePoints } from './world.js';
import { buildVehicleMesh, buildTrainMesh, buildCabinInterior, buildAnimalMesh, buildAircraftMesh, VEHICLES } from './vehicles.js';
import { TrafficCar, Pedestrian, Bicycle, AudioEngine, makePerson, animatePerson, animateSeated, lightState, lightStateInfo, nearestNodeFor, normAngle, PHRASES } from './systems.js';
import { provinceAt, weatherWeights, temperatureFor, greetingFor, monthOfDay } from './regions.js';
import { demandLevel, demandLabel, rankFee, waitingCount, marshalLine, repChange, HAWKERS, LUGGAGE, commuterKind, luggageFor, loadshedding, fuelPrice, FUEL_GRADES, wrongFuel, SHOP_GOODS, routePermit, isRouteUnlocked, schoolTerm, publicHoliday, disruption, queueJump, passengerPatience, stationIncome, stationStockNeed } from './ranks.js';
import { PERSONALITIES, CAUSES, causeFor, comfortDelta, comfortComment, faultReason, repairQuote, towCost, loanOffer, recordEvent } from './drivefeel.js';
import { pathRealKm, fareForKm, fuelForKm, rangeKm, etaHours, fatigueAfter, waypointsFor, SCALE_NOTE, anchoredForRoute } from './scale.js';
import { shouldShift, newOrigin, shiftDelta, toRender } from './origin.js';
import { gradeAt, gradedExposure } from './grading.js';
import { shortestPath, twoLevelPath, insideStopBox, resolveOverlaps, probeDistance, pathLengthKm, fareForDistanceKm, fuelCost, fineForOffence, satisfactionScore, careerForXp, satOBB, circleOBB, colliderIndexFor, resolvePointOBB } from './logic.js';
import { loadSave, storeSave, clearSave } from './save.js';
import { seededRandom } from './logic.js';

const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Framerate-independent smoothing: the same feel at 30, 60 or 144 fps.
const expDamp=(cur,tgt,k,dt)=>cur+(tgt-cur)*(1-Math.exp(-k*dt));
// Same, but along the shortest arc for angles.
const dampAngle=(cur,tgt,k,dt)=>cur+normAngle(tgt-cur)*(1-Math.exp(-k*dt));
const fmtR=n=>'R'+Math.round(n).toLocaleString('en-ZA');
window.lucide?.createIcons?.();

let S=loadSave(); // save state
if(!S.seenIntro&&(S.xp>0||S.trips>0)) S.seenIntro=true; // existing drivers skip the origin intro
if(!S.settings.trafficV2){ S.settings.trafficV2=24; if((S.settings.traffic||0)<24) S.settings.traffic=24; }
if(!S.settings.trafficV3){ S.settings.trafficV3=36; if((S.settings.traffic||0)<36) S.settings.traffic=36; } // busier streets (was trafficV2=24)
if(!S.settings.trafficV4){ S.settings.trafficV4=50; if((S.settings.traffic||0)>120) S.settings.traffic=50; } // SA-class volumes: freeways/arterials carry most traffic (was V3=36)
let audio=new AudioEngine(); audio.muted=!!S.settings.muted; audio.soundBoost=!!S.soundSystem;
let scene,camera,renderer,sun,hemi,worldData,world=null,worldRoot=null,worldOrigin={x:0,z:0};
let playerVehicle=null, playerMesh=null, onFootPerson=null;
let inVehicle=true, vehicleState={speed:0,steering:0,heading:0,throttle:0,brakeLight:false};
let keys={}, touch={};
let camMode=S.settings.camera||0, camOrbit={yaw:0,pitch:0.32,dist:13}, dragging=false,lastMouse={x:0,y:0};
// Dashboard head rig: spring-smoothed lurch/lean/bounce from the physics plus free look.
const dashMotion={fwd:0,fwdV:0,side:0,sideV:0,vert:0,vertV:0,prevSpeed:0,prevHeading:0,lookYaw:0,lookPitch:0,lookYawT:0,lookPitchT:0};
// Smoothed driver inputs: keyboard is binary, so ramp steering in over ~0.2s and out faster;
// throttle/brake ramp too. Shared by both handling modes so keyboard players don't spin out.
const driveInput={steer:0,throttle:0,brake:0};
const ramp=(cur,tgt,upRate,downRate,dt)=>{ const r=tgt>cur?upRate:downRate; return cur+clamp(tgt-cur,-r*dt,r*dt); };
// Handling presets: one table drives grip, assists, damage and steering smoothing. No pile of sliders.
const HANDLING_PRESETS={
  casual:   {grip:1.20, assist:0.9, damage:0.5, physics:false, label:'Casual — forgiving, stable, easy control'},
  standard: {grip:1.00, assist:0.25, damage:1.0, physics:false, label:'Standard — balanced, controlled handling'},
  realistic:{grip:0.97, assist:0, damage:1.3, physics:true, label:'Realistic — per-wheel tyre model, no assists'}
};
const preset=()=>HANDLING_PRESETS[S.settings.handling]||HANDLING_PRESETS.standard;
let traffic=[], policeCars=[], peds=[], rankPeds=[], bikes=[], marshals=[], parkedMeshes=[], hailers=[], trains=[], activeCauses=[], comfort=100, telemetry={enabled:false,events:[]};
let farePasses=[], chatterAt=0, marshalSayAt=0, autoBoardAt=0, ignition=true;
let trafficLightsState=[], elapsed=0, clock=S.clock||8, day=S.day||1;
S.settings.weather='auto'; // weather is always automatic (migrates any old manual save)
let weather={mode:'auto',current:'sunny',prev:'sunny',mix:1,timer:25,wet:false};
let rainPoints=null, clouds=[], cloudMatRef=null, dustPoints=null, dustData=null, dustAcc=0, lightningTimer=0, lightningFlash=0;
let rainRipples=null, rippleData=[], cloudShadows=[], birdData=[], flockStates=[], bagData=[], ambientBagMat=null;
let animalData=[], aircraftData=[];
let skidMesh=null, skidIdx=0, skidDist=0;
let cabin=null, cabinFor=null, mirrorRT=null, mirrorCam=null, mirrorFrame=0;
let doorMesh=null, doorOpen=0, doorManual=0, gpsAt=0, tiltSteer=0, prevIgnition=false, lampCheckAt=-99, engineTemp=0.12, parkAt=0, parkDist=99, parkBeepAt=0;
let physicsRig=null, physicsInitTried=false, physDebugOn=false;
let rainGlass=null, rainGlassMat=null, heatEffectRef=null, fireSmoke=null, fireData=[], fireEmitters=[], fireAcc=0;
let coldStartAt=-99;
let envTex=null, skyDome=null, skyUniforms=null;
let composer=null, postfxWanted=false;
let perfLevel=0, perfFrames=0, perfTime=0, lastPerfNow=0, visTimer=0;
let shift=null, customDest=null;
let gpsPath=null,gpsIdx=0,gpsDestId=null;
let finesCooldown={}, cameraCooldown={};
let stats={collisions:0,harshBrakes:0,speedingSecs:0,shiftStart:0,overloadFined:false,freewaySlowT:0};
let promptText='';
let built=false, playing=false, paused=false;
let lastHarshCheck=0, lastSpeed=0, sirenAlt=0, sirenTimer=0;
let dispatchLog=[];
const tmpV=new THREE.Vector3();

let gameSpeed=Number(S.settings.gameSpeed??1); if(![1,2,4].includes(gameSpeed)) gameSpeed=1; // never restore a paused simulation (0): on load it looks like a frozen, stuck game
let simElapsed=0, overlayMode=S.settings.overlay||'off', pipOn=!!S.settings.pip;
let logExpanded=false, inspectables=[], inspectorTarget=null, focusTarget=null, hoverInfo=null;
let mouseNDC={x:0,y:0}, mouseClient={x:0,y:0}, mouseMovedAt=0, downInfo=null;
let demandSprites=[], destBeacon=null, ghostPin=null, pipCam=null;
let hitStop=0, shakeAmp=0, prevWallet=S.wallet, refuelChannel=null, fuelAttendant=null, tipWindow=0, leavingPax=[], hornEvent={x:0,z:0,at:-99}, lastHonkBack=0;
let smokePoints=null, smokeData=null, smokeAcc=0;
let mpWs=null, mpPeers=new Map(), mpTimer=0;
function initMultiplayer(){
  try{ const qs=new URLSearchParams(location.search); const room=qs.get('room'), wsBase=qs.get('ws'); if(!room||!wsBase||!built) return;
    mpWs=new WebSocket(wsBase.replace(/\/$/,'')+'/room/'+encodeURIComponent(room));
    mpWs.onmessage=(e)=>{ try{ const m=JSON.parse(e.data); if(m.type!=='peer'||!m.id) return;
      let peer=mpPeers.get(m.id);
      if(!peer){ const mesh=buildVehicleMesh(THREE,'quantum',{color:0x38bdf8,plain:true,envMap:envTex}); worldRoot.add(mesh); peer={mesh,tx:m.x,tz:m.z,th:m.heading||0}; mpPeers.set(m.id,peer); logDispatch('Another driver joined the room','good'); }
      peer.tx=m.x; peer.tz=m.z; peer.th=m.heading||0; }catch(err){} };
    mpWs.onopen=()=>{ logDispatch('Multiplayer room joined: '+room,'good'); toast('Multiplayer room joined — other drivers will appear as blue taxis.'); };
    mpWs.onerror=()=>{ logDispatch('Multiplayer connection failed','alert'); };
  }catch(err){ console.error('mp',err); }
}
let padInput={up:false,down:false,left:false,right:false,hand:false}, padPrev={};
// Phone tilt steering is opt-in: only subscribe to the orientation sensor when the
// tilt control is actually selected (the sensor API is deprecated for unused pages).
let tiltBound=false;
function bindTilt(){ if(tiltBound) return; tiltBound=true;
  addEventListener('deviceorientation',e=>{ if(e.gamma!=null) tiltSteer=clamp(e.gamma/40,-1,1); }); }
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function floatText(txt,cls='good'){ if(reducedMotion) return; const el=document.createElement('div'); el.className='float-item '+cls; el.textContent=txt; $('floatLayer')?.appendChild(el); setTimeout(()=>el.remove(),1550); }
function pulseMoney(deny=false){ const chip=document.querySelector('.hud-chip.money'); if(!chip) return; chip.classList.remove('pulse','deny'); void chip.offsetWidth; chip.classList.add(deny?'deny':'pulse'); setTimeout(()=>chip.classList.remove('pulse','deny'),400); }
function flashHit(){ if(reducedMotion) return; const f=$('hitFlash'); if(!f) return; f.classList.add('show'); setTimeout(()=>f.classList.remove('show'),130); }
function spawnConfetti(){ if(reducedMotion) return; const layer=$('confettiLayer'); if(!layer) return; const cols=['#facc15','#22c55e','#38bdf8','#f472b6','#fb923c','#fff'];
  for(let i=0;i<46;i++){ const s=document.createElement('span'); s.className='confetti'; s.style.left=(Math.random()*90-45)+'px'; s.style.top='0px'; s.style.background=cols[i%cols.length]; s.style.setProperty('--drift',(Math.random()*320-160)+'px'); s.style.animationDelay=(Math.random()*0.25)+'s'; layer.appendChild(s); setTimeout(()=>s.remove(),2400); } }
function showLevelUp(lvl){ $('levelUpTitle').textContent='Level '+lvl.level+' — '+lvl.title+'!'; $('levelUpSub').textContent='Career XP '+S.xp.toLocaleString()+(lvl.next?` • ${lvl.next.xp-S.xp} XP to ${lvl.next.title}`:' • top rank reached'); const el=$('levelUp'); el.classList.remove('hidden'); spawnConfetti(); audio.cash(); setTimeout(()=>audio.beep(1318,0.3,'sine',0.16),180); clearTimeout(el._h); el._h=setTimeout(()=>el.classList.add('hidden'),3200); logDispatch('Level up: '+lvl.title,'good'); }
const OVERLAYS=['off','traffic','demand','police','weather'];
function toast(msg,ms=3800){ const t=$('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),ms); logDispatch(msg); }
function logDispatch(m,sev='info'){ dispatchLog.unshift({t:new Date().toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit'}),msg:m,sev}); dispatchLog=dispatchLog.slice(0,40); renderLog(); }
function renderLog(){ const el=$('dispatchList'); if(!el) return; const list=logExpanded?dispatchLog:dispatchLog.slice(0,1);
  el.innerHTML=list.map(e=>`<div class="log-item ${e.sev==='info'?'':e.sev}">${e.t} — ${e.msg}</div>`).join('')||'<span style="color:#64748b">No events yet</span>';
  const tg=$('btnLogToggle'); if(tg) tg.classList.toggle('rot',logExpanded); }
function setGameSpeed(v,silent=false){ gameSpeed=[0,1,2,4].includes(v)?v:1; S.settings.gameSpeed=gameSpeed;
  document.querySelectorAll('.tc-btn').forEach(b=>b.classList.toggle('active',Number(b.dataset.tc)===gameSpeed));
  if(!silent){ toast(gameSpeed===0?'Simulation paused (world frozen — press play or key 2)':`Simulation speed x${gameSpeed}`); saveGame(true); } }
function demandScore(place){
  const h=clock; let s={township:7,suburban:4,cbd:6,industrial:2}[place.district]||4;
  const morning=Math.exp(-((h-7.5)**2)/3), evening=Math.exp(-((h-17.5)**2)/4), midday=Math.exp(-((h-12.5)**2)/10);
  if(place.district==='township') s+=morning*7+evening*2+midday*3;
  else if(place.district==='cbd') s+=morning*3+evening*7+midday*2;
  else if(place.district==='suburban') s+=evening*5+morning*2+midday*3;
  if(shift&&shift.route.from===place.id) s+=5;
  return Math.max(1,Math.round(s));
}
function speech(text){ const b=$('speechBubble'); b.textContent=' '+text; b.classList.remove('hidden'); clearTimeout(b._h); b._h=setTimeout(()=>b.classList.add('hidden'),4200); }
function randomPhrase(){ return PHRASES[Math.floor(Math.random()*PHRASES.length)]; }
function saveGame(silent=false){ S.pos={x:playerVehicle?playerVehicle.position.x:S.pos.x,z:playerVehicle?playerVehicle.position.z:S.pos.z,heading:vehicleState.heading}; S.clock=clock; S.day=day; S.settings.camera=camMode; storeSave(S); if(!silent) toast('Progress saved — wallet '+fmtR(S.wallet)); refreshMenuSaveLine(); }
function refreshMenuSaveLine(){ const c=careerForXp(S.xp); $('menuSaveLine').textContent=`${c.title} • ${fmtR(S.wallet)} • ${S.trips} trips • ${S.owned.length} vehicle(s) owned • Day ${S.day}`; }
refreshMenuSaveLine();

// ---------- Modals ----------
function openModal(id){ $(id).classList.remove('hidden'); paused=true; } // a full-screen panel always freezes the sim
const MODAL_IDS=['routeModal','garageModal','careerModal','bizModal','mapModal','settingsModal','creditsModal','pauseModal','introModal'];
function closeModal(id){ $(id).classList.add('hidden');
  if(!MODAL_IDS.some(m=>$(m)&&!$(m).classList.contains('hidden'))) paused=false; }
function closeAllModals(){ ['routeModal','garageModal','careerModal','bizModal','mapModal','settingsModal','creditsModal','pauseModal','introModal'].forEach(id=>$(id).classList.add('hidden')); paused=false; }
const INTRO_PANELS=[
  {title:'The Keys', text:`Last month, your friend Thabo's uncle — <b>Sipho "Mkhulu" Mavuso</b> — retired after twenty-three years on the Joburg–Tembisa road. The rank still calls him Mkhulu. Your whole childhood, you helped him load parcels at the rank and dreamed about it from the back seat.`},
  {title:'An Inheritance', text:`Before he handed in his rank card, Mkhulu left a note with Thabo and a set of keys: <i>"The white HiAce goes to the kid who always helped me load. Tell him the rank never sleeps — and neither does opportunity."</i><br><br>The taxi is yours now: <b>Toyota HiAce Ses'fikile</b>, white as it always was, tank half-full, papers in order. No rental. No boss. Just you, the queue, and the long road.`},
  {title:'Your Road', text:`Work the ranks. Look after your passengers. Mind the traffic cops — they remember every taxi by name. Pay for fuel, tyres and repairs, and grow Mkhulu's one white taxi into a fleet worthy of his name.<br><br><b>Welcome to Mageza.</b>`},
];
let introIdx=0;
function showIntroPanel(){ const p=INTRO_PANELS[introIdx]; $('introTitle').textContent=p.title; $('introText').innerHTML=p.text; $('btnIntroNext').textContent=introIdx>=INTRO_PANELS.length-1?'Take the keys':'Continue'; }
function openIntro(){ introIdx=0; showIntroPanel(); openModal('introModal'); }

// ---------- Career / Garage UI ----------
const BIZ_DEFS=[
  {id:'spaza',name:'Kasi Mini Market franchise',desc:'Neighbourhood spaza shop — steady daily takings',price:85000,income:400},
  {id:'tavern',name:'Soweto Gold Tavern',desc:'Shebeen with outdoor seating — busy evenings',price:250000,income:1200},
  {id:'house',name:'Soweto family house',desc:'Your own home base — reputation +2/day, pride of the street',price:450000,income:0},
  {id:'mallunit',name:'Mall retail unit',desc:'Food-court unit in a shopping centre',price:950000,income:1800},
  {id:'petrol',name:'Petrol station',desc:'Fuel island + shop — drivers always need petrol',price:1200000,income:4000},
];
function renderBiz(){ $('bizMoney').textContent=fmtR(S.wallet);
  $('bizList').innerHTML=BIZ_DEFS.map(b=>{ const owned=S.businesses.includes(b.id);
    return `<div class="veh-item"><div><b>${b.name}${owned?' • OWNED':''}</b><span>${b.desc} • ${b.income?fmtR(b.income)+'/day':''} • ${owned?'<b style="color:#4ade80">Earning daily</b>':fmtR(b.price)}</span></div>${owned?'<span style="color:#94a3b8">Active</span>':`<button class="btn primary" data-biz="${b.id}">Buy ${fmtR(b.price)}</button>`}</div>`; }).join('');
  $('bizList').querySelectorAll('[data-biz]').forEach(btn=>btn.onclick=()=>buyBiz(btn.dataset.biz));
  const sm=$('stationManage'); if(!sm) return;
  if(S.businesses.includes('petrol')){
    const st=S.station||(S.station={attendants:1,price:24.5,stock:100});
    const income=stationIncome({attendants:st.attendants,price:st.price,stock:st.stock,owned:true});
    sm.classList.remove('hidden');
    sm.innerHTML=`<h3><i data-lucide="fuel"></i> Your MAGEZA Fuel station</h3>
      <div class="stat"><span>Daily takings</span><b>≈ ${fmtR(income)}</b></div>
      <div class="stat"><span>Attendants</span><b>${st.attendants} <button class="mini-btn" id="stHire">Hire R800</button></b></div>
      <div class="stat"><span>Price / litre</span><b>R${st.price.toFixed(2)} <button class="mini-btn" id="stPrice">+R1</button></b></div>
      <div class="stat"><span>Stock</span><b>${Math.round(st.stock)} L <button class="mini-btn" id="stRestock">Restock R2000</button></b></div>`;
    sm.querySelector('#stHire').onclick=()=>{ if(S.wallet<800) return; S.wallet-=800; st.attendants++; saveGame(true); renderBiz(); };
    sm.querySelector('#stPrice').onclick=()=>{ st.price=Math.min(35,st.price+1); saveGame(true); renderBiz(); };
    sm.querySelector('#stRestock').onclick=()=>{ if(S.wallet<2000) return; S.wallet-=2000; st.stock=Math.min(1000,st.stock+stationStockNeed()); saveGame(true); renderBiz(); };
    window.lucide?.createIcons?.();
  } else sm.classList.add('hidden'); }
function buyBiz(id){ const b=BIZ_DEFS.find(x=>x.id===id); if(!b||S.businesses.includes(id)) return;
  if(S.wallet<b.price){ pulseMoney(true); toast(`Not enough for ${b.name} — need ${fmtR(b.price-S.wallet)} more.`); return; }
  S.wallet-=b.price; S.businesses.push(id); audio.cash(); spawnConfetti();
  toast(`Purchased ${b.name}! ${b.income?fmtR(b.income)+' paid into your wallet every day.':b.desc}`); logDispatch('Bought '+b.name,'good'); saveGame(true); renderBiz(); }
function applyBusinessIncome(){ let inc=0; for(const id of S.businesses){ const d=BIZ_DEFS.find(b=>b.id===id); if(d) inc+=d.income||0; }
  if(S.businesses.includes('petrol')&&S.station){ const st=S.station;
    inc+=stationIncome({attendants:st.attendants,price:st.price,stock:st.stock,owned:true});
    st.stock=Math.max(0,st.stock-stationStockNeed()); }
  if(S.businesses.includes('house')) S.reputation=clamp(S.reputation+2,0,100);
  if(inc>0){ S.wallet+=inc; toast(`Business takings: +${fmtR(inc)} paid into your wallet`); logDispatch(`Business income +${fmtR(inc)}`,'good'); } }
function renderCareer(){ const c=careerForXp(S.xp); const prog=c.next?Math.round((S.xp-c.xp)/(c.next.xp-c.xp)*100):100;
  $('careerBody').innerHTML=`
   <div class="stat"><span>Career level</span><b>${c.level}. ${c.title}</b></div>
   <div class="stat"><span>Experience</span><b>${S.xp.toLocaleString()} XP ${c.next?`(${c.next.xp-S.xp} to ${c.next.title})`:''}</b></div>
   <div class="obj-bar"><div style="height:100%;width:${prog}%;background:#22c55e"></div></div>
   <div class="stat"><span>Wallet</span><b>${fmtR(S.wallet)}</b></div>
   <div class="stat"><span>Lifetime earnings</span><b>${fmtR(S.earnings)}</b></div>
   <div class="stat"><span>Trips completed</span><b>${S.trips}</b></div>
   <div class="stat"><span>Fines paid</span><b>${fmtR(S.fines)} (${S.fineCount||0})</b></div>
   <div class="stat"><span>Reputation</span><b>${Math.round(S.reputation)} / 100</b></div>
   <div class="stat"><span>Employment</span><b>${ownsTaxi()?(S.inheritedHiAce?'Owner — inherited HiAce from Uncle Sipho':'Taxi owner'):'Employee — rented taxi (R180/shift)'}</b></div>
   <div class="stat"><span>Businesses owned</span><b>${S.businesses.length?S.businesses.map(id=>BIZ_DEFS.find(b=>b.id===id)?.name||id).join(', '):'None yet'}</b></div>
   <div class="stat"><span>Regular passengers</span><b>${Object.keys(S.relationships||{}).length} know your name</b></div>
   <div class="stat"><span>Vehicles owned</span><b>${S.owned.length?S.owned.map(id=>VEHICLES[id]?.short||id).join(', '):'None — driving a rental'}</b></div>
   <p style="color:#94a3b8;line-height:1.55">Levels: Employee → Independent Driver (500 XP) → Taxi Owner (2,000) → Multiple Taxi Owner (6,000) → Business Operator (15,000) → Transport Company Owner (40,000). Earn XP per satisfied passenger.</p>`;
}
const PAINTS=[['White',0xf5f5f4],['Silver',0xc0c4cc],['Black',0x17191d],['Red',0xdc2626],['Blue',0x2563eb],['Gold',0xfacc15],['Orange',0xf97316],['Green',0x16a34a],['Purple',0x7c3aed],['Pink',0xec4899]];
function isRental(){ return !S.owned.includes(S.vehicle); }
function ownsTaxi(){ return S.owned.some(id=>VEHICLES[id]?.kind==='minibus'); }
const VEHICLE_SCALE=1.12; // a touch larger so the taxi has presence on the road
function playerVehicleOpts(){ const spec=VEHICLES[S.vehicle]; return {envMap:envTex, color:(S.colorFor===S.vehicle?S.vehicleColor:spec.color), rimStyle:S.rimStyle, trimColor:S.trimColor, association:S.association}; }
function sizePlayerVehicle(v){ if(v) v.scale.setScalar(VEHICLE_SCALE); return v; }
function rebuildPlayerVehicle(){ if(!playerVehicle||!built) return; const p=playerVehicle.position.clone(), h=vehicleState.heading, sp=vehicleState.speed;
  const onboardPax=shift?shift.passengers.filter(q=>q.state==='onboard'&&q.seatIdx!==undefined):[];
  for(const q of onboardPax){ if(q.seatMesh){ q.seatMesh.parent?.remove(q.seatMesh); q.seatMesh=null; } }
  farePasses=[];
  _glassKey=''; scene.remove(playerVehicle); playerVehicle=sizePlayerVehicle(buildVehicleMesh(THREE,S.vehicle,playerVehicleOpts())); playerVehicle.position.copy(p); playerVehicle.rotation.y=h; worldRoot.add(playerVehicle); vehicleState.speed=sp; setupHeadlights(); registerVehicleInspector(playerVehicle,{player:true}); if(delivery) attachParcel();
  const layout=seatLayout(); for(const q of onboardPax){ const s=layout[q.seatIdx]; if(s){ q.seat=s; q.seatMesh=makeSeatedPassenger(q,s); } }
  ensureCabin(); dropPhysics(); if(preset().physics) ensurePhysics(); }
function syncCustomiseUI(){
  $('setRim').value=S.rimStyle||'modern'; $('setTrim').value=(S.trimColor??0x14181d).toString(16).padStart(6,'0'); $('setAssoc').value=S.association||'MAGEZA UNITED';
  const sw=$('swatches'); if(sw){ sw.innerHTML=PAINTS.map(([nm,hex])=>`<button class="swatch ${S.colorFor===S.vehicle&&S.vehicleColor===hex?'on':''}" data-paint="${hex}" title="${nm}" style="background:#${hex.toString(16).padStart(6,'0')}"></button>`).join('');
    sw.querySelectorAll('[data-paint]').forEach(b=>b.onclick=()=>{ S.vehicleColor=parseInt(b.dataset.paint); S.colorFor=S.vehicle; rebuildPlayerVehicle(); syncCustomiseUI(); saveGame(true); toast('Paintwork updated'); }); }
  const bs=$('btnSound'); if(bs) bs.textContent=S.soundSystem?'Sound system installed — bass boosted':'Install sound system — R8,000';
}
function renderGarage(){
  $('garageMoney').textContent=fmtR(S.wallet);
  $('garageList').innerHTML=Object.values(VEHICLES).map(v=>{
    const owned=S.owned.includes(v.id), active=S.vehicle===v.id;
    const note= v.note || (v.kind==='minibus'?`${v.seats}-seater minibus • rank workhorse`: v.kind==='bakkie'?'Bakkie • gravel hero': v.kind==='police'?'NPC enforcement demo/owned only via garage events': v.kind==='bus'?'Township bus • 40 pax (playable)': v.kind==='truck'?'Delivery truck': 'Family hatch/sedan');
    const action=v.id==='police'?'<span style="color:#94a3b8">Metro fleet</span>': owned?`<button class="btn" data-sel="${v.id}" ${active?'disabled':''}>${active?'In use':'Select'}</button>`: v.id==='quantum'?`<button class="btn" data-rent="quantum">Rent R180/shift</button>`:`<button class="btn primary" data-buy="${v.id}">Buy ${fmtR(v.price)}</button>`;
    return `<div class="veh-item"><div><b>${v.name}${active?' • CURRENT':''}</b><span>${note} • ${v.seats} seats • Top ${v.topKmh} km/h • ${owned?'<b style="color:#4ade80">Owned</b>':(v.id==='quantum'?'Rental taxi':fmtR(v.price))}</span></div>
    ${action}</div>`;
  }).join('');
  $('garageList').querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>buyVehicle(b.dataset.buy));
  $('garageList').querySelectorAll('[data-sel]').forEach(b=>b.onclick=()=>selectVehicle(b.dataset.sel));
  $('garageList').querySelectorAll('[data-rent]').forEach(b=>b.onclick=()=>rentVehicle(b.dataset.rent));
  syncCustomiseUI();
}
function rentVehicle(id){ S.vehicle=id; S.vehicleColor=VEHICLES[id].color; S.colorFor=id; rebuildPlayerVehicle(); renderGarage(); saveGame(true); toast(`Rented ${VEHICLES[id].short} — R180 deducted per shift until you buy your own taxi.`); }
function buyVehicle(id){ const v=VEHICLES[id]; const hadTaxi=ownsTaxi(); if(S.wallet<v.price){ pulseMoney(true); toast(`Not enough money for ${v.short}. You need ${fmtR(v.price-S.wallet)} more — finish trips first.`); audio.beep(220,0.2); return; }
  S.wallet-=v.price; S.owned.push(id); audio.cash();
  if(!hadTaxi&&v.kind==='minibus'){ spawnConfetti(); toast(`You now own your first taxi — no more rental fees! (${v.name})`,5200); logDispatch('First taxi purchased: '+v.short,'good'); }
  else toast(`Purchased ${v.name} for ${fmtR(v.price)}!`);
  selectVehicle(id,true); }
function selectVehicle(id,announce=true){ const changed=S.vehicle!==id; S.vehicle=id;
  const diesel=VEHICLES[id].kind==='minibus'||VEHICLES[id].kind==='bus'||VEHICLES[id].kind==='truck'||VEHICLES[id].kind==='bakkie';
  if((S.settings.fuelGrade||'diesel')==='diesel'!==diesel) toast(`Fuel note: this ${VEHICLES[id].short} uses ${diesel?'diesel':'petrol'} — change the grade in Settings before refuelling.`); if(changed){ S.vehicleColor=VEHICLES[id].color; S.colorFor=id; }
  rebuildPlayerVehicle(); renderGarage(); saveGame(true); if(announce) toast('Vehicle ready: '+VEHICLES[id].name); updateCapacityLabel(); }
function repairCost(){ return Math.round((100-Math.max(0,100-S.damage)) * 22 / 10)*10; } // damage field is 0..100 accumulated; condition=100-damage
function condition(){ return clamp(100-(S.damage||0),0,100); }
function refuelCostFull(){ const need=clamp(100-S.fuel,0,100); const litres=need/100*65;
  const price=fuelPrice(day)*(FUEL_GRADES.find(g=>g.id===(S.settings.fuelGrade||'diesel'))?.mul||1);
  return {cost:Math.round(litres*price*100)/100,litres,price}; }
function doRepair(){ const c=repairCost(); if(S.damage<=0.5){ toast('Vehicle is already in good condition.'); return; } if(S.wallet<c){ toast(`Repair costs ${fmtR(c)} — you have ${fmtR(S.wallet)}.`); return; } S.wallet-=c; S.damage=0; physicsRig?.repair?.(); toast(`Fully repaired for ${fmtR(c)}. Roadworthy again.`); audio.cash(); saveGame(true); }
function doRefuel(){ const {cost,litres}=refuelCostFull(); if(S.fuel>97){ toast('Tank is already full.'); return; } if(S.wallet<cost){ toast(`Fuel needs ${fmtR(cost)} for ${litres.toFixed(0)}L — wallet ${fmtR(S.wallet)}.`); return; } S.wallet-=cost; S.fuel=100; toast(`Filled ${litres.toFixed(1)}L for ${fmtR(cost)} @ R${(cost/Math.max(0.01,litres)).toFixed(2)}/L`); audio.cash(); saveGame(true); }

// ---------- Parcel delivery jobs ----------
let delivery=null, parcelMesh=null;
function attachParcel(){ detachParcel(); if(!delivery||!playerVehicle) return; const spec=VEHICLES[S.vehicle];
  parcelMesh=new THREE.Group();
  const box=new THREE.Mesh(new THREE.BoxGeometry(0.95,0.65,0.95),new THREE.MeshStandardMaterial({color:0xb08954,roughness:0.9})); box.castShadow=true; parcelMesh.add(box);
  const tape=new THREE.Mesh(new THREE.BoxGeometry(0.97,0.67,0.18),new THREE.MeshStandardMaterial({color:0x8a6a3e,roughness:0.9})); parcelMesh.add(tape);
  const y=spec.kind==='bakkie'?1.05:(spec.kind==='car'||spec.kind==='police')?spec.h+0.42:1.25;
  parcelMesh.position.set(0,y,spec.len*0.16); playerVehicle.add(parcelMesh); }
function detachParcel(){ if(parcelMesh){ parcelMesh.parent?.remove(parcelMesh); parcelMesh=null; } }
function startDelivery(){
  if(shift){ toast('Finish your taxi shift first — drop passengers (F at destination).'); return; }
  if(delivery){ toast('Parcel already on board → '+PLACES[delivery.destId].name); return; }
  const from=nearestPlace(playerVehicle.position.x,playerVehicle.position.z);
  const opts=Object.values(PLACES).filter(p=>p.id!==from.id); const dest=opts[Math.floor(Math.random()*opts.length)];
  const km=routeKmBetween(from.id,dest.id); let pay=Math.round(180+km*38);
  const k=VEHICLES[S.vehicle].kind; if(k==='truck') pay=Math.round(pay*1.6); else if(k==='bus') pay=Math.round(pay*1.3);
  delivery={destId:dest.id,pay,km}; attachParcel(); setGps(dest.id);
  toast(`Parcel loaded → ${dest.name} (${km.toFixed(1)} km). Pay ${fmtR(pay)} on delivery.${k==='truck'?' Trucks earn +60%.':''}`);
  updateObjective(); }
function completeDelivery(){ const pay=delivery.pay, nm=PLACES[delivery.destId].name;
  S.wallet+=pay; S.earnings+=pay; S.xp+=35; detachParcel(); delivery=null; audio.cash(); pulseMoney(false);
  toast(`Delivered to ${nm} — ${fmtR(pay)} paid (+35 XP)`); logDispatch(`Delivery complete ${fmtR(pay)} → ${nm}`,'good'); saveGame(true); updateObjective(); }

// ---------- Routes ----------
function nearestPlace(x,z){ let best=null,bd=1e18; for(const p of Object.values(PLACES)){ const d=(p.x-x)**2+(p.z-z)**2; if(d<bd){bd=d;best=p;} } return best; }
function routesFrom(placeId){ return ROUTES.filter(r=>r.from===placeId); }
function renderRoutes(place){
  $('routeFrom').innerHTML=`You are at <b>${place.name}</b> rank. Pick a route — passengers will be waiting at the rank.${isRental()?`<br><span style="color:#fbbf24">Owner's taxi: R180 rental deducted per shift. Buy your own minibus in the Garage to stop the fees.</span>`:''}`;
  const list=routesFrom(place.id);
  if(!list.length){ $('routeList').innerHTML=`<p style="color:#fbbf24;padding:8px 0">No taxi routes load at ${place.name} rank yet. Drive to a rank with a route board.</p>`; $('btnFillRoute').onclick=null; return; }
  const all=list;
  let dlevel=demandLevel(place.district,clock,day);
  if(!schoolTerm(day)) dlevel*=0.8; // learner traffic disappears in holidays
  if(publicHoliday(day)) dlevel*=0.7;
  $('routeFrom').innerHTML+='<br><span style="color:#a7f3d0">Rank right now: '+demandLabel(dlevel)+' • departure fee '+fmtR(rankFee(worldData.ranks.find(r=>r.placeId===place.id)?.type||'formal',(S.rankRep||{})[place.id]??50))+'</span>';
  const dis=disruption(day,Object.keys(PLACES).indexOf(place.id)%3);
  if(dis) $('routeFrom').innerHTML+=`<br><span style="color:#f87171">${dis.label} — expect delays.</span>`;
  $('routeList').innerHTML=all.map(r=>{ const km=routeKm(r), fare=Math.round(fareForKm(km,1,100));
    const unlocked=isRouteUnlocked(r,S.xp,S.trips), permit=routePermit(r,S.association||'MAGEZA UNITED',S.xp);
    const why=!unlocked?'Unlocks at 5,000 XP / 12 trips':!permit.ok?permit.reason:'';
    return `<div class="route-item"><div><b>${r.name}</b><span>${km.toFixed(1)} km • ≈${Math.max(4,Math.round(km/28*60))} min • fare ≈ ${fmtR(fare)} per passenger${why?' • <em style="color:#fbbf24">'+why+'</em>':''}</span></div><button class="btn primary" data-route="${r.id}" ${why?'disabled':''}>${why?'Locked':'Start shift'}</button></div>`;}).join('');
  $('routeList').querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>startShift(ROUTES.find(r=>r.id===b.dataset.route)));
  $('btnFillRoute').onclick=()=>{ const r=all[0]; startShift(r); setTimeout(()=>boardAllWaiting(),150); };
}
// two-level routing: stream local streets around the origin, keep national corridors resident
function roadPath(fromId,toId){
  const A=world?.graph?.[fromId];
  if(A && world?.streamer) world.streamer.update(A.x,A.z,vehicleState.heading);
  return twoLevelPath(world.graph,world.edges,world.levels,fromId,toId,{streamer:world?.streamer});
}
function routeKm(r){ const path=roadPath(r.from,r.to); return pathRealKm(world.graph,path,world.meta,r.from,r.to,r.id)||dist(PLACES[r.from],PLACES[r.to])*0.012; }
function dist(a,b){ return Math.hypot(a.x-b.x,a.z-b.z); }
function startShift(route){
  if(!route) return;
  if(shift){ toast('A shift is already active — finish the drop-offs or press Backspace to abandon it.'); pulseMoney(true); return; }
  // Check ALL fees before deducting any, so a failed start never costs money.
  const originPlace=PLACES[route.from], rk=rankFor(route.from);
  const fee=rankFee(rk?.type||'formal',(S.rankRep||{})[route.from]??50);
  const rentFee=isRental()?180:0, totalFees=fee+rentFee;
  if(S.wallet<totalFees){ pulseMoney(true);
    toast(`Need ${fmtR(totalFees)} for the rank${rentFee?' and rental':''} fee — you have ${fmtR(S.wallet)}. Do a delivery job first.`); return; }
  if(rentFee){ S.wallet-=rentFee; S.rentalPaid=(S.rentalPaid||0)+rentFee; toast(`Rental paid ${fmtR(rentFee)} for the owner's ${VEHICLES[S.vehicle].short}`); logDispatch('Taxi rental −'+fmtR(rentFee),'alert'); }
  if(fee>0){ S.wallet-=fee; S.rentalPaid=(S.rentalPaid||0)+fee; toast(`Rank fee ${fmtR(fee)} paid — ${marshalLine(demandLevel(originPlace.district,clock,day),(S.rankRep||{})[route.from]??50)}`); }
  clearShiftMeshes();
  stats={collisions:0,harshBrakes:0,speedingSecs:0,shiftStart:elapsed,overloadFined:false,freewaySlowT:0,missedStops:0};
  S.tripKm=0; // trip meter resets each shift
  const origin=PLACES[route.from], dest=PLACES[route.to];
  const capN=capacity(); const n=waitingCount(capN,demandLevel(originPlace.district,clock,day)); const passengers=[]; // taxis wait to fill up
  const routePath=roadPath(route.from,route.to);
  const pathIdxOf={}; routePath.forEach((id,idx)=>{ pathIdxOf[id]=idx; });
  const stops=routePath.filter(id=>PLACES[id]); // places along this route, in order
  if(!stops.length||stops[0]!==route.from) stops.unshift(route.from);
  if(stops[stops.length-1]!==route.to) stops.push(route.to);
  const laterStop=fromIdx=>{ const opts=stops.filter((s,idx)=>idx>fromIdx); if(!opts.length) return route.to;
    if(Math.random()<0.55||opts.length===1) return opts[opts.length-1];
    return opts[Math.floor(Math.random()*opts.length)]; };
  const interStops=stops.slice(1,-1);
  const originCount=Math.max(2,Math.ceil(n*0.55));
  for(let i=0;i<n;i++){
    let destId=dest.id, pickupId=route.from;
    const mesh=makePerson(THREE,1000+i*37+Math.floor(Math.random()*500));
    let hailX=null,hailZ=null;
    const atStop=i>=originCount&&i%3===2&&interStops.length>0;
    const roadside=!atStop&&i>=originCount&&routePath.length>2;
    if(roadside){
      let ni=clamp(Math.floor((i+1)/(n+1)*(routePath.length-1)),1,routePath.length-2);
      const segFree=(idx)=>{ const k=[routePath[idx],routePath[idx+1]].sort().join('|'); return world.meta?.[k]?.freeway; };
      while(ni<routePath.length-2&&segFree(ni)) ni++;       // never hail from a freeway
      while(ni>1&&segFree(ni)) ni--;
      const A=world.graph[routePath[ni]], B=world.graph[routePath[ni+1]];
      const dx=B.x-A.x,dz=B.z-A.z,dl=Math.hypot(dx,dz)||1,ux=dx/dl,uz=dz/dl,nx=-uz,nz=ux;
      const ekey=[routePath[ni],routePath[ni+1]].sort().join('|');
      const off=world.surface[ekey]==='highway'?13:world.surface[ekey]==='gravel'?7:9.5;
      const side=i%2?1:-1;
      const px=A.x+nx*off*side, pz=A.z+nz*off*side;
      hailX=A.x+nx*(off-2.2)*side; hailZ=A.z+nz*(off-2.2)*side; // kerb point they step to as the taxi approaches
      { let pkIdx=0; stops.forEach((s,si)=>{ if((pathIdxOf[s]??0)<=ni) pkIdx=si; }); pickupId=stops[pkIdx]; destId=laterStop(pkIdx); }
      mesh.position.set(px,worldData?.heightAt?worldData.heightAt(px,pz):0,pz);
      mesh.rotation.y=Math.atan2(-nx*side,-nz*side); // face the road, hand up
    } else { // rank/stop queue: marshal loads by route, passengers line up 3-abreast at THEIR stop
      const qp=atStop?PLACES[stops[1+(i%interStops.length)]]:origin;
      pickupId=qp.id; destId=laterStop(stops.indexOf(qp.id));
      const rk=rankFor(qp.id); const bx=rk?rk.x:qp.x+11, bz=rk?rk.z:qp.z+9;
      // queue at THIS passenger's route bay (first-come line behind the route board)
      const bay=rk?.bays?.find(b=>b.routeId===route.id)||rk?.bays?.find(b=>b.dest===destId);
      const ax=bay?bay.x:bx-6, az=bay?bay.z:bz-5;
      const col=i%3,row=Math.floor(i/3); const qx=ax-2+col*1.6, qz=az+2+row*1.7;
      hailX=ax; hailZ=az+3; // front of the bay queue, by the marshal
      mesh.position.set(qx, worldData?.heightAt?worldData.heightAt(qx,qz):0, qz);
      mesh.rotation.y=Math.atan2(bx-qx,bz-qz);
    }
    worldRoot.add(mesh);
    attachHailSign(mesh,route);
    const kind=commuterKind(i*37+Math.floor(Math.random()*500)), lug=luggageFor(kind);
    passengers.push({id:i,name:pickName(),destId,destName:PLACES[destId].name,pickupId,state:'waiting',mesh,x:mesh.position.x,z:mesh.position.z,hailX,hailZ,fareKm:routeKmBetween(pickupId,destId),phrase:randomPhrase(),urgent:Math.random()<0.16,kind,luggage:lug.kg,boardTime:lug.board});
    { const px2=passengers[passengers.length-1]; registerPedInspector(mesh,()=>px2.state==='waiting'?('Waiting → '+px2.destName):px2.state==='onboard'?'On board your taxi':px2.state==='gone'?'Left the queue':'Delivered'); }
  }
  shift={route,passengers,origin,dest,stops,startedAt:elapsed};
  closeModal('routeModal'); paused=false; // opening the rank board paused the sim; starting the shift must resume it
  setGps(dest.id);
  { const hk=worldData.ranks.find(r=>r.placeId===route.from)?.hawkers||[]; if(hk.length) speech('Rank: '+hk.map(h=>h.label).slice(0,2).join(' & ')+' — hawkers calling around the queue.'); }
  toast(`Shift started: ${route.name}. Collect ${n} passengers — rank queue and stops along the way board automatically when you stop; everyone hops off at their own stop.`);
  const ph=passengers[0]?.phrase; if(ph) speech(`${ph.text} (${passengers[0].name})`);
  updateObjective(); saveGame(true);
}
const NAMES=['Thandi','Sipho','Ayanda','Lerato','Pieter','Naledi','Bongani','Mariam','Tshepo','Zanele','Kagiso','Annelie','Sibusiso','Fatima','Lungile','Johan','Precious','Musa'];
function pickName(){ return NAMES[Math.floor(Math.random()*NAMES.length)]; }
function intermediatePlace(route){
  // places roughly between endpoints
  const a=PLACES[route.from],b=PLACES[route.to]; let best=null,bd=1e9;
  for(const p of Object.values(PLACES)){ if(p.id===route.from||p.id===route.to) continue; const d=distToSegment(p.x,p.z,a,b); const along=((p.x-a.x)*(b.x-a.x)+(p.z-a.z)*(b.z-a.z))/(dist(a,b)||1); if(d<90&&along>45&&along<dist(a,b)-45&&d<bd){bd=d;best=p;} }
  return best;
}
const _routeKmCache=new Map();
function routeKmBetween(fromId,toId){
  if(!fromId||!toId||!world) return 0;
  const key=fromId+'|'+toId, now=elapsed, hit=_routeKmCache.get(key);
  if(hit&&now-hit.t<3&&hit.streamerKey===world.streamer?.active?.size) return hit.km;
  const path=roadPath(fromId,toId);
  const km=pathRealKm(world.graph,path,world.meta,fromId,toId)||dist(PLACES[fromId],PLACES[toId])*0.012;
  _routeKmCache.set(key,{km,t:now,streamerKey:world.streamer?.active?.size});
  if(_routeKmCache.size>40) _routeKmCache.clear();
  return km;
}
function clearShiftMeshes(){ if(shift) for(const p of shift.passengers){ if(p.mesh) (p.mesh.parent||worldRoot).remove(p.mesh); if(p.seatMesh){ p.seatMesh.parent?.remove(p.seatMesh); p.seatMesh=null; } } farePasses=[]; }
function capacity(){ const v=VEHICLES[S.vehicle]; if(v?.seats) return v.seats; const k=v?.kind; return k==='minibus'?15: k==='bus'?40: k==='truck'?2: k==='bakkie'?5:5; }
function updateCapacityLabel(){ const el=$('passCount'); if(el) el.textContent=`${shift?onboardCount():0}/${capacity()}`; } // boarding counts as on board: one consistent number everywhere
function onboardCount(){ return shift?shift.passengers.filter(p=>p.state==='onboard'||p.state==='boarding').length:0; }
// A place is "reached" at either its road node or its (possibly relocated) taxi rank.
function rankFor(id){ return worldData?.ranks?.find(r=>r.placeId===id); }
function stopDist(id,x,z){ const p=PLACES[id]; let d=p?Math.hypot(p.x-x,p.z-z):1e9; const rk=rankFor(id); if(rk) d=Math.min(d,Math.hypot(rk.x-x,rk.z-z)); return d; }
function waitingNear(x,z,maxD=14){ if(!shift) return null; let best=null,bd=maxD; for(const p of shift.passengers){ if(p.state!=='waiting') continue; const d=Math.hypot(p.x-x,p.z-z); if(d<bd){bd=d;best=p;} } return best; }
function attachHailSign(mesh,route){
  // A commuter hails with a raised HAND (and a wave for some routes), not a board.
  const arm=mesh.userData.armR; if(!arm||!route) return;
  arm.userData.hailGesture=route.gesture||{raise:2.9,wave:true};
  arm.userData.hailing=true;
}
function doorWorldPos(){
  const side=new THREE.Vector3(-(VEHICLES[S.vehicle].wid/2+1.1),0,0).applyAxisAngle(new THREE.Vector3(0,1,0),vehicleState.heading); // local -X = vehicle's LEFT (kerb side in SA)
  return {x:playerVehicle.position.x+side.x,z:playerVehicle.position.z+side.z};
}
function boardPassenger(p,quiet=false){
  if(onboardCount()>=capacity()){ pulseMoney(true); if(!stats.overloadFined){ stats.overloadFined=true; applyFine('overload','Overloading the taxi — Metro Police fine!'); } else toast('Taxi is full ('+capacity()+' seats).'); return; }
  p.state='boarding'; p.boardT0=elapsed; audio.beep(760,0.12,'sine',0.15);
  if(!quiet){ updateObjective(); updateCapacityLabel(); }
}
const STOP_PHRASES=['Ngiyehla!','Phambili — ngiyehla!','Driver, at the robot please!','Ngiyehla ngapha, driver!'];
const CHATTER=['Please open the window a little, it is hot in here','Driver, sharp — we are running late','Pass the fare forward please','Tight squeeze but sharp sharp','Could you close the window a bit?','Ngiyabonga, driver — smooth driving','Keep left, driver, sharp!'];
function seatLayout(){
  const spec=VEHICLES[S.vehicle]; const cap=Math.max(1,capacity()-1); // exclude the driver (front-right, RHD)
  const perRow=spec.kind==='bus'?5:(spec.kind==='minibus'?3:(cap>3?2:1));
  const seats=[]; let r=0; const rowStep=Math.min(0.85,spec.len*0.17);
  while(seats.length<cap){ // front row has one fewer seat: the driver's (right, RHD) is never a passenger seat
    const colsHere=r===0?perRow-1:perRow; if(colsHere<1) break;
    for(let c=0;c<colsHere&&seats.length<cap;c++){
      const fx=perRow===1?0:(c-(perRow-1)/2)*spec.wid*0.32;
      const z=Math.min(spec.len*0.44,-spec.len*0.30+r*rowStep);
      seats.push({x:fx,z,row:r,col:c,frontMiddle:(r===0&&perRow===3&&c===1)}); }
    r++; if(r>12) break; }
  return seats;
}
function makeSeatedPassenger(p,seat){
  const m=makePerson(THREE,5000+p.id*131+Math.floor(Math.random()*97));
  m.scale.multiplyScalar(0.8);
  if(m.userData.legL){ m.userData.legL.rotation.x=-1.25; m.userData.legR.rotation.x=-1.25; }
  if(m.userData.shinL){ m.userData.shinL.rotation.x=1.15; m.userData.shinR.rotation.x=1.15; }
  if(m.userData.armL){ m.userData.armL.rotation.x=-0.75; m.userData.armR.rotation.x=-0.9; }
  m.position.set(seat.x,0.78,seat.z); m.rotation.y=Math.PI; // face vehicle front (-Z)
  m.rotation.x=0.55; m.userData.sitT=0; m.userData.seatY=0.18; // standing duck-in, then eases down into the seat
  playerVehicle.add(m); return m;
}
function updateSeatedPassengers(dt){
  if(!shift) return;
  const accel=(vehicleState.speed-(updateSeatedPassengers._prev??0))/Math.max(dt,1e-4);
  updateSeatedPassengers._prev=vehicleState.speed;
  const roll=vehicleState.steering*Math.min(1,Math.abs(vehicleState.speed)/18);
  const bump=(vehicleState.surface==='gravel'||vehicleState.surface==='offroad')?1:(shakeAmp>0.1?0.5:0);
  for(const p of shift.passengers){ if(p.state!=='onboard'||!p.seatMesh) continue; const m=p.seatMesh;
    if(m.userData.sitT<1){ m.userData.sitT=Math.min(1,m.userData.sitT+dt/0.65); const e=1-Math.pow(1-m.userData.sitT,3);
      m.position.y=0.78+(m.userData.seatY-0.78)*e; m.rotation.x=0.55*(1-e); }
    animateSeated(m,dt,{accel,lateral:roll,bump,speed:Math.abs(vehicleState.speed),trip:elapsed-(p.boardT0||elapsed),time:elapsed});
  }
}
function pathPos(pts,u,out){ const n=pts.length-1; if(n<1) return out.copy(pts[0]); const f=clamp(u,0,1)*n; const i=Math.min(n-1,Math.floor(f)); const t=f-i; out.lerpVectors(pts[i],pts[i+1],t); out.y+=Math.sin(t*Math.PI)*0.08; return out; }
function spawnFarePass(p){
  if(!playerVehicle||p.seatIdx===undefined) return;
  const seats=seatLayout(); const seat=seats[p.seatIdx]; if(!seat) return;
  const spec=VEHICLES[S.vehicle]; const y=1.02;
  const pts=[new THREE.Vector3(seat.x,y,seat.z)];
  for(let r=seat.row-1;r>=0;r--){ const rs=seats.find(s=>s.row===r); if(rs) pts.push(new THREE.Vector3(0,y,rs.z)); }
  const accSeat=seats.find(s=>s.frontMiddle);
  pts.push(new THREE.Vector3(0,y,seats[0].z));
  pts.push(new THREE.Vector3(spec.wid*0.28,y,-spec.len*0.30)); // driver hand (front-right, RHD)
  const note=new THREE.Mesh(new THREE.BoxGeometry(0.27,0.02,0.15),new THREE.MeshStandardMaterial({color:0x7a9a3d,roughness:0.85,side:THREE.DoubleSide}));
  note.position.copy(pts[0]); playerVehicle.add(note);
  const coins=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.055,0.018,10),new THREE.MeshStandardMaterial({color:0xd9a441,roughness:0.35,metalness:0.8}));
  coins.position.copy(pts[pts.length-1]); coins.visible=false; playerVehicle.add(coins);
  const dur=0.9+pts.length*0.38;
  const accPax=shift?shift.passengers.find(q=>q.state==='onboard'&&q.seat?.frontMiddle):null;
  farePasses.push({note,coins,pts,rev:[...pts].reverse(),t:-(farePasses.length*0.35),dur,acc:accPax});
  if(accPax&&accPax!==p) logDispatch(`${p.name}'s fare passed row by row to ${accPax.name} (front-middle accountant)`,'good');
  else logDispatch(`${p.name}'s fare passed forward to the driver`,'good');
  if(shift&&!shift._fareTold){ shift._fareTold=true; toast('Cash fares pass forward row by row — the front-middle passenger tallies and returns change. Watch the dash cam!'); }
}
function updateFarePasses(dt){
  const tmp=new THREE.Vector3();
  for(let i=farePasses.length-1;i>=0;i--){ const fp=farePasses[i]; fp.t+=dt;
    if(fp.note){ fp.note.visible=fp.t>=0; if(fp.t>=0){ pathPos(fp.pts,fp.t/fp.dur,tmp); fp.note.position.copy(tmp); fp.note.rotation.y+=dt*2; } }
    const cu=(fp.t-fp.dur*0.55)/(fp.dur*0.75);
    if(fp.coins){ fp.coins.visible=cu>0; if(cu>0){ pathPos(fp.rev,cu,tmp); fp.coins.position.copy(tmp); } }
    // the front-middle "accountant" reaches for the fare, inspects it, then hands change back
    if(fp.acc&&fp.acc.seatMesh){ const am=fp.acc.seatMesh.userData; const u=clamp(fp.t/fp.dur,0,1);
      const reach=Math.sin(Math.min(1,u*1.5)*Math.PI);
      if(am.armR) am.armR.rotation.x=-0.9-reach*1.35;
      if(am.head){ am.head.rotation.x=-reach*0.3; am.head.rotation.z=reach*0.12; } }
    if(fp.t>=fp.dur*1.35){ fp.note?.parent?.remove(fp.note); fp.coins?.parent?.remove(fp.coins); farePasses.splice(i,1); } }
}
function finalizeBoarding(p){
  p.state='onboard'; if(p.mesh) p.mesh.visible=false;
  { const taken=new Set(shift.passengers.filter(q=>q.state==='onboard'&&q!==p&&q.seatIdx!==undefined).map(q=>q.seatIdx));
    const layout=seatLayout(); let idx=layout.findIndex((s,si)=>!taken.has(si)); if(idx<0) idx=0;
    p.seatIdx=idx; p.seat=layout[idx]; p.seatMesh=makeSeatedPassenger(p,p.seat); spawnFarePass(p); }
  speech(`${greetingFor(currentProvince(),Number(p.id)||0)}, driver! ${p.phrase.text}`); toast(`${p.name} boarded → ${p.destName} (${p.phrase.lang})${p.urgent?' — in a hurry! Quick delivery earns a bonus':''}`);
  if(onboardCount()>=capacity()) toast('Ugcwele! Full taxi — tight squeeze! Marshal waves you on.');
  updateObjective(); updateCapacityLabel();
}
function boardAllWaiting(){ if(!shift) return; let c=0; for(const p of shift.passengers){ if(p.state==='waiting'&&onboardCount()<capacity()){ p.state='boarding'; p.boardT0=elapsed; c++; } } if(c) toast(`Loaded ${c} passengers. Follow GPS to destination.`); updateObjective(); updateCapacityLabel(); }
function boardPassengerNoToast(p){ p.state='onboard'; if(p.mesh)p.mesh.visible=false; }
function dropAllAt(destId){
  const alighting=shift.passengers.filter(p=>p.state==='onboard'&&p.destId===destId);
  if(!alighting.length) return false;
  const expectedMins=Math.max(5, alighting[0].fareKm/28*60);
  const durMins=(elapsed-stats.shiftStart)/60;
  const sat=satisfactionScore({collisions:stats.collisions,harshBrakes:stats.harshBrakes,speedingSecs:Math.round(stats.speedingSecs),durationMins:durMins,expectedMins,missedStops:stats.missedStops||0});
  const lvlBefore=careerForXp(S.xp);
  let total=0,xp=0;
  const doorPos=doorWorldPos();
  for(const p of alighting){ const f=Math.round(fareForKm(p.fareKm,1,sat)*(p.missedStop?0.6:1)); total+=f; xp+=Math.round(18+sat/4); p.state='leaving'; // missed stop -> discounted fare
    if(p.seatMesh){ p.seatMesh.parent?.remove(p.seatMesh); p.seatMesh=null; }
    if(p.mesh){ p.mesh.visible=true; p.mesh.position.set(doorPos.x+(Math.random()*2-1),worldData?.heightAt?worldData.heightAt(doorPos.x,doorPos.z):0,doorPos.z+(Math.random()*2-1));
      leavingPax.push({mesh:p.mesh,t0:elapsed,dir:Math.random()*Math.PI*2,speed:2+Math.random()*1.4,name:p.name}); } }
  // Relationships: repeat passengers remember you (loyalty bonus); urgent pax pay a speed bonus
  let loyaltyBonus=0, urgentBonus=0;
  for(const p of alighting){ const rel=S.relationships[p.name]||(S.relationships[p.name]={trips:0,sat:0}); const before=rel.trips; rel.trips++; rel.sat+=sat;
    if(before>=2) loyaltyBonus+=8;
    if(p.urgent){ const expP=Math.max(3,p.fareKm/28*60); if(durMins<=expP*1.15) urgentBonus+=40; } }
  // Variable rewards: gratitude tip on great trips + hot-streak bonus (Peak-End summary below)
  let tip=0; if(sat>=88&&Math.random()<0.75) tip=Math.round(total*(0.1+Math.random()*0.12));
  S.streak=sat>=85?(S.streak||0)+1:0;
  const streakBonus=S.streak>=3?Math.round(total*0.1):0;
  total+=tip+streakBonus+loyaltyBonus+urgentBonus;
  S.wallet+=total; S.xp+=xp; S.earnings+=total; S.trips+=alighting.length;
  S.reputation=clamp(S.reputation + (sat>=70?3: sat>=45?0:-6) + alighting.length,0,100);
  // Rank reputation: the origin marshal remembers reliable drivers and pays a small tip.
  { const rr=S.rankRep||(S.rankRep={}); const id=shift.origin.id;
    const full=onboardCount()===0; const delta=repChange({missedStops:stats.missedStops,collisions:stats.collisions,fullLoad:full,onTime:durMins<=Math.max(5,alighting[0]?.fareKm/28*60)});
    const before=rr[id]??50; rr[id]=clamp(before+delta,0,100);
    if(rr[id]>before&&before<75&&rr[id]>=75){ const bonus=20; S.wallet+=bonus; toast('Marshal knows you now — R20 tip and better queue position at '+PLACES[id].name); }
    if(rr[id]<before&&before>=40&&rr[id]<40) speech('Marshal: "Hey! Watch the queue next time, driver."'); }
  audio.cash(); pulseMoney(false);
  const lvl=careerForXp(S.xp);
  const extras=[tip?`tip ${fmtR(tip)}`:'',streakBonus?`hot-streak bonus ${fmtR(streakBonus)} (x${S.streak})`:'',loyaltyBonus?`loyal regulars ${fmtR(loyaltyBonus)}`:'',urgentBonus?`urgent bonus ${fmtR(urgentBonus)}`:''].filter(Boolean).join(' + ');
  toast(`Trip complete: fares ${fmtR(total-tip-streakBonus-loyaltyBonus-urgentBonus)}${extras?` + ${extras}`:''} • Satisfaction ${sat}% • +${xp} XP`,5600);
  speech(alighting[0].phrase.lang==='English'?'Ngiyabonga! Sharp.': randomPhrase().text);
  logDispatch(`Trip complete ${fmtR(total)} • ${sat}% satisfaction • ${lvl.title}`,'good');
  if(lvl.level>lvlBefore.level) setTimeout(()=>showLevelUp(lvl),450);
  shift.passengers=shift.passengers.filter(p=>p.state!=='leaving'&&p.state!=='done');
  if(!shift.passengers.some(p=>p.state==='onboard'||p.state==='boarding') && !shift.passengers.some(p=>p.state==='waiting')){
    for(const p of shift.passengers) if(p.mesh) scene.remove(p.mesh);
    shift=null; customDest=null; setObjectiveDefault();
  } else if(!shift.passengers.some(p=>p.state==='onboard'||p.state==='boarding')){
    // all delivered but some waiting at origin — tell player
    toast('Drop-off done. Remaining passengers are still waiting at the origin rank.');
    setGps(shift.origin.id);
  }
  updateObjective(); updateCapacityLabel(); saveGame(true);
  return true;
}
function setObjectiveDefault(){ customDest=null; gpsDestId=null; }
function setGps(destId){ gpsDestId=destId; }
function computeGps(x,z,destId){
  if(!destId||!world) return null;
  const from=nearestNodeFor(world,x,z);
  const path=roadPath(from,destId);
  if(!path.length) return null;
  // advance to first waypoint >14 away
  for(let i=1;i<path.length;i++){ const n=world.graph[path[i]]; if(Math.hypot(n.x-x,n.z-z)>14) { gpsPath=path; gpsIdx=i; return n; } }
  gpsPath=path; gpsIdx=path.length-1; return world.graph[path[path.length-1]];
}
function updateObjective(){
  if(!built) return;
  const px=playerVehicle.position.x, pz=playerVehicle.position.z;
  let title='',text='',destId=null;
  if(shift){
    const waiting=shift.passengers.filter(p=>p.state==='waiting').length;
    const onboard=shift.passengers.filter(p=>p.state==='onboard'||p.state==='boarding');
    if(onboard.length){
      // nearest onboard dest
      let bd=1e18; for(const p of onboard){ const d=stopDist(p.destId,px,pz); if(d<bd){bd=d;destId=p.destId;} }
      title=`Deliver → ${PLACES[destId].name}`;
      text=`${onboard.length} on board. Stop at the destination rank and press <b>F</b> to drop off. Drive on the left, watch speed cameras!`;
    } else if(waiting){
      title=`Collect at ${shift.origin.name} rank`;
      text=`${waiting} passenger(s) in the marshal's queue. Pull up beside them and stop — passengers board automatically, one by one. Taxis leave when full — full-load departure earns a bonus XP, but roadside passengers can still fill empty seats en route.`;
      destId=shift.origin.id;
    }
    $('passengerLine').textContent=shift.passengers.map(p=>`${p.name}→${p.destName.split(' ')[0]}:${p.state==='onboard'||p.state==='boarding'?'on board':p.state==='waiting'?'waiting':''}${p.urgent?' (hurry)':''}`).join(' · ');
  } else if(delivery){
    title='Delivery → '+PLACES[delivery.destId].name; text=`Parcel on board — pay ${fmtR(delivery.pay)} on arrival. Stop at the destination and press <b>F</b> to offload.`; destId=delivery.destId; $('passengerLine').textContent='';
  } else if(customDest){
    title='Free drive → '+PLACES[customDest].name; text='Custom destination from map. Follow GPS. Press M to change.'; destId=customDest; $('passengerLine').textContent='';
  } else {
    const np=nearestPlace(px,pz); const rank=worldData.ranks.find(r=>r.placeId===np.id);
    title=computeGpsDestTitle(px,pz);
    text=`Nearest rank: <b>${np.name}</b>. Drive there and press <b>F</b> at the yellow rank to choose a route.`; destId=np.id; $('passengerLine').textContent='';
  }
  $('objTitle').textContent=title; $('objText').innerHTML=text;
  if(destId){ const wp=computeGps(px,pz,destId); const dest=PLACES[destId];
    const dReal=dist({x:px,z:pz},dest);
    const km=routeKmBetween(nearestPlace(px,pz).id,destId);
    $('objDist').textContent=`${dest.name}: ${km.toFixed(1)} km by road • ≈${Math.max(2,Math.round(km/28*60))} min`;
    if(wp){ const fx=-Math.sin(vehicleState.heading), fz=-Math.cos(vehicleState.heading);
      const ang=Math.atan2(wp.x-px,wp.z-pz); const rel=Math.atan2(-(Math.sin(vehicleState.heading)) , -(Math.cos(vehicleState.heading)));
      // rotate arrow: screen angle from heading to waypoint
      const headingVec={x:fx,z:fz}; const toWp={x:wp.x-px,z:wp.z-pz}; const cross=headingVec.x*toWp.z-headingVec.z*toWp.x; const dot=headingVec.x*toWp.x+headingVec.z*toWp.z;
      const relAng=Math.atan2(cross,dot); $('gpsArrow').style.transform=`rotate(${-relAng*180/Math.PI}deg)`;
      $('routeProgress').style.width=clamp(100-(dReal/900*100),4,100)+'%';
    }
  }
}
function computeGpsDestTitle(x,z){ const np=nearestPlace(x,z); return 'Find a Taxi Rank — '+np.name; }

// ---------- Fines / Police ----------
function speedLimitKmh(x,z,infoIn){
  if(!world) return 80;
  const info=infoIn||nearestRoadInfo(world,x,z);
  if(info.freeway) return info.cls[0]==='N'?120:100;              // freeways: N-routes 120, M-freeways 100
  const np=nearestPlace(x,z); const urban=np&&dist({x,z},np)<170;
  if(info.cls.startsWith('R')) return urban?80:100;               // provincial routes
  if(info.surf==='gravel') return 70;
  return urban?60:80;                                            // metropolitan / local
}
function applyFine(kind,reason){ reason=reason||faultReason(kind); recordEvent(telemetry,'fine',playerVehicle?.position.x||0,playerVehicle?.position.z||0);
  const amt=fineForOffence(kind); S.wallet=Math.max(0,S.wallet-amt); S.fines+=amt; S.fineCount=(S.fineCount||0)+1; S.reputation=clamp(S.reputation-4,0,100);
  audio.fine(); pulseMoney(true); shakeAmp=Math.max(shakeAmp,0.3); const b=$('fineBanner'); b.innerHTML=`<i data-lucide="siren"></i> TRAFFIC FINE<br>${reason}<br><span style="font-size:22px">-${fmtR(amt)}</span><br><small>Wallet: ${fmtR(S.wallet)}</small>`; window.lucide?.createIcons?.(); b.classList.remove('hidden'); setTimeout(()=>b.classList.add('hidden'),4500);
  toast(`Fine: ${reason} — ${fmtR(amt)} deducted`); logDispatch('Fine '+kind+' '+fmtR(amt),'alert'); saveGame(true);
}
function checkOffences(dt){
  if(!inVehicle||!playerVehicle) return;
  const kmh=Math.abs(vehicleState.speed)*3; const x=playerVehicle.position.x,z=playerVehicle.position.z; const limit=speedLimitKmh(x,z);
  if(kmh>limit+18) stats.speedingSecs+=dt;
  // Freeway minimum speed (60 km/h rule on SA freeways): warn, don't fine
  { const info=world?nearestRoadInfo(world,x,z):null;
    if(info?.freeway&&kmh>1&&kmh<55){ stats.freewaySlowT=(stats.freewaySlowT||0)+dt;
      if(stats.freewaySlowT>4&&elapsed>(finesCooldown.freewayWarn||0)){ finesCooldown.freewayWarn=elapsed+25; stats.freewaySlowT=0; toast(`Freeway minimum 60 km/h (${info.cls}) — keep left and pick up speed`); logDispatch('Freeway min-speed warning '+info.cls,'alert'); } }
    else stats.freewaySlowT=0; }
  // speed cameras
  for(const cam of worldData.cameras){ const key='cam'+cam.x+'_'+cam.z; if(Math.hypot(cam.x-x,cam.z-z)<16&&kmh>cam.limitKmh+12&&elapsed>(finesCooldown[key]||0)){ finesCooldown[key]=elapsed+25; applyFine('speeding',`Speed camera: ${Math.round(kmh)} km/h in ${cam.limitKmh} zone`); } }
  // police proximity speeding
  for(const p of policeCars){ const d=Math.hypot(p.pos.x-x,p.pos.z-z); if(d<95&&kmh>limit+25&&elapsed>(finesCooldown.police||0)){ finesCooldown.police=elapsed+18; applyFine('speeding',`Metro Police clocked you at ${Math.round(kmh)} km/h (limit ${limit})`); break; } }
  // red lights: only for the signal governing MY approach (positioned along that road, heading into the junction)
  { const fx=-Math.sin(vehicleState.heading), fz=-Math.cos(vehicleState.heading);
    for(const tl of worldData.trafficLights){ const dxn=x-tl.x, dzn=z-tl.z, dn=Math.hypot(dxn,dzn); if(dn>26||dn<1) continue;
      let ap=null,bestToward=0.55;
      for(const a of tl.approaches||[]){ const along=(dxn*a.dx+dzn*a.dz)/dn, lat=Math.abs(-dxn*a.dz+dzn*a.dx), toward=-(fx*a.dx+fz*a.dz);
        if(along>0.55&&lat<9&&toward>bestToward){ bestToward=toward; ap=a; } }
      if(!ap) continue;
      const key='tl'+tl.nodeId;
      if(dn<13&&kmh>18&&lightState(tl,simElapsed,ap.group)==='red'&&elapsed>(finesCooldown[key]||0)){ finesCooldown[key]=elapsed+20; applyFine('redLight','Ran a red light'); break; } } }
  // severe speeding dangerous
  if(kmh>175&&elapsed>(finesCooldown.danger||0)){ finesCooldown.danger=elapsed+30; applyFine('dangerous','Dangerous driving — excessive speed'); }
}

// ---------- Inspector / tooltip / overlays (contextual panels) ----------
const _rc=new THREE.Raycaster(); let inspData=null;
function registerInspectable(root,get){ const entry={root,get}; root.userData.__inspEntry=entry; inspectables.push(entry); return entry; }
function registerVehicleInspector(mesh,meta={}){
  return registerInspectable(mesh,()=>{
    const spec=mesh.userData.spec||{}; const car=traffic.find(t=>t.mesh===mesh); const isPolice=car&&policeCars.includes(car);
    const speedKmh=car?Math.round(Math.abs(car.speed)*3):(meta.player&&inVehicle?Math.round(Math.abs(vehicleState.speed)*3):0);
    const np=nearestPlace(mesh.position.x,mesh.position.z);
    const dPlayer=playerVehicle?Math.round(Math.hypot(mesh.position.x-playerVehicle.position.x,mesh.position.z-playerVehicle.position.z)):0;
    const rows=[['Type',spec.kind||'vehicle'],['Top speed',(spec.topKmh||'—')+' km/h'],['Speed now',speedKmh+' km/h'],['Nearest rank',np.name],['Distance from you',dPlayer+' m']];
    if(meta.player) rows.push(['Fuel',Math.round(S.fuel)+'%'],['Condition',Math.round(condition())+'%'],['Passengers',onboardCount()+'/'+capacity()]);
    return {title:(meta.player?' Your ':isPolice?' Metro Police ':meta.parked?' Parked ':'')+(spec.name||'Vehicle'), short:`${spec.short||''} • ${speedKmh} km/h`, rows,
      note:meta.player?'Fare formula: R12 + R9/km × satisfaction multiplier. Smooth driving = bigger fares.':isPolice?'Metro Police patrols clock speeders — fines: speeding R750, red light R20.':'NPC traffic drives on the left and stops at red lights. Click  Focus to frame it.', gpsPlaceId:np.id, focusObj:mesh};
  });
}
function registerPedInspector(mesh,labelFn){
  const entry=registerInspectable(mesh,()=>{ const nm=entry._name||(entry._name=pickName());
    return {title:' '+nm, short:labelFn(), rows:[['Status',labelFn()],['Nearest place',nearestPlace(mesh.position.x,mesh.position.z).name]], note:'Pedestrians walk the pavements and queue at ranks. Stop beside a yellow-ringed passenger and press F to board.', gpsPlaceId:nearestPlace(mesh.position.x,mesh.position.z).id, focusObj:mesh}; });
  return entry;
}
function addHitProxy(x,y,z,w,h,d,get){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({visible:false}));
  m.position.set(x,y,z); m.visible=false; worldRoot.add(m); return registerInspectable(m,get);
}
function pickEntity(){
  if(!built||!camera) return null;
  _rc.setFromCamera(mouseNDC,camera);
  const hits=_rc.intersectObjects(inspectables.map(e=>e.root),true);
  for(const h of hits){ let o=h.object; while(o){ if(o.userData.__inspEntry) return {entry:o.userData.__inspEntry,hit:h}; o=o.parent; } }
  return null;
}
function openInspector(entry,hit){ inspectorTarget=entry; entry._lastHit={instanceId:hit?.instanceId}; inspData=entry.get(entry._lastHit); renderInspector(); $('inspector').classList.remove('hidden'); }
function renderInspector(){ if(!inspData) return; $('inspTitle').textContent=inspData.title;
  $('inspBody').innerHTML=inspData.rows.map(r=>`<div class="stat"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('')+(inspData.note?`<p style="color:#94a3b8;margin:6px 0 0">${inspData.note}</p>`:'');
  $('btnInspGps').disabled=!inspData.gpsPlaceId; $('btnInspGps').style.opacity=inspData.gpsPlaceId?1:0.4; }
function refreshInspector(){ if(!inspectorTarget) return; inspData=inspectorTarget.get(inspectorTarget._lastHit||{}); renderInspector(); }
function closeInspector(){ inspectorTarget=null; inspData=null; focusTarget=null; $('inspector').classList.add('hidden'); }
function setOverlay(mode,announce=false){ overlayMode=OVERLAYS.includes(mode)?mode:'off'; S.settings.overlay=overlayMode;
  document.querySelectorAll('.ov-btn').forEach(b=>b.classList.toggle('active',b.dataset.ov===overlayMode));
  const lbl={off:'Off',traffic:'Traffic heat',demand:'Demand',police:'Police',weather:'Weather'}[overlayMode];
  const mm=$('btnOverlayMm'); if(mm) mm.textContent=' Overlay: '+lbl;
  for(const d of demandSprites){ d.sprite.visible=overlayMode==='demand'; if(overlayMode==='demand'){ d.last=-1; } }
  if(overlayMode==='demand') updateDemandSprites();
  if(!$('mapModal').classList.contains('hidden')) drawBigMap();
  saveGame(true); if(announce) toast('Map overlay: '+lbl); }
function cycleOverlay(){ const i=(OVERLAYS.indexOf(overlayMode)+1)%OVERLAYS.length; setOverlay(OVERLAYS[i],true); }
function updateDemandSprites(){
  for(const d of demandSprites){ const score=demandScore(d.place); if(score===d.last) continue; d.last=score;
    const g=d.canvas.getContext('2d'); g.clearRect(0,0,256,96);
    g.fillStyle='rgba(3,7,18,0.82)'; g.beginPath(); g.roundRect(6,6,244,84,18); g.fill();
    g.strokeStyle=score>=10?'#ef4444':score>=6?'#f59e0b':'#22c55e'; g.lineWidth=5; g.stroke();
    // drawn taxi glyph (no emoji): yellow body + wheels
    g.fillStyle='#facc15'; g.beginPath(); g.roundRect(26,24,40,24,6); g.fill(); g.fillStyle='#111827'; g.beginPath(); g.arc(36,50,6,0,7); g.arc(56,50,6,0,7); g.fill();
    g.fillStyle='#fff'; g.font='900 34px Arial'; g.textAlign='center'; g.fillText(score+' waiting',152,46);
    g.font='700 24px Arial'; g.fillStyle='#fde68a'; g.fillText(d.place.name,128,78);
    d.tex.needsUpdate=true; }
}
function togglePip(force){
  pipOn=force!==undefined?force:!pipOn; S.settings.pip=pipOn;
  $('pipFrame').classList.toggle('hidden',!pipOn); $('pipFrame').classList.toggle('on',pipOn);
  $('inspector').classList.toggle('pip-shift',pipOn);
  document.querySelector('[data-act="pip"]')?.classList.toggle('on',pipOn);
  updatePipRect(); saveGame(true); if(force===undefined) toast(pipOn?' Dash PiP on (bottom-right preview, P to toggle)':'PiP off');
}
function updatePipRect(){ const f=$('pipFrame'); if(!f) return; const r=f.getBoundingClientRect(); window.__pipRect={x:r.left,y:r.top,w:r.width,h:r.height}; if(pipCam){ pipCam.aspect=Math.max(0.5,r.width/Math.max(1,r.height)); pipCam.updateProjectionMatrix(); } }
function dockAction(act){
  audio.init();
  if(act==='camera') cycleCamera();
  else if(act==='lights'){ if(inVehicle) setHeadlights(!playerVehicle.userData._lightsOn); else toast('Get in a vehicle to use lights.'); }
  else if(act==='horn'){ audio.horn(); }
  else if(act==='rank'){ if(inVehicle&&nearestPlace(playerVehicle.position.x,playerVehicle.position.z)&&Math.hypot(playerVehicle.position.x-worldData.ranks.find(r=>r.placeId===nearestPlace(playerVehicle.position.x,playerVehicle.position.z).id).x,playerVehicle.position.z-worldData.ranks.find(r=>r.placeId===nearestPlace(playerVehicle.position.x,playerVehicle.position.z).id).z)<24) interact(); else { const np=nearestPlace(playerVehicle.position.x,playerVehicle.position.z); customDest=np.id; setGps(np.id); toast('GPS set to nearest rank: '+np.name); updateObjective(); } }
  else if(act==='map') toggleMap();
  else if(act==='pip') togglePip();
  else if(act==='overlay') cycleOverlay();
  else if(act==='weather'){ weather.mode='auto'; weather.timer=0; toast('Weather is automatic — next change coming up…'); }
  else if(act==='radio'){ const sel=$('radioSelect'); const vals=['off','kasi','yfm','metro']; sel.value=vals[(vals.indexOf(sel.value)+1)%vals.length]; sel.dispatchEvent(new Event('change')); }
  else if(act==='garage'){ renderGarage(); openModal('garageModal'); }
  else if(act==='career'){ renderCareer(); openModal('careerModal'); }
  else if(act==='delivery') startDelivery();
  else if(act==='biz'){ renderBiz(); openModal('bizModal'); }
  else if(act==='pause') togglePause(true);
}
function updateBeacon(){
  if(!destBeacon) return;
  let destId=null;
  if(shift){ const ob=shift.passengers.find(p=>p.state==='onboard'); if(ob) destId=ob.destId; else destId=shift.origin.id; }
  else if(customDest) destId=customDest;
  if(!destId||!PLACES[destId]){ destBeacon.visible=false; return; }
  const p=PLACES[destId]; const gy=worldData?.heightAt?worldData.heightAt(p.x,p.z):0;
  destBeacon.position.set(p.x,gy,p.z); destBeacon.visible=true;
  destBeacon.children[0].material.opacity=0.13+0.05*Math.sin(elapsed*3);
  const s=1+0.12*Math.sin(elapsed*3); destBeacon.children[1].scale.set(s,s,s);
}

// ---------- Three setup ----------
// Procedural 32^3 grade LUT (same trick as fire-sim): cool shadows, warm highlights, baked once.
function makeGradeLut(size = 32) {
  // 8-bit LUT: a colour grade needs nowhere near float precision, and RGBA8 avoids the
  // browser's deprecated float-texture upload path (the texSubImage y-flip warning).
  const data = new Uint8Array(size * size * size * 4);
  const curve = v => Math.max(0, Math.min(1, 0.5 + (v - 0.5) * 1.09 + (1 - v) * 0.014));
  const q = v => Math.round(Math.max(0, Math.min(1, v)) * 255);
  let p = 0;
  for (let ig = 0; ig < size; ig++) for (let ib = 0; ib < size; ib++) for (let ir = 0; ir < size; ir++) {
    const r = curve(ir / (size - 1)), g = curve(ig / (size - 1)), b = curve(ib / (size - 1));
    const lum = Math.max(0, Math.min(1, 0.2126 * r + 0.7152 * g + 0.0722 * b));
    const shadow = (1 - Math.min(1, lum * 1.7)) * 0.16, high = lum * lum;
    data[p++] = q(r + 0.13 * shadow + 0.030 * high);
    data[p++] = q(g + 0.05 * shadow + 0.010 * high);
    data[p++] = q(b + 0.22 * shadow - 0.010 * high);
    data[p++] = 255;
  }
  const tex = new THREE.DataTexture(data, size * size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.flipY = false; tex.premultiplyAlpha = false;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
// Post-processing (pmndrs stack, as in fire-sim) — High/Ultra only, loaded dynamically so a CDN
// failure falls back to the direct renderer instead of a black screen. No depth-of-field: fire-sim
// is a 26 m room, Mageza is kilometres — DoF/focus hunting would hurt here, SSAO/bloom/grade scale.
async function initPostFX(){
  if(composer||!renderer||!scene||!camera) return;
  try{
    const pp = await import('postprocessing');
    if(!postfxWanted||perfLevel>=1) return; // user dropped quality (or auto-quality shed load) while the CDN loaded
    composer = new pp.EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 });
    composer.setSize(innerWidth, innerHeight); // pmndrs sizes in CSS px x renderer pixelRatio internally
    composer.addPass(new pp.RenderPass(scene, camera));
    const normalPass = new pp.NormalPass(scene, camera);
    composer.addPass(normalPass);
    composer.addPass(new pp.EffectPass(camera, new pp.SSAOEffect(camera, normalPass.texture, {
      blendFunction: pp.BlendFunction.MULTIPLY, samples: 17, rings: 7, radius: 0.4, intensity: 1.05,
      luminanceInfluence: 0.55, worldDistanceThreshold: 240, worldDistanceFalloff: 110, bias: 0.02
    })));
    const grain = new pp.NoiseEffect({ blendFunction: pp.BlendFunction.OVERLAY, premultiply: true });
    grain.blendMode.opacity.value = 0.04;
    // Heat haze over hot asphalt at midday: a subtle screen-space refraction near the horizon.
    // Isolated so a shader/API mismatch can never take the whole post stack down with it.
    let heat=null;
    try{
      class HeatEffect extends pp.Effect {
        constructor(){ super('HeatHaze', `uniform float uTime; uniform float uAmt;
          void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
            vec2 p=uv-0.5;
            float horizon=smoothstep(0.2,-0.2,p.y);
            float shimmer=sin(uv.y*180.0+uTime*4.0)*0.5+sin(uv.x*120.0-uTime*3.0)*0.5;
            vec2 off=vec2(shimmer*0.0012, cos(uv.x*160.0+uTime*5.0)*0.0008)*horizon*uAmt;
            outputColor=texture2D(inputBuffer,uv+off);
          }`, { blendFunction: pp.BlendFunction.NORMAL, uniforms: new Map([['uTime', new THREE.Uniform(0)], ['uAmt', new THREE.Uniform(0)]]) }); }
      }
      heat=new HeatEffect(); heatEffectRef=heat;
    }catch(e){ heat=null; heatEffectRef=null; console.warn('Heat haze unavailable',e); }
    const midFx=[new pp.BloomEffect({ intensity: 0.32, luminanceThreshold: 0.85, luminanceSmoothing: 0.4, mipmapBlur: true, radius: 0.6, levels: 6 })];
    if(heat) midFx.push(heat);
    midFx.push(new pp.LUT3DEffect(makeGradeLut(), { blendFunction: pp.BlendFunction.SRC }), grain,
      new pp.VignetteEffect({ offset: 0.26, darkness: 0.5 }), new pp.ToneMappingEffect({ mode: pp.ToneMappingMode.ACES_FILMIC }));
    composer.addPass(new pp.EffectPass(camera,...midFx));
    composer.addPass(new pp.EffectPass(camera, new pp.SMAAEffect({ preset: pp.SMAAPreset.HIGH })));
  }catch(err){ composer=null; console.warn('PostFX unavailable - direct render fallback', err); }
}
function applyGraphicsSetting(){
  const g=S.settings.graphics||'high';
  if(!renderer) return;
  const dpr=window.devicePixelRatio||1;
  renderer.setPixelRatio(g==='low'?1: g==='medium'?Math.min(dpr,1.25): g==='high'?Math.min(dpr,1.75): dpr);
  renderer.shadowMap.enabled=g!=='low';
  if(sun){ sun.castShadow=g!=='low'; const sz=g==='medium'?1024:2048; if(sun.shadow.mapSize.x!==sz){ sun.shadow.mapSize.set(sz,sz); if(sun.shadow.map){sun.shadow.map.dispose(); sun.shadow.map=null;} } }
  scene.traverse(o=>{ if(o.isMesh){ if(o.userData._cast0===undefined) o.userData._cast0=o.castShadow; o.castShadow=g==='low'?false:o.userData._cast0; } });
  postfxWanted=(g==='high'||g==='ultra');
  if(postfxWanted) initPostFX(); else composer=null;
}
function setupHeadlights(){
  // remove old
  if(playerVehicle.userData._hlGroup) playerVehicle.remove(playerVehicle.userData._hlGroup);
  const grp=new THREE.Group();
  for(const sx of [-0.6,0.6]){ const sp=new THREE.SpotLight(0xfff2cc,0,70,0.55,0.45,1.2); sp.position.set(sx,1.1,-2.4); sp.target.position.set(sx*2,0,-24); grp.add(sp,sp.target); }
  playerVehicle.add(grp); playerVehicle.userData._hlGroup=grp; playerVehicle.userData._lightsOn=false;
}
function setHeadlights(on){
  const u=playerVehicle.userData; u._lightsOn=on;
  u._hlGroup?.children.forEach(c=>{ if(c.isSpotLight) c.intensity=on?180:0; });
  u.headLamps?.forEach(l=>l.material.emissiveIntensity=on?2.4:0.15);
}
async function buildGame(){
  if(built) return;
  $('loading').classList.remove('hidden'); $('loadText').textContent='Laying roads from Katlehong to Pretoria… shipping Quantum to rank';
  await new Promise(r=>setTimeout(r,30));
  const canvas=$('gameCanvas');
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,1.25)); // software WebGL: cap the fill rate
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.05; renderer.outputColorSpace=THREE.SRGBColorSpace;
  scene=new THREE.Scene(); scene.background=new THREE.Color(0x87b5d9); scene.fog=new THREE.Fog(0xcfe8f5,300,2600); // sunny Highveld: see across the metro, rain/mist still closes in
  worldRoot=new THREE.Group(); scene.add(worldRoot);
  camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,1.2,4200); camera.position.set(-90,20,80); // near plane is set per camera mode in updateCamera
  // Image-based lighting for paint/glass/chrome reflections
  try{ const pmrem=new THREE.PMREMGenerator(renderer); envTex=pmrem.fromScene(new RoomEnvironment(),0.04).texture; scene.environment=envTex; scene.environmentIntensity=0.5; }catch(err){ console.error('env',err); }
  // Outdoor HDRI image-based lighting (same CC0 three.js sample HDR fire-sim streams). The dynamic
  // sky dome stays the visible sky (day/night + weather); the HDR only lights paint/glass/chrome.
  // Loaded async: RoomEnvironment is the instant fallback, swapped for the HDR when it arrives.
  try{ new RGBELoader().load('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r165/examples/textures/equirectangular/royal_esplanade_1k.hdr', hdr=>{
      hdr.mapping=THREE.EquirectangularReflectionMapping;
      const pm2=new THREE.PMREMGenerator(renderer); const hdrEnv=pm2.fromEquirectangular(hdr).texture; pm2.dispose(); hdr.dispose();
      envTex=hdrEnv; scene.environment=hdrEnv; if(world) world.envMap=hdrEnv;
      scene.traverse(o=>{ if(o.isMesh){ const mats=Array.isArray(o.material)?o.material:[o.material]; for(const m of mats){ if(m&&m.isMeshStandardMaterial&&m.envMap){ m.envMap=hdrEnv; m.needsUpdate=true; } } } });
    }, undefined, err=>console.warn('HDRI failed - RoomEnvironment fallback kept', err)); }catch(err){ console.warn('HDRI loader',err); }
  // Gradient sky dome (horizon haze → zenith), colours driven by time of day
  skyUniforms={top:{value:new THREE.Color(0x3a6ea8)},horizon:{value:new THREE.Color(0xcfe8f5)},sunDir:{value:new THREE.Vector3(0,1,0)},sunColor:{value:new THREE.Color(0xfff3d6)},sunI:{value:0.2}};
  skyDome=new THREE.Mesh(new THREE.SphereGeometry(2600,24,14),new THREE.ShaderMaterial({uniforms:skyUniforms,side:THREE.BackSide,depthWrite:false,fog:false,
    vertexShader:'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:`
      uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunI;
      varying vec3 vP;
      void main(){
        vec3 d=normalize(vP);
        float h=clamp(d.y*1.55+0.1,0.0,1.0);
        vec3 col=mix(horizon,top,pow(h,0.7));
        float s=max(dot(d,normalize(sunDir)),0.0);
        col+=sunColor*(pow(s,220.0)*2.2+pow(s,12.0)*0.34)*sunI; // disc + soft atmospheric glow
        gl_FragColor=vec4(col,1.0);
      }`}));
  skyDome.renderOrder=-1; scene.add(skyDome);
  hemi=new THREE.HemisphereLight(0xbfe3ff,0x8a7a5a,0.9); scene.add(hemi);
  sun=new THREE.DirectionalLight(0xffffff,2.2); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-135;sun.shadow.camera.right=135;sun.shadow.camera.top=135;sun.shadow.camera.bottom=-135;sun.shadow.camera.near=80;sun.shadow.camera.far=1100; sun.shadow.bias=-0.0003; sun.shadow.normalBias=0.45; // tight player-following cascade (fire-sim style), widened in god view
  scene.add(sun); scene.add(sun.target); scene.add(new THREE.AmbientLight(0xffffff,0.42));
  // smog/mist particles far hills? clouds
  const cloudMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,transparent:true,opacity:0.85,flatShading:true});
  cloudMatRef=cloudMat;
  const rnd=seededRandom(42);
  for(let i=0;i<28;i++){ const cl=new THREE.Group(); for(let j=0;j<4;j++){ const s=new THREE.Mesh(new THREE.SphereGeometry(14+rnd()*22,7,6),cloudMat); s.position.set(j*18-27,rnd()*6,rnd()*16-8); s.scale.y=0.42; cl.add(s);} const cy=150+rnd()*90; cl.position.set(-1400+rnd()*2800,cy,-1400+rnd()*2600); cl.userData.baseY=cy; worldRoot.add(cl); clouds.push(cl); }
  // rain
  const rainGeo=new THREE.BufferGeometry(); const rp=new Float32Array(1500*3);
  for(let i=0;i<1500;i++){ rp[i*3]=Math.random()*120-60; rp[i*3+1]=Math.random()*60; rp[i*3+2]=Math.random()*120-60; }
  rainGeo.setAttribute('position',new THREE.BufferAttribute(rp,3));
  rainPoints=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xaed6f1,size:0.95,transparent:true,opacity:0.9}));
  rainPoints.visible=false; worldRoot.add(rainPoints);
  // Dust kicked up on gravel/dirt
  { const dg=new THREE.BufferGeometry(); const dp=new Float32Array(240*3); dg.setAttribute('position',new THREE.BufferAttribute(dp,3));
    dustData=[]; for(let i=0;i<240;i++) dustData.push({life:0,vx:0,vy:0,vz:0});
    const dustCanvas=document.createElement('canvas'); dustCanvas.width=dustCanvas.height=64; { const g2=dustCanvas.getContext('2d'); const rg=g2.createRadialGradient(32,32,2,32,32,30); rg.addColorStop(0,'rgba(255,255,255,0.85)'); rg.addColorStop(1,'rgba(255,255,255,0)'); g2.fillStyle=rg; g2.fillRect(0,0,64,64); }
    const dustTex=new THREE.CanvasTexture(dustCanvas);
    dustPoints=new THREE.Points(dg,new THREE.PointsMaterial({color:0xc2a878,size:3.2,map:dustTex,transparent:true,opacity:0.3,depthWrite:false}));
    dustPoints.visible=false; dustPoints.frustumCulled=false; worldRoot.add(dustPoints);
    const sg=new THREE.BufferGeometry(); const sp2=new Float32Array(120*3); sg.setAttribute('position',new THREE.BufferAttribute(sp2,3));
    smokeData=[]; for(let i=0;i<120;i++) smokeData.push({life:0,vx:0,vy:0,vz:0});
    smokePoints=new THREE.Points(sg,new THREE.PointsMaterial({color:0x9aa0a6,size:2.0,map:dustTex,transparent:true,opacity:0.4,depthWrite:false}));
    smokePoints.visible=false; smokePoints.frustumCulled=false; worldRoot.add(smokePoints); }
  // Rain ripples on the road surface: instanced expanding rings
  { const mat=new THREE.MeshBasicMaterial({color:0xcfe4f2,transparent:true,opacity:0,depthWrite:false});
    rainRipples=new THREE.InstancedMesh(new THREE.RingGeometry(0.3,0.42,14),mat,80);
    rainRipples.frustumCulled=false; rainRipples.instanceMatrix.setUsage(THREE.DynamicDrawUsage); rainRipples.visible=false; worldRoot.add(rainRipples);
    for(let i=0;i<80;i++) rippleData.push({x:0,z:0,y:0,t:Math.random(),life:0.45+Math.random()*0.5}); }
  // Drifting cloud shadows: big soft discs that slide across the veld
  { const cm=new THREE.MeshBasicMaterial({color:0x0b1a12,transparent:true,opacity:0.06,depthWrite:false});
    for(let i=0;i<7;i++){ const p=new THREE.Mesh(new THREE.CircleGeometry(90+rnd()*70,16),cm); p.rotation.x=-Math.PI/2; p.position.set(-1400+rnd()*2800,58,-1400+rnd()*2600); worldRoot.add(p); cloudShadows.push(p); } }
  // Birds overhead, by species: wheeling pigeons, commuting hadedas in a V, soaring raptors
  { const birdGeo=new THREE.BufferGeometry();
    birdGeo.setAttribute('position',new THREE.Float32BufferAttribute([0,0,-0.35, -0.95,0.28,0.08, 0,0,0.42,  0,0,-0.35, 0,0,0.42, 0.95,0.28,0.08],3));
    birdGeo.computeVertexNormals();
    const flockDefs=[
      {kind:'pigeon',n:14,col:0x9aa0a8,size:0.55,flapHz:9},
      {kind:'hadeda',n:7,col:0x57453a,size:1.2,flapHz:2.6},
      {kind:'raptor',n:3,col:0x33291f,size:2.0,flapHz:0.7}];
    flockStates=flockDefs.map((f,i)=>({kind:f.kind,x:0,z:0,heading:i*2.1,ang:0}));
    for(const [fi,f] of flockDefs.entries()){
      const bm=new THREE.MeshBasicMaterial({color:f.col,side:THREE.DoubleSide});
      for(let i=0;i<f.n;i++){ const b=new THREE.Mesh(birdGeo,bm); b.scale.set(f.size,f.size,f.size); worldRoot.add(b);
        birdData.push({mesh:b,kind:f.kind,fi,slot:i,ph:rnd()*6.28,ox:(rnd()-0.5)*20,oz:(rnd()-0.5)*16,oy:rnd()*5,cx:0,cz:0}); } } }
  // Plastic bags tumbling along the verges
  { ambientBagMat=new THREE.MeshStandardMaterial({color:0xdfe6ea,roughness:0.75,side:THREE.DoubleSide});
    for(let i=0;i<10;i++){ const b=new THREE.Mesh(new THREE.PlaneGeometry(0.7,0.5),ambientBagMat); worldRoot.add(b);
      bagData.push({mesh:b,x:0,z:0,h:2+Math.random()*5,vy:0.15+Math.random()*0.4,spin:Math.random()*3,ph:Math.random()*6}); } }
  // Skid marks: a pooled ring of dark quads laid under the rear wheels when they lock or spin
  { const mat=new THREE.MeshBasicMaterial({color:0x141414,transparent:true,opacity:0.42,depthWrite:false});
    skidMesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3,0.85),mat,220);
    skidMesh.frustumCulled=false; skidMesh.visible=false; worldRoot.add(skidMesh);
    const zero=new THREE.Matrix4().makeScale(0,0,0); for(let i=0;i<220;i++) skidMesh.setMatrixAt(i,zero); }
  // Rain on the windscreen (dashboard view): procedural beads + streaks running down the glass
  { rainGlassMat=new THREE.ShaderMaterial({ transparent:true, depthTest:false, depthWrite:false,
      uniforms:{ uTime:{value:0}, uAmt:{value:0} },
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader:`varying vec2 vUv; uniform float uTime; uniform float uAmt;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        void main(){ vec2 uv=vUv; float a=0.0;
          for(int i=0;i<4;i++){ float fi=float(i); float col=hash(vec2(fi,3.0));
            float x=uv.x*16.0+col*7.0; float id=floor(x); float fx=fract(x)-0.5;
            float sp=0.25+hash(vec2(id,fi))*0.55;
            float y=fract(uv.y*1.4+uTime*sp+hash(vec2(id,1.0)));
            a+=smoothstep(0.10,0.0,abs(fx))*smoothstep(0.0,0.04,y)*smoothstep(0.5,0.05,y)*0.35; }
          vec2 g=uv*vec2(46.0,30.0); vec2 id=floor(g); vec2 f=fract(g)-0.5; float h=hash(id);
          a+=smoothstep(0.20,0.10,length(f))*step(0.8,h)*0.5;
          gl_FragColor=vec4(vec3(0.72,0.82,0.92),clamp(a,0.0,0.6)*uAmt); }` });
    rainGlass=new THREE.Mesh(new THREE.PlaneGeometry(1,1),rainGlassMat);
    rainGlass.position.z=-0.5; rainGlass.renderOrder=999; rainGlass.frustumCulled=false; rainGlass.visible=false;
    camera.add(rainGlass); scene.add(camera);
    const hh=2*0.5*Math.tan(THREE.MathUtils.degToRad(35))*1.2, ww=hh*(innerWidth/innerHeight)*1.2; rainGlass.scale.set(ww,hh,1); }
  // Township fire-drum smoke (braai/shebeen fires): a few chimneys of drifting grey
  { const geo=new THREE.BufferGeometry(); const arr=new Float32Array(72*3); for(let i=0;i<72;i++) arr[i*3+1]=-100;
    geo.setAttribute('position',new THREE.BufferAttribute(arr,3));
    const c=document.createElement('canvas'); c.width=c.height=64; const g2=c.getContext('2d'); const rg=g2.createRadialGradient(32,32,2,32,32,30);
    rg.addColorStop(0,'rgba(255,255,255,0.75)'); rg.addColorStop(1,'rgba(255,255,255,0)'); g2.fillStyle=rg; g2.fillRect(0,0,64,64);
    const tex=new THREE.CanvasTexture(c);
    fireSmoke=new THREE.Points(geo,new THREE.PointsMaterial({color:0x8b8f93,size:2.6,map:tex,transparent:true,opacity:0.22,depthWrite:false}));
    fireSmoke.frustumCulled=false; worldRoot.add(fireSmoke);
    for(let i=0;i<72;i++) fireData.push({life:0,vx:0,vy:0,vz:0});
    for(const tv of (worldData?.taverns||[]).slice(0,4)) fireEmitters.push({x:tv.x+5,z:tv.z+7});
    if(!fireEmitters.length) for(const pl of Object.values(PLACES).slice(0,4)) fireEmitters.push({x:pl.x+30,z:pl.z+30}); }

  $('loadText').textContent='Building townships, CBD towers & taxi ranks…';
  await new Promise(r=>setTimeout(r,30));
  worldData=buildWorld(THREE,worldRoot); world=worldData.world;
  if(envTex){ world.envMap=envTex; scene.traverse(o=>{ if(o.isMesh&&o.material&&o.material.isMeshStandardMaterial) o.material.envMapIntensity=0.12; }); }
  // Street animals: township dogs and cats that wander their home streets
  { const homes=['katlehong','soweto','tembisa','alexandra','umlazi','germiston','joburg','pretoria'];
    const mkAnimal=(kind,hi)=>{
      const home=PLACES[homes[hi%homes.length]]; const a={mesh:buildAnimalMesh(THREE,kind),kind,home:{x:home.x,z:home.z},tx:home.x,tz:home.z,yaw:Math.random()*6.28,phase:Math.random()*6,pause:Math.random()*2,speed:kind==='cat'?1.3:2.4};
      a.mesh.position.set(home.x+(Math.random()-0.5)*50,0,home.z+(Math.random()-0.5)*50);
      a.mesh.position.y=worldData.heightAt(a.mesh.position.x,a.mesh.position.z);
      worldRoot.add(a.mesh); animalData.push(a); pickAnimalTarget(a); };
    for(let i=0;i<12;i++) mkAnimal('dog',i);
    for(let i=0;i<7;i++) mkAnimal('cat',i+3); }
  // Aircraft: airliner crossing high overhead, a light plane between towns, a police/traffic helicopter
  { const mkAircraft=(kind)=>{
      const a={mesh:buildAircraftMesh(THREE,kind),kind,heading:Math.random()*6.28,speed:kind==='jet'?135:kind==='prop'?27:13,alt:kind==='jet'?230:kind==='prop'?80:28,tx:0,tz:0,cx:0,cz:0,ang:Math.random()*6.28,ph:Math.random()*6};
      worldRoot.add(a.mesh); aircraftData.push(a); spawnAircraft(a); };
    mkAircraft('jet'); mkAircraft('jet'); mkAircraft('prop'); mkAircraft('heli'); }

  $('loadText').textContent='Spawning traffic, pedestrians & Metro Police…';
  await new Promise(r=>setTimeout(r,30));
  // Player vehicle at saved pos or Joburg rank
  const start=S.pos&&S.pos.x?S.pos:{x:-90,z:20,heading:0};
  playerVehicle=sizePlayerVehicle(buildVehicleMesh(THREE,S.vehicle||'quantum',playerVehicleOpts()));
  const sy=(worldData.heightAt?worldData.heightAt(start.x,start.z):0)+(world.roadLiftAt?world.roadLiftAt(start.x,start.z):0.175);
  playerVehicle.position.set(start.x,sy,start.z); playerVehicle.rotation.y=start.heading||0; worldRoot.add(playerVehicle);
  vehicleState.heading=start.heading||0; setupHeadlights();
  registerVehicleInspector(playerVehicle,{player:true});
  ensureCabin(); if(preset().physics) ensurePhysics();
  initMultiplayer();
  // Diegetic GPS beacon (vertical light pillar + pulsing ground ring at destination)
  { const beam=new THREE.Mesh(new THREE.CylinderGeometry(2.4,2.4,80,14,1,true),new THREE.MeshBasicMaterial({color:0x22c55e,transparent:true,opacity:0.16,side:THREE.DoubleSide,depthWrite:false}));
    beam.position.y=40; const ring=new THREE.Mesh(new THREE.RingGeometry(5,7,28),new THREE.MeshBasicMaterial({color:0x22c55e,transparent:true,opacity:0.75,side:THREE.DoubleSide,depthWrite:false}));
    ring.rotation.x=-Math.PI/2; ring.position.y=0.4;
    destBeacon=new THREE.Group(); destBeacon.add(beam,ring); destBeacon.visible=false; worldRoot.add(destBeacon); }
  onFootPerson=makePerson(THREE,777); onFootPerson.visible=false; worldRoot.add(onFootPerson);
  // Traffic
  syncTrafficDensity();
  spawnTrains();
  pipCam=new THREE.PerspectiveCamera(66,270/158,0.1,600);
  // Police cars
  for(let i=0;i<2;i++){ const pc=new TrafficCar(THREE,world,scene,'police',0xffffff); const node=Object.values(world.graph)[Math.floor(Math.random()*40)]; pc.setPos(node.x,node.z); pc.pos.y=0; pc.cruise=26; pc.pickRoute(node.id); traffic.push(pc); policeCars.push(pc); registerVehicleInspector(pc.mesh,{}); markLodSmall(pc.mesh); }
  // Parked NPC taxis at ranks (varied liveries)
  const taxiPalette=[0xffffff,0xf5f5f4,0xe7e5e4,0xfacc15,0xd6d3d1];
  const rankTypes=['quantum','quantum','hiace','nv350','foton','siyaya','supert','zolabudd','sprinter'];
  for(const rank of worldData.ranks){ const t=buildVehicleMesh(THREE,rankTypes[Math.floor(Math.random()*rankTypes.length)],{color:taxiPalette[Math.floor(Math.random()*taxiPalette.length)],plain:true,envMap:envTex}); t.position.set(rank.x+8,(rank.y||0),rank.z-8); t.rotation.y=Math.random()*0.6-0.3; worldRoot.add(t); parkedMeshes.push(t); markLodSmall(t); registerVehicleInspector(t,{parked:true}); worldData.colliders.push({x:t.position.x,z:t.position.z,hw:t.userData.spec.wid/2,hd:t.userData.spec.len/2,rot:t.rotation.y}); }
  // Parked street cars in suburbs / near places (off the carriageway)
  { const carTypes=['corolla','polo','golf','hilux','ranger','quantum']; const carCols=[0xffffff,0xc0c4cc,0x111827,0xdc2626,0x2563eb,0xf97316,0x16a34a,0xfacc15,0x7c3aed];
    let parked=0;
    for(const [a,b] of world.edges){ if(parked>=12) break; const A=world.graph[a],B=world.graph[b]; if(!A||!B) continue;
      const cpts=curvePoints(world,a,b); let cTotal=0; for(let ci=1;ci<cpts.length;ci++) cTotal+=Math.hypot(cpts[ci].x-cpts[ci-1].x,cpts[ci].z-cpts[ci-1].z);
      let mx=A.x,mz=A.z,ux=1,uz=0,rem=cTotal/2; // midpoint + direction ON the curve, not the chord
      for(let ci=0;ci<cpts.length-1;ci++){ const dl=Math.hypot(cpts[ci+1].x-cpts[ci].x,cpts[ci+1].z-cpts[ci].z); if(rem<=dl){ const tt=dl?rem/dl:0; mx=cpts[ci].x+(cpts[ci+1].x-cpts[ci].x)*tt; mz=cpts[ci].z+(cpts[ci+1].z-cpts[ci].z)*tt; ux=(cpts[ci+1].x-cpts[ci].x)/(dl||1); uz=(cpts[ci+1].z-cpts[ci].z)/(dl||1); break; } rem-=dl; }
      const near=Object.values(PLACES).some(p=>Math.hypot(p.x-mx,p.z-mz)<230); if(!near) continue;
      if(Math.random()<0.55) continue;
      const nx=-uz,nz=ux; const off=11+(Math.random()*3);
      const sgn=Math.random()<0.5?-1:1; const px=mx+nx*off*sgn,pz=mz+nz*off*sgn;
      const car=buildVehicleMesh(THREE,carTypes[Math.floor(Math.random()*carTypes.length)],{color:carCols[Math.floor(Math.random()*carCols.length)],plain:true,envMap:envTex});
      car.position.set(px,worldData.heightAt(px,pz),pz); car.rotation.y=Math.atan2(-ux,-uz)+(sgn>0?Math.PI:0); /* left side faces A->B, right side faces B->A */ worldRoot.add(car); parkedMeshes.push(car); markLodSmall(car); registerVehicleInspector(car,{parked:true}); worldData.colliders.push({x:px,z:pz,hw:car.userData.spec.wid/2,hd:car.userData.spec.len/2,rot:car.rotation.y}); parked++; } }
  // Pedestrians: walking + rank queues
  for(let i=0;i<36;i++){ const place=Object.values(PLACES)[i%Object.values(PLACES).length]; const ped=new Pedestrian(THREE,world,scene,place.x+(Math.random()*80-40),place.z+(Math.random()*80-40)); ped.pos.y=worldData.heightAt(ped.pos.x,ped.pos.z); peds.push(ped); markLodSmall(ped.mesh); registerPedInspector(ped.mesh,()=>'Walking the pavement'); }
  // Bicycles on local/gravel roads in townships (never freeways)
  { const townships=Object.values(PLACES).filter(p=>p.district==='township');
    for(let i=0;i<10;i++){ const pl=townships[i%townships.length]; const bk=new Bicycle(THREE,world,scene,pl.x+(Math.random()*30-15),pl.z+(Math.random()*30-15)); bikes.push(bk); markLodSmall(bk.mesh);
      registerInspectable(bk.mesh,()=>({title:'Cyclist',short:'Bicycle • local roads only',rows:[['Mode','Bicycle'],['Roads','Local / gravel (no freeways)'],['Area',nearestPlace(bk.pos.x,bk.pos.z).name]],note:'Bicycles are prohibited on SA freeways — these riders stick to township streets.',gpsPlaceId:nearestPlace(bk.pos.x,bk.pos.z).id,focusObj:bk.mesh})); } }
  for(const rank of worldData.ranks){ for(let i=0;i<3;i++){ const p=makePerson(THREE,Math.floor(Math.random()*9999)); p.position.set(rank.x-9+i*3.2,(rank.y||0),rank.z+5); p.rotation.y=Math.PI+ (Math.random()-0.5); worldRoot.add(p); rankPeds.push(p); markLodSmall(p); registerPedInspector(p,()=>'Queueing at '+rank.name+' rank'); } }
  // Queue marshals: hi-vis, arm raised calling the route at each rank
  for(const rank of worldData.ranks){ const m=makePerson(THREE,9000+Math.floor(Math.random()*900));
    const vest=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.34,0.44,10,1,true),new THREE.MeshStandardMaterial({color:0xf97316,roughness:0.85,side:THREE.DoubleSide}));
    vest.position.y=1.22; vest.scale.z=0.82; m.add(vest);
    m.position.set(rank.x+9,(rank.y||0),rank.z+6.5); m.rotation.y=Math.atan2(rank.x-m.position.x,rank.z-m.position.z); m.userData.role='marshal'; worldRoot.add(m); marshals.push(m);
    registerPedInspector(m,()=>'Queue Marshal — loads taxis by route, calls the destination'); }
  // Street vendors on township street edges (spaza-front trading shares the road reserve)
  { let placed=0, eligV=0; const rndV=seededRandom(4242);
    const tableM=new THREE.MeshStandardMaterial({color:0x8a6a3e,roughness:0.9});
    const umbCols=[0xdc2626,0x2563eb,0x16a34a,0xf97316];
    for(const [a,b] of world.edges){ if(placed>=26) break; const em=world.meta?.[[a,b].sort().join('|')]; if(em?.freeway) continue;
      const pts=curvePoints(world,a,b); const si=Math.floor((pts.length-1)/2); const P=pts[si],Q=pts[si+1]; // a real segment (2-pt edges: A->B)
      if(!P||!Q) continue;
      if(!Object.values(PLACES).some(p=>p.district==='township'&&Math.hypot(p.x-P.x,p.z-P.z)<230)) continue;
      // stride placement below (random gate + clearance filter compounded to ~0 stalls)
      const dl=Math.hypot(Q.x-P.x,Q.z-P.z)||1, nx=-(Q.z-P.z)/dl, nz=(Q.x-P.x)/dl, sd=rndV()<0.5?-1:1;
      const vx=P.x+nx*sd*9.5, vz=P.z+nz*sd*9.5;
      if(nearestRoadInfo(world,vx,vz).dist<7.0||(eligV++)%3!==0) continue;
      const gy=worldData.heightAt(vx,vz);
      const stall=new THREE.Group();
      const table=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.85,1.0),tableM); table.position.y=0.45; table.castShadow=true; stall.add(table);
      for(let ci=0;ci<3;ci++){ const crate=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.3,0.45),new THREE.MeshStandardMaterial({color:umbCols[(ci+placed)%4],roughness:0.8})); crate.position.set(-0.6+ci*0.6,1.0,(rndV()-0.5)*0.3); stall.add(crate);
        for(let fi=0;fi<3;fi++){ const fruit=new THREE.Mesh(new THREE.SphereGeometry(0.09,7,6),new THREE.MeshStandardMaterial({color:fi%2?0xf97316:0xdc2626,roughness:0.6})); fruit.position.set(crate.position.x-0.12+fi*0.12,1.2,crate.position.z); stall.add(fruit); } }
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,2.2,6),new THREE.MeshStandardMaterial({color:0x6b7280,metalness:0.6,roughness:0.4})); pole.position.set(0.7,1.4,-0.3); stall.add(pole);
      const umb=new THREE.Mesh(new THREE.ConeGeometry(1.5,0.55,9),new THREE.MeshStandardMaterial({color:umbCols[placed%4],roughness:0.9})); umb.position.set(0.4,2.55,-0.2); umb.castShadow=true; stall.add(umb);
      stall.position.set(vx,gy,vz); stall.rotation.y=Math.atan2(-nx*sd,-nz*sd); worldRoot.add(stall);
      worldData.colliders.push({x:vx,z:vz,hw:1.1,hd:0.8,rot:stall.rotation.y});
      const vendor=makePerson(THREE,3000+placed*77); vendor.position.set(vx-nx*sd*1.9,gy,vz-nz*sd*1.9); vendor.rotation.y=stall.rotation.y; vendor.userData.role='vendor'; worldRoot.add(vendor); rankPeds.push(vendor);
      const svx=vx,svz=vz; registerInspectable(stall,()=>({title:'Street vendor',short:'Fruit & snacks • township street edge',rows:[['Area',nearestPlace(svx,svz).name]],note:'Street-edge trading — vendors, spazas and pedestrians share the road reserve in township grids.',gpsPlaceId:nearestPlace(svx,svz).id,focusObj:stall}));
      placed++; }
    if(placed) logDispatch(placed+' street vendors trading at township street edges','good'); }
  // Roadside hailers: commuters at township stops, hand sign up for their route's taxi
  { let placedH=0, eligH=0; const rndH=seededRandom(777);
    for(const [a,b] of world.edges){ if(placedH>=36) break; const em=world.meta?.[[a,b].sort().join('|')]; if(em?.freeway) continue;
      const pts=curvePoints(world,a,b); const si=Math.floor((pts.length-1)/2); const P=pts[si],Q=pts[si+1]; // a real segment (2-pt edges: A->B)
      if(!P||!Q) continue;
      const nearPlace=Object.values(PLACES).filter(p=>p.district==='township'&&Math.hypot(p.x-P.x,p.z-P.z)<260);
      if(!nearPlace.length) continue;
      // stride placement below
      const dl=Math.hypot(Q.x-P.x,Q.z-P.z)||1, nx=-(Q.z-P.z)/dl, nz=(Q.x-P.x)/dl, sd=rndH()<0.5?-1:1;
      const hx=P.x+nx*sd*8.6, hz=P.z+nz*sd*8.6;
      if(nearestRoadInfo(world,hx,hz).dist<6.0||(eligH++)%2!==0) continue;
      const route=ROUTES.find(r=>r.from===nearPlace[0].id)||ROUTES[0];
      const hp=makePerson(THREE,4000+placedH*53);
      hp.position.set(hx,worldData.heightAt(hx,hz),hz); hp.rotation.y=Math.atan2(-nx*sd,-nz*sd);
      hp.userData.role='hailer'; worldRoot.add(hp); attachHailSign(hp,route); hailers.push(hp); rankPeds.push(hp);
      const hxp=hx,hzp=hz,rtn=route.name;
      registerPedInspector(hp,()=>({title:'Waiting for a taxi',short:rtn,rows:[['Route',rtn],['Spot','Roadside stop — hand sign up']],note:'Commuter flagging down the taxi for their route — stop beside them on an active shift (F).',gpsPlaceId:nearPlace[0].id,focusObj:hp}));
      placedH++; }
    if(placedH) logDispatch(placedH+' commuters waiting at roadside stops','good'); }
  // Tavern patrons gathered outside
  for(const tv of worldData.taverns||[]){ const fx=Math.sin(tv.ry),fz=Math.cos(tv.ry),px=Math.cos(tv.ry),pz=-Math.sin(tv.ry);
    for(let i=0;i<5;i++){ const p=makePerson(THREE,Math.floor(Math.random()*99999)); const of=5.8+Math.random()*3.4, ox=Math.random()*10-5;
      p.position.set(tv.x+fx*of+px*ox,worldData.heightAt(tv.x+fx*of+px*ox,tv.z+fz*of+pz*ox),tv.z+fz*of+pz*ox); p.rotation.y=tv.ry+(Math.random()*1.4-0.7); worldRoot.add(p); rankPeds.push(p); markLodSmall(p); registerPedInspector(p,()=>'At '+tv.name); } }
  // Hero taxi: Blender/BlendRelay-modelled Quantum showcased at the Joburg CBD rank
  try{ const gltf=await new GLTFLoader().loadAsync('assets/quantum-hero.glb'); const hero=gltf.scene;
    const jr=worldData.ranks.find(r=>r.placeId==='joburg');
    hero.position.set(jr.x+17,(jr.y||0),jr.z+11); hero.rotation.y=Math.PI/2+0.35;
    hero.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
    worldRoot.add(hero); (window.__heroMeshes=window.__heroMeshes||[]).push(hero);
    const hb=new THREE.Box3().setFromObject(hero); const hsize=new THREE.Vector3(); hb.getSize(hsize);
    worldData.colliders.push({x:hero.position.x,z:hero.position.z,hw:hsize.z/2,hd:hsize.x/2,rot:hero.rotation.y+Math.PI/2});
    registerInspectable(hero,()=>({title:'Toyota Quantum — Hero Taxi',short:'BlendRelay showcase minibus • Mageza United',
      rows:[['Model','Toyota Quantum (Blender-built)'],['Seats','15'],['Operator','Mageza United • QB-07'],['Length',hsize.x.toFixed(1)+' m']],
      note:'Detailed hero taxi modelled in Blender via BlendRelay MCP; its render is the menu artwork. Your drivable fleet is the procedural one in the Garage.',gpsPlaceId:'joburg',focusObj:hero}));
    logDispatch('Hero Quantum loaded at Joburg rank','good');
  }catch(err){ console.error('hero glb',err); }
  // BlendRelay hero fleet + textured rank set (Blender-built GLBs with colliders + inspectors)
  async function loadHeroGLB(file,x,z,rotY,title,note,placeId){
    try{ const gltf=await new GLTFLoader().loadAsync(file); const m=gltf.scene;
      m.position.set(x,worldData.heightAt(x,z),z); m.rotation.y=rotY;
      m.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
      worldRoot.add(m); (window.__heroMeshes=window.__heroMeshes||[]).push(m);
      const bb=new THREE.Box3().setFromObject(m); const sz=new THREE.Vector3(); bb.getSize(sz);
      worldData.colliders.push({x,z,hw:sz.z/2,hd:sz.x/2,rot:rotY+Math.PI/2});
      registerInspectable(m,()=>({title,short:note.split('.')[0],rows:[['Model',title],['Length',sz.x.toFixed(1)+' m'],['Width',sz.z.toFixed(1)+' m']],note,gpsPlaceId:placeId,focusObj:m}));
      return true;
    }catch(err){ console.error('hero glb',file,err); return false; }
  }
  await loadHeroGLB('assets/hero-sedan.glb',24,-438,0.15,'Toyota Corolla — Hero Sedan','Blender-modelled sedan (BlendRelay MCP) parked in Sandton. Your drivable Corollas are in the Garage.','sandton');
  await loadHeroGLB('assets/hero-bakkie.glb',-518,638,-0.4,'Toyota Hilux — Hero Bakkie','Blender-modelled double-cab bakkie on the gravel spur. Bullbar, bed liner and all.','katlehong');
  await loadHeroGLB('assets/hero-sprinter.glb',-524,-34,Math.PI/2+0.3,'Mercedes-Benz Sprinter 22 — Hero','Blender-modelled 22-seater at the Soweto rank. Long-distance workhorse.','soweto');
  await loadHeroGLB('assets/hiace-hero.glb',322,-606,0.9,'Uncle Sipho\'s HiAce — Your Inheritance','The white Toyota HiAce Ses\'fikile left to you by Thabo\'s uncle Sipho "Mkhulu" Mavuso after 23 years on the Joburg–Tembisa road — parked at his home rank in Tembisa. Blender-modelled via BlendRelay MCP (plain white, steel wheels, Ses\'fikile board). Your drivable career starts in this very taxi.','tembisa');
  try{ const mall=(worldData.pois||[]).find(p=>p.name==='Northgate Mall');
    if(mall){ const rs=await new GLTFLoader().loadAsync('assets/rank-set.glb').then(g=>g.scene);
      const rx=mall.x+30, rz2=mall.z+30, rrot=2.2;
      rs.position.set(rx,worldData.heightAt(rx,rz2),rz2); rs.rotation.y=rrot;
      rs.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
      worldRoot.add(rs);
      for(const [lx,lz] of [[3.6,2.7],[3.6,-2.7],[-3.6,2.7],[-3.6,-2.7]]){
        const wx=rx+lx*Math.cos(rrot)+lz*Math.sin(rrot), wz=rz2-lx*Math.sin(rrot)+lz*Math.cos(rrot);
        worldData.colliders.push({circle:true,x:wx,z:wz,r:0.45}); }
      registerInspectable(rs,()=>({title:'Northgate Taxi Interchange',short:'Rank set • Northgate Mall',rows:[['Type','Taxi rank (showpiece)'],['Area','Randburg']],note:'Blender-built rank diorama (BlendRelay MCP) with Poly Haven asphalt — benches, canopy, signage and cones.',gpsPlaceId:'randburg',focusObj:rs}));
      logDispatch('Rank-set diorama loaded at Northgate Mall','good'); }
  }catch(err){ console.error('rank-set glb',err); }
  // Extra foot traffic around shops, malls, parks and taverns
  for(const poi of (worldData.pois||[]).slice(0,14)){ const ped=new Pedestrian(THREE,world,scene,poi.x+(Math.random()*24-12),poi.z+(Math.random()*24-12)); ped.pos.y=worldData.heightAt(ped.pos.x,ped.pos.z); peds.push(ped); registerPedInspector(ped.mesh,()=>'Walking near '+poi.name); }
  // Demand sprites (diegetic floating indicators, shown with the Demand overlay)
  for(const rank of worldData.ranks){ const place=PLACES[rank.placeId]; const cv=document.createElement('canvas'); cv.width=256; cv.height=96;
    const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace;
    const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false})); spr.scale.set(11,4.2,1); spr.renderOrder=20;
    spr.position.set(rank.x,(rank.y||0)+12.5,rank.z); spr.visible=false; worldRoot.add(spr);
    demandSprites.push({sprite:spr,canvas:cv,tex,place,last:-1}); }
  // Buildings, ranks, petrol, signals, cameras → inspector hit proxies / meshes
  const focusDummy=new THREE.Object3D(); worldRoot.add(focusDummy);
  const buildingGet=list=>hit=>{ const b=list[hit?.instanceId??0]; if(!b) return {title:'Building',short:'',rows:[],note:''};
    const np=nearestPlace(b.x,b.z); focusDummy.position.set(b.x,(b.gy||0)+b.h*0.4,b.z);
    return {title:' Building — '+np.name, short:np.name+' • '+b.district+' • ≈'+Math.max(1,Math.round(b.h/3.2))+' floors',
      rows:[['District',b.district],['Height',Math.round(b.h)+' m'],['Floors ≈',Math.max(1,Math.round(b.h/3.2))],['Area',np.name],['Distance',Math.round(Math.hypot(b.x-playerVehicle.position.x,b.z-playerVehicle.position.z))+' m']],
      note:'Instanced city block. Switch on the  Demand overlay to see passenger demand heat around ranks.', gpsPlaceId:np.id, focusObj:focusDummy}; };
  if(worldData.tallMesh) registerInspectable(worldData.tallMesh,buildingGet(worldData.tallBuildings));
  if(worldData.lowMesh) registerInspectable(worldData.lowMesh,buildingGet(worldData.lowBuildings));
  for(const poi of worldData.pois||[]){
    addHitProxy(poi.x,(worldData.heightAt(poi.x,poi.z)||0)+poi.h/2,poi.z,poi.w,poi.h,poi.d,()=>{ const np=nearestPlace(poi.x,poi.z);
      return {title:poi.name, short:poi.kind+' • '+np.name,
        rows:[['Type',poi.kind],['Area',np.name],['Distance',Math.round(Math.hypot(poi.x-playerVehicle.position.x,poi.z-playerVehicle.position.z))+' m']],
        note:poi.note||'', gpsPlaceId:np.id, focusObj:null}; }); }
  for(const rank of worldData.ranks){ const place=PLACES[rank.placeId];
    addHitProxy(rank.x,(rank.y||0)+3,rank.z,27,8,15,()=>{ const routes=ROUTES.filter(r=>r.from===rank.placeId);
      return {title:' Taxi Rank — '+rank.name, short:rank.name+' rank • '+demandScore(place)+' waiting (demand)',
        rows:[['Passengers waiting',demandScore(place)],['Routes',routes.length||'all'],...routes.slice(0,4).map(r=>[r.name,routeKm(r).toFixed(1)+' km'])],
        note:'Stop at the yellow canopy and press F to choose a route. Demand peaks in townships at 07:30 and in the CBD at 17:30.', gpsPlaceId:rank.placeId, focusObj:null}; }); }
  for(const pet of worldData.petrols){
    addHitProxy(pet.x,(pet.y||0)+3,pet.z,21,8,13,()=>({title:' '+pet.name, short:pet.name+' • R24.50/L',
      rows:[['Petrol','R24.50 / litre'],['Diesel','R22.80 / litre'],['Distance',Math.round(Math.hypot(pet.x-playerVehicle.position.x,pet.z-playerVehicle.position.z))+' m']],
      note:'Drive to a pump, stop, press F to refuel. A full tank is 65 L.', gpsPlaceId:pet.placeId, focusObj:null})); }
  for(const tl of worldData.trafficLights){
    addHitProxy(tl.x,worldData.heightAt(tl.x,tl.z)+5,tl.z,14,11,14,()=>({title:' Traffic light', short:'Signal • now '+lightState(tl,simElapsed).toUpperCase(),
      rows:[['State (axis 1)',lightState(tl,simElapsed,0).toUpperCase()],['Phases',(tl.groups||1)+' road axes alternate'],['Cycle','green 8s • amber 2s per axis']], note:'Every approach has its own signal: obey the head over YOUR lane. Running a red = R20 spot fine. NPC traffic stops here too.', gpsPlaceId:nearestPlace(tl.x,tl.z).id, focusObj:null})); }
  for(const cam of worldData.cameras){
    addHitProxy(cam.x,worldData.heightAt(cam.x,cam.z)+4,cam.z,3,8,3,()=>({title:' Speed camera', short:'Limit '+cam.limitKmh+' km/h',
      rows:[['Limit',cam.limitKmh+' km/h'],['Fine','R750 speeding']], note:'Over the limit +12 km/h through the beam triggers the fine.', gpsPlaceId:nearestPlace(cam.x,cam.z).id, focusObj:null})); }
  // Mats? 
  for(const m of [...rankPeds,...marshals,...hailers]){ m.updateMatrix(); m.matrixAutoUpdate=false; } // static people: skip per-frame matrix work
  applyGraphicsSetting(); built=true;
  $('loading').classList.add('hidden');
  toast('Welcome to Mageza!  Your Quantum is at the rank. Go to the yellow TAXI RANK and press F to start a shift.');
  logDispatch('Mageza world loaded — Gauteng');
  updateObjective(); updateCapacityLabel();
}
const TRAIN_PLANS={
  gautrain_main:{type:'gautrain',cars:4,speed:30,sets:2}, gautrain_airport:{type:'gautrain',cars:4,speed:30,sets:1},
  metro_soweto:{type:'metro',cars:4,speed:17,sets:2}, metro_east:{type:'metro',cars:4,speed:17,sets:1},
  metro_tembisa:{type:'metro',cars:4,speed:18,sets:2}, metro_randfontein:{type:'metro',cars:4,speed:17,sets:1},
  metro_vereeniging:{type:'metro',cars:4,speed:17,sets:1}, metro_katlehong:{type:'metro',cars:4,speed:17,sets:1}, metro_northcoast:{type:'metro',cars:4,speed:18,sets:1},
  shosholoza_durban:{type:'shosholoza',cars:6,speed:21,sets:1}, shosholoza_kruger:{type:'shosholoza',cars:5,speed:21,sets:1} };
function spawnTrains(){
  for(const rl of worldData.railLines||[]){ const plan=TRAIN_PLANS[rl.def.id]; if(!plan) continue;
    for(let si=0;si<plan.sets;si++){
      const built=buildTrainMesh(THREE,plan.type,plan.cars); worldRoot.add(built.group);
      const tr={def:rl.def,curve:rl.curve,len:rl.len,speed:plan.speed,s:plan.sets>1?rl.len*(si/plan.sets):Math.random()*rl.len,dir:si%2?-1:1,dwell:0,speedCur:plan.speed,cars:built.cars,root:built.group,plan,stations:rl.stations,rowsY:rl.rowsY,rowStep:rl.rowStep};
      trains.push(tr);
      const car0=built.cars[0];
      registerInspectable(built.group,()=>({title:rl.def.name,short:`${plan.type==='gautrain'?'Gautrain':plan.type==='metro'?'PRASA Metrorail':'Shosholoza Meyl'} • ${Math.round(tr.speed*3)} km/h`,
        rows:[['Service',rl.def.name],['Type',plan.type],['Cars',plan.cars],['Direction',tr.dir>0?'Outbound':'Inbound'],['Speed',tr.dwell>0?'at station':Math.round((tr.speedCur||0)*3)+' km/h']],
        note:'Trains run on their own timetable — at level crossings they have right of way. Gautrain: Park/Rosebank/Sandton/Midrand/Centurion/Pretoria + airport branch. Metrorail: PRASA commuter lines. Shosholoza Meyl: long-distance.',
        gpsPlaceId:nearestPlace(car0.position.x,car0.position.z).id,focusObj:car0}));
    } }
  if(trains.length) logDispatch(trains.length+' trains on the network (Gautrain, Metrorail, Shosholoza Meyl)','good');
}
// Hard car-car separation: awareness decides intent, this guarantees no NPC ever passes
// through another. Uses the same SAT OBB test as the player's collisions.
function separateTraffic(dt){
  const cars=traffic; if(cars.length<2) return;
  for(let i=0;i<cars.length;i++){ const a=cars[i];
    for(let j=i+1;j<cars.length;j++){ const b=cars[j];
      const dx=b.pos.x-a.pos.x, dz=b.pos.z-a.pos.z; if(dx*dx+dz*dz>500) continue; // broad phase
      // whoever has the other ahead yields speed
      const ahead=(dx*Math.sin(a.heading)+dz*Math.cos(a.heading))>0;
      if(ahead) a.speed=Math.min(a.speed,b.speed*0.9); else b.speed=Math.min(b.speed,a.speed*0.9); } }
  resolveOverlaps(cars, c=>{ const s=c.mesh.userData.spec; return {x:c.pos.x,z:c.pos.z,hw:(s?.wid||2)/2,hd:(s?.len||5)/2,rot:c.heading}; });
  // never stay stuck: a car held up for a long time re-plans its route
  for(const c of cars){ if(policeCars.includes(c)) continue;
    c._still=(Math.abs(c.speed)<0.4)?(c._still||0)+dt:0;
    if(c._still>12){ c._still=0; try{ c.pickRoute(nearestNodeFor(world,c.pos.x,c.pos.z)); }catch(e){} } }
}
function updateTrains(dt){
  for(const tr of trains){
    if(tr.speedCur===undefined) tr.speedCur=tr.plan.speed;
    const spacing=20.6, nCars=tr.cars.length;
    const extent=(nCars-1)*spacing/2+9.7; // centre-to-nose distance of the consist
    const minS=Math.min(tr.len/2,extent+1), maxS=Math.max(tr.len/2,tr.len-extent-1);
    tr.s=Math.max(minS,Math.min(maxS,tr.s));
    const clampS=v=>Math.max(minS,Math.min(maxS,v));
    // --- speed control: trains accelerate/brake gently, dwell at stations, reverse at termini (bodies NEVER spin) ---
    let target=tr.plan.speed;
    if(tr.dwell>0){ target=0; tr.dwell-=dt;
      if(tr.dwell<=0&&tr._pendingFlip){ tr.dir=-tr.dir; tr._pendingFlip=false; } }
    else {
      // next stop ahead: station centre targets (clamped so the whole consist fits), terminus as fallback
      let nextT=tr.dir>0?maxS:minS, nextIsStation=false;
      for(const st of tr.stations){ const ct=clampS(st.s);
        if(tr.dir>0&&ct>tr.s+0.5&&ct<nextT){ nextT=ct; nextIsStation=true; }
        if(tr.dir<0&&ct<tr.s-0.5&&ct>nextT){ nextT=ct; nextIsStation=true; } }
      const distStop=Math.abs(nextT-tr.s);
      // braking curve v = sqrt(2*a*d): long smooth approaches like a real driver, no late slam
      if(distStop<280) target=Math.min(target,Math.sqrt(2*1.7*Math.max(0,distStop-0.5)));
      if(distStop<1.4&&tr.speedCur<1.6){ tr.s=nextT; tr.speedCur=0;
        const atTerminus=!nextIsStation||nextT<=minS+0.01||nextT>=maxS-0.01;
        tr.dwell=atTerminus?6:(tr.plan.type==='shosholoza'?5:3);
        if(atTerminus) tr._pendingFlip=true; } }
    const accelUp=1.5, accelDn=2.8;
    // jerk limiting: the acceleration itself eases in, so the consist never lurches
    const accWant=Math.max(-accelDn,Math.min(accelUp,(target-tr.speedCur)*1.4));
    tr.accelCur=(tr.accelCur===undefined?accWant:tr.accelCur+(accWant-tr.accelCur)*Math.min(1,dt*2.2));
    // physics: gravity along the rail (grade) plus rolling resistance, so a loaded
    // consist slows on the climb and runs on down the other side like a real train
    const railY=(ss)=>{ if(!tr.rowsY||tr.rowsY.length<2||!tr.rowStep) return 0; const f=Math.max(0,Math.min(tr.rowsY.length-1,Math.max(0,Math.min(tr.len,ss))/tr.rowStep)), i0=Math.floor(f), i1=Math.min(tr.rowsY.length-1,i0+1); return tr.rowsY[i0]+(tr.rowsY[i1]-tr.rowsY[i0])*(f-i0); };
    const grade=(railY(tr.s+8)-railY(tr.s-8))/16; // rise per unit of travel
    tr.speedCur=Math.max(0,tr.speedCur+(tr.accelCur-grade*9.81*0.45-Math.min(0.5,tr.speedCur*0.012))*dt);
    if(tr.dwell<=0){ tr.s=Math.max(minS,Math.min(maxS,tr.s+tr.dir*tr.speedCur*dt)); }
    // --- place cars: fixed physical order (car 0 toward +s), orientation from the bogie chord, left-hand track ---
    // Crossover zones: after departing a terminus the train traverses the points to its correct left track over ~80u
    const ss=t=>{ t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
    const sideAt=s=>{ let side=tr.dir;
      if(tr.dir>0&&s<80) side=-1+2*ss(s/80);
      else if(tr.dir<0&&s>tr.len-80) side=1-2*ss((tr.len-s)/80);
      return side; };
    const offPoint=s=>{ const u=Math.max(0,Math.min(1,s/tr.len)); const pt=tr.curve.getPointAt(u), tan=tr.curve.getTangentAt(u);
      const lo=1.7*sideAt(s); return {x:pt.x+tan.z*lo, z:pt.z-tan.x*lo}; };
    tr.cars.forEach((car,i)=>{
      const carOff=((nCars-1)/2-i)*spacing; // car 0 toward +s (direction of the loco/nose), fixed for life
      const sCen=Math.max(0,Math.min(tr.len,tr.s+carOff));
      const pA=offPoint(Math.max(0,sCen-6.5)), pB=offPoint(Math.min(tr.len,sCen+6.5)); // bogie points: rigid car chords curves
      let baseY=worldData.heightAt?worldData.heightAt((pA.x+pB.x)/2,(pA.z+pB.z)/2):0;
      if(tr.rowsY&&tr.rowsY.length>1){ const f=Math.max(0,Math.min(tr.rowsY.length-1,sCen/tr.rowStep)); const i0=Math.floor(f); baseY=tr.rowsY[i0]+(tr.rowsY[Math.min(tr.rowsY.length-1,i0+1)]-tr.rowsY[i0])*(f-i0); }
      let fx=pB.x-pA.x, fz=pB.z-pA.z; const fl=Math.hypot(fx,fz)||1; fx/=fl; fz/=fl;
      const mx=(pA.x+pB.x)/2, mz=(pA.z+pB.z)/2;
      const yA=(tr.rowsY&&tr.rowsY.length>1)?(()=>{ const f=Math.max(0,Math.min(tr.rowsY.length-1,Math.max(0,Math.min(tr.len,sCen-6.5))/tr.rowStep)); const i0=Math.floor(f); return tr.rowsY[i0]+(tr.rowsY[Math.min(tr.rowsY.length-1,i0+1)]-tr.rowsY[i0])*(f-i0); })():baseY;
      const yB=(tr.rowsY&&tr.rowsY.length>1)?(()=>{ const f=Math.max(0,Math.min(tr.rowsY.length-1,Math.max(0,Math.min(tr.len,sCen+6.5))/tr.rowStep)); const i0=Math.floor(f); return tr.rowsY[i0]+(tr.rowsY[Math.min(tr.rowsY.length-1,i0+1)]-tr.rowsY[i0])*(f-i0); })():baseY;
      car.position.set(mx,baseY+0.38,mz); // wheel bottoms (local 0.54) sit on the rail head (profile+0.92)
      car.rotation.x=Math.atan2(yB-yA,13)*0.9; // pitch with the rail grade
      car.rotation.y=Math.atan2(-fx,-fz); // fixed along-track heading in BOTH travel directions - reversing is not spinning
      car.x=mx; car.z=mz; car.vx=fx*tr.dir*tr.speedCur; car.vz=fz*tr.dir*tr.speedCur; car.heading=car.rotation.y; });
    const mid=tr.cars[Math.floor(tr.cars.length/2)].position;
    tr.root.visible=Math.hypot(mid.x-playerVehicle.position.x,mid.z-playerVehicle.position.z)<850; }
}

// SA road-class traffic weights (TRH26-style volumes): freeways carry the most vehicles, then arterials,
// collectors, and locals least. Node weight = best incident edge class.
let _nodeWCache=null;
function trafficNodeWeights(){
  if(_nodeWCache) return _nodeWCache;
  const w=new Map();
  for(const n of Object.values(world.graph)) w.set(n.id,0.35);
  for(const [a,b] of world.edges){ const ek=[a,b].sort().join('|'); const em=world.meta?.[ek]; if(!em) continue;
    const gravel=em.cls==='gravel'||world.surface?.[ek]==='gravel';
    const v=em.freeway?((em.cls||'')[0]==='N'?6:4.5):(em.cls||'').startsWith('R')?3.2:(em.cls||'').startsWith('M')?2.4:gravel?0.4:1;
    if(v>(w.get(a)||0)) w.set(a,v); if(v>(w.get(b)||0)) w.set(b,v); }
  _nodeWCache=w; return w;
}
function pickWeightedNode(cands){ const wm=trafficNodeWeights(); let tot=0; for(const n of cands) tot+=wm.get(n.id)||1;
  let r=Math.random()*tot; for(const n of cands){ r-=wm.get(n.id)||1; if(r<=0) return n; } return cands[cands.length-1]; }
function spawnTrafficCar(){
  const allNodes=Object.values(world.graph);
  let node;
  if(playerVehicle&&Math.random()<0.75){ const nearP=allNodes.filter(n=>{ const dd=Math.hypot(n.x-playerVehicle.position.x,n.z-playerVehicle.position.z); return dd>140&&dd<620; });
    node=nearP.length?pickWeightedNode(nearP):pickWeightedNode(allNodes); }
  else { const pl=Object.values(PLACES)[Math.floor(Math.random()*Object.keys(PLACES).length)];
    const nearPl=allNodes.filter(n=>Math.hypot(n.x-pl.x,n.z-pl.z)<330);
    node=nearPl.length?pickWeightedNode(nearPl):world.graph[pl.id]; }
  // never materialise a car on top of the player
  for(let guard=0; playerVehicle&&inVehicle&&node&&Math.hypot(node.x-playerVehicle.position.x,node.z-playerVehicle.position.z)<40&&guard<8; guard++) node=pickWeightedNode(allNodes);
  const wgt=trafficNodeWeights().get(node.id)||1;
  const highwayPool=['corolla','corolla','polo','golf','hilux','ranger','bus','truck','quantum','sprinter'];
  const mixedPool=['quantum','hiace','nv350','foton','siyaya','supert','zolabudd','sprinter','daily','corolla','polo','golf','hilux','ranger','bus','truck'];
  const localPool=['quantum','hiace','nv350','foton','siyaya','supert','zolabudd','sprinter','daily','corolla','polo','hilux'];
  const pool=wgt>=4.5?highwayPool:(wgt>=2.4?mixedPool:localPool);
  const cols=[0xffffff,0xf5f5f4,0xc0c4cc,0x9aa3ad,0x111827,0x374151,0xdc2626,0x7f1d1d,0x2563eb,0x1e40af,0xf97316,0xfacc15,0x16a34a,0x0f766e,0x7c3aed,0xec4899];
  const type=pool[Math.floor(Math.random()*pool.length)], col=cols[Math.floor(Math.random()*cols.length)];
  const car=new TrafficCar(THREE,world,scene,type,col);
  car.cruise=wgt>=4.5?16+Math.random()*12:11+Math.random()*11;
  car.setPos(node.x+(Math.random()*12-6),node.z+(Math.random()*12-6)); car.pickRoute(node.id);
  traffic.push(car); markLodSmall(car.mesh); registerVehicleInspector(car.mesh,{}); return car;
}
function syncTrafficDensity(){
  const want=clamp(parseInt(S.settings.traffic||50),0,160);
  const npc=traffic.filter(t=>!policeCars.includes(t));
  if(npc.length<want){ for(let i=npc.length;i<want;i++) spawnTrafficCar(); }
  else if(npc.length>want){ for(let i=0;i<npc.length-want;i++){ const car=npc[i]; scene.remove(car.mesh); traffic=traffic.filter(t=>t!==car); } }
}

// ---------- Input ----------
addEventListener('keydown',e=>{
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys[e.code]=true;
  if(!built||!playing) return;
  if(e.code==='Digit1') setGameSpeed(0);
  if(e.code==='Digit2') setGameSpeed(1);
  if(e.code==='Digit3') setGameSpeed(2);
  if(e.code==='Digit4') setGameSpeed(4);
  if(e.code==='KeyT'&&!e.repeat){ const seq=[1,2,4,0]; setGameSpeed(seq[(seq.indexOf(gameSpeed)+1)%seq.length]); }
  if(e.code==='KeyP'&&!e.repeat) togglePip();
  if(e.code==='KeyR'&&!e.repeat){ // cycle radio stations (the dock advertised R but nothing was bound)
    const seq=['off','kasi','yfm','metro'], cur=S.settings.radio||'off', nxt=seq[(seq.indexOf(cur)+1)%seq.length];
    S.settings.radio=nxt; audio.init(); if(nxt==='off') audio.stopRadio(); else audio.startRadio(nxt);
    const sel=$('radioSelect'); if(sel) sel.value=nxt;
    toast('Radio: '+(nxt==='off'?'off':{kasi:'Kasi FM 87.9',yfm:'Mzansi Youth Radio',metro:'Joburg Metro FM'}[nxt])); saveGame(true); }
  if(e.code==='KeyN'&&!e.repeat) cycleOverlay(); // overlay shortcut moved off O (O is the sliding door)
  if(e.code==='Escape'){ if(!$('inspector').classList.contains('hidden')) closeInspector();
    else if(MODAL_IDS.some(m=>$(m)&&!$(m).classList.contains('hidden'))){ closeAllModals(); togglePause(false); }
    else togglePause(!paused);
    return; }
  if(paused){ if(e.code==='KeyM'&&!e.repeat&&!$('mapModal').classList.contains('hidden')) toggleMap(); return; } // panels own the input; M still closes the map
  if(e.code==='KeyE'&&!e.repeat) toggleEnterExit();
  if(e.code==='KeyF'&&!e.repeat) interact();
  if(e.code==='KeyC'&&!e.repeat) cycleCamera();
  if(e.code==='KeyL'&&!e.repeat&&inVehicle){ setHeadlights(!playerVehicle.userData._lightsOn); toast(playerVehicle.userData._lightsOn?' Headlights on':'Headlights off'); }
  if(e.code==='KeyI'&&!e.repeat&&inVehicle){ ignition=!ignition; if(ignition) coldStartAt=elapsed; toast(ignition?'Ignition on':'Ignition off — engine silent'); audio.beep(ignition?660:330,0.1,'square',0.12); }
  if(inVehicle&&!e.repeat&&S.settings.controls==='manual'){
    const clutchIn=keyDown('ShiftLeft','ShiftRight')||padInput.clutch;
    if(e.code==='BracketRight'||e.code==='BracketLeft'){ if(clutchIn){ vehicleState.gear=clamp((vehicleState.gear||0)+(e.code==='BracketRight'?1:-1),-1,5); audio.beep(e.code==='BracketRight'?520:430,0.06,'square',0.08); toast('Gear '+(vehicleState.gear===-1?'R':vehicleState.gear===0?'N':vehicleState.gear)); }
      else { audio.beep(120,0.15,'sawtooth',0.12); toast('Clutch in (Shift) before shifting'); } }
  }
  if(e.code==='Backquote'&&!e.repeat){ physDebugOn=!physDebugOn; const el=$('physDebug'); if(el){ el.style.display=physDebugOn?'block':'none'; } if(physDebugOn) ensurePhysics(); }
  if(e.code==='KeyO'&&!e.repeat&&inVehicle){ if(Math.abs(vehicleState.speed)<1.5){ doorManual=doorManual?0:1; toast(doorManual?'Sliding door open':'Sliding door closed'); audio.beep(doorManual?420:300,0.12,'sine',0.08); } else toast('Stop to open the sliding door.'); }
  if(e.code==='KeyH'&&!e.repeat){ audio.init(); audio.horn();
    if(playerVehicle){ hornEvent={x:playerVehicle.position.x,z:playerVehicle.position.z,at:simElapsed};
      for(const ped of peds){ const d=Math.hypot(ped.pos.x-hornEvent.x,ped.pos.z-hornEvent.z); if(d<26){ ped.startle=1; ped.startleDir=Math.atan2(ped.pos.x-hornEvent.x,ped.pos.z-hornEvent.z); } }
      for(const rp of rankPeds){ const d=Math.hypot(rp.position.x-hornEvent.x,rp.position.z-hornEvent.z); if(d<16) rp.rotation.y=Math.atan2(rp.position.x-hornEvent.x,rp.position.z-hornEvent.z); } } }
  if(e.code==='KeyM'&&!e.repeat) toggleMap();
  if(e.code==='KeyJ'&&tipWindow>elapsed&&S.wallet>=10){ S.wallet-=10; tipWindow=0; toast('Attendant washed the windscreen — R10. View restored.'); audio.beep(880,0.12,'sine',0.1); saveGame(true); }
  if(e.code==='KeyK'&&tipWindow>elapsed&&S.wallet>=5){ S.wallet-=5; tipWindow=0;
    const tips=['Tyres: OK','Oil: top up soon','Water: full']; toast('Attendant: '+tips[Math.floor(Math.random()*tips.length)]+' — R5.'); audio.click(); saveGame(true); }
  if(e.code==='KeyG'&&tipWindow>elapsed&&S.wallet>=8){ const g=SHOP_GOODS[Math.floor(Math.random()*SHOP_GOODS.length)];
    if(S.wallet>=g.price){ S.wallet-=g.price; tipWindow=0; toast(`Shop: ${g.label} bought for R${g.price}.`); audio.cash(); saveGame(true); } }
  if(e.code==='KeyU'&&inVehicle&&Math.abs(vehicleState.speed)<1){ const cost=towCost(3);
    if((S.fuel<=0||S.damage>85)&&S.wallet<cost){ S.fuel=Math.max(S.fuel,20); S.damage=Math.min(S.damage,60); physicsRig?.repair?.();
      S.reputation=clamp((S.reputation||70)-5,0,100);
      toast(`You could not pay the tow (${fmtR(cost)}) — the taxi association towed you instead: 20L fuel, running engine, -5 reputation.`); audio.cash(); saveGame(true); }
    else if((S.fuel<=0||S.damage>85)&&S.wallet>=cost){ S.wallet-=cost; S.fuel=Math.max(S.fuel,20); S.damage=Math.min(S.damage,60); physicsRig?.repair?.();
      toast(`Tow truck R${cost} — you are back on the road with 20L fuel and a running engine.`); audio.cash(); saveGame(true); }
    else if(S.wallet<cost) toast(`Tow costs ${fmtR(cost)} — no cash.`); }
  if(e.code==='KeyY'&&inVehicle&&Math.abs(vehicleState.speed)<1&&condition()<100){ const cost=Math.round(repairQuote(S.damage)*1.3);
    if(S.wallet>=cost){ S.wallet-=cost; S.damage=0; physicsRig?.repair?.(); toast(`Quick roadside repair R${cost} — taxi roadworthy again.`); audio.cash(); saveGame(true); } }
  if(e.code==='F9'&&built&&renderer){ try{ const a=document.createElement('a'); a.download=`mageza-${Date.now()}.png`; a.href=renderer.domElement.toDataURL('image/png'); a.click(); toast('Photo saved — check your downloads.'); }catch(err){ toast('Photo capture unavailable.'); } }
  if(e.code==='Backspace'&&shift){ clearShiftMeshes(); shift=null; S.reputation=clamp(S.reputation-3,0,100); customDest=null; setObjectiveDefault();
    toast('Shift abandoned — passengers went home, -3 reputation.'); updateCapacityLabel(); saveGame(true); }
  if(e.code==='KeyT'&&tipWindow>elapsed&&S.wallet>=5){ S.wallet-=5; tipWindow=0; S.reputation=clamp((S.reputation||70)+1,0,100);
    toast('Attendant: "Kea leboga, driver!" — R5 tip, +1 reputation'); audio.cash();
    if(fuelAttendant){ fuelAttendant.userData.arms[0].rotation.x=-2.2; }
    saveGame(true); }
  if(e.code==='KeyZ') vehicleState.indicator=-1;
  if(e.code==='KeyX') vehicleState.indicator=1;
  if(e.code==='KeyV') vehicleState.indicator=0;
});
addEventListener('keyup',e=>{ keys[e.code]=false; if(e.code==='KeyZ'||e.code==='KeyX') vehicleState.indicator=0; });
addEventListener('resize',()=>{ if(renderer){ renderer.setSize(innerWidth,innerHeight); camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); if(composer) composer.setSize(innerWidth,innerHeight);
  if(rainGlass){ const hh=2*0.5*Math.tan(THREE.MathUtils.degToRad(35))*1.2, ww=hh*(innerWidth/innerHeight)*1.2; rainGlass.scale.set(ww,hh,1); } } updatePipRect(); });
function bindMouse(){
  const c=$('gameCanvas');
  c.addEventListener('mousedown',e=>{ dragging=true; lastMouse={x:e.clientX,y:e.clientY}; downInfo={x:e.clientX,y:e.clientY,t:performance.now()}; });
  addEventListener('mouseup',e=>{ dragging=false;
    if(downInfo&&Math.hypot(e.clientX-downInfo.x,e.clientY-downInfo.y)<6&&performance.now()-downInfo.t<450&&built&&!paused&&e.target===c){
      mouseClient={x:e.clientX,y:e.clientY}; mouseNDC={x:(e.clientX/innerWidth)*2-1,y:-(e.clientY/innerHeight)*2+1}; mouseMovedAt=performance.now();
      const pick=pickEntity(); if(pick) openInspector(pick.entry,pick.hit); else closeInspector(); }
    downInfo=null; });
  c.addEventListener('dblclick',()=>{ focusTarget=null; toast('Camera focus cleared'); });
  addEventListener('mousemove',e=>{ mouseClient={x:e.clientX,y:e.clientY}; mouseNDC={x:(e.clientX/innerWidth)*2-1,y:-(e.clientY/innerHeight)*2+1}; mouseMovedAt=performance.now();
    if(!dragging) return; const dx=e.clientX-lastMouse.x, dy=e.clientY-lastMouse.y; lastMouse={x:e.clientX,y:e.clientY};
    if(camMode===2){ dashMotion.lookYawT=clamp(dashMotion.lookYawT+dx*0.004,-1.5,1.5); dashMotion.lookPitchT=clamp(dashMotion.lookPitchT-dy*0.0025,-0.5,0.5); return; }
    camOrbit.yaw-=dx*0.005; camOrbit.pitch=clamp(camOrbit.pitch+dy*0.003,0.06,1.2); });
  // Big-map click: snap GPS to nearest rank with a ghost ring preview
  $('bigMap')?.addEventListener('click',e=>{ const r=e.currentTarget.getBoundingClientRect();
    const wx=((e.clientX-r.left)/r.width)*2300-1150, wz=((e.clientY-r.top)/r.height)*3150-1400;
    const np=nearestPlace(wx,wz); ghostPin=np.id;
    if(shift){ toast('GPS shift target stays active — ghost pin shows '+np.name+' (snapped, '+(Math.hypot(wx-np.x,wz-np.z)*0.012).toFixed(1)+' km off-click)'); }
    else { customDest=np.id; setGps(np.id); toast('GPS snapped to '+np.name+' rank'); updateObjective(); }
    drawBigMap(); });
  c.addEventListener('wheel',e=>{ camOrbit.dist=clamp(camOrbit.dist+Math.sign(e.deltaY)*1.5,7,26); },{passive:true});
  // touch drive buttons
  document.querySelectorAll('#touchControls button').forEach(b=>{
    const k=b.dataset.k;
    const on=e=>{ e.preventDefault(); if(k==='gas')touch.up=true; if(k==='brake')touch.down=true; if(k==='left')touch.left=true; if(k==='right')touch.right=true; if(k==='interact'){ if(inVehicle) interact(); else toggleEnterExit(); } };
    const off=()=>{ if(k==='gas')touch.up=false; if(k==='brake')touch.down=false; if(k==='left')touch.left=false; if(k==='right')touch.right=false; };
    b.addEventListener('touchstart',on,{passive:false}); b.addEventListener('touchend',off); b.addEventListener('mousedown',on); b.addEventListener('mouseup',off); b.addEventListener('mouseleave',off);
  });
}
function keyDown(...codes){ return codes.some(c=>keys[c])|| (codes.includes('KeyW')&&touch.up)||(codes.includes('KeyS')&&touch.down)||(codes.includes('KeyA')&&touch.left)||(codes.includes('KeyD')&&touch.right)
  || (codes.includes('KeyW')&&padInput.up)||(codes.includes('KeyS')&&padInput.down)||(codes.includes('KeyA')&&padInput.left)||(codes.includes('KeyD')&&padInput.right)||(codes.includes('Space')&&padInput.hand); }
function cycleCamera(){ camMode=(camMode+1)%4; S.settings.camera=camMode; toast([' Third-person chase',' Bonnet camera',' Dashboard camera',' God view — aerial (drag to orbit, wheel to zoom)'][camMode]); }
function togglePause(on){ paused=on; $('pauseModal').classList.toggle('hidden',!on); if(on) renderCareer(); }
function toggleMap(){ const m=$('mapModal'); const open=m.classList.contains('hidden'); if(open){ drawBigMap(); renderMapPlaces(); openModal('mapModal'); } else closeModal('mapModal'); }
function renderMapPlaces(){ $('mapPlaces').innerHTML=Object.values(PLACES).map(p=>`<button class="chip" data-dest="${p.id}"> ${p.name} rank</button>`).join('')+'<div style="width:100%;color:#94a3b8;font-size:12px;margin-top:4px">Tap a place to set GPS (no teleporting — Mageza is a driving sim).</div>';
  $('mapPlaces').querySelectorAll('[data-dest]').forEach(b=>b.onclick=()=>{ customDest=b.dataset.dest; if(shift){ toast('Shift GPS stays active until passengers are delivered.'); } else { setGps(customDest); toast('GPS set to '+PLACES[customDest].name); } closeModal('mapModal'); updateObjective(); }); }

function toggleEnterExit(){
  if(!built) return;
  if(inVehicle){
    if(Math.abs(vehicleState.speed)>1.2){ toast('Stop the vehicle before getting out.'); return; }
    inVehicle=false; const side=new THREE.Vector3(-2.2,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),vehicleState.heading); // step out on the LEFT (kerb side)
    onFootPerson.position.copy(playerVehicle.position).add(side); onFootPerson.visible=true; playerVehicle.visible=true;
    audio.setEngine(0,false,0); audio.setDrive({speed:0,surface:'asphalt',slip:0,damage:0,inCabin:false}); toast('On foot — WASD to walk, E to get back in the '+VEHICLES[S.vehicle].short);
  } else {
    const d=Math.hypot(onFootPerson.position.x-playerVehicle.position.x,onFootPerson.position.z-playerVehicle.position.z);
    if(d>7){ toast('Walk closer to your vehicle to enter (E).'); return; }
    inVehicle=true; ignition=true; onFootPerson.visible=false; toast('Back in the '+VEHICLES[S.vehicle].short+'. Press W to drive.');
  }
}
function interact(){
  if(!built||paused) return; audio.init();
  const px=inVehicle?playerVehicle.position.x:onFootPerson.position.x, pz=inVehicle?playerVehicle.position.z:onFootPerson.position.z;
  const speed=inVehicle?Math.abs(vehicleState.speed):0;
  // drop off first if at dest & onboard
  if(shift&&inVehicle){
    for(const p of shift.passengers.filter(p=>p.state==='onboard')){ const d=stopDist(p.destId,px,pz); if(d<32){ if(speed<1.5){ dropAllAt(PLACES[p.destId].id); return; } else { toast('Stop completely to drop passengers (speed '+Math.round(speed*3)+' km/h).'); return; } } }
  }
  // board passenger
  const wp=waitingNear(px,pz,16);
  if(wp&&inVehicle){ if(speed<1.5){ boardPassenger(wp); return; } toast('Stop next to the passenger to board (F).'); return; }
  // parcel delivery drop-off
  if(delivery&&inVehicle){ const dp=PLACES[delivery.destId]; if(Math.hypot(px-dp.x,pz-dp.z)<30){ if(speed<1.5){ completeDelivery(); return; } toast('Stop to offload the parcel.'); return; } }
  // petrol
  for(const pet of worldData.petrols){ if(Math.hypot(pet.x-px,pet.z-pz)<16){ if(!inVehicle){ toast('Get in your vehicle to refuel at the pump.'); return; } if(speed>1.5){ toast('Stop at the pump to refuel.'); return; } startRefuelChannel(); return; } }
  // workshop garage: pull in and stop to open the service menu
  for(const gar of worldData.garages||[]){ if(Math.hypot(gar.x-px,gar.z-pz)<18){ if(!inVehicle){ toast('Get in your vehicle to pull into the garage.'); return; } if(speed>1.5){ toast('Stop in the garage bay to be served.'); return; } renderGarage(); openModal('garageModal'); paused=true; return; } }
  // rank routes
  const np=nearestPlace(px,pz); const rank=worldData.ranks.find(r=>r.placeId===np.id);
  if(rank&&Math.hypot(rank.x-px,rank.z-pz)<24){ renderRoutes(np); openModal('routeModal'); paused=true; return; }
  // garage hint near vehicle on foot?
  toast(inVehicle?'Nothing here — drive to a yellow TAXI RANK, a red PETROL station, a blue GARAGE, or stop next to a waiting passenger.':'Walk to your taxi and press E, or F at a rank/pump/garage.');
}

// ---------- Physics ----------
function surfaceParams(surf){
  const wet=weather.wet?0.72:1;
  switch(surf){
    case 'gravel': return {grip:0.55*wet,label:'Gravel — loose! ',bump:0.06};
    case 'offroad': return {grip:0.65*wet,label:'Dirt / veld',bump:0.05};
    case 'highway': return {grip:1.0*wet,label:'Highway asphalt',bump:0};
    default: return {grip:1.05*wet,label:'Asphalt',bump:0};
  }
}
function updatePlayer(dt){
  const spec=VEHICLES[S.vehicle];
  const ignAutoOff=(shift&&shift.passengers.some(p=>p.state==='boarding'))||!!refuelChannel; // engine dies while people board / fuel flows
  const info0=nearestRoadInfo(world,playerVehicle.position.x,playerVehicle.position.z);
  const surf=info0.dist<11?(info0.surf||'asphalt'):'offroad';
  const sp=surfaceParams(surf);
  { if(info0.freeway) sp.label=info0.cls+' Freeway'; else if(info0.cls.startsWith('R')) sp.label=info0.cls+' Road'; else if(info0.cls.startsWith('M')) sp.label=info0.cls+' Metro'; }
  $('surfaceVal').textContent=sp.label+((ignition&&!ignAutoOff)?'':' • IGN OFF'); $('limitVal').textContent='limit '+speedLimitKmh(playerVehicle.position.x,playerVehicle.position.z,info0);
  { const sv=$('signalVal'); let best=null,bestAlong=0;
    for(const tl of worldData.trafficLights){ const dxn=playerVehicle.position.x-tl.x, dzn=playerVehicle.position.z-tl.z, dn=Math.hypot(dxn,dzn); if(dn>70||dn<1) continue;
      for(const a of tl.approaches||[]){ const along=(dxn*a.dx+dzn*a.dz)/dn, lat=Math.abs(-dxn*a.dz+dzn*a.dx);
        if(along>0.5&&lat<11&&along>bestAlong){ bestAlong=along; best={tl,a,dn}; } } }
    if(best){ const inf=lightStateInfo(best.tl,simElapsed,best.a.group); sv.textContent=' • signal '+inf.state.toUpperCase()+(inf.remaining<900?' '+Math.ceil(inf.remaining)+'s':'');
      sv.style.color=inf.state==='green'?'#4ade80':inf.state==='amber'?'#facc15':'#f87171'; }
    else sv.textContent=''; }
  if(inVehicle){
    const fwdIn=keyDown('KeyW','ArrowUp'), backIn=keyDown('KeyS','ArrowDown');
    const leftIn=keyDown('KeyA','ArrowLeft'), rightIn=keyDown('KeyD','ArrowRight');
    const hand=keys['Space'];
    const engineOn=S.fuel>0&&condition()>2&&ignition&&!ignAutoOff;
    // --- analog input from digital keys: ramps + speed-sensitive lock (first 10s decide everything) ---
    let rawSteer=(leftIn?1:0)-(rightIn?1:0);
    if(Math.abs(padInput.steer||0)>0.06) rawSteer=-padInput.steer; // gamepad already analog
    if(S.settings.controls==='tilt'){ bindTilt(); rawSteer=clamp(rawSteer+tiltSteer*1.6,-1,1); }
    if(Math.abs(rawSteer)<0.06) rawSteer=0; // dead zone for noisy sticks/tilt
    if(preset().physics) rawSteer=clamp(rawSteer,-1,1)*clamp(1-Math.abs(vehicleState.speed)/150,0.38,1); // speed-sensitive lock only in realistic
    driveInput.steer=ramp(driveInput.steer,rawSteer,5.0,12.0,dt);      // ~0.2s in, ~0.08s out
    driveInput.throttle=ramp(driveInput.throttle,(fwdIn&&engineOn)?1:0,3.0,6.0,dt);
    driveInput.brake=ramp(driveInput.brake,backIn?1:0,5.0,9.0,dt);
    const rough=vehicleState.surface==='gravel'||vehicleState.surface==='offroad';
    const dC=comfortDelta({brake:driveInput.brake,accel:driveInput.throttle,lateral:Math.abs(driveInput.steer)*Math.min(1,Math.abs(vehicleState.speed)/15),bump:rough?0.4:0,speeding:Math.abs(vehicleState.speed)*3>speedLimitKmh(playerVehicle.position.x,playerVehicle.position.z,nearestRoadInfo(world,playerVehicle.position.x,playerVehicle.position.z))+15});
    // Comfort is a passenger state: only the people on board can feel it. An empty taxi
    // recovers quietly instead of "passengers" reacting to the driver alone.
    comfort=clamp(comfort+(onboardCount()>0?dC*dt:6*dt),0,100);
    const topUnits=spec.topKmh/3;
    const manual=S.settings.controls==='manual';
    const clutchIn=manual&&(keyDown('ShiftLeft','ShiftRight')||padInput.clutch);
    if(preset().physics&&physicsRig&&physicsRig.ready){
      // per-wheel raycast vehicle: Rapier owns terrain, buildings, bridges and near traffic
      physicsRig.step(dt,{ throttle:driveInput.throttle, brake:driveInput.brake, steer:driveInput.steer, handbrake:hand?1:0,
        manual, gear:vehicleState.gear||0, clutch:clutchIn, abs:S.settings.abs!==false, tc:S.settings.tc!==false, engineOn, traffic });
      physicsRig.sync(dt);
      vehicleState.speed=physicsRig.speed; vehicleState.heading=physicsRig.heading;
      vehicleState.rpm=physicsRig.rpm; vehicleState.gear=physicsRig.gear; vehicleState.surface=physicsRig.surface; vehicleState.steering=physicsRig.steer;
      const u=playerVehicle.userData;
      if(u.wipers&&u.wipers.length){ const amt=_wxAmt('rain'); updatePlayer._wipePhase=(updatePlayer._wipePhase||0)+dt*(amt>0.04?(1.0+amt*1.8):0);
        const sweep=amt>0.04?(0.5-0.5*Math.cos(updatePlayer._wipePhase*Math.PI*2)):0;
        for(const wp of u.wipers){ const ud=wp.userData; wp.rotation.x=ud.slope; wp.rotation.z=ud.baseZ+ud.side*sweep*0.85; } }
      const brakingP=backIn||hand;
      u.brakeLamps?.forEach(l=>{ const m=l.material; m.userData.tgt=brakingP?2.6:0.25; m.emissiveIntensity=expDamp(m.emissiveIntensity,m.userData.tgt,16,dt); });
      const blinkP=Math.floor(elapsed*1.5)%2===0, indP=vehicleState.indicator||0;
      if(u.indicators){ u.indicators.FL.material.emissiveIntensity=indP<0&&blinkP?2.5:0.1; u.indicators.RL.material.emissiveIntensity=indP<0&&blinkP?2.5:0.1;
        u.indicators.FR.material.emissiveIntensity=indP>0&&blinkP?2.5:0.1; u.indicators.RR.material.emissiveIntensity=indP>0&&blinkP?2.5:0.1; }
      if(engineOn&&(fwdIn||backIn)) S.fuel=clamp(S.fuel-dt*(0.10+Math.abs(vehicleState.speed)*0.004+((vehicleState.surface==='gravel')?0.03:0)),0,100);
      vehicleState.engineOn=engineOn;
      audio.setEngine(clamp(physicsRig.rpm/5200,0,1),engineOn&&inVehicle,Math.abs(vehicleState.speed)*3);
      { const w=physicsRig.debug().wheels; const slip=w.length?Math.max(...w.map(x=>Math.abs(x.slipAngle||0))):0;
        audio.setDrive({speed:Math.abs(vehicleState.speed)*3,surface:surf,slip,damage:S.damage,inCabin:camMode===2,wet:weather.wet,throttle:driveInput.throttle,rpm:physicsRig.rpm}); }
      collideWorld(dt,true); // pedestrians only
      return;
    }
    if(manual){
      if(vehicleState.gear===undefined) vehicleState.gear=0;
      const gear=vehicleState.gear;
      const gearF=gear===-1?0.75:gear===0?0:([1.15,0.95,0.78,0.62,0.5][gear-1]||0.45);
      const gearTop=gear===-1?topUnits*0.30:gear===0?0:topUnits*([0.26,0.42,0.60,0.78,0.95][gear-1]||0.95);
      if(fwdIn&&engineOn&&!clutchIn&&gear>0) vehicleState.speed+=spec.accel*0.85*dt*gearF*(1-clamp(vehicleState.speed/Math.max(1,gearTop),0,1)*0.8);
      if(fwdIn&&engineOn&&!clutchIn&&gear===-1) vehicleState.speed-=spec.accel*0.5*dt*(1-clamp(Math.abs(vehicleState.speed)/(topUnits*0.3),0,1)*0.8);
      if(backIn){ const before=vehicleState.speed; vehicleState.speed-=Math.sign(vehicleState.speed||1)*Math.min(Math.abs(vehicleState.speed),spec.brake*1.35*dt);
        if(before-vehicleState.speed>9&&elapsed-lastHarshCheck>1.2){ stats.harshBrakes++; lastHarshCheck=elapsed; } }
      const dragS=hand?26:(clutchIn?1.4:2.6+(gear!==0?1.5:0)+(surf==='gravel'?3:0));
      if(vehicleState.speed!==0){ const dd=Math.min(Math.abs(vehicleState.speed),dragS*dt*(hand?1:Math.abs(vehicleState.speed)*0.05+0.35)); vehicleState.speed-=Math.sign(vehicleState.speed)*dd; }
      if(hand&&Math.abs(vehicleState.speed)>4){ vehicleState.speed*=(1-dt*1.6*sp.grip); }
      vehicleState.speed=clamp(vehicleState.speed,-topUnits*0.38,topUnits);
      // stall: lugging a high gear, or dumping the clutch at low speed without throttle
      const stallSpeed=gear>=2?gear*1.9:0.1;
      if(engineOn&&!clutchIn&&gear!==0&&Math.abs(vehicleState.speed)<stallSpeed&&!(gear===1&&fwdIn&&Math.abs(vehicleState.speed)<4)){
        ignition=false; vehicleState.speed*=0.5; toast('Engine stalled — clutch in (Shift), restart (I), select 1st.'); audio.beep(70,0.45,'sawtooth',0.2); }
      vehicleState.rpm=clamp((clutchIn?0.35:0.15)+Math.abs(vehicleState.speed)/Math.max(1,gearTop)*0.6+(fwdIn?0.15:0),0,1);
    } else {
      if(fwdIn&&engineOn){ vehicleState.speed+=spec.accel*0.85*dt*driveInput.throttle*(1-clamp(vehicleState.speed/topUnits,0,1)*0.75); }
      else if(backIn&&engineOn){ if(vehicleState.speed>0.5){ vehicleState.speed-=spec.brake*1.4*dt*driveInput.brake; if(lastSpeed-vehicleState.speed>9&&elapsed-lastHarshCheck>1.2){ stats.harshBrakes++; lastHarshCheck=elapsed; } }
        else vehicleState.speed-=spec.accel*0.9*dt*(1-clamp(Math.abs(vehicleState.speed)/(topUnits*0.35),0,1)); }
      else { // drag / engine braking
        const drag=hand?26:2.2+(surf==='gravel'?3:0);
        if(vehicleState.speed>0) vehicleState.speed=Math.max(0,vehicleState.speed-drag*dt*(hand?1:Math.abs(vehicleState.speed)*0.06+0.4));
        else vehicleState.speed=Math.min(0,vehicleState.speed+drag*dt*0.5);
      }
      if(hand&&Math.abs(vehicleState.speed)>4){ vehicleState.speed*= (1-dt*1.6*sp.grip); }
      vehicleState.speed=clamp(vehicleState.speed,-topUnits*0.38,topUnits);
    }
    // steering uses the shared smoothed input: ramped in over ~0.2s, out faster, speed-sensitive
    vehicleState.steering=driveInput.steer;
    const speedFactor=clamp(Math.abs(vehicleState.speed)/14,0,1);
    vehicleState.heading += vehicleState.steering * dt * (vehicleState.speed>=0?1:-1) * (1.9/(1+Math.abs(vehicleState.speed)*0.045)) * speedFactor * sp.grip * (hand?1.35:1);
    const fx=-Math.sin(vehicleState.heading), fz=-Math.cos(vehicleState.heading);
    // Slope resistance + terrain following
    const hAt=worldData?.heightAt; const specL=spec.len;
    let grade=0, pitchT=0;
    if(hAt){ const hF=hAt(playerVehicle.position.x+fx*specL*0.32,playerVehicle.position.z+fz*specL*0.32), hB=hAt(playerVehicle.position.x-fx*specL*0.32,playerVehicle.position.z-fz*specL*0.32);
      grade=clamp((hF-hB)/(specL*0.64),-0.6,0.6); pitchT=Math.atan2(hF-hB,specL*0.64); vehicleState.speed-=grade*7*dt; }
    playerVehicle.position.x+=fx*vehicleState.speed*dt;
    playerVehicle.position.z+=fz*vehicleState.speed*dt;
    playerVehicle.position.x=clamp(playerVehicle.position.x,-4200,4200); playerVehicle.position.z=clamp(playerVehicle.position.z,-4200,4200);
    vehicleState.surface=surf;
    // gravel bounce + body roll/pitch + terrain height
    const bump=sp.bump&&Math.abs(vehicleState.speed)>2? Math.sin(elapsed*26+playerVehicle.position.x*0.3)*sp.bump:0;
    if((surf==='gravel'||surf==='offroad')&&Math.abs(vehicleState.speed)>6) shakeAmp=Math.max(shakeAmp,0.05);
    playerVehicle.position.y=(hAt?hAt(playerVehicle.position.x,playerVehicle.position.z):0)+bump;
    // Potholes: suspension thump + shake when you drop into one
    if(worldData.potholes&&Math.abs(vehicleState.speed)>3){ for(const ph of worldData.potholes){ if(Math.hypot(ph.x-playerVehicle.position.x,ph.z-playerVehicle.position.z)<ph.r){
      if(elapsed>(updatePlayer._potCd||0)){ updatePlayer._potCd=elapsed+0.9; shakeAmp=Math.max(shakeAmp,0.45); audio.beep(105,0.14,'sine',0.16); vehicleState.speed*=0.94; logDispatch('Pothole!','alert'); } break; } } }
    playerVehicle.rotation.y=vehicleState.heading;
    // Spring-damper body motion from real acceleration (not keyframes): pitch on braking, squat on
    // acceleration, roll in turns, plus load-dependent ride height and slower bounce when full.
    const accelNow=(vehicleState.speed-(updatePlayer._prevSpeed??vehicleState.speed))/Math.max(dt,1e-4);
    updatePlayer._prevSpeed=vehicleState.speed;
    const load=Math.min(1,onboardCount()/Math.max(1,capacity()));
    const sus=playerVehicle.userData.sus||(playerVehicle.userData.sus={pitch:0,pitchV:0,roll:0,rollV:0,bounce:0,bounceV:0});
    const pitchTgt=clamp(-accelNow*0.0045,-0.075,0.075)+bump*0.7;
    const rollTgt=vehicleState.steering*clamp(Math.abs(vehicleState.speed)/26,0,1)*0.055;
    const spring=(x,v,tgt,k,c)=>{ v+=(tgt-x)*k*dt-v*c*dt; x+=v*dt; return [x,v]; };
    [sus.pitch,sus.pitchV]=spring(sus.pitch,sus.pitchV,pitchTgt,70-load*22,12);
    [sus.roll,sus.rollV]=spring(sus.roll,sus.rollV,rollTgt,60,10);
    [sus.bounce,sus.bounceV]=spring(sus.bounce,sus.bounceV,bump*0.3,80-load*26,9);
    const bodyM=playerVehicle.userData.body;
    if(bodyM){ if(bodyM.userData.baseY===undefined) bodyM.userData.baseY=bodyM.position.y;
      bodyM.position.y=bodyM.userData.baseY-sus.bounce-load*0.14; // full taxi sits lower at the back
      bodyM.rotation.x=sus.pitch+load*0.018; bodyM.rotation.z=sus.roll; }
    playerVehicle.rotation.x=pitchT*0.85+(fwdIn?-0.012: backIn&&vehicleState.speed>2?0.014:0)+bump*0.4;
    playerVehicle.rotation.z=-vehicleState.steering*clamp(Math.abs(vehicleState.speed)/40,0,1)*0.05;
    // loaded taxi scrapes on gravel / speed bumps
    if(load>0.8&&(surf==='gravel'||surf==='offroad'||bump>0)&&Math.abs(vehicleState.speed)>4&&Math.random()<dt*3){
      shakeAmp=Math.max(shakeAmp,0.16); if(!updatePlayer._scrapeAt||elapsed-updatePlayer._scrapeAt>0.4){ updatePlayer._scrapeAt=elapsed; audio.beep(78,0.1,'sawtooth',0.05); } }
    // wheels: spin matched to speed (loose surfaces spin up), steering with a little lag
    const wheelSlip=(surf==='gravel'||surf==='offroad')&&fwdIn?1.45:1;
    const spin=vehicleState.speed*dt/0.38*wheelSlip;
    for(const w of playerVehicle.userData.wheels){ w.mesh.rotation.x+=spin; if(w.front) w.pivot.rotation.y=expDamp(w.pivot.rotation.y,vehicleState.steering*0.42,9,dt); }
    if(playerVehicle.userData.steeringWheel) playerVehicle.userData.steeringWheel.rotation.z=expDamp(playerVehicle.userData.steeringWheel.rotation.z,-vehicleState.steering*1.4,10,dt);
    const u=playerVehicle.userData;
    // wipers: speed up with rain intensity, park at the bottom when dry
    if(u.wipers&&u.wipers.length){ const amt=_wxAmt('rain');
      updatePlayer._wipePhase=(updatePlayer._wipePhase||0)+dt*(amt>0.04?(1.0+amt*1.8):0);
      const sweep=amt>0.04?(0.5-0.5*Math.cos(updatePlayer._wipePhase*Math.PI*2)):0;
      for(const wp of u.wipers){ const ud=wp.userData; wp.rotation.x=ud.slope; wp.rotation.z=ud.baseZ+ud.side*sweep*0.85; } }
    // brake lights fade in over ~60ms instead of snapping; indicators at a real 1.5 Hz
    const braking=backIn&&vehicleState.speed>0.5||hand;
    u.brakeLamps.forEach(l=>{ const m=l.material; m.userData.tgt=braking?2.6:0.25; m.emissiveIntensity=expDamp(m.emissiveIntensity,m.userData.tgt,16,dt); });
    const blink=Math.floor(elapsed*1.5)%2===0;
    const ind=vehicleState.indicator||0;
    u.indicators.FL.material.emissiveIntensity=ind<0&&blink?2.5:0.1; u.indicators.RL.material.emissiveIntensity=ind<0&&blink?2.5:0.1;
    u.indicators.FR.material.emissiveIntensity=ind>0&&blink?2.5:0.1; u.indicators.RR.material.emissiveIntensity=ind>0&&blink?2.5:0.1;
    if((ind!==0)&&blink&&Math.random()<0.25) audio.click();
    // skid marks under the rear wheels when they lock (hard braking / handbrake) or spin (gravel)
    { const skidding=(hand&&Math.abs(vehicleState.speed)>4)||((surf==='gravel'||surf==='offroad')&&Math.abs(vehicleState.speed)>6&&Math.abs(accelNow)>4)||(braking&&Math.abs(vehicleState.speed)>16);
      if(skidMesh){ skidDist+=Math.abs(vehicleState.speed)*dt;
        if(skidding&&skidDist>0.45){ skidDist=0;
          const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,0));
          q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),vehicleState.heading));
          const m4=new THREE.Matrix4(), sc=new THREE.Vector3(1,1,1), po=new THREE.Vector3(), ch=Math.cos(vehicleState.heading), sh=Math.sin(vehicleState.heading);
          for(const sx of [-1,1]){ const lx2=sx*VEHICLES[S.vehicle].wid*0.38, lz2=VEHICLES[S.vehicle].len*0.30;
            po.set(playerVehicle.position.x+lx2*ch+lz2*sh, (hAt?hAt(playerVehicle.position.x,playerVehicle.position.z):0)+0.04, playerVehicle.position.z-lx2*sh+lz2*ch);
            m4.compose(po,q,sc); skidMesh.setMatrixAt(skidIdx,m4); skidIdx=(skidIdx+1)%220; }
          skidMesh.instanceMatrix.needsUpdate=true; skidMesh.visible=true; } } }
    // fuel & damage wear
    if(engineOn&&(fwdIn||backIn)){ const inf2=nearestRoadInfo(world,playerVehicle.position.x,playerVehicle.position.z);
      const du=Math.abs(vehicleState.speed)*dt, dkm=du*0.012*(world.roadScaleAt?world.roadScaleAt(playerVehicle.position.x,playerVehicle.position.z):2.5);
      S.fuel=clamp(S.fuel-(fuelForKm(dkm,VEHICLES[S.vehicle].kind)/65*100)*(comfort>80?0.9:comfort<40?1.12:1),0,100); }
    if(S.fuel<=0&&Math.abs(vehicleState.speed)<0.5&&fwdIn) toast('Out of fuel! Engine sputtering — coast to a petrol station or walk to one.',3000); audio.beep(120,0.5,'sawtooth',0.15);
    // collisions buildings/props
    collideWorld(dt);
    // audio engine
    const rpm=clamp(Math.abs(vehicleState.speed)/topUnits,0,1)*0.7+(fwdIn?0.3:0);
    audio.setEngine(rpm,engineOn&&inVehicle,Math.abs(vehicleState.speed)*3);
    audio.setDrive({speed:vehicleState.speed*3,surface:surf,slip:Math.abs(vehicleState.steering)*Math.min(1,Math.abs(vehicleState.speed)/12)*0.35,damage:S.damage,inCabin:camMode===2,wet:weather.wet,throttle:fwdIn?1:0,rpm});
    vehicleState.rpm=rpm; vehicleState.engineOn=engineOn&&condition()>2;
  } else {
    // on foot: camera-relative movement with acceleration and world collision
    const viewYaw=camOrbit.followYaw!==undefined?(camOrbit.followYaw+camOrbit.yaw):vehicleState.heading;
    const fx=-Math.sin(viewYaw), fz=-Math.cos(viewYaw); // away from the camera
    let mx=0,mz=0;
    if(keyDown('KeyW','ArrowUp')){ mx+=fx; mz+=fz; }
    if(keyDown('KeyS','ArrowDown')){ mx-=fx; mz-=fz; }
    if(keyDown('KeyA','ArrowLeft')){ mx+=fz; mz-=fx; }
    if(keyDown('KeyD','ArrowRight')){ mx-=fz; mz+=fx; }
    const ml=Math.hypot(mx,mz); if(ml>0){ mx/=ml; mz/=ml; }
    const ud=onFootPerson.userData, vel=ud.walkVel||(ud.walkVel={x:0,z:0});
    const MAXW=7;
    vel.x=expDamp(vel.x,mx*MAXW,10,dt); vel.z=expDamp(vel.z,mz*MAXW,10,dt);
    const wsp=Math.hypot(vel.x,vel.z);
    if(wsp>0.08){
      let nx=onFootPerson.position.x+vel.x*dt, nz=onFootPerson.position.z+vel.z*dt;
      const py=onFootPerson.position.y;
      if(worldData?.colliders) colliderIndexFor(worldData.colliders).query(nx,nz,2.5,c=>{
        if(c.circle){ const rr=(c.r||0.3)+0.4, dx=nx-c.x, dz=nz-c.z, dd=Math.hypot(dx,dz);
          if(dd<rr){ const s=rr/(dd||1); nx=c.x+dx*s; nz=c.z+dz*s; } return false; }
        if(c.y0!==undefined&&(py+1.8)<c.y0) return false; // walk under elevated decks
        const rp=resolvePointOBB(nx,nz,c,0.45); if(rp){ nx=rp.x; nz=rp.z; } return false; });
      onFootPerson.position.x=nx; onFootPerson.position.z=nz;
      onFootPerson.rotation.y=dampAngle(onFootPerson.rotation.y,Math.atan2(vel.x,vel.z),12,dt);
      animatePerson(onFootPerson,elapsed,Math.min(1.25,wsp/4.5));
    } else animatePerson(onFootPerson,elapsed,0.12);
    onFootPerson.position.y=worldData?.heightAt?worldData.heightAt(onFootPerson.position.x,onFootPerson.position.z):0;
    playerVehicle.position.y=(worldData?.heightAt?worldData.heightAt(playerVehicle.position.x,playerVehicle.position.z):0)+(world?.roadLiftAt?world.roadLiftAt(playerVehicle.position.x,playerVehicle.position.z):0.175); playerVehicle.rotation.x=0; playerVehicle.rotation.z=0;
    audio.setEngine(0,false,0); audio.setDrive({speed:0,surface:'asphalt',slip:0,damage:0,inCabin:false});
  }
  if(inVehicle){ const inf=nearestRoadInfo(world,playerVehicle.position.x,playerVehicle.position.z);
    const du=Math.abs(vehicleState.speed)*dt; const dkm=du*0.012*(world.roadScaleAt?world.roadScaleAt(playerVehicle.position.x,playerVehicle.position.z):2.5);
    S.odometer=(S.odometer||0)+dkm; S.tripKm=(S.tripKm||0)+dkm; } // odometer reads represented km, not game units
}
const MASS_BY_KIND={minibus:2.2,bus:4,truck:3.5,bakkie:1.8,car:1.2,police:1.3};
function vehicleMass(spec){ return MASS_BY_KIND[spec?.kind]||1.2; }
function playerOBB(){ const spec=VEHICLES[S.vehicle]; return {x:playerVehicle.position.x,z:playerVehicle.position.z,hw:spec.wid/2,hd:spec.len/2,rot:vehicleState.heading}; }
function collideWorld(dt,pedsOnly=false){
  const p=playerVehicle.position;
  const fx=-Math.sin(vehicleState.heading), fz=-Math.cos(vehicleState.heading);
  let impactVn=0, hit=false;
  const registerHit=(nx,nz,depth,otherMass=Infinity)=>{
    // resolve penetration: push player out along -normal (normal points vehicle -> obstacle)
    const share=otherMass===Infinity?1:(otherMass/(vehicleMass(VEHICLES[S.vehicle])+otherMass));
    p.x-=nx*depth*share; p.z-=nz*depth*share;
    const vn=(fx*vehicleState.speed)*nx+(fz*vehicleState.speed)*nz; // velocity toward obstacle
    if(vn>impactVn) impactVn=vn;
    hit=true; return share;
  };
  if(!pedsOnly){
  // Static world: oriented boxes (buildings/canopies) and circles (posts/poles/trunks), indexed
  const pob=playerOBB(); const cidx=colliderIndexFor(worldData.colliders);
  for(let iter=0;iter<2;iter++){
    let any=false;
    cidx.query(p.x,p.z,10,c=>{
      if(c.y0!==undefined){ const vh=VEHICLES[S.vehicle].h||2.5; if(p.y+vh<c.y0||p.y>c.y1) return false; } // elevated decks/platforms overhead: passing UNDER is not a collision
      const dx=c.x-p.x, dz=c.z-p.z;
      if(c.circle){ if(Math.abs(dx)>6||Math.abs(dz)>6) return false;
        const mtv=circleOBB(pob,c.x,c.z,c.r); if(mtv){ pob.x=p.x; pob.z=p.z; registerHit(mtv.nx,mtv.nz,mtv.depth); any=true; return true; } return false; }
      const bound=(c._bound||0)+5; if(Math.abs(dx)>bound||Math.abs(dz)>bound) return false;
      const mtv=satOBB(pob,c); if(mtv){ registerHit(mtv.nx,mtv.nz,mtv.depth); pob.x=p.x; pob.z=p.z; any=true; return true; } return false; });
    if(any) continue;
    // Moving traffic: OBB vs OBB with mass-based push + impulse along the contact normal
    const spec=VEHICLES[S.vehicle], pm=vehicleMass(spec);
    for(const t of traffic){ const ts=t.mesh.userData.spec; if(!ts) continue;
      const dx=t.pos.x-p.x, dz=t.pos.z-p.z; if(Math.abs(dx)>10||Math.abs(dz)>10) continue;
      const obb={x:t.pos.x,z:t.pos.z,hw:ts.wid/2,hd:ts.len/2,rot:t.mesh.rotation.y};
      const mtv=satOBB(playerOBB(),obb); if(!mtv) continue;
      const tm=vehicleMass(ts); const share=tm/(pm+tm);
      const tvx=Math.sin(t.heading)*t.speed, tvz=Math.cos(t.heading)*t.speed;
      const pvx=fx*vehicleState.speed, pvz=fz*vehicleState.speed;
      const relVn=(pvx-tvx)*mtv.nx+(pvz-tvz)*mtv.nz;
      p.x-=mtv.nx*mtv.depth*share; p.z-=mtv.nz*mtv.depth*share;
      t.pos.x+=mtv.nx*mtv.depth*(1-share); t.pos.z+=mtv.nz*mtv.depth*(1-share);
      const tvn=tvx*mtv.nx+tvz*mtv.nz, pvn=pvx*mtv.nx+pvz*mtv.nz; // who is closing on whom
      if(relVn>0){
        vehicleState.speed-=relVn*(tm/(pm+tm))*1.35;
        if(tvn>pvn+1){ t.speed=Math.max(0,t.speed-(tvn-pvn)*0.8); t._blockedT=Math.max(t._blockedT||0,2); } // NPC hit me: brake, don't accelerate
        else t.speed+=relVn*(pm/(pm+tm))*0.7;
        if(relVn>impactVn) impactVn=relVn; }
      hit=true; any=true; break;
    }
    if(!any){ for(const tr of trains){ for(const car of tr.cars){ if(car.x===undefined) continue;
      const dx=car.x-p.x, dz=car.z-p.z; if(Math.abs(dx)>8||Math.abs(dz)>8) continue;
      { const vh=VEHICLES[S.vehicle].h||2.5, tBot=car.position.y+0.5, tTop=car.position.y+4.2; if(p.y+vh<tBot||p.y>tTop) continue; } // train on a bridge overhead: driving under it is not a collision
      const mtv=satOBB(pob,{x:car.x,z:car.z,hw:1.5,hd:9.7,rot:car.rotation.y}); if(mtv){ registerHit(mtv.nx,mtv.nz,mtv.depth,6); any=true; break; } } if(any) break; } } // true train-car rectangle (was a fat centre circle that false-hit beside/under trains)
    if(!any) break;
  }
  }
  // Pedestrians: soft push-out in vehicle space (they stagger aside, never clip through)
  if(inVehicle){ const spec=VEHICLES[S.vehicle]; const h=vehicleState.heading, cs=Math.cos(h), sn=Math.sin(h);
    for(const ped of peds){ const dx=ped.pos.x-p.x, dz=ped.pos.z-p.z; if(Math.abs(dx)>6||Math.abs(dz)>6) continue;
      const lx=dx*cs-dz*sn, lz=dx*sn+dz*cs;
      const hw=spec.wid/2+0.45, hd=spec.len/2+0.45;
      if(Math.abs(lx)<hw&&Math.abs(lz)<hd){
        const penX=hw-Math.abs(lx), penZ=hd-Math.abs(lz); let nlx=lx,nlz=lz;
        if(penX<penZ) nlx=lx>=0?hw:-hw; else nlz=lz>=0?hd:-hd;
        ped.pos.x=p.x+(nlx*cs+nlz*sn); ped.pos.z=p.z+(-nlx*sn+nlz*cs);
        ped.pos.y=worldData.heightAt?worldData.heightAt(ped.pos.x,ped.pos.z):0;
        ped.startle=1; ped.startleDir=Math.atan2(ped.pos.x-p.x,ped.pos.z-p.z); ped.target=null;
        if(Math.abs(vehicleState.speed)>2.5&&elapsed>(collideWorld._pedCd||0)){ collideWorld._pedCd=elapsed+3; stats.collisions++; toast('Careful — you clipped a pedestrian! Slow down near people.'); if(shift&&onboardCount()>0) speech('Haibo! Watch the people!'); audio.beep(300,0.18,'square',0.14); }
      } } }
  if(hit&&impactVn>3&&elapsed>(collideWorld._cd||0)){ collideWorld._cd=elapsed+0.5;
    const impact=impactVn; S.damage=clamp((S.damage||0)+impact*0.55*preset().damage,0,100); recordEvent(telemetry,'crash',playerVehicle.position.x,playerVehicle.position.z);
    stats.collisions++; vehicleState.speed-=impactVn*0.35; audio.beep(90,0.25,'sawtooth',0.25);
    hitStop=0.09; shakeAmp=Math.min(1.1,0.35+impact*0.02); flashHit(); vibrateGamepad(0.8,200);
    toast(`Collision! Damage ${Math.round(S.damage)}% — passengers are rattled. Repair at Garage/petrol.`);
    if(shift&&onboardCount()>0) speech('Haibo! Slow down, driver!');
  } else if(hit){ vehicleState.speed*=0.55; }
}

function pollGamepad(){
  padInput={up:false,down:false,left:false,right:false,hand:false};
  if(!navigator.getGamepads) return;
  for(const gp of navigator.getGamepads()){ if(!gp) continue;
    const dz=(v,d=0.08)=>Math.abs(v)<d?0:Math.sign(v)*(Math.abs(v)-d)/(1-d); // dead zone
    const curve=(v,e=1.6)=>Math.sign(v)*Math.pow(Math.abs(v),e); // finer control near centre
    const ax=curve(dz(gp.axes[0]||0,0.08)), ay=dz(gp.axes[1]||0,0.12);
    const trig=i=>{ const b=gp.buttons[i]; return typeof b?.value==='number'?b.value:(b?.pressed?1:0); };
    padInput.left=ax<-0.25||!!gp.buttons[14]?.pressed; padInput.right=ax>0.25||!!gp.buttons[15]?.pressed;
    padInput.up=ay<-0.4||trig(7)>0.15; padInput.down=ay>0.4||trig(6)>0.15; // triggers are first-class throttle/brake
    padInput.hand=!!gp.buttons[1]?.pressed; padInput.steer=clamp(ax,-1,1); padInput.clutch=!!gp.buttons[4]?.pressed;
    padInput.lookX=dz(gp.axes[2]||0,0.18); padInput.lookY=dz(gp.axes[3]||0,0.18); // right stick: look around in the cabin
    const edge=(i)=>gp.buttons[i]?.pressed&&!padPrev[i];
    if(edge(0)) toggleEnterExit();
    if(edge(2)&&inVehicle) interact();
    if(edge(3)) cycleCamera();
    if(edge(9)) togglePause(!paused);
    gp.buttons.forEach((b,i)=>padPrev[i]=!!b.pressed);
    break; }
}
function vibrateGamepad(strength=0.7,dur=180){ try{ const gp=[...(navigator.getGamepads?.()||[])].find(g=>g&&g.vibrationActuator); gp?.vibrationActuator?.playEffect('dual-rumble',{duration:dur,strongMagnitude:strength,weakMagnitude:strength*0.6}); }catch(e){} }
// Continuous feedback: gravel/concrete texture, near-limit tyre scrub and speed, without spamming the actuator.
function updateGamepadFeel(){
  if(!inVehicle||!S.settings.rumble) return;
  if(elapsed-(updateGamepadFeel._t||0)<0.12) return; updateGamepadFeel._t=elapsed;
  const rough=(vehicleState.surface==='gravel'||vehicleState.surface==='offroad')?0.45:0.06;
  const spd=Math.min(1,Math.abs(vehicleState.speed)/30);
  const slip=physicsRig?.debug?.().wheels?.reduce((m,w)=>Math.max(m,Math.abs(w.slipAngle||0)),0)||0;
  const scrub=clamp((slip-0.12)*2.2,0,0.5);
  const amt=clamp((rough+scrub*0.7)*spd*(S.settings.rumbleStrength??1),0,0.85);
  try{ const gp=[...(navigator.getGamepads?.()||[])].find(g=>g&&g.vibrationActuator);
    gp?.vibrationActuator?.playEffect('dual-rumble',{duration:110,strongMagnitude:amt,weakMagnitude:amt*0.55}); }catch(e){}
}
function startRefuelChannel(){
  if(refuelChannel) return;
  const px=playerVehicle?.position.x||0, pz=playerVehicle?.position.z||0;
  if(ignition){ toast('Turn the ignition OFF before refuelling — press I. Fuel vapour and sparks do not mix!'); audio.beep(220,0.2,'square',0.15); logDispatch('Refuel refused: ignition on','alert'); return; }
  const grade=S.settings.fuelGrade||'diesel';
  if(wrongFuel(grade,VEHICLES[S.vehicle].kind)&&Math.random()<0.7){ S.damage=clamp((S.damage||0)+8,0,100); physicsRig?.repair?.();
    toast(`Wrong fuel! ${VEHICLES[S.vehicle].short} needs ${VEHICLES[S.vehicle].kind==='minibus'?'diesel':'petrol'} — engine damage +8%.`); audio.fine(); }
  const {cost,litres,price}=refuelCostFull();
  if(S.fuel>97){ toast('Tank is already full.'); return; }
  if(S.wallet<cost){ pulseMoney(true); toast(`Fuel needs ${fmtR(cost)} for ${litres.toFixed(0)}L — wallet ${fmtR(S.wallet)}.`); return; }
  refuelChannel={t:0,dur:2.4,from:S.fuel,to:100,cost};
  fuelAttendant=worldData.petrols.find(pt=>Math.hypot(pt.x-px,pt.z-pz)<18)?.attendant||null;
  if(fuelAttendant){ fuelAttendant.userData.walkT=0; fuelAttendant.userData.greeted=false; }
  const greet=['Molo, how much?','Sanibonani! Fill up?','Dumela, driver — fill?','Howzit! Fill up, baas?'][Math.floor(Math.random()*4)];
  speech(`Attendant: ${greet}`);
  $('channelBar').classList.remove('hidden'); $('channelLabel').textContent='Attendant is filling '+litres.toFixed(0)+'L — stay stopped…';
  audio.beep(520,0.12,'sine',0.12);
}
function updateRefuelChannel(dtSim){
  if(!refuelChannel) return;
  const ch=refuelChannel;
  if(!inVehicle||Math.abs(vehicleState.speed)>2){ const paid=Math.round(ch.cost*(ch.t/ch.dur)); S.wallet-=paid; if(paid>0) toast(`Refuel stopped — paid ${fmtR(paid)} for partial fill.`); refuelChannel=null; $('channelBar').classList.add('hidden'); return; }
  ch.t+=dtSim; const pr=clamp(ch.t/ch.dur,0,1);
  S.fuel=ch.from+(ch.to-ch.from)*pr;
  $('channelFill').style.width=(pr*100)+'%'; $('channelLabel').textContent=`Attendant pumping… ${Math.round(pr*100)}%`;
  // Attendant walks to the driver's window, works the pump, then waves and returns.
  if(fuelAttendant){ const u=fuelAttendant.userData, home=u.home;
    const tx=playerVehicle.position.x+1.4, tz=playerVehicle.position.z+1.2;
    u.walkT=Math.min(1,(u.walkT||0)+dtSim*0.7);
    const k=u.walkT*u.walkT*(3-2*u.walkT);
    fuelAttendant.position.x=home.x+(tx-home.x)*k; fuelAttendant.position.z=home.z+(tz-home.z)*k;
    fuelAttendant.position.y=worldData.heightAt(fuelAttendant.position.x,fuelAttendant.position.z);
    fuelAttendant.rotation.y=Math.atan2(tx-fuelAttendant.position.x,tz-fuelAttendant.position.z)+Math.PI;
    const step=Math.sin(elapsed*9)*(1-k)*0.35;
    u.legs[0].rotation.x=step; u.legs[1].rotation.x=-step;
    u.arms[0].rotation.x=pr<1?-0.8:Math.sin(elapsed*7)*0.5; // nozzle / wave goodbye
    if(pr>=1&&!u.greeted){ u.greeted=true; audio.beep(660,0.08,'square',0.05); } }
  if(pr>=1){
    S.wallet-=ch.cost; refuelChannel=null; $('channelBar').classList.add('hidden');
    toast(`Filled ${litres.toFixed(0)}L for ${fmtR(ch.cost)} @ R${price.toFixed(2)}/L — tip with T (R5), wash J, checks K`);
    tipWindow=elapsed+8; audio.cash(); saveGame(true);
    if(fuelAttendant){ const u=fuelAttendant.userData; u.returnT=0; }
  }
}
function updateFuelAttendant(dt){
  if(tipWindow>0&&elapsed>tipWindow){ tipWindow=0; if(fuelAttendant){ const u=fuelAttendant.userData; u.returnT=0; } }
  if(!fuelAttendant||refuelChannel) return;
  const u=fuelAttendant.userData, home=u.home;
  if(!u.returnT&&u.returnT!==0) return; // never used the attendant
  u.returnT=Math.min(1,(u.returnT||0)+dt*0.4);
  fuelAttendant.position.x+= (home.x-fuelAttendant.position.x)*Math.min(1,dt*2);
  fuelAttendant.position.z+= (home.z-fuelAttendant.position.z)*Math.min(1,dt*2);
  fuelAttendant.position.y=worldData.heightAt(fuelAttendant.position.x,fuelAttendant.position.z);
  for(const l of u.legs) l.rotation.x=Math.sin(elapsed*8)*0.3;
  for(const a of u.arms) a.rotation.x=0.1;
}
function spawnDayCauses(){
  activeCauses=[];
  if(worldRoot) for(const c of [...worldRoot.children]) if(c.userData?.cause) worldRoot.remove(c); // causes live in worldRoot after the floating-origin migration
  const cause=causeFor(day,0); if(!cause) return;
  // place a visible obstruction on a busy local road near a named place
  const ids=Object.keys(PLACES); const pl=PLACES[ids[(day*7)%ids.length]];
  const rk=rankFor(pl.id); const x=(rk?rk.x:pl.x)+16, z=(rk?rk.z:pl.z)-12;
  const g=new THREE.Group();
  if(cause==='accident'||cause==='breakdown'){
    const car=buildVehicleMesh(THREE,cause==='breakdown'?'quantum':'corolla',{color:0x991b1b,plain:true}); car.position.set(0,0,0); car.rotation.y=0.4; g.add(car);
  } else {
    for(let i=0;i<6;i++){ const cone=new THREE.Mesh(new THREE.ConeGeometry(0.4,1,8),new THREE.MeshStandardMaterial({color:0xf97316})); cone.position.set(-4+i*1.6,0.5,0); g.add(cone); }
  }
  g.position.set(x,worldData.heightAt(x,z),z); g.userData.cause=true; worldRoot.add(g);
  activeCauses.push({type:cause,x,z,r:22});
  toast('Road ahead: '+CAUSES[cause].label+' — expect a queue.');
}
// ---------- Pulsing stop boxes: every action has a visible place to stop and align ----------
const stopBoxes=new Map();
let rankBoxCool=0, officer=null, nextOfficerAt=110;
function stopBox(kind,color){
  let b=stopBoxes.get(kind); if(b) return b;
  const grp=new THREE.Group();
  const ring=new THREE.Mesh(new THREE.RingGeometry(0.86,1.0,40),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.5,side:THREE.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2; ring.position.y=0.07; grp.add(ring);
  for(let i=0;i<4;i++){ const tick=new THREE.Mesh(new THREE.PlaneGeometry(0.30,0.07),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.8,side:THREE.DoubleSide,depthWrite:false}));
    tick.rotation.x=-Math.PI/2; tick.rotation.z=i*Math.PI/2; tick.position.set(Math.cos(i*Math.PI/2)*0.92,0.075,Math.sin(i*Math.PI/2)*0.92); grp.add(tick); }
  const arrow=new THREE.Mesh(new THREE.ConeGeometry(0.28,0.7,4),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.85}));
  arrow.rotation.x=Math.PI; arrow.position.y=1.7; grp.add(arrow);
  grp.visible=false; worldRoot.add(grp);
  b={grp,ring,arrow,x:0,z:0,r:8,active:false}; stopBoxes.set(kind,b); return b;
}
function stopLabel(b,text){
  if(b._labelText===text) return; b._labelText=text;
  if(!b.label){ b.label=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,depthWrite:false})); b.label.scale.set(5.2,1.3,1); b.label.position.y=3.0; b.grp.add(b.label); }
  const c=document.createElement('canvas'); c.width=256; c.height=64; const g=c.getContext('2d');
  g.fillStyle='rgba(6,20,30,0.88)'; g.beginPath(); g.roundRect(2,2,252,60,12); g.fill();
  g.strokeStyle='rgba(255,255,255,0.85)'; g.lineWidth=3; g.beginPath(); g.roundRect(6,6,244,52,10); g.stroke();
  g.fillStyle='#f8fafc'; g.textAlign='center'; g.font='900 30px Arial'; g.fillText(text,128,42);
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;
  b.label.material.map?.dispose(); b.label.material.map=tex; b.label.material.needsUpdate=true;
}
function setStopBox(kind,x,z,r,color=0x22c55e,label=null){ const b=stopBox(kind,color); b.x=x;b.z=z;b.r=r;b.active=true; b.grp.visible=true;
  const gy=(worldData?.heightAt?worldData.heightAt(x,z):0)+(world?.roadLiftAt?world.roadLiftAt(x,z):0.175);
  b.grp.position.set(x,gy+0.04,z);
  if(label) stopLabel(b,label); }
function clearStopBox(kind){ const b=stopBoxes.get(kind); if(b){ b.active=false; b.grp.visible=false; } }
function updateStopBoxes(dt){
  if(!built||!playerVehicle) return;
  const px=playerVehicle.position.x,pz=playerVehicle.position.z,spd=Math.abs(vehicleState.speed);
  // Rank bay: drive into the pulsing box to open the route board (F still works too).
  if(inShiftFree()&&inVehicle){
    let best=null,bd=1e9; for(const rk of worldData.ranks){ const d=Math.hypot(rk.x-px,rk.z-pz); if(d<bd){bd=d;best=rk;} }
    if(best&&bd<70){ setStopBox('rank',best.x,best.z,9,0xfacc15);
      if(bd<9&&spd<3&&elapsed>rankBoxCool){ rankBoxCool=elapsed+6; interact(); } }
    else clearStopBox('rank');
  } else clearStopBox('rank');
  if(shift){
    // Pickup boxes for EVERY commuter hailing along our route (hand up, going our way),
    // each labelled with their destination, so the player has a place to stop for each one.
    const wantedBoard=new Set();
    if(onboardCount()<capacity()){
      // one box per hailing spot+destination (several commuters at one bay share a box)
      const groups=new Map();
      for(const q of shift.passengers){ if(q.state!=='waiting') continue;
        const hx=q.hailX??q.x, hz=q.hailZ??q.z, key=q.destId+'|'+Math.round(hx/3)+'|'+Math.round(hz/3);
        const gp=groups.get(key)||{x:hx,z:hz,destId:q.destId,list:[]}; gp.list.push(q); groups.set(key,gp); }
      const hail=[...groups.values()].map(o=>({...o,d:Math.hypot(o.x-px,o.z-pz)})).filter(o=>o.d<120).sort((a,b)=>a.d-b.d).slice(0,3);
      for(const gp of hail){ const k='board_'+gp.destId+'_'+Math.round(gp.x)+'_'+Math.round(gp.z); wantedBoard.add(k);
        setStopBox(k,gp.x,gp.z,5,0x22c55e,PLACES[gp.destId].name.split(' ')[0].toUpperCase()+(gp.list.length>1?' ×'+gp.list.length:''));
        if(insideStopBox({x:gp.x,z:gp.z,r:5},px,pz)&&spd<1.5) for(const q of gp.list) boardPassenger(q); }
    }
    for(const k of [...stopBoxes.keys()]) if(k.startsWith('board_')&&!wantedBoard.has(k)) clearStopBox(k);
    // A box at EVERY onboard passenger's stop, not just the nearest: each destination gets its
    // own labelled box, so a passenger getting off somewhere that is not the route destination
    // still has a clear place to be dropped. Boxes fade out once that stop is behind us.
    const wanted=new Set(), byDest=new Map();
    for(const q of shift.passengers){ if(q.state!=='onboard') continue; byDest.set(q.destId,(byDest.get(q.destId)||0)+1); }
    const dropList=[...byDest.entries()].map(([destId,n])=>{ const pl=PLACES[destId], rk=rankFor(destId);
      return {destId,n,x:rk?rk.x:pl.x,z:rk?rk.z:pl.z,d:stopDist(destId,px,pz)}; }).sort((a,b)=>a.d-b.d);
    for(const it of dropList){ if(it.d>=90) continue; const k='drop_'+it.destId; wanted.add(k);
      setStopBox(k,it.x,it.z,10,0x38bdf8,PLACES[it.destId].name.split(' ')[0].toUpperCase()+(it.n>1?' ×'+it.n:'')); }
    for(const k of [...stopBoxes.keys()]) if(k.startsWith('drop_')&&!wanted.has(k)) clearStopBox(k);
  } else { for(const k of [...stopBoxes.keys()]) if(k.startsWith('board_')||k.startsWith('drop_')) clearStopBox(k); }
  updateTrafficStop(dt);
  // pulse
  for(const b of stopBoxes.values()){ if(!b.active) continue;
    const k=1+0.06*Math.sin(elapsed*4.2); b.grp.scale.setScalar(k);
    b.ring.material.opacity=0.35+0.2*Math.sin(elapsed*4.2); b.arrow.position.y=1.6+0.22*Math.sin(elapsed*3.1); b.grp.rotation.y+=dt*0.5; }
}
function inShiftFree(){ return !shift; }
// Traffic officer: sometimes stops you and directs you to the side of the road.
function updateTrafficStop(){
  if(!inVehicle||!playerVehicle) return;
  const px=playerVehicle.position.x,pz=playerVehicle.position.z;
  if(!officer&&elapsed>nextOfficerAt){
    nextOfficerAt=elapsed+160+Math.random()*160;
    const h=vehicleState.heading, fx=-Math.sin(h), fz=-Math.cos(h);
    const x=px+fx*38-fz*13, z=pz+fz*38+fx*13; // left verge, ahead
    const inf=nearestRoadInfo(world,x,z); if(inf.dist<7) return;
    const grp=new THREE.Group();
    const per=makePerson(THREE,4242); per.rotation.y=Math.atan2(px-x,pz-z); grp.add(per);
    const paddle=new THREE.Mesh(new THREE.PlaneGeometry(0.45,0.55),new THREE.MeshBasicMaterial({color:0xdc2626,side:THREE.DoubleSide}));
    paddle.position.set(0,1.5,0.35); grp.add(paddle);
    const vest=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.6,0.32),new THREE.MeshStandardMaterial({color:0xfacc15,roughness:0.7}));
    vest.position.set(0,1.15,0); grp.add(vest);
    grp.position.set(x,worldData.heightAt(x,z),z); worldRoot.add(grp);
    officer={grp,x,z,state:'waiting',t0:elapsed};
    toast('Traffic officer ahead — pull over into the red box.');
  }
  if(!officer) return;
  if(officer.state==='waiting'){
    setStopBox('inspect',officer.x,officer.z,6,0xef4444);
    if(insideStopBox({x:officer.x,z:officer.z,r:6},px,pz)&&Math.abs(vehicleState.speed)<1.5){
      officer.state='done'; officer.leaveAt=elapsed+2.5;
      const bad=[]; if((S.damage||0)>50) bad.push('vehicle condition'); if(onboardCount()>capacity()) bad.push('overloading');
      if(bad.length){ applyFine('roadworthiness','Officer inspection: '+bad.join(', ')); }
      else { S.reputation=clamp((S.reputation||70)+1,0,100); toast('Officer: "Licence and permit in order — drive safe, driver." +1 reputation'); audio.beep(660,0.1,'sine',0.1); }
    } else if(Math.hypot(px-officer.x,pz-officer.z)>75){
      officer.state='done'; officer.leaveAt=elapsed+2.5; applyFine('illegalParking','You failed to stop for a traffic officer');
    }
  } else if(elapsed>officer.leaveAt){ clearStopBox('inspect'); worldRoot.remove(officer.grp); officer=null; }
}
function updateRankLife(dt){
  if(!built||!worldData) return;
  const raining=_wxAmt('rain')>0.3;
  const dark=loadshedding(clock,day,0)&&(clock<6||clock>18.2);
  for(const rk of worldData.ranks){
    for(const um of (rk.umbrellas||[])){ if(um.visible!==raining) um.visible=raining; }
    for(const h of (rk.hawkers||[])){
      // hawkers pack up their canopy in heavy rain; idle wave otherwise
      if(h.stall){ const storm=raining&&_wxAmt('rain')>0.6; h.stall.visible=!storm; if(h.vendor) h.vendor.visible=!storm; }
      if(h.arm&&h.vendor) h.arm.rotation.x=Math.sin(elapsed*1.7+h.x)*0.35;
    }
    if(rk.guard&&rk.guard.visible!==false) rk.guard.rotation.y=Math.sin(elapsed*0.4+rk.x)*0.25;
  }
  // Loadshedding: forecourt and street lighting dies, stations run dark.
  if(dark&&worldData.lampMaterial){ worldData.lampMaterial.emissiveIntensity=0; worldData.lampMaterial.emissive.setHex(0x000000); }
  for(const pt of worldData.petrols||[]){ if(pt.seller) pt.seller.rotation.y=Math.sin(elapsed*0.5+pt.x)*0.2;
    if(pt.guard&&!dark) pt.guard.rotation.y=Math.sin(elapsed*0.3+pt.z)*0.25; }
  updateRankLife.dark=dark;
  if(dark&&!updateRankLife._warned){ updateRankLife._warned=true; toast('Loadshedding — lights out at the rank and pumps. Taxi: be careful.'); }
  if(!dark) updateRankLife._warned=false;
}
function updateDust(dt){
  if(!dustPoints||!inVehicle||!playerVehicle) { if(dustPoints) dustPoints.visible=false; if(smokePoints) smokePoints.visible=false; return; }
  const surf=vehicleState.surface;
  const slipNow=physicsRig?.ready?physicsRig.debug().wheels.reduce((m,w)=>Math.max(m,Math.abs(w.slipAngle||0)),0):0;
  const dusty=((surf==='gravel'||surf==='offroad')&&Math.abs(vehicleState.speed)>4)||(slipNow>0.16&&Math.abs(vehicleState.speed)>6); // tyre scrubbing on tar too
  dustPoints.visible=dusty||dustData.some(d=>d.life>0);
  const arr=dustPoints.geometry.attributes.position;
  if(dusty){ dustAcc+=dt*30;
    const fx=-Math.sin(vehicleState.heading), fz=-Math.cos(vehicleState.heading);
    let spawned=0;
    for(let i=0;i<dustData.length&&spawned<dustAcc;i++){ const d=dustData[i]; if(d.life>0) continue;
      d.life=0.7+Math.random()*0.7; const side=Math.random()<0.5?-1:1;
      const bx=playerVehicle.position.x-fx*VEHICLES[S.vehicle].len*0.32 - fz*side*0.8, bz=playerVehicle.position.z-fz*VEHICLES[S.vehicle].len*0.32 + fx*side*0.8;
      arr.setXYZ(i,bx,playerVehicle.position.y+0.35,bz);
      d.vx=-fx*vehicleState.speed*0.25+(Math.random()-0.5)*2; d.vz=-fz*vehicleState.speed*0.25+(Math.random()-0.5)*2; d.vy=1+Math.random()*1.6; spawned++; }
    dustAcc-=spawned; if(dustAcc>40)dustAcc=40;
  }
  for(let i=0;i<dustData.length;i++){ const d=dustData[i]; if(d.life<=0){ arr.setY(i,-50); continue; } d.life-=dt;
    arr.setX(i,arr.getX(i)+d.vx*dt); arr.setY(i,arr.getY(i)+d.vy*dt); arr.setZ(i,arr.getZ(i)+d.vz*dt); d.vy-=dt*0.6; }
  arr.needsUpdate=true;
  // Engine smoke when damaged (condition < 65) + a cold-start puff when the ignition comes on
  if(smokePoints){ const cond=condition(); const cold=inVehicle&&(elapsed-coldStartAt)<1.1;
    const smoking=(cold||cond<65)&&vehicleState.engineOn!==false;
    smokePoints.visible=smoking||smokeData.some(d=>d.life>0);
    const sarr=smokePoints.geometry.attributes.position;
    if(smoking){ smokeAcc+=cold?dt*26:dt*(65-cond)*0.9+dt*4;
      const fx=-Math.sin(vehicleState.heading), fz=-Math.cos(vehicleState.heading); let spawned=0;
      for(let i=0;i<smokeData.length&&spawned<smokeAcc;i++){ const d=smokeData[i]; if(d.life>0) continue; d.life=0.8+Math.random()*0.8;
        const back=cold?-VEHICLES[S.vehicle].len*0.48:VEHICLES[S.vehicle].len*0.3; // cold puffs from the exhaust
        sarr.setXYZ(i,playerVehicle.position.x+fx*back+(Math.random()-0.5),playerVehicle.position.y+(cold?0.45:1.15),playerVehicle.position.z+fz*back+(Math.random()-0.5));
        d.vx=(Math.random()-0.5)*0.8-fx*vehicleState.speed*0.12; d.vy=(cold?0.5:1.4)+Math.random()*1.4; d.vz=(Math.random()-0.5)*0.8-fz*vehicleState.speed*0.12; spawned++; }
      smokeAcc-=spawned; if(smokeAcc>30)smokeAcc=30; }
    for(let i=0;i<smokeData.length;i++){ const d=smokeData[i]; if(d.life<=0){ sarr.setY(i,-50); continue; } d.life-=dt;
      sarr.setX(i,sarr.getX(i)+d.vx*dt); sarr.setY(i,sarr.getY(i)+d.vy*dt); sarr.setZ(i,sarr.getZ(i)+d.vz*dt); }
    sarr.needsUpdate=true; }
}

// ---------- Environment ----------
const SKY_KEYS=[{h:0,c:new THREE.Color(0x0a1026),fog:0x111827,sun:0x223,si:0.08,hi:0.25},{h:5.5,c:new THREE.Color(0x2b3a67),fog:0x334155,sun:0xff9a5c,si:0.5,hi:0.4},{h:7,c:new THREE.Color(0xf7b267),fog:0xf2c99a,sun:0xffb36b,si:1.3,hi:0.6},{h:9,c:new THREE.Color(0x87b5d9),fog:0xcfe8f5,sun:0xffffff,si:2.3,hi:0.95},{h:16,c:new THREE.Color(0x8fc1e9),fog:0xd6ecf5,sun:0xfff3d6,si:2.1,hi:0.9},{h:18.5,c:new THREE.Color(0xf2994a),fog:0xe8a87c,sun:0xff8c42,si:1.0,hi:0.55},{h:20,c:new THREE.Color(0x1e2a52),fog:0x1f2937,sun:0x7788ff,si:0.18,hi:0.35},{h:24,c:new THREE.Color(0x0a1026),fog:0x111827,sun:0x223,si:0.08,hi:0.25}];
function skyAt(h){
  let a=SKY_KEYS[0],b=SKY_KEYS[SKY_KEYS.length-1];
  for(let i=1;i<SKY_KEYS.length;i++){ if(h<SKY_KEYS[i].h){ a=SKY_KEYS[i-1]; b=SKY_KEYS[i]; break; } }
  const t=clamp((h-a.h)/Math.max(0.001,(b.h-a.h)),0,1);
  return {bg:a.c.clone().lerp(b.c,t),fog:new THREE.Color(a.fog).lerp(new THREE.Color(b.fog),t),sun:a.sun,bSi:a.si+(b.si-a.si)*t,hi:a.hi+(b.hi-a.hi)*t};
}
function currentProvince(){ const p=playerVehicle?.position; return world&&p?provinceAt(p.x,p.z,PLACES):'Gauteng'; }
function pickAutoWeather(){
  const h=clock, w=weatherWeights(currentProvince(), monthOfDay(day), h); // region + season climate
  if(weather.current==='rain') w.rain+=10;                      // storms persist a while
  let total=0; for(const k in w) total+=Math.max(0,w[k]);
  let r=Math.random()*total;
  for(const k in w){ r-=Math.max(0,w[k]); if(r<=0) return k; }
  return 'sunny';
}
const _wxAmt=k=>((weather.prev===k?1:0)*(1-weather.mix))+((weather.current===k?1:0)*weather.mix);
const _colWhite=new THREE.Color(0xffffff), _colWetRoad=new THREE.Color(0xb4bac2);
function pickAnimalTarget(a){
  const rhOf=info=> info.freeway?((info.cls||'')[0]==='N'?11:9.5):(info.cls||'').startsWith('R')?7.5:(info.cls||'').startsWith('M')?7:info.surf==='gravel'?4.5:6;
  for(let tries=0;tries<8;tries++){
    const ang=Math.random()*Math.PI*2, rad=8+Math.random()*55;
    const x=a.home.x+Math.cos(ang)*rad, z=a.home.z+Math.sin(ang)*rad;
    const info=nearestRoadInfo(world,x,z), rh=rhOf(info);
    if(info.dist>=rh+2.5){ a.tx=x; a.tz=z; return; }
    const side=((x-info.px)*info.nx+(z-info.pz)*info.nz)>=0?1:-1; // stay on the verge, off the carriageway
    a.tx=info.px+info.nx*side*(rh+3); a.tz=info.pz+info.nz*side*(rh+3); return; }
  a.tx=a.home.x; a.tz=a.home.z;
}
function spawnAircraft(a){
  const px=playerVehicle?.position.x??S.pos.x, pz=playerVehicle?.position.z??S.pos.z;
  const ang=Math.random()*Math.PI*2;
  if(a.kind==='jet'){ const d=1500+Math.random()*500; a.mesh.position.set(px+Math.cos(ang)*d,a.alt,pz+Math.sin(ang)*d);
    const tx=px+(Math.random()-0.5)*2400, tz=pz+(Math.random()-0.5)*2400; // cross over the player
    a.heading=Math.atan2(-(tx-a.mesh.position.x),-(tz-a.mesh.position.z)); }
  else if(a.kind==='prop'){ const ids=Object.keys(PLACES); const p=PLACES[ids[Math.floor(Math.random()*ids.length)]];
    a.mesh.position.set(p.x,a.alt,p.z); a.tx=p.x; a.tz=p.z; a.heading=Math.random()*6.28; }
  else { a.cx=px; a.cz=pz; a.ang=ang; a.mesh.position.set(px+Math.cos(ang)*55,a.alt,pz+Math.sin(ang)*55); }
}
function updateEnvironment(dt){
  clock+=dt*(1/45); if(clock>=24){ clock-=24; day++; toast(`Day ${day} in ${currentProvince()}`); applyBusinessIncome(); spawnDayCauses(); }
  const sky=skyAt(clock), grade=gradeAt(clock);
  const amtRain=_wxAmt('rain'), amtFog=_wxAmt('fog'), amtCloud=_wxAmt('cloudy');
  const isRain=weather.current==='rain', isFog=weather.current==='fog', isCloud=weather.current==='cloudy';
  weather.wet=amtRain>0.35;
  const _colSun=new THREE.Color(grade.sun), _colSky=new THREE.Color(grade.sky), _colGround=new THREE.Color(grade.ground), _colTint=new THREE.Color(grade.tint);
  scene.background.copy(sky.bg);
  if(amtCloud>0.01) scene.background.lerp(new THREE.Color(0x9aa5b1),amtCloud*0.45);
  if(amtRain>0.01) scene.background.lerp(new THREE.Color(0x5b6b7a),amtRain*0.5);
  if(amtFog>0.01) scene.background.lerp(new THREE.Color(0xd8dee6),amtFog*0.55);
  scene.fog.color.copy(sky.fog);
  if(amtFog>0.01) scene.fog.color.lerp(new THREE.Color(0xd8dee6),amtFog*0.6);
  if(amtRain>0.01) scene.fog.color.lerp(new THREE.Color(0x6b7c8c),amtRain*0.5);
  scene.fog.near=Math.max(24,300-amtRain*220-amtFog*260-amtCloud*120);
  scene.fog.far=Math.max(320,2600-amtRain*1500-amtFog*2050-amtCloud*1200);
  const sunAngle=((clock-6)/12)*Math.PI; const elev=Math.sin(sunAngle);
  const px=playerVehicle.position.x,pz=playerVehicle.position.z;
  sun.position.set(px-worldOrigin.x+Math.cos(sunAngle)*420, Math.max(70,elev*420), pz-worldOrigin.z-260);
  sun.target.position.set(px-worldOrigin.x,0,pz-worldOrigin.z);
  { const ext=camMode===3?240:135; const sc=sun.shadow.camera; if(Math.abs(sc.right-ext)>2){ sc.left=-ext; sc.right=ext; sc.top=ext; sc.bottom=-ext; sc.updateProjectionMatrix(); } }
  scene.environmentIntensity=0.62*Math.max(0.12,sky.bSi/2.2)*(1-amtRain*0.35-amtFog*0.3); // HDRI dimmed by night/rain
  if(skyDome&&skyUniforms){ skyDome.position.set(px-worldOrigin.x,0,pz-worldOrigin.z); // sky dome is on the real scene, so it follows render-space origin skyUniforms.top.value.copy(scene.background).multiplyScalar(0.62); skyUniforms.horizon.value.copy(scene.fog.color);
    skyUniforms.sunDir.value.set(sun.position.x-px,sun.position.y,sun.position.z-pz);
    skyUniforms.sunColor.value.copy(sun.color); skyUniforms.sunI.value=clamp(elev*1.4,0.04,1)*sky.si*0.5; }
  sun.intensity=sky.bSi*Math.max(0.3,1-amtRain*0.65-amtCloud*0.25-amtFog*0.5);
  hemi.intensity=sky.hi*Math.max(0.55,1-amtRain*0.2-amtCloud*0.1);
  // single graded palette: sun, sky light, bounced ground light and ground tint all agree
  sun.color.copy(_colSun);
  hemi.color.copy(_colSky); hemi.groundColor.copy(_colGround);
  if(worldData.groundMaterial){ worldData.groundMaterial.color.copy(_colWhite).lerp(_colTint,0.45); } // grade, don't wash out the region colours
  if(renderer) renderer.toneMappingExposure=gradedExposure(grade,{rain:amtRain,fog:amtFog,cloud:amtCloud});
  const night=clock<6||clock>18.2;
  if(worldData.lampMaterial){ const dark=updateRankLife?.dark; worldData.lampMaterial.emissive.setHex(night&&!dark?0xffb84d:0x000000); worldData.lampMaterial.emissiveIntensity=night&&!dark?1.6:0; }
  if(worldData.buildingMats) for(const m of worldData.buildingMats) m.emissiveIntensity=night?(1.25-amtRain*0.5):(amtCloud*0.25);
  if(worldData.roadMaterial){ worldData.roadMaterial.roughness=0.95-amtRain*0.53; worldData.roadMaterial.color.copy(_colWhite).lerp(_colWetRoad,amtRain); }
  // Lightning during storms
  if(amtRain>0.5&&Math.random()<dt*0.05*amtRain&&lightningTimer<=0){ lightningTimer=0.16; lightningFlash=1; setTimeout(()=>audio.thunder(),350); }
  if(lightningTimer>0){ lightningTimer-=dt; }
  const flash=lightningTimer>0?1.6:0;
  // clouds drift; storm clouds hang lower and darker in rain (all blended by amt*)
  if(cloudMatRef){ cloudMatRef.color.setHex(0xffffff); if(amtCloud>0.01) cloudMatRef.color.lerp(new THREE.Color(0xb9c2cc),amtCloud*0.9); if(amtFog>0.01) cloudMatRef.color.lerp(new THREE.Color(0xd7dde6),amtFog*0.9); if(amtRain>0.01) cloudMatRef.color.lerp(new THREE.Color(0x5d6b7a),amtRain*0.95); }
  for(const c of clouds){ c.position.x+=dt*(3+amtRain*6-amtFog*1.5); if(c.position.x>1600)c.position.x=-1600;
    const ty=(c.userData.baseY||180)*(1-amtRain*0.4); c.position.y+=(ty-c.position.y)*Math.min(1,dt*0.6); }
  sun.intensity+=flash; hemi.intensity+=flash*0.5;
  if(rainPoints){ rainPoints.visible=amtRain>0.04; if(rainPoints.visible){ rainPoints.material.opacity=amtRain*0.9; rainPoints.position.set(px,18,pz); const arr=rainPoints.geometry.attributes.position; for(let i=0;i<arr.count;i+=3){ let y=arr.getY(i)-dt*42; if(y<0)y=55; arr.setY(i,y);} arr.needsUpdate=true; } }
  // traffic lights
  for(const tl of worldData.trafficLights){ const gs=tl.lampsByGroup||[tl.lamps], gls=tl.glowsByGroup||[tl.glows];
    gs.forEach((lamps,gi)=>{ const st=lightState(tl,simElapsed,gi); const on=[st==='red',st==='amber',st==='green'];
      lamps.forEach((l,i)=>l.material.emissiveIntensity=on[i]?3.4:0.12);
      gls[gi]?.forEach((g,i)=>g.material.opacity=on[i]?0.95:0); }); }
  // police light flash
  sirenTimer-=dt; const alt=Math.floor(elapsed*3)%2===0;
  for(const p of policeCars){ const lights=p.mesh.userData.policeLights; if(lights){ lights[0].material.emissiveIntensity=alt?2.5:0.15; lights[1].material.emissiveIntensity=alt?0.15:2.5; } }
  if(sirenTimer<=0){ sirenTimer=0.45; const nearPolice=policeCars.some(p=>Math.hypot(p.pos.x-px,p.pos.z-pz)<140); if(nearPolice) audio.sirenTick(alt); }
  // --- Ambient life: GPU tree wind, rain ripples, cloud shadows, birds, tumbling bags, lamp flicker ---
  if(worldData.treeWind?.userData.shader){ const sh=worldData.treeWind.userData.shader; sh.uniforms.uTime.value=elapsed; sh.uniforms.uGust.value=0.55+0.45*Math.sin(elapsed*0.27); }
  if(worldData.lampMaterial){ const fl=night?1.55:0;
    const flick=fl*(0.9+0.1*Math.sin(elapsed*7.3)+0.06*Math.sin(elapsed*17.1))*(Math.sin(elapsed*1.3)>0.996?0.35:1);
    worldData.lampMaterial.emissive.setHex(night?0xffb84d:0x000000); worldData.lampMaterial.emissiveIntensity=Math.max(0,flick); }
  if(worldData.buildingMats&&night) worldData.buildingMats.forEach((m,i)=>{ m.emissiveIntensity=(1.25-amtRain*0.5)*(0.86+0.14*Math.sin(elapsed*3.1+i*1.7)); });
  if(rainRipples){ const on=amtRain>0.05; rainRipples.visible=on; rainRipples.material.opacity=on?Math.min(0.5,amtRain*0.5):0;
    if(on){ const m4=new THREE.Matrix4(), q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,0)), sc=new THREE.Vector3(), po=new THREE.Vector3(), col=new THREE.Color();
      for(let i=0;i<rippleData.length;i++){ const r=rippleData[i]; r.t+=dt/r.life;
        if(r.t>=1){ r.t=0; r.life=0.45+Math.random()*0.5; const a=Math.random()*Math.PI*2, d=4+Math.random()*32; r.x=px+Math.sin(a)*d; r.z=pz+Math.cos(a)*d; r.y=(worldData.heightAt?worldData.heightAt(r.x,r.z):0)+0.06; }
        const s=0.35+r.t*1.9; sc.set(s,s,s); po.set(r.x,r.y,r.z); m4.compose(po,q,sc); rainRipples.setMatrixAt(i,m4);
        col.setScalar(Math.max(0,1-r.t)); rainRipples.setColorAt(i,col); }
      rainRipples.instanceMatrix.needsUpdate=true; if(rainRipples.instanceColor) rainRipples.instanceColor.needsUpdate=true; } }
  for(const p of cloudShadows){ p.position.x+=dt*(5+amtCloud*4); if(p.position.x>px+1500) p.position.x=px-1500;
    p.position.z+=dt*1.5; if(p.position.z>pz+1500) p.position.z=pz-1500; p.material.opacity=0.035+amtCloud*0.06+amtRain*0.02; }
  const dayTime=clock>6&&clock<18.2;
  { const groundY=worldData.heightAt?worldData.heightAt(px,pz):0;
    const pig=flockStates[0], had=flockStates[1];
    if(pig){ pig.ang+=dt*0.1; pig.x=px+Math.cos(pig.ang)*130; pig.z=pz+Math.sin(pig.ang)*130; }
    if(had){ had.heading+=Math.sin(elapsed*0.05)*dt*0.12;
      if(!had.x&&!had.z){ had.x=px-500; had.z=pz-300; }
      had.x+=-Math.sin(had.heading)*11*dt; had.z+=-Math.cos(had.heading)*11*dt;
      if(Math.hypot(had.x-px,had.z-pz)>750){ had.x=px-Math.sin(had.heading)*-700; had.z=pz-Math.cos(had.heading)*-700; } }
    for(const b of birdData){ const m=b.mesh; if(!dayTime){ m.visible=false; continue; } m.visible=true;
      const flap=(hz,amp)=>m.scale.y=(0.25+ (0.5+0.5*Math.sin(elapsed*hz*6.28+b.ph))*amp)*m.scale.x;
      if(b.kind==='pigeon'){ const t2=elapsed*0.45+b.ph, rad=10+b.slot*1.6;
        const cx=pig?pig.x:px, cz=pig?pig.z:pz;
        m.position.set(cx+Math.cos(t2)*rad+b.ox*0.4, groundY+40+b.oy*1.6+Math.sin(t2*2.3)*2.5, cz+Math.sin(t2)*rad+b.oz*0.4);
        m.rotation.set(0,Math.atan2(Math.sin(t2),-Math.cos(t2))+Math.PI/2,0.35); flap(9,1.5); }
      else if(b.kind==='hadeda'&&had){ const fx=-Math.sin(had.heading), fz=-Math.cos(had.heading), lx=fz, lz=-fx;
        const behind=b.slot===0?0:Math.ceil(b.slot/2)*7, side=b.slot===0?0:(b.slot%2?1:-1)*behind*0.85;
        m.position.set(had.x-fx*behind+lx*side, groundY+17+b.oy+Math.sin(elapsed*1.7+b.ph)*0.8, had.z-fz*behind+lz*side);
        m.rotation.set(0,had.heading+Math.PI,0); flap(2.6,Math.max(0.15,Math.sin(elapsed*0.4+b.ph))); }
      else { if(!b.cx&&!b.cz){ b.cx=px+b.ox*14; b.cz=pz+b.oz*14; }
        b.cx+=Math.sin(elapsed*0.07+b.ph)*dt*2; b.cz+=Math.cos(elapsed*0.05+b.ph)*dt*2;
        const t2=elapsed*0.16+b.ph, rad=26+b.slot*16;
        m.position.set(b.cx+Math.cos(t2)*rad, groundY+95+b.oy*3, b.cz+Math.sin(t2)*rad);
        m.rotation.set(0,Math.atan2(-Math.sin(t2),Math.cos(t2)),0.5);
        flap(0.7,Math.pow(Math.max(0,Math.sin(elapsed*0.13+b.ph)),6)*1.4); } } }
  // Street animals: trot their streets, pause and sniff/sit, shy away from the taxi
  for(const a of animalData){ const m=a.mesh, u=m.userData;
    m.position.y=(worldData.heightAt?worldData.heightAt(m.position.x,m.position.z):0);
    if(a.pause>0){ a.pause-=dt;
      if(u.tail) u.tail.rotation.y=Math.sin(elapsed*3+a.phase)*0.35;
      if(u.head) u.head.rotation.x=a.kind==='dog'?0.3+Math.sin(elapsed*2.3+a.phase)*0.14:0;
      for(const leg of u.legs) leg.rotation.x*=0.75;
    } else {
      let dx=a.tx-m.position.x, dz=a.tz-m.position.z; const dd=Math.hypot(dx,dz);
      if(dd<1.3){ a.pause=a.kind==='cat'?2+Math.random()*5:1+Math.random()*3; pickAnimalTarget(a); }
      else if(inVehicle&&Math.hypot(px-m.position.x,pz-m.position.z)<4.5){ dx=m.position.x-px; dz=m.position.z-pz; }
      const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
      const sp=a.speed*(a.kind==='cat'?0.75+0.25*Math.sin(elapsed*0.7+a.phase):1);
      m.position.x+=dx*sp*dt; m.position.z+=dz*sp*dt;
      a.yaw=dampAngle(a.yaw,Math.atan2(dx,dz),6,dt); m.rotation.y=a.yaw;
      a.phase+=dt*sp*(a.kind==='cat'?7:5.2);
      const sw=Math.sin(a.phase)*0.55;
      u.legs[0].rotation.x=sw; u.legs[3].rotation.x=sw; u.legs[1].rotation.x=-sw; u.legs[2].rotation.x=-sw;
      u.legs.forEach((hip,li)=>{ const k=hip.userData.knee; if(k) k.rotation.x=Math.max(0,Math.sin(a.phase+(li%2?Math.PI:0)))*0.65; }); // knee flex on the forward swing
      if(u.ears){ const f=Math.max(0,Math.sin(elapsed*3.3+a.phase))*0.3; u.ears[0].rotation.x=-0.2+f; u.ears[1].rotation.x=-0.2+f*0.6; }
      if(u.tail) u.tail.rotation.y=Math.sin(a.phase*0.5)*0.35;
      if(u.head) u.head.rotation.x=0;
      m.position.y+=Math.abs(Math.cos(a.phase))*0.015;
    } }
  // Aircraft: jets cross high overhead, the light plane tours the towns, the helicopter patrols
  for(const a of aircraftData){ const m=a.mesh, u=m.userData, pos=m.position;
    let dx=0,dz=0;
    if(a.kind==='jet'){ dx=-Math.sin(a.heading); dz=-Math.cos(a.heading); }
    else if(a.kind==='prop'){ if(Math.hypot(a.tx-pos.x,a.tz-pos.z)<30){ const ids=Object.keys(PLACES); const p=PLACES[ids[Math.floor(Math.random()*ids.length)]]; a.tx=p.x; a.tz=p.z; }
      dx=a.tx-pos.x; dz=a.tz-pos.z; }
    else { a.ang+=dt*0.11; const tx=a.cx+Math.cos(a.ang)*58, tz=a.cz+Math.sin(a.ang)*58; dx=tx-pos.x; dz=tz-pos.z;
      if(Math.hypot(a.cx-px,a.cz-pz)>500){ a.cx=px; a.cz=pz; } }
    const dl=Math.hypot(dx,dz)||1; const want=Math.atan2(-dx/dl,-dz/dl);
    a.heading=dampAngle(a.heading,want,a.kind==='heli'?1.4:0.45,dt);
    const roll=clamp(normAngle(want-a.heading)*(a.kind==='heli'?1.6:1.1),-0.55,0.55);
    pos.x+=-Math.sin(a.heading)*a.speed*dt; pos.z+=-Math.cos(a.heading)*a.speed*dt;
    const floorY=(worldData.heightAt?worldData.heightAt(pos.x,pos.z):0)+(a.kind==='heli'?16:45);
    pos.y+= (Math.max(a.alt,floorY)-pos.y)*Math.min(1,dt*1.5);
    m.rotation.set(Math.sin(elapsed*0.9+a.ph)*0.03,a.heading,roll);
    if(u.rotor) u.rotor.rotation.y+=dt*38;
    if(u.tailRotor) u.tailRotor.rotation.x+=dt*52;
    if(u.prop) u.prop.rotation.z+=dt*65;
    if(u.beaconMat) u.beaconMat.emissiveIntensity=(Math.floor(elapsed*1.4+a.ph)%2===0)?2.5:0.08;
    if(a.kind==='jet'&&Math.hypot(pos.x-px,pos.z-pz)>2400) spawnAircraft(a); }
  for(const bd of bagData){ const m=bd.mesh;
    bd.h-=bd.vy*dt*0.6; bd.x+=Math.sin(elapsed*1.3+bd.ph)*dt*3+dt*2.2; bd.z+=Math.cos(elapsed*1.1+bd.ph)*dt*2;
    if(Math.hypot(bd.x-px,bd.z-pz)>70||bd.h<0.15){ bd.h=1.5+Math.random()*5; const a=Math.random()*Math.PI*2, d=8+Math.random()*35; bd.x=px+Math.sin(a)*d; bd.z=pz+Math.cos(a)*d; }
    m.position.set(bd.x,(worldData.heightAt?worldData.heightAt(bd.x,bd.z):0)+Math.max(0.1,bd.h)*0.25,bd.z);
    m.rotation.set(Math.sin(elapsed*2.2+bd.spin)*0.9, elapsed*1.7+bd.spin, Math.cos(elapsed*1.9+bd.spin)*0.6); }
  // Rain on the windscreen (dashboard view only) + heat haze at midday
  if(rainGlass){ rainGlass.visible=inVehicle&&camMode===2&&amtRain>0.04;
    rainGlassMat.uniforms.uTime.value=elapsed; rainGlassMat.uniforms.uAmt.value=amtRain*Math.min(1,Math.abs(vehicleState.speed)/8+0.35); }
  if(heatEffectRef){ const hot=clock>10&&clock<16&&amtRain<0.12&&amtFog<0.12&&!night;
    heatEffectRef.uniforms.get('uTime').value=elapsed; heatEffectRef.uniforms.get('uAmt').value=hot?0.75:0; }
  // Township fire-drum smoke
  if(fireSmoke){ const arr=fireSmoke.geometry.attributes.position;
    fireAcc+=dt*7; let spawned=0;
    for(let i=0;i<fireData.length&&spawned<fireAcc;i++){ const d=fireData[i]; if(d.life>0) continue;
      const e=fireEmitters[Math.floor(Math.random()*fireEmitters.length)]; if(!e) break;
      d.life=3+Math.random()*3; d.vx=(Math.random()-0.5)*0.5+0.55; d.vy=1.4+Math.random()*0.9; d.vz=(Math.random()-0.5)*0.5;
      arr.setXYZ(i,e.x+(Math.random()-0.5),(worldData.heightAt?worldData.heightAt(e.x,e.z):0)+0.8,e.z+(Math.random()-0.5)); spawned++; }
    fireAcc-=spawned;
    for(let i=0;i<fireData.length;i++){ const d=fireData[i]; if(d.life<=0){ arr.setY(i,-100); continue; } d.life-=dt;
      arr.setX(i,arr.getX(i)+d.vx*dt); arr.setY(i,arr.getY(i)+d.vy*dt); arr.setZ(i,arr.getZ(i)+d.vz*dt); }
    arr.needsUpdate=true; }
  // weather: fully automatic — timed re-rolls blended over ~5s (prev -> current via weather.mix)
  if(weather.mix<1) weather.mix=Math.min(1,weather.mix+dt/5);
  weather.timer-=dt;
  if(weather.mode==='auto'&&weather.timer<=0){
    weather.timer=45+Math.random()*35;
    const next=pickAutoWeather();
    if(next!==weather.current){ weather.prev=weather.current; weather.current=next; weather.mix=0; toastWeather(); }
  }
  else if(weather.mode!=='auto'&&weather.current!==weather.mode){ weather.prev=weather.current; weather.current=weather.mode; weather.mix=0; }
}
function toastWeather(){ const prov=currentProvince(), temp=temperatureFor(prov,weather.current,monthOfDay(day)); const m={sunny:`Weather clearing over ${prov} — ${temp}°C`,cloudy:`Cloud building over ${prov}`,rain:'Rain! Roads are slippery — ease off on gravel',fog:'Mist rolling in — lights on, slow down'}; toast(m[weather.current]||'',3500); }
function weatherLabel(){ const m={sunny:'Sunny',cloudy:'Cloudy',rain:'Rain',fog:'Mist'}; return `${m[weather.current]||'Sunny'} • ${temperatureFor(currentProvince(),weather.current,monthOfDay(day))}°C`; }

// ---------- Camera ----------
// The exterior glass is a dark tint (opacity 0.95). From inside the cabin that reads as a
// black windscreen, so while the dashboard camera is active the glass goes almost clear.
let _glassKey='';
function updateInteriorGlass(){
  if(!playerVehicle) return;
  const key=(inVehicle?1:0)+':'+camMode+':'+(S.vehicle||'');
  if(key===_glassKey) return; _glassKey=key;
  const inside=inVehicle&&camMode===2;
  playerVehicle.traverse(o=>{
    // opaque dark backings behind the glass (seals) would fill the first-person view
    if(o.userData&&o.userData.interiorHide) o.visible=!inside;
    const mats=!o.material?[]:(Array.isArray(o.material)?o.material:[o.material]);
    for(const m of mats){
      if(!m.userData||!m.userData.glass) continue;
      if(m.userData._glassOpacity===undefined){ m.userData._glassOpacity=m.opacity; m.userData._glassDepthWrite=m.depthWrite; }
      m.opacity=inside?0.05:m.userData._glassOpacity;
      m.depthWrite=inside?false:m.userData._glassDepthWrite;
      m.needsUpdate=true;
    }
  });
}
function updateFloatingOrigin(){
  if(!worldRoot||!playerVehicle) return;
  const p=playerVehicle.position;
  if(!shouldShift(p.x,p.z)) return;
  const no=newOrigin(p.x,p.z), d=shiftDelta(worldOrigin,no);
  if(!d.x&&!d.z) return;
  worldOrigin=no;
  worldRoot.position.x-=d.x; worldRoot.position.z-=d.z;
  if(camera){ camera.position.x-=d.x; camera.position.z-=d.z; }
  if(sun){ sun.position.x-=d.x; sun.position.z-=d.z; sun.target.position.x-=d.x; sun.target.position.z-=d.z; }
  logDispatch('Floating origin re-centred — world coordinates stay precise','info');
}
function updateCamera(dt){
  updateInteriorGlass();
  if(cabin) cabin.visible=inVehicle&&camMode===2;
  const focus=inVehicle?playerVehicle.position:onFootPerson.position;
  const hAt=worldData?.heightAt;
  const spd=inVehicle?Math.abs(vehicleState.speed):0, rough=(vehicleState.surface==='gravel'||vehicleState.surface==='offroad')?1:0;
  const headBob=(k)=>Math.sin(elapsed*(7.5+spd*0.55))*Math.min(1,spd/12)*0.01*k+Math.sin(elapsed*31)*rough*Math.min(1,spd/10)*0.005*k;
  // never let the exterior dash/wheel clutter first-person views
  const fp=camMode===1||camMode===2;
  if(playerVehicle?.userData?.dash) playerVehicle.userData.dash.visible=!fp;
  if(playerVehicle?.userData?.steeringWheel) playerVehicle.userData.steeringWheel.visible=camMode!==2;
  if(inVehicle&&camMode===1){ // bonnet: just above the bonnet, ahead of the windscreen (was buried in the roof)
    const spc=VEHICLES[S.vehicle];
    tmpV.set(0,Math.min(spc.h*0.6,1.42),-spc.len*0.34); playerVehicle.localToWorld(tmpV); camera.position.copy(tmpV);
    camera.position.y+=headBob(1.4);
    tmpV.set(0,0.95,-30); playerVehicle.localToWorld(tmpV); camera.lookAt(tmpV); camera.fov=66+clamp((Math.abs(vehicleState.speed)*3-85)*0.05,0,5); camera.near=0.4; camera.updateProjectionMatrix(); return;
  }
  if(inVehicle&&camMode===2){ // full cabin interior, right-hand drive (SA spec)
    ensureCabin(); cabin.visible=true;
    const eye=cabin.userData.eye, dm=dashMotion, hd=Math.max(1e-4,Math.min(0.05,dt));
    // Head motion from the physics, spring-smoothed: forward lurch, sideways lean (lagging the
    // body) and a small vertical bounce. Amplitudes stay a few centimetres to avoid nausea.
    const accel=(vehicleState.speed-dm.prevSpeed)/hd; dm.prevSpeed=vehicleState.speed;
    let dh=vehicleState.heading-dm.prevHeading; while(dh>Math.PI)dh-=Math.PI*2; while(dh<-Math.PI)dh+=Math.PI*2; dm.prevHeading=vehicleState.heading;
    const latAcc=clamp(vehicleState.speed*dh/hd,-16,16);
    const spring=(cur,vel,target,k,c)=>{ const a=(target-cur)*k-vel*c, nv=vel+a*hd; return [cur+nv*hd,nv]; };
    [dm.fwd,dm.fwdV]=spring(dm.fwd,dm.fwdV,clamp(-accel*0.004,-0.03,0.03),42,9);
    [dm.side,dm.sideV]=spring(dm.side,dm.sideV,clamp(latAcc*0.0035,-0.04,0.04),36,8);
    const bumpAmp=(rough?1:0.22)*Math.min(1,spd/9)*0.006;
    [dm.vert,dm.vertV]=spring(dm.vert,dm.vertV,Math.sin(elapsed*(19+spd*0.6))*bumpAmp,60,10);
    // Free look: drag / right stick, easing back to centre when released; hold B to glance back.
    if(Math.abs(padInput.lookX||0)>0.12||Math.abs(padInput.lookY||0)>0.12){
      dm.lookYawT=clamp(dm.lookYawT-(padInput.lookX||0)*hd*1.6,-1.5,1.5); dm.lookPitchT=clamp(dm.lookPitchT-(padInput.lookY||0)*hd*1.1,-0.5,0.5); }
    else if(!dragging){ const decay=Math.exp(-2.6*hd); dm.lookYawT*=decay; dm.lookPitchT*=decay; }
    if(keyDown('KeyB')){ dm.lookYawT=Math.PI*0.92; dm.lookPitchT=-0.12; }
    dm.lookYaw+=(dm.lookYawT-dm.lookYaw)*Math.min(1,hd*12);
    dm.lookPitch+=(dm.lookPitchT-dm.lookPitch)*Math.min(1,hd*12);
    tmpV.set(eye.x+dm.side,eye.y+dm.vert,eye.z+dm.fwd); playerVehicle.localToWorld(tmpV); camera.position.copy(tmpV);
    const gaze=dm.lookYaw+clamp(vehicleState.steering,-1,1)*0.12*Math.min(1,spd/9); // gaze leads into the corner
    tmpV.set(eye.x+dm.side+Math.sin(gaze)*30, eye.y+dm.vert-0.14+dm.lookPitch*18, eye.z+dm.fwd-Math.cos(gaze)*30);
    playerVehicle.localToWorld(tmpV); camera.lookAt(tmpV);
    camera.fov=(S.settings.fov||72)+clamp((Math.abs(vehicleState.speed)*3-80)*0.05,0,6); camera.near=0.05; camera.updateProjectionMatrix(); return; // cabin needs the close near plane; chase/bonnet use far larger ones for depth precision
  }
  camera.fov=62+(inVehicle?clamp((Math.abs(vehicleState.speed)*3-85)*0.055,0,4.5):0); camera.near=camMode===3?4:1.2; camera.updateProjectionMatrix(); // shallow near planes waste depth precision: distant roads lost to the grass ground
  if(camMode===3){ // God view: elevated orbit rig around the player (pan via drag-orbit, zoom via wheel)
    const dist=clamp(camOrbit.dist*5.5,26,130), pitch=clamp(camOrbit.pitch+0.55,0.65,1.25);
    const yaw=vehicleState.heading+camOrbit.yaw;
    const cx=focus.x+Math.sin(yaw)*Math.cos(pitch)*dist-worldOrigin.x, cz=focus.z+Math.cos(yaw)*Math.cos(pitch)*dist-worldOrigin.z;
    let cy=focus.y+Math.sin(pitch)*dist+2;
    if(hAt) cy=Math.max(cy,hAt(cx+worldOrigin.x,cz+worldOrigin.z)+3);
    camera.position.x=expDamp(camera.position.x,cx,5,dt); camera.position.y=expDamp(camera.position.y,cy,5,dt); camera.position.z=expDamp(camera.position.z,cz,5,dt);
    camera.lookAt(focus.x-worldOrigin.x,focus.y+1,focus.z-worldOrigin.z); return;
  }
  // Spring-arm chase: the follow direction eases toward the car's heading instead of snapping to it,
  // so turning at speed swings the view smoothly instead of whipping the car around the screen.
  const followTgt=inVehicle?vehicleState.heading:onFootPerson.rotation.y+Math.PI;
  camOrbit.followYaw=camOrbit.followYaw===undefined?followTgt:dampAngle(camOrbit.followYaw,followTgt,inVehicle?3.4:2.6,dt);
  const viewYaw=camOrbit.followYaw+camOrbit.yaw;
  const dist=camOrbit.dist+(inVehicle?clamp(Math.abs(vehicleState.speed)*0.045,0,3.2):0);
  const cx=focus.x+Math.sin(viewYaw)*Math.cos(camOrbit.pitch)*dist-worldOrigin.x;
  const cz=focus.z+Math.cos(viewYaw)*Math.cos(camOrbit.pitch)*dist-worldOrigin.z;
  let cy=focus.y+Math.sin(camOrbit.pitch)*dist+1.2;
  // Terrain-aware clamp: never dive under hills (sample absolute coords)
  if(hAt) cy=Math.max(cy,hAt(cx+worldOrigin.x,cz+worldOrigin.z)+1.7);
  // Spring arm: positional lag, framerate independent
  camera.position.x=expDamp(camera.position.x,cx,5.5,dt);
  camera.position.y=expDamp(camera.position.y,Math.max(1.6,cy),6,dt);
  camera.position.z=expDamp(camera.position.z,cz,5.5,dt);
  // Look ahead along the *smoothed* view direction (not the steering input), so the framing is stable
  const h=camOrbit.followYaw, fwdX=-Math.sin(h), fwdZ=-Math.cos(h);
  const look=inVehicle?clamp(spd*0.45,0,14):0;
  let lx=focus.x+fwdX*look-worldOrigin.x, ly=focus.y+1.6, lz=focus.z+fwdZ*look-worldOrigin.z;
  // Dynamic focus framing: blend look target toward a locked inspector entity (double-click canvas to clear)
  if(focusTarget&&focusTarget.position){ const fp=focusTarget.position; lx+=(fp.x-worldOrigin.x-lx)*0.35; ly+=((fp.y+1)-ly)*0.35; lz+=(fp.z-worldOrigin.z-lz)*0.35; }
  camera.lookAt(lx,ly,lz);
}

// ---------- Player cabin (first-person interior) ----------
function ensureCabin(){
  if(!playerVehicle) return;
  if(cabin&&cabinFor===S.vehicle) return;
  if(cabin){ playerVehicle.remove(cabin); cabin=null; }
  cabin=buildCabinInterior(THREE,VEHICLES[S.vehicle]); cabinFor=S.vehicle; cabin.visible=false; playerVehicle.add(cabin);
  if(!mirrorRT) mirrorRT=new THREE.WebGLRenderTarget(256,128);
  if(!mirrorCam) mirrorCam=new THREE.PerspectiveCamera(58,2,0.1,500);
  if(doorMesh){ playerVehicle.remove(doorMesh); doorMesh=null; }
  const spec=VEHICLES[S.vehicle]; doorMesh=new THREE.Group();
  const paintMat=new THREE.MeshStandardMaterial({color:(S.colorFor===S.vehicle?S.vehicleColor:spec.color),roughness:0.45,metalness:0.15});
  const dp=new THREE.Mesh(new THREE.BoxGeometry(0.06,1.15,1.3),paintMat); dp.position.y=0.62; doorMesh.add(dp);
  const dg=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.48,1.0),new THREE.MeshStandardMaterial({color:0x0b141c,roughness:0.15,metalness:0.5,transparent:true,opacity:0.8})); dg.position.set(0.035,1.0,0); doorMesh.add(dg);
  const hd=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.05,0.2),new THREE.MeshStandardMaterial({color:0x111827,roughness:0.5,metalness:0.5})); hd.position.set(-0.03,0.95,0.4); doorMesh.add(hd);
  doorMesh.position.set(-spec.wid/2-0.02,0,-spec.len*0.02);
  doorMesh.userData.closedZ=-spec.len*0.02;
  playerVehicle.add(doorMesh);
}
function updateCabin(dt){
  if(!cabin||!cabin.visible) return;
  const u=cabin.userData, dts=Math.min(0.05,dt||0.016);
  const kmh=Math.abs(vehicleState.speed)*3;
  // Needles behave like real ones: a little inertia, slight overshoot and idle jitter, never in lockstep.
  const needle=(n,target,k=95,c=15)=>{ n._v=n._v||0; const a=(target-n.rotation.z)*k-n._v*c; n._v+=a*dts; n.rotation.z+=n._v*dts; };
  const jitter=Math.sin(elapsed*43)*0.006*Math.min(1,Math.abs(vehicleState.speed)/6);
  needle(u.needles.speed, Math.PI*0.75-clamp(kmh/180,0,1)*Math.PI*1.5+jitter);
  const rpmNorm=(physicsRig&&physicsRig.ready)?clamp((vehicleState.rpm||0)/5200,0,1):clamp(vehicleState.rpm||0,0,1);
  needle(u.needles.rpm, Math.PI*0.75-rpmNorm*Math.PI*1.5+jitter*1.6);
  const roughRoad=vehicleState.surface==='gravel'||vehicleState.surface==='offroad';
  needle(u.needles.fuel, Math.PI*0.85-clamp(S.fuel/100,0,1)*Math.PI*0.7+(roughRoad?Math.sin(elapsed*8.7)*0.02:0), 55, 12);
  // coolant temperature: warms under load, cools when the engine is off
  const tempTarget=vehicleState.engineOn?0.60+clamp(Math.abs(vehicleState.speed)/45,0,1)*0.18:0.10;
  engineTemp+=(tempTarget-engineTemp)*Math.min(1,dts*0.06);
  needle(u.needles.temp, Math.PI*0.85-clamp(engineTemp,0,1)*Math.PI*0.7, 55, 12);
  // Steering wheel: 2.5 turns lock-to-lock for a van, lagging slightly behind the command.
  const lock=Math.PI*1.25, wheelTarget=-vehicleState.steering*lock;
  const wa=(wheelTarget-u.wheel.rotation.z)*70-(u.wheel._v||0)*12; u.wheel._v=(u.wheel._v||0)+wa*dts; u.wheel.rotation.z+=u.wheel._v*dts;
  if(u.gaugeFaceMat){ const night=clock<6||clock>18.5, lightsOn=!!playerVehicle?.userData?._lightsOn; u.gaugeFaceMat.color.setScalar(night?(lightsOn?1.0:0.55):1); }
  // Warning lamps: a short all-lit check on ignition, then live battery/engine/brake/fuel states.
  if(ignition&&!prevIgnition) lampCheckAt=elapsed; prevIgnition=ignition;
  if(u.lamps){ const startup=ignition&&elapsed-lampCheckAt<2.2;
    const set=(m,on,pulse=false)=>{ if(m) m.opacity=on?(pulse?0.35+0.65*(Math.floor(elapsed*3)%2):1):0.05; };
    const hand=keyDown('Space')||padInput.hand;
    set(u.lamps.battery, startup||!ignition);
    set(u.lamps.engine, startup||S.damage>40);
    set(u.lamps.brake, startup||hand);
    set(u.lamps.fuel, startup||S.fuel<12, S.fuel<12&&!startup); }
  const blink=Math.floor(elapsed*1.5)%2===0, ind=vehicleState.indicator||0;
  u.indMats[0].opacity=ind<0&&blink?1:0.1;
  u.indMats[1].opacity=ind>0&&blink?1:0.1;
  if(u.odo && elapsed-(u.odo._t||0)>0.4){ u.odo._t=elapsed; const c=u.odo.ctx; c.fillStyle='#05070a'; c.fillRect(0,0,160,32);
    c.fillStyle='#7dd3fc'; c.font='bold 16px monospace'; c.textAlign='left';
    c.fillText(String(Math.floor((S.odometer||0))).padStart(6,'0'),5,22);
    c.fillStyle='#94a3b8'; c.font='bold 11px monospace'; c.fillText('TRIP '+(S.tripKm||0).toFixed(1),88,21);
    u.odo.tex.needsUpdate=true; }
  // GPS: arrow to the active destination, speed and surface
  if(elapsed-gpsAt>0.25){ gpsAt=elapsed; const {ctx,tex}=u.gps; const w=256,h=128;
    ctx.fillStyle='#0a1712'; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='rgba(52,211,153,0.18)'; ctx.lineWidth=1;
    for(let i=0;i<w;i+=22){ ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,h); ctx.stroke(); }
    for(let j=0;j<h;j+=22){ ctx.beginPath(); ctx.moveTo(0,j); ctx.lineTo(w,j); ctx.stroke(); }
    let destId=null; if(shift){ destId=shift.passengers.find(q=>q.state==='onboard')?.destId||shift.origin.id; } else destId=gpsDestId||customDest;
    const dp=destId?PLACES[destId]:null; let bearing=0;
    if(dp){ const dx=dp.x-playerVehicle.position.x, dz=dp.z-playerVehicle.position.z; bearing=Math.atan2(dx,-dz)-vehicleState.heading; }
    ctx.save(); ctx.translate(w/2,74); ctx.rotate(bearing);
    ctx.fillStyle='#22c55e'; ctx.beginPath(); ctx.moveTo(0,-20); ctx.lineTo(13,14); ctx.lineTo(0,7); ctx.lineTo(-13,14); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle='#d1fae5'; ctx.font='bold 15px Arial'; ctx.textAlign='left'; ctx.fillText(dp?dp.name:'No destination',10,22);
    ctx.fillStyle='#9ca3af'; ctx.font='12px Arial'; ctx.fillText(Math.round(kmh)+' km/h • '+(vehicleState.surface||'asphalt'),10,42);
    if(parkDist<10){ ctx.fillStyle='#f59e0b'; ctx.fillRect(10,104,(w-20)*clamp(1-parkDist/10,0,1),8);
      ctx.fillStyle='#fde68a'; ctx.font='bold 12px Arial'; ctx.fillText('REAR '+parkDist.toFixed(1)+' m',10,122); }
    tex.needsUpdate=true; }
}
function updateMirror(){
  if(!mirrorRT||!mirrorCam||!cabin||!cabin.visible||!renderer) return;
  // mirror resolution + refresh rate follow the quality governor
  const wantW=perfLevel>=2?128:perfLevel>=1?192:256;
  if(mirrorRT.width!==wantW){ mirrorRT.dispose(); mirrorRT=new THREE.WebGLRenderTarget(wantW,wantW/2); mirrorCam.aspect=2; mirrorCam.updateProjectionMatrix(); cabin.userData.mirrorMat.map=null; }
  const every=perfLevel>=2?8:perfLevel>=1?6:4; // adaptive: mirrors refresh less often when quality drops
  if((mirrorFrame++%every)!==0) return;
  playerVehicle.updateMatrixWorld(true);
  const wp=new THREE.Vector3(); cabin.userData.mirror.getWorldPosition(wp);
  const back=vehicleState.heading+Math.PI;
  mirrorCam.position.set(wp.x+Math.sin(back)*0.05, wp.y+0.02, wp.z+Math.cos(back)*0.05);
  mirrorCam.lookAt(wp.x+Math.sin(back)*20, wp.y-1.4, wp.z+Math.cos(back)*20);
  const prevRT=renderer.getRenderTarget(); const shAuto=renderer.shadowMap.autoUpdate;
  cabin.visible=false; renderer.shadowMap.autoUpdate=false;
  renderer.setRenderTarget(mirrorRT); renderer.render(scene,mirrorCam); renderer.setRenderTarget(prevRT);
  renderer.shadowMap.autoUpdate=shAuto; cabin.visible=true;
  const mat=cabin.userData.mirrorMat;
  if(!mat.map){ mat.map=mirrorRT.texture; mat.color.setHex(0xffffff); mat.needsUpdate=true; }
}
function updateDoor(dt){
  const auto=(shift&&shift.passengers.some(p=>p.state==='boarding'))||leavingPax.length>0;
  doorOpen=expDamp(doorOpen,Math.max(doorManual,auto?1:0),5,dt);
  if(doorMesh) doorMesh.position.z=doorMesh.userData.closedZ+doorOpen*1.35;
}

// ---------- Realistic vehicle physics (Rapier, lazy) ----------
async function ensurePhysics(){
  if(physicsRig||physicsInitTried||!playerVehicle) return physicsRig;
  if(!preset().physics) return null; // arcade presets do not create a physics rig
  physicsInitTried=true;
  try{
    const RAPIER=await import('@dimforge/rapier3d-compat'); await RAPIER.init();
    const {createVehiclePhysics}=await import('./physics.js');
    if(!playerVehicle||!worldData){ physicsInitTried=false; return null; }
    physicsRig=await createVehiclePhysics({ RAPIER, THREE, scene, vehicle:playerVehicle, world, worldData, spec:VEHICLES[S.vehicle], opts:{
      start:{x:playerVehicle.position.x,z:playerVehicle.position.z,heading:vehicleState.heading},
      surfaceAt:(x,z)=>{ const s=nearestRoadSurface(world,x,z); return ((s==='asphalt'||s==='highway'||s==='main')&&weather.wet)?'wet':s; },
      onImpact:(imp)=>{ const dmg=clamp(imp.magnitude/2200,0.5,40)*preset().damage; S.damage=clamp((S.damage||0)+dmg,0,100); stats.collisions++;
        shakeAmp=Math.min(1.1,0.3+imp.magnitude/40000); flashHit(); audio.beep(90,0.22,'sawtooth',0.22);
        if(elapsed-(ensurePhysics._hitAt||0)>1.2){ ensurePhysics._hitAt=elapsed; toast(`Collision (${imp.zone})! Damage ${Math.round(S.damage)}%`); if(shift&&onboardCount()>0) speech('Haibo! Slow down, driver!'); } },
      getLoad:()=>({ passengers:onboardCount(), luggage:delivery?80:0, fuelLitres:65*S.fuel/100 }),
      gripMul:preset().grip, assist:preset().assist,
      groundSampler:(x,z)=>worldData.heightAt(x,z)+(world.roadLiftAt?world.roadLiftAt(x,z):0.175)
    }});
    toast(preset().label);
  }catch(err){ console.warn('Realistic physics unavailable',err); physicsRig=null; toast('Realistic physics unavailable here — arcade handling'); }
  return physicsRig;
}
function dropPhysics(){ if(physicsRig){ try{ physicsRig.dispose(); }catch(e){} physicsRig=null; } physicsInitTried=false; }
// ---------- Minimaps ----------
let _mapExtent=null;
function mapExtent(){ if(_mapExtent) return _mapExtent;
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
  for(const n of Object.values(world.graph)){ x0=Math.min(x0,n.x);x1=Math.max(x1,n.x);z0=Math.min(z0,n.z);z1=Math.max(z1,n.z); }
  const pad=260;
  return _mapExtent={x0:x0-pad,x1:x1+pad,z0:z0-pad,z1:z1+pad}; }
function worldToMap(x,z,w,h){ const e=mapExtent(); const s=Math.max((e.x1-e.x0)/w,(e.z1-e.z0)/h); const cx=(e.x0+e.x1)/2, cz=(e.z0+e.z1)/2;
  return [w/2+(x-cx)/s, h/2+(z-cz)/s]; }
// Full navigation: the actual road route from the player to the current destination
// (shift drop-off first, else GPS), as graph nodes. Cached until the destination or the
// player's nearest node changes, and shared by the big map and the minimap.
let navCache={key:'',pts:null};
function navPointsFor(destId){
  if(!destId||!PLACES[destId]||!playerVehicle||!world) return null;
  const from=nearestNodeFor(world,playerVehicle.position.x,playerVehicle.position.z);
  const key=destId+'|'+from;
  if(navCache.key===key) return navCache.pts;
  const to=nearestNodeFor(world,PLACES[destId].x,PLACES[destId].z);
  const ids=from===to?[from]:(shortestPath(world.graph,world.edges,from,to)||[from]);
  const pts=ids.map(id=>world.graph[id]).filter(Boolean).map(n=>({x:n.x,z:n.z}));
  pts.push({x:PLACES[destId].x,z:PLACES[destId].z});
  navCache={key,pts}; return pts;
}
function drawMinimap(canvas,big=false){
  if(!world||!canvas) return; const ctx=canvas.getContext('2d'); const W=canvas.width,H=canvas.height;
  ctx.fillStyle=big?'#13241a':'#0d2018'; ctx.fillRect(0,0,W,H);
  // veld patches
  ctx.fillStyle='#1d3320'; for(let i=0;i<14;i++){ ctx.fillRect((i*97)%W,(i*61)%H,60,34); }
  ctx.lineCap='round';
  for(const [a,b] of world.edges){ const A=world.graph[a],B=world.graph[b]; if(!A||!B)continue; const [x1,y1]=worldToMap(A.x,A.z,W,H),[x2,y2]=worldToMap(B.x,B.z,W,H); const t=world.surface[[a,b].sort().join('|')];
    ctx.strokeStyle=t==='gravel'?'#b08954':t==='highway'?'#facc15':'#8b98a8'; ctx.lineWidth=big?(t==='highway'?4:2):(t==='highway'?2:1.2); ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke(); }
  // --- Data-layer overlays (heatmaps) ---
  if(overlayMode==='weather'){ const wash={rain:'rgba(56,120,200,0.28)',fog:'rgba(180,190,200,0.38)',cloudy:'rgba(120,130,145,0.22)',sunny:'rgba(250,204,21,0.13)'}[weather.current]||'rgba(0,0,0,0)';
    ctx.fillStyle=wash; ctx.fillRect(0,0,W,H); if(big){ ctx.fillStyle='#fff'; ctx.font='bold 15px Arial'; ctx.textAlign='left'; ctx.fillText('Weather layer: '+weatherLabel()+' — rain/fog also cut grip & visibility',14,H-16); } }
  if(overlayMode==='traffic'){ for(const t of traffic){ const [x,y]=worldToMap(t.pos.x,t.pos.z,W,H); const r=big?17:10;
    const gr=ctx.createRadialGradient(x,y,1,x,y,r); gr.addColorStop(0,'rgba(239,68,68,0.55)'); gr.addColorStop(0.55,'rgba(245,158,11,0.32)'); gr.addColorStop(1,'rgba(245,158,11,0)');
    ctx.fillStyle=gr; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); } }
  if(overlayMode==='demand'){ for(const p of Object.values(PLACES)){ const sc=demandScore(p); const [x,y]=worldToMap(p.x,p.z,W,H); const r=(big?14:8)+sc*(big?1.7:1.0);
    ctx.fillStyle=sc>=10?'rgba(239,68,68,0.4)':sc>=6?'rgba(245,158,11,0.4)':'rgba(34,197,94,0.35)'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill();
    if(big){ ctx.fillStyle='#fff'; ctx.font='bold 14px Arial'; ctx.textAlign='center'; ctx.fillText(''+sc,x,y+r+16); } } }
  if(overlayMode==='police'){ const rPx=W*(95/1700); for(const p of policeCars){ const [x,y]=worldToMap(p.pos.x,p.pos.z,W,H);
    ctx.fillStyle='rgba(59,130,246,0.18)'; ctx.beginPath(); ctx.arc(x,y,rPx,0,7); ctx.fill(); ctx.strokeStyle='rgba(147,197,253,0.8)'; ctx.lineWidth=1.5; ctx.stroke(); }
    ctx.fillStyle='#facc15'; for(const c of worldData.cameras){ const [x,y]=worldToMap(c.x,c.z,W,H); ctx.beginPath(); ctx.arc(x,y,big?5:3,0,7); ctx.fill(); } }
  if(big&&ghostPin&&PLACES[ghostPin]){ const gp=PLACES[ghostPin]; const [x,y]=worldToMap(gp.x,gp.z,W,H);
    ctx.strokeStyle='#fff'; ctx.setLineDash([7,6]); ctx.lineWidth=3; ctx.beginPath(); ctx.arc(x,y,26+3*Math.sin(elapsed*4),0,7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle='#fff'; ctx.font='900 15px Arial'; ctx.textAlign='center'; ctx.fillText('◎ '+gp.name,x,y-36); }
  // traffic
  ctx.fillStyle='#e5e7eb'; for(const t of traffic){ const [x,y]=worldToMap(t.pos.x,t.pos.z,W,H); ctx.fillRect(x-1.5,y-1.5,big?4:3,big?4:3); }
  // places & ranks
  ctx.font=big?'bold 15px Arial':'bold 10px Arial'; ctx.textAlign='center';
  for(const p of Object.values(PLACES)){ const [x,y]=worldToMap(p.x,p.z,W,H); ctx.fillStyle='#0f172a'; ctx.beginPath(); ctx.arc(x,y,big?11:7,0,7); ctx.fill(); ctx.fillStyle='#facc15'; ctx.fillText('Q',x,y+(big?5:3.5)); if(big){ ctx.fillStyle='#fff'; ctx.fillText(p.name,x,y-16);} }
  for(const pet of worldData.petrols){ const [x,y]=worldToMap(pet.x,pet.z,W,H); ctx.fillStyle='#2563eb'; ctx.beginPath(); ctx.arc(x,y,big?8:5,0,7); ctx.fill(); ctx.fillStyle='#fff'; ctx.font='900 '+(big?11:8)+'px Arial'; ctx.textAlign='center'; ctx.fillText('P',x,y+(big?4:3)); }
  for(const gar of worldData.garages||[]){ const [x,y]=worldToMap(gar.x,gar.z,W,H); ctx.fillStyle='#1d4ed8'; ctx.beginPath(); ctx.arc(x,y,big?8:5,0,7); ctx.fill(); ctx.fillStyle='#fff'; ctx.font='900 '+(big?11:8)+'px Arial'; ctx.textAlign='center'; ctx.fillText('G',x,y+(big?4:3)); }
  // POI markers: M=mall, T=tavern, P=park (shops on big map only)
  for(const poi of worldData.pois||[]){ const L={'Shopping mall':'M',Tavern:'T',Park:'P',Shop:'S'}[poi.kind]; if(!L||(!big&&poi.kind==='Shop')) continue;
    const [x,y]=worldToMap(poi.x,poi.z,W,H); const col={M:'#a855f7',T:'#f59e0b',P:'#22c55e',S:'#38bdf8'}[poi.kind];
    ctx.fillStyle=col; ctx.beginPath(); ctx.arc(x,y,big?8:5,0,7); ctx.fill(); ctx.fillStyle='#fff'; ctx.font='900 '+(big?11:8)+'px Arial'; ctx.textAlign='center'; ctx.fillText(L,x,y+(big?4:3)); }
  const px=inVehicle?playerVehicle.position.x:onFootPerson.position.x, pz=inVehicle?playerVehicle.position.z:onFootPerson.position.z;
  // destination pulse
  const destId=shift? (shift.passengers.find(p=>p.state==='onboard')?.destId||shift.origin.id) : (gpsDestId||customDest);
  if(shift){ const left=routeKmBetween(nearestPlace(px,pz).id,destId), hrs=etaHours(left,VEHICLES[S.vehicle].kind,0);
    ctx.fillStyle='#fde68a'; ctx.font='bold 12px Arial'; ctx.fillText('ETA '+Math.floor(hrs)+'h '+Math.round((hrs%1)*60)+'m (real distance)',10,H-16); }
  if(destId&&PLACES[destId]){ const [x,y]=worldToMap(PLACES[destId].x,PLACES[destId].z,W,H); ctx.strokeStyle='#22c55e'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(x,y,10+Math.sin(elapsed*4)*3,0,7); ctx.stroke(); }
  // navigation line along the real road route + an arrow to the next waypoint
  { const np=navPointsFor(destId);
    if(np&&np.length>1){ const [pmx,pmy]=worldToMap(px,pz,W,H);
      ctx.strokeStyle='#22d3ee'; ctx.lineWidth=big?7:4; ctx.lineJoin='round'; ctx.lineCap='round'; ctx.globalAlpha=0.92;
      ctx.beginPath(); np.forEach((q,i)=>{ const [mx,my]=worldToMap(q.x,q.z,W,H); i?ctx.lineTo(mx,my):ctx.moveTo(mx,my); }); ctx.stroke(); ctx.globalAlpha=1;
      const nxt=np.find(q=>Math.hypot(q.x-px,q.z-pz)>30)||np[np.length-1];
      const [nx2,ny2]=worldToMap(nxt.x,nxt.z,W,H), ang=Math.atan2(ny2-pmy,nx2-pmx);
      ctx.save(); ctx.translate(nx2,ny2); ctx.rotate(ang); ctx.fillStyle='#22d3ee';
      ctx.beginPath(); ctx.moveTo(big?12:8,0); ctx.lineTo(big?-7:-5,big?7:5); ctx.lineTo(big?-7:-5,big?-7:-5); ctx.closePath(); ctx.fill(); ctx.restore(); } }
  // bus terminals and taxi stops
  for(const poi of worldData.pois||[]){ const [mx,my]=worldToMap(poi.x,poi.z,W,H);
    if(poi.kind==='Bus terminal'){ ctx.fillStyle='#f59e0b'; ctx.beginPath(); ctx.arc(mx,my,big?8:5,0,7); ctx.fill();
      ctx.fillStyle='#111827'; ctx.font='900 '+(big?11:8)+'px Arial'; ctx.textAlign='center'; ctx.fillText('B',mx,my+(big?4:3)); }
    else if(poi.kind==='Taxi stop'){ ctx.fillStyle='#facc15'; ctx.fillRect(mx-(big?4:2.5),my-(big?4:2.5),big?8:5,big?8:5); } }
  // police flashing
  for(const p of policeCars){ const [x,y]=worldToMap(p.pos.x,p.pos.z,W,H); ctx.fillStyle=Math.floor(elapsed*3)%2?'#ef4444':'#3b82f6'; ctx.beginPath(); ctx.arc(x,y,big?6:4,0,7); ctx.fill(); }
  // player arrow
  const [x,y]=worldToMap(px,pz,W,H); const fx=-Math.sin(vehicleState.heading),fz=-Math.cos(vehicleState.heading);
  ctx.save(); ctx.translate(x,y); ctx.rotate(Math.atan2(fz,fx)); ctx.fillStyle='#fff'; ctx.strokeStyle='#16a34a'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(10,0); ctx.lineTo(-7,-6); ctx.lineTo(-7,6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  if(big){ ctx.fillStyle='#fff'; ctx.font='bold 13px Arial'; ctx.textAlign='left'; ctx.fillText('N ^  •  Gauteng (compressed scale)  •  Q=rank • P=petrol',14,22); }
}
function drawBigMap(){ drawMinimap($('bigMap'),true); }

// ---------- Prompt ----------
let hintAt=0;
function contextualHints(){
  if(!built||!inVehicle||elapsed<hintAt) return;
  const inf=nearestRoadInfo(world,playerVehicle.position.x,playerVehicle.position.z);
  const spd=Math.abs(vehicleState.speed)*3;
  if(spd>12&&(inf.surf==='gravel'||inf.surf==='dirt')){ hintAt=elapsed+20; toast('Gravel ahead — ease off the throttle, grip is low.'); }
  else if(weather.wet&&spd>60){ hintAt=elapsed+25; toast('Wet road — braking is delayed, leave a bigger gap.'); }
  else if(S.fuel<15&&spd>5){ hintAt=elapsed+30; toast('Fuel low — find a station before you run dry.'); }
  else if(onboardCount()>0&&comfort<40&&spd>15){ hintAt=elapsed+30; speech(comfortComment(comfort)); }
  else if(!S.seenIntro&&Math.hypot(playerVehicle.position.x-PLACES.tembisa.x,playerVehicle.position.z-PLACES.tembisa.z)<60){ hintAt=elapsed+40;
    speech('Marshal: "Welcome, driver. W/S to move, Space to stop, F at the rank, E to walk. Smooth driving keeps passengers happy."'); }
}
function updatePrompt(){
  if(!built){ return; }
  const px=inVehicle?playerVehicle.position.x:onFootPerson.position.x, pz=inVehicle?playerVehicle.position.z:onFootPerson.position.z;
  let txt='';
  if(inVehicle&&shift){ const wp=waitingNear(px,pz,16); if(wp&&Math.abs(vehicleState.speed)<1.5) txt=`${wp.name} is boarding automatically — hold still… (F to hurry them)`;
    else { for(const p of shift.passengers.filter(p=>p.state==='onboard')){ if(stopDist(p.destId,px,pz)<32&&Math.abs(vehicleState.speed)<1.5) txt=`${PLACES[p.destId].name} — your passengers hop off automatically` ; } } }
  if(!txt){ for(const pet of worldData.petrols){ if(Math.hypot(pet.x-px,pet.z-pz)<16&&inVehicle&&Math.abs(vehicleState.speed)<1.5) txt=`Press F — refuel (${fmtR(refuelCostFull().cost)} to full)${ignition?' — ignition must be OFF (I) first':''}`; } }
  if(!txt){ for(const gar of worldData.garages||[]){ if(Math.hypot(gar.x-px,gar.z-pz)<18&&inVehicle&&Math.abs(vehicleState.speed)<1.5) txt=`Press F — ${gar.name}: repair (${fmtR(repairCost())}), refuel & service`; } }
  if(!txt){ const np=nearestPlace(px,pz); const rank=worldData.ranks.find(r=>r.placeId===np.id); if(rank&&Math.hypot(rank.x-px,rank.z-pz)<24) txt=`Press F — ${np.name} Taxi Rank (choose route)`; }
  if(!txt&&!inVehicle) txt='Press E — enter your '+VEHICLES[S.vehicle].short;
  { const cc=$('comfortChip'); if(cc){ const n=onboardCount();
    cc.style.display=n>0?'':'none'; // no passengers, no passenger comfort
    if(n>0){ cc.textContent=`${n} on board • comfort ${Math.round(comfort)}% — ${comfortComment(comfort).split(':')[1]?.trim()||''}`; cc.style.color=comfort<35?'#f87171':comfort<60?'#fbbf24':'#a7f3d0'; } } }
  const el=$('prompt'); if(txt){ el.textContent=txt; el.classList.remove('hidden'); } else el.classList.add('hidden');
}

// ---------- HUD ----------
function ensureComfortChip(){ if(document.getElementById('comfortChip')) return;
  const el=document.createElement('div'); el.id='comfortChip'; el.style.cssText='position:absolute;right:14px;top:130px;background:rgba(8,18,12,.72);color:#d1fae5;padding:6px 10px;border-radius:8px;font:12px system-ui;z-index:20;pointer-events:none';
  document.getElementById('hud').appendChild(el); }
function updateHUD(){ ensureComfortChip();
  // Wallet feedback: count-up animation + floating delta on earn/spend (losses pulse red via deny class already applied at source)
  const dw=S.wallet-prevWallet;
  if(Math.abs(dw)>=1){ floatText((dw>0?'+':'−')+fmtR(Math.abs(dw)),dw>0?'good':'bad'); if(dw>0) pulseMoney(false); prevWallet=S.wallet; }
  prevWallet=S.wallet;
  $('hudMoney').textContent=fmtR(S.wallet);
  const hh=Math.floor(clock), mm=Math.floor((clock-hh)*60);
  $('hudTime').textContent=`${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}`; $('hudDay').textContent=day;
  $('hudWeather').textContent=weatherLabel();
  const c=careerForXp(S.xp); $('hudRep').textContent=Math.round(S.reputation); $('hudLevel').textContent=c.title;
  const kmh=Math.round(Math.abs(vehicleState.speed)*3);
  $('speedVal').textContent=inVehicle?kmh:0;
  let gear='P'; if(inVehicle){ if(physicsRig&&physicsRig.ready){ const g=vehicleState.gear||0; gear=(g===-1?'R':g===0?'N':String(g))+((S.settings.controls==='manual'&&(keyDown('ShiftLeft','ShiftRight')||padInput.clutch))?' C':''); }
    else if(S.settings.controls==='manual'){ const g=vehicleState.gear||0; gear=(g===-1?'R':g===0?'N':String(g))+((keyDown('ShiftLeft','ShiftRight')||padInput.clutch)?' C':''); }
    else if(vehicleState.speed<-0.5) gear='R'; else if(Math.abs(vehicleState.speed)<0.5) gear=keyDown('KeyW')?'1':'N'; else gear=String(clamp(1+Math.floor(kmh/38),1,5)); }
  $('gearVal').textContent=gear;
  $('fuelBar').style.width=S.fuel+'%'; $('fuelBar').style.background=S.fuel<18?'#ef4444':'#f97316';
  $('fuelVal').textContent=Math.round(S.fuel)+'%';
  const cond=condition(); $('dmgBar').style.width=cond+'%'; $('dmgBar').style.background=cond<35?'#ef4444':cond<65?'#facc15':'#22c55e'; $('dmgVal').textContent=Math.round(cond)+'%';
  $('dmgWarn')?.classList.toggle('hidden',cond>=35);
  $('fuelVal').classList.toggle('low',S.fuel<18);
  const sl=$('speedLines'); if(sl) sl.style.opacity=inVehicle&&kmh>105?String(clamp((kmh-105)/70,0,0.85)):'0';
  const ind=vehicleState.indicator||0;
  $('indL')?.classList.toggle('on',ind<0); $('indR')?.classList.toggle('on',ind>0);
  $('passCount').textContent=`${onboardCount()}/${capacity()}`;
  document.querySelectorAll('.wx-icon').forEach(s=>s.classList.toggle('hidden',s.dataset.wx!==weather.current));
  if(kmh>speedLimitKmh(playerVehicle.position.x,playerVehicle.position.z)+5&&inVehicle){ $('speedVal').style.color='#f87171'; } else $('speedVal').style.color='';
}

// ---------- Main loop ----------
let lastT=performance.now(), hudTimer=0, autosaveTimer=0, objTimer=0, hoverTimer=0, demandTimer=0, recycleTimer=2;
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(0.05,(now-lastT)/1000); lastT=now;
  { const rdt=lastPerfNow?(now-lastPerfNow)/1000:0.016; lastPerfNow=now; perfFrames++; perfTime+=rdt;
    if(perfTime>=2.5){ const fps=perfFrames/Math.max(0.001,perfTime); perfFrames=0; perfTime=0; if(fps<40&&built&&perfLevel<3) stepDownQuality(fps); }
    visTimer-=dt; if(visTimer<=0&&built){ visTimer=0.5; updateVisibilityCulling(); } }
  if(!built||paused){ if(renderer&&scene&&camera&&!paused) renderer.render(scene,camera); return; }
  elapsed+=dt;
  let frameScale=1; if(hitStop>0){ hitStop-=dt; frameScale=0.18; } // micro hit-stop on impacts (juice)
  const dtSim=dt*frameScale*gameSpeed; simElapsed+=dtSim;
  if(gameSpeed===0){ updateCamera(dt); renderer.render(scene,camera); return; } // world frozen at speed 0, camera still orbits
  pollGamepad(); updateGamepadFeel();
  try{ updatePlayer(dt*frameScale); }catch(err){ if(!loop._errLogged){ console.error('updatePlayer',err); loop._errLogged=true; } }
  try{ updateTrains(dtSim); }catch(err){ if(!updateTrains._errLogged){ console.error('updateTrains',err); updateTrains._errLogged=true; } }
  // traffic AI — shared awareness lists, built once per frame: who is moving where
  const awarePlayerVel=inVehicle?{x:-Math.sin(vehicleState.heading)*vehicleState.speed,z:-Math.cos(vehicleState.heading)*vehicleState.speed}:{x:0,z:0};
  const awareVehicles=[];
  for(const t of traffic) awareVehicles.push({x:t.pos.x,z:t.pos.z,vx:Math.sin(t.heading)*t.speed,vz:Math.cos(t.heading)*t.speed,kind:'car',ref:t});
  for(const bk of bikes) awareVehicles.push({x:bk.pos.x,z:bk.pos.z,vx:Math.sin(bk.heading)*bk.speed,vz:Math.cos(bk.heading)*bk.speed,kind:'bike',ref:bk});
  if(inVehicle) awareVehicles.push({x:playerVehicle.position.x,z:playerVehicle.position.z,vx:awarePlayerVel.x,vz:awarePlayerVel.z,kind:'player',ref:'player'});
  for(const tr of trains) for(const car of tr.cars) awareVehicles.push({x:car.x??car.position.x,z:car.z??car.position.z,vx:car.vx||0,vz:car.vz||0,kind:'train',ref:car});
  const awareRoadUsers=[];
  for(const ped of peds) awareRoadUsers.push({x:ped.pos.x,z:ped.pos.z,vx:Math.sin(ped.heading)*ped.speed,vz:Math.cos(ped.heading)*ped.speed,kind:'ped'});
  for(const bk of bikes) awareRoadUsers.push({x:bk.pos.x,z:bk.pos.z,vx:Math.sin(bk.heading)*bk.speed,vz:Math.cos(bk.heading)*bk.speed,kind:'bike'});
  const others=traffic;
  for(const t of traffic){ // police chase logic overrides cruise occasionally
    const isPolice=policeCars.includes(t);
    if(isPolice){ const dP=Math.hypot(playerVehicle.position.x-t.pos.x,playerVehicle.position.z-t.pos.z);
      if(dP<170&&Math.abs(vehicleState.speed)*3>speedLimitKmh(playerVehicle.position.x,playerVehicle.position.z)+15){ t.cruise=34; if(Math.random()<dt*0.5){ const nn=nearestNodeFor(world,playerVehicle.position.x,playerVehicle.position.z); t.path=shortestPath(world.graph,world.edges,nearestNodeFor(world,t.pos.x,t.pos.z),nn); t.pathIdx=1; t._wpFor=-1; } }
      else t.cruise=20;
    }
    t.update(dtSim,{trafficLights:worldData.trafficLights,playerPos:inVehicle?playerVehicle.position:null,playerVel:awarePlayerVel,playerHalfLen:(VEHICLES[S.vehicle].len||5)/2,playerHalfWid:(VEHICLES[S.vehicle].wid||2)/2,others:traffic,causes:activeCauses,roadUsers:awareRoadUsers,time:simElapsed,night:(clock<6||clock>18.2),horn:hornEvent,onHonkBack:()=>{ if(simElapsed-lastHonkBack>2){ lastHonkBack=simElapsed; audio.beep(410,0.16,'square',0.07); } }});
  }
  separateTraffic(dtSim); // once, after every car has moved
  for(const ped of peds) ped.update(dtSim,simElapsed,{vehicles:awareVehicles});
  for(const bk of bikes) bk.update(dtSim,simElapsed,{vehicles:awareVehicles});
  for(const rp of rankPeds){ animatePerson(rp,elapsed,0.12);
    if(rp.userData.role==='vendor'){ // vendors wave goods, fan the braai, arrange stock
      const a=rp.userData.armR, b=rp.userData.body, sd=rp.position.x*0.37;
      if(a){ a.rotation.x=-1.3+Math.sin(elapsed*1.6+sd)*0.5; a.rotation.z=Math.sin(elapsed*1.6+sd)*0.28; }
      if(rp.userData.armL) rp.userData.armL.rotation.x=-0.5+Math.sin(elapsed*2.3+sd)*0.2;
      if(b) b.rotation.y=Math.sin(elapsed*0.8+sd)*0.3;
    } }
  for(const m of marshals){ animatePerson(m,elapsed,0.05);
    const ar=m.userData.armR, al=m.userData.armL;
    if(ar) ar.rotation.x=-2.5+Math.sin(elapsed*2.2)*0.45;   // big exaggerated call-out
    if(al) al.rotation.x=-0.6+Math.sin(elapsed*2.2+1.2)*0.32;
    const mb=m.userData.body; if(mb) mb.rotation.z=Math.sin(elapsed*2.2)*0.12; }
  for(const h of hailers){ animatePerson(h,elapsed,0.1);
    const dxh=playerVehicle.position.x-h.position.x, dzh=playerVehicle.position.z-h.position.z, ddh=Math.hypot(dxh,dzh);
    h.userData.signEase=expDamp(h.userData.signEase??0.4,ddh<85?2.85:0.4,ddh<85?4:2.2,dtSim); // ease the sign up, drop it when the taxi stops
    if(h.userData.armR) h.userData.armR.rotation.x=h.userData.signEase+(ddh<85?Math.sin(elapsed*4+h.position.x)*0.25:0);
    // aware of an approaching taxi: turn to face it and step to the kerb
    if(ddh<70){ const want=Math.atan2(dxh,dzh); h.rotation.y+=normAngle(want-h.rotation.y)*(1-Math.exp(-3*dtSim)); h.updateMatrix(); } }
  if(shift&&inVehicle&&Math.abs(vehicleState.speed)<1.5&&leavingPax.length===0){
    for(const p of shift.passengers){ if(p.state!=='onboard') continue;
      if(stopDist(p.destId,playerVehicle.position.x,playerVehicle.position.z)<30){ dropAllAt(p.destId); break; } } }
  if(shift&&inVehicle&&Math.abs(vehicleState.speed)<1.5&&simElapsed>=autoBoardAt&&leavingPax.length===0&&!shift.passengers.some(p=>p.state==='boarding')&&onboardCount()<capacity()){
    const nearStop=(shift.stops||[]).some(sid=>stopDist(sid,playerVehicle.position.x,playerVehicle.position.z)<34);
    const dpA=nearStop?playerVehicle.position:doorWorldPos(); let bestP=null,bdA=nearStop?34:13;
    for(const p of shift.passengers){ if(p.state!=='waiting') continue; const ddA=Math.hypot(p.x-dpA.x,p.z-dpA.z); if(ddA<bdA){bdA=ddA;bestP=p;} }
    if(bestP){ autoBoardAt=simElapsed+0.45; boardPassenger(bestP,true); } }
  if(shift) for(const p of shift.passengers){
    if(p.state==='waiting'&&p.mesh){ animatePerson(p.mesh,elapsed,0.18);
      const wdx=playerVehicle.position.x-p.mesh.position.x, wdz=playerVehicle.position.z-p.mesh.position.z, wdd=Math.hypot(wdx,wdz);
      const arm=p.mesh.userData.armR; const g=shift.route.gesture||{raise:2.9,wave:true};
      if(arm){ const stopped=wdd<16&&Math.abs(vehicleState.speed)<1.5;
        p.signEase=expDamp(p.signEase??0.35,stopped?0.12:wdd<90?g.raise:0.35,stopped?14:5,dtSim); // ease up, quick drop once the taxi stops
        const wv=Math.sin(elapsed*6+p.id*1.7);
        arm.rotation.x=p.signEase+(wdd<90&&!stopped&&g.wave?wv*0.3:0); arm.rotation.z=wdd<90&&!stopped&&g.wave?wv*0.25:0; }
      // aware of their taxi: face it as it approaches and shuffle to the kerb point
      { if(wdd<80){ const want=Math.atan2(wdx,wdz); p.mesh.rotation.y+=normAngle(want-p.mesh.rotation.y)*(1-Math.exp(-3*dtSim)); }
        if(wdd<48&&p.hailX!==undefined&&p.hailX!==null){ const hx2=p.hailX-p.mesh.position.x, hz2=p.hailZ-p.mesh.position.z, hd2=Math.hypot(hx2,hz2);
          if(hd2>0.4){ const st=Math.min(hd2,1.6*dtSim); p.mesh.position.x+=hx2/hd2*st; p.mesh.position.z+=hz2/hd2*st; p.x=p.mesh.position.x; p.z=p.mesh.position.z;
            if(worldData.heightAt) p.mesh.position.y=worldData.heightAt(p.mesh.position.x,p.mesh.position.z); animatePerson(p.mesh,elapsed,0.7); } } } }
    if(p.state==='onboard'){ const dd=stopDist(p.destId,playerVehicle.position.x,playerVehicle.position.z);
      if(dd<170-(p.id%4)*35&&!p.calledStop){ p.calledStop=true; const ph=STOP_PHRASES[p.id%STOP_PHRASES.length]; speech(`${ph} (${p.name})`); logDispatch(`${p.name}: "${ph}" — stop coming up at ${p.destName}`,'good'); audio.beep(880,0.1,'sine',0.07); }
      if(dd<45&&Math.abs(vehicleState.speed)>3&&!p.missedStop){ p.missedStop=true; stats.missedStops=(stats.missedStops||0)+1; speech(`Haibo! ${p.destName} was my stop! (${p.name})`); logDispatch(`${p.name} missed their stop at ${p.destName}`,'alert'); } }
    if(p.state==='boarding'&&p.mesh){ const dp=doorWorldPos(); const dx=dp.x-p.mesh.position.x,dz=dp.z-p.mesh.position.z,d=Math.hypot(dx,dz);
      if(d>1.6&&elapsed-p.boardT0<0.9){ const step=Math.min(d,9*dtSim); p.mesh.position.x+=dx/d*step; p.mesh.position.z+=dz/d*step; p.mesh.rotation.y=Math.atan2(dx,dz); p.x=p.mesh.position.x; p.z=p.mesh.position.z; animatePerson(p.mesh,elapsed,1); }
      else if(elapsed-p.boardT0 < 0.9+(p.boardTime||0)+0.6) { /* luggage loads slower */ }
      else finalizeBoarding(p); }
  }
  // Rank etiquette: full taxis leave first (bonus); leaving early draws the marshal's call
  if(shift&&!shift.leftRank&&inVehicle){ const o=shift.origin; const ork=rankFor(o.id); const ox=ork?ork.x:o.x, oz=ork?ork.z:o.z;
    if(Math.hypot(playerVehicle.position.x-ox,playerVehicle.position.z-oz)>38){ shift.leftRank=true;
      if(onboardCount()>=capacity()){ S.xp+=20; toast('Ugcwele! Full taxi leaving the rank — sharp departure, +20 XP'); logDispatch('Full-load departure +20 XP','good'); spawnConfetti(); saveGame(true); }
      else { const waitingLeft=shift.passengers.filter(p=>p.state==='waiting').length;
        if(waitingLeft){ speech(`Marshal: taxi left before the queue loaded — ${waitingLeft} still waiting!`); logDispatch(`Departed ${o.name} rank with seats empty — ${waitingLeft} left in queue`,'alert'); } } } }
  // Rank pressure: another taxi may jump the queue; waiting commuters eventually give up.
  if(shift&&!shift.leftRank&&inVehicle&&elapsed-shift.startedAt>6&&elapsed-(shift._pressureAt||0)>12){
    shift._pressureAt=elapsed;
    const lvl=demandLevel(shift.origin.district,clock,day), rep=(S.rankRep||{})[shift.origin.id]??50;
    if(queueJump(lvl,rep)){ speech('Marshal: "Hey! That taxi jumped the queue — wait your turn!"');
      toast('Another taxi cut in front of you — the marshal moved you back.'); S.reputation=clamp(S.reputation-2,0,100); }
    const waiting=shift.passengers.filter(p=>p.state==='waiting');
    for(const p of waiting){ if(passengerPatience(lvl,(elapsed-shift.startedAt)/60)){
      p.state='gone'; if(p.mesh){ scene.remove(p.mesh); } stats.missedStops=(stats.missedStops||0)+0;
      speech(`${p.name}: "Eish, I'm late — I'm taking another taxi."`); logDispatch(`${p.name} left the queue after waiting`, 'alert'); } }
  }
  if(shift&&inVehicle&&elapsed>marshalSayAt){ const o=shift.origin; const waitingHere=shift.passengers.filter(p=>p.state==='waiting').length;
    if(waitingHere&&(()=>{ const rk=rankFor(o.id); return Math.hypot(playerVehicle.position.x-(rk?rk.x:o.x),playerVehicle.position.z-(rk?rk.z:o.z))<32; })()){ marshalSayAt=elapsed+14; speech(`Marshal: ${shift.route.name} — ${waitingHere} in the queue, fill up!`); } }
  if(shift){ const wps=waypointsFor(shift.route.id);
    if(wps.length&&!shift._wpIdx) shift._wpIdx=0;
    if(wps.length&&shift._wpIdx<wps.length){ const wp=wps[shift._wpIdx];
      const near=Math.hypot(playerVehicle.position.x-(PLACES[shift.origin.id]?.x||0),playerVehicle.position.z-(PLACES[shift.origin.id]?.z||0));
      if(near>shift._wpIdx*140+120){ shift._wpIdx++; if(shift._wpIdx<=wps.length)
        speech(`Approaching ${wp} — ${['fuel stop','toll plaza','fresh passengers','rank stop'][Math.floor(Math.random()*4)]}.`); } } }
  if(shift&&onboardCount()>0&&elapsed>chatterAt){ chatterAt=elapsed+16+Math.random()*14; speech(CHATTER[Math.floor(Math.random()*CHATTER.length)]+' — passenger'); }
  updateSeatedPassengers(dtSim);
  updateFarePasses(dtSim);
  // Leaving passengers walk away from the taxi, then despawn
  for(let i=leavingPax.length-1;i>=0;i--){ const lp=leavingPax[i]; lp.mesh.position.x+=Math.sin(lp.dir)*lp.speed*dtSim; lp.mesh.position.z+=Math.cos(lp.dir)*lp.speed*dtSim;
    lp.mesh.position.y=worldData?.heightAt?worldData.heightAt(lp.mesh.position.x,lp.mesh.position.z):0; lp.mesh.rotation.y=lp.dir; animatePerson(lp.mesh,elapsed,1);
    if(elapsed-lp.t0>2.2){ scene.remove(lp.mesh); leavingPax.splice(i,1); } }
  updateRefuelChannel(dtSim); updateFuelAttendant(dtSim); updateRankLife(dtSim); updateStopBoxes(dtSim);
  // Toll gates: pay once as you pass through a plaza
  if(inVehicle&&playerVehicle&&worldData.tolls&&elapsed>(window.__tollCool||0)){
    const tollPx=playerVehicle.position.x,tollPz=playerVehicle.position.z;
    for(const tl of worldData.tolls){ if(Math.hypot(tl.x-tollPx,tl.z-tollPz)<11){ window.__tollCool=elapsed+20;
      if(S.wallet>=tl.price){ S.wallet-=tl.price; toast(`Toll gate ${tl.route} — paid R${tl.price.toFixed(2)}`); logDispatch('Toll gate −R'+tl.price.toFixed(2),'alert'); audio.beep(660,0.12,'sine',0.07); }
      else toast(`Toll gate ${tl.route} — not enough cash (R${tl.price.toFixed(2)})`);
      break; } }
  }
  // parking sensors: probe behind the taxi while reversing (beep rate rises as the gap closes)
  if(inVehicle&&playerVehicle&&worldData?.colliders&&elapsed-parkAt>0.15){ parkAt=elapsed;
    const reversing=vehicleState.speed<-0.3||vehicleState.gear===-1;
    const h=vehicleState.heading;
    parkDist=reversing?probeDistance(worldData.colliders,playerVehicle.position.x,playerVehicle.position.z,Math.sin(h),Math.cos(h),10,1.15,0.5):99;
    if(reversing&&parkDist<6&&elapsed>parkBeepAt){ parkBeepAt=elapsed+clamp(parkDist/6,0.15,1)*0.5; audio.beep(parkDist<2?1600:1100,0.05,'square',0.07); } }
  checkOffences(dt);
  updateDust(dt);
  try{ updateEnvironment(dtSim); }catch(err){ console.error('environment',err); }
  contextualHints();
  if(shift&&inVehicle){ const driven=(elapsed-shift.startedAt)/45; const f=fatigueAfter(driven);
    if(f.warn&&elapsed-(shift._fatigueAt||0)>180){ shift._fatigueAt=elapsed;
      toast('Driver fatigue: pull over and rest — steering is getting less precise.'); audio.beep(180,0.4,'sawtooth',0.12); }
    if(f.steerPenalty) driveInput.steer*=1-f.steerPenalty; }
  updateFloatingOrigin();
  updateCamera(dt);
  updateCabin(dt); updateMirror(); updateDoor(dtSim);
  if(shakeAmp>0.004&&!reducedMotion){ camera.position.x+=(Math.random()-0.5)*shakeAmp; camera.position.y+=(Math.random()-0.5)*shakeAmp*0.7; shakeAmp*=Math.pow(0.0015,dt); }
  hudTimer-=dt; if(hudTimer<=0){ hudTimer=0.12; updateHUD(); drawMinimap($('minimap'),false); updatePrompt();
    if(physDebugOn&&physicsRig){ const d=physicsRig.debug(); const kmh=Math.round(Math.abs(d.speed)*3);
      $('physDebug').textContent=`MAGEZA PHYSICS  ${kmh} km/h  ${d.rpm|0} rpm  gear ${d.gear}  ${d.surface}  mass ${Math.round(d.mass)} kg\n`+
        d.wheels.map(w=>`${w.name} load ${(w.load/1000).toFixed(1)}kN  trav ${(w.compression*100).toFixed(0)}cm  slipR ${w.slipRatio.toFixed(2)}  slipA ${(w.slipAngle*57.3).toFixed(0)}°  mu ${w.mu.toFixed(2)}  sat ${(w.sat*100).toFixed(0)}%`).join('\n'); } }
  objTimer-=dt; if(objTimer<=0){ objTimer=0.4; updateObjective(); updateBeacon(); refreshInspector(); }
  demandTimer-=dt; if(demandTimer<=0){ demandTimer=2.5; if(overlayMode==='demand') updateDemandSprites(); }
  // Traffic recycling: cars that wander far away respawn on the road network near the player
  // Multiplayer presence: stream own position; glide remote drivers toward their last update
  mpTimer-=dt; if(mpWs&&mpWs.readyState===1&&mpTimer<=0&&playerVehicle){ mpTimer=0.4; try{ mpWs.send(JSON.stringify({type:'move',x:+playerVehicle.position.x.toFixed(1),z:+playerVehicle.position.z.toFixed(1),heading:+vehicleState.heading.toFixed(2)})); }catch(e){} }
  for(const peer of mpPeers.values()){ peer.mesh.position.x+=(peer.tx-peer.mesh.position.x)*0.18; peer.mesh.position.z+=(peer.tz-peer.mesh.position.z)*0.18; peer.mesh.position.y=worldData.heightAt(peer.mesh.position.x,peer.mesh.position.z); peer.mesh.rotation.y+=(normAngle(peer.th-peer.mesh.rotation.y))*0.18; }
  recycleTimer-=dt; if(recycleTimer<=0){ recycleTimer=2;
    for(const t of traffic){ if(policeCars.includes(t)) continue;
      if(Math.hypot(t.pos.x-playerVehicle.position.x,t.pos.z-playerVehicle.position.z)>950){
        const cands=Object.values(world.graph).filter(n=>{ const d=Math.hypot(n.x-playerVehicle.position.x,n.z-playerVehicle.position.z); return d>240&&d<600; });
        if(cands.length){ const node=pickWeightedNode(cands); t.setPos(node.x+(Math.random()*16-8),node.z+(Math.random()*16-8)); t.pos.y=worldData.heightAt(t.pos.x,t.pos.z); t.pickRoute(node.id); } } } }
  hoverTimer-=dt; if(hoverTimer<=0){ hoverTimer=0.15; updateHoverTooltip(); }
  autosaveTimer-=dt; if(autosaveTimer<=0){ autosaveTimer=20; saveGame(true); }
  const speedNow=vehicleState.speed; if(Math.abs(speedNow-lastSpeed)>Math.abs(speedNow)*0.5&&speedNow>8&&elapsed-lastHarshCheck>2){ /* harsh tracked in braking */ }
  lastSpeed=speedNow;
  const pipR=(pipOn&&pipCam&&inVehicle&&innerWidth>760)?window.__pipRect:null;
  if(pipR&&pipR.w>10){ // PiP dash-cam: direct renders (the composer would fight the scissored 2nd viewport)
    renderer.render(scene,camera);
    tmpV.set(0,1.85,-VEHICLES[S.vehicle].len*0.22); playerVehicle.localToWorld(tmpV); pipCam.position.copy(tmpV);
    tmpV.set(0,1.15,-30); playerVehicle.localToWorld(tmpV); pipCam.lookAt(tmpV);
    renderer.clearDepth(); renderer.setScissorTest(true);
    renderer.setViewport(pipR.x,innerHeight-pipR.y-pipR.h,pipR.w,pipR.h); renderer.setScissor(pipR.x,innerHeight-pipR.y-pipR.h,pipR.w,pipR.h);
    playerVehicle.visible=false; // the cabin's windscreen would otherwise block the dash-cam
    renderer.render(scene,pipCam);
    playerVehicle.visible=true;
    renderer.setScissorTest(false); renderer.setViewport(0,0,innerWidth,innerHeight);
  }
  else if(composer){ try{ composer.render(); }catch(err){ composer=null; console.warn('composer failed - direct render',err); renderer.render(scene,camera); } }
  else renderer.render(scene,camera);
}
function stepDownQuality(fps){
  perfLevel++;
  if(perfLevel===1&&composer){ composer=null; postfxWanted=false; logDispatch(`Auto quality: post-processing off (${fps.toFixed(0)} fps)`,'alert'); toast('Performance mode: post-processing off for smoother driving'); return; }
  if(world?.streamer) world.streamer.maxActive=Math.max(24,64-perfLevel*8); // shed only distant street chunks when quality drops
  if(perfLevel<=3){ const pr=Math.max(1,(renderer.getPixelRatio()||1)-0.3); renderer.setPixelRatio(pr);
    if(perfLevel>=2&&sun&&sun.castShadow){ sun.castShadow=false; toast('Performance mode: shadows off, resolution lowered'); }
    logDispatch(`Auto quality: resolution x${pr.toFixed(2)} (${fps.toFixed(0)} fps)`,'alert'); }
}
function updateVisibilityCulling(){
  if(!playerVehicle) return; const px=playerVehicle.position.x, pz=playerVehicle.position.z;
  if(world?.streamer){ world.streamer.update(px,pz,inVehicle?vehicleState.heading:null); if(world.streamChunkMeshes) world.streamChunkMeshes(world.streamer.active); }
  // Culling radii shrink as the adaptive quality governor steps down.
  const q=1-(perfLevel||0)*0.18;
  const vis=(m,range)=>{ if(!m) return; const dx=m.position.x-px, dz=m.position.z-pz; const d=Math.hypot(dx,dz); m.visible=d<range*q;
    // distance LOD: hide small detail meshes (grille, handles, lamps, plates, mirrors) far away.
    if(m.visible&&d>90&&m.userData?.lodSmall){ for(const o of m.userData.lodSmall) o.visible=false; }
    else if(m.userData?.lodSmall){ for(const o of m.userData.lodSmall) o.visible=true; } };
  for(const ped of peds) vis(ped.mesh,140);
  for(const t of traffic) vis(t.mesh,170);
  for(const m of parkedMeshes) vis(m,200);
  for(const bk of bikes) vis(bk.mesh,200);
  for(const rp of rankPeds) vis(rp,170);
  for(const m of marshals) vis(m,170);
  // Trains and hero GLBs are hundreds of meshes each: cull whole vehicles by distance.
  for(const tr of trains) vis(tr.root,260);
  for(const h of (window.__heroMeshes||[])) vis(h,320);
  for(const h of hailers) vis(h,170);
  if(shift) for(const p of shift.passengers) if(p.state==='waiting'&&p.mesh) vis(p.mesh,260);
}
// Record small meshes on a vehicle/person mesh once, so the culling LOD can hide them cheaply.
function markLodSmall(root){
  if(!root||root.userData?.lodSmall) return;
  const keep=new Set();
  if(root.userData?.body) keep.add(root.userData.body);
  for(const w of (root.userData?.wheels||[])){ if(w.mesh) w.mesh.traverse(o=>{if(o.isMesh)keep.add(o);}); }
  const small=[]; root.traverse(o=>{ if(o.isMesh&&!keep.has(o)) small.push(o); }); // hide ALL details far away, keep body+wheels
  root.userData.lodSmall=small;
}
function updateHoverTooltip(){
  const tip=$('entityTooltip');
  if(!built||paused||dragging||gameSpeed===0&&false){ tip.classList.add('hidden'); return; }
  if(performance.now()-mouseMovedAt>3500){ tip.classList.add('hidden'); return; }
  const pick=pickEntity(); hoverInfo=pick;
  if(pick){ const d=pick.entry.get(pick.hit); tip.textContent=d.short||d.title; tip.style.left=(mouseClient.x+16)+'px'; tip.style.top=(mouseClient.y+14)+'px'; tip.classList.remove('hidden'); }
  else tip.classList.add('hidden');
}

// ---------- Wiring ----------
function syncSettingsUI(){
  $('setGraphics').value=S.settings.graphics||'high'; $('setTraffic').value=S.settings.traffic||50; $('trafficVal').textContent=S.settings.traffic||50; $('setFov').value=String(S.settings.fov||72); $('fovVal').textContent=S.settings.fov||72;
  $('setMute').checked=!!S.settings.muted; $('setFuelGrade').value=S.settings.fuelGrade||'diesel'; $('setTelemetry').checked=!!S.settings.telemetry; telemetry.enabled=!!S.settings.telemetry; const sn=$('scaleNote'); if(sn) sn.textContent=SCALE_NOTE; $('setCamera').value=String(S.settings.camera||0); $('setControls').value=S.settings.controls||'auto'; $('setHandling').value=['casual','standard','realistic'].includes(S.settings.handling)?S.settings.handling:'standard'; $('setAbs').checked=S.settings.abs!==false; $('setTc').checked=S.settings.tc!==false; $('setRumble').checked=S.settings.rumble!==false; $('setRumbleStrength').value=String((S.settings.rumbleStrength||1)*6);
  $('radioSelect').value=S.settings.radio||'off';
}
async function startPlaying(continueGame=false){
  audio.init();
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); playing=true; paused=false;
  if(!continueGame){ S.pos={x:-100,z:0,heading:-Math.PI/2}; /* on grid road west of Joburg CBD, facing east */ vehicleState.heading=-Math.PI/2; }
  if(!built){ try{ await buildGame(); }catch(err){ console.error(err); $('loading').classList.add('hidden'); $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); playing=false; toast('Could not build the world: '+err.message+' — check console, then try Play again.'); return; } if(!continueGame&&playerVehicle){ const sy=(worldData.heightAt?worldData.heightAt(-100,0):0)+(world.roadLiftAt?world.roadLiftAt(-100,0):0.175); playerVehicle.position.set(-100,sy,0); vehicleState.heading=-Math.PI/2; playerVehicle.rotation.y=-Math.PI/2; } }
  else if(playerVehicle){ /* keep pos */ }
  spawnDayCauses();
  bindMouseOnce(); syncSettingsUI(); setGameSpeed(gameSpeed,true); setOverlay(overlayMode); if(pipOn) togglePip(true);
  if(S.settings.radio&&S.settings.radio!=='off'){ setTimeout(()=>audio.startRadio(S.settings.radio),400); }
  toast(continueGame?'Welcome back, driver! Wallet '+fmtR(S.wallet):(S.inheritedHiAce&&S.trips===0?"Uncle Sipho's white HiAce is yours. Drive to a rank and press F to choose a route.":'Shift started! Drive to the yellow TAXI RANK (F) to choose a route.'));
  updateObjective(); updateHUD();
}
let mouseBound=false; function bindMouseOnce(){ if(mouseBound) return; mouseBound=true; bindMouse(); }
function wireUI(){
  $('btnPlay').onclick=()=>{ if(!S.seenIntro) openIntro(); else startPlaying(false); };
  $('btnContinue').onclick=()=>{ if(!S.seenIntro) openIntro(); else startPlaying(true); };
  $('btnIntroNext').onclick=()=>{ if(introIdx<INTRO_PANELS.length-1){ introIdx++; showIntroPanel(); }
    else { S.seenIntro=true; saveGame(true); closeModal('introModal'); $('menu').classList.remove('hidden'); startPlaying(false); toast("Inherited: Uncle Sipho's white Toyota HiAce Ses'fikile — it's yours."); } };
  $('btnCareerMenu').onclick=()=>{ renderCareer(); openModal('careerModal'); };
  $('btnGarageMenu').onclick=()=>{ renderGarage(); openModal('garageModal'); };
  $('btnSettingsMenu').onclick=()=>{ syncSettingsUI(); openModal('settingsModal'); };
  $('btnCredits').onclick=()=>openModal('creditsModal');
  $('btnCloseCareer').onclick=()=>closeModal('careerModal');
  $('btnCloseBiz').onclick=()=>closeModal('bizModal');
  $('btnCloseCredits').onclick=()=>closeModal('creditsModal');
  $('btnCloseGarage').onclick=()=>{ closeModal('garageModal'); paused=false; };
  $('btnCloseRoute').onclick=()=>{ closeModal('routeModal'); paused=false; };
  $('btnCloseMap').onclick=()=>closeModal('mapModal');
  $('btnCloseSettings').onclick=()=>closeModal('settingsModal');
  $('btnRepair').onclick=doRepair; $('btnGarageRefuel').onclick=doRefuel;
  $('btnResume').onclick=()=>togglePause(false);
  $('btnPauseSave').onclick=()=>saveGame(false);
  $('btnPauseGarage').onclick=()=>{ renderGarage(); openModal('garageModal'); };
  $('btnPauseSettings').onclick=()=>{ syncSettingsUI(); openModal('settingsModal'); };
  $('btnQuitMenu').onclick=()=>{ saveGame(true); paused=false; closeAllModals(); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden'); playing=false; refreshMenuSaveLine(); };
  $('btnMapHud').onclick=toggleMap; $('btnPauseHud').onclick=()=>togglePause(true);
  $('setTraffic').oninput=e=>$('trafficVal').textContent=e.target.value;
  $('setFov').oninput=e=>$('fovVal').textContent=e.target.value;
  $('setRim').onchange=e=>{ S.rimStyle=e.target.value; rebuildPlayerVehicle(); saveGame(true); toast('Rims fitted: '+e.target.selectedOptions[0].text); };
  $('setTrim').onchange=e=>{ S.trimColor=parseInt(e.target.value,16); rebuildPlayerVehicle(); saveGame(true); toast('Interior trim updated'); };
  $('setAssoc').onchange=e=>{ S.association=e.target.value; rebuildPlayerVehicle(); saveGame(true); toast('Association branding: '+e.target.value); };
  $('btnSound').onclick=()=>{ if(S.soundSystem){ toast('Sound system already installed — taxi rank approved.'); return; }
    if(S.wallet<8000){ pulseMoney(true); toast(`Sound system costs R8,000 — you have ${fmtR(S.wallet)}.`); return; }
    S.wallet-=8000; S.soundSystem=true; audio.soundBoost=true; if(audio.master) audio.master.gain.value=0.85; audio.cash(); syncCustomiseUI(); saveGame(true); toast('Sound system installed — radio thumps through the rank.'); };
  $('btnSaveSettings').onclick=()=>{
    S.settings.graphics=$('setGraphics').value; S.settings.traffic=parseInt($('setTraffic').value); S.settings.weather='auto'; S.settings.muted=$('setMute').checked; S.settings.camera=parseInt($('setCamera').value); camMode=S.settings.camera; S.settings.fov=parseInt($('setFov').value)||72; S.settings.controls=$('setControls').value; S.settings.handling=$('setHandling').value; S.settings.abs=$('setAbs').checked; S.settings.tc=$('setTc').checked; S.settings.rumble=$('setRumble').checked; S.settings.rumbleStrength=$('setRumbleStrength').value/6; S.settings.fuelGrade=$('setFuelGrade').value; S.settings.telemetry=$('setTelemetry').checked; telemetry.enabled=S.settings.telemetry; if(!preset().physics) dropPhysics(); else ensurePhysics();
    audio.muted=S.settings.muted; if(audio.muted) audio.stopRadio();
    weather.mode=S.settings.weather; if(weather.mode!=='auto') weather.current=weather.mode;
    if(built){ applyGraphicsSetting(); syncTrafficDensity(); }
    saveGame(true); closeModal('settingsModal'); toast('Settings saved.');
  };
  $('btnResetSave').onclick=()=>{ if(confirm('Reset Mageza progress? Wallet, vehicles and XP will reset.')){ clearSave(); location.reload(); } }; // reload: every in-memory system (vehicle, shift, stats) starts from the fresh save
  document.querySelectorAll('.tc-btn').forEach(b=>b.onclick=()=>setGameSpeed(Number(b.dataset.tc)));
  document.querySelectorAll('.dock-btn').forEach(b=>b.onclick=()=>dockAction(b.dataset.act));
  $('dockToggle').onclick=()=>{ const d=$('dock'); d.classList.toggle('collapsed'); $('dockToggle').classList.toggle('rot',d.classList.contains('collapsed')); };
  $('btnOverlayMm').onclick=()=>cycleOverlay();
  document.querySelectorAll('.ov-btn').forEach(b=>b.onclick=()=>setOverlay(b.dataset.ov,true));
  $('btnLogToggle').onclick=()=>{ logExpanded=!logExpanded; renderLog(); };
  $('btnLogClear').onclick=()=>{ dispatchLog=[]; renderLog(); };
  $('btnCloseInsp').onclick=()=>closeInspector();
  $('btnInspGps').onclick=()=>{ if(inspData?.gpsPlaceId){ if(shift) toast('Shift GPS stays active until passengers are delivered.'); else { customDest=inspData.gpsPlaceId; setGps(customDest); toast('GPS set to '+PLACES[customDest].name); updateObjective(); } } };
  $('btnInspFocus').onclick=()=>{ focusTarget=inspData?.focusObj||null; toast(focusTarget?' Camera framing locked — double-click canvas to clear':'No focus target for this entity'); };
  $('radioSelect').onchange=e=>{ S.settings.radio=e.target.value; audio.init(); if(S.settings.radio==='off') audio.stopRadio(); else { audio.startRadio(S.settings.radio); toast(''+e.target.options[e.target.selectedIndex].text+' — original synth station'); } saveGame(true); };
  // welcome camera drift behind menu? render empty scene after build only; menu overlays gradient so fine
  addEventListener('beforeunload',()=>{ if(built) saveGame(true); });
  // auto hint: audio unlock on first click
  addEventListener('pointerdown',()=>audio.init(),{once:true});
}
wireUI(); syncSettingsUI(); setGameSpeed(gameSpeed,true); setOverlay(overlayMode); renderLog();
requestAnimationFrame(loop);
// expose for automated tests / debugging
window.__mageza={rev:'graph2',getState:()=>({built,playing,shift:shift?{route:shift.route.id,onboard:onboardCount(),waiting:shift.passengers.filter(p=>p.state==='waiting').length}:null,wallet:S.wallet,xp:S.xp,fuel:S.fuel,damage:S.damage,vehicle:S.vehicle,playerPos:playerVehicle?{x:playerVehicle.position.x,z:playerVehicle.position.z}:null,speedKmh:Math.round(Math.abs(vehicleState.speed)*3)}),startShiftForTest:(r)=>{ if(built) startShift(ROUTES.find(x=>x.id===r)||ROUTES[0]); },startPlaying,interact,setSpeed:(v)=>{vehicleState.speed=v;},shiftPassengers:()=>shift?shift.passengers.map(p=>({state:p.state,dest:p.destId})):[],stopBoxes:()=>[...stopBoxes.entries()].map(([k,b])=>({kind:k,active:b.active,x:+b.x.toFixed(1),z:+b.z.toFixed(1),label:b._labelText||null})),teleport:(x,z,h=0)=>{ if(playerVehicle){ const gy=(worldData?.heightAt?worldData.heightAt(x,z):0)+(world?.roadLiftAt?world.roadLiftAt(x,z):0.175); playerVehicle.position.set(x,gy,z); vehicleState.heading=h; vehicleState.speed=0; inVehicle=true; if(onFootPerson)onFootPerson.visible=false; if(physicsRig?.ready){ physicsRig.chassis.setTranslation({x,y:gy+0.9,z},true); physicsRig.chassis.setLinvel({x:0,y:0,z:0},true); physicsRig.chassis.setAngvel({x:0,y:0,z:0},true); } } },setWeather:(w)=>{ weather.mode=w; weather.current=w==='auto'?weather.current:w; weather.prev=weather.current; weather.mix=1; weather.timer=120; },getWeather:()=>weather.current,preview:(id)=>{ if(built&&VEHICLES[id]) selectVehicle(id,false); },debug:()=>({scene,worldData,renderer,camera,THREE,trains,traffic,roadLevels:()=>world?{activeChunks:[...world.streamer.active],totalChunks:world.levels.chunks.length,nationalEdges:world.levels.national.edges.length,localEdges:world.levels.local.edges.length,chunkSize:world.levels.chunkSize,loadedChunks:Object.values(world.chunkMeshes||{}).filter(e=>e.loaded).length}:null}),physics:()=>physicsRig };
