// Read-only fallback for a ROM preceded by other firmware images. A signature alone is insufficient.
// NVIDIA BIT spec; VIX structure.py / blackwell.py. No file slicing/rebasing of offsets.
export function findEmbeddedLegacy(b){
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),fits=(p,n)=>Number.isSafeInteger(p)&&p>=0&&p+n<=b.length;
 const u16=p=>v.getUint16(p,true),sig=(p,s)=>fits(p,s.length)&&Array.from(s).every((c,i)=>b[p+i]===c.charCodeAt(0));
 if(sig(0,'NVGI')||b[0]===85&&b[1]===170)return null; // retain the baseline's handling
 function image(p){if(!fits(p,26))return null;const pci=b[p]===85&&b[p+1]===170,ext=sig(p,'VN');if(!pci&&!ext)return null;
  const off=u16(p+24),q=p+off;if(off<26||off%4||!fits(q,24)||!sig(q,pci?'PCIR':'NPDS'))return null;
  const n=u16(q+16)*512,h=u16(q+10);if(!n||h<24||!fits(p,n)||q+h>p+n)return null;
  return {base:p,end:p+n,pcir:q,vendor:u16(q+4),device:u16(q+6),type:b[q+20],last:!!(b[q+21]&128)};
 }
 function hasBit(im){for(let p=im.base;p+12<=im.end;p++){if(!sig(p,'\xff\xb8BIT\0'))continue;const h=b[p+8],r=b[p+9],c=b[p+10];if(h<12||r<6||!c||p+h+r*c>im.end||u16(p+6)!==256||b.subarray(p,p+h).reduce((a,x)=>a+x,0)%256)continue;
   let perf=false;for(let i=0;i<c;i++){const t=p+h+i*r,len=u16(t+2),off=u16(t+4);if(b[t]===80&&b[t+1]===2&&len>=12&&off>0&&im.base+off+len<=im.end)perf=true;}if(perf)return true;
  }return false;}
 const candidates=[];for(let p=512;p+26<=b.length;p+=512){const a=image(p);if(!a||a.type!==0||a.vendor!==0x10de)continue;const e=image(a.end),m=e&&image(e.end),x=m&&image(m.end);
  if(!e||e.type!==3||!m||m.type!==224||m.vendor!==0x10de||!x||x.type!==224||x.vendor!==0x10de||!x.last||m.device!==x.device||(a.device&0xff80)!==(m.device&0xff80)||!hasBit(a))continue;
  candidates.push({base:a.base,device:a.device,chain:[a,e,m,x]});
 }
 return candidates.length===1?candidates[0]:null;
}
