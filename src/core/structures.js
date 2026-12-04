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
   if(app===133&&within(p,2))put(L+'描述符版本',b[p+1],p+1,1,'仅识别版本；未验证签名或载荷');
   else if((b[e+1]===1&&[1,4].includes(app))||(versioned&&ver===2)){
    const min=ver===1?48:ver===2?60:0;
    if(min&&ds>=min&&within(p,ds)){
     put(L+'描述符版本',ver,p,versioned?4:1,'NVIDIA nvgpu bios.h');
     put(L+'Descriptor size',ds+' B',p,versioned?4:1);
     const shift=versioned?4:0;
     for(const [i,k] of ['Stored size','Uncompressed size','Virtual entry','Interface offset','IMEM physical base','IMEM load size','IMEM virtual base','IMEM secure base','IMEM secure size','DMEM offset','DMEM physical base','DMEM load size'].entries()){
      const q=p+shift+i*4;put(L+k,[0,1,5,8,11].includes(i)?u32(q)+' B':hex(u32(q),8),q,4,'NVIDIA nvgpu bios.h; descriptor metadata only');
     }
    }
   }
  }
 }
}
