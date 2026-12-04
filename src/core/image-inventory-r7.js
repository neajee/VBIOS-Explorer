// Read-only image and firmware descriptor metadata checks. No trust/signature assertion.
const R7_META='PCI expansion ROM / NVIDIA BIT Falcon descriptor metadata';
export function integrateImageInventory(report,b){
 if(!report.images?.length||!report.fields)return report;
 const extra=[],images=[],firmware=[],v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const valid=(p,n)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=b.length;
 const put=(group,key,value,p,n=1)=>{if(valid(p,n))extra.push({group,key,value:String(value),offset:p,size:n,target:null,source:R7_META,note:'文件结构检查；不验证固件签名或实际加载状态',confidence:'structure',raw:Array.from(b.subarray(p,p+Math.min(n,32)),x=>x.toString(16).padStart(2,'0').toUpperCase()).join(' ')+(n>32?' …':'')});};
 let prev=0;for(let i=0;i<report.images.length;i++){const im=report.images[i],end=im.base+im.length;if(!valid(im.base,im.length))continue;const gap=im.base-prev;const info={index:i,base:im.base,length:im.length,type:im.type,gapBefore:gap};
  put('PCI / UEFI','镜像 '+(i+1)+' 文件结束位置','0x'+end.toString(16).toUpperCase(),im.base,2);put('PCI / UEFI','镜像 '+(i+1)+' 前置间隔',gap+' B',im.base,2);
  if(im.type===0&&valid(im.base,3)){const declared=b[im.base+2]*512;if(declared>=512&&declared<=im.length){let sum=0;for(let p=im.base;p<im.base+declared;p++)sum=(sum+b[p])&255;info.legacyChecksum={size:declared,sum};put('PCI / UEFI','镜像 '+(i+1)+' Legacy 头声明校验和',sum===0?'0（校验通过）':sum+'（非零；不代表签名失败）',im.base+2,1);}}
  if(im.type===3&&valid(im.base,26)){const p=im.base,efiSig=v.getUint32(p+4,true),machine=v.getUint16(p+10,true),compression=v.getUint16(p+12,true),payload=v.getUint16(p+22,true);if(efiSig===0xef1&&payload>=26&&p+payload<end){info.efi={machine,compression,payloadOffset:p+payload};put('PCI / UEFI','镜像 '+(i+1)+' EFI 载荷位置','0x'+(p+payload).toString(16).toUpperCase(),p+22,2);put('PCI / UEFI','镜像 '+(i+1)+' EFI 压缩类型',compression===0?'未压缩':compression===1?'EFI 标准压缩':'未知 '+compression,p+12,2);}}
  images.push(info);prev=end;
 }
 // Directory ID is an application identifier, not a hardware capability claim.
 const records=report.fields.filter(f=>/^p v2 · Falcon #\d+ · 逻辑描述符偏移$/.test(f.key));
 const byKey=new Map(report.fields.map(f=>[f.key,f]));
 for(const f of records){const prefix=f.key.slice(0,-'逻辑描述符偏移'.length),logical=valid(f.offset,4)?v.getUint32(f.offset,true):0,ds=byKey.get(prefix+'Descriptor size'),stored=byKey.get(prefix+'Stored size'),unc=byKey.get(prefix+'Uncompressed size');
  const version=byKey.get(prefix+'描述符版本')?.value,known=Boolean(ds&&stored&&(unc||version==='3'&&byKey.has(prefix+'微码 ID')));
  const state=!logical?'空记录':f.target==null?'指针未映射':known?'已识别描述符':'描述符版本待解析';firmware.push({record:prefix,logical,state,version:version??null});
  put('Falcon 微码',prefix+'结构状态',state,f.offset,4);
  if(state==='已识别描述符'&&unc){const s=parseInt(stored.value),u=parseInt(unc.value);if(Number.isSafeInteger(s)&&Number.isSafeInteger(u)){put('Falcon 微码',prefix+'存储与解压长度关系',s===u?'长度相同':`${s} / ${u} B`,stored.offset,stored.size);}}
 }
 // Keep original metadata and compare/export compatibility; unknown IDs stay unknown.
 if(report.fields.length+extra.length>20000)return {...report,imageAudit:{status:'budget-skipped'}};
 return {...report,fields:[...report.fields,...extra],imageAudit:{status:'integrated',images,trailingBytes:b.length-prev,firmware}};
}
