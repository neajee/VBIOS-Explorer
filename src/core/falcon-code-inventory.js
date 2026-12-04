import {decodeFalconPreview} from './falcon-disasm.js';
// Inventory bounded physical payloads, not decrypted or authenticated firmware.
const source='Linux nova-core/firmware.rs; envytools envydis/falcon.c (FUC5 candidate)';
export function integrateFalconCode(report,b){
 const valid=(p,n)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=b.length;
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),w=p=>v.getUint32(p,true),extra=[],inventory=[];
 const byKey=new Map(report.fields.map(f=>[f.key,f])),hx=x=>'0x'+x.toString(16).toUpperCase().padStart(6,'0');
 const put=(key,value,offset,size,note='',target=null,confidence='structure')=>{
  if(!valid(offset,size)||report.fields.length+extra.length>=20000)return;
  extra.push({group:'Falcon 微码',key,value:String(value),offset,size,note,target,source,confidence,raw:Array.from(b.subarray(offset,offset+Math.min(size,32)),x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ')+(size>32?' …':'')});
 };
 const isGP104=report.images.some(x=>x.type===0&&x.vendor===0x10de&&x.device===0x1b80);
 for(const f of report.fields.filter(f=>/^p v2 · Falcon #\d+ · 逻辑描述符偏移$/.test(f.key)&&f.target!=null)){
  const p=f.target,prefix=f.key.slice(0,-'逻辑描述符偏移'.length),owner=report.images.find(x=>[0,224].includes(x.type)&&p>=x.base&&p+4<=x.base+x.length);if(!owner||!valid(p,4))continue;
  const end=owner.base+owner.length,header=w(p),version=header&1?(header>>>8)&255:1,size=header&1?header>>>16:48,known=byKey.has(prefix+'Descriptor size')&&byKey.has(prefix+'Stored size');
  if(!size||p+size>end)continue;
  const info={record:prefix,version,descriptorOffset:p,descriptorSize:size};
  if(!known){
   // Generic versioned header extent only. V6 layout is still unknown.
   if((header&1)&&size>=8){put(prefix+'声明描述符长度',size+' B',p,4);put(prefix+'未知版本描述符',size+' B',p,size,'仅验证表头范围；不推断载荷结构',null,'unknown');info.status='unknown-descriptor';inventory.push(info);}
   continue;
  }
  const shift=version===1?0:4,stored=w(p+shift),payload=p+size;
  if(!stored||payload+stored>end||!valid(payload,stored)){info.status='payload-outside-image';inventory.push(info);continue;}
  info.payloadOffset=payload;info.stored=stored;
  put(prefix+'存储载荷',stored+' B',payload,stored,'仅为声明范围',payload);
  const unc=version===3?stored:w(p+shift+4),imem=version===3?w(p+20):w(p+shift+20),dmem=version===3?w(p+32):w(p+shift+44),dmemOffset=version===3?imem:w(p+shift+36);
  const ns=version===3?0:imem-w(p+shift+32);
  if(stored!==unc||imem>stored||dmemOffset>stored||dmem>stored-dmemOffset||dmemOffset<imem||ns<0){info.status='layout-not-verified';inventory.push(info);continue;}
  info.status='segments';info.imem=imem;info.dmem=dmem;info.nonSecure=ns;
  if(imem)put(prefix+'IMEM 存储区域',imem+' B',payload,imem,'描述符声明，不保证明文',payload);
  if(dmem)put(prefix+'DMEM 存储区域',dmem+' B',payload+dmemOffset,dmem,'描述符声明',payload+dmemOffset);
  if(ns)put(prefix+'非安全 IMEM 长度',ns+' B',payload,ns,'不等于已验证可执行代码',payload);
  const app=byKey.get(prefix+'应用 ID')?.value;
  // The checked GP104 PRE_OS/DEVINIT prefix has the FUC5 mov/clear/lcall/exit signature.
  // No decoding of secure areas, encrypted payloads, or unverified architecture revisions.
  if(isGP104&&version===1&&['PRE_OS','DEVINIT'].includes(app)&&ns>=15&&b[payload]===0x40&&b[payload+3]===0xf0&&b[payload+6]===0xfe&&b[payload+9]===0x7e){
   const hasCryptoPrefix=ns>=30&&b[payload+27]===0xf4&&b[payload+28]===0x3c;
   const decoded=decodeFalconPreview(b,payload,ns,128,{crypto:hasCryptoPrefix});info.preview={isa:hasCryptoPrefix?'FUC5 + crypt candidate':'FUC5 candidate',...decoded,instructions:decoded.instructions.length};
   const group=prefix.replace('Falcon #','Falcon 指令预览 #');
   put(group+'指令预览状态',decoded.instructions.length+' 条 / '+decoded.consumed+' B（候选）',payload,Math.min(ns,decoded.consumed),'仅静态助记符及部分操作数；'+decoded.status,null,'candidate');
   for(const ins of decoded.instructions){const value=ins.mnemonic+(ins.operands?' '+ins.operands:'');put(group+'指令 '+hx(ins.offset-payload),value+'（候选）',ins.offset,ins.size,ins.partial?'部分操作数待确认':'ISA 版本候选；非反编译',null,'candidate');}
  }
  inventory.push(info);
 }
 return {...report,fields:[...report.fields,...extra],falconCodeAudit:inventory};
}
