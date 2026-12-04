import {hex} from './format.js';
// File-offset metadata only. No firmware execution and no hardware writes.
export function decodeDcbPaths({b,u32,add},dcb,h,c,r){
 const src='Nouveau bios/dcb.c',g='显示接口';
 const types={0:'CRT',1:'TV',2:'TMDS',3:'LVDS',5:'SDI',6:'DP',14:'EOL',15:'Skip'};
 for(let i=0;i<c;i++){
  const p=dcb+h+i*r,a=u32(p),conf=u32(p+4),type=a&15,L='DCB Path '+i;
  const put=(k,v,o=p,s=4,n='')=>add(g,L+' · '+k,v,o,s,n,null,src);
  add(g,L,types[type]||hex(type,1),p,r,'ROM 声明，不证明 PCB 实际连接',null,src);
  if(type===14)break;if(type===15)continue;
  put('Connector index',(a>>>12)&15);put('I²C index',(a>>>4)&15);put('Head mask',hex((a>>>8)&15,1));
  put('Bus index',(a>>>16)&15);put('Location code',(a>>>20)&3);put('Output resource mask',hex((a>>>24)&15,1));
  if([2,3,6].includes(type)){put('SOR link',(conf>>>4)&3,p+4);if((a>>>20)&3)put('External device ID',hex((conf>>>8)&255,2),p+4);}
  if(type===6){const rate=(conf>>>21)&7,lanes=(conf>>>24)&15;
   put('DP link rate',(['1.62','2.7','5.4','8.1'][rate]??'Unknown')+' Gb/s (code '+rate+')',p+4,4,'固件声明，不是协商速率');
   put('DP lanes',({1:1,2:2,3:2,4:4,15:4})[lanes]??'Unknown (code '+lanes+')',p+4,4,'固件声明，不是实际通道数');
  }
 }
}
// Nova-core firmware.rs FalconUCodeDescV3: the 44-byte fixed prefix is followed
// by version-specific descriptor data. Check the complete declared extent;
// do not reinterpret the PKC data offset as a decompressed length.
export function readFalconV3(b,p,end=b.length){
 if(!Number.isSafeInteger(p)||!Number.isSafeInteger(end)||p<0||end>b.length||p+44>end)return null;
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),w=o=>v.getUint32(p+o,true),header=w(0),size=header>>>16,stored=w(4);
 if(!(header&1)||((header>>>8)&255)!==3||size<44||!stored||size+stored>end-p)return null;
 return {size,stored,pkcDataOffset:w(8),interfaceOffset:w(12),imemPhysical:w(16),imemSize:w(20),imemVirtual:w(24),dmemPhysical:w(28),dmemSize:w(32),engineMask:v.getUint16(p+36,true),ucodeId:b[p+38],signatureCount:b[p+39],signatureVersions:v.getUint16(p+40,true),reserved:v.getUint16(p+42,true)};
}

