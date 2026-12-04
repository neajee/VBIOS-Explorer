// Nouveau nvbios_addr(): logical addresses skip intervening EFI images.
// Reports always use physical file offsets.
export function createAddressSpace(images,size){
 const legacy=images.find(x=>x.type===0),origin=legacy?.base??0,legacySize=legacy?.length??size,end=origin+legacySize;
 const extension=legacy&&images.find(x=>x.type===0xe0&&x.base>=end);
 const extensionEnd=extension?Math.min(size,images.at(-1).base+images.at(-1).length):0;
 const contains=(p,n=1)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&n>=0&&Boolean((p>=origin&&p<end&&p+n<=end)||(extension&&p>=extension.base&&p<extensionEnd&&p+n<=extensionEnd));
 const resolve=(a,n=1)=>{if(!Number.isSafeInteger(a)||a<0)return -1;const p=extension&&a>=legacySize?extension.base+a-legacySize:origin+a;return contains(p,n)?p:-1;};
 const limit=p=>p>=origin&&p<end?end:extension&&p>=extension.base&&p<extensionEnd?extensionEnd:p;
 return {origin,end,legacySize,extension,extensionEnd,contains,resolve,limit};
}
