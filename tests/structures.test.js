import test from 'node:test';
import assert from 'node:assert/strict';
import {parseROM} from '../src/core/parser.js';
import {createTestROM} from './fixtures/rom.js';
const w=(b,o,v)=>{b[o]=v&255;b[o+1]=(v>>>8)&255;};
const d=(b,o,v)=>{w(b,o,v);w(b,o+2,v>>>16);};
const field=(r,k)=>r.fields.find(f=>f.key===k);
function image(b,o,type,blocks,last,modern=false){
 b.set(modern?[86,78]:[85,170],o);w(b,o+24,0x40);b.set(modern?[78,80,68,83]:[80,67,73,82],o+64);
 w(b,o+68,0x10de);w(b,o+70,0x1b80);w(b,o+74,24);w(b,o+80,blocks);b[o+84]=type;b[o+85]=last?128:0;
}
test('Legacy initialization checksum excludes padding beyond init length',()=>{
 const b=createTestROM();b[2]=1;b[511]=0;b[511]=(-b.slice(0,512).reduce((a,x)=>a+x,0))&255;b[600]=123;
 const r=parseROM(b);assert.equal(field(r,'镜像 1 字节校验').value,'通过');assert.equal(field(r,'镜像 1 字节校验').size,512);
});
test('NPDE controls traversal, NPDS and modern Falcon exclude EFI gap',()=>{
 const b=new Uint8Array(2048);image(b,0,0,1,true);b[2]=1;
 b.set([78,80,68,69],0x60);w(b,0x64,1);w(b,0x66,12);w(b,0x68,1);
 image(b,512,3,1,false);d(b,516,0xef1);w(b,520,11);w(b,522,0x8664);
 image(b,1024,0xe0,2,true,true);
 b.set([255,184,66,73,84,0,0,1,12,6,1,0],0x100);b[0x10b]=(-b.slice(0x100,0x10c).reduce((a,x)=>a+x,0))&255;
 b.set([112,2,4,0,0x40,1],0x10c);d(b,0x140,512+0x100);
 b.set([1,4,6,1,133,1],0x500);d(b,0x506,512+0x180);b[0x581]=3;
 const r=parseROM(b);assert.equal(r.images.length,3);assert.equal(r.images[0].last,false);assert.equal(r.images[2].type,0xe0);
 assert.equal(field(r,'镜像 2 EFI Machine').value,'X64 (0x8664)');
 assert.equal(field(r,'p v2 · Falcon 逻辑目录偏移').target,0x500);
 assert.equal(field(r,'p v2 · Falcon #0 · 逻辑描述符偏移').target,0x580);
 assert.equal(field(r,'p v2 · Falcon #0 · 描述符版本').value,'3');
});
test('DCB DP fields decode independently; GPIO 0x30 has 16-bit records',()=>{
 const b=createTestROM();w(b,0x40a,0x450);d(b,0x41b,6|(3<<4)|(2<<8)|(4<<12)|(5<<16)|(1<<20)|(2<<24));d(b,0x41f,(2<<21)|(4<<24)|(1<<4));
 b.set([0x30,4,1,2],0x450);w(b,0x454,7|(9<<5)|(2<<11)|(1<<13)|0x8000);
 const r=parseROM(b);assert.equal(field(r,'DCB Path 0 · DP link rate').value,'5.4 Gb/s (code 2)');assert.equal(field(r,'DCB Path 0 · DP lanes').value,'4');assert.equal(field(r,'DCB Path 0 · I²C index').value,'3');assert.equal(field(r,'GPIO #0 · 逻辑映射').value,'2 / 1');assert.match(field(r,'GPIO #0 · 功能').value,/0x09.*7/);
});
test('DCB 0x42 is not decoded using 0x41 layout',()=>{
 const b=createTestROM();b[0x400]=0x42;const r=parseROM(b);assert(!field(r,'DCB Path 0'));assert(r.warnings.some(x=>x.includes('0x42')));
});
test('invalid PCIR alignment rejected without throwing',()=>{
 const b=createTestROM();w(b,24,0x41);assert.equal(parseROM(b).images.length,0);
});
