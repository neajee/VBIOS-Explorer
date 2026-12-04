// Offline analysis models; ROM values are declarations, not telemetry.
// No inferred fuse values, unknown unit conversions, or hardware actions.
import {readVfeModel,evaluateVfe,evaluateFixedQuadratic} from './gp104-equation-engine.js';
import {readModernVfe,evaluateModernVfe} from './modern-vfe-r6.js';
const SLOTS={state:0,mem:4,timing:8,vfe:32,policy:44,topology:60,rail:104,fan:92,lp:116,gr:128,ms:132};
const isFiniteNumber=Number.isFinite;
const fmt=n=>Number.isFinite(n)?Number(n.toPrecision(8)):null;
export const variableUnit=(v,modern=false)=>modern?'raw':({1:'MHz',2:'µV',3:'°C',4:'Fuse code'})[v.type]??'raw';
export const outputUnit=u=>({1:'MHz',2:'mV',4:'mV',9:'W'})[u]??'raw';
export function displayOutput(value,unit){return fmt([2,4,9].includes(unit)?value/1000:value);}
export function classifyField(f){
 const c=String(f.confidence??''),s=[f.key,f.value,f.note].join(' ');
 if(c==='unknown'||/Unknown \+|未确认字段含义|未解码区|剩余原始区|未支持的版本/.test(s))return 'unknown';
 if(c==='candidate'||/候选|待确认|单位尚未确认|未验证|未证实|candidate/i.test(s))return 'candidate';
 if(c==='simulation'||/模拟|数学表达式/.test(f.key))return 'simulation';
 if(c==='documented'||c==='公开驱动字段'||c==='公开规范位域')return 'documented';
 return 'other'; // legacy fields lack explicit confidence; never count them as verified semantic fields
}
export function summarizeCoverage(report){
 const rows=new Map();
 for(const f of report.fields??[]){const m=/^P v\d+ · ([^·]+?)(?: · |$)/.exec(f.key);if(!m)continue;const name=m[1].trim();if(!rows.has(name))rows.set(name,{name,documented:0,candidate:0,unknown:0,simulation:0,other:0,total:0});const r=rows.get(name);r[classifyField(f)]++;r.total++;}
 return [...rows.values()];
}
export function equationDependencies(model,id,limit=256){
 const seen=new Set(),edges=[],inputs=new Set(),problems=[],active=new Set(),none=model.none??255;
 const enter=(kind,id)=>{const k=kind+id;if(active.has(k)){problems.push('cycle '+k);return false;}if(seen.has(k))return false;if(seen.size>=limit){if(!problems.includes('dependency budget'))problems.push('dependency budget');return false;}seen.add(k);active.add(k);return true;};
 const edge=(from,to,kind)=>edges.push({from,to,kind});
 function variable(n){if(!enter('v',n))return;const r=model.variables[n];if(!r?.type)problems.push('invalid variable '+n);else if(!model.none&&[5,6].includes(r.type)){for(const v of r.children){edge('V'+n,'V'+v,'input');variable(v);}}else inputs.add(n);active.delete('v'+n);}
 function equation(n){if(!enter('e',n))return;const e=model.equations[n];if(!e?.type)problems.push('invalid equation '+n);else{
  if(e.type===3||e.type===4||e.type===1&&(e.coefficients[1]!==0||e.coefficients[2]!==0)){edge('E'+n,'V'+e.variable,'input');variable(e.variable);}
  for(const j of e.children??[]){edge('E'+n,'E'+j,'branch');equation(j);}
  if(e.criterionEquation!=null){edge('E'+n,'E'+e.criterionEquation,'criterion');equation(e.criterionEquation);}
  if(e.next!==none){edge('E'+n,'E'+e.next,'next');equation(e.next);}
  if(![1,2,3,4].includes(e.type))problems.push('unsupported type '+e.type+' at E'+n);
 }active.delete('e'+n);}
 equation(id);return {inputs:[...inputs].sort((a,b)=>a-b),edges,problems:[...new Set(problems)]};
}
export function calculateEquation(model,id,inputs,scale){
 const e=model.equations[id];if(!e?.type)throw Error('invalid equation');
 if(e.type===4){
  if(e.flags||e.next!==(model.none??255)||!model.variables[e.variable]?.type||[5,6].includes(model.variables[e.variable].type))throw Error('unsupported fixed chain or derived input');
  if(!Number.isSafeInteger(scale)||scale<1||scale>1000000000)throw Error('explicit positive integer scale required');
  const raw=inputs[e.variable],v=model.variables[e.variable];if(!Number.isFinite(raw)||!Number.isFinite(v.min)||!Number.isFinite(v.max)||v.min>v.max)throw Error('missing or invalid input '+e.variable);
  const x=Math.min(v.max,Math.max(v.min,raw));const den=1000000,num=Math.round(x*den);
  if(!Number.isSafeInteger(num)||Math.abs(x-num/den)>1e-7)throw Error('input precision unsupported');
  const r=evaluateFixedQuadratic(e.fixedCoefficients,BigInt(num),BigInt(den),scale,e.fixedBounds);return {value:displayOutput(r.value,e.unit),unit:outputUnit(e.unit),candidate:true};
 }
 const r=model.none?evaluateModernVfe(model,id,inputs):evaluateVfe(model,id,inputs);return {value:displayOutput(r.value,r.unit),unit:outputUnit(r.unit),candidate:false};
}
export function sweepEquation(model,id,inputs,variable,lo,hi,scale,count=61){
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo>=hi||!Number.isSafeInteger(count)||count<2||count>201)throw Error('invalid sweep range');
 if(!model.variables[variable]?.type)throw Error('invalid sweep variable');
 const points=[];let unit='',candidate=false;
 for(let i=0;i<count;i++){const x=lo+(hi-lo)*i/(count-1),r=calculateEquation(model,id,{...inputs,[variable]:x},scale);if(!Number.isFinite(r.value))throw Error('nonfinite curve result');points.push({x,y:r.value});unit=r.unit;candidate=r.candidate;}
 return {points,unit,candidate};
}
export function calculateChannel(channels,id,inputs){
 const cache=new Map(),active=new Set();let steps=0;
 function visit(i){if(cache.has(i))return cache.get(i);if(++steps>256||active.has(i))throw Error('channel cycle or budget');const c=channels.find(c=>c.id===i);if(!c)throw Error('invalid channel '+i);active.add(i);try{let v;if(c.kind==='sum'){if(!c.terms.length)throw Error('unverified relation '+i);v=c.terms.reduce((s,t)=>s+visit(t.channel)*t.weight,0);}else if(c.kind==='sensor'){v=inputs[i];if(!Number.isFinite(v))throw Error('missing explicit watts for channel '+i);}else throw Error('unsupported channel '+i);if(!Number.isFinite(v))throw Error('nonfinite channel result');cache.set(i,v);return v;}finally{active.delete(i);}}
 return visit(id);
}
export function buildPowerWorkbench(report,b){
 const coverage=summarizeCoverage(report),out={coverage,vfe:null,rails:[],states:[],channels:[],policies:[],fan:[],memory:[],clockRefs:[],timingChecks:[],clockDomains:[],scope:'none'};
 const a=report.powerAudit,table=s=>a?.status==='integrated'?a.tables.find(t=>t.slot===s&&t.status==='结构已校验'):null;
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength),u16=p=>dv.getUint16(p,true),u32=p=>dv.getUint32(p,true),i32=p=>dv.getInt32(p,true);
 const ok=(p,n)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=b.length;
 const rows=(t,j=0)=>{const x=t?.arrays?.[j];if(!x||!Number.isSafeInteger(x.count)||x.count>4096)return [];const stride=x.stride+x.subcount*x.subsize;if(!ok(x.offset,stride*x.count)||x.offset+stride*x.count>t.offset+t.declaredBytes)return [];return Array.from({length:x.count},(_,id)=>({id,p:x.offset+id*stride,stride,a:x}));};
 const ptr=key=>report.fields.find(f=>f.key===key)?.target;
 const t=table(SLOTS.vfe);if(t){try{out.vfe=readVfeModel(b,{...t,end:t.offset+t.declaredBytes});out.scope='GP104';}catch{}}
 if(!out.vfe){const p=ptr('P v2 · 连续虚拟分档表');if(ok(p,11)){const im=report.images.find(x=>p>=x.base&&p<x.base+x.length),next=report.fields.filter(f=>/^P v\d+ · [^·]+$/.test(f.key)&&f.target>p).map(f=>f.target);const limit=Math.min(im?im.base+im.length:b.length,...next);out.vfe=readModernVfe(b,p,limit);if(out.vfe)out.scope=out.vfe.family;}}
 const rail=table(SLOTS.rail);for(const {id,p,stride} of rows(rail))if(stride>=7){const names=['Reliability','Alternate reliability','Overvoltage','Power','Boot voltage','Minimum voltage','Voltage margin','Scale exponent'];out.rails.push({id,offset:p,boot:u32(p)/1000,refs:names.slice(0,stride-4).map((name,i)=>({name,equation:b[p+4+i]})).filter(r=>out.vfe?.equations[r.equation]?.type)});}
 const lp=table(SLOTS.lp),lpRows=rows(lp);
 const ps=table(SLOTS.state);for(const {id,p,a:x} of rows(ps)){if(ps.version!==80||x.stride!==3||x.subcount!==9||x.subsize!==6||b[p]===255)continue;const profile=b[p+2],pr=lpRows[profile];const config=pr&&pr.stride>=5?[120,128,132,136,140].map((slot,j)=>{const index=b[pr.p+j],r=rows(table(slot))[index];return {slot,index,offset:r?.p??null,mask:r&&r.stride>=4?u32(r.p):null,enabled:r&&[128,132].includes(slot)?!!(u32(r.p)&1):null};}):[];out.states.push({id,offset:p,code:b[p],profile,config,clocks:Array.from({length:9},(_,j)=>{const q=p+3+j*6,x=u32(q+2);return {domain:j,nominal:u16(q)&16383,min:x&16383,max:(x>>>14)&16383};})});}
 const pol=table(SLOTS.policy);for(const {id,p,stride} of rows(pol))if(pol.version===48&&stride>=46&&(b[p]&15)!==0)out.policies.push({id,offset:p,channel:b[p+1],tgp:id===b[pol.offset+10],unit:b[p]&16?'A':'W',min:u32(p+2)/1000,rated:u32(p+6)/1000,max:u32(p+10)/1000});
 const top=table(SLOTS.topology),relations=rows(top,1),channels=rows(top);for(const {id,p,stride} of channels){if(stride<22)continue;const cls=b[p],c={id,offset:p,kind:cls===1?'sensor':cls===2?'sum':'unknown',terms:[]};if(cls===1){c.voltage=u32(p+2)/1000;c.sensor=b[p+14];}if(cls===2){const first=b[p+14],last=b[p+15];if(first<=last&&last<relations.length){const rr=relations.slice(first,last+1);if(rr.every(r=>r.stride>=6&&b[r.p]===1&&b[r.p+1]<channels.length))c.terms=rr.map(r=>({channel:b[r.p+1],weight:i32(r.p+2)/4096}));}}out.channels.push(c);}
 const fan=table(SLOTS.fan);for(const {id,p,stride} of rows(fan))if(stride>=33){const points=Array.from({length:3},(_,j)=>({x:u16(p+21+j*4)/32,duty:b[p+17+j],rpm:u16(p+23+j*4)}));if(points.every(x=>x.duty<=100)&&points.every((x,i)=>!i||x.x>points[i-1].x))out.fan.push({id,offset:p,points});}
 const mt=table(SLOTS.timing),tim=rows(mt);const mem=table(SLOTS.mem);for(const {id,p,a:x} of rows(mem))if(mem.version===17&&x.stride>=4&&x.subsize>=1){const lo=u16(p)&16383,hi=u16(p+2)&16383;if(!lo&&!hi)continue;out.memory.push({id,lo,hi,refs:Array.from({length:x.subcount},(_,j)=>{const index=b[p+x.stride+j*x.subsize];return {group:j,index,offset:tim[index]?.p??null};})});}
 for(const {id,p,stride} of tim)if(stride>=8){const w=u32(p),w1=u32(p+4),rc=w&255,ras=(w>>>17)&127,rp=(w>>>24)&127;out.timingChecks.push({id,offset:p,rc,ras,rp,cl:w1&127,rcConsistent:rc>=ras+rp,referenced:out.memory.some(m=>m.refs.some(r=>r.index===id))});}
 const domains=new Map();for(const f of report.fields){const d=/^C v2 · 时钟域表 · Entry (\d+) · (.+)$/.exec(f.key);if(d){const id=Number(d[1]),entry=domains.get(id)??{id,offset:f.offset};const n=/^#(\d+)$/.exec(f.value);if(d[2]==='时钟域类型'){entry.type=f.value;entry.offset=f.offset;}if(d[2]==='首个时钟编程索引'&&n)entry.first=Number(n[1]);if(d[2]==='末个时钟编程索引'&&n)entry.last=Number(n[1]);if(d[2]==='主时钟域索引'&&n)entry.master=Number(n[1]);if(d[2]==='固定频率')entry.fixed=f.value;domains.set(id,entry);}const m=/^C v2 · 时钟编程表 · Entry (\d+) · 电压轨 (\d+) · VFE 方程索引$/.exec(f.key),n=/^#(\d+)$/.exec(f.value);if(m&&n&&out.vfe?.equations[Number(n[1])]?.type)out.clockRefs.push({program:Number(m[1]),rail:Number(m[2]),equation:Number(n[1]),offset:f.offset,unit:out.vfe.equations[Number(n[1])].unit});}
 out.clockDomains=[...domains.values()].sort((a,b)=>a.id-b.id).map(d=>({...d,programs:out.clockRefs.filter(r=>Number.isInteger(d.first)&&Number.isInteger(d.last)&&r.program>=d.first&&r.program<=d.last)}));
 return out;
}
