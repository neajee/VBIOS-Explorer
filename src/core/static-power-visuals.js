// Read-only, geometry-checked BIT P tables for static visualizations.
// Evidence: VIX tables.py, blackwell.py and docs/extended-fields.md (reviewed Turing–Blackwell).
// A matching layout alone does not establish the physical clock domain on older GPUs.
const fits=(b,p,n,limit)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=Math.min(b.length,limit);
export function readFactoryClocks(b,p,limit=b.length){
 if(!fits(b,p,6,limit)||b[p]!==0x10)return null;
 const h=b[p+1];
 if(![6,7].includes(h)||b[p+2]!==5||b[p+3]!==2||b[p+4]!==5||b[p+5]!==2||!fits(b,p,h+20,limit)||h===7&&b[p+6]>1)return null;
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),rows=[];
 for(let j=0;j<4;j++){
  const offset=p+h+j*5,flag=b[offset],signed=j<2,khz=signed?v.getInt32(offset+1,true):v.getUint32(offset+1,true);
  rows.push({id:(signed?'A':'B')+j%2,offset,flag,khz,mhz:khz/1000});
 }
 return {offset:p,h,size:h+20,clockFlag:h===7?b[p+6]:null,reviewed:rows.every(x=>x.flag===0||x.flag===1),rows};
}
export function readThermalPolicies(b,p,limit=b.length){
 if(!fits(b,p,4,limit))return null;
 const [version,h,r,c]=b.subarray(p,p+4);
 const legacy=version===0x10&&[10,11].includes(h)&&r===40;
 const modern=version===0x20&&[12,22].includes(h)&&r===48;
 if(!legacy&&!modern||!c||c>16||!fits(b,p,h+c*r,limit))return null;
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),rows=[];
 for(let j=0;j<c;j++){
  const offset=p+h+j*r,policyClass=b[offset],channel=b[offset+1];
  const temperatures=[2,4,6].map(k=>v.getInt16(offset+k,true)/32);
  rows.push({index:j,offset,policyClass,channel,temperatures});
 }
 const role=legacy?b[p+9]:null;
 return {offset:p,version,h,r,c,size:h+c*r,maxTempIndex:role!==null&&role<c&&rows[role].policyClass>0?role:null,rows};
}
// 0x94 has a public fixed-record header, but no published per-byte physical semantics.
// Return geometry only; callers must not manufacture Celsius, sampling rate or live data.
export function readThermalMonitor(b,p,limit=b.length){
 if(!fits(b,p,4,limit)||b[p]!==0x10)return null;
 const h=b[p+1],r=b[p+2],c=b[p+3];
 if(h<4||(c&&!r)||!fits(b,p,h+c*r,limit))return null;
 return {offset:p,h,r,c,size:h+c*r};
}
// Use the parser's actual directory pointers; do not signature-scan.
// Include M/C/P pointers as conservative upper boundaries, as in the corpus reader.
export function staticPowerVisuals(report,b){
 const pointers=(report.fields??[]).filter(f=>typeof f.key==='string'&&/^[MCP] v2 · [^·]+$/.test(f.key)&&Number.isSafeInteger(f.target)&&f.target>=0);
 function locate(name,read){
  const key='P v2 · '+name,items=pointers.filter(f=>f.key===key);
  if(items.length!==1)return null;
  const p=items[0].target,owner=report.images?.find(x=>[0,224].includes(x.type)&&p>=x.base&&p<x.base+x.length);
  if(!owner)return null;
  let limit=Math.min(b.length,owner.base+owner.length);
  for(const f of pointers)if(f.target>p&&f.target<limit)limit=f.target;
  return read(b,p,limit);
 }
 return {factory:locate('超频表',readFactoryClocks),thermal:locate('温度策略表',readThermalPolicies),monitor:locate('温度监测表',readThermalMonitor)};
}
