import test from 'node:test';
import assert from 'node:assert/strict';
import {createAddressSpace} from '../src/core/address.js';
import {parseROM} from '../src/core/parser.js';
import {decodePowerSubtable} from '../src/core/power-tables.js';
const write16=(b,o,v)=>{b[o]=v&255;b[o+1]=(v>>>8)&255;};
const write32=(b,o,v)=>{write16(b,o,v);write16(b,o+2,v>>>16);};
function im(b,o,type,blocks,last){
 b.set(type===0xe0||type===0x70?[86,78]:[85,170],o);write16(b,o+24,0x40);b.set(type===0xe0||type===0x70?[78,80,68,83]:[80,67,73,82],o+64);
 write16(b,o+68,0x10de);write16(b,o+70,0x1b80);write16(b,o+74,24);write16(b,o+80,blocks);b[o+84]=type;b[o+85]=last?128:0;
}
test('GP104 logical extension jumps over EFI, not IFR twice',()=>{
 for(const [efi,ext] of [[0x10800,0x20400],[0x11000,0x20c00]]){
  const s=createAddressSpace([{base:0xa00,length:0xf200,type:0},{base:0xfc00,length:efi,type:3},{base:ext,length:0x22000,type:0xe0}],ext+0x22000);
  assert.equal(s.resolve(0x4e63),0x5863);assert.equal(s.resolve(0xf200),ext);assert.equal(s.resolve(0xf2e4),ext+0xe4);assert.equal(s.resolve(0xf1ff,2),-1);assert.equal(s.resolve(0x100000),-1);
 }
});
test('IFR and multi-image P token integration uses mapped real file offsets',()=>{
 const b=new Uint8Array(0x1600);b.set([78,86,71,73,0,2,16,0]);write32(b,20,0x200);
 im(b,0x200,0,2,false);im(b,0x600,3,2,false);im(b,0xa00,0xe0,4,false);im(b,0x1200,0x70,1,false);im(b,0x1400,0x70,1,true);
 b.set([255,184,66,73,84,0,0,1,12,6,1,0],0x300);b[0x30b]=(-b.slice(0x300,0x30c).reduce((a,x)=>a+x,0))&255;b.set([80,2,156,0,0,2],0x30c);
 write32(b,0x400+0x50,0x500);b.set([16,6,28,1],0xb00);write16(b,0xb08,80*32);
 write32(b,0x400+0x68,0x300);b.set([16,5,7,1],0x500);write32(b,0x505,800000);
 const r=parseROM(b);assert.equal(r.images.length,5);
 assert.equal(r.fields.find(f=>f.key.endsWith('温度策略表 · Entry 0 · Temperature T0')).value,'80.00 °C');
 assert.equal(r.fields.find(f=>f.key.endsWith('温度策略表 · Entry 0 · Temperature T0')).offset,0xb08);
 assert.equal(r.fields.find(f=>f.key.endsWith('电压轨表 · Entry 0 · Boot voltage')).offset,0x505);
});
test('Pascal shorter VFE 7-byte header, PSI empty records and compact voltage policy',()=>{
 const run=(slot,b)=>{const fields=[],v=new DataView(b.buffer),ok=(p,n=1)=>p>=0&&p+n<=b.length;assert(decodePowerSubtable({b,ok,u16:p=>v.getUint16(p,true),u32:p=>v.getUint32(p,true),add:(g,k,v)=>fields.push({k,v})},slot,0,'T',b.length));return fields;};
 const v=new Uint8Array(7+25+24);v.set([0x30,7,25,1,24,1,200]);assert(run(0x20,v).some(x=>x.k.includes('Equation 0')));
 assert(run(0x90,Uint8Array.from([0x20,15,0,0,0,0,0,0,0,0,0,0,0,0,0])).some(x=>x.k.endsWith('Record count')&&x.v===0));
 const p=Uint8Array.from([16,5,9,1,0,1,0,0,255,255,0,0,0,0]);assert(run(0x70,p).some(x=>x.k.endsWith('Policy type')&&x.v.includes('Single rail')));
});
