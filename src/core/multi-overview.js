// Slot names stay stable when B or C is absent. Missing values are not zero.
import {buildPowerWorkbench} from './power-workbench.js';
import {staticPowerVisuals} from './static-power-visuals.js';
import {imageSegments} from './overview-model.js';
import {compareFields,countDifferent} from './compare.js';
export const SLOT_COLORS={A:'#5277db',B:'#159d94',C:'#d89b43'};
export function overviewEntries(roms){
 return ['A','B','C'].flatMap(slot=>{
  const rom=roms[slot];if(!rom)return [];
  let m=null;try{m=buildPowerWorkbench(rom.report,rom.bytes);}catch{/* Keep image and identity panels if a private layout fails. */}
  const device=rom.report.images?.find(x=>x.type===0&&x.vendor===0x10de);
  const policy=m?.policies.filter(p=>p.tgp&&p.unit==='W')??[];
  return [{slot,rom,m,staticPower:staticPowerVisuals(rom.report,rom.bytes),device:device?.device??null,segments:imageSegments(rom.report.images,rom.bytes.length),tgp:policy.length===1?policy[0]:null}];
 });
}
export function sameClockLayout(entries){
 return entries.length>0&&entries.every(e=>e.device!==null&&e.device===entries[0].device&&e.m?.scope==='GP104');
}
export function differenceMetrics(entries){
 const a=entries.find(e=>e.slot==='A');if(!a)return [];
 return entries.filter(e=>e.slot!=='A').map(e=>({slot:e.slot,fields:compareFields(a.rom.report,e.rom.report).length,bytes:countDifferent(a.rom.bytes,e.rom.bytes),range:Math.max(a.rom.bytes.length,e.rom.bytes.length)}));
}
export function overviewSummary(rom){
 const fields=rom.report.fields??[],exact=k=>fields.find(f=>f.key===k)?.value,suffix=k=>fields.find(f=>f.key.endsWith(' · '+k))?.value;
 return [exact('VBIOS 版本'),suffix('板卡产品名称'),suffix('板卡厂商名称'),(rom.bytes.length/1024).toFixed(1)+' KiB'];
}

// Preserve duplicate state codes as independent occurrences. Only finite, bounded
// domain 0–7 values are plotted; missing points are gaps, never synthetic zeros.
export function pstateChart(entries){
 const eligible=entries.filter(e=>e.m?.states?.length);
 const rows=new Map();
 for(const e of eligible){
  const occurrences=new Map();
  for(const s of e.m.states){
   if(!Number.isInteger(s.code)||s.code<0||s.code>=255)continue;
   const occurrence=(occurrences.get(s.code)??0)+1;occurrences.set(s.code,occurrence);
   const key=s.code+':'+occurrence;
   if(!rows.has(key))rows.set(key,{key,code:s.code,occurrence,series:[]});
   const domains=new Map();
   for(const c of s.clocks??[]){if(Number.isInteger(c.domain)&&c.domain>=0&&c.domain<8&&Number.isFinite(c.nominal)&&c.nominal>=0&&c.nominal<=16383&&!domains.has(c.domain))domains.set(c.domain,c.nominal);}
   if(domains.size)rows.get(key).series.push({slot:e.slot,points:[...domains].sort((a,b)=>a[0]-b[0]).map(([domain,value])=>({domain,value}))});
  }
 }
 const groups=[...rows.values()].filter(g=>g.series.length).sort((a,b)=>b.code-a.code||a.occurrence-b.occurrence);
 const common=sameClockLayout(eligible),lanes=common?[{slots:eligible.map(e=>e.slot)}]:eligible.map(e=>({slots:[e.slot]}));
 return {groups,lanes,common,max:Math.max(1,...groups.flatMap(g=>g.series.flatMap(s=>s.points.map(p=>p.value))))};
}
