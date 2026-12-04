// Read-only Pascal extensions. Keep reverse-engineered interpretations separate
// from documented fields. No register or firmware writes.
const VP_SRC='Skyworks-Neo/nvoc core/src/vbios/legacy.rs (Pascal VP profiles/ladder)';
const TH_SRC='envytools nvbios/power.c; nvoc legacy.rs; VIX tables.py (thermal_policies)';
const FAN_SRC='Skyworks-Neo/nvoc core/src/vbios/legacy.rs (FanCooler cross-sample research)';
const AUDIT_SRC='GP104 sample byte audit';
export function semanticR3(bytes,audit){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),fields=[],replace=[];
 const get=s=>audit.tables.find(t=>t.slot===s&&t.status==='结构已校验');
 const hex=(n,width=2)=>'0x'+n.toString(16).toUpperCase().padStart(width,'0');
 const rows=(t,fn)=>{const a=t?.arrays?.[0];if(!a)return;const stride=a.stride+a.subcount*a.subsize;for(let i=0;i<a.count;i++)fn(a.offset+i*stride,i,stride);};
 const add=(t,k,value,p,n,source,confidence='structure',target=null)=>{
  if(!Number.isSafeInteger(p)||!Number.isSafeInteger(n)||n<=0||p<t.offset||p+n>t.end||p+n>bytes.length)throw Error('R3 field outside declared record range');
  fields.push({group:'性能 / 功耗',key:'P v2 · '+t.name+' · '+k,value:String(value),offset:p,size:n,source,confidence,note:confidence==='candidate'?'开源逆向及样本核对；候选语义，非运行时实测':confidence==='unknown'?'未确认字段含义；原始记录状态':'已核对表内字节及记录范围',target});
 };
 const cand=(t,k,value,p,n,src,target=null)=>add(t,k,value,p,n,src,'candidate',target);
 const ps=get(0),pa=ps?.arrays?.[0];
 if(ps?.version===0x50&&ps.header===10&&pa?.stride===3&&pa.subcount===9&&pa.subsize===6){
  rows(ps,(p,i)=>{const id=bytes[p];if(id>=7&&id<=15)cand(ps,'Entry '+i+' · 性能档位','P'+(15-id)+'（编码 '+hex(id)+'）',p,1,VP_SRC);});
 }
 const vp=get(0x38),a=vp?.arrays?.[0];
 // Match the actual GP104 shape (41 byte rows), not the unrelated v0x10 spec.
 if(vp?.version===0x20&&vp.header===16&&a?.stride===1&&a.subcount===4&&a.subsize===10&&a.count===15){
  const first=a.offset+1,initial=v.getUint32(first,true)/32768;
  // nvoc's Pascal ladder discriminator, plus a bounded run of nonzero Q15 values.
  let ladder=0;while(ladder<a.count){const p=a.offset+ladder*41,f=v.getUint32(p+1,true)/32768;if(bytes[p]!==15||f<100||f>=2000)break;ladder++;}
  const validIds=Array.from({length:a.count},(_,i)=>bytes[a.offset+i*41]).every(id=>id===255||id>=7&&id<=15);
  if(bytes[first-1]===15&&initial>=100&&initial<2000&&ladder>=2&&ladder<a.count&&validIds&&v.getUint32(a.offset+ladder*41+1,true)===0){
   // Replace the incorrect old 16-bit *4 frequency rows AND P15/P255 labels.
   // Keep all original bytes represented by complete record + explicit raw chunks.
   replace.push({prefix:'P v2 · '+vp.name+' · Entry ',mode:'vp-records'});
   add(vp,'Header · 完整记录长度','41 B',vp.offset+2,4,VP_SRC);
   add(vp,'Header · 阶梯候选记录数量',ladder,vp.offset+3,1,VP_SRC,'candidate');
   rows(vp,(p,i,stride)=>{
    const L='Entry '+i+' · ',id=bytes[p];
    add(vp,L+'完整记录',stride+' B',p,stride,VP_SRC);
    add(vp,L+'原始档位编码',hex(id),p,1,VP_SRC);
    if(id===255){add(vp,L+'记录状态','空槽 (0xFF)',p,1,VP_SRC);return;}
    cand(vp,L+'性能档位','P'+(15-id),p,1,VP_SRC);
    if(i<ladder){cand(vp,L+'阶梯频率 (Q15)',Number((v.getUint32(p+1,true)/32768).toFixed(6))+' MHz',p+1,4,VP_SRC);if(i===0)cand(vp,L+'显存频率编码',(v.getUint16(p+9,true)&0x3fff)+' MHz',p+9,2,VP_SRC);}
    for(let j=0;j<a.subcount;j++)add(vp,L+'Clock '+j+' · 域槽位序号',j,p+a.stride+j*a.subsize,a.subsize,VP_SRC,'candidate');
    // For subsequent profile rows, neither the four 10-byte chunks nor other
    // packed words have verified physical domain meanings. Retain raw integers.
    for(let q=p+1;q+4<=p+stride;q+=4)add(vp,L+'Unknown +'+hex(q-p),hex(v.getUint32(q,true),8),q,4,AUDIT_SRC,'unknown');
   });
  }
 }
 const fan=get(0x58),fa=fan?.arrays?.[0];
 if(fan?.version===0x10&&fa?.stride===26)rows(fan,(p,i)=>{
  const min=v.getUint16(p+14,true),max=v.getUint16(p+16,true);
  // nvoc explicitly correlated these fields to measured fan limits on other Pascal boards.
  if(min<=max&&max>0&&max<=8000&&bytes[p+3]<=100){cand(fan,'Entry '+i+' · 最低转速',min+' RPM',p+14,2,FAN_SRC);cand(fan,'Entry '+i+' · 最高转速',max+' RPM',p+16,2,FAN_SRC);}
 });
 const th=get(0x50),ta=th?.arrays?.[0],channels=get(0x48)?.arrays?.[0];
 if(th?.version===0x10&&th.header===6&&ta?.stride===28){
  // This Pascal header is shorter than VIX's modern headers. Do not read byte 9.
  const index=bytes[th.offset+4];if(index<ta.count)cand(th,'Header · 温度策略引用','#'+index,th.offset+4,1,TH_SRC,ta.offset+index*ta.stride);
  rows(th,(p,i)=>{const L='Entry '+i+' · ',mode=bytes[p],ch=bytes[p+1];add(th,L+'模式编码',mode,p,1,TH_SRC);
   if(mode===1&&channels&&ch<channels.count){cand(th,L+'温度通道索引','#'+ch,p+1,1,TH_SRC,channels.offset+ch*channels.stride);}
   if(mode===1){add(th,L+'控制标志原值',hex(v.getUint16(p+10,true),4),p+10,2,TH_SRC,'unknown');cand(th,L+'温度回差',v.getUint16(p+16,true)/32+' °C',p+16,2,TH_SRC);}
  });
 }
 // Record-content facts for remaining unknown tables. A zero-filled record is
 // NOT evidence of a disabled hardware feature; no invented enable-bit names.
 for(const slot of [0x40,0x4c,0x60,0x64,0x78,0x7c,0x88,0x8c,0x90,0x94]){
  const t=get(slot),a=t?.arrays?.[0];if(!a||!a.count)continue;
  let zero=0;rows(t,(p,i,stride)=>{if(bytes.subarray(p,p+stride).every(x=>x===0))zero++;});
  add(t,'Header · 全零记录数量',zero,t.offset+3,1,AUDIT_SRC);add(t,'Header · 非全零记录数量',a.count-zero,t.offset+3,1,AUDIT_SRC);
 }
 return {fields,replace};
}