// Nova uses a logical address space consisting of the first legacy image and
// the contiguous FWSEC suffix. EFI bytes between them are not counted.
export function decodeModernFalcon({b,u32,ok,add,warn,resolve,inside},legacy,fwsec,images,o){
 const src='Linux nova-core/vbios.rs',g='Falcon 微码',prefix='p v2 · ',last=images.at(-1),end=last.base+last.length;
 const within=(p,n)=>inside?inside(p,n):ok(p,n)&&p>=fwsec.base&&p+n<=end;
 const map=v=>!v?null:resolve?resolve(v):v>=legacy.length?fwsec.base+(v-legacy.length):null;
 const ptr=u32(o),t=map(ptr);
 const put=(k,v,p,s,n='',target=null)=>add(g,prefix+k,v,p,s,n,target,src);
 put('Falcon 逻辑目录偏移',hex(ptr,8),o,4,'Nova FWSEC 地址映射',t!==null&&within(t,4)?t:null);
 if(t===null||!within(t,4)){warn('FWSEC Falcon 目录地址无效');return;}
 const h=b[t+1],r=b[t+2],c=b[t+3];
 if(h<4||r<6||!within(t,h+c*r)){warn('FWSEC Falcon 目录长度非法');return;}
 put('Falcon 目录版本',hex(b[t],2),t,1);
 put('Falcon 目录条目数',c,t+3,1);
 for(let i=0;i<c;i++){
  const e=t+h+i*r,app=b[e],p=map(u32(e+2)),L='Falcon #'+i+' · ';
  put(L+'应用 ID',({0:'Unused',1:'PRE_OS',4:'DEVINIT',5:'FIRMWARE_SEC_LIC',69:'FWSEC_DBG',133:'FWSEC_PROD'})[app]||hex(app,2),e,1);
  put(L+'目标处理器 ID',hex(b[e+1],2),e+1,1);
  put(L+'逻辑描述符偏移',hex(u32(e+2),8),e+2,4,'Nova FWSEC 地址映射',p!==null&&within(p,2)?p:null);
  if(p!==null&&within(p,4)&&app!==0){
   const word=u32(p),versioned=Boolean(word&1),ver=versioned?(word>>>8)&255:1,ds=versioned?word>>>16:48;
   if(versioned&&ver===3){
    // A descriptor and its stored payload must fit the same physical data image.
    const owner=images.find(im=>p>=im.base&&p<im.base+im.length&&[0,224].includes(im.type));
    const d=owner?readFalconV3(b,p,owner.base+owner.length):null;
    if(!d){put(L+'描述符版本',3,p+1,1,'描述符或载荷长度未通过验证');continue;}
    put(L+'描述符版本',3,p+1,1,'Nova-core firmware.rs; only metadata');
    put(L+'Descriptor size',d.size+' B',p,4);
    put(L+'Stored size',d.stored+' B',p+4,4);
    for(const [o,k,value] of [[8,'PKC 数据偏移',d.pkcDataOffset],[12,'Interface offset',d.interfaceOffset],[16,'IMEM physical base',d.imemPhysical],[20,'IMEM load size',d.imemSize],[24,'IMEM virtual base',d.imemVirtual],[28,'DMEM physical base',d.dmemPhysical],[32,'DMEM load size',d.dmemSize]]){
     put(L+k,[20,32].includes(o)?value+' B':hex(value,8),p+o,4,'Nova-core firmware.rs');
    }
    put(L+'引擎 ID 掩码',hex(d.engineMask,4),p+36,2);
    put(L+'微码 ID',d.ucodeId,p+38,1);
    put(L+'签名数量',d.signatureCount,p+39,1,'描述符声明值；不验证签名');
    put(L+'签名版本掩码',hex(d.signatureVersions,4),p+40,2,'描述符声明值；不验证签名');
   }
   else if(app===133&&within(p,2))put(L+'描述符版本',b[p+1],p+1,1,'仅识别版本；未验证签名或载荷');
   else if((b[e+1]===1&&[1,4].includes(app))||(versioned&&ver===2)){
    const min=ver===1?48:ver===2?60:0;
    if(min&&ds>=min&&within(p,ds)){
     put(L+'描述符版本',ver,p,versioned?4:1,'NVIDIA nvgpu bios.h');
     put(L+'Descriptor size',ds+' B',p,versioned?4:1);
     const shift=versioned?4:0;
     for(const [i,k] of ['Stored size','Uncompressed size','Virtual entry','Interface offset','IMEM physical base','IMEM load size','IMEM virtual base','IMEM secure base','IMEM secure size','DMEM offset','DMEM physical base','DMEM load size'].entries()){
      const q=p+shift+i*4;put(L+k,[0,1,5,8,11].includes(i)?u32(q)+' B':hex(u32(q),8),q,4,'NVIDIA nvgpu bios.h; descriptor metadata only');
     }
     if(versioned&&ver===2){put(L+'Alternate IMEM load size',u32(p+52)+' B',p+52,4,'NVIDIA nvgpu bios.h');put(L+'Alternate DMEM load size',u32(p+56)+' B',p+56,4,'NVIDIA nvgpu bios.h');}
    }
   }
  }
 }
}
