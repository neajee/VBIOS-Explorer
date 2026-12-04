// Per-parse typed references. Never use translated display keys as identities.
export function createRecordRegistry(inside){
 const tables=new Map(),pending=[],icc=[];
 return {
  icc,
  register(kind,offsets){if(tables.has(kind)){tables.set(kind,null);return;}tables.set(kind,offsets.slice());},
  link(field,kind,index){if(field&&typeof field==='object')pending.push({field,kind,index});},
  resolve(){for(const {field,kind,index} of pending){
   const t=tables.get(kind),target=Number.isInteger(index)&&index>=0&&index<t?.length?t[index]:null;
   const state=index===255||index===65535?'unconfigured':target!=null&&inside(target,1)?'resolved':!t?'unavailable':'invalid';
   field.reference={kind,index,state};field.target=state==='resolved'?target:null;
  }}
 };
}
export function decodeIccResistors(ctx,devices){
 const {b,u16,inside,add,registry}=ctx;
 for(const r of registry.icc){
  const dev=devices[r.device];if(!dev)continue;
  const cnt=dev.type===0x4e?3:[0x4c,0x4d].includes(dev.type)?1:0;
  if(!cnt||r.length<r.start+cnt*2+2||!inside(r.offset,r.length))continue;
  for(let j=0;j<cnt;j++){const p=r.offset+r.start+j*2;
   add('功耗预算',r.prefix+'通道 '+j+' · 采样电阻',b[p]+' mΩ',p,1,'Nouveau ICCSENSE；ROM 声明值，非实测',null,'Nouveau bios/iccsense.c');
   add('功耗预算',r.prefix+'通道 '+j+' · 使能',b[p+1]&64?'关闭':'开启',p+1,1,'bit6 禁用',null,'Nouveau bios/iccsense.c');
  }
  const p=r.offset+r.start+cnt*2;add('功耗预算',r.prefix+'配置编码',u16(p),p,2,'未确认位域',null,'Nouveau bios/iccsense.c');
 }
}
