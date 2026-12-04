// Static Devinit inventory: no interpreter, MMIO access, or ROM modification.
// Opcode sizes from Nouveau nvkm/subdev/bios/init.c and NVIDIA Devinit specification.
const R7_INIT='NVIDIA Devinit / Nouveau bios/init.c';
const R7_OP={
 0x32:['IO_RESTRICT_PROG',11,6,4],0x33:['REPEAT',2],0x34:['IO_RESTRICT_PLL',12,7,2],0x36:['END_REPEAT',1],0x37:['COPY',11],0x38:['NOT',1],0x39:['IO_FLAG_CONDITION',2],0x3a:['GENERIC_CONDITION',3],0x3b:['IO_MASK_OR',2],0x3c:['IO_OR',2],
 0x47:['ANDN_REG',9],0x48:['OR_REG',9],0x49:['INDEX_ADDRESS_LATCHED',18,17,2],0x4a:['IO_RESTRICT_PLL2',11,6,4],0x4b:['PLL2',9],0x4c:['I2C_BYTE',4,3,3],0x4d:['ZM_I2C_BYTE',4,3,2],0x4e:['ZM_I2C',4,3,1],0x4f:['TMDS',5],0x50:['ZM_TMDS_GROUP',3,2,2],0x51:['CR_INDEX_ADDRESS_LATCHED',5,4,1],0x52:['CR',4],0x53:['ZM_CR',3],0x54:['ZM_CR_GROUP',2,1,2],0x56:['CONDITION_TIME',3],0x57:['LTIME',3],0x58:['ZM_REG_SEQUENCE',6,5,4],0x59:['PLL_INDIRECT',7],0x5a:['ZM_REG_INDIRECT',7],0x5b:['SUB_DIRECT',3],0x5c:['JUMP',3],0x5e:['I2C_IF',6],0x5f:['COPY_NV_REG',22],0x62:['ZM_INDEX_IO',5],0x63:['COMPUTE_MEM',1],0x65:['RESET',13],0x67:['CONFIGURE_CLK',1],0x68:['CONFIGURE_PREINIT',1],0x69:['IO',5],0x6b:['SUB',2],0x6d:['RAM_CONDITION',3],0x6e:['NV_REG',13],0x6f:['MACRO',2],0x71:['DONE',1],0x72:['RESUME',1],0x73:['STRAP_CONDITION',9],0x74:['TIME',3],0x75:['CONDITION',2],0x76:['IO_CONDITION',2],0x77:['ZM_REG16',7],0x78:['INDEX_IO',6],0x79:['PLL',7],0x7a:['ZM_REG',9],0x8c:['RESET_BEGUN',1],0x8d:['RESET_END',1],0x8e:['GPIO',1],0x8f:['RAM_RESTRICT_ZM_GROUP',7],0x90:['COPY_ZM_REG',9],0x91:['ZM_REG_GROUP',6,5,4],0x96:['XLAT',17],0x97:['ZM_MASK_ADD',13],0x98:['AUXCH',6,5,2],0x99:['ZM_AUXCH',6,5,1],0x9a:['I2C_LONG_IF',7],0xa9:['GPIO_NE',2,1,1],0x92:['SPREAD',1],0x9e:['MEM_INFO',1],0xaa:['VDT',4],0xac:['NV_REG_CONDITION_DIRECT',13],0xaf:['NV_REG_ARRAY_REITERATE',3]
};
const r7Hex=(n,w=2)=>'0x'+n.toString(16).toUpperCase().padStart(w,'0');
export function readInitInstruction(b,p,limit,ramGroups){
 if(!Number.isSafeInteger(p)||!Number.isSafeInteger(limit)||p<0||limit>b.length||p>=limit)return {status:'boundary'};
 const op=b[p],spec=R7_OP[op];if(!spec)return {status:'unknown',op};
 const [name,head,countAt,stride]=spec;if(p+head>limit)return {status:'truncated',op,name};
 let size=head,count=null;
 if(countAt!==undefined){count=b[p+countAt];size+=count*stride;}
 if(op===0x3a){if(![0,1,2,5,7].includes(b[p+1]))size+=b[p+2];}
 if(op===0xaf){count=b[p+2];const repeats=b[p+1];if(!count||!repeats)return {status:'unknown-geometry',op,name};size+=4*count*(1+repeats);}
 if(op===0x8f){if(!Number.isInteger(ramGroups)||ramGroups<1||ramGroups>32)return {status:'unknown-geometry',op,name};count=b[p+6];size+=count*ramGroups*4;}
 if(p+size>limit)return {status:'truncated',op,name};
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),u16=x=>v.getUint16(p+x,true);
 const link=op===0x5b||op===0x5c?{kind:op===0x5b?'call':'jump',logical:u16(1)}:op===0x6b?{kind:'indexed-call',index:b[p+1]}:null;
 let detail=count===null?'':` · ${count} 项`;if(op===0xaf)detail+=' × '+b[p+1]+' 组（长度候选）';
 if(op===0x74||op===0x57)detail=' · '+u16(1)+(op===0x74?' µs':' ms');
 if(op===0x33)detail=' · '+b[p+1]+' 次（声明）';
 if([0x39,0x56,0x75,0x76,0x6f].includes(op))detail=' · 索引 '+b[p+1];
 return {status:'ok',op,name,size,count,link,detail};
}
export function scanInitInventory(b,legacy,roots,ramGroups,{maxInstructions=2500,maxEntries=128,indexLookup=null}={}){
 const end=legacy.base+legacy.length,valid=p=>Number.isInteger(p)&&p>=legacy.base&&p<end&&p<b.length;
 const pending=[...new Set(roots.filter(valid))],seen=new Set(),blocks=[],known=new Set(pending);let count=0;
 // Queue referenced blocks once. Never execute jump, repeat, or condition; no recursion.
 while(pending.length&&blocks.length<maxEntries&&count<maxInstructions){const start=pending.shift();if(seen.has(start))continue;seen.add(start);let p=start,stop='boundary',items=[];
  while(valid(p)&&count<maxInstructions){
   if(p!==start&&known.has(p)){stop='shared-entry';break;}
   const limit=Math.min(end,b.length,...[...known].filter(x=>x>p));
   const ins=readInitInstruction(b,p,limit,ramGroups);if(ins.status!=='ok'){stop=ins.status;items.push({offset:p,...ins});break;}
   let target=null;if(ins.link){const candidate=ins.link.kind==='indexed-call'?(roots[ins.link.index]??indexLookup?.(ins.link.index)):legacy.base+ins.link.logical;if(valid(candidate)){target=candidate;if(!known.has(target)&&known.size<maxEntries){known.add(target);pending.push(target);}}}
   items.push({offset:p,...ins,target});count++;p+=ins.size;
   if(ins.op===0x71){stop='done';break;}
   // Both paths of a conditional jump are possible. Record target and continue fall-through.
  }
  if(count>=maxInstructions&&stop==='boundary')stop='budget';blocks.push({start,stop,items});
 }
 return {blocks,count,complete:!pending.length&&count<maxInstructions&&blocks.every(x=>(x.stop==='done'||x.stop==='shared-entry')&&x.items.every(y=>!y.link||y.target!=null&&seen.has(y.target))),queued:pending.length};
}
export function integrateInitInventory(report,b){
 const legacy=report.images?.find(im=>im.type===0&&im.vendor===0x10de);if(!legacy||!report.fields)return report;
 const rootFields=report.fields.filter(f=>/^I v1 · 脚本 #\d+$/.test(f.key)&&Number.isInteger(f.target)).sort((a,z)=>a.offset-z.offset);
 if(!rootFields.length)return {...report,initAudit:{status:'no-classic-script-entries'}};
 const roots=[];for(const f of rootFields){const index=Number(f.key.match(/#(\d+)$/)[1]);if(index<128)roots[index]=f.target;}
 // The memory group count is version-specific (Nouveau ramcfg.c), not an inferred strap count.
 const m=report.fields.find(f=>f.group==='BIT 数据表'&&/^M · /.test(f.key)&&Number.isInteger(f.target));
 const version=m&&b[m.offset+1],length=m&&b[m.offset+2]+256*b[m.offset+3];
 const ramGroups=m&&(version===1&&length>=5?b[m.target+2]:version===2&&length>=3?b[m.target]:undefined);
 // The legacy table's zero terminates startup roots, but explicitly indexed calls may name later entries.
 const scriptTable=report.fields.find(f=>f.key==='I v1 · 设备初始化脚本表')?.target;
 const later=report.fields.filter(f=>/^I v1 · [^·]+$/.test(f.key)&&Number.isInteger(f.target)&&f.target>scriptTable&&!/^I v1 · 脚本 #/.test(f.key)).map(f=>f.target);
 const tableEnd=later.length?Math.min(...later):scriptTable;
 const indexLookup=i=>{const p=scriptTable+2*i;if(!Number.isInteger(scriptTable)||p+2>tableEnd||p<legacy.base||p+2>legacy.base+legacy.length||p+2>b.length)return null;const x=b[p]+256*b[p+1];return x?legacy.base+x:null;};
 const audit=scanInitInventory(b,legacy,roots,ramGroups,{indexLookup}),out=[],raw=(p,n)=>Array.from(b.subarray(p,p+Math.min(n,32)),x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ')+(n>32?' …':'');
 const put=(key,value,p,n,target=null)=>out.push({group:'初始化 / Falcon',key:'I v1 · 初始化脚本指令表 · '+key,value:String(value),offset:p,size:n,target,raw:raw(p,n),source:R7_INIT,note:'静态结构；不执行、不判断实际硬件状态',confidence:value.includes('候选')?'candidate':'structure'});
 const stops={done:'结束指令',boundary:'边界',unknown:'未知操作码',truncated:'截断指令','unknown-geometry':'记录长度待确认','shared-entry':'共享脚本入口',budget:'达到解析预算'};
 for(let i=0;i<audit.blocks.length;i++){const block=audit.blocks[i],K='Entry '+i+' · ';put(K+'脚本入口',r7Hex(block.start,6),block.start,1);put(K+'解析状态',stops[block.stop]??block.stop,block.start,1);
  for(let j=0;j<block.items.length;j++){const x=block.items[j],label=K+'指令 '+j;if(x.status!=='ok'){put(label,'停止：'+(stops[x.status]??x.status)+' '+r7Hex(x.op??0),x.offset,1);continue;}
   put(label,'INIT_'+x.name+x.detail+(x.link?(x.target!=null?' · 子入口 '+r7Hex(x.target,6):' · 引用未解析'):''),x.offset,x.size,x.target);
  }
 }
 // Old instruction rows replaced only when this bounded parser has produced a report.
 const fields=report.fields.filter(f=>!/^I v1 · 脚本 #\d+ · 指令 \d+$/.test(f.key));
 if(fields.length+out.length>20000)return {...report,initAudit:{status:'budget-skipped'}};
 return {...report,fields:[...fields,...out],initAudit:{status:'integrated',roots:rootFields.length,blocks:audit.blocks.length,instructions:audit.count,complete:audit.complete,stops:audit.blocks.map(x=>({offset:x.start,status:x.stop,stopOffset:x.items.at(-1)?.offset,opcode:x.items.at(-1)?.op})),references:audit.blocks.flatMap(x=>x.items.filter(y=>y.link).map(y=>({offset:y.offset,target:y.target,kind:y.link.kind})))}};
}
