/** Pending integration into power-tables.js. Additional read-only fields.
 * Exact offsets: Nouveau fan.c, envytools power.c, Nouveau timing.c.
 * Does not execute firmware or label unknown bits as physical settings.
 */
export function additionalPowerFields(bytes,audit){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),fields=[];
 const table=slot=>audit.tables.find(t=>t.slot===slot&&t.status==='结构已校验');
 function add(t,key,value,offset,size,note='',target=null,source=''){if(!Number.isSafeInteger(offset)||offset<0||offset+size>bytes.length)throw Error('field outside ROM');fields.push({group:'性能 / 功耗',key:'P v2 · '+t.name+' · '+key,value:String(value),offset,size,note,target,source});}
 const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true);
 // The fan divisor is an encoding. Do not label it Hz without a verified clock source.
 const fan=table(0x58),a=fan?.arrays?.[0];if(a&&a.stride>=24)for(let i=0;i<a.count;i++){
  const q=a.offset+i*a.stride,L='Entry '+i+' · ',source='envytools nvbios/power.c / Nouveau bios/fan.c';
  add(fan,L+'最低占空比',bytes[q+2]+'%',q+2,1,'',null,source);
  add(fan,L+'最高占空比',bytes[q+3]+'%',q+3,1,'',null,source);
  add(fan,L+'PWM 分频编码',u32(q+11)&0xffffff,q+11,3,'单位尚未确认',null,source);
  add(fan,L+'退出加速延迟',u16(q+20)+' ms',q+20,2,'',null,source);
  add(fan,L+'加速占空比',bytes[q+23]+'%',q+23,1,'',null,source);
  for(const o of [14,16])add(fan,L+'Unknown +0x'+o.toString(16).toUpperCase(),u16(q+o),q+o,2,'未确认字段含义；原始整数',null,source);
 }
 // Exact link locations allow the future UI to jump to the referenced record.
 for(const link of audit.links){if(link.state!=='有效')continue;const t=audit.tables.find(t=>t.name===link.from);if(t.slot===0x68)continue; // base rail schema owns equation links
 add(t,'Entry '+link.record+' · '+link.field+' · 关联记录',link.to+' #'+link.index,link.sourceOffset,1,'已验证索引在记录范围内',link.targetOffset,'NVIDIA nvgpu bios.h / Nouveau rammap.c');}
 // timing.c exposes the final flag bit of the 0x31 word; old decoder omitted it.
 const timing=table(8),ta=timing?.arrays?.[0];if(ta&&timing.version===0x20&&ta.stride>=51)for(let i=0;i<ta.count;i++){
  const q=ta.offset+i*(ta.stride+ta.subcount*ta.subsize)+49;
  add(timing,'Entry '+i+' · 位域 +0x31 bit 15',(u16(q)>>>15)&1,q,2,'Nouveau 原始位域；物理意义未确认',null,'Nouveau bios/timing.c');
 }
 return fields;
}
