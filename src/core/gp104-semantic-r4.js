// R4 semantic extensions: strict table geometry, read-only, confidence explicit.
import {readVfeModel,evaluateVfe,evaluateFixedQuadratic} from './gp104-equation-engine.js';
export function semanticR4(b,audit){
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),fields=[],replace=[],links=[];
 const src='NVIDIA nvgpu bios.h / lpwr.c / vfe_equ.c',rawSrc='GP104 sample structural analysis',candidateSrc='GP104 sample hypothesis; not vendor-confirmed';
 const table=s=>audit.tables.find(t=>t.slot===s&&t.status==='结构已校验');
 const shape=(t,h,r,c=null)=>t?.version===0x10&&t.header===h&&t.arrays.length===1&&t.arrays[0].stride===r&&(c===null||t.arrays[0].count===c);
 const hex=x=>'0x'+(x>>>0).toString(16).toUpperCase().padStart(8,'0');
 const add=(t,k,val,p,n,confidence='structure',source=rawSrc,target=null)=>{if(!Number.isSafeInteger(p)||n<=0||p<t.offset||p+n>t.end||p+n>b.length)throw Error('R4 invalid field range');fields.push({group:'性能 / 功耗',key:'P v2 · '+t.name+' · '+k,value:String(val),offset:p,size:n,confidence,note:confidence==='candidate'?'候选数学解释，未验证实际固件语义':confidence==='unknown'?'未确认字段含义；原始编码':confidence==='simulation'?'离线数学模型；输入为假设值，不是运行时结果':'已核对结构或公开驱动消费者',source,target});};
 const rows=(t,fn)=>{const a=t.arrays[0];for(let i=0;i<a.count;i++)fn(a.offset+i*(a.stride+a.subcount*a.subsize),i);};
 const fmt=x=>String(Number(x.toFixed(6)));
 const vf=table(0x20);
 if(vf?.version===0x30&&vf.arrays[0]?.stride===25&&vf.arrays[1]?.stride===24){
  const model=readVfeModel(b,vf);
  for(const e of model.equations){if(!e.type)continue;const L='Equation '+e.id+' · ';
   if(e.type===1&&e.next===255&&e.flags===0&&e.coefficients.every(Number.isFinite)){
    const [c0,c1,c2]=e.coefficients;add(vf,L+'数学表达式',`${c0} + (${c1})x + (${c2})x²`,e.offset+11,12,'simulation',src);
    const x=model.variables[e.variable];if(x?.type===3&&x.min<=25&&x.max>=85){for(const temp of [25,60,85]){const r=evaluateVfe(model,e.id,{[e.variable]:temp});const value=e.unit===2||e.unit===4?fmt(r.value/1000)+' mV':e.unit===1?fmt(r.value)+' MHz':e.unit===9?fmt(r.value/1000)+' W':fmt(r.value)+'（原输出单位）';add(vf,L+'模拟 '+temp+' °C',value+'（模拟）',e.offset,24,'simulation',src);}}
   }
   if(e.type===4){const [lo,hi]=e.fixedBounds,c=e.fixedCoefficients;add(vf,L+'定点下限原始整数',lo,e.offset+3,4,'unknown');add(vf,L+'定点上限原始整数',hi,e.offset+7,4,'unknown');for(let j=0;j<3;j++)add(vf,L+'定点系数 C'+j,c[j],e.offset+11+j*4,4,'unknown');
    // Model hypotheses only. Coefficient and bound scales assumed equal; never infer a unique divisor.
    const x=model.variables[e.variable];if(e.unit===2&&e.flags===0&&e.next===255&&x?.type===4&&lo<=hi&&lo>0&&Number.isFinite(x.min)&&Number.isFinite(x.max)&&x.min<=x.max&&Math.abs(x.min)<1e6&&Math.abs(x.max)<1e6){
     add(vf,L+'候选模型',`clamp(${c[0]} + (${c[1]})x + (${c[2]})x², ${lo}, ${hi}) / S`,e.offset+3,20,'candidate',candidateSrc);
     for(const scale of [10,16,32]){let values=[];for(const x0 of [x.min,(x.min+x.max)/2,x.max]){let d=1;while(d<16777216&&!Number.isInteger(x0*d))d*=2;if(!Number.isSafeInteger(x0*d))break;values.push(fmt(evaluateFixedQuadratic(c,BigInt(x0*d),BigInt(d),scale,[lo,hi]).value/1000));}if(values.length===3)add(vf,L+'比例 S='+scale+' 模拟（低/中/高输入）',values.join(' / ')+' mV',e.offset+3,20,'candidate',candidateSrc);}
    }
   }
  }
 }
 // Leakage records: two matching-shaped rows and one different row in this corpus.
 // A signed integer interpretation is a byte-level view, NOT a confirmed coefficient.
 const leak=table(0x40);if(shape(leak,5,25,11)){
  let placeholders=0;rows(leak,(p,i)=>{const L='Entry '+i+' · ',empty=b.subarray(p,p+21).every(x=>x===0)&&b[p+21]===255&&b[p+22]===255&&b[p+23]===0&&b[p+24]===0;if(empty){placeholders++;add(leak,L+'记录模式','21 字节零 + FFFF + 0000（占位候选）',p,25,'candidate');return;}
   add(leak,L+'记录首字节编码',b[p],p,1,'unknown');for(const o of [1,3])add(leak,L+'U16 @+'+o,v.getUint16(p+o,true),p+o,2,'unknown');for(const o of [5,9,13,17,21]){add(leak,L+'I32 @+'+o,v.getInt32(p+o,true),p+o,4,'unknown');}if(i<2&&v.getUint16(p+1,true)===4096&&v.getUint16(p+3,true)===4096)add(leak,L+'Q12 候选比例字','1 / 1（仅 4096÷4096）',p+1,4,'candidate',candidateSrc);
  });add(leak,'Header · 重复占位模式记录数量',placeholders,leak.offset+3,1);
 }
 const th=table(0x4c);if(shape(th,4,5,2))rows(th,(p,i)=>{const L='Entry '+i+' · ',gain=v.getInt16(p+1,true),offset=v.getInt16(p+3,true);add(th,L+'首字节编码',b[p],p,1,'unknown');add(th,L+'原始有符号字 A',gain,p+1,2,'unknown');add(th,L+'原始有符号字 B',offset,p+3,2,'unknown');if(gain===256&&offset===0)add(th,L+'候选 Q8.8 仿射模型','T′ = 1 × T + 0',p+1,4,'candidate',candidateSrc);});
 // Known nvgpu consumer: MS idle time is stored in units of ten microseconds.
 const ms=table(0x84),gr=table(0x80),lp=table(0x74);
 if(shape(ms,7,8)){replace.push({key:'P v2 · '+ms.name+' · Header · Idle threshold',offset:ms.offset+5});add(ms,'Header · 空闲阈值',v.getUint16(ms.offset+5,true)*10+' µs',ms.offset+5,2,'documented',src);}
 // GR's header is not converted by this public consumer; keep code, not a claimed unit.
 if(shape(gr,8,4)){replace.push({key:'P v2 · '+gr.name+' · Header · Idle threshold',offset:gr.offset+5});add(gr,'Header · 空闲阈值编码',v.getUint16(gr.offset+5,true),gr.offset+5,2,'unknown',src);}
 for(const [t,h,r,features] of [[gr,8,4,[[4,'RPPG']]],[ms,7,8,[[2,'SWASR'],[3,'Clock Gating'],[5,'RPPG']]]])if(shape(t,h,r))rows(t,(p,i)=>{const L='Entry '+i+' · ',mask=v.getUint32(p,true),gate=!!(mask&1);add(t,L+'主功能固件标志',gate?'启用':'禁用',p,4,'documented',src);for(const [bit,name] of features)add(t,L+name+' 有效配置',!gate?'主功能未启用':mask&(1<<bit)?'启用':'禁用',p,4,'documented',src);});
 // Cross-table LPWR profile linkage is documented. P-State 0x50 byte 2 is only a candidate
 // based on 0x60 prefix and matching Pascal profiles. Do not equate flags to hardware runtime.
 const ps=table(0),pa=ps?.arrays[0];if(shape(lp,6,5)&&ps?.version===0x50&&pa?.stride===3&&pa.subsize===6&&pa.subcount===9){rows(ps,(p,i)=>{if(b[p]===255||b[p]<7||b[p]>15||b[p+2]>=lp.arrays[0].count)return;const idx=b[p+2],q=lp.arrays[0].offset+idx*5;add(ps,'Entry '+i+' · 低功耗配置索引','#'+idx,p+2,1,'candidate',candidateSrc,q);links.push({from:ps.name,record:i,field:'低功耗配置索引（候选）',to:lp.name,index:idx,state:'有效',sourceOffset:p+2,targetOffset:q});});}
 // Private masks: isolate bits that actually vary between declared profile records.
 // Do not name PCIe ASPM/DI/GC6 switches solely from their bit positions.
 for(const [slot,h,r] of [[0x78,5,12],[0x7c,4,12],[0x88,14,4],[0x8c,5,4]]){const t=table(slot);if(!shape(t,h,r,5))continue;const a=t.arrays[0];for(let o=0;o<r;o+=4){let common=0xffffffff,any=0;rows(t,p=>{const x=v.getUint32(p+o,true);common=(common&x)>>>0;any=(any|x)>>>0;});add(t,'Header · +'+o+' 记录变化掩码',hex(any^common),a.offset+o,4,'structure');rows(t,(p,i)=>{const x=v.getUint32(p+o,true);add(t,'Entry '+i+' · 控制字 +'+o,hex(x),p+o,4,'unknown');});}}
 const psi=table(0x90);if(psi?.version===0x20&&psi.header===15&&psi.arrays[0]?.count===0){for(const o of [6,8,11,13])add(psi,'Header · U16 @+'+o,v.getUint16(psi.offset+o,true),psi.offset+o,2,'unknown');add(psi,'Header · 编码 +10',b[psi.offset+10],psi.offset+10,1,'unknown');}
 return {fields,replace,links};
}
