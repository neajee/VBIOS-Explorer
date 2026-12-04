// Independent field readers based on PCI ROM layout and Nova's NPDE traversal.
import {hex} from './format.js';
const ENVY='envytools nvbios/bios.c',NOVA='Linux nova-core/vbios.rs';
export function parseImage(ctx,base,i){
 const {b,ok,u16,u32,sig,add,warn}=ctx,g='PCI / UEFI',L='镜像 '+(i+1)+' ';
 const put=(k,v,o,s,n='',target=null,src=ENVY)=>add(g,L+k,v,o,s,n,target,src);
 if(!ok(base,26)||(!sig(base,[85,170])&&!sig(base,[86,78]))){warn('ROM '+(i+1)+' header invalid at '+hex(base));return null;}
 const off=u16(base+24),p=base+off;
 if(off<26||off%4||!ok(p,24)||(!sig(p,[80,67,73,82])&&!sig(p,[78,80,68,83]))){warn('ROM '+(i+1)+' PCIR / NPDS invalid');return null;}
 const structure=u16(p+10),rev=b[p+12],pcirLength=u16(p+16)*512,type=b[p+20],pcirLast=Boolean(b[p+21]&128);
 if(structure<24||!pcirLength||!ok(base,pcirLength)||p+structure>base+pcirLength){warn('ROM '+(i+1)+' PCIR length invalid');return null;}
 let length=pcirLength,last=pcirLast,npde=null;
 const ext=base+Math.ceil((off+structure)/16)*16;
 // NPDE is optional; only use validated lengths and keep PCIR values separately.
 if(type!==0x70&&ext+11<=base+pcirLength&&sig(ext,[78,80,68,69])){
  const size=u16(ext+6),len=u16(ext+8)*512;
  if(size>=11&&len&&ok(base,len)&&ext+size<=base+Math.min(len,pcirLength)&&p+structure<=base+len){
   npde={offset:ext,revision:u16(ext+4),size,length:len,last:Boolean(b[ext+10]&128)};
   length=len;last=npde.last;
   put('NPDE 版本',hex(npde.revision),ext+4,2,'',null,NOVA);
   put('NPDE 结构长度',size+' B',ext+6,2,'',null,NOVA);
   put('NPDE 子镜像长度',len+' B',ext+8,2,'以 512 字节为单位',null,NOVA);
   put('NPDE 末尾标志',last?'是':'否',ext+10,1,'',null,NOVA);
  }else warn('ROM '+(i+1)+' NPDE length invalid; using PCIR');
 }
 // GP104 files can contain multiple NBSI images; honor physical last flag.
 const info={base,length,pcir:p,pcirLength,pcirLast,npde,vendor:u16(p+4),device:u16(p+6),type,last};
 put('类型',({0:'Legacy x86',3:'EFI / GOP',112:'NBSI',224:'FwSec'})[type]||hex(type,2),p+20,1);
 put('PCI Vendor',hex(info.vendor),p+4,2);put('PCI Device',hex(info.device),p+6,2);
 put('PCIR / NPDS',String.fromCharCode(...b.subarray(p,p+4)),base+24,2,'镜像相对偏移',p);
 put('PCIR 结构长度',structure+' B',p+10,2);
 put('PCIR 版本',hex(rev,2),p+12,1);
 put('PCI Class Code',hex(b[p+15]*65536+b[p+14]*256+b[p+13],6),p+13,3);
 put('ROM 代码版本',hex(u16(p+18)),p+18,2);
 put('长度',length+' bytes',npde?ext+8:p+16,2,'以 512 字节为单位');
 put('PCIR 镜像长度',pcirLength+' B',p+16,2);
 put('末尾标志',last?'是':'否',npde?ext+10:p+21,1);
 put('PCIR 末尾标志',pcirLast?'是':'否',p+21,1);
 if(rev>=3){put('最大运行时镜像长度',u16(p+22)*512+' B',p+22,2);const list=u16(p+8),at=p+list;if(list&&at>=p+structure&&at+2<=base+length){put('PCI Device List',hex(list),p+8,2,'PCIR 相对偏移',at);for(let j=0;j<256&&at+j*2+2<=base+length;j++){const v=u16(at+j*2);if(!v)break;put('PCI Device List #'+j,hex(v),at+j*2,2);}}}
 if(type===0){const init=b[base+2]*512;put('初始化长度',init+' B',base+2,1,'以 512 字节为单位');if(init&&init<=length){let sum=0;for(let j=base;j<base+init;j++)sum=(sum+b[j])&255;put('字节校验',sum===0?'通过':'不为零 ('+hex(sum,2)+')',base,init,'简单 8-bit 加和，不验证数字签名');}else warn('ROM '+(i+1)+' legacy initialization length invalid');}
 if(type===3){const valid=u32(base+4)===0xef1,init=u16(base+2)*512,pe=u16(base+22);
  put('EFI 签名',valid?'0x00000EF1':hex(u32(base+4),8),base+4,4);
  if(valid){put('初始化长度',init+' B',base+2,2);put('EFI Subsystem',({10:'EFI Application',11:'EFI Boot Service Driver',12:'EFI Runtime Driver'})[u16(base+8)]||hex(u16(base+8)),base+8,2);put('EFI Machine',({332:'IA32 (0x014C)',34404:'X64 (0x8664)',43620:'AArch64 (0xAA64)'})[u16(base+10)]||hex(u16(base+10)),base+10,2);put('EFI 压缩类型',({0:'Uncompressed (0)',1:'EFI compressed (1)'})[u16(base+12)]||hex(u16(base+12)),base+12,2);if(pe>=26&&pe<length)put('EFI Image',hex(pe),base+22,2,'镜像相对偏移',base+pe);}
 }
 return info;
}
