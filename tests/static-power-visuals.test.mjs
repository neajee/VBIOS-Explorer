import test from 'node:test';
import assert from 'node:assert/strict';
import {readFactoryClocks,readThermalPolicies,readThermalMonitor,staticPowerVisuals} from '../src/core/static-power-visuals.js';
import {decodePowerSubtable} from '../src/core/power-tables.js';
function fixture(){
 const b=new Uint8Array(512),v=new DataView(b.buffer),p=100;
 b.set([0x10,7,5,2,5,2,0],p);
 for(const [i,flag,khz] of [[0,1,-135000],[1,0,400000],[2,1,2000000],[3,1,1800000]]){
  const q=p+7+i*5;b[q]=flag;v.setInt32(q+1,khz,true);
 }
 return {b,v,p};
}
test('Factory clocks read both arrays, signed offsets and disabled stored values',()=>{
 const {b,v,p}=fixture();const m=readFactoryClocks(b,p);
 assert(m.reviewed);assert.equal(m.size,27);assert.deepEqual(m.rows.map(x=>x.mhz),[-135,400,2000,1800]);
 assert.equal(m.rows[1].flag,0);assert.equal(m.rows[3].offset,p+22);
 b[p+7]=2;assert.equal(readFactoryClocks(b,p).reviewed,false);
 assert.equal(readFactoryClocks(b,p,p+26),null);
 b[p+4]=4;assert.equal(readFactoryClocks(b,p),null);
});
test('Factory decoder emits second array and never interprets disabled values',()=>{
 const {b,v,p}=fixture(),fields=[];
 const ctx={b,u16:q=>v.getUint16(q,true),u32:q=>v.getUint32(q,true),ok:(q,n)=>q>=0&&q+n<=b.length,add:(g,key,value,offset,size,note,target,source)=>{const f={key,value,offset,size};fields.push(f);return f;}};
 assert(decodePowerSubtable(ctx,0x98,p,'超频表',p+27));
 assert(fields.some(f=>f.key.endsWith('B1 · Frequency')&&f.value==='1800 MHz'));
 assert(!fields.some(f=>f.key.endsWith('A1 · Frequency')));
});
test('Thermal policy geometry and signed temperatures',()=>{
 const b=new Uint8Array(512),v=new DataView(b.buffer),p=100;
 b.set([0x10,10,40,2,0,0,0,0,0,1],p);
 b[p+10]=1;b[p+50]=2;
 for(const [i,n] of [[0,-32],[1,2560],[2,2880]])v.setInt16(p+52+i*2,n,true);
 let m=readThermalPolicies(b,p);assert.equal(m.maxTempIndex,1);assert.deepEqual(m.rows[1].temperatures,[-1,80,90]);
 assert.equal(readThermalPolicies(b,p,p+89),null);
 b.set([0x20,12,48,1],p);b[p+12]=1;m=readThermalPolicies(b,p);assert.equal(m.version,0x20);assert.equal(m.maxTempIndex,null);
 b[p+2]=47;assert.equal(readThermalPolicies(b,p),null);
});
test('Thermal monitor exposes geometry only, not temperature semantics',()=>{
 const b=new Uint8Array(128);b.set([0x10,4,6,2],10);const m=readThermalMonitor(b,10);
 assert.deepEqual(m,{offset:10,h:4,r:6,c:2,size:16});assert.equal(readThermalMonitor(b,10,25),null);
});
test('Overview does not read across a neighboring BIT pointer or duplicate pointer',()=>{
 const {b,p}=fixture();const pointer={key:'P v2 · 超频表',target:p};const report={images:[{base:0,length:b.length,type:0}],fields:[pointer]};
 assert(staticPowerVisuals(report,b).factory);
 report.fields.push({key:'P v2 · 温度监测表',target:p+26});assert.equal(staticPowerVisuals(report,b).factory,null);
 report.fields=[pointer,{...pointer}];assert.equal(staticPowerVisuals(report,b).factory,null);
});
