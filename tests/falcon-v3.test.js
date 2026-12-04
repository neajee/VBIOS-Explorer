import test from 'node:test';
import assert from 'node:assert/strict';
import {readFalconV3,decodeModernFalcon} from '../src/core/structures.js';
import {integrateImageInventory} from '../src/core/image-inventory-r7.js';
function fixture(){
 const b=new Uint8Array(2048),v=new DataView(b.buffer),w=(p,x)=>v.setUint32(p,x,true);
 const p=128;
 // 44-byte v3 fixed prefix; declared header includes extra descriptor bytes.
 w(p,0x00300301);w(p+4,128);w(p+8,16);w(p+12,28);w(p+20,96);w(p+32,32);
 v.setUint16(p+36,1024,true);b[p+38]=9;b[p+39]=2;v.setUint16(p+40,3,true);
 w(4,32);b.set([1,6,6,1,0,0],32);b.set([133,1],38);w(40,p);
 return {b,v,p};
}
test('v3 metadata is distinct from v2 and bounded by physical image',()=>{
 const {b,v,p}=fixture(),d=readFalconV3(b,p,2048);
 assert.equal(d.size,48);assert.equal(d.stored,128);assert.equal(d.pkcDataOffset,16);assert.equal(d.imemSize,96);assert.equal(d.engineMask,1024);assert.equal(d.ucodeId,9);assert.equal(d.signatureCount,2);assert.equal(d.signatureVersions,3);
 assert.equal(readFalconV3(b,p,p+48+127),null);assert.equal(readFalconV3(b,p,p+43),null);
 v.setUint32(p,0x00300601,true);assert.equal(readFalconV3(b,p),null);
});
test('v3 directory record exposes metadata without inventing uncompressed size',()=>{
 const {b,v,p}=fixture(),fields=[],images=[{base:0,length:b.length,type:0,vendor:0x10de}];
 decodeModernFalcon({b,u32:o=>v.getUint32(o,true),ok:(o,n=1)=>o>=0&&o+n<=b.length,inside:(o,n=1)=>o>=0&&o+n<=b.length,resolve:o=>o,add:(group,key,value,offset,size,note,target,source)=>fields.push({group,key,value:String(value),offset,size,note,target,source}),warn:()=>{}},images[0],images[0],images,4);
 const f=k=>fields.find(x=>x.key.endsWith(' · '+k))?.value;
 assert.equal(f('描述符版本'),'3');assert.equal(f('Descriptor size'),'48 B');assert.equal(f('微码 ID'),'9');assert.equal(f('Uncompressed size'),undefined);
 const report=integrateImageInventory({fields,images,warnings:[]},b);
 assert.equal(report.imageAudit.firmware[0].state,'已识别描述符');
 assert(report.fields.some(x=>x.key==='镜像 1 文件结束位置'));
 assert(!report.fields.some(x=>x.key.startsWith('镜像 0 ')));
});
