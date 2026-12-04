/** Read-only supplemental GP104 decoder. Based on documented bit positions,
 * not copied driver code. Candidate fields stay explicitly marked.
 * No hardware access, no ROM mutation. 
 */
const CONFIG=[
 [['RC',0,8],['RFC',8,9],['RAS',17,7],['RP',24,7]],
 [['CL',0,7],['WL',7,7],['RD_RCD',14,6],['WR_RCD',20,6]],
 [['RPRE',0,4],['WPRE',4,4],['CDLR',8,7],['WR',16,7],['W2R_BUS',24,4],['R2W_BUS',28,4]],
 [['PDEX',0,5],['PDEN2PDEX',5,4],['FAW',9,8],['AOND',17,7],['CCDL',24,4],['CCDS',28,4]],
 [['REFRESH_LO',0,3],['REFRESH',3,12],['RRD',15,6],['DELAY0',21,6]],
 [['ADR_MIN',0,3],['WRCRC',4,7],['OFFSET0',12,6],['DELAY0_MSB',18,2],['OFFSET1',20,4],['OFFSET2',24,4],['DELAY0_HI',28,4]]
];
const MEM='NVIDIA Memory Tweak Table Specifications / Nouveau timing.c';
const OC='VIX tables.py factory_clocks (Turing layout), GP104 header cross-check';
const NV='NVIDIA nvgpu bios.h / vfe_equ.c / vfe_var.c / pwrpolicy.c';
export function deepFields(bytes,audit){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),fields=[],links=[];
 const table=s=>audit.tables.find(t=>t.slot===s&&t.status==='结构已校验');
 const add=(t,k,value,p,n,confidence,source,target=null)=>{
  if(!Number.isSafeInteger(p)||!Number.isSafeInteger(n)||p<t.offset||p+n>t.end||p+n>bytes.length)throw Error('field outside declared table');
  fields.push({group:'性能 / 功耗',key:'P v2 · '+t.name+' · '+k,value:String(value),offset:p,size:n,note:confidence,confidence,source,target});
 };
 const bit=(n,l,w)=>(n>>>l)&(2**w-1);
 const rows=(t,a,fn)=>{if(!t||!a)return;for(let i=0;i<a.count;i++)fn(a.offset+i*(a.stride+a.subcount*a.subsize),i);};
 const mt=table(8),ma=mt?.arrays[0];
 if(mt?.version===32&&[64,68,76].includes(ma?.stride)){
  // Use only the six common words. Do not apply later offsets or extensions blindly.
  const referenced=new Set(audit.links.filter(l=>l.to===mt.name&&l.state==='有效').map(l=>l.index));
  const confidence=ma.stride===76?'公开规范位域':'GP104 共同前缀候选位域；非实测周期';
  rows(mt,ma,(q,i)=>{
   const L='Entry '+i+' · ';
   add(mt,L+'Strap 引用状态',referenced.has(i)?'已被频段引用':'未被当前频段引用',q,1,'跨表引用统计',MEM);
   for(let j=0;j<CONFIG.length;j++){
    const p=q+4*j,n=v.getUint32(p,true);
    for(const [k,l,w] of CONFIG[j])add(mt,L+k,bit(n,l,w),p,4,confidence,MEM);
   }
  });
 }
 const oc=table(0x98);
 if(oc?.version===16&&oc.arrays.length===2&&oc.arrays.every(a=>a.count===2&&a.stride===5)){
  oc.arrays.forEach((a,j)=>rows(oc,a,(p,i)=>{
   const L='Entry '+(j*2+i)+' · ',flag=bytes[p],value=j===0?v.getInt32(p+1,true):v.getUint32(p+1,true);
   add(oc,L+'标志编码',flag,p,1,'双数组布局已核对；标志意义待验证',OC);
   // Same layout as Turing; clock role and unit remain candidate on Pascal.
   add(oc,L+'频率候选值',value/1000+' MHz',p+1,4,'跨架构候选：kHz 编码；时钟域及单位尚未独立验证',OC);
  }));
 }
 // Index validation is independent of value evaluation. Only link types described by nvgpu.
 const connect=(t,p,k,dst,ai=0)=>{
  const a=dst?.arrays[ai],ix=bytes[p],state=ix===255?'未配置':a&&ix<a.count?'有效':'越界';
  const target=state==='有效'?a.offset+ix*(a.stride+a.subcount*a.subsize):null;
  links.push({from:t.name,field:k,index:ix,to:dst?.name,state,sourceOffset:p,targetOffset:target});
  add(t,k,state==='有效'?'#'+ix:state==='未配置'?'未配置':'#'+ix+'（越界）',p,1,'已知类型索引检查',NV,target);
 };
 const vf=table(0x20),vars=vf?.arrays[0],eqs=vf?.arrays[1];
 if(vf?.version===48&&vars?.stride>=25&&eqs?.stride>=24){
  rows(vf,vars,(p,i)=>{let k='Variable '+i+' · ';if([5,6].includes(bytes[p])){connect(vf,p+9,k+'输入变量 0',vf);connect(vf,p+10,k+'输入变量 1',vf);}
   if(bytes[p]===3)connect(vf,p+9,k+'温度通道',table(0x48));});
  rows(vf,eqs,(p,i)=>{const type=bytes[p],k='Equation '+i+' · ';
   if(![1,2,3,4,5,6].includes(type))return;
   connect(vf,p+1,k+'输入变量',vf);connect(vf,p+2,k+'后继方程',vf,1);
   if(type===2){connect(vf,p+11,k+'输入方程 0',vf,1);connect(vf,p+12,k+'输入方程 1',vf,1);}
   if(type===3){connect(vf,p+15,k+'条件成立方程',vf,1);connect(vf,p+16,k+'条件不成立方程',vf,1);}
   if(type===6)connect(vf,p+11,k+'缩放方程',vf,1);
  });
 }
 const th=table(0x48),tha=th?.arrays[0];
 if(th?.version===16&&tha?.stride>=5){
  rows(th,tha,(p,i)=>{if(bytes[p]===1)connect(th,p+1,'Entry '+i+' · 温度设备',table(0x14));});
 }
 const po=table(0x2c),pa=po?.arrays[0];
 if(po?.version===48&&pa?.stride>=46&&po.header>=36){
  for(const [p,k] of [[10,'TGP'],[11,'RTP'],[12,'MXM'],[13,'D-notifier'],[31,'Power target'],[32,'Power target floor'],[33,'SMBus']])connect(po,po.offset+p,'Header · '+k+' 策略',po);
  // The header TGP reference is unambiguous; generic inactive/class-zero rows are not interpreted here.
  rows(po,pa,(p,i)=>{if((bytes[p]&15)!==0)connect(po,p+1,'Entry '+i+' · 功率通道',table(0x3c));});
 }
 // NVIDIA pwrmonitor.c consumes class-1 voltage and current correction directly.
 // Class-2 relationships and Q20.12 weights are candidate cross-generation semantics.
 const tp=table(0x3c),ca=tp?.arrays[0],ra=tp?.arrays[1];
 if(tp?.version===32&&ca?.stride>=22&&ra?.stride>=6){
  const src='NVIDIA nvgpu pwrmonitor.c',cross='VIX tables.py relationships / GP104 sample cross-check';
  rows(tp,ca,(p,i)=>{
   const cls=bytes[p],L='Entry '+i+' · ';
   if(cls===1){
    add(tp,L+'固定电压',v.getUint32(p+2,true)/1000+' mV',p+2,4,'公开驱动字段',src);
    add(tp,L+'电流校正偏移',v.getInt32(p+10,true)+' mA',p+10,4,'公开驱动字段',src);
    add(tp,L+'电流校正斜率编码',v.getUint32(p+6,true),p+6,4,'公开驱动字段；比例单位未确认',src);
    connect(tp,p+14,L+'功率传感器',table(0x28));
   }
   if(cls===2){
    const first=bytes[p+14],last=bytes[p+15];if(first>last||last>=ra.count)return;
    const terms=[];for(let j=first;j<=last;j++){
     const q=ra.offset+j*ra.stride;if(bytes[q]!==1||bytes[q+1]>=ca.count)return;
     const w=v.getInt32(q+2,true)/4096;terms.push(w+' × 通道 '+bytes[q+1]);
    }
    add(tp,L+'通道关系候选',terms.join(' + '),p+14,2,'候选 Q20.12 权重；不代表运行时测量',cross,ra.offset+first*ra.stride);
   }
  });
  rows(tp,ra,(p,i)=>{if(bytes[p]!==1)return;const L='Relation '+i+' · ';
   connect(tp,p+1,L+'输入通道',tp);add(tp,L+'权重候选',v.getInt32(p+2,true)/4096,p+2,4,'候选 Q20.12 编码',cross);
  });
 }
 return {fields,links};
}
