import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeClockTable,decodeMemoryClock} from '../src/core/clock-tables.js';
const fixture=b=>{const rows=[],v=new DataView(b.buffer);return {rows,b,inside:(p,n=1)=>p>=0&&p+n<=b.length,u16:p=>v.getUint16(p,true),u32:p=>v.getUint32(p,true),add:(g,k,v,o,s)=>rows.push({k,v,o,s}),value:k=>rows.find(x=>x.k.endsWith(' · '+k))?.v};};
test('Pascal clock domains decode fixed frequencies, signed offsets and master indices',()=>{
 const b=Uint8Array.from([16,7,9,3,2,232,3,1,12,12,112,254,96,9,17,0,2,25,25,0,0,0,0,34,0,0,255,255,88,2,0,0,255,0]),a=fixture(b);
 assert(decodeClockTable(a,0,'时钟域表','domain',b.length));assert.equal(a.value('Entry 0 · 最低超频偏移'),'-400 MHz');assert.equal(a.value('Entry 0 · 最高超频偏移'),'2400 MHz');assert.equal(a.value('Entry 2 · 固定频率'),'600 MHz');assert.equal(a.value('Entry 1 · 主时钟域索引'),'#0');
});
test('Both Pascal clock programming base sizes retain slave/VFE offsets',()=>{
 for(const r of [5,13]){const b=new Uint8Array(8+r+3+2);b.set([16,8,r,1,3,1,2,1]);b.set([0,5,5,1,12],8);b.set([3,50,0,9,255],8+r);const a=fixture(b);assert(decodeClockTable(a,0,'时钟编程表','program',b.length));assert.equal(a.value('Entry 0 · 最高频率'),'1285 MHz');assert.equal(a.value('从时钟 0 · 比例编码'),50);assert.equal(a.value('电压轨 0 · VFE 方程索引'),'#9');assert(!decodeClockTable(a,0,'时钟编程表','program',b.length-1));}
});
test('GDDR5X memory clock 0x11 supports 26-byte straps and exact Vref flag',()=>{
 const b=new Uint8Array(26+20+26),v=new DataView(b.buffer);b.set([17,26,20,26,1,1]);v.setUint16(26,100,true);v.setUint16(28,5005,true);v.setUint32(35,123|(321<<9)|(17<<20),true);b[46]=3;b[47]=128;b[54]=128;b[56]=64;const a=fixture(b);assert(decodeMemoryClock(a,0,b.length));assert.equal(a.value('Entry 0 · 最高频率'),'5005 MHz');assert.equal(a.value('Config0 写入设置0'),321);assert.equal(a.value('Strap 0 · GDDR5X 内部 VrefC'),'50%');assert.equal(a.value('Strap 0 · 时序条目索引'),'#3');assert(!decodeMemoryClock(a,0,b.length-1));
});

test('0x11 short headers fail and partial straps never read missing reserved tail',()=>{const b=new Uint8Array(26+20+11);b.set([17,26,20,11,1,1]);const a=fixture(b);assert(decodeMemoryClock(a,0,b.length));assert.equal(a.value('Strap 布局状态'),'11 B');assert.equal(a.value('Strap 0 · 保留字节 +0x0B'),undefined);b[1]=6;assert(!decodeMemoryClock(fixture(b),0,b.length));});
