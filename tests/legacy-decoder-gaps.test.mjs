import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeToken} from '../src/core/decoders.js';
import {decodeClockTable,decodeMemoryClock} from '../src/core/clock-tables.js';

function context(size=512){
 const b=new Uint8Array(size),v=new DataView(b.buffer),fields=[],warnings=[],links=[];
 const ctx={b,origin:0,u16:p=>v.getUint16(p,true),u32:p=>v.getUint32(p,true),inside:(p,n=1)=>Number.isSafeInteger(p)&&p>=0&&n>=0&&p+n<=b.length,limit:()=>b.length,
  add:(group,key,value,offset,size,note,target,source)=>{const f={group,key,value,offset,size,note,target,source};fields.push(f);return f;},
  warn:m=>warnings.push(m),registry:{register(){},link:(field,type,index)=>links.push({field,type,index})}};
 return {ctx,b,v,fields,warnings,links};
}
test('Legacy performance 0x21/23/24 supports signed delta and preserves memory encoding',()=>{
 for(const version of [0x21,0x23,0x24]){
  const {ctx,b,v,fields}=context();v.setUint32(16,100,true);b.set([version,6,1,13,0,0],100);
  const p=106;b[p]=3;b[p+4]=50;b[p+5]=2;v.setUint16(p+6,1000,true);b[p+8]=0xec;v.setUint16(p+11,600,true);
  decodeToken(ctx,'P',2,16,20);
  const find=k=>fields.find(f=>f.key.endsWith(k));
  assert.equal(find('档位 0 · 核心频率').value,'980 MHz');assert.equal(find('档位 0 · 核心频率偏移').value,'-20 MHz');
  assert.equal(find('档位 0 · 显存频率编码').value,600);
 }
});
test('Unknown thermal version remains raw instead of inventing thresholds',()=>{
 const {ctx,b,v,fields,warnings}=context();v.setUint32(32,100,true);b.set([0x99,4,3,1,4,0x02,0x06],100);
 decodeToken(ctx,'P',2,16,20);
 assert(fields.some(f=>f.key.includes('温控表 · 未支持布局')));assert(fields.some(f=>f.key.includes('温控原始记录 0')));
 assert(!fields.some(f=>f.key.includes('临界温度')));assert(warnings.length);
});
test('Legacy thermal trip points decode only within the next directory boundary',()=>{
 for(const truncated of [false,true]){
  const {ctx,b,v,fields,warnings}=context();v.setUint32(32,100,true);if(truncated)v.setUint32(28,106,true);
  b.set([0x10,4,3,1,4,0x02,0x06],100);decodeToken(ctx,'P',2,16,20);
  if(truncated){assert(!fields.some(f=>f.key.includes('临界温度')));assert(warnings.length);}
  else assert(fields.some(f=>f.key.includes('临界温度')&&f.value==='96 °C（回差 2 °C）'));
 }
});
test('Clock program retains disabled slave slots and unknown ratio byte without linking disabled slots',()=>{
 const {ctx,b,fields,links}=context();const t=100;
 b.set([0x10,8,5,1,3,2,0,0],t);b.set([0,0,0,0,0,255,9,10,2,40,0xab],t+8);
 assert(decodeClockTable(ctx,t,'时钟编程表','program',512));
 assert(fields.some(f=>f.key.includes('从时钟 0 · 时钟域索引')&&f.value==='禁用 (0xFF)'));
 assert(fields.some(f=>f.key.includes('从时钟 1 · 未确认字节')&&f.offset===t+18&&f.size===1));
 assert(!links.some(l=>l.index===255));assert(links.some(l=>l.type==='clock-domain'&&l.index===2));
});
test('Memory 0x11 refuses a short header without emitting partial semantic fields',()=>{
 const {ctx,b,fields}=context();b.set([0x11,6,20,11,1,1],100);
 assert.equal(decodeMemoryClock(ctx,100,512),false);assert.equal(fields.length,0);
});
