import {integrateFalconCode} from './falcon-code-inventory.js';
import {integrateInitInventory} from './init-inventory-r7.js';
import {integrateImageInventory} from './image-inventory-r7.js';
import {integrateCorpusFields} from './corpus-fields-r5.js';
// GP104-only supplemental reader, integrated at the report boundary.
// Keep the existing parser authoritative for PCI/BIT and other architectures.
import {auditPower} from './gp104-power-audit.js';
import {deepFields} from './gp104-deep-fields.js';
import {additionalPowerFields} from './gp104-power-supplement.js';
import {semanticR3} from './gp104-semantic-r3.js';
import {semanticR4} from './gp104-semantic-r4.js';
const GP104_IDS=new Set([0x1b80]); // Tested scope: three GTX 1080-labelled images only.
const SOURCE='GP104 structural audit / envytools nvbios/power.c';
const CAP=20000;
const rawHex=(b,p,n)=>Array.from(b.subarray(p,p+n),x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ');
const prefix=t=>'P v2 · '+t.name;
const keyOf=f=>f.group+'\u0000'+f.key+'\u0000'+f.offset;
const safe=(b,p,n)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=b.length;
function makeField(b,t,key,value,p,n,note='',target=null,source=SOURCE,confidence='structure'){
 if(!safe(b,p,n))throw Error('GP104 field outside ROM');
 return {group:'性能 / 功耗',key:prefix(t)+' · '+key,value:String(value),offset:p,size:n,note,target,source,confidence,raw:rawHex(b,p,Math.min(n,32))+(n>32?' …':'')};
}
function sectionFor(a,i){return (a.name==='VFE variables'?'Variable ':a.name==='VFE equations'?'Equation ':a.name==='Relations'?'Relation ':a.name==='Violations'?'Violation ':'Entry ')+i;}
// Preserve unclassified bytes as bounded chunks. This is byte representation, NOT semantic decoding.
function addUnrepresented(b,t,fields,out){
 const ranges=new Uint8Array(t.declaredBytes);
 for(const f of fields){
  if(!f.raw||!Number.isSafeInteger(f.offset)||!Number.isSafeInteger(f.size)||f.size<1||f.offset<t.offset||f.offset+f.size>t.end)continue;
  // Large rows store at most 32 actual raw bytes in the normal report.
  ranges.fill(1,f.offset-t.offset,f.offset-t.offset+Math.min(f.size,32));
 }
 const range=(start,length,section)=>{
  const stop=start+length;
  for(let p=start;p<stop;){if(ranges[p-t.offset]){p++;continue;}let q=p+1;while(q<stop&&!ranges[q-t.offset]&&q-p<32)q++;
   out.push(makeField(b,t,section+' · Unknown +0x'+(p-start).toString(16).toUpperCase().padStart(2,'0'),rawHex(b,p,q-p),p,q-p,'未确认字段含义；原始字节；非物理参数',null,SOURCE,'unknown'));
   ranges.fill(1,p-t.offset,q-t.offset);p=q;
  }
 };
 range(t.offset,t.header,'Header');
 for(const a of t.arrays){const stride=a.stride+a.subcount*a.subsize;for(let i=0;i<a.count;i++)range(a.offset+i*stride,stride,sectionFor(a,i));}
 return ranges.every(Boolean);
}
function integrateGp104PowerBase(report,input){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);
 const legacy=report.images?.find(x=>x.type===0);
 if(!legacy||legacy.vendor!==0x10de||!GP104_IDS.has(legacy.device)||!report.fields?.some(f=>f.key==='P v2 · 性能状态表'))return report;
 try{
  const a=auditPower(b);
  // Independent auditor must agree with the base parser, including IFR/EFI mapping.
  if(a.images.length!==report.images.length||!a.images.every((im,i)=>im.base===report.images[i].base&&im.len===report.images[i].length&&im.type===report.images[i].type))throw Error('PCI image mapping mismatch');
  const dir=new Map(report.fields.filter(f=>f.key.startsWith('P v2 · ')&&f.key.split(' · ').length===2).map(f=>[f.key,f]));
  if(a.tables.length!==39||a.issues.length||!a.tables.every(t=>{const f=dir.get(prefix(t));return f&&f.offset===a.directory+t.slot&&(t.address?f.target===t.offset:f.value==='NULL');}))throw Error('BIT P directory/record layout mismatch');
  // Only use independently validated record geometries. No partially decoded additions on failure.
  const tables=a.tables.filter(t=>t.address);
  // Bound work before expanding records from a potentially malformed ROM.
  if(tables.reduce((sum,t)=>sum+t.declaredBytes,0)>128*1024||tables.reduce((sum,t)=>sum+t.arrays.reduce((n,x)=>n+x.count*(1+x.subcount),0),0)>4096)throw Error('GP104 supplemental record budget exceeded');
  const deep=deepFields(b,a),extra=additionalPowerFields(b,a),r3=semanticR3(b,a),r4=semanticR4(b,a),additions=[];
  let fields=report.fields.filter(f=>!r3.replace.some(r=>r.mode==='vp-records'&&f.key.startsWith(r.prefix))&&!r4.replace.some(r=>r.key===f.key&&r.offset===f.offset));
  const oc=tables.find(t=>t.slot===0x98);
  if(oc?.status==='结构已校验'&&oc.arrays.length===2){
   // Replace the obsolete one-array interpretation, retain the actual directory pointer.
   fields=fields.filter(f=>!f.key.startsWith(prefix(oc)+' · '));
   additions.push(makeField(b,oc,'表版本','0x10',oc.offset,1),makeField(b,oc,'表头长度','6 B',oc.offset+1,1),makeField(b,oc,'数组 A 记录长度','5 B',oc.offset+2,1),makeField(b,oc,'数组 A 记录数量',2,oc.offset+3,1),makeField(b,oc,'数组 B 记录长度','5 B',oc.offset+4,1),makeField(b,oc,'数组 B 记录数量',2,oc.offset+5,1));
   for(let j=0;j<2;j++)for(let i=0;i<2;i++){const p=oc.arrays[j].offset+i*5;additions.push(makeField(b,oc,'Entry '+(j*2+i)+' · 数组',j===0?'A · 频率偏移（候选）':'B · 频率配置（候选）',p,5,'双数组结构已核对；用途为候选',null,SOURCE,'candidate'));}
  }
  for(const f of [...deep.fields,...extra,...r3.fields,...r4.fields]){
   const candidate=f.confidence==='candidate'||/候选|尚未独立验证/.test(f.confidence||f.note||'');
   if(!safe(b,f.offset,f.size)||f.target!=null&&!safe(b,f.target,1))throw Error('Supplemental offset invalid');
   additions.push({...f,confidence:candidate?'candidate':f.confidence||'documented-or-raw',value:candidate&&!/候选/.test(f.value)?f.value+' （候选）':f.value,raw:rawHex(b,f.offset,Math.min(f.size,32))+(f.size>32?' …':'')});
  }
  // Fan table is no longer split between generic metadata and the legacy group.
  const fan=tables.find(t=>t.slot===0x58);
  if(fan?.status==='结构已校验'){
   additions.push(makeField(b,fan,'表版本','0x10',fan.offset,1),makeField(b,fan,'表头长度',fan.header+' B',fan.offset+1,1),makeField(b,fan,'记录长度',fan.arrays[0].stride+' B',fan.offset+2,1),makeField(b,fan,'记录数量',fan.arrays[0].count,fan.offset+3,1));
   for(const r of a.fanRecords){const p=fan.arrays[0].offset+r.record*fan.arrays[0].stride;additions.push(makeField(b,fan,'Entry '+r.record+' · 控制类型',({0:'Toggle',1:'PWM',2:'PWM variant'})[r.type]??r.type,p,1,'Nouveau 对 1/2 区别未确认'));}
  }
  // The 0x54 gap is NOT known table data. Preserve it visibly without inventing ownership or units.
  const mem=tables.find(t=>t.slot===0x54);
  if(mem?.unclassifiedTail===14&&mem.end+14===mem.upperBound){
   additions.push(makeField(b,mem,'相邻未归属数据',rawHex(b,mem.end,14),mem.end,14,'相邻表指针之间的 14 字节；归属及语义未确认',null,SOURCE,'unknown'));
   if(rawHex(b,mem.offset,6)==='10 06 02 02 08 01')additions.push(makeField(b,mem,'候选记录布局','1 × (2 + 8 × 2) B （候选）',mem.offset+2,4,'类似显存频率表的六字节表头；与样本边界吻合，不代表格式已确认',null,SOURCE,'candidate'));
  }
  // Avoid duplicate field IDs/offsets and fill uncovered bytes within declared spans only.
  const seen=new Set(fields.map(keyOf));for(const f of additions){if(!seen.has(keyOf(f))){fields.push(f);seen.add(keyOf(f));}}
  const coverage=[];for(const t of tables){const missing=[];const represented=addUnrepresented(b,t,fields,missing);fields.push(...missing);coverage.push({slot:t.slot,name:t.name,version:t.version,offset:t.offset,declaredBytes:t.declaredBytes,arrays:t.arrays,status:t.status,represented,semantic:t.semantic,unclassifiedTail:t.unclassifiedTail??0});}
  if(fields.length>CAP)throw Error('Supplement would exceed report field limit');
  return {...report,fields,powerAudit:{status:'integrated',scope:'GP104 1B80 / reviewed BIT P v2 layout',nonempty:tables.length,empty:a.tables.length-tables.length,structureValidated:tables.filter(t=>t.status==='结构已校验').length,representedTables:coverage.filter(t=>t.represented).length,links:[...a.links,...deep.links,...r4.links],tables:coverage,addedFields:fields.length-report.fields.length}};
 }catch(error){return {...report,powerAudit:{status:'skipped',reason:String(error.message||error)},warnings:[...report.warnings,'GP104 补充解码未启用：'+String(error.message||error)]};}
}

export function integrateGp104Power(report,input){const b=input instanceof Uint8Array?input:new Uint8Array(input);const base=integrateGp104PowerBase(report,b);return integrateFalconCode(integrateImageInventory(integrateInitInventory(integrateCorpusFields(base,b),b),b),b);}
