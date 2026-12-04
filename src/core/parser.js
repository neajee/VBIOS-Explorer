import {findEmbeddedLegacy} from './container-r6.js';
import {integrateGp104Power} from './gp104-power-integration.js';
import {hex,validSize} from './format.js';
import {decodeToken,decodeBoardTables} from './decoders.js';
import {parseImage} from './pci.js';
import {createAddressSpace} from './address.js';
import {decodeDcbPaths,decodeModernFalcon} from './structures.js';
/* Read-only NVIDIA option ROM parser. Offsets are file-relative in exported records. */
const tokenNames={B:'BIOS 信息',M:'显存配置',P:'性能 / 功耗',I:'初始化脚本',U:'显示控制',d:'DisplayPort',p:'Falcon 固件',S:'字符串',C:'时钟',D:'面板',L:'LVDS',T:'TMDS',V:'虚拟 Strap',c:'32-bit 指针',A:'DAC','2':'I2C',N:'空操作',x:'MXM 模块配置',u:'UEFI 驱动数据',i:'内部信息（部分识别）',R:'桥接固件'};
function parseROMBase(bytes,name='ROM'){
 if(!validSize(bytes?.byteLength)) throw new RangeError('ROM size must be 1 byte to 32 MiB');
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes), n=b.length, fields=[], warnings=[], images=[];
 const ok=(o,l=1)=>Number.isSafeInteger(o)&&Number.isSafeInteger(l)&&o>=0&&l>=0&&o+l<=n;
 const u8=o=>b[o], u16=o=>b[o]+b[o+1]*256, u32=o=>(b[o]+b[o+1]*256+b[o+2]*65536+b[o+3]*16777216)>>>0;
 const sig=(o,a)=>ok(o,a.length)&&a.every((v,i)=>b[o+i]===v);
 const add=(group,key,value,offset=null,size=0,note='',target=null,source='原始 ROM / PCI、BIT 或 DCB 结构')=>fields.length<20000&&fields.push({group,key,value:String(value),offset,size,note,target,source,raw:offset!==null&&ok(offset,size)?Array.from(b.subarray(offset,offset+Math.min(size,32)),x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ')+(size>32?' …':''):''});
 const warn=s=>warnings.push(s);
 add('概览','文件名',name);add('概览','文件大小',`${n.toLocaleString()} bytes (${(n/1024).toFixed(1)} KiB)`);
 let base=0,legacy=null;
 if(sig(0,[78,86,71,73])&&ok(0,16)){const ver=(u32(4)>>>8)&255, fixed=(u32(4)>>>16)&0x7fff,total=u32(8)&0xfffff;let at=null;if((ver===1||ver===2)&&ok(fixed+4,4))at=u32(fixed+4);if(ver===3&&ok(total,4)){const dir=u32(total)+4096;if(sig(dir,[82,70,82,68])&&ok(dir+8,4))at=u32(dir+8);}add('PCI / UEFI','IFR 头版本',ver,4,4,'Nova-core IFR 规范');if(at!==null&&at%4===0&&sig(at,[85,170])){base=at;add('PCI / UEFI','PCI ROM 起点','已定位',0,4,'IFR 引导头指向 PCI ROM',at,'Nova-core VBIOS');}else warn('IFR 头已识别，但 PCI ROM 起点未验证');}

 const embedded=base===0?findEmbeddedLegacy(b):null;
 if(embedded){base=embedded.base;add('PCI / UEFI','嵌入式 Legacy 起点',hex(base,6),base,2,'PCI/EFI/NPDS 链及 BIT 校验通过',base);}
 for(let i=0;i<64&&ok(base,0x1a);i++){
  const info=parseImage({b,ok,u16,u32,sig,add,warn},base,i);
  if(!info)break;images.push(info);if(info.type===0&&!legacy)legacy=info;
  base+=info.length;if(info.last)break;
 }
 if(images.length&&!images.at(-1).last)warn('PCI 镜像链未发现末尾标志');
 const primary=legacy||images[0];if(primary){add('概览','PCI ID',`${hex(primary.vendor)} : ${hex(primary.device)}`,primary.pcir+4,4);add('概览','镜像数量',images.length);}
 const space=createAddressSpace(images,n),{origin,end,resolve,limit}=space,modern=space.extension;
 const inside=(o,l=1)=>ok(o,l)&&space.contains(o,l);
 if(modern){add('PCI / UEFI','Legacy logical length',hex(space.legacySize,6),null,0);add('PCI / UEFI','Firmware extension base',hex(modern.base,6),modern.base,2,'逻辑地址跳过中间 EFI 镜像',modern.base,'Nouveau bios/base.c');add('PCI / UEFI','Extension address adjustment',hex(modern.base-space.legacySize,6),null,0,'逻辑地址大于等于 Legacy 长度时使用此偏移',null,'Nouveau bios/base.c');}
 let bit=-1;
 for(let o=origin;o+12<=end;o++)if(sig(o,[255,184,66,73,84,0])){const h=u8(o+8),r=u8(o+9),c=u8(o+10);if(h>=12&&r>=6&&inside(o,h+r*c)){let sum=0;for(let j=0;j<h;j++)sum=(sum+b[o+j])&255;if(sum===0&&u16(o+6)===0x100){bit=o;break;}warn(`忽略校验失败或未知版本 BIT 候选：${hex(o)}`);}}
 const ptr=(g,k,p,w=2,base=origin)=>{const v=w===2?u16(p):u32(p),t=base===origin?resolve(v):base+v;add(g,k,v?hex(v,w*2):'NULL',p,w,v?(inside(t)?'指向 ROM 数据':'指针超出文件'):'未配置',v&&inside(t)?t:null);return v&&inside(t)?t:null;};
 if(bit<0)warn('未识别到通过校验的 BIT 1.0；不推测私有结构。');else{
  const h=u8(bit+8),r=u8(bit+9),c=u8(bit+10);add('概览','BIT 版本','1.0',bit+6,2);add('BIT 数据表','BIT 表头',`${c} 个 token · 校验通过`,bit,h);
  const seen={};
  for(let i=0;i<c;i++){
   const t=bit+h+i*r,id=String.fromCharCode(u8(t)),v=u8(t+1),len=u16(t+2),p=u16(t+4),o=resolve(p,len);const k=`${id} · ${tokenNames[id]||'未知 Token'}${seen[id]?' #'+(seen[id]+1):''}`;seen[id]=(seen[id]||0)+1;
   add('BIT 数据表',k,`v${v} / ${len} B / ${p?hex(p):'NULL'}`,t,r,p&&inside(o,len)?'数据区有效':(!p?'未配置 / 空操作':'范围无效'),p&&inside(o,len)?o:null);
   if(!p||!len||!inside(o,len)){if(p&&len)warn(`BIT ${id} 数据越界。`);continue;}
   if(modern&&id==='p'&&v===2&&len>=4){decodeModernFalcon({b,u32,ok,add,warn,resolve,inside},legacy,modern,images,o);continue;}
   decodeToken({b,u16,u32,inside,ok,origin,resolve,limit,add,warn},id,v,o,len);
  }
 }
 // DCB 4.x: verify magic and bounds; prefer ROM header pointer at 0x36.
 let dcb=-1;const good=o=>inside(o,10)&&[0x40,0x41].includes(b[o])&&b[o+1]>=10&&b[o+3]>=8&&sig(o+6,[0xcb,0xbd,0xdc,0x4e])&&inside(o,b[o+1]+b[o+2]*b[o+3]);
 if(inside(origin+0x36,2)){const q=resolve(u16(origin+0x36));if(good(q))dcb=q;else if(q!==origin&&inside(q,1)&&b[q]===0x42)warn('DCB 0x42：公开 Nouveau 解析器未支持，保留原始字节');}
 if(dcb<0)for(let o=origin;o+10<=end;o++){if(good(o)){dcb=o;break;}}
 if(dcb>=0){const g='显示接口',h=b[dcb+1],c=b[dcb+2],r=b[dcb+3];add(g,'DCB 版本',hex(b[dcb],2),dcb,1);add(g,'DCB 条目数',c,dcb+2,1,'包含结束及跳过条目');for(const [x,k] of [[4,'Communications Table'],[10,'GPIO Table'],[12,'Input Devices'],[14,'Personal Cinema'],[16,'Spread Spectrum'],[18,'I2C Devices'],[20,'Connector Table']])if(x+2<=h)ptr(g,k,dcb+x);
  decodeDcbPaths({b,u32,add},dcb,h,c,r);
   const devices=decodeBoardTables({b,u16,u32,origin,resolve,inside,add,warn},dcb,h);
   // Resolve the resistor count only after DCB external devices have been decoded.
   const railFields=fields.filter(f=>f.group==='功耗预算'&&f.key.includes('电流检测 #')&&f.key.endsWith('外部设备索引'));
   for(const f of railFields){const id=Number(f.value.slice(1)),ty=devices[id],cnt=ty===0x4e?3:ty===0x4c||ty===0x4d?1:0;if(!cnt)continue;
    const prefix=f.key.slice(0,-'外部设备索引'.length),mode=fields.find(z=>z.key===prefix+'检测模式');if(!mode)continue;
    const head=fields.find(z=>z.key.endsWith('电流检测 ICCSENSE')&&z.group==='功耗预算'&&z.offset!==null&&z.offset<f.offset);if(!head)continue;
    const t=head.offset,ver=b[t],r=b[t+2],h0=b[t+1],base0=t+h0,i=Math.floor((f.offset-base0)/r),e=base0+i*r,start=ver===0x10?3:5;
    if(i<0||i>=b[t+3]||r<start+cnt*2+2||!ok(e,r))continue;
    for(let j=0;j<cnt;j++){const z=e+start+j*2;add('功耗预算',prefix+`通道 ${j} · 采样电阻`,`${b[z]} mΩ`,z,1,'依据外部设备型号确定通道数；ROM 声明值，不是实测',null,'Nouveau bios/iccsense.c');add('功耗预算',prefix+`通道 ${j} · 使能`,b[z+1]&64?'关闭':'开启',z+1,1,'bit6=1 表示禁用',null,'Nouveau bios/iccsense.c');}
   }
  }else warn('未识别 DCB 4.x；不代表硬件没有显示接口。');
 add('显存配置','实际显存容量','无法仅凭本解析确定',null,0,'需要硬件寄存器、颗粒规格或运行时检测');add('显存配置','实际位宽 / 通道','未检测',null,0,'ROM 文件无法证明 Fuse 和 PCB 走线状态');
 if(fields.length>=20000)warn("字段超过 20000 项，报告已截断；可使用十六进制查看完整文件。");return {name,size:n,fields,warnings,images};
}

// Supplemental readers retain the original report shape and file-relative offsets.
export function parseROM(bytes,name='ROM'){return integrateGp104Power(parseROMBase(bytes,name),bytes);}
