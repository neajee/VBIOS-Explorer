import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePowerSubtable} from '../src/core/power-tables.js';
import {float32,vfeVariableSchema,vfeEquationSchema} from '../src/core/private-fields.js';
const run=(slot,b,limit=b.length)=>{
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),rows=[];
 const result=decodePowerSubtable({b,ok:(p,n=1)=>p>=0&&p+n<=b.length,u16:p=>v.getUint16(p,true),u32:p=>v.getUint32(p,true),add:(g,k,v,o,s)=>rows.push({k,v,o,s})},slot,0,'Fixture',limit);
 return {result,rows,value:k=>rows.find(f=>f.k.endsWith(' · '+k))?.v};
};
test('GP104 float bounds, coefficients and comparison links',()=>{
 const b=new Uint8Array(7+25+24*2),v=new DataView(b.buffer);b.set([48,7,25,1,24,2,200]);b[7]=3;v.setFloat32(8,0,true);v.setFloat32(12,105,true);b.set([0,40,40,0],16);
 const q=32;b.set([1,0,255],q);v.setFloat32(q+3,1025000,true);v.setFloat32(q+7,1068750,true);v.setFloat32(q+11,1124531.25,true);v.setFloat32(q+15,-1093.75,true);b[q+23]=2;
 const e=q+24;b.set([3,0,255],e);v.setUint32(e+3,0xff7fffff,true);v.setUint32(e+7,0x7f7fffff,true);v.setFloat32(e+11,105,true);b.set([0,0,2],e+15);b[e+23]=2;
 const a=run(0x20,b);assert.equal(a.result,true);assert.equal(a.value('Variable 0 · Output maximum'),'105 °C');assert.equal(a.value('Variable 0 · Positive hysteresis'),'40 °C');assert.equal(a.value('Equation 0 · Output minimum'),'1025 mV');assert.equal(a.value('Equation 0 · Coefficient C0'),'1124531.25');assert.equal(a.value('Equation 0 · Coefficient C1'),'-1093.75');assert.equal(a.value('Equation 1 · Output minimum'),'Unbounded');assert.equal(a.value('Equation 1 · Comparison threshold'),'105 °C');assert.equal(a.value('Equation 1 · Comparison operator'),'> (0x02)');assert.equal(a.value('Equation 1 · True equation index'),'#0');
});
test('fixed-point VFE keeps raw encoding',()=>{
 const a=vfeEquationSchema(4,2,9,150,3);assert.equal(a.find(x=>x.key==='Fixed-point minimum code').format(0x009a1d20),'0x009A1D20');assert(!a.some(x=>x.key==='Coefficient C0'));assert.equal(float32(0x3f800000),1);assert.equal(vfeVariableSchema(0,9).length,1);
});
test('policy power and current units, TGP index and violation records',()=>{
 const h=37,r=46,c=3,rel=10,vi=13,b=new Uint8Array(h+r*c+rel+vi),v=new DataView(b.buffer);b.set([48,h,r,c,20,0,20,0,rel,1,2]);b[34]=vi;b[35]=1;
 let p=h+r*2;b[p]=0x21;v.setUint32(p+2,90000,true);v.setUint32(p+6,180000,true);v.setUint32(p+10,217000,true);
 p=h+r;b[p]=0x15;v.setUint32(p+6,18000,true);b[p+34]=0x0b;b[p+14]=3;b[p+16]=1;
 const a=run(0x2c,b);assert.equal(a.value('Header · TGP rated'),'180 W');assert.equal(a.value('Entry 2 · Maximum limit'),'217 W');assert.equal(a.value('Entry 1 · Rated limit'),'18 A');assert.equal(a.value('Entry 1 · Hardware threshold index'),'#3');assert.equal(a.value('Entry 1 · Integral control'),'Enabled (1)');assert.equal(a.value('Entry 1 · Filter type'),'Moving average (0x02)');assert.equal(a.value('Violation 0 · Record'),'13 B');assert.equal(run(0x2c,b,b.length-1).value('Violation 0 · Record'),undefined);
});
test('I2C Q8.8 shunts and signed offset, no false INA3221 for other classes',()=>{
 const b=new Uint8Array(8+42),v=new DataView(b.buffer);b.set([32,8,21,2]);b.set([1,0,1],8);v.setUint16(13,1280,true);v.setUint16(15,1280,true);v.setUint16(17,512,true);v.setUint16(27,65534,true);b[29]=2;
 const a=run(0x28,b);assert.equal(a.value('Entry 0 · Shunt 0 resistance'),'5 mΩ');assert.equal(a.value('Entry 0 · Shunt 2 resistance'),'2 mΩ');assert.equal(a.value('Entry 0 · Current correction offset'),-2);assert.equal(a.value('Entry 1 · Shunt 0 resistance'),undefined);
});
