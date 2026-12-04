/** Local BIT P acceptance audit. Read-only, independent of application rendering.
 * Scope: known GP104 P v2 layouts; unknown versions fail closed.
 * All offsets refer to physical file bytes. No user ROM is embedded in this file.
 */
const names = ['性能状态表','显存频率表','显存时序微调表','功耗控制表','温度控制表','温度传感器表','散热器表','性能初始化脚本','连续虚拟分档表','Ventura 表','功率传感器表','功耗策略表','P-State 时钟范围表','电压频率表','虚拟 P-State 表','功耗拓扑表','漏电功耗表','性能测试规范表','温度通道表','温度校正表','温度策略表','P-State 显存频率表','风扇散热器表','风扇策略表','电流变化率 DI/DT 表','风扇测试表','电压轨表','电压设备表','电压策略表','低功耗总表','PCIe 低功耗表','PCIe 平台低功耗表','图形引擎低功耗表','显存系统低功耗表','显示引擎低功耗表','GC6 低功耗表','PSI 低功耗表','温度监测表','超频表','NVLink 低功耗表'];
const hex=(v)=>'0x'+v.toString(16).toUpperCase();
const fixed=new Map([[0x14,0x10],[0x40,0x10],[0x48,0x10],[0x4c,0x10],[0x50,0x10],[0x54,0x10],[0x58,0x10],[0x5c,0x10],[0x60,0x20],[0x64,0x10],[0x68,0x10],[0x6c,0x10],[0x70,0x10],[0x74,0x10],[0x78,0x10],[0x7c,0x10],[0x80,0x10],[0x84,0x10],[0x88,0x10],[0x8c,0x10],[0x90,0x20],[0x94,0x10],[0x98,0x10],[0x28,0x20]]);
const semantic = new Map([[0x00,'候选频率位域'],[0x04,'部分语义'],[0x08,'控制字/部分位域'],[0x14,'部分语义'],[0x20,'浮点语义/定点未解'],[0x28,'部分语义'],[0x2c,'限制值/关联私有'],[0x38,'部分语义'],[0x3c,'部分语义'],[0x48,'部分语义'],[0x50,'部分语义'],[0x58,'部分语义'],[0x5c,'部分语义'],[0x68,'部分语义'],[0x6c,'部分语义'],[0x70,'部分语义'],[0x74,'关联索引'],[0x80,'部分语义'],[0x84,'部分语义']]);
function reader(b){ const v=new DataView(b.buffer,b.byteOffset,b.byteLength); const ok=(p,n=1)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=b.length; const req=(p,n)=>{if(!ok(p,n))throw Error(`out of bounds ${p}+${n}`);}; const u8=p=>{req(p,1);return b[p];};const u16=p=>{req(p,2);return v.getUint16(p,true);};const u32=p=>{req(p,4);return v.getUint32(p,true);};const f32=p=>{req(p,4);return v.getFloat32(p,true);};const sig=(p,s)=>ok(p,s.length)&&s.every((x,i)=>b[p+i]===x);return {ok,u8,u16,u32,f32,sig}; }
export function auditPower(b){
 const {ok,u8,u16,u32,f32,sig}=reader(b),images=[];
 let p=sig(0,[78,86,71,73])?u32(20):0;
 for(let i=0;i<64;i++){
  if(!ok(p,26)||!sig(p,[85,170])&&!sig(p,[86,78]))throw Error('invalid image header '+hex(p));
  const pc=p+u16(p+24); if(!ok(pc,24)||!sig(pc,[80,67,73,82])&&!sig(pc,[78,80,68,83]))throw Error('invalid PCIR/NPDS');
  const hdr=u16(pc+10),type=u8(pc+20),baseLen=u16(pc+16)*512;let len=baseLen,last=!!(u8(pc+21)&128);const ext=p+Math.ceil((pc-p+hdr)/16)*16;
  if(hdr<24||baseLen===0||!ok(p,baseLen)||pc+hdr>p+baseLen)throw Error('invalid PCIR length');
  if(type!==112&&sig(ext,[78,80,68,69])&&ext+11<=p+baseLen){const size=u16(ext+6),n=u16(ext+8)*512;if(size<11||n===0||!ok(p,n)||ext+size>p+Math.min(baseLen,n))throw Error('invalid NPDE');len=n;last=!!(u8(ext+10)&128);}
  images.push({base:p,len,type,last});p+=len;if(last)break;
 }
 if(!images.at(-1)?.last)throw Error('unterminated image chain');
 const legacy=images.find(x=>x.type===0),extension=images.find(x=>x.type===224);if(!legacy)throw Error('missing legacy');
 const legacyEnd=legacy.base+legacy.len,extEnd=extension?images.filter(x=>x.type===224).reduce((a,x)=>Math.max(a,x.base+x.len),extension.base):0;
 function resolve(a,n=1){const isExt=a>=legacy.len;if(isExt&&!extension)return -1;const q=isExt?extension.base+a-legacy.len:legacy.base+a;return ok(q,n)&&q+n<=(isExt?extEnd:legacyEnd)?q:-1;}
 let bit=-1;for(let i=legacy.base;i+12<=legacyEnd;i++){if(sig(i,[255,184,66,73,84,0])){const h=u8(i+8),r=u8(i+9),c=u8(i+10);if(h>=12&&r>=6&&u16(i+6)===0x100&&i+h+c*r<=legacyEnd&&b.subarray(i,i+h).reduce((s,x)=>(s+x)&255,0)===0){bit=i;break;}}}
 if(bit<0)throw Error('BIT header not found');let directory=-1,size=0;
 for(let i=0;i<u8(bit+10);i++){const q=bit+u8(bit+8)+i*u8(bit+9);if(u8(q)===80&&u8(q+1)===2){size=u16(q+2);directory=resolve(u16(q+4),size);break;}}
 if(directory<0||!size||size%4||size>names.length*4)throw Error('unknown P directory layout');
 const tables=[];for(let slot=0;slot<size;slot+=4){const addr=u32(directory+slot);tables.push({slot,name:names[slot/4],address:addr,offset:addr?resolve(addr):null});}
 const starts=[...new Set(tables.filter(x=>x.offset!==null&&x.offset>=0).map(x=>x.offset))].sort((a,b)=>a-b);
 const bySlot=new Map(tables.map(x=>[x.slot,x])); const issues=[];
 for(const x of tables){if(!x.address){x.status='空指针';continue;}const t=x.offset;if(t<0){x.status='越界';issues.push(x.name+' pointer');continue;}
  const segmentEnd=t<legacyEnd?legacyEnd:extEnd; const next=starts.find(q=>q>t&&q<=segmentEnd); const end=next??segmentEnd;
  const fits=(p,n)=>ok(p,n)&&p>=t&&p+n<=end; x.upperBound=end;x.version=u8(t);x.semantic=semantic.get(x.slot)??'未确认语义';x.arrays=[];
  try{if(!fits(t,2))throw Error('short header'); const h=u8(t+1),v=x.version; if(h<2||!fits(t,h))throw Error('invalid header length');x.header=h;let q=t+h;
   const take=(name,count,stride,subcount=0,subsize=0)=>{if(count<0||stride<0||count&&stride+subcount*subsize===0||subcount&&subsize===0)throw Error('invalid record geometry');const len=count*(stride+subcount*subsize);if(!fits(q,len))throw Error('array overrun');x.arrays.push({name,count,stride,subcount,subsize,offset:q,length:len});q+=len;};
   if(x.slot===0x44&&v===0x10){/* Header-only, according to envytools. */}
   else if(x.slot===0&&v===0x50&&h>=10){take('P-State',u8(t+3),u8(t+2),u8(t+5),u8(t+4));}
   else if((x.slot===4&&v===0x11||x.slot===8&&v===0x20)&&h>=6){take('Memory records',u8(t+5),u8(t+2),u8(t+4),u8(t+3));}
   else if(x.slot===0x98){if(v!==0x10||h!==6||u8(t+2)!==5||u8(t+3)!==2||u8(t+4)!==5||u8(t+5)!==2)throw Error('unreviewed dual-array layout');take('Factory offset array',u8(t+3),u8(t+2));take('Factory clock array',u8(t+5),u8(t+4));}
   else if(x.slot===0x38&&v===0x20&&h>=16){take('vP-State',u8(t+3),u8(t+2),u8(t+4),u8(t+5));}
   else if(x.slot===0x20&&v===0x30&&h>=7){take('VFE variables',u8(t+3),u8(t+2));take('VFE equations',u8(t+5),u8(t+4));}
   else if(x.slot===0x2c&&v===0x30&&h>=36){take('Policies',u8(t+3),u8(t+2));take('Relations',u8(t+9),u8(t+8));take('Violations',u8(t+35),u8(t+34));}
   else if(x.slot===0x3c&&v===0x20&&h>=6){take('Channels',u8(t+3),u8(t+2));take('Relations',u8(t+5),u8(t+4));}
   else if(fixed.get(x.slot)===v&&h>=4){take('Records',u8(t+3),u8(t+2));}
   else throw Error('unknown layout');
   x.declaredBytes=q-t;x.end=q;x.status='结构已校验';
   // Neighboring pointers provide a bound, not proof that every intervening byte belongs to this table.
   if(x.slot===0x54){x.unclassifiedTail=next==null?null:next-q;if(x.unclassifiedTail>0)x.status='尾部归属待确认';}
  }catch(e){x.status='结构待核查';issues.push(x.name+': '+e.message);}
 }
 const links=[];
 function link(from,record,field,targetSlot,index,array=0,sourceOffset=null){const target=bySlot.get(targetSlot),a=target?.arrays?.[array],n=a?.count??0;const state=index===255?'未配置':index<n?'有效':'越界';const targetOffset=state==='有效'?a.offset+index*(a.stride+a.subcount*a.subsize):null;links.push({from,record,field,to:target?.name,index,state,sourceOffset,targetOffset});}
 const mem=bySlot.get(4),timing=bySlot.get(8);
 if(mem?.arrays?.[0]&&timing?.arrays?.[0]){const a=mem.arrays[0];for(let i=0;i<a.count;i++)for(let j=0;j<a.subcount;j++){const q=a.offset+i*(a.stride+a.subcount*a.subsize)+a.stride+j*a.subsize;link(mem.name,i,'Strap '+j+' timing',8,u8(q),0,q);}}
 const rail=bySlot.get(0x68),vfe=bySlot.get(0x20);if(rail?.arrays?.[0]&&vfe?.arrays?.[1]){const a=rail.arrays[0];for(let i=0;i<a.count;i++){const q=a.offset+i*a.stride;['可靠性限制','备用可靠性限制','过压限制','功耗方程','启动电压方程','Vmin','电压裕量','功耗电压指数'].forEach((name,j)=>{if(4+j<a.stride)link(rail.name,i,name,0x20,u8(q+4+j),1,q+4+j);});}}
 const lp=bySlot.get(0x74);if(lp?.arrays?.[0]){const a=lp.arrays[0];for(let i=0;i<a.count;i++)for(const [j,s] of [0x78,0x80,0x84,0x88,0x8c].entries()){if(j<a.stride)link(lp.name,i,'策略 '+j,s,u8(a.offset+i*a.stride+j),0,a.offset+i*a.stride+j);}}
 const fan=bySlot.get(0x58),fanRecords=[];if(fan?.arrays?.[0]?.stride>=24){const a=fan.arrays[0];for(let i=0;i<a.count;i++){const q=a.offset+i*a.stride;fanRecords.push({record:i,type:u8(q),minDuty:u8(q+2),maxDuty:u8(q+3),pwmDivisor:u32(q+11)&0xffffff,unboostDelayMs:u16(q+20),boostedDuty:u8(q+23),unknown0e:u16(q+14),unknown10:u16(q+16)});}}
 const policy=bySlot.get(0x50),thermalRecords=[];if(policy?.arrays?.[0]?.stride>=22){const a=policy.arrays[0];for(let i=0;i<a.count;i++){const q=a.offset+i*a.stride;if(u8(q)!==1)continue;const s16=v=>(v<<16)>>16;thermalRecords.push({record:i,mode:1,t0:u16(q+2)/32,t1:u16(q+4)/32,t2:u16(q+6)/32,intervalMs:u16(q+8),downOffsetC:s16(u16(q+18))/32,upOffsetC:s16(u16(q+20))/32});}}
 return {images,bit,directory,size,tables,links,fanRecords,thermalRecords,issues};
}
