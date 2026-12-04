import {readModernVfe} from './modern-vfe-r6.js';
// R5: read-only cross-generation extension. Use validated base report pointers,
// never signature-scan or apply modern semantic fields to unsupported layouts.
const R5_SOURCE='nvidia-bios-reader format-notes.md / nvbios_reader.cpp';
const R5_THERM='Cross-generation ROM corpus; Q8.8 hypothesis (not a consumer definition)';
const R5_VFE='VIX tables.py / structure.py / blackwell.py, reviewed 25-byte equation records';
const R5_CODEBOOK=['L/L/L','L/L/H','L/H/L','L/H/H','H/L/L','H/L/H','H/H/L','H/H/H','L/L/M','L/M/L','L/M/H','L/H/M','M/L/L','M/L/H','M/H/L','M/H/H'];
export function integrateCorpusFields(report,b){
 const legacy=report.images?.find(im=>im.type===0&&im.vendor===0x10de);
 if(!legacy||!report.fields)return report;
 const fields=report.fields,extra=[],remove=new Set(),audit={};
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength),u16=p=>dv.getUint16(p,true),u32=p=>dv.getUint32(p,true);
 const valid=(p,n)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=b.length;
 const ptrs=fields.filter(f=>f.target!=null&&/^[MP] v2 · [^·]+$/.test(f.key));
 const pointer=k=>ptrs.find(f=>f.key===k)?.target;
 const end=p=>{const im=report.images.find(im=>p>=im.base&&p<im.base+im.length&&[0,224].includes(im.type));if(!im)return -1;return Math.min(im.base+im.length,...ptrs.map(f=>f.target).filter(q=>q>p));};
 const fits=(p,n)=>valid(p,n)&&p+n<=end(p);
 const raw=(p,n)=>Array.from(b.subarray(p,p+Math.min(n,32)),v=>v.toString(16).padStart(2,'0').toUpperCase()).join(' ')+(n>32?' …':'');
 const add=(group,key,value,p,n,source=R5_SOURCE,confidence='structure',target=null)=>{if(!valid(p,n)||n<1)return;extra.push({group,key,value:String(value),offset:p,size:n,source,confidence,note:confidence==='candidate'?'跨代样本候选解释，非已验证物理语义':'已核对表结构或引用关系',target,raw:raw(p,n)});};
 const fmt=n=>Number(n.toFixed(6));
 // A 6-byte map or timing header describes base + nested subrecords.
 const geom=(p,version)=>{if(!fits(p,6)||b[p]!==version)return null;const h=b[p+1],r=b[p+2],s=b[p+3],m=b[p+4],c=b[p+5],stride=r+s*m;return h>=6&&r>=4&&(!m||s>0)&&stride>0&&c>0&&fits(p,h+c*stride)?{p,h,r,s,m,c,stride}:null;};
 const mp=pointer('P v2 · 显存频率表'),tp=pointer('P v2 · 显存时序微调表'),sp=pointer('M v2 · 显存 Strap 映射表'),ip=pointer('M v2 · 显存信息表');
 const mf=fields.find(f=>f.key==='M v2 · 显存 Strap 配置数');
 const map=geom(mp,0x11),tim=geom(tp,0x20);
 if(map&&tim&&map.h>=26&&map.r>=20&&map.s>=11&&map.m>0&&mf&&valid(mf.offset,1)&&fits(sp,b[mf.offset])&&fits(ip,4)&&b[ip]===0x10){
  const count=b[mf.offset],ih=b[ip+1],ir=b[ip+2],ic=b[ip+3];
  if(ih>=4&&ir>=4&&ic>0&&fits(ip,ih+ir*ic)){
   const prefix='M v2 · 显存配置关联表 · ',G='显存配置',allZero=Array.from({length:tim.c},(_,i)=>b.subarray(tp+tim.h+i*tim.stride,tp+tim.h+(i+1)*tim.stride).every(x=>!x));
   const groups=Array.from({length:ic},()=>[]),invalidTranslation=[];
   for(let i=0;i<count;i++){const j=b[sp+i];if(j<ic)groups[j].push(i);else if(j!==255)invalidTranslation.push(i);}
   const stats={declaredPhysical:count,descriptors:ic,groups:[],invalidTranslation,usedRanges:0,invalidRanges:[]};
   const ranges=[];for(let i=0;i<map.c;i++){
    const p=mp+map.h+i*map.stride,lo=u16(p)&16383,hi=u16(p+2)&16383;
    if(!lo&&!hi)continue;
    // Do not turn a reversed frequency interval into valid timing coverage.
    const invalidRange=lo>hi; ranges.push({i,p,lo,hi,invalidRange});
    if(invalidRange)stats.invalidRanges.push({index:i,offset:p,lo,hi});else stats.usedRanges++;
   }
   for(let j=0;j<ic;j++){
    const q=ip+ih+j*ir,L=prefix+'Entry '+j+' · ',physical=groups[j];let missing=0,good=0,invalid=0;
    add(G,L+'物理 Strap',physical.length?physical.join(', '):'未映射',q,4);
    for(const i of physical)add(G,L+'Strap '+i+' · RAMCFG 电平候选',R5_CODEBOOK[i]??'未定义',sp+i,1,R5_SOURCE,'candidate',q);
    for(const {i,p,lo,hi,invalidRange} of ranges){
     if(invalidRange){invalid++;add(G,L+'频段 '+i+' · 时序引用',`${lo}–${hi} MHz · 无效频段`,p,4);continue;}
     if(j>=map.m){invalid++;continue;}const z=p+map.r+j*map.s,id=b[z];let state=id===255?'未配置':id>=tim.c||allZero[id]?'无效引用':'有效';if(state==='有效')good++;else if(id===255)missing++;else invalid++;
     add(G,L+'频段 '+i+' · 时序引用',`${lo}–${hi} MHz · ${id===255?'FF':('#'+id)} · ${state}`,z,1,R5_SOURCE,'structure',state==='有效'?tp+tim.h+id*tim.stride:null);
    }
    const state=!ranges.length?'无有效频段':invalid?'存在无效引用':good&&missing?'部分覆盖':good?'完整覆盖':missing?'全部 FF':'不可用';
    add(G,L+'时序覆盖状态',state,q,4);stats.groups.push({index:j,physical,good,missing,invalid,state});
   }
   audit.memory=stats;
  }
 }
 // Typed VFE records for reviewed Ada and Blackwell geometries only.
 const vf=pointer('P v2 · 连续虚拟分档表'),model=readModernVfe(b,vf,end(vf));
 if(model){
   const {h,vr,vc,er,ec,ep,variables,equations,links}=model,G='性能 / 功耗',L='P v2 · 连续虚拟分档表 · ',typeCount={};let active=0;
   for(const f of fields)if(f.key.startsWith(L))remove.add(f);
   add(G,L+'表版本','0x30',vf,1,R5_VFE);add(G,L+'表头长度',h+' B',vf+1,1,R5_VFE);add(G,L+'变量数量',vc,vf+3,1,R5_VFE);add(G,L+'方程槽位数量',ec,vf+5,6,R5_VFE);
   const num=x=>Number.isFinite(x)?Math.abs(x)>=3e38?'无界编码':String(Number(x.toPrecision(9))):'非有限编码';
   for(const v of variables){const p=v.offset,K=L+'Variable '+v.id+' · ';add(G,K+'原始记录',raw(p,vr),p,vr,R5_VFE);if(v.type){add(G,K+'类型编码',v.type,p,1,R5_VFE);add(G,K+'范围编码（float32）',num(v.min)+' ～ '+num(v.max)+'（候选）',p+1,8,R5_VFE,'candidate');}}
   for(const e of equations){const {id,offset:p,type:ty}=e,K=L+'Equation '+id+' · ';typeCount[ty]=(typeCount[ty]||0)+1;
    add(G,K+'原始记录',raw(p,er),p,er,R5_VFE);if(!ty)continue;active++;
    const typeName={1:'二次方程',2:'Min/Max',3:'条件比较',4:'定点二次方程',7:'类型 7（待确认）'}[ty]??'未知类型 '+ty;
    add(G,K+'类型 / 输出编码',typeName+' / '+e.unit,p,24,R5_VFE);add(G,K+'变量索引',e.variable,p+1,1,R5_VFE,'structure',variables[e.variable]?.type?variables[e.variable].offset:null);
    add(G,K+'后继索引',e.next===65535?'未配置':e.next,p+2,23,R5_VFE,'structure',equations[e.next]?.type?equations[e.next].offset:null);
    if([1,2,3].includes(ty))add(G,K+'输出范围（原始单位）',num(e.min)+' ～ '+num(e.max),p+3,8,R5_VFE);
    if(ty===1)add(G,K+'方程系数 C0 / C1 / C2',e.coefficients.map(num).join(' / '),p+11,12,R5_VFE);
    if(ty===4)add(G,K+'定点范围及系数（比例待确认）',e.fixedBounds.join(' ～ ')+'；'+e.fixedCoefficients.join(' / '),p+3,20,R5_VFE);
    if(ty===2||ty===3){const offs=ty===2?[11,12]:[15,16];for(let j=0;j<2;j++){const n=e.children[j];add(G,K+(ty===2?'子方程 ':'条件分支 ')+j,n,p+offs[j],5,R5_VFE,'structure',equations[n]?.type?equations[n].offset:null);}
      if(ty===2)add(G,K+'取值方式',e.maximum?'最大':'最小',p+13,1,R5_VFE);
      else if(e.criterionEquation!==null){const n=e.criterionEquation;add(G,K+'比较方程索引',n,p+11,2,R5_VFE,'structure',equations[n]?.type?equations[n].offset:null);}
      else add(G,K+'比较阈值 / 运算编码',num(e.criterion)+' / '+e.comparison,p+11,7,R5_VFE);
    }
   }
   add(G,L+'非零类型方程数量',active,vf+5,6,R5_VFE);audit.vfe={family:model.family,variables:vc,equationSlots:ec,active,typeCount,invalidNext:links.filter(x=>x.kind==='next'&&!x.valid).length,invalidLinks:links.filter(x=>!x.valid).length,inactiveLinks:links.filter(x=>x.valid&&!x.active).length,links:links.length};
 }
 // Compare calibration words on explicitly matching 5-byte records only.
 const th=pointer('P v2 · 温度校正表');
 if(fits(th,4)&&b[th]===16&&b[th+1]===4&&b[th+2]===5&&fits(th,4+5*b[th+3])){
  const rows=[];for(let i=0;i<b[th+3];i++){const p=th+4+i*5,a=dv.getInt16(p+1,true),z=dv.getInt16(p+3,true);rows.push({i,code:b[p],a,b:z,q8_8Gain:a/256,q8_8Offset:z/256});
   const K='P v2 · 温度校正表 · Entry '+i+' · ';if(!report.powerAudit){add('性能 / 功耗',K+'Q8.8 增益候选',fmt(a/256)+'（候选）',p+1,2,R5_THERM,'candidate');add('性能 / 功耗',K+'Q8.8 偏移候选',fmt(z/256)+'（候选单位未证实）',p+3,2,R5_THERM,'candidate');}}
  audit.thermal=rows;
 }
 // Audit leakage geometry and raw common prefix without naming unknown coefficients.
 const leak=pointer('P v2 · 漏电功耗表');if(fits(leak,5)&&b[leak]===16&&b[leak+1]===5&&[25,29].includes(b[leak+2])&&fits(leak,5+b[leak+2]*b[leak+3])){const r=b[leak+2],c=b[leak+3],rows=[];for(let i=0;i<c;i++){const p=leak+5+i*r;rows.push({i,code:b[p],word1:u16(p+1),word2:u16(p+3),raw:raw(p,r)});}audit.leakage={recordSize:r,count:c,rows};}
 if(fields.length-remove.size+extra.length>20000)return {...report,corpusAudit:{status:'skipped',reason:'field budget exceeded'}};
 const seen=new Set(fields.filter(f=>!remove.has(f)).map(f=>f.group+'\0'+f.key+'\0'+f.offset));const out=fields.filter(f=>!remove.has(f));for(const f of extra){const k=f.group+'\0'+f.key+'\0'+f.offset;if(!seen.has(k)){seen.add(k);out.push(f);}}
 return {...report,fields:out,corpusAudit:audit};
}
