const KEY='mageza_save_v1';
export const DEFAULT_SAVE=()=>({
  wallet:2500, xp:0, reputation:70, trips:0, fines:0, earnings:0, streak:0,
  owned:['quantumNew'], vehicle:'quantumNew', vehicleColor:0xf5f5f4, colorFor:'quantumNew',
  inheritedHiAce:true, seenIntro:false,
  rimStyle:'modern', trimColor:0x14181d, association:'MAGEZA UNITED', soundSystem:false,
  relationships:{}, businesses:[], rentalPaid:0, rankRep:{}, station:{attendants:1,price:24.5,stock:100},
  fuel:55, damage:0, licenceValid:true, overloadWarned:false,
  settings:{graphics:'medium',traffic:36,weather:'auto',muted:false,radio:'kasi',camera:0,controls:'auto',handling:'standard',abs:true,tc:true,rumble:true,fuelGrade:'diesel',telemetry:false,rumbleStrength:1,gameSpeed:1,overlay:'off',pip:false},
  odometer:0, tripKm:0, pos:{x:-90,z:10,heading:0}, day:1, clock:8,
});
export function loadSave(){ try{ const raw=localStorage.getItem(KEY); if(!raw) return DEFAULT_SAVE(); const s={...DEFAULT_SAVE(),...JSON.parse(raw)}; s.settings={...DEFAULT_SAVE().settings,...(JSON.parse(raw).settings||{})}; return s; }catch(e){ return DEFAULT_SAVE(); } }
export function storeSave(s){ try{ const {pos,clock,day,...rest}=s; localStorage.setItem(KEY,JSON.stringify({...rest,pos,clock,day})); }catch(e){} }
export function clearSave(){ localStorage.removeItem(KEY); }
