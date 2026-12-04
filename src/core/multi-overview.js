// Slot names stay stable when B or C is absent. Missing values are not zero.
import {buildPowerWorkbench} from './power-workbench.js';
import {imageSegments} from './overview-model.js';
import {compareFields,countDifferent} from './compare.js';
export const SLOT_COLORS={A:'#5277db',B:'#159d94',C:'#d89b43'};
export function overviewEntries(roms){
 return ['A','B','C'].flatMap(slot=>{
  const rom=roms[slot];if(!rom)return [];
  let m=null;try{m=buildPowerWorkbench(rom.report,rom.bytes);}catch{/* Keep image and identity panels if a private layout fails. */}
  const device=rom.report.images?.find(x=>x.type===0&&x.vendor===0x10de);
  const policy=m?.policies.filter(p=>p.tgp&&p.unit==='W')??[];
  return [{slot,rom,m,device:device?.device??null,segments:imageSegments(rom.report.images,rom.bytes.length),tgp:policy.length===1?policy[0]:null}];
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
